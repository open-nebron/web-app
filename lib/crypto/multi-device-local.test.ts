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
import {
  deleteCryptoDatabase,
  openCryptoDatabase,
  STORE_NAMES,
} from '@/lib/crypto/storage';
import {
  getOrCreateLocalEncryptionKey,
  loadEncryptedMessage,
  LocalStoreError,
} from '@/lib/crypto/local-store';
import {
  clearKnownPeerDeviceCache,
  decryptDmMessages,
  encryptDmForAllDevices,
  handleDeviceAddedEvent,
  handleDeviceRemovedEvent,
  type DmKeysApi,
} from '@/lib/crypto/dm-e2e';
import {
  flushOfflineOutbox,
  queueOfflineMessage,
} from '@/lib/crypto/offline-queue';
import type { ChatMessage } from '@/lib/chat-types';
import type {
  KeyBundlePublishPayload,
  PeerDeviceKeyBundle,
} from '@/lib/crypto/types';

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

describe('E2E-5 Multi-Device Encryption, Offline Queue & Local Search', () => {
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

  function makeDeviceClient(label: string) {
    const dbName = `e2e5_${label}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    dbs.push(dbName);
    const engine = new CryptoEngine({ dbName, wasmInput: WASM_INPUT });
    engines.push(engine);
    const rpc = createRpcBridge(engine);
    return { engine, rpc, dbName };
  }

  function createMultiDeviceKeyDirectory() {
    const bundlesByUser = new Map<string, KeyBundlePublishPayload[]>();

    const api: DmKeysApi = {
      async publishKeys(payload) {
        // Not used directly in registerDevice helper without userId
        void payload;
      },
      async getUserKeys(userId: string) {
        const list = bundlesByUser.get(userId) ?? [];
        const devices: PeerDeviceKeyBundle[] = list.map((b) => ({
          deviceId: b.deviceId,
          identityPublicKey: b.identityPublicKey,
          signedPreKey: b.signedPreKey,
          oneTimePreKeys: b.oneTimePreKeys.slice(0, 10),
          kyberPreKey: b.kyberPreKey,
          registrationId: b.registrationId,
        }));
        return { devices };
      },
      async markPreKeyConsumed(userId, deviceId, preKeyId) {
        const list = bundlesByUser.get(userId) ?? [];
        for (const item of list) {
          if (item.deviceId === deviceId) {
            item.oneTimePreKeys = item.oneTimePreKeys.filter(
              (pk) => pk.id !== preKeyId
            );
          }
        }
      },
      async replenishPreKeys(payload) {
        for (const list of bundlesByUser.values()) {
          const found = list.find((b) => b.deviceId === payload.deviceId);
          if (found) {
            found.oneTimePreKeys.push(...payload.oneTimePreKeys);
          }
        }
      },
    };

    function registerDevice(userId: string, bundle: KeyBundlePublishPayload) {
      const existing = bundlesByUser.get(userId) ?? [];
      const filtered = existing.filter((b) => b.deviceId !== bundle.deviceId);
      bundlesByUser.set(userId, [...filtered, bundle]);
    }

    function unregisterDevice(userId: string, deviceId: string) {
      const existing = bundlesByUser.get(userId) ?? [];
      bundlesByUser.set(
        userId,
        existing.filter((b) => b.deviceId !== deviceId)
      );
    }

    return { api, registerDevice, unregisterDevice };
  }

  it('encrypts once per peer device and own companion device, links new device on device_added, and excludes removed device', async () => {
    const dir = createMultiDeviceKeyDirectory();

    const alicePhone = makeDeviceClient('alice_phone');
    const aliceLaptop = makeDeviceClient('alice_laptop');
    const bob1 = makeDeviceClient('bob_1');
    const bob2 = makeDeviceClient('bob_2');
    const bob3 = makeDeviceClient('bob_3');

    await Promise.all([
      alicePhone.rpc.init({ userId: 'alice' }),
      aliceLaptop.rpc.init({ userId: 'alice' }),
      bob1.rpc.init({ userId: 'bob' }),
      bob2.rpc.init({ userId: 'bob' }),
      bob3.rpc.init({ userId: 'bob' }),
    ]);

    const bAlicePhone = await alicePhone.rpc.generateIdentity({ userId: 'alice', preKeyCount: 25 });
    const bAliceLaptop = await aliceLaptop.rpc.generateIdentity({ userId: 'alice', preKeyCount: 25 });
    const bBob1 = await bob1.rpc.generateIdentity({ userId: 'bob', preKeyCount: 25 });
    const bBob2 = await bob2.rpc.generateIdentity({ userId: 'bob', preKeyCount: 25 });

    dir.registerDevice('alice', bAlicePhone);
    dir.registerDevice('alice', bAliceLaptop);
    dir.registerDevice('bob', bBob1);
    dir.registerDevice('bob', bBob2);

    // 1. Alice Phone sends to Bob (2 devices) + Alice Laptop (1 companion device) = 3 envelopes
    const envList1 = await encryptDmForAllDevices({
      client: alicePhone.rpc,
      keysApi: dir.api,
      peerUserId: 'bob',
      currentUserId: 'alice',
      currentDeviceId: bAlicePhone.deviceId,
      plaintext: 'Hello all devices!',
    });

    expect(envList1.map((e) => e.deviceId).sort()).toEqual(
      [bBob1.deviceId, bBob2.deviceId, bAliceLaptop.deviceId].sort()
    );

    const serverMsg1: ChatMessage = {
      id: 'msg-md-1',
      conversationId: 'conv-md-1',
      senderId: 'alice',
      body: '',
      encrypted: true,
      envelope: envList1[0].envelope,
      envelopes: envList1,
      createdAt: '2026-12-03T12:00:00.000Z',
      editedAt: null,
      deleted: false,
    };

    // Bob Device 1, Bob Device 2, AND Alice Laptop all decrypt their own envelope
    const [decB1, decB2, decALaptop] = await Promise.all([
      decryptDmMessages({
        client: bob1.rpc,
        currentUserId: 'bob',
        currentDeviceId: bBob1.deviceId,
        messages: [serverMsg1],
      }),
      decryptDmMessages({
        client: bob2.rpc,
        currentUserId: 'bob',
        currentDeviceId: bBob2.deviceId,
        messages: [serverMsg1],
      }),
      decryptDmMessages({
        client: aliceLaptop.rpc,
        currentUserId: 'alice',
        currentDeviceId: bAliceLaptop.deviceId,
        messages: [serverMsg1],
      }),
    ]);

    expect(decB1[0].body).toBe('Hello all devices!');
    expect(decB2[0].body).toBe('Hello all devices!');
    expect(decALaptop[0].body).toBe('Hello all devices!');

    // 2. Bob links a 3rd device (`bob3`) -> `device_added` notifies Alice Phone
    const bBob3 = await bob3.rpc.generateIdentity({ userId: 'bob', preKeyCount: 25 });
    dir.registerDevice('bob', bBob3);

    await handleDeviceAddedEvent({
      client: alicePhone.rpc,
      keysApi: dir.api,
      userId: 'bob',
      ownDeviceId: bAlicePhone.deviceId,
    });

    expect(
      await alicePhone.rpc.hasSession({
        peerUserId: 'bob',
        peerDeviceId: bBob3.deviceId,
      })
    ).toBe(true);

    const envList2 = await encryptDmForAllDevices({
      client: alicePhone.rpc,
      keysApi: dir.api,
      peerUserId: 'bob',
      currentUserId: 'alice',
      currentDeviceId: bAlicePhone.deviceId,
      plaintext: 'Welcome Bob device 3!',
    });
    expect(envList2.some((e) => e.deviceId === bBob3.deviceId)).toBe(true);

    const serverMsg2: ChatMessage = {
      id: 'msg-md-2',
      conversationId: 'conv-md-1',
      senderId: 'alice',
      body: '',
      encrypted: true,
      envelope: envList2[0].envelope,
      envelopes: envList2,
      createdAt: '2026-12-03T12:01:00.000Z',
      editedAt: null,
      deleted: false,
    };

    const decB3 = await decryptDmMessages({
      client: bob3.rpc,
      currentUserId: 'bob',
      currentDeviceId: bBob3.deviceId,
      messages: [serverMsg2],
    });
    expect(decB3[0].body).toBe('Welcome Bob device 3!');
    expect(decB3[0].decryptionError).toBe(false);

    // 3. Bob removes `bob2` -> `device_removed` prunes device & stops encrypting new messages for `bob2`
    dir.unregisterDevice('bob', bBob2.deviceId);
    handleDeviceRemovedEvent('bob', bBob2.deviceId);

    const envList3 = await encryptDmForAllDevices({
      client: alicePhone.rpc,
      keysApi: dir.api,
      peerUserId: 'bob',
      currentUserId: 'alice',
      currentDeviceId: bAlicePhone.deviceId,
      plaintext: 'Bob 2 cannot read this',
    });
    expect(envList3.some((e) => e.deviceId === bBob2.deviceId)).toBe(false);

    const serverMsg3: ChatMessage = {
      id: 'msg-md-3',
      conversationId: 'conv-md-1',
      senderId: 'alice',
      body: '',
      encrypted: true,
      envelope: envList3[0].envelope,
      envelopes: envList3,
      createdAt: '2026-12-03T12:02:00.000Z',
      editedAt: null,
      deleted: false,
    };

    const decB2Blocked = await decryptDmMessages({
      client: bob2.rpc,
      currentUserId: 'bob',
      currentDeviceId: bBob2.deviceId,
      messages: [serverMsg3],
    });
    expect(decB2Blocked[0].decryptionError).toBe(true);
    expect(decB2Blocked[0].body).not.toBe('Bob 2 cannot read this');
  });

  it('queues messages offline with existing sessions or deferred encryption, flushes in order on reconnect, searches local cache, and isolates AES-GCM keys per profile', async () => {
    const dir = createMultiDeviceKeyDirectory();
    const alice = makeDeviceClient('alice_offline');
    const bob = makeDeviceClient('bob_offline');

    await alice.rpc.init({ userId: 'alice' });
    await bob.rpc.init({ userId: 'bob' });

    const bAlice = await alice.rpc.generateIdentity({ userId: 'alice', preKeyCount: 25 });
    const bBob = await bob.rpc.generateIdentity({ userId: 'bob', preKeyCount: 25 });
    dir.registerDevice('alice', bAlice);
    dir.registerDevice('bob', bBob);

    // Phase A: Compose while offline BEFORE any peer session exists -> queued under local AES-GCM key with needsEncryptionOnFlush
    const deferred = await queueOfflineMessage({
      client: alice.rpc,
      clientId: 'off-1',
      conversationId: 'conv-off-1',
      encrypted: true,
      conversationKind: 'direct',
      body: 'Queued without prekeys',
      peerUserId: 'bob',
    });
    expect(deferred.needsEncryptionOnFlush).toBe(true);

    // Establish session with Bob, then compose a 2nd offline message -> encrypted immediately with existing Signal session
    await handleDeviceAddedEvent({
      client: alice.rpc,
      keysApi: dir.api,
      userId: 'bob',
      ownDeviceId: bAlice.deviceId,
    });
    const preEncrypted = await queueOfflineMessage({
      client: alice.rpc,
      clientId: 'off-2',
      conversationId: 'conv-off-1',
      encrypted: true,
      conversationKind: 'direct',
      body: 'Queued with Signal ratchet session',
      peerUserId: 'bob',
      peerDeviceIds: [bBob.deviceId],
    });
    expect(preEncrypted.needsEncryptionOnFlush).toBe(false);
    expect(preEncrypted.envelopes?.length).toBe(1);

    // Reload Alice's worker to verify offline queue & AES-GCM key persisted across reload
    alice.engine.close();
    const aliceReloaded = new CryptoEngine({ dbName: alice.dbName, wasmInput: WASM_INPUT });
    engines.push(aliceReloaded);
    const aliceRpcReloaded = createRpcBridge(aliceReloaded);
    await aliceRpcReloaded.init({ userId: 'alice' });

    const sentInOrder: ChatMessage[] = [];
    const flushRes = await flushOfflineOutbox({
      client: aliceRpcReloaded,
      keysApi: dir.api,
      chatApi: {
        async publishSenderKeyDistributions() {
          return {};
        },
        async getSenderKeyDistributions() {
          return [];
        },
      },
      currentUserId: 'alice',
      currentDeviceId: bAlice.deviceId,
      conversationId: 'conv-off-1',
      sendQueuedMessage: async (item, encryption) => {
        const msg: ChatMessage = {
          id: `srv-${item.clientId}`,
          conversationId: item.conversationId,
          senderId: 'alice',
          body: '',
          encrypted: true,
          envelope: encryption?.envelope as any,
          envelopes: encryption?.envelopes as any,
          createdAt: new Date(Date.now() + sentInOrder.length * 1000).toISOString(),
          editedAt: null,
          deleted: false,
        };
        sentInOrder.push(msg);
        return msg;
      },
    });

    expect(flushRes).toEqual({ flushed: 2 });
    expect(sentInOrder.map((m) => m.id)).toEqual(['srv-off-1', 'srv-off-2']);
    expect(await aliceRpcReloaded.listOfflineMessages()).toEqual([]);

    // Bob decrypts both flushed messages in order
    const bobDec = await decryptDmMessages({
      client: bob.rpc,
      currentUserId: 'bob',
      currentDeviceId: bBob.deviceId,
      messages: sentInOrder,
    });
    expect(bobDec.map((m) => m.body)).toEqual([
      'Queued without prekeys',
      'Queued with Signal ratchet session',
    ]);

    // Local per-conversation search finds cached decrypted messages on Alice & Bob
    const aliceSearch = await aliceRpcReloaded.searchLocalMessages({
      conversationId: 'conv-off-1',
      query: 'ratchet',
    });
    expect(aliceSearch).toHaveLength(1);
    expect(aliceSearch[0].body).toBe('Queued with Signal ratchet session');

    const bobSearch = await bob.rpc.searchLocalMessages({
      conversationId: 'conv-off-1',
      query: 'prekeys',
    });
    expect(bobSearch).toHaveLength(1);
    expect(bobSearch[0].id).toBe('srv-off-1');

    // Profile isolation check: a separate IndexedDB profile with its own AES-GCM CryptoKey CANNOT decrypt Alice's local message record
    const aliceRawDb = await openCryptoDatabase(alice.dbName);
    const stolenRecord = await aliceRawDb.get(STORE_NAMES.LOCAL_MESSAGE_KEYS, 'srv-off-1');
    aliceRawDb.close();
    expect(stolenRecord).toBeTruthy();

    const otherProfileDbName = `e2e5_other_profile_${Date.now()}`;
    dbs.push(otherProfileDbName);
    const otherDb = await openCryptoDatabase(otherProfileDbName);
    await getOrCreateLocalEncryptionKey(otherDb, bAlice.deviceId);
    await otherDb.put(STORE_NAMES.LOCAL_MESSAGE_KEYS, stolenRecord);

    await expect(
      loadEncryptedMessage(otherDb, bAlice.deviceId, 'srv-off-1')
    ).rejects.toThrow(LocalStoreError);
    otherDb.close();
  });
});
