'use client';

import { useCallback, useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useWsClient } from '@/hooks/use-ws';
import { chatApi, isValidConversationId } from '@/lib/chat-api';
import { useAuthStore } from '@/lib/auth-store';
import { useCrypto } from '@/hooks/use-crypto';
import { keysApi } from '@/lib/keys-api';
import {
  cacheSentEncryptedMessage,
  encryptDmForAllDevices,
} from '@/lib/crypto/dm-e2e';
import { encryptGroupChatMessage } from '@/lib/crypto/group-e2e';
import { getPeerKeyStatus } from '@/lib/crypto/peer-keys';
import {
  flushOfflineOutbox,
  queueOfflineMessage,
  type FlushEncryptionPayload,
} from '@/lib/crypto/offline-queue';
import { toast } from '@/components/ui/use-toast';
import type { ChatMessage, Conversation, EncryptionStatus } from '@/lib/chat-types';

type SendEncryptionPayload = Omit<FlushEncryptionPayload, 'encrypted'> & {
  encrypted: boolean;
  recipientEncryption?: Array<{ userId: string; encrypted: boolean }>;
  encryptionFallback?: 'encrypt_error';
};

export interface SendMessageEncryptErrorInfo {
  body: string;
  replyToId?: string;
  forwardOf?: { messageId: string; conversationId: string; senderId?: string };
  error: unknown;
}

function reportEncryptionError(error: unknown, context: Record<string, unknown>): void {
  console.error('[E2E] Message encryption failed:', error, context);
  try {
    const sentry = (globalThis as { Sentry?: { captureException?: (e: unknown, ctx?: unknown) => void } })
      .Sentry;
    sentry?.captureException?.(error, { extra: context });
  } catch {
    // Non-blocking Sentry bridge
  }
}

