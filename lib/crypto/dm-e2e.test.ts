import 'fake-indexeddb/auto';
import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  attachWorkerRpcHandler,
  CryptoEngine,
  type PostMessageTarget,
} from '@/lib/crypto/worker';
import { CryptoRpcClient, type RpcWorkerTransport } from '@/lib/crypto/rpc';
import { deleteCryptoDatabase } from '@/lib/crypto/storage';
import {
  cacheSentEncryptedMessage,
  clearKnownPeerDeviceCache,
  decryptDmMessages,
  DmEncryptionError,
  encryptDmMessage,
  type DmKeysApi,
} from '@/lib/crypto/dm-e2e';
import type { ChatMessage } from '@/lib/chat-types';

const WASM_INPUT = {
  module_or_path: fs.readFileSync(
    path.resolve(process.cwd(), 'public/wasm/signal_wasm_bg.wasm')
  ),
};

function createRpcBridge(engine: CryptoEngine): CryptoRpcClient {
  const workerTarget: PostMessageTarget = {
    postMessage: (data) => {
      clientTransport.onmessage?.({ data } as MessageEvent<unknown>);
    },
    onmessage: null,
  };
  const clientTransport: RpcWorkerTransport = {
    postMessage: (data) => {
      void workerTarget.onmessage?.({ data } as MessageEvent);
    },
    onmessage: null,
    onerror: null,
    terminate: () => {
      workerTarget.onmessage = null;
    },
  };
  attachWorkerRpcHandler(workerTarget, engine);
  return new CryptoRpcClient(clientTransport, 10_000);
}

describe('E2E-3 1:1 DM Client Encryption & Decryption Flow', () => {
  const engines: CryptoEngine[] = [];
  const dbs: string[] = [];

  beforeEach(async () => {
    clearKnownPeerDeviceCache();
    for (const eng of engines) {
      eng.close();
    }
    engines.length = 0;
    for (const name of dbs) {
      await deleteCryptoDatabase(name);
    }
    dbs.length = 0;
  });

  function makeUserClient(userId: string) {
    const dbName = `dm_e2e_${userId}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    dbs.push(dbName);
    const engine = new CryptoEngine({ dbName, wasmInput: WASM_INPUT });
    engines.push(engine);
    const rpc = createRpcBridge(engine);
    return { engine, rpc, dbName };
  }

  it('performs X3DH key exchange, consumes prekey, round-trips DM encryption/decryption, and verifies safety number', async () => {
    const alice = makeUserClient('alice');
    const bob = makeUserClient('bob');

    await alice.rpc.init({ userId: 'alice' });
    await bob.rpc.init({ userId: 'bob' });

    const aliceBundle = await alice.rpc.generateIdentity({
      userId: 'alice',
      preKeyCount: 25,
    });
    const bobBundle = await bob.rpc.generateIdentity({
      userId: 'bob',
      preKeyCount: 25,
    });

    const consumedCalls: Array<{ userId: string; deviceId: string; preKeyId: number }> = [];
    const mockKeysApi: DmKeysApi = {
      getUserKeys: vi.fn(async (userId: string) => ({
        devices: [userId === 'bob' ? bobBundle : aliceBundle],
      })),
      markPreKeyConsumed: vi.fn(async (userId, deviceId, preKeyId) => {
        consumedCalls.push({ userId, deviceId, preKeyId });
      }),
      replenishPreKeys: vi.fn(async () => undefined),
      publishKeys: vi.fn(async () => undefined),
    };

    // 1. Alice encrypts first DM -> uses Bob's bundle & marks OTP prekey consumed
    const envelope1 = await encryptDmMessage({
      client: alice.rpc,
      keysApi: mockKeysApi,
      peerUserId: 'bob',
      plaintext: 'Hey Bob, E2E DM works!',
    });

    expect(consumedCalls).toHaveLength(1);
    expect(consumedCalls[0]).toEqual({
      userId: 'bob',
      deviceId: bobBundle.deviceId,
      preKeyId: bobBundle.oneTimePreKeys[0].id,
    });

    // 2. Cache sender copy locally & verify Alice can reload her own encrypted message
    const serverMsgForAlice: ChatMessage = {
      id: 'msg-1',
      conversationId: 'conv-1',
      senderId: 'alice',
      body: '',
      encrypted: true,
      envelope: envelope1,
      createdAt: '2026-12-03T16:00:00.000Z',
      editedAt: null,
      deleted: false,
    };
    await cacheSentEncryptedMessage({
      client: alice.rpc,
      messageId: 'msg-1',
      conversationId: 'conv-1',
      senderId: 'alice',
      plaintext: 'Hey Bob, E2E DM works!',
      sentAt: '2026-12-03T16:00:00.000Z',
    });

    const aliceLoaded = await decryptDmMessages({
      client: alice.rpc,
      currentUserId: 'alice',
      messages: [serverMsgForAlice],
    });
    expect(aliceLoaded[0].body).toBe('Hey Bob, E2E DM works!');

    // 3. Bob decrypts incoming DM envelope & caches it locally
    const bobDecrypted1 = await decryptDmMessages({
      client: bob.rpc,
      currentUserId: 'bob',
      messages: [serverMsgForAlice],
    });
    expect(bobDecrypted1[0].body).toBe('Hey Bob, E2E DM works!');
    expect(bobDecrypted1[0].decryptionError).toBe(false);

    // Reloading msg-1 for Bob serves from encrypted IDB cache without re-running OTP/ratchet
    const bobReloaded = await decryptDmMessages({
      client: bob.rpc,
      currentUserId: 'bob',
      messages: [serverMsgForAlice],
    });
    expect(bobReloaded[0].body).toBe('Hey Bob, E2E DM works!');

    // 4. Safety number matches on both sides
    const snAlice = await alice.rpc.getSafetyNumber({
      peerUserId: 'bob',
      peerIdentityPublicKey: bobBundle.identityPublicKey,
    });
    const snBob = await bob.rpc.getSafetyNumber({
      peerUserId: 'alice',
      peerIdentityPublicKey: aliceBundle.identityPublicKey,
    });
    expect(snAlice.displayable).toBe(snBob.displayable);
    expect(snAlice.displayable.length).toBe(60);

    alice.rpc.terminate();
    bob.rpc.terminate();
  });

  it('rejects encryption without ready worker and marks undecryptable messages cleanly', async () => {
    const mockKeysApi: DmKeysApi = {
      getUserKeys: vi.fn(async () => ({ devices: [] })),
      markPreKeyConsumed: vi.fn(async () => undefined),
      replenishPreKeys: vi.fn(async () => undefined),
      publishKeys: vi.fn(async () => undefined),
    };

    await expect(
      encryptDmMessage({
        client: null,
        keysApi: mockKeysApi,
        peerUserId: 'bob',
        plaintext: 'Should fail without worker',
      })
    ).rejects.toThrow(DmEncryptionError);

    const encryptedMsg: ChatMessage = {
      id: 'msg-locked',
      conversationId: 'conv-1',
      senderId: 'bob',
      body: '',
      encrypted: true,
      envelope: { type: 3, ciphertext: 'YWJj', senderDeviceId: 'dev-b' },
      createdAt: '2026-12-03T16:00:00.000Z',
      editedAt: null,
      deleted: false,
    };
    const withoutWorker = await decryptDmMessages({
      client: null,
      currentUserId: 'alice',
      messages: [encryptedMsg],
    });
    expect(withoutWorker[0].decryptionError).toBe(true);
    expect(withoutWorker[0].body).toBe('[Unable to decrypt encrypted message]');
  });
});
