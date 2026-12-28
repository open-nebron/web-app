'use client';

import React, { createContext, useContext, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { WsClient, type WsStatus } from '@/lib/ws-client';
import { useAuthStore } from '@/lib/auth-store';
import { useChatStore } from '@/lib/chat-store';
import { useLiveStore } from '@/lib/live-store';
import { ToastAction } from '@/components/ui/toast';
import { toast } from '@/components/ui/use-toast';
import { BotModalOverlay } from './BotModalOverlay';
import { evictCachedMedia, getRegisteredMediaKey } from '@/lib/chat-media';
import type { WSTypingPayload, WSPresencePayload, ChatMessage, ReactionSummary } from '@/lib/chat-types';
import {
  applyCommentDeletedEvent,
  applyCommentLikeEvent,
  applyCommentReactionEvent,
  applyCommentRepliedEvent,
  applyCommentUpdatedEvent,
  applyContentSharedWsEvent,
  applySavedWsEvent,
  type CommentDeletedWsPayload,
  type CommentLikedWsPayload,
  type CommentPinnedWsPayload,
  type CommentReactionWsPayload,
  type CommentRepliedWsPayload,
  type CommentUpdatedWsPayload,
  type ContentSavedWsPayload,
  type ContentSharedWsPayload,
} from '@/lib/comment-cache';

interface WsSendResult {
  payload?: {
    message?: ChatMessage;
    delivered?: boolean;
    conversationId?: string;
    clientId?: string;
  };
  [key: string]: unknown;
}

interface WsContextType {
  client: WsClient;
  status: WsStatus;
  sendMessage: (
    conversationId: string,
    body: string | null,
    clientId?: string,
    replyToId?: string,
    forwardOf?: { messageId: string; conversationId: string; senderId?: string },
    encryption?: {
      encrypted: boolean;
      group_encrypted?: boolean;
      envelope?: {
        type: number | string;
        ciphertext: string;
        senderDeviceId?: string;
        iv?: string;
        distributionId?: string;
      };
      envelopes?: Array<{
        deviceId: string;
        recipientUserId?: string;
        envelope: {
          type: number | string;
          ciphertext: string;
          senderDeviceId?: string;
          iv?: string;
          distributionId?: string;
        };
      }>;
      recipientEncryption?: Array<{ userId: string; encrypted: boolean }>;
      encryptionFallback?: 'encrypt_error';
    }
  ) => Promise<WsSendResult>;
  sendRead: (conversationId: string, messageId: string) => Promise<unknown>;
  sendTyping: (conversationId: string, isTyping: boolean) => Promise<unknown>;
  subscribeChannel: (conversationId: string) => void;
  unsubscribeChannel: (conversationId: string) => void;
  subscribeLive: (streamId: string) => Promise<any>;
  unsubscribeLive: (streamId: string) => void;
  sendLiveChat: (streamId: string, body: string) => Promise<any>;
  sendLiveHeart: (streamId: string, count?: number) => void;
}

const WsContext = createContext<WsContextType | null>(null);

export function WsProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const accessToken = useAuthStore((s) => s.accessToken);
  const authStatus = useAuthStore((s) => s.status);
  const userId = useAuthStore((s) => s.user?.userId ?? null);
  const clientRef = useRef<WsClient | null>(null);

  const wsStatus = useChatStore((s) => s.wsStatus);
  const {
    setWsStatus,
    addTyping,
    clearTyping,
    pruneExpiredTyping,
    setPresence,
    batchSetPresence,
    starMessageId,
    unstarMessageId,
    setStarredMessageIds,
  } = useChatStore.getState();

  if (!clientRef.current) {
    clientRef.current = new WsClient();
  }
  const client = clientRef.current;

  const connectedBefore = React.useRef(false);
  // Sync WS status and event handlers
  useEffect(() => {
    const unsubStatus = client.on('status', (status: WsStatus) => {
      setWsStatus(status);
      if (status === 'connected') {
        if (connectedBefore.current) {
          for (const key of ['messages', 'conversations', 'spaces', 'active-friends-vc']) {
            void queryClient.invalidateQueries({ queryKey: [key], refetchType: 'active' });
          }
        }
        connectedBefore.current = true;
      }
    });

    const unsubTyping = client.on('typing.update', (data: unknown) => {
      const payload: WSTypingPayload = (data as { payload?: WSTypingPayload })?.payload ?? (data as WSTypingPayload);
      if (!payload?.conversationId || !payload?.userId) return;
      const isTyping = Boolean(payload.typing ?? payload.isTyping);
      if (isTyping) {
        addTyping(payload.conversationId, payload.userId);
      } else {
        clearTyping(payload.conversationId, payload.userId);
      }
    });

    const unsubPresence = client.on('presence.update', (data: unknown) => {
      const payload: WSPresencePayload = (data as { payload?: WSPresencePayload })?.payload ?? (data as WSPresencePayload);
      if (!payload?.userId) return;
      const isOnline = payload.online !== undefined
        ? payload.online
        : payload.status === 'online';
      const state = payload.state ?? (isOnline ? 'active' : 'offline');
      setPresence(payload.userId, {
        status: isOnline ? 'online' : 'offline',
        state,
        lastSeenAt: payload.lastSeenAt,
      });
    });

    const unsubPresenceSnapshot = client.on('presence.snapshot', (data: unknown) => {
      const raw = data as {
        payload?: { users?: Array<{ userId: string; online: boolean; state?: import('@/lib/chat-types').PresenceStateValue; lastSeenAt?: string }> };
        users?: Array<{ userId: string; online: boolean; state?: import('@/lib/chat-types').PresenceStateValue; lastSeenAt?: string }>;
      };
      const users = raw?.payload?.users ?? raw?.users;
      if (!Array.isArray(users) || users.length === 0) return;
      const entries: Record<string, { status: 'online' | 'offline'; state?: import('@/lib/chat-types').PresenceStateValue; lastSeenAt?: string }> = {};
      for (const u of users) {
        if (u?.userId) {
          entries[u.userId] = {
            status: u.online ? 'online' : 'offline',
            state: u.state ?? (u.online ? 'active' : 'offline'),
            ...(u.lastSeenAt ? { lastSeenAt: u.lastSeenAt } : {}),
          };
        }
      }
      batchSetPresence(entries);
    });

    const unsubStarred = client.on('message.starred', (data: unknown) => {
      const raw = data as { payload?: import('@/lib/chat-types').WSMessageStarredPayload; messageId?: string };
      const payload = raw?.payload ?? raw;
      if (payload?.messageId) {
        starMessageId(payload.messageId);
      }
    });

    const unsubUnstarred = client.on('message.unstarred', (data: unknown) => {
      const raw = data as { payload?: import('@/lib/chat-types').WSMessageUnstarredPayload; messageId?: string };
      const payload = raw?.payload ?? raw;
      if (payload?.messageId) {
        unstarMessageId(payload.messageId);
      }
    });

    const unsubMessageDeleted = client.on('message.deleted', (data: unknown) => {
      const raw = data as { payload?: { conversationId?: string; messageId?: string }; conversationId?: string; messageId?: string };
      const payload = raw?.payload ?? raw;
      const msgId = payload?.messageId;
      const convId = payload?.conversationId;
      if (!msgId) return;

      const registeredKey = getRegisteredMediaKey(msgId);
      if (registeredKey) {
        void evictCachedMedia(registeredKey);
      } else if (convId) {
        const cached = queryClient.getQueriesData<{ pages?: Array<{ data?: ChatMessage[] }> }>({
          queryKey: ['messages', convId],
        });
        for (const [, dataObj] of cached) {
          for (const page of dataObj?.pages ?? []) {
            const match = (page.data ?? []).find((m) => m.id === msgId);
            if (match?.fileKey) {
              void evictCachedMedia(match.fileKey);
            }
          }
        }
      }
    });

    const unsubReactionAdded = client.on('reaction.added', (data: unknown) => {
      const raw = data as { payload?: import('@/lib/chat-types').WSReactionAddedPayload };
      const payload = raw?.payload ?? (data as import('@/lib/chat-types').WSReactionAddedPayload);
      if (payload?.conversationId && payload?.messageId && payload?.emoji) {
        queryClient.setQueriesData<{ pages: { data: ChatMessage[]; nextCursor?: string; hasMore?: boolean }[]; pageParams: unknown[] }>(
          { queryKey: ['messages', payload.conversationId] },
          (old) => {
            if (!old?.pages) return old;
            return {
              ...old,
              pages: old.pages.map((page) => ({
                ...page,
                data: (page.data || []).map((m) => {
                  if (m.id !== payload.messageId) return m;
                  const currentReactions = m.reactions || [];
                  const existingIdx = currentReactions.findIndex((r) => r.emoji === payload.emoji);
                  let updatedReactions: ReactionSummary[];
                  if (existingIdx !== -1) {
                    const existing = currentReactions[existingIdx];
                    const hasUser = existing.userIds.includes(payload.userId);
                    const newUserIds = hasUser ? existing.userIds : [...existing.userIds, payload.userId];
                    const newCount = hasUser ? existing.count : existing.count + 1;
                    updatedReactions = currentReactions.map((r, idx) =>
                      idx === existingIdx
                        ? {
                            ...r,
                            count: newCount,
                            userIds: newUserIds,
                            ...(payload.stickerId ? { stickerId: payload.stickerId } : {}),
                            ...(payload.stickerUrl ? { stickerUrl: payload.stickerUrl } : {}),
                            ...(payload.stickerName ? { stickerName: payload.stickerName } : {}),
                          }
                        : r
                    );
                  } else {
                    updatedReactions = [
                      ...currentReactions,
                      {
                        emoji: payload.emoji,
                        count: 1,
                        userIds: [payload.userId],
                        ...(payload.stickerId ? { stickerId: payload.stickerId } : {}),
                        ...(payload.stickerUrl ? { stickerUrl: payload.stickerUrl } : {}),
                        ...(payload.stickerName ? { stickerName: payload.stickerName } : {}),
                      },
                    ];
                  }
                  return { ...m, reactions: updatedReactions };
                }),
              })),
            };
          }
        );
      }
    });

    const unsubReactionRemoved = client.on('reaction.removed', (data: unknown) => {
      const raw = data as { payload?: import('@/lib/chat-types').WSReactionRemovedPayload };
      const payload = raw?.payload ?? (data as import('@/lib/chat-types').WSReactionRemovedPayload);
      if (payload?.conversationId && payload?.messageId && payload?.emoji) {
        queryClient.setQueriesData<{ pages: { data: ChatMessage[]; nextCursor?: string; hasMore?: boolean }[]; pageParams: unknown[] }>(
          { queryKey: ['messages', payload.conversationId] },
          (old) => {
            if (!old?.pages) return old;
            return {
              ...old,
              pages: old.pages.map((page) => ({
                ...page,
                data: (page.data || []).map((m) => {
                  if (m.id !== payload.messageId) return m;
                  const currentReactions = m.reactions || [];
                  const existingIdx = currentReactions.findIndex((r) => r.emoji === payload.emoji);
                  if (existingIdx === -1) return m;
                  const existing = currentReactions[existingIdx];
                  const hasUser = existing.userIds.includes(payload.userId);
                  if (!hasUser) return m;
                  const newUserIds = existing.userIds.filter((u) => u !== payload.userId);
                  const newCount = Math.max(0, existing.count - 1);
                  let updatedReactions: ReactionSummary[];
                  if (newCount === 0) {
                    updatedReactions = currentReactions.filter((_, idx) => idx !== existingIdx);
                  } else {
                    updatedReactions = currentReactions.map((r, idx) =>
                      idx === existingIdx ? { ...r, count: newCount, userIds: newUserIds } : r
                    );
                  }
                  return { ...m, reactions: updatedReactions };
                }),
              })),
            };
          }
        );
      }
    });

    const unsubRoleChanged = client.on('conversation.role_changed', (data: unknown) => {
      const raw = data as { payload?: { conversationId?: string } };
      const payload = raw?.payload ?? (data as { conversationId?: string });
      if (payload?.conversationId) {
        queryClient.invalidateQueries({ queryKey: ['group-members', payload.conversationId] });
        queryClient.invalidateQueries({ queryKey: ['conversations'] });
      }
    });

    const unsubMemberJoined = client.on('conversation.member_joined', (data: unknown) => {
      const raw = data as { payload?: { conversationId?: string } };
      const payload = raw?.payload ?? (data as { conversationId?: string });
      if (payload?.conversationId) {
        queryClient.invalidateQueries({ queryKey: ['group-members', payload.conversationId] });
        queryClient.invalidateQueries({ queryKey: ['conversations'] });
      }
    });

    const unsubMemberRemoved = client.on('conversation.member_removed', (data: unknown) => {
      const raw = data as { payload?: { conversationId?: string } };
      const payload = raw?.payload ?? (data as { conversationId?: string });
      if (payload?.conversationId) {
        queryClient.invalidateQueries({ queryKey: ['group-members', payload.conversationId] });
        queryClient.invalidateQueries({ queryKey: ['conversations'] });
      }
    });

    const unsubRenamed = client.on('conversation.renamed', (data: unknown) => {
      const raw = data as { payload?: { conversationId?: string } };
      const payload = raw?.payload ?? (data as { conversationId?: string });
      if (payload?.conversationId) {
        queryClient.invalidateQueries({ queryKey: ['conversations'] });
      }
    });

    const unsubFollowed = client.on('core.user.followed', () => {
      queryClient.invalidateQueries({ queryKey: ['profile'] });
      queryClient.invalidateQueries({ queryKey: ['followers'] });
      queryClient.invalidateQueries({ queryKey: ['following'] });
      queryClient.invalidateQueries({ queryKey: ['suggestions'] });
      queryClient.invalidateQueries({ queryKey: ['relationship'] });
      queryClient.invalidateQueries({ queryKey: ['feed'] });
    });

    const unsubUnfollowed = client.on('core.user.unfollowed', () => {
      queryClient.invalidateQueries({ queryKey: ['profile'] });
      queryClient.invalidateQueries({ queryKey: ['followers'] });
      queryClient.invalidateQueries({ queryKey: ['following'] });
      queryClient.invalidateQueries({ queryKey: ['suggestions'] });
      queryClient.invalidateQueries({ queryKey: ['relationship'] });
      queryClient.invalidateQueries({ queryKey: ['feed'] });
    });

    const unsubPostCreated = client.on('core.post.created', () => {
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      queryClient.invalidateQueries({ queryKey: ['profile'] });
      if (typeof window === 'undefined' || window.scrollY <= 120) {
        queryClient.invalidateQueries({ queryKey: ['feed'] });
      }
    });

    const unsubPostDeleted = client.on('core.post.deleted', (data: unknown) => {
      const raw = data as { payload?: { postId?: string } };
      const payload = raw?.payload ?? (data as { postId?: string });
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      queryClient.invalidateQueries({ queryKey: ['profile'] });
      queryClient.invalidateQueries({ queryKey: ['feed'] });
      if (payload?.postId) {
        queryClient.invalidateQueries({ queryKey: ['post', payload.postId] });
      }
    });

    const unsubPostLiked = client.on('core.post.liked', (data: unknown) => {
      const raw = data as { payload?: { postId?: string } };
      const payload = raw?.payload ?? (data as { postId?: string });
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      queryClient.invalidateQueries({ queryKey: ['feed'] });
      if (payload?.postId) {
        queryClient.invalidateQueries({ queryKey: ['post', payload.postId] });
        queryClient.invalidateQueries({ queryKey: ['post-likes', payload.postId] });
      }
    });

    const unsubPostUnliked = client.on('core.post.unliked', (data: unknown) => {
      const raw = data as { payload?: { postId?: string } };
      const payload = raw?.payload ?? (data as { postId?: string });
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      queryClient.invalidateQueries({ queryKey: ['feed'] });
      if (payload?.postId) {
        queryClient.invalidateQueries({ queryKey: ['post', payload.postId] });
        queryClient.invalidateQueries({ queryKey: ['post-likes', payload.postId] });
      }
    });

    const unsubCommentCreated = client.on('core.comment.created', (data: unknown) => {
      const raw = data as { payload?: { postId?: string; reelId?: string; targetType?: string } };
      const payload = raw?.payload ?? (data as { postId?: string; reelId?: string; targetType?: string });
      const targetId = payload?.reelId || payload?.postId;
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      queryClient.invalidateQueries({ queryKey: ['feed'] });
      if (targetId) {
        queryClient.invalidateQueries({ queryKey: ['comments', targetId] });
        queryClient.invalidateQueries({ queryKey: ['post', targetId] });
        queryClient.invalidateQueries({ queryKey: ['reel-comments', targetId] });
        queryClient.invalidateQueries({ queryKey: ['reel', targetId] });
        queryClient.invalidateQueries({ queryKey: ['reels-feed'] });
      }
    });

    const unsubCommentDeleted = client.on('core.comment.deleted', (data: unknown) => {
      const raw = data as { payload?: CommentDeletedWsPayload };
      const payload = raw?.payload ?? (data as CommentDeletedWsPayload);
      const targetId = payload?.reelId || payload?.postId;
      if (payload?.commentId) {
        applyCommentDeletedEvent(queryClient, payload);
      }
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      queryClient.invalidateQueries({ queryKey: ['feed'] });
      if (targetId) {
        queryClient.invalidateQueries({ queryKey: ['comments', targetId] });
        queryClient.invalidateQueries({ queryKey: ['post', targetId] });
        queryClient.invalidateQueries({ queryKey: ['reel-comments', targetId] });
        queryClient.invalidateQueries({ queryKey: ['reel', targetId] });
        queryClient.invalidateQueries({ queryKey: ['reels-feed'] });
      }
    });

    const unsubCommentReplied = client.on('core.comment.replied', (data: unknown) => {
      const raw = data as { payload?: CommentRepliedWsPayload };
      const payload = raw?.payload ?? (data as CommentRepliedWsPayload);
      if (payload?.parentCommentId) {
        applyCommentRepliedEvent(queryClient, payload);
      }
    });

    const unsubCommentLiked = client.on('core.comment.liked', (data: unknown) => {
      const raw = data as { payload?: CommentLikedWsPayload };
      const payload = raw?.payload ?? (data as CommentLikedWsPayload);
      if (payload?.commentId) {
        applyCommentLikeEvent(queryClient, { ...payload, delta: 1 });
      }
    });

    const unsubCommentUnliked = client.on('core.comment.unliked', (data: unknown) => {
      const raw = data as { payload?: CommentLikedWsPayload };
      const payload = raw?.payload ?? (data as CommentLikedWsPayload);
      if (payload?.commentId) {
        applyCommentLikeEvent(queryClient, { ...payload, delta: -1 });
      }
    });

    const unsubCommentUpdated = client.on('core.comment.updated', (data: unknown) => {
      const raw = data as { payload?: CommentUpdatedWsPayload };
      const payload = raw?.payload ?? (data as CommentUpdatedWsPayload);
      if (payload?.commentId && typeof payload.body === 'string') {
        applyCommentUpdatedEvent(queryClient, payload);
      }
    });

    const unsubCommentReactionAdded = client.on('core.comment.reaction.added', (data: unknown) => {
      const raw = data as { payload?: CommentReactionWsPayload };
      const payload = raw?.payload ?? (data as CommentReactionWsPayload);
      if (payload?.commentId) {
        applyCommentReactionEvent(queryClient, payload, true);
      }
    });

    const unsubCommentReactionRemoved = client.on(
      'core.comment.reaction.removed',
      (data: unknown) => {
        const raw = data as { payload?: CommentReactionWsPayload };
        const payload = raw?.payload ?? (data as CommentReactionWsPayload);
        if (payload?.commentId) {
          applyCommentReactionEvent(queryClient, payload, false);
        }
      }
    );

    const unsubCommentPinned = client.on('core.comment.pinned', (data: unknown) => {
      const raw = data as { payload?: CommentPinnedWsPayload };
      const payload = raw?.payload ?? (data as CommentPinnedWsPayload);
      if (payload?.postId) {
        queryClient.invalidateQueries({ queryKey: ['comments', payload.postId] });
        queryClient.invalidateQueries({ queryKey: ['post', payload.postId] });
      }
    });

    const unsubCommentUnpinned = client.on('core.comment.unpinned', (data: unknown) => {
      const raw = data as { payload?: CommentPinnedWsPayload };
      const payload = raw?.payload ?? (data as CommentPinnedWsPayload);
      if (payload?.postId) {
        queryClient.invalidateQueries({ queryKey: ['comments', payload.postId] });
        queryClient.invalidateQueries({ queryKey: ['post', payload.postId] });
      }
    });

    const unsubPostEdited = client.on('core.post.edited', (data: unknown) => {
      const raw = data as { payload?: { postId?: string } };
      const payload = raw?.payload ?? (data as { postId?: string });
      queryClient.invalidateQueries({ queryKey: ['posts'] });
      queryClient.invalidateQueries({ queryKey: ['feed'] });
      queryClient.invalidateQueries({ queryKey: ['popular-posts'] });
      queryClient.invalidateQueries({ queryKey: ['my-likes'] });
      if (payload?.postId) {
        queryClient.invalidateQueries({ queryKey: ['post', payload.postId] });
      }
    });

    const unsubStoryCreated = client.on('core.story.created', (data: unknown) => {
      const raw = data as { payload?: { authorId?: string } };
      const payload = raw?.payload ?? (data as { authorId?: string });
      queryClient.invalidateQueries({ queryKey: ['stories'] });
      if (payload?.authorId) {
        queryClient.invalidateQueries({ queryKey: ['user-stories', payload.authorId] });
      }
    });

    const unsubStoryDeleted = client.on('core.story.deleted', (data: unknown) => {
      const raw = data as { payload?: { authorId?: string } };
      const payload = raw?.payload ?? (data as { authorId?: string });
      queryClient.invalidateQueries({ queryKey: ['stories'] });
      if (payload?.authorId) {
        queryClient.invalidateQueries({ queryKey: ['user-stories', payload.authorId] });
      }
    });

    const unsubPostSaved = client.on('core.post.saved', (data: unknown) => {
      const raw = data as { payload?: ContentSavedWsPayload };
      const payload = raw?.payload ?? (data as ContentSavedWsPayload);
      if (payload?.postId) {
        applySavedWsEvent(queryClient, 'post', true, payload);
      }
    });

    const unsubPostUnsaved = client.on('core.post.unsaved', (data: unknown) => {
      const raw = data as { payload?: ContentSavedWsPayload };
      const payload = raw?.payload ?? (data as ContentSavedWsPayload);
      if (payload?.postId) {
        applySavedWsEvent(queryClient, 'post', false, payload);
      }
    });

    const unsubReelSaved = client.on('core.reel.saved', (data: unknown) => {
      const raw = data as { payload?: ContentSavedWsPayload };
      const payload = raw?.payload ?? (data as ContentSavedWsPayload);
      if (payload?.reelId) {
        applySavedWsEvent(queryClient, 'reel', true, payload);
      }
    });

    const unsubReelUnsaved = client.on('core.reel.unsaved', (data: unknown) => {
      const raw = data as { payload?: ContentSavedWsPayload };
      const payload = raw?.payload ?? (data as ContentSavedWsPayload);
      if (payload?.reelId) {
        applySavedWsEvent(queryClient, 'reel', false, payload);
      }
    });

    const unsubCommentSaved = client.on('core.comment.saved', (data: unknown) => {
      const raw = data as { payload?: ContentSavedWsPayload };
      const payload = raw?.payload ?? (data as ContentSavedWsPayload);
      if (payload?.commentId) {
        applySavedWsEvent(queryClient, 'comment', true, payload);
      }
    });

    const unsubCommentUnsaved = client.on('core.comment.unsaved', (data: unknown) => {
      const raw = data as { payload?: ContentSavedWsPayload };
      const payload = raw?.payload ?? (data as ContentSavedWsPayload);
      if (payload?.commentId) {
        applySavedWsEvent(queryClient, 'comment', false, payload);
      }
    });

    const unsubContentShared = client.on('core.content.shared', (data: unknown) => {
      const raw = data as { payload?: ContentSharedWsPayload };
      const payload = raw?.payload ?? (data as ContentSharedWsPayload);
      if (payload?.contentId && payload?.contentType) {
        applyContentSharedWsEvent(queryClient, payload);
      }
    });

    const unsubUserVerified = client.on('core.user.verified', (data: unknown) => {
      const raw = data as { payload?: { userId?: string; category?: string } };
      const payload = raw?.payload ?? (data as { userId?: string; category?: string });
      if (payload?.userId) {
        queryClient.setQueryData(['user', payload.userId], (old: any) =>
          old ? { ...old, verified: true, verificationCategory: payload.category ?? old.verificationCategory } : old
        );
        queryClient.invalidateQueries({ queryKey: ['profile'] });
        queryClient.invalidateQueries({ queryKey: ['verification-status'] });
      }
    });

    const unsubUserUnverified = client.on('core.user.unverified', (data: unknown) => {
      const raw = data as { payload?: { userId?: string } };
      const payload = raw?.payload ?? (data as { userId?: string });
      if (payload?.userId) {
        queryClient.setQueryData(['user', payload.userId], (old: any) =>
          old ? { ...old, verified: false, verificationCategory: null } : old
        );
        queryClient.invalidateQueries({ queryKey: ['profile'] });
        queryClient.invalidateQueries({ queryKey: ['verification-status'] });
      }
    });

    const unsubHashtagBanned = client.on('core.hashtag.banned', (data: unknown) => {
      const raw = data as { payload?: { tag?: string } };
      const payload = raw?.payload ?? (data as { tag?: string });
      if (payload?.tag) {
        queryClient.invalidateQueries({ queryKey: ['hashtag-summary', payload.tag] });
        queryClient.invalidateQueries({ queryKey: ['followed-hashtags'] });
        queryClient.invalidateQueries({ queryKey: ['feed'] });
      }
    });

    const unsubMessageMentioned = client.on('chat.message.mentioned', (data: unknown) => {
      const raw = data as {
        payload?: {
          mentionedUserId?: string;
          conversationName?: string | null;
          conversationId?: string;
        };
        mentionedUserId?: string;
        conversationName?: string | null;
      };
      const payload = raw?.payload ?? raw;
      const currentUid = useAuthStore.getState().user?.userId;
      const isFocusDnd = useChatStore.getState().myPresenceState === 'focus';
      if (payload?.mentionedUserId && currentUid && payload.mentionedUserId === currentUid) {
        const convName = payload.conversationName || 'a conversation';
        if (!isFocusDnd) {
          toast({
            title: `You were mentioned in ${convName}`,
          });
        }
        // Mentions tab tracks Space mentions only (updated on space.mention).
      }
    });

    const seenPings = new Set<string>();
    const unsubSpaceMention = client.on('space.mention', (data: unknown) => {
      const raw = data as {
        payload?: {
          spaceId?: string;
          channelId?: string;
          senderId?: string;
          messageId?: string;
          messagePreview?: string;
          muted?: boolean;
        };
      };
      const payload = raw?.payload ?? (data as typeof raw.payload);
      if (!payload?.spaceId || !payload?.channelId) return;

      if (payload.messageId) {
        if (seenPings.has(payload.messageId)) return;
        seenPings.add(payload.messageId);
        if (seenPings.size > 500) seenPings.delete(seenPings.values().next().value!);
      }
      const path = `/spaces/${payload.spaceId}/channels/${payload.channelId}`;
      if (!document.hidden && window.location.pathname === path) return;
      useChatStore.getState().incrementUnreadMentions();
      queryClient.invalidateQueries({ queryKey: ['mentions'] });

      import('@/lib/spaces-store').then(({ useSpacesStore }) => {
        useSpacesStore.getState().incrementMention(payload.spaceId!, payload.channelId!);
      });

      if (!payload.muted && useChatStore.getState().myPresenceState !== 'focus') {
        toast({
          title: 'You were mentioned in a channel',
          description: payload.messagePreview || undefined,
        });
      }
    });

    const handleFollowRequestCreated = (data: unknown) => {
      const raw = data as {
        payload?: {
          requesterUsername?: string;
          requesterName?: string;
          username?: string;
          targetId?: string;
        };
        requesterUsername?: string;
        requesterName?: string;
        username?: string;
        targetId?: string;
      };
      const payload = raw?.payload ?? raw;
      const currentUid = useAuthStore.getState().user?.userId;
      if (payload?.targetId && currentUid && payload.targetId !== currentUid) {
        return;
      }
      const actor = payload?.requesterUsername || payload?.username || payload?.requesterName || 'Someone';
      useChatStore.getState().incrementPendingFollowRequests();
      if (useChatStore.getState().myPresenceState !== 'focus') {
        toast({
          title: 'New follow request',
          description: `${actor} requested to follow you`,
        });
      }
      queryClient.invalidateQueries({ queryKey: ['incoming-follow-requests'] });
    };

    const unsubFollowRequestNew = client.on('follow_request.new', handleFollowRequestCreated);
    const unsubCoreFollowRequestCreated = client.on('core.follow_request.created', handleFollowRequestCreated);

    const handleFollowRequestApproved = (data: unknown) => {
      const raw = data as {
        payload?: {
          targetName?: string;
          targetUsername?: string;
          name?: string;
          requesterId?: string;
        };
        targetName?: string;
        targetUsername?: string;
        name?: string;
        requesterId?: string;
      };
      const payload = raw?.payload ?? raw;
      const currentUid = useAuthStore.getState().user?.userId;
      if (payload?.requesterId && currentUid && payload.requesterId !== currentUid) {
        return;
      }
      const actor = payload?.targetName || payload?.name || payload?.targetUsername || 'User';
      toast({
        title: 'Follow request approved',
        description: `${actor} approved your request`,
      });
      queryClient.invalidateQueries({ queryKey: ['follow-status'] });
      queryClient.invalidateQueries({ queryKey: ['user'] });
      queryClient.invalidateQueries({ queryKey: ['user-by-username'] });
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      queryClient.invalidateQueries({ queryKey: ['outgoing-follow-requests'] });
    };

    const unsubFollowRequestApproved = client.on('follow_request.approved', handleFollowRequestApproved);
    const unsubCoreFollowRequestApproved = client.on('core.follow_request.approved', handleFollowRequestApproved);

    const unsubCoreFollowRequestWithdrawn = client.on('core.follow_request.withdrawn', (data: unknown) => {
      const raw = data as {
        payload?: { targetId?: string };
        targetId?: string;
      };
      const payload = raw?.payload ?? raw;
      const currentUid = useAuthStore.getState().user?.userId;
      if (payload?.targetId && currentUid && payload.targetId !== currentUid) {
        return;
      }
      useChatStore.getState().decrementPendingFollowRequests();
      queryClient.invalidateQueries({ queryKey: ['incoming-follow-requests'] });
    });

    const unsubCoreUserPrivacyChanged = client.on('core.user.privacy_changed', () => {
      queryClient.invalidateQueries({ queryKey: ['user'] });
      queryClient.invalidateQueries({ queryKey: ['user-by-username'] });
      queryClient.invalidateQueries({ queryKey: ['follow-status'] });
      queryClient.invalidateQueries({ queryKey: ['profile'] });
    });

    const unsubLiveStarted = client.on('live.started', (data: unknown) => {
      type LiveStartedPayload = {
        streamId?: string;
        hostId?: string;
        username?: string;
        name?: string | null;
        avatarUrl?: string | null;
        title?: string;
        category?: string;
        isTest?: boolean;
        at?: string;
      };
      const wrapped = data as { payload?: LiveStartedPayload };
      const p = wrapped?.payload ?? (data as LiveStartedPayload);
      queryClient.invalidateQueries({ queryKey: ['live-streams'] });
      if (p?.streamId && p?.hostId && p?.username) {
        const liveStore = useLiveStore.getState();
        liveStore.onLiveStarted({
          streamId: p.streamId,
          hostId: p.hostId,
          username: p.username,
          name: p.name ?? null,
          avatarUrl: p.avatarUrl ?? null,
          title: p.title || 'Live Broadcast',
          category: p.category,
          at: p.at || new Date().toISOString(),
        });

        if (liveStore.canToastForHost(p.hostId)) {
          const display = p.name || `@${p.username}`;
          const targetId = p.streamId;
          toast({
            duration: 8000,
            title: `${display} is live now`,
            description: p.title || 'Tune in to watch the live broadcast',
            action: (
              <ToastAction altText="Watch live stream" onClick={() => router.push(`/live/${targetId}`)}>
                Watch
              </ToastAction>
            ),
          });
        }
      }
    });

    const unsubLiveEnded = client.on('live.ended', (data: unknown) => {
      const p = (data as { payload?: { streamId?: string } })?.payload ??
        (data as { streamId?: string });
      queryClient.invalidateQueries({ queryKey: ['live-streams'] });
      if (p?.streamId) {
        useLiveStore.getState().onLiveEnded(p.streamId);
      }
    });

    return () => {
      unsubStatus();
      unsubTyping();
      unsubPresence();
      unsubPresenceSnapshot();
      unsubStarred();
      unsubUnstarred();
      unsubMessageDeleted();
      unsubReactionAdded();
      unsubReactionRemoved();
      unsubRoleChanged();
      unsubMemberJoined();
      unsubMemberRemoved();
      unsubRenamed();
      unsubFollowed();
      unsubUnfollowed();
      unsubPostCreated();
      unsubPostDeleted();
      unsubPostLiked();
      unsubPostUnliked();
      unsubCommentCreated();
      unsubCommentDeleted();
      unsubCommentReplied();
      unsubCommentLiked();
      unsubCommentUnliked();
      unsubCommentUpdated();
      unsubCommentReactionAdded();
      unsubCommentReactionRemoved();
      unsubCommentPinned();
      unsubUserVerified();
      unsubUserUnverified();
      unsubHashtagBanned();
      unsubMessageMentioned();
      unsubSpaceMention();
      unsubFollowRequestNew();
      unsubCoreFollowRequestCreated();
      unsubFollowRequestApproved();
      unsubCoreFollowRequestApproved();
      unsubCoreFollowRequestWithdrawn();
      unsubCoreUserPrivacyChanged();
      unsubCommentUnpinned();
      unsubPostEdited();
      unsubStoryCreated();
      unsubStoryDeleted();
      unsubPostSaved();
      unsubPostUnsaved();
      unsubReelSaved();
      unsubReelUnsaved();
      unsubCommentSaved();
      unsubCommentUnsaved();
      unsubContentShared();
      unsubLiveStarted();
      unsubLiveEnded();
    };
  }, [client, queryClient, router, setWsStatus, addTyping, clearTyping, setPresence, batchSetPresence, starMessageId, unstarMessageId]);

  // Connect / disconnect on accessToken changes
  useEffect(() => {
    if (authStatus === 'authenticated' && accessToken) {
      client.connect(accessToken);
    } else if (authStatus === 'unauthenticated') {
      client.disconnect();
    }
  }, [client, accessToken, authStatus]);

  // Populate starred messages cache once per authenticated session rather than on every token rotation
  useEffect(() => {
    if (authStatus !== 'authenticated' || !userId) return;
    import('@/lib/chat-api').then(({ chatApi }) => {
      chatApi.listStarred({ limit: 100 })
        .then((res) => {
          if (res?.data) {
            setStarredMessageIds(res.data.map((item) => item.messageId));
          }
        })
        .catch(() => {});
    });
  }, [authStatus, userId, setStarredMessageIds]);

  // Prune expired typing users every second
  useEffect(() => {
    const interval = setInterval(() => {
      pruneExpiredTyping();
    }, 1000);
    return () => clearInterval(interval);
  }, [pruneExpiredTyping]);

  // STAGE PRES-3: Visibility API sync + 2-minute presence heartbeat
  useEffect(() => {
    if (authStatus !== 'authenticated' || !userId || wsStatus !== 'connected') return;

    const getDeviceId = (): string => {
      try {
        const existing = localStorage.getItem('nebron:device_id');
        if (existing) return existing;
        const generated =
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? `web-${crypto.randomUUID()}`
            : `web-${Math.random().toString(36).slice(2)}`;
        localStorage.setItem('nebron:device_id', generated);
        return generated;
      } catch {
        return 'web-default';
      }
    };

    const deviceId = getDeviceId();

    const syncVisibilityState = () => {
      const localState: 'active' | 'away' =
        typeof document !== 'undefined' && document.visibilityState === 'hidden'
          ? 'away'
          : 'active';
      client.send('presence.update', { state: localState, deviceId }).catch(() => {});
      const { myPresenceOverride, setMyPresenceState } = useChatStore.getState();
      if (!myPresenceOverride) {
        setMyPresenceState(localState);
      }
    };

    // Hydrate current override/state from chat-service on connect
    import('@/lib/api')
      .then(({ apiFetch }) =>
        apiFetch<{ state?: string; override?: string | null }>(`/api/chat/presence/${encodeURIComponent(userId)}`)
      )
      .then((res) => {
        const store = useChatStore.getState();
        const ov = res?.override;
        if (ov === 'active' || ov === 'away' || ov === 'focus' || ov === 'hidden') {
          store.setMyPresenceOverride(ov);
          store.setMyPresenceState(ov);
        } else {
          store.setMyPresenceOverride(null);
          if (res?.state === 'active' || res?.state === 'away' || res?.state === 'focus' || res?.state === 'hidden') {
            store.setMyPresenceState(res.state);
          }
        }
      })
      .catch(() => {});

    syncVisibilityState();

    const onVisibilityChange = () => {
      syncVisibilityState();
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibilityChange);
    }

    const heartbeatTimer = setInterval(() => {
      client.send('presence.heartbeat', { deviceId }).catch(() => {});
    }, 2 * 60 * 1000);

    return () => {
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
      clearInterval(heartbeatTimer);
    };
  }, [authStatus, userId, wsStatus, client]);

  const value = React.useMemo<WsContextType>(() => ({
    client,
    status: wsStatus,
    sendMessage: (convId, body, cId, replyToId, forwardOf, encryption) =>
      client.sendMessage(convId, body, cId, replyToId, forwardOf, encryption),
    sendRead: (convId, msgId) => client.sendRead(convId, msgId),
    sendTyping: (convId, isTyping) => client.sendTyping(convId, isTyping),
    subscribeChannel: (convId) => client.subscribeChannel(convId),
    unsubscribeChannel: (convId) => client.unsubscribeChannel(convId),
    subscribeLive: (streamId) => client.subscribeLive(streamId),
    unsubscribeLive: (streamId) => client.unsubscribeLive(streamId),
    sendLiveChat: (streamId, body) => client.sendLiveChat(streamId, body),
    sendLiveHeart: (streamId, count) => client.sendLiveHeart(streamId, count),
  }), [client, wsStatus]);

  return (
    <WsContext.Provider value={value}>
      {children}
      <BotModalOverlay />
    </WsContext.Provider>
  );
}

export function useWsClient(): WsContextType {
  const ctx = useContext(WsContext);
  if (!ctx) {
    throw new Error('useWsClient must be used within a WsProvider');
  }
  return ctx;
}
