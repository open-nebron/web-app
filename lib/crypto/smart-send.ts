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
 * automatically encrypting via Signal Multi-Device E2E or Group Sender Keys when the target
 * conversation has `encryptionLocked: true`.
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

  const isEncrypted = Boolean(
    targetConv?.encryptionLocked || targetConv?.encryption_locked
  );

  if (!isEncrypted) {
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
    const membersRes = await chatApi.listMembers(conversationId, { limit: 100 });
    const memberIds = membersRes.data.map((m) => m.userId);
    const grpEnv = await encryptGroupChatMessage({
      client: cryptoClient,
      keysApi,
      chatApi,
      conversationId,
      currentUserId,
      memberUserIds: memberIds,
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
        group_encrypted: true,
        envelope: grpEnv,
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

  let peerUserId = peerUserIdHint || targetConv?.peerUserId;
  if (!peerUserId) {
    const membersRes = await chatApi.listMembers(conversationId, { limit: 20 });
    peerUserId = membersRes.data.find((m) => m.userId !== currentUserId)?.userId;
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