export function useSendMessage(
  conversationId: string,
  options?: {
    onSlowMode?: (retryAfterSeconds: number) => void;
    onEncryptFailure?: (info: SendMessageEncryptErrorInfo) => void;
    encrypted?: boolean;
    skipE2E?: boolean;
    peerUserId?: string;
    conversationKind?: 'direct' | 'group' | 'channel';
    memberUserIds?: string[];
  }
) {
  const queryClient = useQueryClient();
  const { sendMessage: wsSendMessage, status: wsStatus } = useWsClient();
  const user = useAuthStore((s) => s.user);
  const { client: cryptoClient, deviceId, status: cryptoStatus } = useCrypto();
  const onSlowMode = options?.onSlowMode;
  const isFlushingRef = useRef(false);

  const runFlushOutbox = useCallback(async () => {
    if (!cryptoClient || cryptoStatus !== 'ready' || !user || isFlushingRef.current) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    isFlushingRef.current = true;
    try {
      await flushOfflineOutbox({
        client: cryptoClient,
        keysApi,
        chatApi,
        currentUserId: user.userId,
        currentDeviceId: deviceId,
        conversationId,
        sendQueuedMessage: async (item, encPayload) => {
          let confirmed: ChatMessage | null = null;
          if (wsStatus === 'connected') {
            const res = await wsSendMessage(
              item.conversationId,
              encPayload ? null : (item.body ?? ''),
              item.clientId,
              item.replyToId,
              item.forwardOf,
              encPayload
            );
            confirmed = res?.payload?.message ?? null;
          } else {
            const res = await chatApi.sendMessageHttp(
              item.conversationId,
              encPayload ? null : (item.body ?? ''),
              item.clientId,
              item.replyToId,
              item.forwardOf,
              encPayload
            );
            confirmed = res?.message ?? null;
          }
          if (confirmed?.id) {
            queryClient.setQueryData<any>(['messages', item.conversationId], (old: any) => {
              if (!old?.pages) return old;
              return {
                ...old,
                pages: old.pages.map((p: any) => ({
                  ...p,
                  data: (p.data || []).map((m: ChatMessage) =>
                    m.clientId === item.clientId
                      ? {
                          ...m,
                          id: confirmed!.id,
                          createdAt: confirmed!.createdAt || m.createdAt,
                          status: 'sent' as const,
                        }
                      : m
                  ),
                })),
              };
            });
          }
          return confirmed;
        },
      });
    } catch {
      // Crypto identity may still be finishing init; retries on next reconnect/online event
    } finally {
      isFlushingRef.current = false;
    }
  }, [cryptoClient, cryptoStatus, user, deviceId, conversationId, wsStatus, wsSendMessage, queryClient]);

  useEffect(() => {
    if (wsStatus === 'connected') {
      void runFlushOutbox();
    }
    const onOnline = () => {
      void runFlushOutbox();
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('online', onOnline);
      return () => window.removeEventListener('online', onOnline);
    }
  }, [wsStatus, runFlushOutbox]);

  const sendMessage = useCallback(
    async (
      body: string,
      replyToId?: string,
      forwardOf?: { messageId: string; conversationId: string; senderId?: string },
      sendOpts?: { forcePlaintextFallback?: boolean }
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

      const effectiveKind =
        options?.conversationKind || activeConv?.kind || 'direct';
      const targetPeerId = options?.peerUserId || activeConv?.peerUserId;
      const forcePlaintextFallback = Boolean(sendOpts?.forcePlaintextFallback);

      const shouldAttemptDefaultE2E =
        !options?.skipE2E &&
        !forcePlaintextFallback &&
        (effectiveKind === 'direct' ||
          effectiveKind === 'group' ||
          effectiveKind === 'channel');

      let resolvedMemberIds = options?.memberUserIds;
      let keySummary = null as Awaited<ReturnType<typeof getPeerKeyStatus>> | null;

      if (shouldAttemptDefaultE2E) {
        try {
          if (effectiveKind === 'group' || effectiveKind === 'channel') {
            if (!resolvedMemberIds || resolvedMemberIds.length === 0) {
              const membersRes = await chatApi.listMembers(conversationId, {
                limit: 100,
              });
              resolvedMemberIds = membersRes.data.map((m) => m.userId);
            }
            const peerIds = resolvedMemberIds.filter((uid) => uid && uid !== user.userId);
            if (peerIds.length > 0) {
              keySummary = await getPeerKeyStatus(peerIds, { bypassUnkeyedCache: true });
            }
          } else if (targetPeerId && targetPeerId !== user.userId) {
            keySummary = await getPeerKeyStatus([targetPeerId], {
              bypassUnkeyedCache: true,
            });
          }
        } catch {
          keySummary = null;
        }
      }

      const isEncryptedConv = Boolean(
        !forcePlaintextFallback &&
          (keySummary
            ? keySummary.withKeys.length > 0
            : options?.encrypted ||
              activeConv?.encryptionLocked ||
              activeConv?.encryption_locked)
      );
      const predictedStatus: EncryptionStatus =
        !isEncryptedConv
          ? 'plaintext'
          : keySummary?.mode === 'partial'
            ? 'partial'
            : 'encrypted';

      const messagesKey = ['messages', conversationId];
      let optimisticReplyTo: ChatMessage['replyTo'] = null;
      if (replyToId) {
        const cached = queryClient.getQueryData<any>(messagesKey);
        const pages = cached?.pages || [];
        for (const page of pages) {
          const found = (page?.data || []).find((m: ChatMessage) => m.id === replyToId);
          if (found) {
            optimisticReplyTo = {
              id: found.id,
              senderId: found.senderId,
              body: found.deleted ? '' : found.body || '',
              deleted: Boolean(found.deleted),
              createdAt: found.createdAt || nowIso,
            };
            break;
          }
        }
      }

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
        encryptionStatus: predictedStatus,
        replyToId: replyToId || null,
        replyTo: optimisticReplyTo,
        forwardedFrom: forwardOf
          ? {
              senderId: forwardOf.senderId || user.userId,
              messageId: forwardOf.messageId,
              conversationId: forwardOf.conversationId,
            }
          : null,
      };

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

      // 3. Encrypt if conversation is E2E, queue offline if disconnected, or send via WS/HTTP
      try {
        const isBrowserOffline =
          typeof navigator !== 'undefined' && navigator.onLine === false;

        if (isBrowserOffline && cryptoClient) {
          let memberIds = options?.memberUserIds;
          await queueOfflineMessage({
            client: cryptoClient,
            clientId,
            conversationId,
            encrypted: isEncryptedConv,
            conversationKind: effectiveKind === 'group' || effectiveKind === 'channel' ? effectiveKind : 'direct',
            body: trimmedBody,
            peerUserId: targetPeerId,
            memberUserIds: memberIds,
            replyToId,
            forwardOf,
          });
          return;
        }

        let encryptionPayload: SendEncryptionPayload | undefined;
        let resolvedEncryptionStatus: EncryptionStatus = predictedStatus;

        if (forcePlaintextFallback) {
          encryptionPayload = {
            encrypted: false,
            encryptionFallback: 'encrypt_error',
          };
          resolvedEncryptionStatus = 'plaintext';
        } else if (isEncryptedConv) {
          try {
            if (effectiveKind === 'group' || effectiveKind === 'channel') {
              const allPeerIds = (resolvedMemberIds || []).filter(
                (uid) => uid && uid !== user.userId
              );
              const keyedTargets = keySummary
                ? keySummary.withKeys
                : allPeerIds;
              const unkeyedTargets = keySummary ? keySummary.withoutKeys : [];
              if (keyedTargets.length > 0) {
                const grpEnvelope = await encryptGroupChatMessage({
                  client: cryptoClient,
                  keysApi,
                  chatApi,
                  conversationId,
                  currentUserId: user.userId,
                  memberUserIds: keyedTargets,
                  plaintext: trimmedBody,
                });
                const recipientEncryption = [
                  ...keyedTargets.map((uid) => ({ userId: uid, encrypted: true })),
                  ...unkeyedTargets.map((uid) => ({ userId: uid, encrypted: false })),
                ];
                resolvedEncryptionStatus =
                  unkeyedTargets.length > 0 ? 'partial' : 'encrypted';
                encryptionPayload = {
                  encrypted: true,
                  group_encrypted: true,
                  envelope: grpEnvelope,
                  ...(unkeyedTargets.length > 0 ? { recipientEncryption } : {}),
                };
              } else {
                resolvedEncryptionStatus = 'plaintext';
              }
            } else {
              if (!targetPeerId) {
                throw new Error('Cannot encrypt message without peer user ID');
              }
              const envelopes = await encryptDmForAllDevices({
                client: cryptoClient,
                keysApi,
                peerUserId: targetPeerId,
                currentUserId: user.userId,
                currentDeviceId: deviceId,
                plaintext: trimmedBody,
              });
              resolvedEncryptionStatus = 'encrypted';
              encryptionPayload = {
                encrypted: true,
                envelope: envelopes[0]?.envelope,
                envelopes,
              };
            }
          } catch (encryptErr) {
            reportEncryptionError(encryptErr, {
              conversationId,
              conversationKind: effectiveKind,
            });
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
            if (options?.onEncryptFailure) {
              options.onEncryptFailure({
                body: trimmedBody,
                replyToId,
                forwardOf,
                error: encryptErr,
              });
              return;
            }
            throw encryptErr;
          }
        }

        const shouldSendPlaintextBody =
          !encryptionPayload?.encrypted || resolvedEncryptionStatus === 'partial';

        let confirmedMessage: ChatMessage | null = null;

        if (wsStatus === 'connected') {
          const res = await wsSendMessage(
            conversationId,
            shouldSendPlaintextBody ? trimmedBody : null,
            clientId,
            replyToId,
            forwardOf,
            encryptionPayload
          );
          confirmedMessage = res?.payload?.message ?? null;
        } else {
          const res = await chatApi.sendMessageHttp(
            conversationId,
            shouldSendPlaintextBody ? trimmedBody : null,
            clientId,
            replyToId,
            forwardOf,
            encryptionPayload
          );
          confirmedMessage = res?.message ?? null;
        }

        void queryClient.invalidateQueries({ queryKey: ['peer-key-status'] });

        if (confirmedMessage?.id && trimmedBody) {
          if (encryptionPayload?.encrypted) {
            await cacheSentEncryptedMessage({
              client: cryptoClient,
              messageId: confirmedMessage.id,
              conversationId,
              senderId: user.userId,
              plaintext: trimmedBody,
              sentAt: confirmedMessage.createdAt || nowIso,
            });
          } else if (cryptoClient) {
            await cryptoClient
              .storeLocalMessage({
                id: confirmedMessage.id,
                conversationId,
                senderId: user.userId,
                body: trimmedBody,
                sentAt: confirmedMessage.createdAt || nowIso,
                encrypted: false,
              })
              .catch(() => undefined);
          }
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
                    encrypted: Boolean(encryptionPayload?.encrypted),
                    encryptionStatus:
                      confirmedMessage?.encryptionStatus ?? resolvedEncryptionStatus,
                    recipientEncryption:
                      confirmedMessage?.recipientEncryption ?? m.recipientEncryption,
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
      deviceId,
      options?.encrypted,
      options?.skipE2E,
      options?.onEncryptFailure,
      options?.peerUserId,
      options?.conversationKind,
      options?.memberUserIds,
    ]
  );

  return { sendMessage };
}
