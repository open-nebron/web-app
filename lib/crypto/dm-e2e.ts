import type {
  DecryptResult,
  EncryptResult,
  KeyBundlePublishPayload,
  KeyReplenishPayload,
  PeerDeviceKeyBundle,
  SafetyNumberResult,
  SignalCiphertextEnvelope,
  UserKeysResponse,
} from '@/lib/crypto/types';
import type { ChatMessage } from '@/lib/chat-types';
import type { LocalMessagePlaintext } from '@/lib/crypto/local-store';

export interface DmCryptoClient {
  hasSession(params: {
    peerUserId: string;
    peerDeviceId: string;
  }): Promise<boolean>;
  encrypt(params: {
    recipientUserId: string;
    plaintext: string;
    peerBundle?: PeerDeviceKeyBundle;
    recipientDeviceId?: string;
  }): Promise<EncryptResult>;
  decrypt(params: {
    senderUserId: string;
    envelope: SignalCiphertextEnvelope;
  }): Promise<DecryptResult>;
  replenishPreKeys(): Promise<{
    replenished: boolean;
    payload?: KeyReplenishPayload;
  }>;
  rotateSignedPreKey(): Promise<{
    rotated: boolean;
    publishPayload?: KeyBundlePublishPayload;
  }>;
  getSafetyNumber(params: {
    peerUserId: string;
    peerIdentityPublicKey: string;
  }): Promise<SafetyNumberResult>;
  storeLocalMessage(message: LocalMessagePlaintext): Promise<void>;
  loadLocalMessage(messageId: string): Promise<LocalMessagePlaintext | null>;
}

export interface DmKeysApi {
  getUserKeys(userId: string): Promise<UserKeysResponse>;
  markPreKeyConsumed(
    userId: string,
    deviceId: string,
    preKeyId: number
  ): Promise<void>;
  replenishPreKeys(payload: KeyReplenishPayload): Promise<void>;
  publishKeys(payload: KeyBundlePublishPayload): Promise<void>;
}

export class DmEncryptionError extends Error {
  readonly code:
    | 'CRYPTO_NOT_READY'
    | 'PEER_KEYS_MISSING'
    | 'DECRYPTION_FAILED';

  constructor(
    code: 'CRYPTO_NOT_READY' | 'PEER_KEYS_MISSING' | 'DECRYPTION_FAILED',
    message: string
  ) {
    super(message);
    this.name = 'DmEncryptionError';
    this.code = code;
  }
}

const knownPeerDeviceIds = new Map<string, string>();

export function clearKnownPeerDeviceCache(): void {
  knownPeerDeviceIds.clear();
}

export function setKnownPeerDeviceId(peerUserId: string, deviceId: string): void {
  knownPeerDeviceIds.set(peerUserId, deviceId);
}

/**
 * Encrypts a 1:1 DM plaintext for a peer user, fetching peer keys & consuming a one-time prekey on first session establishment.
 */
export async function encryptDmMessage(params: {
  client: DmCryptoClient | null;
  keysApi: DmKeysApi;
  peerUserId: string;
  plaintext: string;
}): Promise<SignalCiphertextEnvelope> {
  const { client, keysApi, peerUserId, plaintext } = params;
  if (!client) {
    throw new DmEncryptionError(
      'CRYPTO_NOT_READY',
      'Encryption worker is not initialized on this device'
    );
  }

  let targetDeviceId = knownPeerDeviceIds.get(peerUserId);
  let peerBundle: PeerDeviceKeyBundle | undefined;

  if (targetDeviceId) {
    const exists = await client.hasSession({
      peerUserId,
      peerDeviceId: targetDeviceId,
    });
    if (!exists) {
      targetDeviceId = undefined;
    }
  }

  if (!targetDeviceId) {
    const bundleRes = await keysApi.getUserKeys(peerUserId);
    const primaryDevice = bundleRes.devices?.[0];
    if (!primaryDevice) {
      throw new DmEncryptionError(
        'PEER_KEYS_MISSING',
        'Recipient has not published end-to-end encryption keys yet'
      );
    }

    targetDeviceId = primaryDevice.deviceId;
    knownPeerDeviceIds.set(peerUserId, targetDeviceId);

    const hasExisting = await client.hasSession({
      peerUserId,
      peerDeviceId: targetDeviceId,
    });
    if (!hasExisting) {
      peerBundle = primaryDevice;
    }
  }

  const encRes = await client.encrypt({
    recipientUserId: peerUserId,
    plaintext,
    ...(peerBundle ? { peerBundle } : { recipientDeviceId: targetDeviceId }),
  });

  if (peerBundle && peerBundle.oneTimePreKeys?.length > 0) {
    const consumedId = peerBundle.oneTimePreKeys[0].id;
    await keysApi
      .markPreKeyConsumed(peerUserId, peerBundle.deviceId, consumedId)
      .catch(() => undefined);
  }

  if (encRes.needsPreKeyReplenishment) {
    const rep = await client.replenishPreKeys();
    if (rep.replenished && rep.payload) {
      await keysApi.replenishPreKeys(rep.payload).catch(() => undefined);
    }
  }

  if (encRes.needsSignedPreKeyRotation) {
    const rot = await client.rotateSignedPreKey();
    if (rot.rotated && rot.publishPayload) {
      await keysApi.publishKeys(rot.publishPayload).catch(() => undefined);
    }
  }

  return encRes.envelope;
}

