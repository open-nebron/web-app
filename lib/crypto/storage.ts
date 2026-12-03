import { openDB, deleteDB, type IDBPDatabase } from 'idb';

export const CRYPTO_DB_NAME = 'nebron_e2e_crypto';
export const CRYPTO_DB_VERSION = 2;

export const STORE_NAMES = {
  SIGNAL_IDENTITY: 'signal_identity',
  SIGNAL_SESSIONS: 'signal_sessions',
  SIGNAL_PREKEYS: 'signal_prekeys',
  SIGNAL_SIGNED_PREKEYS: 'signal_signed_prekeys',
  SIGNAL_KYBER_PREKEYS: 'signal_kyber_prekeys',
  SIGNAL_SENDER_KEYS: 'signal_sender_keys',
  LOCAL_MESSAGE_KEYS: 'local_message_keys',
  LOCAL_CRYPTO_KEYS: 'local_crypto_keys',
  E2E_META: 'e2e_meta',
  OFFLINE_OUTBOX: 'offline_outbox',
} as const;

export interface SignalIdentityRecord {
  id: 'current';
  userId: string;
  deviceId: string;
  identityKeyPair: Uint8Array;
  identityPublicKey: string;
  registrationId: number;
  createdAt: number;
}

export interface SignalSessionRecord {
  addressKey: string;
  serializedSession: Uint8Array;
  updatedAt: number;
}

export interface SignalPreKeyRecord {
  preKeyId: number;
  serializedPreKey: Uint8Array;
  publicKey: string;
}

export interface SignalSignedPreKeyRecord {
  signedPreKeyId: number;
  serialized: Uint8Array;
  publicKey: string;
  signature: string;
  createdAt: number;
}

export interface SignalKyberPreKeyRecord {
  kyberPreKeyId: number;
  serialized: Uint8Array;
  publicKey: string;
  signature: string;
  createdAt: number;
}

export interface SignalSenderKeyRecord {
  key: string; // `${senderAddressKey}::${distributionId}`
  groupId: string;
  senderAddressKey: string;
  distributionId: string;
  serializedSenderKey: Uint8Array;
  updatedAt: number;
}

export interface LocalEncryptedMessageRecord {
  id: string;
  conversationId: string;
  deviceId: string;
  nonce: Uint8Array;
  ciphertext: Uint8Array;
  createdAt: number;
}

export interface LocalCryptoKeyRecord {
  deviceId: string;
  key: CryptoKey;
  createdAt: number;
}

export interface E2EMetaRecord {
  key: string;
  value: unknown;
}

export interface OfflineOutboxRecord {
  clientId: string;
  conversationId: string;
  deviceId: string;
  nonce: Uint8Array;
  ciphertext: Uint8Array;
  createdAt: number;
}

const ALL_STORES = [
  STORE_NAMES.SIGNAL_IDENTITY,
  STORE_NAMES.SIGNAL_SESSIONS,
  STORE_NAMES.SIGNAL_PREKEYS,
  STORE_NAMES.SIGNAL_SIGNED_PREKEYS,
  STORE_NAMES.SIGNAL_KYBER_PREKEYS,
  STORE_NAMES.SIGNAL_SENDER_KEYS,
  STORE_NAMES.LOCAL_MESSAGE_KEYS,
  STORE_NAMES.LOCAL_CRYPTO_KEYS,
  STORE_NAMES.E2E_META,
  STORE_NAMES.OFFLINE_OUTBOX,
] as const;

/**
 * Open the dedicated IndexedDB database backing Signal Protocol state and encrypted local messages.
 */
