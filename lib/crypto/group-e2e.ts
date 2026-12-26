import type {
  GroupCiphertextEnvelope,
  GroupSenderKeyResult,
  SignalCiphertextEnvelope,
} from '@/lib/crypto/types';
import {
  encryptDmForAllDevices,
  type DmCryptoClient,
  type DmKeysApi,
} from '@/lib/crypto/dm-e2e';
import type { ChatMessage } from '@/lib/chat-types';

export interface GroupCryptoClient extends DmCryptoClient {
  createGroupSenderKey(params: {
    groupId: string;
    distributionId?: string;
  }): Promise<GroupSenderKeyResult>;
  processGroupSenderKey(params: {
    groupId: string;
    senderUserId: string;
    senderDeviceId: string;
    distributionId: string;
    distributionMessage: string;
  }): Promise<void>;
  encryptGroup(params: {
    groupId: string;
    plaintext: string;
  }): Promise<GroupCiphertextEnvelope>;
  decryptGroup(params: {
    groupId: string;
    senderUserId: string;
    envelope: GroupCiphertextEnvelope;
  }): Promise<{ plaintext: string }>;
}

export interface SenderKeyDistributionItem {
  conversationId: string;
  senderId: string;
  distributionId: string;
  senderKeyId: string;
  recipientDeviceId?: string;
  envelope: SignalCiphertextEnvelope;
  createdAt: string;
}

export interface GroupChatApi {
  publishSenderKeyDistributions(
    conversationId: string,
    payload: {
      distributionId: string;
      senderKeyId?: string;
      envelopes: Array<{
        recipientUserId: string;
        recipientDeviceId?: string;
        envelope: SignalCiphertextEnvelope;
      }>;
    }
  ): Promise<unknown>;
  getSenderKeyDistributions(
    conversationId: string
  ): Promise<SenderKeyDistributionItem[]>;
}

const processedDistKeys = new Set<string>();
const distributedGroupSet = new Map<string, string>();

export function clearGroupE2ECaches(): void {
  processedDistKeys.clear();
  distributedGroupSet.clear();
}

/**
 * Generates (or rotates) the caller's Signal Sender Key for a group/channel and distributes
 * pairwise-encrypted copies to every peer member via 1:1 Signal sessions.
 */
export async function ensureAndDistributeGroupSenderKey(params: {
  client: GroupCryptoClient | null;
  keysApi: DmKeysApi;
  chatApi: GroupChatApi;
  conversationId: string;
  currentUserId: string;
  memberUserIds: string[];
  forceRotate?: boolean;
}): Promise<GroupSenderKeyResult> {
  const {
    client,
    keysApi,
    chatApi,
    conversationId,
    currentUserId,
    memberUserIds,
    forceRotate = false,
  } = params;

  if (!client) {
    throw new Error('Crypto worker is not initialized on this device');
  }

  const distributionIdOverride = forceRotate ? crypto.randomUUID() : undefined;
  const senderKey = await client.createGroupSenderKey({
    groupId: conversationId,
    ...(distributionIdOverride ? { distributionId: distributionIdOverride } : {}),
  });

  const peerIds = Array.from(
    new Set(memberUserIds.filter((uid) => uid && uid !== currentUserId))
  );

  const distPayload = JSON.stringify({
    distributionId: senderKey.distributionId,
    senderDeviceId: senderKey.senderDeviceId,
    distributionMessage: senderKey.distributionMessage,
  });

  const envelopes: Array<{
    recipientUserId: string;
    recipientDeviceId?: string;
    envelope: SignalCiphertextEnvelope;
  }> = [];

  for (const peerId of peerIds) {
    try {
      const peerEnvelopes = await encryptDmForAllDevices({
        client,
        keysApi,
        peerUserId: peerId,
        plaintext: distPayload,
      });
      for (const entry of peerEnvelopes) {
        envelopes.push({
          recipientUserId: peerId,
          recipientDeviceId: entry.deviceId,
          envelope: entry.envelope,
        });
      }
    } catch {
      // Peer might not have published E2E keys yet; remaining members still receive sender key
    }
  }

  await chatApi.publishSenderKeyDistributions(conversationId, {
    distributionId: senderKey.distributionId,
    senderKeyId: senderKey.distributionId,
    envelopes,
  });

  distributedGroupSet.set(
    conversationId,
    `${senderKey.distributionId}:${peerIds.sort().join(',')}`
  );
  return senderKey;
}

