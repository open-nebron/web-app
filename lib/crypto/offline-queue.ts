import {
  encryptDmForAllDevices,
  type DmCryptoClient,
  type DmKeysApi,
} from '@/lib/crypto/dm-e2e';
import {
  encryptGroupChatMessage,
  type GroupChatApi,
  type GroupCryptoClient,
} from '@/lib/crypto/group-e2e';
import type {
  GroupCiphertextEnvelope,
  MultiDeviceCiphertextEnvelope,
  OfflineOutboxItem,
  SignalCiphertextEnvelope,
} from '@/lib/crypto/types';
import type { ChatMessage } from '@/lib/chat-types';

export interface OfflineOutboxCryptoClient extends GroupCryptoClient, DmCryptoClient {
  enqueueOfflineMessage(item: OfflineOutboxItem): Promise<void>;
  listOfflineMessages(params?: {
    conversationId?: string;
  }): Promise<OfflineOutboxItem[]>;
  removeOfflineMessage(clientId: string): Promise<void>;
}

/**
 * Encrypts a message with existing offline Signal sessions if available, otherwise stores it encrypted under
 * the local AES-GCM key (`needsEncryptionOnFlush: true`) inside IndexedDB `offline_outbox` to wait for network.
 */
export async function queueOfflineMessage(params: {
  client: OfflineOutboxCryptoClient | null;
  clientId: string;
  conversationId: string;
  encrypted: boolean;
  conversationKind: 'direct' | 'group' | 'channel';
  body: string;
  peerUserId?: string;
  peerDeviceIds?: string[];
  memberUserIds?: string[];
  replyToId?: string;
  forwardOf?: { messageId: string; conversationId: string; senderId?: string };
}): Promise<OfflineOutboxItem> {
  const {
    client,
    clientId,
    conversationId,
    encrypted,
    conversationKind,
    body,
    peerUserId,
    peerDeviceIds = [],
    memberUserIds,
    replyToId,
    forwardOf,
  } = params;

  if (!client) {
    throw new Error('Crypto worker is not initialized on this device');
  }

  const createdAt = new Date().toISOString();
  const base: OfflineOutboxItem = {
    clientId,
    conversationId,
    encrypted,
    body,
    ...(peerUserId ? { peerUserId } : {}),
    ...(memberUserIds ? { memberUserIds } : {}),
    ...(replyToId ? { replyToId } : {}),
    ...(forwardOf ? { forwardOf } : {}),
    createdAt,
  };

  if (!encrypted) {
    await client.enqueueOfflineMessage(base);
    return base;
  }

  if (conversationKind === 'group' || conversationKind === 'channel') {
    try {
      const grpEnv = await client.encryptGroup({
        groupId: conversationId,
        plaintext: body,
      });
      const item: OfflineOutboxItem = {
        ...base,
        groupEncrypted: true,
        envelope: grpEnv,
        needsEncryptionOnFlush: false,
      };
      await client.enqueueOfflineMessage(item);
      return item;
    } catch {
      const item: OfflineOutboxItem = {
        ...base,
        groupEncrypted: true,
        needsEncryptionOnFlush: true,
      };
      await client.enqueueOfflineMessage(item);
      return item;
    }
  }

  // 1:1 DM: check whether we already hold Signal sessions for known peer devices offline
  if (peerUserId && peerDeviceIds.length > 0) {
    try {
      const sessionEnvelopes: MultiDeviceCiphertextEnvelope[] = [];
      let allHaveSession = true;
      for (const devId of peerDeviceIds) {
        const has = await client.hasSession({
          peerUserId,
          peerDeviceId: devId,
        });
        if (!has) {
          allHaveSession = false;
          break;
        }
        const res = await client.encrypt({
          recipientUserId: peerUserId,
          recipientDeviceId: devId,
          plaintext: body,
        });
        sessionEnvelopes.push({
          deviceId: devId,
          recipientUserId: peerUserId,
          envelope: res.envelope,
        });
      }
      if (allHaveSession && sessionEnvelopes.length > 0) {
        const item: OfflineOutboxItem = {
          ...base,
          envelopes: sessionEnvelopes,
          envelope: sessionEnvelopes[0].envelope,
          needsEncryptionOnFlush: false,
        };
        await client.enqueueOfflineMessage(item);
        return item;
      }
    } catch {
      // Fall back to waiting for network & prekey bundle
    }
  }

  const deferredItem: OfflineOutboxItem = {
    ...base,
    needsEncryptionOnFlush: true,
  };
  await client.enqueueOfflineMessage(deferredItem);
  return deferredItem;
}

export interface FlushEncryptionPayload {
  encrypted: true;
  group_encrypted?: boolean;
  envelope?: SignalCiphertextEnvelope | GroupCiphertextEnvelope;
  envelopes?: MultiDeviceCiphertextEnvelope[];
}

/**
 * Drains queued offline messages from IndexedDB in FIFO chronological order once connectivity returns.
 */
export async function flushOfflineOutbox(params: {
  client: OfflineOutboxCryptoClient | null;
  keysApi: DmKeysApi;
  chatApi: GroupChatApi;
  currentUserId: string;
  currentDeviceId?: string | null;
  conversationId?: string;
  sendQueuedMessage: (
    item: OfflineOutboxItem,
    encryption?: FlushEncryptionPayload
  ) => Promise<ChatMessage | null>;
}): Promise<{ flushed: number; failedClientId?: string }> {
  const {
    client,
    keysApi,
    chatApi,
    currentUserId,
    currentDeviceId,
    conversationId,
    sendQueuedMessage,
  } = params;

  if (!client) return { flushed: 0 };

  const queued = await client.listOfflineMessages({ conversationId });
  let flushed = 0;

  for (const item of queued) {
    try {
      let encryptionPayload: FlushEncryptionPayload | undefined;

      if (item.encrypted) {
        if (item.needsEncryptionOnFlush) {
          if (item.groupEncrypted) {
            const env = await encryptGroupChatMessage({
              client,
              keysApi,
              chatApi,
              conversationId: item.conversationId,
              currentUserId,
              memberUserIds: item.memberUserIds || [currentUserId],
              plaintext: item.body || '',
            });
            encryptionPayload = {
              encrypted: true,
              group_encrypted: true,
              envelope: env,
            };
          } else {
            if (!item.peerUserId) {
              throw new Error('Missing peerUserId for deferred offline DM encryption');
            }
            const envelopes = await encryptDmForAllDevices({
              client,
              keysApi,
              peerUserId: item.peerUserId,
              currentUserId,
              currentDeviceId,
              plaintext: item.body || '',
            });
            encryptionPayload = {
              encrypted: true,
              envelope: envelopes[0]?.envelope,
              envelopes,
            };
          }
        } else {
          encryptionPayload = {
            encrypted: true,
            ...(item.groupEncrypted ? { group_encrypted: true } : {}),
            ...(item.envelope ? { envelope: item.envelope } : {}),
            ...(item.envelopes?.length ? { envelopes: item.envelopes } : {}),
          };
        }
      }

      const confirmed = await sendQueuedMessage(item, encryptionPayload);
      if (confirmed?.id && item.body) {
        await client
          .storeLocalMessage({
            id: confirmed.id,
            conversationId: item.conversationId,
            senderId: currentUserId,
            body: item.body,
            sentAt: confirmed.createdAt || item.createdAt,
            encrypted: item.encrypted,
          })
          .catch(() => undefined);
      }
      await client.removeOfflineMessage(item.clientId);
      flushed++;
    } catch {
      return { flushed, failedClientId: item.clientId };
    }
  }

  return { flushed };
}
