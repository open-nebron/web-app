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
  decodeSafetyQrPayload,
  encodeSafetyQrPayload,
  generateSafetyQrDataUrl,
  inspectPeerIdentity,
  markPeerManuallyVerified,
  verifyPeerSafetyByQr,
} from '@/lib/crypto/safety-verification';
import type { DmKeysApi } from '@/lib/crypto/dm-e2e';
import type { KeyBundlePublishPayload } from '@/lib/crypto/types';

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

describe('E2E-6 Safety Number Verification, QR Codes & Identity Change Detection', () => {
  const engines: CryptoEngine[] = [];
  const dbs: string[] = [];

  beforeEach(async () => {
    for (const eng of engines) {
      eng.close();
    }
    engines.length = 0;
    for (const name of dbs) {
      await deleteCryptoDatabase(name);
    }
    dbs.length = 0;
  });

  function makeUser(label: string) {
    const dbName = `e2e6_${label}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    dbs.push(dbName);
    const engine = new CryptoEngine({ dbName, wasmInput: WASM_INPUT });
    engines.push(engine);
    const rpc = createRpcBridge(engine);
    return { engine, rpc, dbName };
  }

  function makeKeysApi(
    map: Map<string, KeyBundlePublishPayload>
  ): Pick<DmKeysApi, 'getUserKeys'> {
    return {
      async getUserKeys(userId: string) {
        const b = map.get(userId);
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
    };
  }

  it('generates symmetric 60-digit safety numbers, encodes/verifies QR payloads, and persists verified state across reload', async () => {
    const alice = makeUser('alice');
    const bob = makeUser('bob');
    const charlie = makeUser('charlie');

    await Promise.all([
      alice.rpc.init({ userId: 'alice' }),
      bob.rpc.init({ userId: 'bob' }),
      charlie.rpc.init({ userId: 'charlie' }),
    ]);

    const bAlice = await alice.rpc.generateIdentity({ userId: 'alice', preKeyCount: 5 });
    const bBob = await bob.rpc.generateIdentity({ userId: 'bob', preKeyCount: 5 });
    const bCharlie = await charlie.rpc.generateIdentity({ userId: 'charlie', preKeyCount: 5 });

    const dir = new Map<string, KeyBundlePublishPayload>([
      ['alice', bAlice],
      ['bob', bBob],
      ['charlie', bCharlie],
    ]);
    const keysApi = makeKeysApi(dir);

    const aliceView = await inspectPeerIdentity({
      client: alice.rpc,
      keysApi,
      peerUserId: 'bob',
    });
    const bobView = await inspectPeerIdentity({
      client: bob.rpc,
      keysApi,
      peerUserId: 'alice',
    });

    // 1. Symmetric 60-digit formatted safety number
    expect(aliceView.safetyNumber.displayable).toHaveLength(60);
    expect(aliceView.safetyNumber.formatted.split(' ')).toHaveLength(12);
    expect(aliceView.safetyNumber.displayable).toBe(
      bobView.safetyNumber.displayable
    );
    expect(aliceView.verification.verified).toBe(false);
    expect(aliceView.verification.identityChanged).toBe(false);

    // 2. QR code encodes scannable fingerprint and validates correctly
    const encodedQr = encodeSafetyQrPayload({
      peerUserId: 'alice',
      scannableBase64: bobView.safetyNumber.scannableBase64,
    });
    const decoded = decodeSafetyQrPayload(encodedQr);
    expect(decoded?.scannableBase64).toBe(bobView.safetyNumber.scannableBase64);

    const dataUrl = await generateSafetyQrDataUrl({
      peerUserId: 'bob',
      scannableBase64: aliceView.safetyNumber.scannableBase64,
    });
    expect(dataUrl.startsWith('data:image/png;base64,')).toBe(true);

    // Wrong peer's scannable QR must fail verification
    const charlieSn = await charlie.rpc.getSafetyNumber({
      peerUserId: 'bob',
      peerIdentityPublicKey: bBob.identityPublicKey,
    });
    const badVerify = await verifyPeerSafetyByQr({
      client: alice.rpc,
      peerUserId: 'bob',
      peerIdentityPublicKey: bBob.identityPublicKey,
      scannedText: charlieSn.scannableBase64,
    });
    expect(badVerify.matched).toBe(false);
    expect(badVerify.verification?.verified).toBe(false);

    // Bob's real scannable QR succeeds and marks verified locally
    const okVerify = await verifyPeerSafetyByQr({
      client: alice.rpc,
      peerUserId: 'bob',
      peerIdentityPublicKey: bBob.identityPublicKey,
      scannedText: encodedQr,
    });
    expect(okVerify.matched).toBe(true);
    expect(okVerify.verification?.verified).toBe(true);

    // 3. Reload Alice's worker -> verification state persists across reload
    alice.engine.close();
    const aliceReloaded = new CryptoEngine({
      dbName: alice.dbName,
      wasmInput: WASM_INPUT,
    });
    engines.push(aliceReloaded);
    const aliceReloadedRpc = createRpcBridge(aliceReloaded);
    await aliceReloadedRpc.init({ userId: 'alice' });

    const persisted = await inspectPeerIdentity({
      client: aliceReloadedRpc,
      keysApi,
      peerUserId: 'bob',
    });
    expect(persisted.verification.verified).toBe(true);
    expect(persisted.verification.identityChanged).toBe(false);
  });

  it('detects peer identity key change, clears verified badge, and allows manual re-verification or acknowledgment', async () => {
    const alice = makeUser('alice_chg');
    const bobInitial = makeUser('bob_init');
    const bobReinstalled = makeUser('bob_reinstalled');

    await Promise.all([
      alice.rpc.init({ userId: 'alice' }),
      bobInitial.rpc.init({ userId: 'bob' }),
      bobReinstalled.rpc.init({ userId: 'bob' }),
    ]);

    const bAlice = await alice.rpc.generateIdentity({ userId: 'alice', preKeyCount: 5 });
    const bBob1 = await bobInitial.rpc.generateIdentity({ userId: 'bob', preKeyCount: 5 });
    const bBob2 = await bobReinstalled.rpc.generateIdentity({ userId: 'bob', preKeyCount: 5 });

    const dir = new Map<string, KeyBundlePublishPayload>([
      ['alice', bAlice],
      ['bob', bBob1],
    ]);
    const keysApi = makeKeysApi(dir);

    // Manually verify initial identity
    await markPeerManuallyVerified({
      client: alice.rpc,
      peerUserId: 'bob',
      peerIdentityPublicKey: bBob1.identityPublicKey,
      verified: true,
    });

    const initialCheck = await inspectPeerIdentity({
      client: alice.rpc,
      keysApi,
      peerUserId: 'bob',
    });
    expect(initialCheck.verification.verified).toBe(true);
    expect(initialCheck.verification.identityChanged).toBe(false);

    // Bob reinstalls -> new identity key published on key server
    dir.set('bob', bBob2);

    const changedCheck = await inspectPeerIdentity({
      client: alice.rpc,
      keysApi,
      peerUserId: 'bob',
    });
    expect(changedCheck.verification.identityChanged).toBe(true);
    expect(changedCheck.verification.verified).toBe(false);
    expect(changedCheck.verification.previousIdentityPublicKey).toBe(
      bBob1.identityPublicKey
    );

    // Acknowledge warning without marking verified yet
    const acked = await alice.rpc.acknowledgeIdentityChange({
      peerUserId: 'bob',
      peerIdentityPublicKey: bBob2.identityPublicKey,
    });
    expect(acked.identityChanged).toBe(false);
    expect(acked.verified).toBe(false);

    // Re-verify new key -> verified restored
    const reVerified = await markPeerManuallyVerified({
      client: alice.rpc,
      peerUserId: 'bob',
      peerIdentityPublicKey: bBob2.identityPublicKey,
      verified: true,
    });
    expect(reVerified.verified).toBe(true);
    expect(reVerified.identityChanged).toBe(false);
  });
});
