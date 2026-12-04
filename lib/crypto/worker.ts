/// <reference lib="webworker" />

import initSignal, {
  WasmPrivateKey,
  WasmPublicKey,
  WasmIdentityKeyPair,
  WasmProtocolAddress,
  WasmInMemIdentityKeyStore,
  WasmInMemSessionStore,
  WasmInMemPreKeyStore,
  WasmInMemSignedPreKeyStore,
  WasmInMemKyberPreKeyStore,
  WasmInMemSenderKeyStore,
  generateRegistrationId,
  generatePreKeys,
  generateSignedPreKey,
  generateKyberPreKey,
  processPreKeyBundle,
  encryptMessage,
  decryptMessage,
  createSenderKeyDistribution,
  processSenderKeyDistribution,
  encryptGroupMessage,
  decryptGroupMessage,
  generateSafetyNumber,
  verifyScannableFingerprint,
} from '@getmaapp/signal-wasm';
import type { IDBPDatabase } from 'idb';
import {
  CRYPTO_DB_NAME,
  clearCryptoDatabase,
  deletePreKey,
  getAllKyberPreKeys,
  getAllPreKeys,
  getAllSenderKeys,
  getAllSessions,
  getAllSignedPreKeys,
  getIdentity,
  getMeta,
  openCryptoDatabase,
  saveIdentity,
  saveKyberPreKey,
  savePreKeys,
  saveSenderKey,
  saveSession,
  saveSignedPreKey,
  setMeta,
} from '@/lib/crypto/storage';
import {
  encryptAndQueueOfflineMessage,
  getOrCreateLocalEncryptionKey,
  listDecryptedOfflineMessages,
  loadConversationEncryptedMessages,
  loadEncryptedMessage,
  persistEncryptedMessage,
  removeEncryptedMessage,
  removeQueuedOfflineMessage,
  searchLocalEncryptedMessages,
  type LocalMessagePlaintext,
} from '@/lib/crypto/local-store';
import type {
  CryptoWorkerEvent,
  CryptoWorkerMethod,
  CryptoWorkerRequest,
  CryptoWorkerResponse,
  DecryptResult,
  EncryptResult,
  GroupCiphertextEnvelope,
  GroupSenderKeyResult,
  InitResult,
  KeyBundlePublishPayload,
  KeyReplenishPayload,
  OfflineOutboxItem,
  PeerDeviceKeyBundle,
  PeerVerificationState,
  SafetyNumberResult,
  SignalCiphertextEnvelope,
} from '@/lib/crypto/types';

export const SIGNED_PREKEY_ROTATION_MS = 7 * 24 * 60 * 60 * 1000;
export const PREKEY_REPLENISH_THRESHOLD = 20;
export const PREKEY_BATCH_SIZE = 50;

let wasmInitPromise: Promise<void> | null = null;

export async function ensureSignalWasmInitialized(
  wasmInput?: unknown
): Promise<void> {
  if (!wasmInitPromise) {
    wasmInitPromise = (async () => {
      if (wasmInput !== undefined) {
        await initSignal(wasmInput as Parameters<typeof initSignal>[0]);
      } else if (
        typeof self !== 'undefined' &&
        typeof self.location?.origin === 'string' &&
        self.location.origin.startsWith('http')
      ) {
        await initSignal({
          module_or_path: `${self.location.origin}/wasm/signal_wasm_bg.wasm`,
        });
      } else {
        await initSignal();
      }
    })();
  }
  await wasmInitPromise;
}