export async function openCryptoDatabase(
  dbName: string = CRYPTO_DB_NAME
): Promise<IDBPDatabase> {
  return openDB(dbName, CRYPTO_DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(STORE_NAMES.SIGNAL_IDENTITY)) {
        db.createObjectStore(STORE_NAMES.SIGNAL_IDENTITY, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_NAMES.SIGNAL_SESSIONS)) {
        db.createObjectStore(STORE_NAMES.SIGNAL_SESSIONS, {
          keyPath: 'addressKey',
        });
      }
      if (!db.objectStoreNames.contains(STORE_NAMES.SIGNAL_PREKEYS)) {
        db.createObjectStore(STORE_NAMES.SIGNAL_PREKEYS, {
          keyPath: 'preKeyId',
        });
      }
      if (!db.objectStoreNames.contains(STORE_NAMES.SIGNAL_SIGNED_PREKEYS)) {
        db.createObjectStore(STORE_NAMES.SIGNAL_SIGNED_PREKEYS, {
          keyPath: 'signedPreKeyId',
        });
      }
      if (!db.objectStoreNames.contains(STORE_NAMES.SIGNAL_KYBER_PREKEYS)) {
        db.createObjectStore(STORE_NAMES.SIGNAL_KYBER_PREKEYS, {
          keyPath: 'kyberPreKeyId',
        });
      }
      if (!db.objectStoreNames.contains(STORE_NAMES.SIGNAL_SENDER_KEYS)) {
        const senderStore = db.createObjectStore(
          STORE_NAMES.SIGNAL_SENDER_KEYS,
          { keyPath: 'key' }
        );
        senderStore.createIndex('by_group', 'groupId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_NAMES.LOCAL_MESSAGE_KEYS)) {
        const msgStore = db.createObjectStore(STORE_NAMES.LOCAL_MESSAGE_KEYS, {
          keyPath: 'id',
        });
        msgStore.createIndex('by_conversation', 'conversationId', {
          unique: false,
        });
      }
      if (!db.objectStoreNames.contains(STORE_NAMES.LOCAL_CRYPTO_KEYS)) {
        db.createObjectStore(STORE_NAMES.LOCAL_CRYPTO_KEYS, {
          keyPath: 'deviceId',
        });
      }
      if (!db.objectStoreNames.contains(STORE_NAMES.E2E_META)) {
        db.createObjectStore(STORE_NAMES.E2E_META, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_NAMES.OFFLINE_OUTBOX)) {
        const outboxStore = db.createObjectStore(STORE_NAMES.OFFLINE_OUTBOX, {
          keyPath: 'clientId',
        });
        outboxStore.createIndex('by_conversation', 'conversationId', {
          unique: false,
        });
        outboxStore.createIndex('by_created', 'createdAt', {
          unique: false,
        });
      }
    },
  });
}

export async function clearCryptoDatabase(db: IDBPDatabase): Promise<void> {
  const tx = db.transaction([...ALL_STORES], 'readwrite');
  for (const storeName of ALL_STORES) {
    await tx.objectStore(storeName).clear();
  }
  await tx.done;
}

export async function deleteCryptoDatabase(
  dbName: string = CRYPTO_DB_NAME
): Promise<void> {
  await deleteDB(dbName);
}

export async function getIdentity(
  db: IDBPDatabase
): Promise<SignalIdentityRecord | undefined> {
  return db.get(STORE_NAMES.SIGNAL_IDENTITY, 'current');
}

export async function saveIdentity(
  db: IDBPDatabase,
  record: SignalIdentityRecord
): Promise<void> {
  await db.put(STORE_NAMES.SIGNAL_IDENTITY, record);
}

export async function getAllSessions(
  db: IDBPDatabase
): Promise<SignalSessionRecord[]> {
  return db.getAll(STORE_NAMES.SIGNAL_SESSIONS);
}

export async function saveSession(
  db: IDBPDatabase,
  record: SignalSessionRecord
): Promise<void> {
  await db.put(STORE_NAMES.SIGNAL_SESSIONS, record);
}

export async function getAllPreKeys(
  db: IDBPDatabase
): Promise<SignalPreKeyRecord[]> {
  return db.getAll(STORE_NAMES.SIGNAL_PREKEYS);
}

