import { useAuthStore } from '@/lib/auth-store';
import { useCryptoStore } from '@/hooks/use-crypto';
import { chatApi } from '@/lib/chat-api';
import type { ChatMessage, Conversation } from '@/lib/chat-types';
import { keysApi } from '@/lib/keys-api';
import {
  cacheSentEncryptedMessage,
  encryptDmForAllDevices,
} from '@/lib/crypto/dm-e2e';
import {
  encryptGroupChatMessage,
  type GroupCryptoClient,
} from '@/lib/crypto/group-e2e';
import { getCryptoClient } from '@/lib/crypto/rpc';
import { getPeerKeyStatus } from '@/lib/crypto/peer-keys';

export interface SmartSendParams {
  conversationId: string;
  body: string;
  forwardOf?: { messageId: string; conversationId: string; senderId?: string };
  conversationsHint?: Conversation[];
  peerUserIdHint?: string;
  cryptoClient?: GroupCryptoClient | null;
  currentUserId?: string | null;
  currentDeviceId?: string | null;
}

/**
 * Sends a message over HTTP to a conversation (used by Share, Forward, and Story Reply dialogs),
 * automatically encrypting via Signal Multi-Device E2E or Group Sender Keys whenever recipients have keys.
 */
export async function sendSmartConversationMessage(
  params: SmartSendParams
): Promise<{ message: ChatMessage }> {
  const {
    conversationId,
    body,
    forwardOf,
    conversationsHint,
    peerUserIdHint,
  } = params;

  const currentUserId =
    params.currentUserId ?? useAuthStore.getState().user?.userId ?? null;
  const currentDeviceId =
    params.currentDeviceId ?? useCryptoStore.getState().deviceId ?? null;
  const cryptoClient =
    params.cryptoClient ??
    (typeof Worker !== 'undefined' ? getCryptoClient() : null);

  let targetConv = conversationsHint?.find((c) => c.id === conversationId);
  if (!targetConv) {
    try {
      const list = await chatApi.listConversations({ limit: 100 });
      targetConv = list.find((c) => c.id === conversationId);
    } catch {
      targetConv = undefined;
    }
  }

  let groupMemberIds: string[] = [];
  let peerUserId = peerUserIdHint || targetConv?.peerUserId;
  if (targetConv?.kind === 'group') {
    const membersRes = await chatApi.listMembers(conversationId, { limit: 100 });
    groupMemberIds = membersRes.data
      .map((m) => m.userId)
      .filter((uid) => uid && uid !== currentUserId);
  } else if (!peerUserId && currentUserId) {
    try {
      const membersRes = await chatApi.listMembers(conversationId, { limit: 20 });
      peerUserId = membersRes.data.find((m) => m.userId !== currentUserId)?.userId;
    } catch {
      // Ignore if DM conversation members endpoint is unavailable
    }
  }

  const targetIds =
    targetConv?.kind === 'group'
      ? groupMemberIds
      : peerUserId
        ? [peerUserId]
        : [];
  const keySummary =
    targetIds.length > 0
      ? await getPeerKeyStatus(targetIds, { keysApiClient: keysApi }).catch(() => null)
      : null;

  const shouldEncrypt = Boolean(
    keySummary
      ? keySummary.withKeys.length > 0
      : targetConv?.encryptionLocked || targetConv?.encryption_locked
  );

  if (!shouldEncrypt) {
    return chatApi.sendMessageHttp(
      conversationId,
      body,
      undefined,
      undefined,
      forwardOf
    );
  }

  if (!currentUserId || !cryptoClient) {
    throw new Error('End-to-end encryption keys are not ready on this device');
  }

  if (targetConv?.kind === 'group') {
    const keyedIds = keySummary ? keySummary.withKeys : groupMemberIds;
    const unkeyedIds = keySummary ? keySummary.withoutKeys : [];
    const grpEnv = await encryptGroupChatMessage({
      client: cryptoClient,
      keysApi,
      chatApi,
      conversationId,
      currentUserId,
      memberUserIds: keyedIds,
      plaintext: body,
    });
    const isPartial = unkeyedIds.length > 0;
    const recipientEncryption = isPartial
      ? [
          ...keyedIds.map((uid) => ({ userId: uid, encrypted: true })),
          ...unkeyedIds.map((uid) => ({ userId: uid, encrypted: false })),
        ]
      : undefined;
    const res = await chatApi.sendMessageHttp(
      conversationId,
      isPartial ? body : null,
      undefined,
      undefined,
      forwardOf,
      {
        encrypted: true,
        group_encrypted: true,
        envelope: grpEnv,
        ...(recipientEncryption ? { recipientEncryption } : {}),
      }
    );
    if (res.message?.id) {
      await cacheSentEncryptedMessage({
        client: cryptoClient,
        messageId: res.message.id,
        conversationId,
        senderId: currentUserId,
        plaintext: body,
        sentAt: res.message.createdAt || new Date().toISOString(),
      });
    }
    return res;
  }

  if (!peerUserId) {
    throw new Error('Cannot resolve recipient for encrypted conversation');
  }

  const envelopes = await encryptDmForAllDevices({
    client: cryptoClient,
    keysApi,
    peerUserId,
    currentUserId,
    currentDeviceId,
    plaintext: body,
  });

  const res = await chatApi.sendMessageHttp(
    conversationId,
    null,
    undefined,
    undefined,
    forwardOf,
    {
      encrypted: true,
      envelope: envelopes[0]?.envelope,
      envelopes,
    }
  );
  if (res.message?.id) {
    await cacheSentEncryptedMessage({
      client: cryptoClient,
      messageId: res.message.id,
      conversationId,
      senderId: currentUserId,
      plaintext: body,
      sentAt: res.message.createdAt || new Date().toISOString(),
    });
  }
  return res;
}