/**
 * Caches a sent encrypted message plaintext inside local encrypted IndexedDB storage.
 */
export async function cacheSentEncryptedMessage(params: {
  client: DmCryptoClient | null;
  messageId: string;
  conversationId: string;
  senderId: string;
  plaintext: string;
  sentAt: string;
}): Promise<void> {
  if (!params.client) return;
  try {
    await params.client.storeLocalMessage({
      id: params.messageId,
      conversationId: params.conversationId,
      senderId: params.senderId,
      body: params.plaintext,
      sentAt: params.sentAt,
    });
  } catch {
    // Non-fatal local cache failure
  }
}

/**
 * Decrypts encrypted DM messages via local IndexedDB cache or Signal session, leaving plaintext messages untouched.
 */
export async function decryptDmMessages(params: {
  client: DmCryptoClient | null;
  currentUserId: string | null;
  messages: ChatMessage[];
}): Promise<ChatMessage[]> {
  const { client, currentUserId, messages } = params;
  const out: ChatMessage[] = [];

  for (const msg of messages) {
    if (!msg.encrypted || msg.deleted) {
      out.push(msg);
      continue;
    }

    if (!client) {
      out.push({
        ...msg,
        body: '[Unable to decrypt encrypted message]',
        decryptionError: true,
      });
      continue;
    }

    // 1. Check local encrypted IndexedDB cache (covers both own sent messages and previously decrypted incoming messages)
    try {
      const cached = await client.loadLocalMessage(msg.id);
      if (cached) {
        out.push({
          ...msg,
          body: cached.body,
          decryptionError: false,
        });
        continue;
      }
    } catch {
      // Fall through to Signal session decrypt
    }

    // 2. Own message not cached locally on this device
    if (currentUserId && msg.senderId === currentUserId) {
      out.push({
        ...msg,
        body: '[Encrypted on another device]',
        decryptionError: true,
      });
      continue;
    }

    // 3. Decrypt incoming envelope via Signal worker and cache plaintext locally
    const env = msg.envelope;
    if (
      !env ||
      typeof env.ciphertext !== 'string' ||
      typeof env.type !== 'number' ||
      typeof env.senderDeviceId !== 'string'
    ) {
      out.push({
        ...msg,
        body: '[Unable to decrypt encrypted message]',
        decryptionError: true,
      });
      continue;
    }

    try {
      if (env.senderDeviceId) {
        knownPeerDeviceIds.set(msg.senderId, env.senderDeviceId);
      }
      const decrypted = await client.decrypt({
        senderUserId: msg.senderId,
        envelope: {
          type: env.type,
          ciphertext: env.ciphertext,
          senderDeviceId: env.senderDeviceId,
        },
      });
      await client
        .storeLocalMessage({
          id: msg.id,
          conversationId: msg.conversationId,
          senderId: msg.senderId,
          body: decrypted.plaintext,
          sentAt: msg.createdAt,
        })
        .catch(() => undefined);

      out.push({
        ...msg,
        body: decrypted.plaintext,
        decryptionError: false,
      });
    } catch {
      out.push({
        ...msg,
        body: '[Unable to decrypt encrypted message]',
        decryptionError: true,
      });
    }
  }

  return out;
}
