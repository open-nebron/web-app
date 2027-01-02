'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { chatApi, type ListConversationsParams } from '@/lib/chat-api';
import type { ChatMessage, Conversation, WSMessageNewPayload, WSMessageReadPayload } from '@/lib/chat-types';
import { useWsEvent } from '@/hooks/use-ws';
import { useChatStore } from '@/lib/chat-store';
import { confirmMessage, type History } from '@/lib/message-history';
import { useAuthStore } from '@/lib/auth-store';
import { discardPrefetch } from '@/lib/message-prefetch';
import { getCryptoClient } from '@/lib/crypto/rpc';
import { useCrypto } from '@/hooks/use-crypto';
import { decryptDmMessages } from '@/lib/crypto/dm-e2e';

const seenUnreadMessageIds = new Set<string>();
function markMessageCountedForUnread(messageId: string): boolean {
  if (!messageId) return false;
  if (seenUnreadMessageIds.has(messageId)) return false;
  seenUnreadMessageIds.add(messageId);
  if (seenUnreadMessageIds.size > 500) {
    const oldest = seenUnreadMessageIds.values().next().value;
    if (oldest) seenUnreadMessageIds.delete(oldest);
  }
  return true;
}

function dedupeConversations(list: Conversation[]): Conversation[] {
  const byId = new Map<string, Conversation>();
  for (const conv of list) {
    if (!conv?.id) continue;
    const prev = byId.get(conv.id);
    if (!prev) {
      byId.set(conv.id, conv);
      continue;
    }
    const prevTs = new Date(prev.lastMessageAt || prev.lastMessage?.createdAt || 0).getTime();
    const curTs = new Date(conv.lastMessageAt || conv.lastMessage?.createdAt || 0).getTime();
    const newer = curTs >= prevTs ? conv : prev;
    const older = curTs >= prevTs ? prev : conv;
    byId.set(conv.id, {
      ...newer,
      peerUserId: newer.peerUserId ?? older.peerUserId,
      peerProfile: newer.peerProfile ?? older.peerProfile,
      unreadCount: Math.max(newer.unreadCount || 0, older.unreadCount || 0),
    });
  }
  return Array.from(byId.values());
}

