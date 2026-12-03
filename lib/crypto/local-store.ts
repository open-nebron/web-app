import type { IDBPDatabase } from 'idb';
import {
  deleteOfflineOutboxRecord,
  getAllOfflineOutboxRecords,
  putOfflineOutboxRecord,
  STORE_NAMES,
  type LocalCryptoKeyRecord,
  type LocalEncryptedMessageRecord,
  type OfflineOutboxRecord,
} from '@/lib/crypto/storage';
import type { EncryptedLocalPayload, OfflineOutboxItem } from '@/lib/crypto/types';

export class LocalStoreError extends Error {
  readonly code:
    | 'MISSING_KEY'
    | 'DECRYPTION_FAILED'
    | 'INVALID_PAYLOAD'
    | 'UNSUPPORTED_CRYPTO';

  constructor(
    code:
      | 'MISSING_KEY'
      | 'DECRYPTION_FAILED'
      | 'INVALID_PAYLOAD'
      | 'UNSUPPORTED_CRYPTO',
    message: string
  ) {
    super(message);
    this.name = 'LocalStoreError';
    this.code = code;
  }
}

export interface LocalMessagePlaintext {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  sentAt: string;
  encrypted?: boolean;
  metadata?: Record<string, unknown>;
}

const AES_GCM_IV_BYTES = 12; // 96-bit IV per NIST/WebCrypto AES-GCM recommendation

function getSubtleCrypto(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new LocalStoreError(
      'UNSUPPORTED_CRYPTO',
      'WebCrypto subtle API is unavailable in this context'
    );
  }
  return subtle;
}

function encodeAad(deviceId: string): ArrayBuffer {
  const encoded = new TextEncoder().encode(deviceId);
  return encoded.buffer.slice(
    encoded.byteOffset,
    encoded.byteOffset + encoded.byteLength
  );
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer;
}

/**
 * Retrieve the existing non-extractable AES-GCM-256 key for a device, or create and persist one.
 */
export async function getOrCreateLocalEncryptionKey(
  db: IDBPDatabase,
  deviceId: string
): Promise<CryptoKey> {
  const existing = (await db.get(
    STORE_NAMES.LOCAL_CRYPTO_KEYS,
    deviceId
  )) as LocalCryptoKeyRecord | undefined;

  if (existing?.key) {
    return existing.key;
  }

  const subtle = getSubtleCrypto();
  const key = await subtle.generateKey(
    { name: 'AES-GCM', length: 256 },
    false, // non-extractable — never exportable as JWK or raw bytes
    ['encrypt', 'decrypt']
  );

  const record: LocalCryptoKeyRecord = {
    deviceId,
    key,
    createdAt: Date.now(),
  };
  await db.put(STORE_NAMES.LOCAL_CRYPTO_KEYS, record);
  return key;
}

/**
 * Retrieve the persisted non-extractable CryptoKey for a device, or null if none exists.
 */
export async function getLocalEncryptionKey(
  db: IDBPDatabase,
  deviceId: string
): Promise<CryptoKey | null> {
  const existing = (await db.get(
    STORE_NAMES.LOCAL_CRYPTO_KEYS,
    deviceId
  )) as LocalCryptoKeyRecord | undefined;
  return existing?.key ?? null;
}

/**
 * Encrypt arbitrary JSON-serializable data with a non-extractable AES-GCM-256 CryptoKey,
 * binding the ciphertext to `deviceId` via AAD.
 */
export async function encryptLocalData(
  db: IDBPDatabase,
  deviceId: string,
  plaintext: unknown
): Promise<EncryptedLocalPayload> {
  const key = await getOrCreateLocalEncryptionKey(db, deviceId);
  const subtle = getSubtleCrypto();

  const iv = new Uint8Array(AES_GCM_IV_BYTES);
  globalThis.crypto.getRandomValues(iv);

  const encoded = new TextEncoder().encode(JSON.stringify(plaintext));
  const encrypted = await subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: toArrayBuffer(iv),
      additionalData: encodeAad(deviceId),
    },
    key,
    toArrayBuffer(encoded)
  );

  return {
    iv,
    ciphertext: new Uint8Array(encrypted),
  };
}

/**
 * Decrypt an encrypted local payload using the stored non-extractable AES-GCM key and `deviceId` AAD.
 */
export async function decryptLocalData<T = unknown>(
  db: IDBPDatabase,
  deviceId: string,
  payload: EncryptedLocalPayload
): Promise<T> {
  const key = await getLocalEncryptionKey(db, deviceId);
  if (!key) {
    throw new LocalStoreError(
      'MISSING_KEY',
      `Local AES-GCM key not found for device ${deviceId}`
    );
  }

  if (
    !payload ||
    !(payload.iv instanceof Uint8Array) ||
    !(payload.ciphertext instanceof Uint8Array) ||
    payload.iv.byteLength !== AES_GCM_IV_BYTES ||
    payload.ciphertext.byteLength === 0
  ) {
    throw new LocalStoreError(
      'INVALID_PAYLOAD',
      'Encrypted local payload has invalid IV or empty ciphertext'
    );
  }

  const subtle = getSubtleCrypto();
  try {
    const decrypted = await subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: toArrayBuffer(payload.iv),
        additionalData: encodeAad(deviceId),
      },
      key,
      toArrayBuffer(payload.ciphertext)
    );
    const json = new TextDecoder().decode(decrypted);
    return JSON.parse(json) as T;
  } catch (err) {
    if (err instanceof LocalStoreError) throw err;
    throw new LocalStoreError(
      'DECRYPTION_FAILED',
      'AES-GCM decryption or authentication failed'
    );
  }
}

