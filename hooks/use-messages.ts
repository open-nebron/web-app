'use client';

import { useMemo, useCallback } from 'react';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { chatApi, isValidConversationId } from '@/lib/chat-api';
import type { ChatMessage, Conversation, WSMessageNewPayload, WSMessageReadPayload } from '@/lib/chat-types';
import { useWsEvent, useWsClient } from '@/hooks/use-ws';
import { useAuthStore } from '@/lib/auth-store';
import { useChatStore } from '@/lib/chat-store';
import { fetchedPage, shareHistory, markReadThrough, type History } from '@/lib/message-history';
import { loadMessages } from '@/lib/message-prefetch';
import { soundEffects } from '@/lib/sound-effects';
import { useCrypto, waitForCryptoReady } from '@/hooks/use-crypto';
import {
  cacheSentEncryptedMessage,
  decryptDmMessages,
  handleDeviceAddedEvent,
  handleDeviceRemovedEvent,
} from '@/lib/crypto/dm-e2e';
import {
  decryptGroupChatMessages,
  ensureAndDistributeGroupSenderKey,
  processLiveSenderKeyDistribution,
  type SenderKeyDistributionItem,
} from '@/lib/crypto/group-e2e';
import { keysApi } from '@/lib/keys-api';
import { evictCachedMedia } from '@/lib/chat-media';
import { toast } from '@/components/ui/use-toast';

