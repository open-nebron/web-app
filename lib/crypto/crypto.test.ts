import 'fake-indexeddb/auto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, beforeEach } from 'vitest';
import {
  attachWorkerRpcHandler,
  CryptoEngine,
  SIGNED_PREKEY_ROTATION_MS,
  type PostMessageTarget,
} from '@/lib/crypto/worker';
import { CryptoRpcClient, type RpcWorkerTransport } from '@/lib/crypto/rpc';
import {
  deleteCryptoDatabase,
  getAllPreKeys,
  getAllSignedPreKeys,
  openCryptoDatabase,
  STORE_NAMES,
} from '@/lib/crypto/storage';
import {
  decryptLocalData,
  encryptLocalData,
  getLocalEncryptionKey,
  getOrCreateLocalEncryptionKey,
  loadEncryptedMessage,
  LocalStoreError,
  persistEncryptedMessage,
} from '@/lib/crypto/local-store';

const WASM_INPUT = {
  module_or_path: fs.readFileSync(
    path.resolve(process.cwd(), 'public/wasm/signal_wasm_bg.wasm')
  ),
};

function createUniqueDbName(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * In-memory postMessage bridge connecting CryptoRpcClient (main thread) and attachWorkerRpcHandler (worker).
 */
function createRpcBridge(engine: CryptoEngine): {
  client: CryptoRpcClient;
  sentResponses: unknown[];
} {
  const sentResponses: unknown[] = [];

  const workerTarget: PostMessageTarget = {
    postMessage: (data) => {
      sentResponses.push(data);
      const evt = { data } as MessageEvent<unknown>;
      clientTransport.onmessage?.(evt);
    },
    onmessage: null,
  };

  const clientTransport: RpcWorkerTransport = {
    postMessage: (data) => {
      const evt = { data } as MessageEvent;
      void workerTarget.onmessage?.(evt);
    },
    onmessage: null,
    onerror: null,
    terminate: () => {
      workerTarget.onmessage = null;
    },
  };

  attachWorkerRpcHandler(workerTarget, engine);
  const client = new CryptoRpcClient(clientTransport, 10_000);
  return { client, sentResponses };
}

describe('E2E-2 Client Crypto Layer & Encrypted Local Storage', () => {
  const enginesToClose: CryptoEngine[] = [];
  let dbNamesToClean: string[] = [];

  beforeEach(async () => {
    for (const eng of enginesToClose) {
      eng.close();
    }
    enginesToClose.length = 0;
    for (const name of dbNamesToClean) {
      await deleteCryptoDatabase(name);
    }
    dbNamesToClean = [];
  });

  function trackDb(prefix: string): string {
    const name = createUniqueDbName(prefix);
    dbNamesToClean.push(name);
    return name;
  }

  function createEngine(dbName: string): CryptoEngine {
    const engine = new CryptoEngine({ dbName, wasmInput: WASM_INPUT });
    enginesToClose.push(engine);
    return engine;
  }

  it('1. Worker initializes and generates Signal identity', async () => {
    const dbName = trackDb('init_gen');
    const engine = createEngine(dbName);

    const before = await engine.init({ userId: 'user-alice' });
    expect(before.initialized).toBe(true);
    expect(before.hasIdentity).toBe(false);

    const bundle = await engine.generateIdentity({
      userId: 'user-alice',
      preKeyCount: 30,
    });
    expect(bundle.deviceId).toBeTruthy();
    expect(bundle.registrationId).toBeGreaterThan(0);
    expect(bundle.identityPublicKey).toBeTypeOf('string');
    expect(bundle.signedPreKey.id).toBe(1);
    expect(bundle.kyberPreKey.id).toBe(1);
    expect(bundle.oneTimePreKeys).toHaveLength(30);

    const after = await engine.init({ userId: 'user-alice' });
    expect(after.hasIdentity).toBe(true);
    expect(after.deviceId).toBe(bundle.deviceId);
    expect(after.registrationId).toBe(bundle.registrationId);
    expect(after.oneTimePreKeyCount).toBe(30);
    engine.stopBackgroundMaintenance();
  });

  it('2. Identity and stores persist across reload (new engine instance)', async () => {
    const dbName = trackDb('persist_reload');
    const firstEngine = createEngine(dbName);
    await firstEngine.init({ userId: 'user-alice' });
    const bundle = await firstEngine.generateIdentity({
      userId: 'user-alice',
      preKeyCount: 25,
    });
    firstEngine.stopBackgroundMaintenance();

    // Simulate full page/worker reload with a fresh CryptoEngine instance
    const reloadedEngine = createEngine(dbName);
    const initAfterReload = await reloadedEngine.init({ userId: 'user-alice' });

    expect(initAfterReload.hasIdentity).toBe(true);
    expect(initAfterReload.deviceId).toBe(bundle.deviceId);
    expect(initAfterReload.registrationId).toBe(bundle.registrationId);
    expect(initAfterReload.identityPublicKey).toBe(bundle.identityPublicKey);
    expect(initAfterReload.oneTimePreKeyCount).toBe(25);
    reloadedEngine.stopBackgroundMaintenance();
  });

  it('3. Non-extractable AES-GCM-256 key persists in IndexedDB', async () => {
    const dbName = trackDb('aes_persist');
    const db1 = await openCryptoDatabase(dbName);
    const key1 = await getOrCreateLocalEncryptionKey(db1, 'device-1');
    expect(key1.type).toBe('secret');
    expect(key1.extractable).toBe(false);
    expect(key1.algorithm.name).toBe('AES-GCM');

    // Non-extractable CryptoKey MUST reject export attempts
    await expect(crypto.subtle.exportKey('jwk', key1)).rejects.toThrow();
    await expect(crypto.subtle.exportKey('raw', key1)).rejects.toThrow();
    db1.close();

    // Reopen DB -> retrieves persisted CryptoKey
    const db2 = await openCryptoDatabase(dbName);
    const key2 = await getLocalEncryptionKey(db2, 'device-1');
    expect(key2).not.toBeNull();
    expect(key2?.extractable).toBe(false);
    db2.close();
  });

  it('4. Encrypt -> store in IndexedDB -> reload -> decrypt round-trip', async () => {
    const dbName = trackDb('local_msg_rt');
    const db1 = await openCryptoDatabase(dbName);
    const message = {
      id: 'msg-1',
      conversationId: 'conv-1',
      senderId: 'user-alice',
      body: 'Secret WhatsApp-style offline message',
      sentAt: '2026-12-03T15:00:00.000Z',
    };

    await persistEncryptedMessage(db1, 'device-abc', message);

    // Raw record stored in IndexedDB must only contain nonce + ciphertext, not plaintext body
    const raw = await db1.get(STORE_NAMES.LOCAL_MESSAGE_KEYS, 'msg-1');
    expect(raw.nonce).toBeInstanceOf(Uint8Array);
    expect(raw.nonce.byteLength).toBe(12);
    expect(raw.ciphertext).toBeInstanceOf(Uint8Array);
    expect(JSON.stringify(raw)).not.toContain('Secret WhatsApp-style');
    db1.close();

    // Reload DB and decrypt
    const db2 = await openCryptoDatabase(dbName);
    const loaded = await loadEncryptedMessage(db2, 'device-abc', 'msg-1');
    expect(loaded).toEqual(message);
    db2.close();
  });

  it('5. Tampered ciphertext and wrong AAD fail AES-GCM authentication', async () => {
    const dbName = trackDb('tamper_fail');
    const db = await openCryptoDatabase(dbName);
    const encrypted = await encryptLocalData(db, 'device-1', {
      hello: 'integrity',
    });

    // Tamper 1 byte in ciphertext
    const tampered = {
      iv: new Uint8Array(encrypted.iv),
      ciphertext: new Uint8Array(encrypted.ciphertext),
    };
    tampered.ciphertext[0] ^= 0xff;

    await expect(
      decryptLocalData(db, 'device-1', tampered)
    ).rejects.toMatchObject({
      code: 'DECRYPTION_FAILED',
    });

    // Encrypting for device-1 and attempting decrypt under device-2 AAD fails
    await getOrCreateLocalEncryptionKey(db, 'device-2');
    await expect(
      decryptLocalData(db, 'device-2', encrypted)
    ).rejects.toMatchObject({
      code: 'DECRYPTION_FAILED',
    });
    db.close();
  });

  it('6. Missing key fails gracefully with typed LocalStoreError', async () => {
    const dbName = trackDb('missing_key');
    const db = await openCryptoDatabase(dbName);

    // Non-existent message returns null cleanly
    await expect(
      loadEncryptedMessage(db, 'device-missing', 'nonexistent-msg')
    ).resolves.toBeNull();

    // Decryption without key throws typed LocalStoreError('MISSING_KEY')
    let caught: unknown;
    try {
      await decryptLocalData(db, 'device-missing', {
        iv: new Uint8Array(12),
        ciphertext: new Uint8Array([1, 2, 3, 4]),
      });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(LocalStoreError);
    expect((caught as LocalStoreError).code).toBe('MISSING_KEY');
    db.close();
  });

  it('7. Key rotation creates new signed prekey after 7 days', async () => {
    const dbName = trackDb('spk_rotation');
    const engine = createEngine(dbName);
    await engine.init({ userId: 'user-alice' });
    await engine.generateIdentity({ userId: 'user-alice', preKeyCount: 25 });

    // Within 7 days: no rotation triggered unless forced
    const tooEarly = await engine.rotateSignedPreKey({ now: Date.now() + 1000 });
    expect(tooEarly.rotated).toBe(false);

    // After 7 days: rotates signed prekey and returns updated bundle
    const rotated = await engine.rotateSignedPreKey({
      now: Date.now() + SIGNED_PREKEY_ROTATION_MS + 1000,
    });
    expect(rotated.rotated).toBe(true);
    expect(rotated.publishPayload?.signedPreKey.id).toBe(2);

    const db = await openCryptoDatabase(dbName);
    const allSpk = await getAllSignedPreKeys(db);
    expect(allSpk.map((s) => s.signedPreKeyId)).toEqual([1, 2]);
    db.close();
    engine.stopBackgroundMaintenance();
  });

  it('8. Prekey replenishment triggered when pool drops below 20', async () => {
    const dbName = trackDb('prekey_replenish');
    const engine = createEngine(dbName);
    await engine.init({ userId: 'user-alice' });
    await engine.generateIdentity({ userId: 'user-alice', preKeyCount: 25 });

    // Pool is 25 (>= 20) -> no replenishment needed
    const notNeeded = await engine.replenishPreKeys({ minPoolSize: 20 });
    expect(notNeeded.replenished).toBe(false);

    // Simulate pool < 20 (delete 10 keys from IDB)
    const db = await openCryptoDatabase(dbName);
    for (let id = 1; id <= 10; id++) {
      await db.delete(STORE_NAMES.SIGNAL_PREKEYS, id);
    }

    const rep = await engine.replenishPreKeys({
      minPoolSize: 20,
      batchSize: 30,
    });
    expect(rep.replenished).toBe(true);
    expect(rep.payload?.oneTimePreKeys).toHaveLength(30);
    expect(rep.payload?.oneTimePreKeys[0].id).toBe(26);

    const afterKeys = await getAllPreKeys(db);
    expect(afterKeys).toHaveLength(45); // 15 remaining + 30 replenished
    db.close();
    engine.stopBackgroundMaintenance();
  });

  it('9. Worker RPC round-trips all methods (DM, Group, Safety Number, Local Messages, Reset)', async () => {
    const dbAlice = trackDb('rpc_alice');
    const dbBob = trackDb('rpc_bob');

    const aliceEngine = createEngine(dbAlice);
    const bobEngine = createEngine(dbBob);

    const { client: aliceRpc } = createRpcBridge(aliceEngine);
    const { client: bobRpc } = createRpcBridge(bobEngine);

    await aliceRpc.init({ userId: 'alice' });
    await bobRpc.init({ userId: 'bob' });

    const aliceBundle = await aliceRpc.generateIdentity({
      userId: 'alice',
      preKeyCount: 25,
    });
    const bobBundle = await bobRpc.generateIdentity({
      userId: 'bob',
      preKeyCount: 25,
    });

    // 1:1 X3DH + Double Ratchet encrypt/decrypt over RPC
    expect(
      await aliceRpc.hasSession({
        peerUserId: 'bob',
        peerDeviceId: bobBundle.deviceId,
      })
    ).toBe(false);

    const enc1 = await aliceRpc.encrypt({
      recipientUserId: 'bob',
      plaintext: 'Hello Bob via PQ Signal RPC!',
      peerBundle: bobBundle,
    });
    expect(
      await aliceRpc.hasSession({
        peerUserId: 'bob',
        peerDeviceId: bobBundle.deviceId,
      })
    ).toBe(true);

    const dec1 = await bobRpc.decrypt({
      senderUserId: 'alice',
      envelope: enc1.envelope,
    });
    expect(dec1.plaintext).toBe('Hello Bob via PQ Signal RPC!');
    expect(dec1.oneTimePreKeyId).toBe(bobBundle.oneTimePreKeys[0].id);

    // Reply message reuses established Double Ratchet without peerBundle
    const enc2 = await bobRpc.encrypt({
      recipientUserId: 'alice',
      recipientDeviceId: aliceBundle.deviceId,
      plaintext: 'Loud and clear, Alice!',
    });
    const dec2 = await aliceRpc.decrypt({
      senderUserId: 'bob',
      envelope: enc2.envelope,
    });
    expect(dec2.plaintext).toBe('Loud and clear, Alice!');

    // Group Sender Keys over RPC
    const skdm = await aliceRpc.createGroupSenderKey({ groupId: 'grp-1' });
    await bobRpc.processGroupSenderKey({
      groupId: 'grp-1',
      senderUserId: 'alice',
      senderDeviceId: aliceBundle.deviceId,
      distributionId: skdm.distributionId,
      distributionMessage: skdm.distributionMessage,
    });
    const grpEnv = await aliceRpc.encryptGroup({
      groupId: 'grp-1',
      plaintext: 'Group message E2E',
    });
    const grpDec = await bobRpc.decryptGroup({
      groupId: 'grp-1',
      senderUserId: 'alice',
      envelope: grpEnv,
    });
    expect(grpDec.plaintext).toBe('Group message E2E');

    // Safety number computation & scannable fingerprint cross-verification over RPC
    const snAlice = await aliceRpc.getSafetyNumber({
      peerUserId: 'bob',
      peerIdentityPublicKey: bobBundle.identityPublicKey,
    });
    const snBob = await bobRpc.getSafetyNumber({
      peerUserId: 'alice',
      peerIdentityPublicKey: aliceBundle.identityPublicKey,
    });
    expect(snAlice.displayable).toBe(snBob.displayable);
    expect(snAlice.formatted.split(' ')).toHaveLength(12);
    expect(
      await aliceRpc.verifySafetyNumber({
        peerUserId: 'bob',
        peerIdentityPublicKey: bobBundle.identityPublicKey,
        scannedBase64: snBob.scannableBase64,
      })
    ).toBe(true);

    // Local encrypted message RPC storage & lookup
    await aliceRpc.storeLocalMessage({
      id: 'local-1',
      conversationId: 'conv-bob',
      senderId: 'alice',
      body: 'Stored encrypted locally',
      sentAt: '2026-12-03T15:10:00.000Z',
    });
    const loadedLocal = await aliceRpc.loadLocalMessage('local-1');
    expect(loadedLocal?.body).toBe('Stored encrypted locally');
    const convMsgs = await aliceRpc.loadConversationLocalMessages('conv-bob');
    expect(convMsgs).toHaveLength(1);
    await aliceRpc.deleteLocalMessage('local-1');
    expect(await aliceRpc.loadLocalMessage('local-1')).toBeNull();

    // Reset clears identity
    await aliceRpc.reset();
    const afterReset = await aliceRpc.init({ userId: 'alice' });
    expect(afterReset.hasIdentity).toBe(false);

    aliceRpc.terminate();
    bobRpc.terminate();
    aliceEngine.stopBackgroundMaintenance();
    bobEngine.stopBackgroundMaintenance();
  });

  it('10. Main thread never receives private key material over RPC', async () => {
    const dbName = trackDb('no_priv_leak');
    const engine = createEngine(dbName);
    const { client, sentResponses } = createRpcBridge(engine);

    await client.init({ userId: 'alice' });
    await client.generateIdentity({ userId: 'alice', preKeyCount: 10 });
    await client.rotateSignedPreKey({ force: true });
    await client.replenishPreKeys({ minPoolSize: 99, batchSize: 5 });

    // Read actual private identity record from IDB and verify none of its private bytes crossed RPC
    const db = await openCryptoDatabase(dbName);
    const idRecord = await db.get(STORE_NAMES.SIGNAL_IDENTITY, 'current');
    db.close();

    const serializedResponses = JSON.stringify(sentResponses);
    const lowerJson = serializedResponses.toLowerCase();

    expect(lowerJson).not.toContain('privatekey');
    expect(lowerJson).not.toContain('private_key');
    expect(lowerJson).not.toContain('identitykeypair');
    expect(lowerJson).not.toContain('secret');

    // Ensure full serialized IdentityKeyPair bytes (which embed the private key) never appear in RPC output
    const privKeyPairB64 = Buffer.from(idRecord.identityKeyPair).toString(
      'base64'
    );
    expect(serializedResponses).not.toContain(privKeyPairB64);

    client.terminate();
    engine.stopBackgroundMaintenance();
  });
});