/**
 * Encrypt and persist a chat message in IndexedDB `local_message_keys`.
 */
export async function persistEncryptedMessage(
  db: IDBPDatabase,
  deviceId: string,
  message: LocalMessagePlaintext
): Promise<void> {
  const { iv, ciphertext } = await encryptLocalData(db, deviceId, message);
  const record: LocalEncryptedMessageRecord = {
    id: message.id,
    conversationId: message.conversationId,
    deviceId,
    nonce: iv,
    ciphertext,
    createdAt: Date.now(),
  };
  await db.put(STORE_NAMES.LOCAL_MESSAGE_KEYS, record);
}

/**
 * Load and decrypt a single persisted chat message from IndexedDB. Returns null if not stored.
 */
export async function loadEncryptedMessage(
  db: IDBPDatabase,
  deviceId: string,
  messageId: string
): Promise<LocalMessagePlaintext | null> {
  const record = (await db.get(
    STORE_NAMES.LOCAL_MESSAGE_KEYS,
    messageId
  )) as LocalEncryptedMessageRecord | undefined;

  if (!record) return null;
  if (record.deviceId !== deviceId) {
    throw new LocalStoreError(
      'DECRYPTION_FAILED',
      'Stored message belongs to a different deviceId'
    );
  }

  return decryptLocalData<LocalMessagePlaintext>(db, deviceId, {
    iv: new Uint8Array(record.nonce),
    ciphertext: new Uint8Array(record.ciphertext),
  });
}

/**
 * Load and decrypt all persisted messages for a given conversationId.
 */
export async function loadConversationEncryptedMessages(
  db: IDBPDatabase,
  deviceId: string,
  conversationId: string
): Promise<LocalMessagePlaintext[]> {
  const records = (await db.getAllFromIndex(
    STORE_NAMES.LOCAL_MESSAGE_KEYS,
    'by_conversation',
    conversationId
  )) as LocalEncryptedMessageRecord[];

  const sorted = [...records].sort((a, b) => a.createdAt - b.createdAt);
  const results: LocalMessagePlaintext[] = [];
  for (const rec of sorted) {
    const decrypted = await decryptLocalData<LocalMessagePlaintext>(
      db,
      deviceId,
      {
        iv: new Uint8Array(rec.nonce),
        ciphertext: new Uint8Array(rec.ciphertext),
      }
    );
    results.push(decrypted);
  }
  return results;
}

export async function removeEncryptedMessage(
  db: IDBPDatabase,
  messageId: string
): Promise<void> {
  await db.delete(STORE_NAMES.LOCAL_MESSAGE_KEYS, messageId);
}

/**
 * Searches all locally cached AES-GCM encrypted messages for a given conversation by decrypting on demand.
 */
export async function searchLocalEncryptedMessages(
  db: IDBPDatabase,
  deviceId: string,
  conversationId: string,
  query: string
): Promise<LocalMessagePlaintext[]> {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const messages = await loadConversationEncryptedMessages(
    db,
    deviceId,
    conversationId
  );
  return messages.filter((m) => m.body && m.body.toLowerCase().includes(q));
}

export async function encryptAndQueueOfflineMessage(
  db: IDBPDatabase,
  deviceId: string,
  item: OfflineOutboxItem
): Promise<void> {
  const { iv, ciphertext } = await encryptLocalData(db, deviceId, item);
  const ts = Date.parse(item.createdAt);
  const record: OfflineOutboxRecord = {
    clientId: item.clientId,
    conversationId: item.conversationId,
    deviceId,
    nonce: iv,
    ciphertext,
    createdAt: Number.isNaN(ts) ? Date.now() : ts,
  };
  await putOfflineOutboxRecord(db, record);
}

export async function listDecryptedOfflineMessages(
  db: IDBPDatabase,
  deviceId: string,
  conversationId?: string
): Promise<OfflineOutboxItem[]> {
  const records = await getAllOfflineOutboxRecords(db, conversationId);
  const items: OfflineOutboxItem[] = [];
  for (const rec of records) {
    if (rec.deviceId !== deviceId) continue;
    const dec = await decryptLocalData<OfflineOutboxItem>(db, deviceId, {
      iv: new Uint8Array(rec.nonce),
      ciphertext: new Uint8Array(rec.ciphertext),
    });
    items.push(dec);
  }
  return items;
}

export async function removeQueuedOfflineMessage(
  db: IDBPDatabase,
  clientId: string
): Promise<void> {
  await deleteOfflineOutboxRecord(db, clientId);
}