export function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function base64ToUint8(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Deterministically maps a string deviceId UUID into a valid Signal numeric device ID (1..127).
 */
export function deviceIdToSignalNumber(deviceId: string): number {
  let hash = 2166136261;
  for (let i = 0; i < deviceId.length; i++) {
    hash ^= deviceId.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 127) + 1;
}

function addressKey(name: string, signalDeviceId: number): string {
  return `${name}::${signalDeviceId}`;
}

function parseAddressKey(key: string): WasmProtocolAddress {
  const idx = key.lastIndexOf('::');
  const name = key.slice(0, idx);
  const devId = Number(key.slice(idx + 2));
  return new WasmProtocolAddress(name, devId);
}

function formatSafetyNumber(displayable: string): string {
  const groups = displayable.match(/.{1,5}/g);
  return groups ? groups.join(' ') : displayable;
}

function stripPublicKeyHeader(serialized: Uint8Array): Uint8Array {
  // Verify deserialization succeeds, keeping standard Signal public key serialization intact
  WasmPublicKey.deserialize(serialized);
  return serialized;
}

export interface EngineOptions {
  dbName?: string;
  wasmInput?: unknown;
  onEvent?: (evt: CryptoWorkerEvent) => void;
}

export interface EncryptParams {
  recipientUserId: string;
  plaintext: string;
  peerBundle?: PeerDeviceKeyBundle;
  recipientDeviceId?: string;
}

export interface DecryptParams {
  senderUserId: string;
  envelope: SignalCiphertextEnvelope;
}

/**
 * Dedicated crypto engine owning all Signal Protocol stores and WebCrypto local storage.
 * Private key material never leaves this class.
 */
export class CryptoEngine {
  private readonly dbName: string;
  private readonly wasmInput?: unknown;
  private readonly onEvent?: (evt: CryptoWorkerEvent) => void;

  private db: IDBPDatabase | null = null;
  private userId: string | null = null;
  private deviceId: string | null = null;
  private registrationId: number | null = null;
  private identityKeyPair: WasmIdentityKeyPair | null = null;
  private identityPublicKeyB64: string | null = null;
  private signedPreKeyCreatedAt: number | null = null;

  private identityStore: WasmInMemIdentityKeyStore | null = null;
  private sessionStore: WasmInMemSessionStore | null = null;
  private preKeyStore: WasmInMemPreKeyStore | null = null;
  private signedPreKeyStore: WasmInMemSignedPreKeyStore | null = null;
  private kyberPreKeyStore: WasmInMemKyberPreKeyStore | null = null;
  private senderKeyStore: WasmInMemSenderKeyStore | null = null;

  private rotationTimer: ReturnType<typeof setInterval> | null = null;

  constructor(options: EngineOptions = {}) {
    this.dbName = options.dbName ?? CRYPTO_DB_NAME;
    this.wasmInput = options.wasmInput;
    this.onEvent = options.onEvent;
  }

  private async getDb(): Promise<IDBPDatabase> {
    if (!this.db) {
      this.db = await openCryptoDatabase(this.dbName);
    }
    return this.db;
  }

  private resetInMemoryStores(): {
    sessionStore: WasmInMemSessionStore;
    preKeyStore: WasmInMemPreKeyStore;
    signedPreKeyStore: WasmInMemSignedPreKeyStore;
    kyberPreKeyStore: WasmInMemKyberPreKeyStore;
    senderKeyStore: WasmInMemSenderKeyStore;
  } {
    this.deviceId = null;
    this.registrationId = null;
    this.identityKeyPair = null;
    this.identityPublicKeyB64 = null;
    this.signedPreKeyCreatedAt = null;
    this.identityStore = null;
    const sessionStore = new WasmInMemSessionStore();
    const preKeyStore = new WasmInMemPreKeyStore();
    const signedPreKeyStore = new WasmInMemSignedPreKeyStore();
    const kyberPreKeyStore = new WasmInMemKyberPreKeyStore();
    const senderKeyStore = new WasmInMemSenderKeyStore();
    this.sessionStore = sessionStore;
    this.preKeyStore = preKeyStore;
    this.signedPreKeyStore = signedPreKeyStore;
    this.kyberPreKeyStore = kyberPreKeyStore;
    this.senderKeyStore = senderKeyStore;
    return {
      sessionStore,
      preKeyStore,
      signedPreKeyStore,
      kyberPreKeyStore,
      senderKeyStore,
    };
  }

  private requireIdentity(): {
    userId: string;
    deviceId: string;
    registrationId: number;
    identityKeyPair: WasmIdentityKeyPair;
    identityStore: WasmInMemIdentityKeyStore;
    sessionStore: WasmInMemSessionStore;
    preKeyStore: WasmInMemPreKeyStore;
    signedPreKeyStore: WasmInMemSignedPreKeyStore;
    kyberPreKeyStore: WasmInMemKyberPreKeyStore;
    senderKeyStore: WasmInMemSenderKeyStore;
    localAddress: WasmProtocolAddress;
  } {
    if (
      !this.userId ||
      !this.deviceId ||
      this.registrationId === null ||
      !this.identityKeyPair ||
      !this.identityStore ||
      !this.sessionStore ||
      !this.preKeyStore ||
      !this.signedPreKeyStore ||
      !this.kyberPreKeyStore ||
      !this.senderKeyStore
    ) {
      throw new Error('Crypto identity is not initialized');
    }
    return {
      userId: this.userId,
      deviceId: this.deviceId,
      registrationId: this.registrationId,
      identityKeyPair: this.identityKeyPair,
      identityStore: this.identityStore,
      sessionStore: this.sessionStore,
      preKeyStore: this.preKeyStore,
      signedPreKeyStore: this.signedPreKeyStore,
      kyberPreKeyStore: this.kyberPreKeyStore,
      senderKeyStore: this.senderKeyStore,
      localAddress: new WasmProtocolAddress(
        this.userId,
        deviceIdToSignalNumber(this.deviceId)
      ),
    };
  }

  async init(params: { userId?: string } = {}): Promise<InitResult> {
    await ensureSignalWasmInitialized(this.wasmInput);
    const db = await this.getDb();

    const {
      sessionStore,
      preKeyStore,
      signedPreKeyStore,
      kyberPreKeyStore,
      senderKeyStore,
    } = this.resetInMemoryStores();
    if (params.userId) {
      this.userId = params.userId;
    }

    const identity = await getIdentity(db);
    if (!identity) {
      return {
        initialized: true,
        hasIdentity: false,
        deviceId: null,
        registrationId: null,
        identityPublicKey: null,
        signedPreKeyCreatedAt: null,
        oneTimePreKeyCount: 0,
        needsSignedPreKeyRotation: false,
        needsPreKeyReplenishment: false,
      };
    }

    if (params.userId && identity.userId !== params.userId) {
      // Different authenticated user logged into same browser profile -> clear stale E2E state
      await clearCryptoDatabase(db);
      this.userId = params.userId;
      return {
        initialized: true,
        hasIdentity: false,
        deviceId: null,
        registrationId: null,
        identityPublicKey: null,
        signedPreKeyCreatedAt: null,
        oneTimePreKeyCount: 0,
        needsSignedPreKeyRotation: false,
        needsPreKeyReplenishment: false,
      };
    }

    this.userId = identity.userId;
    this.deviceId = identity.deviceId;
    this.registrationId = identity.registrationId;
    this.identityPublicKeyB64 = identity.identityPublicKey;
    this.identityKeyPair = WasmIdentityKeyPair.deserialize(
      new Uint8Array(identity.identityKeyPair)
    );
    this.identityStore = new WasmInMemIdentityKeyStore(
      this.identityKeyPair,
      this.registrationId
    );

    await getOrCreateLocalEncryptionKey(db, this.deviceId);

    const [sessions, preKeys, signedPreKeys, kyberPreKeys, senderKeys] =
      await Promise.all([
        getAllSessions(db),
        getAllPreKeys(db),
        getAllSignedPreKeys(db),
        getAllKyberPreKeys(db),
        getAllSenderKeys(db),
      ]);

    for (const row of sessions) {
      await sessionStore.import_session(
        parseAddressKey(row.addressKey),
        new Uint8Array(row.serializedSession)
      );
    }
    for (const row of preKeys) {
      await preKeyStore.import_pre_key(
        row.preKeyId,
        new Uint8Array(row.serializedPreKey)
      );
    }
    for (const row of signedPreKeys) {
      await signedPreKeyStore.import_signed_pre_key(
        row.signedPreKeyId,
        new Uint8Array(row.serialized)
      );
    }
    for (const row of kyberPreKeys) {
      await kyberPreKeyStore.import_kyber_pre_key(
        row.kyberPreKeyId,
        new Uint8Array(row.serialized)
      );
    }
    const kyberUsage = await getMeta<Uint8Array>(db, 'kyber_usage');
    if (kyberUsage) {
      kyberPreKeyStore.import_kyber_usage(new Uint8Array(kyberUsage));
    }
    for (const row of senderKeys) {
      await senderKeyStore.import_sender_key(
        parseAddressKey(row.senderAddressKey),
        row.distributionId,
        new Uint8Array(row.serializedSenderKey)
      );
    }

    const spkCreatedAt =
      (await getMeta<number>(db, 'signedPreKeyCreatedAt')) ??
      identity.createdAt;
    this.signedPreKeyCreatedAt = spkCreatedAt;

    const now = Date.now();
    const needsSignedPreKeyRotation =
      now - spkCreatedAt >= SIGNED_PREKEY_ROTATION_MS;
    const needsPreKeyReplenishment =
      preKeys.length < PREKEY_REPLENISH_THRESHOLD;

    this.startBackgroundMaintenance();

    return {
      initialized: true,
      hasIdentity: true,
      deviceId: this.deviceId,
      registrationId: this.registrationId,
      identityPublicKey: this.identityPublicKeyB64,
      signedPreKeyCreatedAt: this.signedPreKeyCreatedAt,
      oneTimePreKeyCount: preKeys.length,
      needsSignedPreKeyRotation,
      needsPreKeyReplenishment,
    };
  }

  /**
   * Generates a fresh Signal identity, signed prekey, Kyber prekey, initial OTP batch, and AES-GCM local key.
   * Returns ONLY public key registration material suitable for POST /keys/publish.
   */
  async generateIdentity(params: {
    userId?: string;
    deviceId?: string;
    preKeyCount?: number;
  } = {}): Promise<KeyBundlePublishPayload> {
    await ensureSignalWasmInitialized(this.wasmInput);
    const db = await this.getDb();

    const userId = params.userId ?? this.userId;
    if (!userId) {
      throw new Error('userId is required to generate an E2E identity');
    }

    const existing = await getIdentity(db);
    if (existing && existing.userId === userId) {
      await this.init({ userId });
      // Existing identity should not be silently overwritten; caller can call reset() explicitly.
      throw new Error('Identity already exists for this user');
    }

    await clearCryptoDatabase(db);
    const {
      sessionStore,
      preKeyStore,
      signedPreKeyStore,
      kyberPreKeyStore,
      senderKeyStore,
    } = this.resetInMemoryStores();

    const priv = WasmPrivateKey.generate();
    const pub = priv.getPublicKey();
    const identityKeyPair = new WasmIdentityKeyPair(pub, priv);
    const registrationId = generateRegistrationId();
    const deviceId = params.deviceId ?? crypto.randomUUID();

    this.userId = userId;
    this.deviceId = deviceId;
    this.registrationId = registrationId;
    this.identityKeyPair = identityKeyPair;
    this.identityPublicKeyB64 = uint8ToBase64(pub.serialize());
    this.identityStore = new WasmInMemIdentityKeyStore(
      identityKeyPair,
      registrationId
    );

    const preKeyBatchSize = Math.min(
      Math.max(params.preKeyCount ?? PREKEY_BATCH_SIZE, 1),
      100
    );
    const preKeys = await generatePreKeys(1, preKeyBatchSize, preKeyStore);
    const signedPreKey = await generateSignedPreKey(
      1,
      identityKeyPair,
      signedPreKeyStore
    );
    const kyberPreKey = await generateKyberPreKey(
      1,
      identityKeyPair,
      kyberPreKeyStore
    );

    const now = Date.now();
    this.signedPreKeyCreatedAt = now;

    await saveIdentity(db, {
      id: 'current',
      userId,
      deviceId,
      identityKeyPair: identityKeyPair.serialize(),
      identityPublicKey: this.identityPublicKeyB64,
      registrationId,
      createdAt: now,
    });

    await savePreKeys(
      db,
      preKeys.map((pk) => ({
        preKeyId: pk.id,
        serializedPreKey: pk.record,
        publicKey: uint8ToBase64(pk.public_key),
      }))
    );

    await saveSignedPreKey(db, {
      signedPreKeyId: signedPreKey.id,
      serialized: signedPreKey.record,
      publicKey: uint8ToBase64(signedPreKey.public_key),
      signature: uint8ToBase64(signedPreKey.signature),
      createdAt: now,
    });

    await saveKyberPreKey(db, {
      kyberPreKeyId: kyberPreKey.id,
      serialized: kyberPreKey.record,
      publicKey: uint8ToBase64(kyberPreKey.public_key),
      signature: uint8ToBase64(kyberPreKey.signature),
      createdAt: now,
    });

    await setMeta(db, 'nextPreKeyId', preKeyBatchSize + 1);
    await setMeta(db, 'nextSignedPreKeyId', 2);
    await setMeta(db, 'nextKyberPreKeyId', 2);
    await setMeta(db, 'signedPreKeyCreatedAt', now);
    await setMeta(db, 'activeSignedPreKeyId', signedPreKey.id);
    await setMeta(db, 'activeKyberPreKeyId', kyberPreKey.id);

    await getOrCreateLocalEncryptionKey(db, deviceId);
    this.startBackgroundMaintenance();

    return {
      deviceId,
      identityPublicKey: this.identityPublicKeyB64,
      signedPreKey: {
        id: signedPreKey.id,
        publicKey: uint8ToBase64(signedPreKey.public_key),
        signature: uint8ToBase64(signedPreKey.signature),
      },
      oneTimePreKeys: preKeys.map((pk) => ({
        id: pk.id,
        publicKey: uint8ToBase64(pk.public_key),
      })),
      kyberPreKey: {
        id: kyberPreKey.id,
        publicKey: uint8ToBase64(kyberPreKey.public_key),
        signature: uint8ToBase64(kyberPreKey.signature),
      },
      registrationId,
    };
  }

  async hasSession(params: {
    peerUserId: string;
    peerDeviceId: string;
  }): Promise<boolean> {
    if (!this.sessionStore) return false;
    const peerAddr = new WasmProtocolAddress(
      params.peerUserId,
      deviceIdToSignalNumber(params.peerDeviceId)
    );
    return this.sessionStore.has_session(peerAddr);
  }

  async establishSession(params: {
    peerUserId: string;
    peerBundle: PeerDeviceKeyBundle;
  }): Promise<{ established: boolean; consumedOneTimePreKeyId?: number }> {
    await ensureSignalWasmInitialized(this.wasmInput);
    const { identityStore, sessionStore, localAddress } = this.requireIdentity();
    const db = await this.getDb();

    const peerAddr = new WasmProtocolAddress(
      params.peerUserId,
      deviceIdToSignalNumber(params.peerBundle.deviceId)
    );

    if (await sessionStore.has_session(peerAddr)) {
      return { established: false };
    }

    const peerIdentityPub = WasmPublicKey.deserialize(
      stripPublicKeyHeader(base64ToUint8(params.peerBundle.identityPublicKey))
    );
    const signedPreKeyPub = WasmPublicKey.deserialize(
      base64ToUint8(params.peerBundle.signedPreKey.publicKey)
    );
    const signedPreKeySig = base64ToUint8(
      params.peerBundle.signedPreKey.signature
    );
    const firstOtp = params.peerBundle.oneTimePreKeys[0];
    const kyberPreKeyPub = base64ToUint8(
      params.peerBundle.kyberPreKey.publicKey
    );
    const kyberPreKeySig = base64ToUint8(
      params.peerBundle.kyberPreKey.signature
    );

    await processPreKeyBundle(
      peerAddr,
      localAddress,
      params.peerBundle.registrationId,
      peerIdentityPub,
      params.peerBundle.signedPreKey.id,
      signedPreKeyPub,
      signedPreKeySig,
      firstOtp ? firstOtp.id : undefined,
      firstOtp ? base64ToUint8(firstOtp.publicKey) : undefined,
      params.peerBundle.kyberPreKey.id,
      kyberPreKeyPub,
      kyberPreKeySig,
      sessionStore,
      identityStore
    );

    const exportedSession = await sessionStore.export_session(peerAddr);
    if (exportedSession) {
      await saveSession(db, {
        addressKey: addressKey(
          params.peerUserId,
          deviceIdToSignalNumber(params.peerBundle.deviceId)
        ),
        serializedSession: exportedSession,
        updatedAt: Date.now(),
      });
    }

    return {
      established: true,
      ...(firstOtp ? { consumedOneTimePreKeyId: firstOtp.id } : {}),
    };
  }

  async encrypt(params: EncryptParams): Promise<EncryptResult> {
    await ensureSignalWasmInitialized(this.wasmInput);
    const { deviceId, identityStore, sessionStore, localAddress } =
      this.requireIdentity();
    const db = await this.getDb();

    const targetDeviceId =
      params.peerBundle?.deviceId ?? params.recipientDeviceId;
    if (!targetDeviceId) {
      throw new Error(
        'recipientDeviceId or peerBundle is required for encryption'
      );
    }

    const peerAddr = new WasmProtocolAddress(
      params.recipientUserId,
      deviceIdToSignalNumber(targetDeviceId)
    );

    if (!(await sessionStore.has_session(peerAddr))) {
      if (!params.peerBundle) {
        throw new Error(
          `No Signal session for ${params.recipientUserId}:${targetDeviceId} and no peerBundle supplied`
        );
      }
      await this.establishSession({
        peerUserId: params.recipientUserId,
        peerBundle: params.peerBundle,
      });
    }

    const plaintextBytes = new TextEncoder().encode(params.plaintext);
    const ciphertext = await encryptMessage(
      plaintextBytes,
      peerAddr,
      localAddress,
      sessionStore,
      identityStore
    );

    const exportedSession = await sessionStore.export_session(peerAddr);
    if (exportedSession) {
      await saveSession(db, {
        addressKey: addressKey(
          params.recipientUserId,
          deviceIdToSignalNumber(targetDeviceId)
        ),
        serializedSession: exportedSession,
        updatedAt: Date.now(),
      });
    }

    const remainingPreKeys = await getAllPreKeys(db);
    const spkCreatedAt = this.signedPreKeyCreatedAt ?? Date.now();
    const needsPreKeyReplenishment =
      remainingPreKeys.length < PREKEY_REPLENISH_THRESHOLD;
    const needsSignedPreKeyRotation =
      Date.now() - spkCreatedAt >= SIGNED_PREKEY_ROTATION_MS;

    return {
      envelope: {
        type: ciphertext.message_type,
        ciphertext: uint8ToBase64(ciphertext.body),
        senderDeviceId: deviceId,
      },
      needsPreKeyReplenishment,
      needsSignedPreKeyRotation,
    };
  }

  async decrypt(params: DecryptParams): Promise<DecryptResult> {
    await ensureSignalWasmInitialized(this.wasmInput);
    const {
      identityStore,
      sessionStore,
      preKeyStore,
      signedPreKeyStore,
      kyberPreKeyStore,
      localAddress,
    } = this.requireIdentity();
    const db = await this.getDb();

    const senderSignalDevId = deviceIdToSignalNumber(
      params.envelope.senderDeviceId
    );
    const senderAddr = new WasmProtocolAddress(
      params.senderUserId,
      senderSignalDevId
    );

    const ctBytes = base64ToUint8(params.envelope.ciphertext);
    const res = await decryptMessage(
      ctBytes,
      params.envelope.type,
      senderAddr,
      localAddress,
      sessionStore,
      identityStore,
      preKeyStore,
      signedPreKeyStore,
      kyberPreKeyStore
    );

    const exportedSession = await sessionStore.export_session(senderAddr);
    if (exportedSession) {
      await saveSession(db, {
        addressKey: addressKey(params.senderUserId, senderSignalDevId),
        serializedSession: exportedSession,
        updatedAt: Date.now(),
      });
    }

    if (res.oneTimePreKeyId !== undefined) {
      await deletePreKey(db, res.oneTimePreKeyId);
    }

    if (res.kyberPreKeyId !== undefined) {
      const usage = kyberPreKeyStore.export_kyber_usage();
      await setMeta(db, 'kyber_usage', usage);
    }

    return {
      plaintext: new TextDecoder().decode(res.plaintext),
      oneTimePreKeyId: res.oneTimePreKeyId,
      kyberPreKeyId: res.kyberPreKeyId,
      signedPreKeyId: res.signedPreKeyId,
    };
  }

  async createGroupSenderKey(params: {
    groupId: string;
    distributionId?: string;
  }): Promise<GroupSenderKeyResult> {
    await ensureSignalWasmInitialized(this.wasmInput);
    const { userId, deviceId, senderKeyStore, localAddress } =
      this.requireIdentity();
    const db = await this.getDb();

    const metaKey = `group_dist::${params.groupId}`;
    let distributionId =
      params.distributionId ?? (await getMeta<string>(db, metaKey));
    if (!distributionId) {
      distributionId = crypto.randomUUID();
    }
    await setMeta(db, metaKey, distributionId);

    const skdm = await createSenderKeyDistribution(
      localAddress,
      distributionId,
      senderKeyStore
    );

    const selfSenderAddrKey = addressKey(
      userId,
      deviceIdToSignalNumber(deviceId)
    );
    const exported = await senderKeyStore.export_sender_key(
      localAddress,
      distributionId
    );
    if (exported) {
      await saveSenderKey(db, {
        key: `${selfSenderAddrKey}::${distributionId}`,
        groupId: params.groupId,
        senderAddressKey: selfSenderAddrKey,
        distributionId,
        serializedSenderKey: exported,
        updatedAt: Date.now(),
      });
    }

    return {
      distributionId,
      senderDeviceId: deviceId,
      distributionMessage: uint8ToBase64(skdm),
    };
  }

  async processGroupSenderKey(params: {
    groupId: string;
    senderUserId: string;
    senderDeviceId: string;
    distributionId: string;
    distributionMessage: string;
  }): Promise<void> {
    await ensureSignalWasmInitialized(this.wasmInput);
    const { senderKeyStore } = this.requireIdentity();
    const db = await this.getDb();

    const senderSignalDevId = deviceIdToSignalNumber(params.senderDeviceId);
    const senderAddr = new WasmProtocolAddress(
      params.senderUserId,
      senderSignalDevId
    );

    await processSenderKeyDistribution(
      senderAddr,
      base64ToUint8(params.distributionMessage),
      senderKeyStore
    );

    const senderAddrKey = addressKey(params.senderUserId, senderSignalDevId);
    const exported = await senderKeyStore.export_sender_key(
      senderAddr,
      params.distributionId
    );
    if (exported) {
      await saveSenderKey(db, {
        key: `${senderAddrKey}::${params.distributionId}`,
        groupId: params.groupId,
        senderAddressKey: senderAddrKey,
        distributionId: params.distributionId,
        serializedSenderKey: exported,
        updatedAt: Date.now(),
      });
    }
  }

  async encryptGroup(params: {
    groupId: string;
    plaintext: string;
  }): Promise<GroupCiphertextEnvelope> {
    await ensureSignalWasmInitialized(this.wasmInput);
    const { userId, deviceId, senderKeyStore, localAddress } =
      this.requireIdentity();
    const db = await this.getDb();

    const distributionId = await getMeta<string>(
      db,
      `group_dist::${params.groupId}`
    );
    if (!distributionId) {
      throw new Error(
        `No sender key created for group ${params.groupId}; call createGroupSenderKey first`
      );
    }

    const ct = await encryptGroupMessage(
      localAddress,
      distributionId,
      new TextEncoder().encode(params.plaintext),
      senderKeyStore
    );

    const selfSenderAddrKey = addressKey(
      userId,
      deviceIdToSignalNumber(deviceId)
    );
    const exported = await senderKeyStore.export_sender_key(
      localAddress,
      distributionId
    );
    if (exported) {
      await saveSenderKey(db, {
        key: `${selfSenderAddrKey}::${distributionId}`,
        groupId: params.groupId,
        senderAddressKey: selfSenderAddrKey,
        distributionId,
        serializedSenderKey: exported,
        updatedAt: Date.now(),
      });
    }

    return {
      type: 'sender_key',
      distributionId,
      senderDeviceId: deviceId,
      ciphertext: uint8ToBase64(ct),
    };
  }

  async decryptGroup(params: {
    groupId: string;
    senderUserId: string;
    envelope: GroupCiphertextEnvelope;
  }): Promise<{ plaintext: string }> {
    await ensureSignalWasmInitialized(this.wasmInput);
    const { senderKeyStore } = this.requireIdentity();
    const db = await this.getDb();

    const senderSignalDevId = deviceIdToSignalNumber(
      params.envelope.senderDeviceId
    );
    const senderAddr = new WasmProtocolAddress(
      params.senderUserId,
      senderSignalDevId
    );

    const pt = await decryptGroupMessage(
      senderAddr,
      base64ToUint8(params.envelope.ciphertext),
      senderKeyStore
    );

    const senderAddrKey = addressKey(params.senderUserId, senderSignalDevId);
    const exported = await senderKeyStore.export_sender_key(
      senderAddr,
      params.envelope.distributionId
    );
    if (exported) {
      await saveSenderKey(db, {
        key: `${senderAddrKey}::${params.envelope.distributionId}`,
        groupId: params.groupId,
        senderAddressKey: senderAddrKey,
        distributionId: params.envelope.distributionId,
        serializedSenderKey: exported,
        updatedAt: Date.now(),
      });
    }

    return {
      plaintext: new TextDecoder().decode(pt),
    };
  }

  async getSafetyNumber(params: {
    peerUserId: string;
    peerIdentityPublicKey: string;
  }): Promise<SafetyNumberResult> {
    await ensureSignalWasmInitialized(this.wasmInput);
    const { userId, identityKeyPair } = this.requireIdentity();

    const peerIdentityKey = WasmPublicKey.deserialize(
      base64ToUint8(params.peerIdentityPublicKey)
    );
    const sn = generateSafetyNumber(
      userId,
      identityKeyPair.public_key,
      params.peerUserId,
      peerIdentityKey
    );

    return {
      displayable: sn.displayable,
      formatted: formatSafetyNumber(sn.displayable),
      scannableBase64: uint8ToBase64(sn.scannable),
    };
  }

  async verifySafetyNumber(params: {
    peerUserId: string;
    peerIdentityPublicKey: string;
    scannedBase64: string;
  }): Promise<boolean> {
    await ensureSignalWasmInitialized(this.wasmInput);
    const { userId, identityKeyPair } = this.requireIdentity();

    const peerIdentityKey = WasmPublicKey.deserialize(
      base64ToUint8(params.peerIdentityPublicKey)
    );
    return verifyScannableFingerprint(
      base64ToUint8(params.scannedBase64),
      userId,
      identityKeyPair.public_key,
      params.peerUserId,
      peerIdentityKey
    );
  }

  async checkPeerIdentity(params: {
    peerUserId: string;
    peerIdentityPublicKey: string;
  }): Promise<PeerVerificationState> {
    this.requireIdentity();
    const db = await this.getDb();
    const metaKey = `verified_peer::${params.peerUserId}`;
    const existing = await getMeta<PeerVerificationState>(db, metaKey);

    if (!existing) {
      const sn = await this.getSafetyNumber(params);
      const initial: PeerVerificationState = {
        peerUserId: params.peerUserId,
        identityPublicKey: params.peerIdentityPublicKey,
        verified: false,
        verifiedAt: null,
        identityChanged: false,
        safetyNumberDisplayable: sn.displayable,
      };
      await setMeta(db, metaKey, initial);
      return initial;
    }

    if (existing.identityPublicKey === params.peerIdentityPublicKey) {
      return existing;
    }

    const sn = await this.getSafetyNumber(params);
    const changed: PeerVerificationState = {
      peerUserId: params.peerUserId,
      identityPublicKey: params.peerIdentityPublicKey,
      verified: false,
      verifiedAt: null,
      identityChanged: true,
      previousIdentityPublicKey: existing.identityPublicKey,
      safetyNumberDisplayable: sn.displayable,
    };
    await setMeta(db, metaKey, changed);
    return changed;
  }

  async getPeerVerification(params: {
    peerUserId: string;
  }): Promise<PeerVerificationState | null> {
    this.requireIdentity();
    const db = await this.getDb();
    return (await getMeta<PeerVerificationState>(db, `verified_peer::${params.peerUserId}`)) ?? null;
  }

  async setPeerVerified(params: {
    peerUserId: string;
    peerIdentityPublicKey: string;
    verified: boolean;
  }): Promise<PeerVerificationState> {
    this.requireIdentity();
    const db = await this.getDb();
    const sn = await this.getSafetyNumber({
      peerUserId: params.peerUserId,
      peerIdentityPublicKey: params.peerIdentityPublicKey,
    });
    const next: PeerVerificationState = {
      peerUserId: params.peerUserId,
      identityPublicKey: params.peerIdentityPublicKey,
      verified: params.verified,
      verifiedAt: params.verified ? Date.now() : null,
      identityChanged: false,
      safetyNumberDisplayable: sn.displayable,
    };
    await setMeta(db, `verified_peer::${params.peerUserId}`, next);
    return next;
  }

  async acknowledgeIdentityChange(params: {
    peerUserId: string;
    peerIdentityPublicKey: string;
  }): Promise<PeerVerificationState> {
    this.requireIdentity();
    const db = await this.getDb();
    const sn = await this.getSafetyNumber(params);
    const next: PeerVerificationState = {
      peerUserId: params.peerUserId,
      identityPublicKey: params.peerIdentityPublicKey,
      verified: false,
      verifiedAt: null,
      identityChanged: false,
      safetyNumberDisplayable: sn.displayable,
    };
    await setMeta(db, `verified_peer::${params.peerUserId}`, next);
    return next;
  }

  async buildPublicBundlePayload(db: IDBPDatabase): Promise<KeyBundlePublishPayload> {
    const { deviceId, registrationId } = this.requireIdentity();
    const preKeys = await getAllPreKeys(db);
    const activeSpkId = (await getMeta<number>(db, 'activeSignedPreKeyId')) ?? 1;
    const spkRows = await getAllSignedPreKeys(db);
    const activeSpk =
      spkRows.find((s) => s.signedPreKeyId === activeSpkId) ??
      spkRows[spkRows.length - 1];
    const activeKyberId =
      (await getMeta<number>(db, 'activeKyberPreKeyId')) ?? 1;
    const kyberRows = await getAllKyberPreKeys(db);
    const activeKyber =
      kyberRows.find((k) => k.kyberPreKeyId === activeKyberId) ??
      kyberRows[kyberRows.length - 1];

    if (!activeSpk || !activeKyber) {
      throw new Error('Missing active prekeys in IndexedDB');
    }

    return {
      deviceId,
      identityPublicKey: this.identityPublicKeyB64!,
      signedPreKey: {
        id: activeSpk.signedPreKeyId,
        publicKey: activeSpk.publicKey,
        signature: activeSpk.signature,
      },
      oneTimePreKeys: preKeys.slice(0, 100).map((pk) => ({
        id: pk.preKeyId,
        publicKey: pk.publicKey,
      })),
      kyberPreKey: {
        id: activeKyber.kyberPreKeyId,
        publicKey: activeKyber.publicKey,
        signature: activeKyber.signature,
      },
      registrationId,
    };
  }

  async exportPublicBundle(): Promise<KeyBundlePublishPayload> {
    await ensureSignalWasmInitialized(this.wasmInput);
    const db = await this.getDb();
    return this.buildPublicBundlePayload(db);
  }

  async rotateSignedPreKey(params: {
    force?: boolean;
    now?: number;
  } = {}): Promise<{
    rotated: boolean;
    publishPayload?: KeyBundlePublishPayload;
  }> {
    await ensureSignalWasmInitialized(this.wasmInput);
    const { identityKeyPair, signedPreKeyStore } = this.requireIdentity();
    const db = await this.getDb();

    const now = params.now ?? Date.now();
    const lastCreated = this.signedPreKeyCreatedAt ?? 0;
    if (!params.force && now - lastCreated < SIGNED_PREKEY_ROTATION_MS) {
      return { rotated: false };
    }

    const nextSpkId = (await getMeta<number>(db, 'nextSignedPreKeyId')) ?? 2;
    const signedPreKey = await generateSignedPreKey(
      nextSpkId,
      identityKeyPair,
      signedPreKeyStore
    );

    await saveSignedPreKey(db, {
      signedPreKeyId: signedPreKey.id,
      serialized: signedPreKey.record,
      publicKey: uint8ToBase64(signedPreKey.public_key),
      signature: uint8ToBase64(signedPreKey.signature),
      createdAt: now,
    });
    await setMeta(db, 'nextSignedPreKeyId', nextSpkId + 1);
    await setMeta(db, 'signedPreKeyCreatedAt', now);
    await setMeta(db, 'activeSignedPreKeyId', signedPreKey.id);
    this.signedPreKeyCreatedAt = now;

    return {
      rotated: true,
      publishPayload: await this.buildPublicBundlePayload(db),
    };
  }

  async replenishPreKeys(params: {
    minPoolSize?: number;
    batchSize?: number;
    serverPoolCount?: number;
  } = {}): Promise<{
    replenished: boolean;
    payload?: KeyReplenishPayload;
  }> {
    await ensureSignalWasmInitialized(this.wasmInput);
    const { deviceId, preKeyStore } = this.requireIdentity();
    const db = await this.getDb();

    const minPool = params.minPoolSize ?? PREKEY_REPLENISH_THRESHOLD;
    const localPreKeys = await getAllPreKeys(db);
    const effectiveCount =
      params.serverPoolCount !== undefined
        ? Math.min(localPreKeys.length, params.serverPoolCount)
        : localPreKeys.length;

    if (effectiveCount >= minPool) {
      return { replenished: false };
    }

    const startId =
      (await getMeta<number>(db, 'nextPreKeyId')) ??
      (localPreKeys.reduce((m, pk) => Math.max(m, pk.preKeyId), 0) + 1);
    const count = Math.min(
      Math.max(params.batchSize ?? PREKEY_BATCH_SIZE, 1),
      100
    );

    const newPreKeys = await generatePreKeys(startId, count, preKeyStore);
    await savePreKeys(
      db,
      newPreKeys.map((pk) => ({
        preKeyId: pk.id,
        serializedPreKey: pk.record,
        publicKey: uint8ToBase64(pk.public_key),
      }))
    );
    await setMeta(db, 'nextPreKeyId', startId + count);

    return {
      replenished: true,
      payload: {
        deviceId,
        oneTimePreKeys: newPreKeys.map((pk) => ({
          id: pk.id,
          publicKey: uint8ToBase64(pk.public_key),
        })),
      },
    };
  }

  async storeLocalMessage(message: LocalMessagePlaintext): Promise<void> {
    const { deviceId } = this.requireIdentity();
    const db = await this.getDb();
    await persistEncryptedMessage(db, deviceId, message);
  }

  async loadLocalMessage(
    messageId: string
  ): Promise<LocalMessagePlaintext | null> {
    const { deviceId } = this.requireIdentity();
    const db = await this.getDb();
    return loadEncryptedMessage(db, deviceId, messageId);
  }

  async loadConversationLocalMessages(
    conversationId: string
  ): Promise<LocalMessagePlaintext[]> {
    const { deviceId } = this.requireIdentity();
    const db = await this.getDb();
    return loadConversationEncryptedMessages(db, deviceId, conversationId);
  }

  async deleteLocalMessage(messageId: string): Promise<void> {
    this.requireIdentity();
    const db = await this.getDb();
    await removeEncryptedMessage(db, messageId);
  }

  async searchLocalMessages(params: {
    conversationId: string;
    query: string;
  }): Promise<LocalMessagePlaintext[]> {
    const { deviceId } = this.requireIdentity();
    const db = await this.getDb();
    return searchLocalEncryptedMessages(
      db,
      deviceId,
      params.conversationId,
      params.query
    );
  }

  async enqueueOfflineMessage(item: OfflineOutboxItem): Promise<void> {
    const { deviceId } = this.requireIdentity();
    const db = await this.getDb();
    await encryptAndQueueOfflineMessage(db, deviceId, item);
  }

  async listOfflineMessages(params?: {
    conversationId?: string;
  }): Promise<OfflineOutboxItem[]> {
    const { deviceId } = this.requireIdentity();
    const db = await this.getDb();
    return listDecryptedOfflineMessages(db, deviceId, params?.conversationId);
  }

  async removeOfflineMessage(clientId: string): Promise<void> {
    this.requireIdentity();
    const db = await this.getDb();
    await removeQueuedOfflineMessage(db, clientId);
  }

  async reset(): Promise<void> {
    const db = await this.getDb();
    this.stopBackgroundMaintenance();
    await clearCryptoDatabase(db);
    const {
      sessionStore,
      preKeyStore,
      signedPreKeyStore,
      kyberPreKeyStore,
      senderKeyStore,
    } = this.resetInMemoryStores();
  }

  async handleRpc(
    method: CryptoWorkerMethod,
    params: Record<string, unknown> = {}
  ): Promise<unknown> {
    switch (method) {
      case 'init':
        return this.init(params as { userId?: string });
      case 'generateIdentity':
        return this.generateIdentity(
          params as { userId?: string; deviceId?: string; preKeyCount?: number }
        );
      case 'exportPublicBundle':
        return this.exportPublicBundle();
      case 'hasSession':
        return this.hasSession(
          params as { peerUserId: string; peerDeviceId: string }
        );
      case 'establishSession':
        return this.establishSession(
          params as { peerUserId: string; peerBundle: PeerDeviceKeyBundle }
        );
      case 'encrypt':
        return this.encrypt(params as unknown as EncryptParams);
      case 'decrypt':
        return this.decrypt(params as unknown as DecryptParams);
      case 'createGroupSenderKey':
        return this.createGroupSenderKey(
          params as { groupId: string; distributionId?: string }
        );
      case 'processGroupSenderKey':
        return this.processGroupSenderKey(
          params as {
            groupId: string;
            senderUserId: string;
            senderDeviceId: string;
            distributionId: string;
            distributionMessage: string;
          }
        );
      case 'encryptGroup':
        return this.encryptGroup(
          params as { groupId: string; plaintext: string }
        );
      case 'decryptGroup':
        return this.decryptGroup(
          params as unknown as {
            groupId: string;
            senderUserId: string;
            envelope: GroupCiphertextEnvelope;
          }
        );
      case 'getSafetyNumber':
        return this.getSafetyNumber(
          params as { peerUserId: string; peerIdentityPublicKey: string }
        );
      case 'verifySafetyNumber':
        return this.verifySafetyNumber(
          params as {
            peerUserId: string;
            peerIdentityPublicKey: string;
            scannedBase64: string;
          }
        );
      case 'checkPeerIdentity':
        return this.checkPeerIdentity(
          params as { peerUserId: string; peerIdentityPublicKey: string }
        );
      case 'getPeerVerification':
        return this.getPeerVerification(params as { peerUserId: string });
      case 'setPeerVerified':
        return this.setPeerVerified(
          params as {
            peerUserId: string;
            peerIdentityPublicKey: string;
            verified: boolean;
          }
        );
      case 'acknowledgeIdentityChange':
        return this.acknowledgeIdentityChange(
          params as { peerUserId: string; peerIdentityPublicKey: string }
        );
      case 'rotateSignedPreKey':
        return this.rotateSignedPreKey(
          params as { force?: boolean; now?: number }
        );
      case 'replenishPreKeys':
        return this.replenishPreKeys(
          params as {
            minPoolSize?: number;
            batchSize?: number;
            serverPoolCount?: number;
          }
        );
      case 'storeLocalMessage':
        return this.storeLocalMessage(
          params as unknown as LocalMessagePlaintext
        );
      case 'loadLocalMessage':
        return this.loadLocalMessage((params as { messageId: string }).messageId);
      case 'loadConversationLocalMessages':
        return this.loadConversationLocalMessages(
          (params as { conversationId: string }).conversationId
        );
      case 'deleteLocalMessage':
        return this.deleteLocalMessage(
          (params as { messageId: string }).messageId
        );
      case 'searchLocalMessages':
        return this.searchLocalMessages(
          params as { conversationId: string; query: string }
        );
      case 'enqueueOfflineMessage':
        return this.enqueueOfflineMessage(
          params as unknown as OfflineOutboxItem
        );
      case 'listOfflineMessages':
        return this.listOfflineMessages(
          params as { conversationId?: string }
        );
      case 'removeOfflineMessage':
        return this.removeOfflineMessage(
          (params as { clientId: string }).clientId
        );
      case 'reset':
        return this.reset();
      default:
        throw new Error(`Unknown crypto worker method: ${String(method)}`);
    }
  }

  private startBackgroundMaintenance(): void {
    if (this.rotationTimer) return;
    // Periodic check every 60 minutes while worker is alive
    this.rotationTimer = setInterval(() => {
      if (
        this.signedPreKeyCreatedAt &&
        Date.now() - this.signedPreKeyCreatedAt >= SIGNED_PREKEY_ROTATION_MS
      ) {
        this.onEvent?.({ event: 'rotation_needed' });
      }
    }, 60 * 60 * 1000);
    // Avoid blocking Node process exit during unit tests
    if (
      typeof this.rotationTimer === 'object' &&
      this.rotationTimer !== null &&
      'unref' in this.rotationTimer
    ) {
      (this.rotationTimer as { unref: () => void }).unref();
    }
  }

  stopBackgroundMaintenance(): void {
    if (this.rotationTimer) {
      clearInterval(this.rotationTimer);
      this.rotationTimer = null;
    }
  }

  close(): void {
    this.stopBackgroundMaintenance();
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }
}

export interface PostMessageTarget {
  postMessage: (data: unknown) => void;
  onmessage: ((event: MessageEvent<CryptoWorkerRequest>) => void) | null;
}

/**
 * Attaches RPC request handling to a Worker or MessagePort target.
 */
export function attachWorkerRpcHandler(
  target: PostMessageTarget,
  engine: CryptoEngine
): void {
  target.onmessage = async (event: MessageEvent<CryptoWorkerRequest>) => {
    const req = event.data;
    if (!req || typeof req.id !== 'string' || typeof req.method !== 'string') {
      return;
    }
    try {
      const result = await engine.handleRpc(req.method, req.params ?? {});
      const resp: CryptoWorkerResponse = { id: req.id, ok: true, result };
      target.postMessage(resp);
    } catch (err) {
      const resp: CryptoWorkerResponse = {
        id: req.id,
        ok: false,
        error: err instanceof Error ? err.message : 'Crypto worker error',
      };
      target.postMessage(resp);
    }
  };
}

const isDedicatedWorker =
  typeof DedicatedWorkerGlobalScope !== 'undefined' &&
  typeof self !== 'undefined' &&
  self instanceof DedicatedWorkerGlobalScope;

if (isDedicatedWorker) {
  const workerGlobal = self as unknown as PostMessageTarget;
  const workerEngine = new CryptoEngine({
    onEvent: (evt) => workerGlobal.postMessage(evt),
  });
  attachWorkerRpcHandler(workerGlobal, workerEngine);
}
