import type {
  DecryptResult,
  EncryptResult,
  KeyBundlePublishPayload,
  KeyReplenishPayload,
  MultiDeviceCiphertextEnvelope,
  OfflineOutboxItem,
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
  establishSession?(params: {
    peerUserId: string;
    peerBundle: PeerDeviceKeyBundle;
  }): Promise<{ established: boolean; consumedOneTimePreKeyId?: number }>;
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
  enqueueOfflineMessage?(item: OfflineOutboxItem): Promise<void>;
  listOfflineMessages?(params?: { conversationId?: string }): Promise<OfflineOutboxItem[]>;
  removeOfflineMessage?(clientId: string): Promise<void>;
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

const knownPeerDeviceIds = new Map<string, string[]>();

export function clearKnownPeerDeviceCache(): void {
  knownPeerDeviceIds.clear();
}

export function setKnownPeerDeviceId(peerUserId: string, deviceId: string): void {
  const existing = knownPeerDeviceIds.get(peerUserId) ?? [];
  if (!existing.includes(deviceId)) {
    knownPeerDeviceIds.set(peerUserId, [...existing, deviceId]);
  }
}

export function handleDeviceRemovedEvent(userId: string, deviceId: string): void {
  const existing = knownPeerDeviceIds.get(userId);
  if (existing) {
    knownPeerDeviceIds.set(
      userId,
      existing.filter((d) => d !== deviceId)
    );
  }
}

/**
 * Handles a `device_added` WS notification by refreshing a user's key directory
 * and proactively establishing Signal sessions with newly registered devices.
 */
export async function handleDeviceAddedEvent(params: {
  client: DmCryptoClient | null;
  keysApi: DmKeysApi;
  userId: string;
  ownDeviceId?: string | null;
}): Promise<string[]> {
  const { client, keysApi, userId, ownDeviceId } = params;
  const bundleRes = await keysApi.getUserKeys(userId);
  const devices = bundleRes.devices ?? [];
  const deviceIds = devices.map((d) => d.deviceId);
  knownPeerDeviceIds.set(userId, deviceIds);

  if (client?.establishSession) {
    for (const dev of devices) {
      if (ownDeviceId && dev.deviceId === ownDeviceId) continue;
      const has = await client.hasSession({
        peerUserId: userId,
        peerDeviceId: dev.deviceId,
      });
      if (!has) {
        const res = await client.establishSession({
          peerUserId: userId,
          peerBundle: dev,
        });
        if (res.established && res.consumedOneTimePreKeyId !== undefined) {
          await keysApi
            .markPreKeyConsumed(userId, dev.deviceId, res.consumedOneTimePreKeyId)
            .catch(() => undefined);
        }
      }
    }
  }

  return deviceIds;
}

async function encryptForSingleTargetDevice(params: {
  client: DmCryptoClient;
  keysApi: DmKeysApi;
  recipientUserId: string;
  deviceId: string;
  plaintext: string;
  bundleHint?: PeerDeviceKeyBundle;
}): Promise<SignalCiphertextEnvelope> {
  const { client, keysApi, recipientUserId, deviceId, plaintext, bundleHint } = params;

  let peerBundle = bundleHint;
  const exists = await client.hasSession({
    peerUserId: recipientUserId,
    peerDeviceId: deviceId,
  });
  if (!exists && !peerBundle) {
    const bundleRes = await keysApi.getUserKeys(recipientUserId);
    peerBundle = bundleRes.devices?.find((d) => d.deviceId === deviceId);
    if (!peerBundle) {
      throw new DmEncryptionError(
        'PEER_KEYS_MISSING',
        `Key bundle for device ${deviceId} is unavailable`
      );
    }
  }

  const encRes = await client.encrypt({
    recipientUserId,
    plaintext,
    ...(peerBundle && !exists ? { peerBundle } : { recipientDeviceId: deviceId }),
  });

  if (peerBundle && !exists && peerBundle.oneTimePreKeys?.length > 0) {
    const consumedId = peerBundle.oneTimePreKeys[0].id;
    await keysApi
      .markPreKeyConsumed(recipientUserId, peerBundle.deviceId, consumedId)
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
 * Encrypts a 1:1 DM plaintext for all active registered devices of `peerUserId`
 * and any linked companion devices of `currentUserId` (excluding `currentDeviceId`).
 */
export async function encryptDmForAllDevices(params: {
  client: DmCryptoClient | null;
  keysApi: DmKeysApi;
  peerUserId: string;
  currentUserId?: string | null;
  currentDeviceId?: string | null;
  plaintext: string;
  forceRefreshDevices?: boolean;
}): Promise<MultiDeviceCiphertextEnvelope[]> {
  const {
    client,
    keysApi,
    peerUserId,
    currentUserId,
    currentDeviceId,
    plaintext,
    forceRefreshDevices = false,
  } = params;

  if (!client) {
    throw new DmEncryptionError(
      'CRYPTO_NOT_READY',
      'Encryption worker is not initialized on this device'
    );
  }

  let peerDeviceIds = forceRefreshDevices
    ? undefined
    : knownPeerDeviceIds.get(peerUserId);
  let peerBundleMap = new Map<string, PeerDeviceKeyBundle>();

  if (!peerDeviceIds || peerDeviceIds.length === 0) {
    const bundleRes = await keysApi.getUserKeys(peerUserId);
    const devices = bundleRes.devices ?? [];
    if (devices.length === 0) {
      throw new DmEncryptionError(
        'PEER_KEYS_MISSING',
        'Recipient has not published end-to-end encryption keys yet'
      );
    }
    peerDeviceIds = devices.map((d) => d.deviceId);
    knownPeerDeviceIds.set(peerUserId, peerDeviceIds);
    peerBundleMap = new Map(devices.map((d) => [d.deviceId, d]));
  }

  const out: MultiDeviceCiphertextEnvelope[] = [];
  for (const devId of peerDeviceIds) {
    const env = await encryptForSingleTargetDevice({
      client,
      keysApi,
      recipientUserId: peerUserId,
      deviceId: devId,
      plaintext,
      bundleHint: peerBundleMap.get(devId),
    });
    out.push({
      deviceId: devId,
      recipientUserId: peerUserId,
      envelope: env,
    });
  }

  // Encrypt copies for sender's other linked devices if available
  if (currentUserId && currentDeviceId && currentUserId !== peerUserId) {
    try {
      let ownDeviceIds = forceRefreshDevices
        ? undefined
        : knownPeerDeviceIds.get(currentUserId);
      let ownBundleMap = new Map<string, PeerDeviceKeyBundle>();
      if (!ownDeviceIds) {
        const ownRes = await keysApi.getUserKeys(currentUserId);
        const ownDevices = ownRes.devices ?? [];
        ownDeviceIds = ownDevices.map((d) => d.deviceId);
        knownPeerDeviceIds.set(currentUserId, ownDeviceIds);
        ownBundleMap = new Map(ownDevices.map((d) => [d.deviceId, d]));
      }
      for (const devId of ownDeviceIds) {
        if (devId === currentDeviceId) continue;
        const env = await encryptForSingleTargetDevice({
          client,
          keysApi,
          recipientUserId: currentUserId,
          deviceId: devId,
          plaintext,
          bundleHint: ownBundleMap.get(devId),
        });
        out.push({
          deviceId: devId,
          recipientUserId: currentUserId,
          envelope: env,
        });
      }
    } catch {
      // Non-fatal if companion device keys are temporarily unreachable
    }
  }

  return out;
}

/**
 * Encrypts a 1:1 DM plaintext for a peer user's primary device (backward-compatible single-envelope helper).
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

  const bundleRes = await keysApi.getUserKeys(peerUserId);
  const primaryDevice = bundleRes.devices?.[0];
  if (!primaryDevice) {
    throw new DmEncryptionError(
      'PEER_KEYS_MISSING',
      'Recipient has not published end-to-end encryption keys yet'
    );
  }
  knownPeerDeviceIds.set(
    peerUserId,
    (bundleRes.devices ?? []).map((d) => d.deviceId)
  );

  return encryptForSingleTargetDevice({
    client,
    keysApi,
    recipientUserId: peerUserId,
    deviceId: primaryDevice.deviceId,
    plaintext,
    bundleHint: primaryDevice,
  });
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
  currentDeviceId?: string | null;
  messages: ChatMessage[];
}): Promise<ChatMessage[]> {
  const { client, currentUserId, currentDeviceId, messages } = params;

  // 1. Batch ALL local IndexedDB cache lookups in parallel (30 sequential RPCs -> 1 parallel batch!)
  const cachedById = new Map<string, LocalMessagePlaintext | null>();
  if (client) {
    const needLookup = messages.filter(
      (m) => m.encrypted && !m.deleted && !(m.fileKey && m.envelope?.type === 'media-aes-gcm')
    );
    await Promise.all(
      needLookup.map(async (m) => {
        try {
          const cached = await client.loadLocalMessage(m.id);
          cachedById.set(m.id, cached);
        } catch {
          cachedById.set(m.id, null);
        }
      })
    );
  }

  const writes: Promise<void>[] = [];
  const out: ChatMessage[] = [];
  for (const msg of messages) {
    if (!msg.encrypted || msg.deleted) {
      out.push(msg);
      continue;
    }
    if (msg.fileKey && msg.envelope?.type === 'media-aes-gcm') {
      out.push({ ...msg, body: '', decryptionError: false });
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

    const cached = cachedById.get(msg.id);
    if (cached) {
      out.push({
        ...msg,
        body: cached.body,
        decryptionError: false,
      });
      continue;
    }

    // 2. Select matching device envelope (supports both multi-device `envelopes` array and single `envelope`)
    let targetEnv = msg.envelope ?? null;
    if (Array.isArray(msg.envelopes) && msg.envelopes.length > 0) {
      if (currentDeviceId) {
        const match = msg.envelopes.find((e) => e.deviceId === currentDeviceId);
        targetEnv = match?.envelope ?? null;
      } else if (!(currentUserId && msg.senderId === currentUserId)) {
        targetEnv = msg.envelopes[0]?.envelope ?? null;
      } else {
        targetEnv = null;
      }
    } else if (currentUserId && msg.senderId === currentUserId) {
      // Own single-device message not cached locally on this device
      out.push({
        ...msg,
        body: '[Encrypted on another device]',
        decryptionError: true,
      });
      continue;
    }

    if (!targetEnv) {
      out.push({
        ...msg,
        body:
          currentUserId && msg.senderId === currentUserId
            ? '[Encrypted on another device]'
            : '[Unable to decrypt encrypted message]',
        decryptionError: true,
      });
      continue;
    }

    // 3. Decrypt incoming envelope via Signal worker and write cache non-blocking in the background
    const env = targetEnv;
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
        setKnownPeerDeviceId(msg.senderId, env.senderDeviceId);
      }
      const decrypted = await client.decrypt({
        senderUserId: msg.senderId,
        envelope: {
          type: env.type,
          ciphertext: env.ciphertext,
          senderDeviceId: env.senderDeviceId,
        },
      });
      // Overlap cache writes with the remaining messages in this batch.
      writes.push(client
        .storeLocalMessage({
          id: msg.id,
          conversationId: msg.conversationId,
          senderId: msg.senderId,
          body: decrypted.plaintext,
          sentAt: msg.createdAt,
          encrypted: true,
        })
        .catch(() => undefined));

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

  // Immediate reopens must see the committed cache before trying the same envelope again.
  await Promise.all(writes);
  return out;
}