export function useConversations(params: ListConversationsParams = {}) {
  const queryClient = useQueryClient();
  const currentUserId = useAuthStore((s) => s.user?.userId);
  const accessToken = useAuthStore((s) => s.accessToken);
  const cryptoClient = typeof Worker !== 'undefined' ? getCryptoClient() : null;

  const kind = params.kind || 'all';
  const queryKey = ['conversations', kind];
  const cacheStorageKey = currentUserId ? `nebron:convs-cache:${currentUserId}:${kind}` : null;

  const query = useQuery<Conversation[]>({
    queryKey,
    initialData: () => {
      if (!cacheStorageKey || typeof window === 'undefined') return undefined;
      try {
        const raw = localStorage.getItem(cacheStorageKey);
        if (!raw) return undefined;
        const parsed = JSON.parse(raw) as Conversation[];
        return Array.isArray(parsed) && parsed.length > 0 ? dedupeConversations(parsed) : undefined;
      } catch {
        return undefined;
      }
    },
    initialDataUpdatedAt: 0,
    queryFn: async () => {
      const convs = dedupeConversations(await chatApi.listConversations(params));
      if (cacheStorageKey && typeof window !== 'undefined') {
        try {
          localStorage.setItem(cacheStorageKey, JSON.stringify(convs.slice(0, 60)));
        } catch {
          // Ignore quota errors
        }
      }
      if (!cryptoClient) return convs;
      const hydrated = await Promise.all(
        convs.map(async (c) => {
          if (!c.lastMessage?.id) return c;
          const body = c.lastMessage.body || '';
          if (body !== '[Encrypted message]' && body !== '') return c;
          try {
            const cached = await cryptoClient.loadLocalMessage(c.lastMessage.id);
            if (cached?.body) {
              return {
                ...c,
                lastMessage: { ...c.lastMessage, body: cached.body },
              };
            }
          } catch {
            // Fall through
          }
          return c;
        })
      );
      return hydrated;
    },
    enabled: Boolean(accessToken),
    staleTime: 60 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  // Mutations
  const createDirectMutation = useMutation({
    mutationFn: (peerUserId: string) => chatApi.createDirect(peerUserId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    },
  });

  const createGroupMutation = useMutation({
    mutationFn: ({ name, memberIds }: { name: string; memberIds: string[] }) =>
      chatApi.createGroup(name, memberIds),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    },
  });

  return {
    ...query,
    conversations: query.data || [],
    createDirect: createDirectMutation.mutateAsync,
    createGroup: createGroupMutation.mutateAsync,
    isCreatingDirect: createDirectMutation.isPending,
    isCreatingGroup: createGroupMutation.isPending,
  };
}

// A sidebar, mobile nav and open thread can all observe the same conversations.
// Apply each socket event once, independently of how many lists are mounted.
export function useConversationEvents() {
  const queryClient = useQueryClient();
  const currentUserId = useAuthStore((s) => s.user?.userId);
  const { client: cryptoClient, deviceId: currentDeviceId } = useCrypto();

  useWsEvent('conversation.created', () => {
    queryClient.invalidateQueries({ queryKey: ['conversations'] });
  });

  useWsEvent('conversation.request_accepted', () => {
    queryClient.invalidateQueries({ queryKey: ['conversations'] });
    queryClient.invalidateQueries({ queryKey: ['conversation-requests'] });
  });

  function refreshInactive(conversationId: string) {
    discardPrefetch(queryClient, conversationId);
    void queryClient.invalidateQueries({
      queryKey: ['messages', conversationId], exact: true, type: 'inactive', refetchType: 'none',
    });
  }

  // A late receipt can arrive after the send promise timed out or the user navigated.
  useWsEvent('message.sent', (payload: { clientId?: string; message?: ChatMessage }) => {
    const { clientId, message } = payload;
    if (!clientId || !message?.id || message.senderId !== currentUserId) return;
    const key = ['messages', message.conversationId];
    const cached = queryClient.getQueryData<History>(key);
    if (cached?.pages[0]?.data.some(m => m.id === 'temp-' + clientId && m.status === 'failed')) {
      queryClient.setQueryData<History>(key, old => confirmMessage(old, clientId, message));
    }
  });

  // Handle incoming new messages to update conversation preview and order
  useWsEvent('message.new', (payload: WSMessageNewPayload) => {
    if (!payload?.message) return;
    const { conversationId, body, id, senderId, createdAt, kind, encrypted } = payload.message;
    const key = ['messages', conversationId];
    const thread = queryClient.getQueryCache().find({ queryKey: key, exact: true });
    if (thread && !thread.isActive() && !encrypted) {
      queryClient.setQueryData<History>(key, old => {
        const first = old?.pages[0];
        if (!old || !first || first.data.some(m => m.id === id)) return old;
        return {
          ...old,
          pages: [{ ...first, data: [payload.message, ...first.data] }, ...old.pages.slice(1)],
        };
      });
    }
    refreshInactive(conversationId);
    const previewBody =
      kind === 'location_live'
        ? '[Live Location]'
        : kind === 'location_static'
        ? '[Location]'
        : kind === 'sticker'
        ? '[Sticker]'
        : body;

    const applyPreviewUpdate = (resolvedBody: string, allowIncrement: boolean) => {
      queryClient.setQueriesData<Conversation[]>(
        { queryKey: ['conversations'] },
        (old) => {
          if (!Array.isArray(old)) return old;

          const existingIndex = old.findIndex((c) => c.id === conversationId);
          const isActive = useChatStore.getState().activeConversationId === conversationId;
          const isFromSelf = senderId === currentUserId;

          if (existingIndex !== -1) {
            const existing = old[existingIndex];
            const isDuplicate = Boolean(id && existing.lastMessage?.id === id);
            const unreadCount = isActive
              ? 0
              : !allowIncrement || isFromSelf || isDuplicate
              ? existing.unreadCount || 0
              : (existing.unreadCount || 0) + 1;

            const updated: Conversation = {
              ...existing,
              lastMessage: {
                id,
                body: resolvedBody,
                senderId,
                createdAt,
              },
              lastMessageAt: createdAt,
              unreadCount,
            };

            const rest = old.filter((c) => c.id !== conversationId);
            return [updated, ...rest];
          } else {
            queryClient.invalidateQueries({ queryKey: ['conversations'] });
            return old;
          }
        }
      );
    };

    const shouldIncrement = markMessageCountedForUnread(id);
    applyPreviewUpdate(previewBody ?? '', shouldIncrement);

    if (encrypted && cryptoClient) {
      void decryptDmMessages({
        client: cryptoClient,
        currentUserId: currentUserId ?? null,
        currentDeviceId,
        messages: [payload.message],
      }).then(([dec]) => {
        if (dec && !dec.decryptionError && dec.body) {
          applyPreviewUpdate(dec.body, false);
        }
      }).catch(() => {});
    }
  });

  // Handle read receipts to clear unread badges
  useWsEvent('message.read', (payload: WSMessageReadPayload) => {
    if (!payload?.conversationId) return;
    const { conversationId, userId } = payload;

    // If we are the one who marked it as read, clear unreadCount
    if (userId === currentUserId) {
      queryClient.setQueriesData<Conversation[]>(
        { queryKey: ['conversations'] },
        (old) => {
          if (!old) return old;
          return old.map((c) =>
            c.id === conversationId ? { ...c, unreadCount: 0 } : c
          );
        }
      );
    }
  });

  // Handle real-time message edit to update lastMessage preview snippet
  useWsEvent('message.edited', (payload: unknown) => {
    const raw = payload as { payload?: Record<string, unknown>; conversationId?: string; messageId?: string; id?: string; body?: string };
    const data = raw?.payload || raw;
    const conversationId = data?.conversationId as string | undefined;
    const msgId = (data?.messageId || data?.id) as string | undefined;
    const body = data?.body as string | undefined;
    if (!msgId) return;
    if (conversationId) refreshInactive(conversationId);

    queryClient.setQueriesData<Conversation[]>(
      { queryKey: ['conversations'] },
      (old) => {
        if (!old) return old;
        return old.map((c) => {
          if ((!conversationId || c.id === conversationId) && c.lastMessage && c.lastMessage.id === msgId) {
            return {
              ...c,
              lastMessage: {
                ...c.lastMessage,
                body: body ?? c.lastMessage.body,
              },
            };
          }
          return c;
        });
      }
    );
  });

  // Handle real-time message deletion to update lastMessage preview snippet
  useWsEvent('message.deleted', (payload: any) => {
    const { conversationId, messageId, id } = payload || {};
    const msgId = messageId || id;
    if (!msgId) return;
    if (conversationId) refreshInactive(conversationId);

    queryClient.setQueriesData<Conversation[]>(
      { queryKey: ['conversations'] },
      (old) => {
        if (!old) return old;
        return old.map((c) => {
          if ((!conversationId || c.id === conversationId) && c.lastMessage && c.lastMessage.id === msgId) {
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
  });
}
