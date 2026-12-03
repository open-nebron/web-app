'use client';

import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useWsClient } from '@/hooks/use-ws';
import { chatApi, isValidConversationId } from '@/lib/chat-api';
import { useAuthStore } from '@/lib/auth-store';
import { useCrypto } from '@/hooks/use-crypto';
import { keysApi } from '@/lib/keys-api';
import {
  cacheSentEncryptedMessage,
  encryptDmMessage,
} from '@/lib/crypto/dm-e2e';
import { encryptGroupChatMessage } from '@/lib/crypto/group-e2e';
import { toast } from '@/components/ui/use-toast';
import type { ChatMessage, Conversation } from '@/lib/chat-types';

export function useSendMessage(
  conversationId: string,
  options?: {
    onSlowMode?: (retryAfterSeconds: number) => void;
    encrypted?: boolean;
    peerUserId?: string;
    conversationKind?: 'direct' | 'group' | 'channel';
    memberUserIds?: string[];
  }
) {
  const queryClient = useQueryClient();
  const { sendMessage: wsSendMessage, status: wsStatus } = useWsClient();
  const user = useAuthStore((s) => s.user);
  const { client: cryptoClient } = useCrypto();
  const onSlowMode = options?.onSlowMode;

  const sendMessage = useCallback(
    async (
      body: string,
      replyToId?: string,
      forwardOf?: { messageId: string; conversationId: string; senderId?: string }
    ) => {
      if (!isValidConversationId(conversationId) || (!body.trim() && !forwardOf) || !user) return;

      const trimmedBody = body.trim();
      const clientId = 'c-' + Date.now() + '-' + Math.random().toString(36).substring(2, 8);
      const tempId = 'temp-' + clientId;
      const nowIso = new Date().toISOString();

      const convList = queryClient.getQueriesData<Conversation[]>({
        queryKey: ['conversations'],
      });
      let activeConv: Conversation | undefined;
      for (const [, list] of convList) {
        activeConv = list?.find((c) => c.id === conversationId);
        if (activeConv) break;
      }

      const isEncryptedConv = Boolean(
        options?.encrypted ||
          activeConv?.encryptionLocked ||
          activeConv?.encryption_locked
      );
      const effectiveKind =
        options?.conversationKind || activeConv?.kind || 'direct';
      const targetPeerId = options?.peerUserId || activeConv?.peerUserId;

      const optimisticMessage: ChatMessage = {
        id: tempId,
        conversationId,
        senderId: user.userId,
        body: trimmedBody,
        createdAt: nowIso,
        editedAt: null,
        deleted: false,
        status: 'sending',
        clientId,
        encrypted: isEncryptedConv,
        replyToId: replyToId || null,
        forwardedFrom: forwardOf
          ? {
              senderId: forwardOf.senderId || user.userId,
              messageId: forwardOf.messageId,
              conversationId: forwardOf.conversationId,
            }
          : null,
      };

      const messagesKey = ['messages', conversationId];

      // 1. Optimistically append message to the messages query cache
      queryClient.setQueryData<any>(messagesKey, (old: any) => {
        if (!old || !old.pages || old.pages.length === 0) {
          return {
            pages: [{ data: [optimisticMessage], hasMore: false }],
            pageParams: [undefined],
          };
        }
        const firstPage = old.pages[0];
        return {
          ...old,
          pages: [
            { ...firstPage, data: [optimisticMessage, ...(firstPage.data || [])] },
            ...old.pages.slice(1),
          ],
        };
      });

      // 2. Optimistically update lastMessage in conversations list
      queryClient.setQueriesData<Conversation[]>(
        { queryKey: ['conversations'] },
        (old) => {
          if (!old) return old;
          const idx = old.findIndex((c) => c.id === conversationId);
          if (idx === -1) return old;
          const updated: Conversation = {
            ...old[idx],
            lastMessage: {
              id: tempId,
              body: trimmedBody,
              senderId: user.userId,
              createdAt: nowIso,
              encrypted: isEncryptedConv,
            },
            lastMessageAt: nowIso,
          };
          return [updated, ...old.filter((_, i) => i !== idx)];
        }
      );

      // 3. Encrypt if conversation is E2E, then send via WebSocket (or HTTP fallback)
      try {
        let encryptionPayload:
          | {
              encrypted: true;
              group_encrypted?: boolean;
              envelope: {
                type: number | string;
                ciphertext: string;
                senderDeviceId: string;
                distributionId?: string;
              };
            }
          | undefined;

        if (isEncryptedConv) {
          if (effectiveKind === 'group' || effectiveKind === 'channel') {
            let memberIds = options?.memberUserIds;
            if (!memberIds || memberIds.length === 0) {
              const membersRes = await chatApi.listMembers(conversationId, {
                limit: 100,
              });
              memberIds = membersRes.data.map((m) => m.userId);
            }
            const grpEnvelope = await encryptGroupChatMessage({
              client: cryptoClient,
              keysApi,
              chatApi,
              conversationId,
              currentUserId: user.userId,
              memberUserIds: memberIds,
              plaintext: trimmedBody,
            });
            encryptionPayload = {
              encrypted: true,
              group_encrypted: true,
              envelope: grpEnvelope,
            };
          } else {
            if (!targetPeerId) {
              throw new Error('Cannot encrypt message without peer user ID');
            }
            const envelope = await encryptDmMessage({
              client: cryptoClient,
              keysApi,
              peerUserId: targetPeerId,
              plaintext: trimmedBody,
            });
            encryptionPayload = { encrypted: true, envelope };
          }
        }

        let confirmedMessage: ChatMessage | null = null;

        if (wsStatus === 'connected') {
          const res = await wsSendMessage(
            conversationId,
            encryptionPayload ? null : trimmedBody,
            clientId,
            replyToId,
            forwardOf,
            encryptionPayload
          );
          confirmedMessage = res?.payload?.message ?? null;
        } else {
          const res = await chatApi.sendMessageHttp(
            conversationId,
            encryptionPayload ? null : trimmedBody,
            clientId,
            replyToId,
            forwardOf,
            encryptionPayload
          );
          confirmedMessage = res?.message ?? null;
        }

        if (encryptionPayload && confirmedMessage?.id) {
          await cacheSentEncryptedMessage({
            client: cryptoClient,
            messageId: confirmedMessage.id,
            conversationId,
            senderId: user.userId,
            plaintext: trimmedBody,
            sentAt: confirmedMessage.createdAt || nowIso,
          });
          queryClient.setQueriesData<Conversation[]>(
            { queryKey: ['conversations'] },
            (old) =>
              old?.map((c) =>
                c.id === conversationId
                  ? { ...c, encryptionLocked: true, encryption_locked: true }
                  : c
              )
          );
        }

        // 4. Update optimistic message to confirmed status
        queryClient.setQueryData<any>(messagesKey, (old: any) => {
          if (!old?.pages) return old;
          return {
            ...old,
            pages: old.pages.map((p: any) => ({
              ...p,
              data: (p.data || []).map((m: ChatMessage) => {
                if (m.clientId === clientId || m.id === tempId) {
                  return {
                    ...m,
                    id: confirmedMessage?.id || m.id,
                    createdAt: confirmedMessage?.createdAt || m.createdAt,
                    encrypted: encryptionPayload ? true : m.encrypted,
                    status: 'sent' as const,
                  };
                }
                return m;
              }),
            })),
          };
        });
      } catch (err: any) {
        const errPayload = err?.data?.error || err?.payload || err?.error || err;
        if (errPayload?.code === 'slow_mode') {
          const retryAfter = Number(errPayload.retryAfterSeconds ?? 5);
          onSlowMode?.(retryAfter);
          queryClient.setQueryData<any>(messagesKey, (old: any) => {
            if (!old?.pages) return old;
            return {
              ...old,
              pages: old.pages.map((p: any) => ({
                ...p,
                data: (p.data || []).filter(
                  (m: ChatMessage) => m.clientId !== clientId && m.id !== tempId
                ),
              })),
            };
          });
          return;
        }
        if (isEncryptedConv || errPayload?.code === 'encryption_required') {
          toast({
            variant: 'destructive',
            title: 'Encrypted send failed',
            description:
              err instanceof Error
                ? err.message
                : 'Could not encrypt message for this locked conversation',
          });
        }
        console.error('[useSendMessage] Failed to send message:', err);
        // Mark optimistic message as failed
        queryClient.setQueryData<any>(messagesKey, (old: any) => {
          if (!old?.pages) return old;
          return {
            ...old,
            pages: old.pages.map((p: any) => ({
              ...p,
              data: (p.data || []).map((m: ChatMessage) => {
                if (m.clientId === clientId || m.id === tempId) {
                  return { ...m, status: 'failed' as const };
                }
                return m;
              }),
            })),
          };
        });
      }
    },
    [
      conversationId,
      user,
      wsStatus,
      wsSendMessage,
      queryClient,
      onSlowMode,
      cryptoClient,
      options?.encrypted,
      options?.peerUserId,
      options?.conversationKind,
      options?.memberUserIds,
    ]
  );

  return { sendMessage };
}