/**
 * Fetches pending pairwise-encrypted sender key distributions for the caller and imports them into Signal storage.
 */
export async function syncIncomingGroupSenderKeys(params: {
  client: GroupCryptoClient | null;
  chatApi: GroupChatApi;
  conversationId: string;
  currentUserId: string;
}): Promise<number> {
  const { client, chatApi, conversationId, currentUserId } = params;
  if (!client) return 0;

  const items = await chatApi.getSenderKeyDistributions(conversationId);
  let importedCount = 0;

  for (const item of items) {
    if (item.senderId === currentUserId) continue;
    const cacheKey = `${conversationId}:${item.senderId}:${item.distributionId}`;
    if (processedDistKeys.has(cacheKey)) continue;

    try {
      const dec = await client.decrypt({
        senderUserId: item.senderId,
        envelope: item.envelope,
      });
      const parsed = JSON.parse(dec.plaintext) as {
        distributionId: string;
        senderDeviceId: string;
        distributionMessage: string;
      };
      await client.processGroupSenderKey({
        groupId: conversationId,
        senderUserId: item.senderId,
        senderDeviceId: parsed.senderDeviceId || item.envelope.senderDeviceId,
        distributionId: parsed.distributionId || item.distributionId,
        distributionMessage: parsed.distributionMessage,
      });
      processedDistKeys.add(cacheKey);
      importedCount++;
    } catch {
      // Distribution encrypted for another device/epoch or already consumed
    }
  }

  return importedCount;
}

/**
 * Imports a single live WS `sender_key_dist` event directly into the worker's Signal SenderKeyStore.
 */
export async function processLiveSenderKeyDistribution(params: {
  client: GroupCryptoClient | null;
  item: SenderKeyDistributionItem;
  currentUserId: string;
}): Promise<boolean> {
  const { client, item, currentUserId } = params;
  if (!client || item.senderId === currentUserId) return false;

  const cacheKey = `${item.conversationId}:${item.senderId}:${item.distributionId}`;
  if (processedDistKeys.has(cacheKey)) return false;

  const dec = await client.decrypt({
    senderUserId: item.senderId,
    envelope: item.envelope,
  });
  const parsed = JSON.parse(dec.plaintext) as {
    distributionId: string;
    senderDeviceId: string;
    distributionMessage: string;
  };
  await client.processGroupSenderKey({
    groupId: item.conversationId,
    senderUserId: item.senderId,
    senderDeviceId: parsed.senderDeviceId || item.envelope.senderDeviceId,
    distributionId: parsed.distributionId || item.distributionId,
    distributionMessage: parsed.distributionMessage,
  });
  processedDistKeys.add(cacheKey);
  return true;
}

/**
 * Encrypts a group or Space channel message with Signal Sender Keys, ensuring distribution first.
 */
export async function encryptGroupChatMessage(params: {
  client: GroupCryptoClient | null;
  keysApi: DmKeysApi;
  chatApi: GroupChatApi;
  conversationId: string;
  currentUserId: string;
  memberUserIds: string[];
  plaintext: string;
}): Promise<GroupCiphertextEnvelope> {
  const {
    client,
    keysApi,
    chatApi,
    conversationId,
    currentUserId,
    memberUserIds,
    plaintext,
  } = params;

  if (!client) {
    throw new Error('Crypto worker is not initialized on this device');
  }

  const peerSignature = Array.from(
    new Set(memberUserIds.filter((uid) => uid && uid !== currentUserId))
  )
    .sort()
    .join(',');

  const existingDist = distributedGroupSet.get(conversationId);
  const membersChanged = existingDist
    ? existingDist.slice(existingDist.indexOf(':') + 1) !== peerSignature
    : false;

  if (!existingDist || membersChanged) {
    await ensureAndDistributeGroupSenderKey({
      client,
      keysApi,
      chatApi,
      conversationId,
      currentUserId,
      memberUserIds,
      forceRotate: membersChanged,
    });
  }

  try {
    return await client.encryptGroup({ groupId: conversationId, plaintext });
  } catch {
    // Worker restarted or lacked local sender key -> generate & distribute fresh key, then encrypt
    await ensureAndDistributeGroupSenderKey({
      client,
      keysApi,
      chatApi,
      conversationId,
      currentUserId,
      memberUserIds,
      forceRotate: true,
    });
    return client.encryptGroup({ groupId: conversationId, plaintext });
  }
}

