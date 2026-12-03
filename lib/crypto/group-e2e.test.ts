import 'fake-indexeddb/auto';
import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  attachWorkerRpcHandler,
  CryptoEngine,
  type PostMessageTarget,
} from '@/lib/crypto/worker';
import { CryptoRpcClient, type RpcWorkerTransport } from '@/lib/crypto/rpc';
import { deleteCryptoDatabase } from '@/lib/crypto/storage';
import {
  clearKnownPeerDeviceCache,
  type DmKeysApi,
} from '@/lib/crypto/dm-e2e';
import {
  clearGroupE2ECaches,
  decryptGroupChatMessages,
  encryptGroupChatMessage,
  ensureAndDistributeGroupSenderKey,
  processLiveSenderKeyDistribution,
  type GroupChatApi,
  type SenderKeyDistributionItem,
} from '@/lib/crypto/group-e2e';
import type { ChatMessage } from '@/lib/chat-types';
import type { KeyBundlePublishPayload, SignalCiphertextEnvelope } from '@/lib/crypto/types';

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

describe('E2E-4 Group & Space Channel Sender Key Encryption Flow', () => {
  const engines: CryptoEngine[] = [];
  const dbs: string[] = [];

  beforeEach(async () => {
    clearKnownPeerDeviceCache();
    clearGroupE2ECaches();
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
    const dbName = `group_e2e_${userId}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    dbs.push(dbName);
    const engine = new CryptoEngine({ dbName, wasmInput: WASM_INPUT });
    engines.push(engine);
    const rpc = createRpcBridge(engine);
    return { engine, rpc, dbName };
  }

  function createKeyDirectory(
    bundles: Map<string, KeyBundlePublishPayload>
  ): DmKeysApi {
    return {
      async getUserKeys(userId: string) {
        const b = bundles.get(userId);
        if (!b) return { devices: [] };
        return {
          devices: [
            {
              deviceId: b.deviceId,
              identityPublicKey: b.identityPublicKey,
              signedPreKey: b.signedPreKey,
              oneTimePreKeys: b.oneTimePreKeys.slice(0, 10),
              kyberPreKey: b.kyberPreKey,
              registrationId: b.registrationId,
            },
          ],
        };
      },
      async markPreKeyConsumed(userId: string, _deviceId: string, preKeyId: number) {
        const b = bundles.get(userId);
        if (!b) return;
        b.oneTimePreKeys = b.oneTimePreKeys.filter((pk) => pk.id !== preKeyId);
      },
      async replenishPreKeys(payload) {
        const b = bundles.get(payload.deviceId);
        if (b) {
          b.oneTimePreKeys.push(...payload.oneTimePreKeys);
        }
      },
      async publishKeys() {
        // no-op for test key directory
      },
    };
  }

  function createMockGroupChatApi() {
    // Store distributions per conversation -> recipientUserId -> items[]
    const store = new Map<
      string,
      Array<{
        recipientUserId: string;
        item: SenderKeyDistributionItem;
      }>
    >();

    function apiFor(callerUserId: string): GroupChatApi {
      return {
        async publishSenderKeyDistributions(conversationId, payload) {
          const existing = store.get(conversationId) ?? [];
          for (const entry of payload.envelopes) {
            // Upsert by (senderId, distributionId, recipientUserId)
            const filtered = existing.filter(
              (x) =>
                !(
                  x.item.senderId === callerUserId &&
                  x.item.distributionId === payload.distributionId &&
                  x.recipientUserId === entry.recipientUserId
                )
            );
            filtered.push({
              recipientUserId: entry.recipientUserId,
              item: {
                conversationId,
                senderId: callerUserId,
                distributionId: payload.distributionId,
                senderKeyId: payload.senderKeyId ?? '0',
                envelope: entry.envelope as SignalCiphertextEnvelope,
                createdAt: new Date().toISOString(),
              },
            });
            existing.length = 0;
            existing.push(...filtered);
          }
          store.set(conversationId, existing);
          return { distributed: payload.envelopes.length };
        },
        async getSenderKeyDistributions(conversationId) {
          const all = store.get(conversationId) ?? [];
          return all
            .filter((x) => x.recipientUserId === callerUserId)
            .map((x) => x.item);
        },
      };
    }

    return { store, apiFor };
  }

  it('encrypts group messages with Sender Keys, auto-syncs distributions on receive, and preserves plaintext across local reload', async () => {
    const alice = makeUserClient('alice');
    const bob = makeUserClient('bob');

    await alice.rpc.init({ userId: 'alice' });
    await bob.rpc.init({ userId: 'bob' });

    const aliceBundle = await alice.rpc.generateIdentity({ userId: 'alice', preKeyCount: 25 });
    const bobBundle = await bob.rpc.generateIdentity({ userId: 'bob', preKeyCount: 25 });

    const bundles = new Map<string, KeyBundlePublishPayload>([
      ['alice', aliceBundle],
      ['bob', bobBundle],
    ]);
    const keysApi = createKeyDirectory(bundles);
    const mockChat = createMockGroupChatApi();

    const conversationId = 'group-conv-1';
    const members = ['alice', 'bob'];

    const envelope = await encryptGroupChatMessage({
      client: alice.rpc,
      keysApi,
      chatApi: mockChat.apiFor('alice'),
      conversationId,
      currentUserId: 'alice',
      memberUserIds: members,
      plaintext: 'Hello encrypted group!',
    });

    expect(envelope.type).toBe('sender_key');
    expect(envelope.distributionId).toBeTruthy();

    await alice.rpc.storeLocalMessage({
      id: 'msg-g-1',
      conversationId,
      senderId: 'alice',
      body: 'Hello encrypted group!',
      sentAt: '2026-12-03T10:00:00.000Z',
    });

    const serverMessage: ChatMessage = {
      id: 'msg-g-1',
      conversationId,
      senderId: 'alice',
      body: '',
      encrypted: true,
      envelope: {
        type: envelope.type,
        ciphertext: envelope.ciphertext,
        senderDeviceId: envelope.senderDeviceId,
        distributionId: envelope.distributionId,
      },
      createdAt: '2026-12-03T10:00:00.000Z',
      editedAt: null,
      deleted: false,
    };

    // Bob has not manually pulled keys yet — decryptGroupChatMessages auto-syncs and decrypts
    const bobDecrypted = await decryptGroupChatMessages({
      client: bob.rpc,
      chatApi: mockChat.apiFor('bob'),
      currentUserId: 'bob',
      conversationId,
      messages: [serverMessage],
    });

    expect(bobDecrypted[0].body).toBe('Hello encrypted group!');
    expect(bobDecrypted[0].decryptionError).toBe(false);

    // Reload Alice's worker from IndexedDB — cached local AES-GCM message still decrypts
    alice.engine.close();
    const aliceReloadedEngine = new CryptoEngine({ dbName: alice.dbName, wasmInput: WASM_INPUT });
    engines.push(aliceReloadedEngine);
    const aliceReloadedRpc = createRpcBridge(aliceReloadedEngine);
    await aliceReloadedRpc.init({ userId: 'alice' });

    const aliceReloadedView = await decryptGroupChatMessages({
      client: aliceReloadedRpc,
      chatApi: mockChat.apiFor('alice'),
      currentUserId: 'alice',
      conversationId,
      messages: [serverMessage],
    });
    expect(aliceReloadedView[0].body).toBe('Hello encrypted group!');
    expect(aliceReloadedView[0].decryptionError).toBe(false);
  });

  it('enforces forward secrecy on member add (new member cannot decrypt old messages, can decrypt new rotated messages)', async () => {
    const alice = makeUserClient('alice');
    const bob = makeUserClient('bob');
    const charlie = makeUserClient('charlie');

    await alice.rpc.init({ userId: 'alice' });
    await bob.rpc.init({ userId: 'bob' });
    await charlie.rpc.init({ userId: 'charlie' });

    const bundles = new Map<string, KeyBundlePublishPayload>([
      ['alice', await alice.rpc.generateIdentity({ userId: 'alice', preKeyCount: 25 })],
      ['bob', await bob.rpc.generateIdentity({ userId: 'bob', preKeyCount: 25 })],
      ['charlie', await charlie.rpc.generateIdentity({ userId: 'charlie', preKeyCount: 25 })],
    ]);
    const keysApi = createKeyDirectory(bundles);
    const mockChat = createMockGroupChatApi();

    const conversationId = 'group-conv-forward-secrecy';

    // Phase 1: Group has Alice & Bob only
    const envBefore = await encryptGroupChatMessage({
      client: alice.rpc,
      keysApi,
      chatApi: mockChat.apiFor('alice'),
      conversationId,
      currentUserId: 'alice',
      memberUserIds: ['alice', 'bob'],
      plaintext: 'Secret before Charlie joined',
    });

    const msgBefore: ChatMessage = {
      id: 'msg-before',
      conversationId,
      senderId: 'alice',
      body: '',
      encrypted: true,
      envelope: {
        type: 'sender_key',
        ciphertext: envBefore.ciphertext,
        senderDeviceId: envBefore.senderDeviceId,
        distributionId: envBefore.distributionId,
      },
      createdAt: '2026-12-03T10:01:00.000Z',
      editedAt: null,
      deleted: false,
    };

    // Bob decrypts message 1
    const bobBefore = await decryptGroupChatMessages({
      client: bob.rpc,
      chatApi: mockChat.apiFor('bob'),
      currentUserId: 'bob',
      conversationId,
      messages: [msgBefore],
    });
    expect(bobBefore[0].body).toBe('Secret before Charlie joined');

    // Phase 2: Charlie is added -> Alice rotates sender key for ['alice', 'bob', 'charlie']
    const rotated = await ensureAndDistributeGroupSenderKey({
      client: alice.rpc,
      keysApi,
      chatApi: mockChat.apiFor('alice'),
      conversationId,
      currentUserId: 'alice',
      memberUserIds: ['alice', 'bob', 'charlie'],
      forceRotate: true,
    });
    expect(rotated.distributionId).not.toBe(envBefore.distributionId);

    // Alice encrypts new message with the rotated sender key
    const envAfter = await encryptGroupChatMessage({
      client: alice.rpc,
      keysApi,
      chatApi: mockChat.apiFor('alice'),
      conversationId,
      currentUserId: 'alice',
      memberUserIds: ['alice', 'bob', 'charlie'],
      plaintext: 'Welcome Charlie!',
    });
    expect(envAfter.distributionId).toBe(rotated.distributionId);

    const msgAfter: ChatMessage = {
      id: 'msg-after',
      conversationId,
      senderId: 'alice',
      body: '',
      encrypted: true,
      envelope: {
        type: 'sender_key',
        ciphertext: envAfter.ciphertext,
        senderDeviceId: envAfter.senderDeviceId,
        distributionId: envAfter.distributionId,
      },
      createdAt: '2026-12-03T10:02:00.000Z',
      editedAt: null,
      deleted: false,
    };

    // Charlie syncs his distributions and tries to read BOTH messages:
    const charlieResults = await decryptGroupChatMessages({
      client: charlie.rpc,
      chatApi: mockChat.apiFor('charlie'),
      currentUserId: 'charlie',
      conversationId,
      messages: [msgBefore, msgAfter],
    });

    // Charlie CANNOT decrypt msgBefore (sent before he received sender keys / under previous distributionId)
    expect(charlieResults[0].decryptionError).toBe(true);
    expect(charlieResults[0].body).not.toBe('Secret before Charlie joined');

    // Charlie CAN decrypt msgAfter
    expect(charlieResults[1].decryptionError).toBe(false);
    expect(charlieResults[1].body).toBe('Welcome Charlie!');
  });

  it('prevents removed/non-member from decrypting messages after key rotation and supports live sender_key_dist ingestion', async () => {
    const alice = makeUserClient('alice');
    const bob = makeUserClient('bob');
    const charlie = makeUserClient('charlie');

    await alice.rpc.init({ userId: 'alice' });
    await bob.rpc.init({ userId: 'bob' });
    await charlie.rpc.init({ userId: 'charlie' });

    const bundles = new Map<string, KeyBundlePublishPayload>([
      ['alice', await alice.rpc.generateIdentity({ userId: 'alice', preKeyCount: 25 })],
      ['bob', await bob.rpc.generateIdentity({ userId: 'bob', preKeyCount: 25 })],
      ['charlie', await charlie.rpc.generateIdentity({ userId: 'charlie', preKeyCount: 25 })],
    ]);
    const keysApi = createKeyDirectory(bundles);
    const mockChat = createMockGroupChatApi();

    const conversationId = 'group-conv-kick';

    // Initial distribution to Bob & Charlie
    await ensureAndDistributeGroupSenderKey({
      client: alice.rpc,
      keysApi,
      chatApi: mockChat.apiFor('alice'),
      conversationId,
      currentUserId: 'alice',
      memberUserIds: ['alice', 'bob', 'charlie'],
      forceRotate: true,
    });

    // Charlie processes live distribution event immediately
    const charlieDists = await mockChat.apiFor('charlie').getSenderKeyDistributions(conversationId);
    expect(charlieDists.length).toBe(1);
    const imported = await processLiveSenderKeyDistribution({
      client: charlie.rpc,
      item: charlieDists[0],
      currentUserId: 'charlie',
    });
    expect(imported).toBe(true);

    // Charlie is removed -> Alice rotates key ONLY for ['alice', 'bob']
    const rotatedForRemaining = await ensureAndDistributeGroupSenderKey({
      client: alice.rpc,
      keysApi,
      chatApi: mockChat.apiFor('alice'),
      conversationId,
      currentUserId: 'alice',
      memberUserIds: ['alice', 'bob'],
      forceRotate: true,
    });

    const postKickEnv = await encryptGroupChatMessage({
      client: alice.rpc,
      keysApi,
      chatApi: mockChat.apiFor('alice'),
      conversationId,
      currentUserId: 'alice',
      memberUserIds: ['alice', 'bob'],
      plaintext: 'Charlie is gone now',
    });
    expect(postKickEnv.distributionId).toBe(rotatedForRemaining.distributionId);

    const postKickMsg: ChatMessage = {
      id: 'msg-post-kick',
      conversationId,
      senderId: 'alice',
      body: '',
      encrypted: true,
      envelope: {
        type: 'sender_key',
        ciphertext: postKickEnv.ciphertext,
        senderDeviceId: postKickEnv.senderDeviceId,
        distributionId: postKickEnv.distributionId,
      },
      createdAt: '2026-12-03T10:05:00.000Z',
      editedAt: null,
      deleted: false,
    };

    // Bob can decrypt the post-kick message
    const bobView = await decryptGroupChatMessages({
      client: bob.rpc,
      chatApi: mockChat.apiFor('bob'),
      currentUserId: 'bob',
      conversationId,
      messages: [postKickMsg],
    });
    expect(bobView[0].body).toBe('Charlie is gone now');
    expect(bobView[0].decryptionError).toBe(false);

    // Charlie did NOT receive the rotated distribution -> fails decryption
    const charlieView = await decryptGroupChatMessages({
      client: charlie.rpc,
      chatApi: mockChat.apiFor('charlie'),
      currentUserId: 'charlie',
      conversationId,
      messages: [postKickMsg],
    });
    expect(charlieView[0].decryptionError).toBe(true);
    expect(charlieView[0].body).not.toBe('Charlie is gone now');
  });
});