export function useMessages(
  conversationId: string,
  options?: { memberUserIds?: string[]; explicitRead?: boolean }
) {
  const queryClient = useQueryClient();
  const currentUserId = useAuthStore((s) => s.user?.userId || null);
  const accessToken = useAuthStore((s) => s.accessToken);
  const { client: cryptoClient, deviceId } = useCrypto();
  const { sendRead, status } = useWsClient();
  const isValidId = isValidConversationId(conversationId);

  const queryKey = useMemo(() => ['messages', conversationId], [conversationId]);

  const decryptBatch = useCallback(
    async (msgs: ChatMessage[]): Promise<ChatMessage[]> => {
      if (!msgs.some((m) => m.encrypted)) {
        if (cryptoClient) {
          // Cache plaintext messages in the background without blocking initial DM render
          void waitForCryptoReady()
            .then((ready) => {
              if (!ready) return;
              for (const m of msgs) {
                if (!m.deleted && m.body) {
                  void cryptoClient
                    .storeLocalMessage({
                      id: m.id,
                      conversationId: m.conversationId,
                      senderId: m.senderId,
                      body: m.body,
                      sentAt: m.createdAt,
                      encrypted: false,
                    })
                    .catch(() => undefined);
                }
              }
            })
            .catch(() => undefined);
        }
        return msgs;
      }
      const cryptoReady = cryptoClient ? await waitForCryptoReady() : false;
      const activeClient = cryptoReady ? cryptoClient : null;
      const groupMsgs = msgs.filter(
        (m) => m.encrypted && m.envelope?.type === 'sender_key'
      );
      const dmMsgs = msgs.filter(
        (m) => !m.encrypted || m.envelope?.type !== 'sender_key'
      );
      const [decGroup, decDm] = await Promise.all([
        groupMsgs.length > 0
          ? decryptGroupChatMessages({
              client: activeClient,
              chatApi,
              currentUserId,
              conversationId,
              messages: groupMsgs,
            })
          : Promise.resolve([]),
        dmMsgs.length > 0
          ? decryptDmMessages({
              client: activeClient,
              currentUserId,
              currentDeviceId: deviceId,
              messages: dmMsgs,
            })
          : Promise.resolve([]),
      ]);
      const byId = new Map<string, ChatMessage>();
      for (const m of [...decGroup, ...decDm]) {
        byId.set(m.id, m);
      }
      return msgs.map((m) => byId.get(m.id) ?? m);
    },
    [cryptoClient, currentUserId, deviceId, conversationId]
  );

  const query = useInfiniteQuery({
    queryKey,
    queryFn: async ({ pageParam }) => {
      const start = queryClient.getQueryData<History>(queryKey);
      const res = await loadMessages(queryClient, conversationId, pageParam);
      const decryptedData = await decryptBatch(res.data || []);
      if (decryptedData.length > 0) {
        const byId = new Map(decryptedData.map((m) => [m.id, m]));
        queryClient.setQueriesData<Conversation[]>(
          { queryKey: ['conversations'] },
          (old) => {
            if (!old) return old;
            let changed = false;
            const next = old.map((c) => {
              if (c.id !== conversationId || !c.lastMessage?.id) return c;
              const match = byId.get(c.lastMessage.id);
              if (match && !match.decryptionError && match.body && c.lastMessage.body === '[Encrypted message]') {
                changed = true;
                return {
                  ...c,
                  lastMessage: { ...c.lastMessage, body: match.body },
                };
              }
              return c;
            });
            return changed ? next : old;
          }
        );
      }
      return fetchedPage({ ...res, data: decryptedData }, start, Boolean(pageParam));
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => {
      if (!lastPage.hasMore || lastPage.data.length === 0) {
        return undefined;
      }
      return lastPage.data[lastPage.data.length - 1].id;
    },
    enabled: isValidId && Boolean(accessToken),
    structuralSharing: shareHistory,
    staleTime: 60_000,
    refetchInterval: status === 'connected' ? false : 10_000,
    gcTime: 10 * 60 * 1000,
    refetchOnWindowFocus: true,
  });

  // Flatten and order messages chronologically (oldest -> newest)
  const messages = useMemo(() => {
    if (!query.data?.pages) return [];

    // All pages from newest to oldest. Each page's items are newest-to-oldest.
    const allItems: ChatMessage[] = [];
    for (const page of query.data.pages) {
      if (Array.isArray(page.data)) {
        allItems.push(...page.data);
      }
    }

    // Deduplicate by id or clientId
    const seen = new Set<string>();
    const unique: ChatMessage[] = [];

    for (const msg of allItems) {
      const key = msg.id || msg.clientId;
      if (key && !seen.has(key)) {
        seen.add(key);
        unique.push(msg);
      }
    }

    // Sort ascending by createdAt (oldest first)
    return unique.sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
  }, [query.data]);

  // Handle incoming real-time messages for this conversation
  useWsEvent('message.new', (payload: WSMessageNewPayload) => {
    if (!payload?.message || payload.message.conversationId !== conversationId) {
      return;
    }

    const incoming = payload.message;
    if (incoming.senderId && incoming.senderId !== currentUserId) {
      if (!payload.silent) soundEffects.play('message_receive', 350);
      // Since this chat is currently open, clear unread count immediately and mark read
      queryClient.setQueriesData(
        { queryKey: ['conversations'] },
        (old: unknown) => {
          if (Array.isArray(old)) {
            return old.map((c: any) =>
              c && c.id === conversationId ? { ...c, unreadCount: 0 } : c
            );
          }
          if (old && typeof old === 'object') {
            const rec = old as { items?: any[]; data?: any[] };
            if (Array.isArray(rec.items)) {
              return {
                ...rec,
                items: rec.items.map((c: any) =>
                  c && c.id === conversationId ? { ...c, unreadCount: 0 } : c
                ),
              };
            }
            if (Array.isArray(rec.data)) {
              return {
                ...rec,
                data: rec.data.map((c: any) =>
                  c && c.id === conversationId ? { ...c, unreadCount: 0 } : c
                ),
              };
            }
          }
          return old;
        }
      );
      if (!options?.explicitRead && incoming.id && (typeof document === 'undefined' || !document.hidden)) {
        if (status === 'connected') {
          void sendRead(conversationId, incoming.id).catch(() => undefined);
        } else {
          void chatApi.markReadHttp(conversationId, incoming.id).catch(() => undefined);
        }
      }
    }
    const upsertIncomingMessage = (resolvedMsg: ChatMessage) => {
      const newMsg: ChatMessage = {
        ...resolvedMsg,
        status: resolvedMsg.senderId === currentUserId ? 'sent' : undefined,
      };

      queryClient.setQueryData<any>(queryKey, (old: any) => {
        if (!old || !old.pages || old.pages.length === 0) {
          return {
            pages: [{ data: [newMsg], hasMore: false }],
            pageParams: [undefined],
          };
        }

        // Check if message already exists (e.g. from optimistic UI)
        const firstPage = old.pages[0];
        const items: ChatMessage[] = firstPage.data || [];
        const matchIndex = items.findIndex(
          (m) => m.id === newMsg.id || (m.clientId && m.clientId === newMsg.clientId)
        );

        let updatedFirstPageItems: ChatMessage[];
        if (matchIndex !== -1) {
          updatedFirstPageItems = items.map((m, idx) =>
            idx === matchIndex
              ? {
                  ...m,
                  ...newMsg,
                  // Keep optimistic plaintext for own encrypted sends
                  body:
                    newMsg.encrypted && newMsg.senderId === currentUserId && m.body
                      ? m.body
                      : newMsg.body,
                  status: m.status === 'read' ? 'read' : newMsg.status,
                }
              : m
          );
        } else {
          // Prepend to first page (since pages are newest-first)
          updatedFirstPageItems = [newMsg, ...items];
        }

        return {
          ...old,
          pages: [
            { ...firstPage, data: updatedFirstPageItems },
            ...old.pages.slice(1),
          ],
        };
      });
    };

    if (incoming.encrypted && incoming.senderId !== currentUserId) {
      void decryptBatch([incoming])
        .then((res) => {
          upsertIncomingMessage(res[0] || incoming);
        })
        .catch(() => {
          upsertIncomingMessage({
            ...incoming,
            body: '[Unable to decrypt encrypted message]',
            decryptionError: true,
          });
        });
    } else if (incoming.encrypted && incoming.senderId === currentUserId) {
      // Cache optimistic plaintext if matched, or decrypt multi-device self-copy
      const existingData = queryClient.getQueryData<any>(queryKey);
      const firstItems: ChatMessage[] = existingData?.pages?.[0]?.data || [];
      const existingMatch = firstItems.find(
        (m) => m.id === incoming.id || (m.clientId && m.clientId === incoming.clientId)
      );
      if (existingMatch?.body && cryptoClient) {
        void waitForCryptoReady()
          .then((ready) => {
            if (!ready) return;
            return cacheSentEncryptedMessage({
              client: cryptoClient,
              messageId: incoming.id,
              conversationId,
              senderId: incoming.senderId,
              plaintext: existingMatch.body,
              sentAt: incoming.createdAt,
            });
          })
          .catch(() => undefined);
        upsertIncomingMessage(incoming);
      } else {
        void decryptBatch([incoming])
          .then((res) => {
            upsertIncomingMessage(res[0] || incoming);
          })
          .catch(() => {
            upsertIncomingMessage(incoming);
          });
      }
    } else {
      if (cryptoClient && !incoming.deleted && incoming.body) {
        void waitForCryptoReady()
          .then((ready) => {
            if (!ready) return;
            return cryptoClient.storeLocalMessage({
              id: incoming.id,
              conversationId,
              senderId: incoming.senderId,
              body: incoming.body,
              sentAt: incoming.createdAt,
              encrypted: false,
            });
          })
          .catch(() => undefined);
      }
      upsertIncomingMessage(incoming);
    }

    if (incoming.encrypted) {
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
  });

  // Update conversation lock flag immediately when server notifies encryption lock
  useWsEvent('conversation.encryption_locked', (payload: { conversationId?: string; encryptionLocked?: boolean }) => {
    if (!payload?.conversationId || payload.conversationId !== conversationId) {
      return;
    }
    const locked =
      payload.encryptionLocked !== undefined ? Boolean(payload.encryptionLocked) : true;
    queryClient.setQueriesData<Conversation[]>(
      { queryKey: ['conversations'] },
      (old) =>
        old?.map((c) =>
          c.id === conversationId
            ? { ...c, encryptionLocked: locked, encryption_locked: locked }
            : c
        )
    );
  });

  // Import incoming live sender key distribution package
  useWsEvent('sender_key_dist', (payload: SenderKeyDistributionItem) => {
    if (
      !payload ||
      payload.conversationId !== conversationId ||
      !currentUserId ||
      !cryptoClient
    ) {
      return;
    }
    void waitForCryptoReady()
      .then((ready) => {
        if (!ready) return;
        return processLiveSenderKeyDistribution({
          client: cryptoClient,
          item: payload,
          currentUserId,
        });
      })
      .catch(() => undefined);
  });

  // Establish Signal sessions for newly linked peer/own devices and prune removed devices
  useWsEvent(
    'device_added',
    (payload: { userId?: string; deviceId?: string }) => {
      if (!payload?.userId || !cryptoClient) return;
      void waitForCryptoReady()
        .then((ready) => {
          if (!ready) return;
          return handleDeviceAddedEvent({
            client: cryptoClient,
            keysApi,
            userId: payload.userId!,
            ownDeviceId: deviceId,
          });
        })
        .catch(() => undefined);
    }
  );

  useWsEvent(
    'device_removed',
    (payload: { userId?: string; deviceId?: string }) => {
      if (!payload?.userId || !payload?.deviceId) return;
      handleDeviceRemovedEvent(payload.userId, payload.deviceId);
    }
  );

  // Automatically rotate and redistribute sender keys when group/space membership changes
  useWsEvent(
    'conversation.sender_key_rotation_required',
    (payload: { conversationId?: string; reason?: string }) => {
      if (
        !payload?.conversationId ||
        payload.conversationId !== conversationId ||
        !currentUserId ||
        !cryptoClient
      ) {
        return;
      }

      toast({
        title:
          payload.reason === 'member_removed'
            ? 'Member removed — encryption keys rotating'
            : 'New member joined — encryption keys rotating',
      });

      const resolveAndRotate = async () => {
        let memberIds = options?.memberUserIds;
        if (!memberIds || memberIds.length === 0) {
          try {
            const membersRes = await chatApi.listMembers(conversationId, {
              limit: 100,
            });
            memberIds = membersRes.data.map((m) => m.userId);
          } catch {
            memberIds = [];
          }
        }
        if (memberIds.length > 0) {
          await ensureAndDistributeGroupSenderKey({
            client: cryptoClient,
            keysApi,
            chatApi,
            conversationId,
            currentUserId,
            memberUserIds: memberIds,
            forceRotate: true,
          });
        }
      };

      void resolveAndRotate().catch(() => undefined);
    }
  );

  // Handle message.read to update delivered/read checkmarks
  useWsEvent('message.read', (payload: WSMessageReadPayload) => {
    if (!payload?.conversationId || payload.conversationId !== conversationId) {
      return;
    }

    if (!payload.userId || payload.userId === currentUserId || !payload.messageId) return;
    queryClient.setQueryData<History>(queryKey, old =>
      markReadThrough(old, payload.messageId, currentUserId ?? undefined)
    );
  });

  // Handle real-time message editing
  useWsEvent('message.edited', (payload: unknown) => {
    const raw = payload as { payload?: import('@/lib/chat-types').WSMessageEditedPayload; messageId?: string; id?: string; conversationId?: string; body?: string; editedAt?: string };
    const data = raw?.payload || raw;
    if (!data) return;
    const msgId = 'messageId' in data && data.messageId ? data.messageId : ('id' in data ? (data as { id?: string }).id : undefined);
    const convId = data.conversationId;
    if (convId && convId !== conversationId) return;

    queryClient.setQueriesData<{ pages: { data: ChatMessage[]; nextCursor?: string; hasMore?: boolean }[]; pageParams: unknown[] }>(
      { queryKey: ['messages', conversationId] },
      (old) => {
        if (!old?.pages) return old;

        const updatedPages = old.pages.map((page) => ({
          ...page,
          data: (page.data || []).map((m: ChatMessage) => {
            if (m.id === msgId || (m.clientId && m.clientId === msgId)) {
              return {
                ...m,
                body: data.body || m.body,
                editedAt: data.editedAt || m.editedAt,
              };
            }
            return m;
          }),
        }));

        return { ...old, pages: updatedPages };
      }
    );
  });

  // Handle real-time message deletion
  useWsEvent('message.deleted', (payload: unknown) => {
    const raw = payload as { payload?: { messageId?: string; id?: string; conversationId?: string } } & { messageId?: string; id?: string; conversationId?: string };
    const data = raw?.payload || raw;
    const msgId = data?.messageId || data?.id;
    if (!msgId) return;
    if (data?.conversationId && data.conversationId !== conversationId) return;

    queryClient.setQueriesData<{ pages: { data: ChatMessage[]; nextCursor?: string; hasMore?: boolean }[]; pageParams: unknown[] }>(
      { queryKey: ['messages', conversationId] },
      (old) => {
        if (!old?.pages) return old;

        const updatedPages = old.pages.map((page) => ({
          ...page,
          data: (page.data || []).map((m: ChatMessage) => {
            if (m.id === msgId || (m.clientId && m.clientId === msgId)) {
              return { ...m, deleted: true, body: '' };
            }
            return m;
          }),
        }));

        return { ...old, pages: updatedPages };
      }
    );
  });

  // Handle real-time media deletion from Storage Manager
  useWsEvent('message.media_deleted', (payload: unknown) => {
    const raw = payload as {
      payload?: { messageId?: string; conversationId?: string; fileKey?: string };
    } & { messageId?: string; conversationId?: string; fileKey?: string };
    const data = raw?.payload || raw;
    if (data?.fileKey) {
      void evictCachedMedia(data.fileKey).catch(() => {});
    }
    const msgId = data?.messageId;
    if (!msgId) return;
    if (data?.conversationId && data.conversationId !== conversationId) return;

    queryClient.setQueriesData<{ pages: { data: ChatMessage[]; nextCursor?: string; hasMore?: boolean }[]; pageParams: unknown[] }>(
      { queryKey: ['messages', conversationId] },
      (old) => {
        if (!old?.pages) return old;

        const updatedPages = old.pages.map((page) => ({
          ...page,
          data: (page.data || []).map((m: ChatMessage) => {
            if (m.id === msgId) {
              return {
                ...m,
                fileKey: null,
                fileSize: null,
                mimeType: null,
                body: m.body && m.body.trim().length > 0 ? m.body : '[media deleted]',
              };
            }
            return m;
          }),
        }));

        return { ...old, pages: updatedPages };
      }
    );
  });

  // Handle real-time reaction added
  useWsEvent('reaction.added', (payload: unknown) => {
    const raw = payload as { payload?: import('@/lib/chat-types').WSReactionAddedPayload };
    const data = raw?.payload ?? (payload as import('@/lib/chat-types').WSReactionAddedPayload);
    if (!data?.conversationId || data.conversationId !== conversationId || !data.messageId || !data.emoji) {
      return;
    }

    queryClient.setQueriesData<{ pages: { data: ChatMessage[]; nextCursor?: string; hasMore?: boolean }[]; pageParams: unknown[] }>(
      { queryKey: ['messages', conversationId] },
      (old) => {
        if (!old?.pages) return old;

        const updatedPages = old.pages.map((page) => ({
          ...page,
          data: (page.data || []).map((m: ChatMessage) => {
            if (m.id !== data.messageId) return m;
            const current = m.reactions || [];
            const idx = current.findIndex((r) => r.emoji === data.emoji);
            let updated: import('@/lib/chat-types').ReactionSummary[];
            if (idx !== -1) {
              const existing = current[idx];
              const hasUser = existing.userIds.includes(data.userId);
              const newUserIds = hasUser ? existing.userIds : [...existing.userIds, data.userId];
              const newCount = hasUser ? existing.count : existing.count + 1;
              updated = current.map((r, i) => (i === idx ? { ...r, count: newCount, userIds: newUserIds } : r));
            } else {
              updated = [...current, { emoji: data.emoji, count: 1, userIds: [data.userId] }];
            }
            return { ...m, reactions: updated };
          }),
        }));

        return { ...old, pages: updatedPages };
      }
    );
  });

  // Handle real-time reaction removed
  useWsEvent('reaction.removed', (payload: unknown) => {
    const raw = payload as { payload?: import('@/lib/chat-types').WSReactionRemovedPayload };
    const data = raw?.payload ?? (payload as import('@/lib/chat-types').WSReactionRemovedPayload);
    if (!data?.conversationId || data.conversationId !== conversationId || !data.messageId || !data.emoji) {
      return;
    }

    queryClient.setQueriesData<{ pages: { data: ChatMessage[]; nextCursor?: string; hasMore?: boolean }[]; pageParams: unknown[] }>(
      { queryKey: ['messages', conversationId] },
      (old) => {
        if (!old?.pages) return old;

        const updatedPages = old.pages.map((page) => ({
          ...page,
          data: (page.data || []).map((m: ChatMessage) => {
            if (m.id !== data.messageId) return m;
            const current = m.reactions || [];
            const idx = current.findIndex((r) => r.emoji === data.emoji);
            if (idx === -1) return m;
            const existing = current[idx];
            const hasUser = existing.userIds.includes(data.userId);
            if (!hasUser) return m;
            const newUserIds = existing.userIds.filter((u) => u !== data.userId);
            const newCount = Math.max(0, existing.count - 1);
            let updated: import('@/lib/chat-types').ReactionSummary[];
            if (newCount === 0) {
              updated = current.filter((_, i) => i !== idx);
            } else {
              updated = current.map((r, i) => (i === idx ? { ...r, count: newCount, userIds: newUserIds } : r));
            }
            return { ...m, reactions: updated };
          }),
        }));

        return { ...old, pages: updatedPages };
      }
    );
  });

  // Delete message helper
  const deleteMessage = useCallback(
    async (messageId: string) => {
      if (!conversationId || !messageId) return;

      // 1. Optimistically update message cache
      queryClient.setQueriesData<any>(
        { queryKey: ['messages', conversationId] },
        (old: any) => {
          if (!old?.pages) return old;

          const updatedPages = old.pages.map((page: any) => ({
            ...page,
            data: (page.data || []).map((m: ChatMessage) => {
              if (m.id === messageId || (m.clientId && m.clientId === messageId)) {
                return { ...m, deleted: true, body: '' };
              }
              return m;
            }),
          }));

          return { ...old, pages: updatedPages };
        }
      );

      // 2. Optimistically update conversation preview snippet in sidebar
      queryClient.setQueriesData<Conversation[]>(
        { queryKey: ['conversations'] },
        (old) => {
          if (!old) return old;
          return old.map((c) => {
            if (c.id === conversationId && c.lastMessage && c.lastMessage.id === messageId) {
              return {
                ...c,
                lastMessage: {
                  id: c.lastMessage.id,
                  senderId: c.lastMessage.senderId,
                  createdAt: c.lastMessage.createdAt,
                  body: 'Message deleted',
                },
              };
            }
            return c;
          });
        }
      );

      try {
        await chatApi.deleteMessage(conversationId, messageId);
      } catch (err) {
        // Invalidate on error to re-sync
        queryClient.invalidateQueries({ queryKey });
        queryClient.invalidateQueries({ queryKey: ['conversations'] });
        throw err;
      }
    },
    [conversationId, queryClient, queryKey]
  );

  // Mark conversation as read helper
  const markAsRead = useCallback(
    async (messageId?: string) => {
      if (!conversationId || !messageId) return;
      // Optimistically clear unread badge in left sidebar / chat list immediately
      queryClient.setQueriesData(
        { queryKey: ['conversations'] },
        (old: unknown) => {
          if (Array.isArray(old)) {
            return old.map((c: any) =>
              c && c.id === conversationId ? { ...c, unreadCount: 0 } : c
            );
          }
          if (old && typeof old === 'object') {
            const rec = old as { items?: any[]; data?: any[] };
            if (Array.isArray(rec.items)) {
              return {
                ...rec,
                items: rec.items.map((c: any) =>
                  c && c.id === conversationId ? { ...c, unreadCount: 0 } : c
                ),
              };
            }
            if (Array.isArray(rec.data)) {
              return {
                ...rec,
                data: rec.data.map((c: any) =>
                  c && c.id === conversationId ? { ...c, unreadCount: 0 } : c
                ),
              };
            }
          }
          return old;
        }
      );
      try {
        if (status === 'connected') {
          await sendRead(conversationId, messageId);
        } else {
          await chatApi.markReadHttp(conversationId, messageId);
        }
      } catch {
        // Fallback to HTTP if WS fails
        try {
          await chatApi.markReadHttp(conversationId, messageId);
        } catch {
          // Best-effort
        }
      }
      // Keep the Mentions badge/list synced only when reading directly inside a Space channel.
      // Check ALL cached conversation lists (keys are ['conversations', kind], NOT ['conversations']).
      const convLists = queryClient.getQueriesData<Conversation[]>({ queryKey: ['conversations'] });
      const isDmOrGroup = convLists.some(
        ([, list]) => Array.isArray(list) && list.some((c) => c.id === conversationId)
      );
      if (isDmOrGroup) {
        return;
      }
      const lastSync = (window as unknown as { __nebronLastMentionsSync?: number }).__nebronLastMentionsSync ?? 0;
      if (Date.now() - lastSync < 60_000) {
        return;
      }
      (window as unknown as { __nebronLastMentionsSync?: number }).__nebronLastMentionsSync = Date.now();
      void chatApi
        .listMentions({ limit: 40 })
        .then((res) => {
          const count =
            typeof res.unreadCount === 'number'
              ? res.unreadCount
              : (res.data || []).filter((m) => !m.isRead).length;
          useChatStore.getState().setUnreadMentionsCount(count);
        })
        .catch(() => undefined);
    },
    [conversationId, queryClient, sendRead, status]
  );

  return {
    ...query,
    messages,
    markAsRead,
    deleteMessage,
  };
}