/**
 * Decrypts group/Space channel encrypted messages (`envelope.type === 'sender_key'`),
 * pulling sender key distributions on demand and caching plaintext in encrypted IndexedDB.
 */
export async function decryptGroupChatMessages(params: {
  client: GroupCryptoClient | null;
  chatApi: GroupChatApi;
  currentUserId: string | null;
  conversationId: string;
  messages: ChatMessage[];
}): Promise<ChatMessage[]> {
  const { client, chatApi, currentUserId, conversationId, messages } = params;

  // Batch ALL local IndexedDB cache lookups in parallel
  const cachedById = new Map<string, { body: string } | null>();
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

  const out: ChatMessage[] = [];
  let syncedThisBatch = false;

  for (const msg of messages) {
    if (!msg.encrypted || msg.deleted) {
      out.push(msg);
      continue;
    }

    if (msg.fileKey && msg.envelope?.type === 'media-aes-gcm') {
      out.push({ ...msg, body: '', decryptionError: false });
      continue;
    }

    if (msg.encryptionStatus === 'partial' && currentUserId && msg.recipientEncryption?.length) {
      const ownEntry = msg.recipientEncryption.find((r) => r.userId === currentUserId);
      if (ownEntry && !ownEntry.encrypted && typeof msg.body === 'string') {
        out.push({ ...msg, decryptionError: false });
        continue;
      }
    }

    if (!client) {
      if (msg.encryptionStatus === 'partial' && typeof msg.body === 'string' && msg.body.length > 0) {
        out.push({ ...msg, decryptionError: false });
        continue;
      }
      out.push({
        ...msg,
        body: '[Unable to decrypt encrypted message]',
        decryptionError: true,
      });
      continue;
    }

    const cached = cachedById.get(msg.id);
    if (cached) {
      out.push({ ...msg, body: cached.body, decryptionError: false });
      continue;
    }

    if (currentUserId && msg.senderId === currentUserId) {
      out.push({
        ...msg,
        body: '[Encrypted on another device]',
        decryptionError: true,
      });
      continue;
    }

    const env = msg.envelope;
    if (
      !env ||
      env.type !== 'sender_key' ||
      typeof env.ciphertext !== 'string' ||
      typeof env.senderDeviceId !== 'string' ||
      typeof env.distributionId !== 'string'
    ) {
      out.push({
        ...msg,
        body: '[Unable to decrypt encrypted message]',
        decryptionError: true,
      });
      continue;
    }

    const senderKeyEnv: GroupCiphertextEnvelope = {
      type: 'sender_key',
      distributionId: env.distributionId,
      senderDeviceId: env.senderDeviceId,
      ciphertext: env.ciphertext,
    };

    try {
      const dec = await client.decryptGroup({
        groupId: conversationId,
        senderUserId: msg.senderId,
        envelope: senderKeyEnv,
      });
      void client
        .storeLocalMessage({
          id: msg.id,
          conversationId: msg.conversationId,
          senderId: msg.senderId,
          body: dec.plaintext,
          sentAt: msg.createdAt,
        })
        .catch(() => undefined);
      out.push({ ...msg, body: dec.plaintext, decryptionError: false });
    } catch {
      if (!syncedThisBatch && currentUserId) {
        syncedThisBatch = true;
        await syncIncomingGroupSenderKeys({
          client,
          chatApi,
          conversationId,
          currentUserId,
        }).catch(() => 0);

        try {
          const retried = await client.decryptGroup({
            groupId: conversationId,
            senderUserId: msg.senderId,
            envelope: senderKeyEnv,
          });
          void client
            .storeLocalMessage({
              id: msg.id,
              conversationId: msg.conversationId,
              senderId: msg.senderId,
              body: retried.plaintext,
              sentAt: msg.createdAt,
            })
            .catch(() => undefined);
          out.push({ ...msg, body: retried.plaintext, decryptionError: false });
          continue;
        } catch {
          // Non-member or pre-join historical message (forward secrecy)
        }
      }
      if (msg.encryptionStatus === 'partial' && typeof msg.body === 'string' && msg.body.length > 0) {
        out.push({ ...msg, decryptionError: false });
        continue;
      }
      out.push({
        ...msg,
        body: '[Unable to decrypt encrypted message]',
        decryptionError: true,
      });
    }
  }

  return out;
}