export async function savePreKeys(
  db: IDBPDatabase,
  records: SignalPreKeyRecord[]
): Promise<void> {
  const tx = db.transaction(STORE_NAMES.SIGNAL_PREKEYS, 'readwrite');
  for (const rec of records) {
    await tx.store.put(rec);
  }
  await tx.done;
}

export async function deletePreKey(
  db: IDBPDatabase,
  preKeyId: number
): Promise<void> {
  await db.delete(STORE_NAMES.SIGNAL_PREKEYS, preKeyId);
}

export async function getAllSignedPreKeys(
  db: IDBPDatabase
): Promise<SignalSignedPreKeyRecord[]> {
  return db.getAll(STORE_NAMES.SIGNAL_SIGNED_PREKEYS);
}

export async function saveSignedPreKey(
  db: IDBPDatabase,
  record: SignalSignedPreKeyRecord
): Promise<void> {
  await db.put(STORE_NAMES.SIGNAL_SIGNED_PREKEYS, record);
}

export async function getAllKyberPreKeys(
  db: IDBPDatabase
): Promise<SignalKyberPreKeyRecord[]> {
  return db.getAll(STORE_NAMES.SIGNAL_KYBER_PREKEYS);
}

export async function saveKyberPreKey(
  db: IDBPDatabase,
  record: SignalKyberPreKeyRecord
): Promise<void> {
  await db.put(STORE_NAMES.SIGNAL_KYBER_PREKEYS, record);
}

export async function deleteKyberPreKey(
  db: IDBPDatabase,
  kyberPreKeyId: number
): Promise<void> {
  await db.delete(STORE_NAMES.SIGNAL_KYBER_PREKEYS, kyberPreKeyId);
}

export async function getAllSenderKeys(
  db: IDBPDatabase
): Promise<SignalSenderKeyRecord[]> {
  return db.getAll(STORE_NAMES.SIGNAL_SENDER_KEYS);
}

export async function saveSenderKey(
  db: IDBPDatabase,
  record: SignalSenderKeyRecord
): Promise<void> {
  await db.put(STORE_NAMES.SIGNAL_SENDER_KEYS, record);
}

export async function getSenderKeyByGroup(
  db: IDBPDatabase,
  groupId: string
): Promise<SignalSenderKeyRecord[]> {
  return db.getAllFromIndex(
    STORE_NAMES.SIGNAL_SENDER_KEYS,
    'by_group',
    groupId
  );
}

export async function getMeta<T = unknown>(
  db: IDBPDatabase,
  key: string
): Promise<T | undefined> {
  const rec = (await db.get(STORE_NAMES.E2E_META, key)) as
    | E2EMetaRecord
    | undefined;
  return rec?.value as T | undefined;
}

export async function setMeta(
  db: IDBPDatabase,
  key: string,
  value: unknown
): Promise<void> {
  await db.put(STORE_NAMES.E2E_META, { key, value });
}

export async function putOfflineOutboxRecord(
  db: IDBPDatabase,
  record: OfflineOutboxRecord
): Promise<void> {
  await db.put(STORE_NAMES.OFFLINE_OUTBOX, record);
}

export async function getAllOfflineOutboxRecords(
  db: IDBPDatabase,
  conversationId?: string
): Promise<OfflineOutboxRecord[]> {
  const rows = conversationId
    ? ((await db.getAllFromIndex(
        STORE_NAMES.OFFLINE_OUTBOX,
        'by_conversation',
        conversationId
      )) as OfflineOutboxRecord[])
    : ((await db.getAll(STORE_NAMES.OFFLINE_OUTBOX)) as OfflineOutboxRecord[]);
  return [...rows].sort((a, b) => a.createdAt - b.createdAt);
}

export async function deleteOfflineOutboxRecord(
  db: IDBPDatabase,
  clientId: string
): Promise<void> {
  await db.delete(STORE_NAMES.OFFLINE_OUTBOX, clientId);
}
