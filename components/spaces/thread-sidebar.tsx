'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Archive, ArchiveRestore, Lock, MessageSquare, X } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { chatApi } from '@/lib/chat-api';
import type { SpaceThread } from '@/lib/chat-types';
import { useMessages } from '@/hooks/use-messages';
import { useSendMessage } from '@/hooks/use-send-message';
import { useWsClient, useWsEvent } from '@/hooks/use-ws';
import { useProfile } from '@/hooks/use-profile';
import { MessageList } from '@/components/chat/message-list';
import { MessageComposer } from '@/components/chat/message-composer';
import { TypingIndicator } from '@/components/chat/typing-indicator';
import { VerifiedBadge } from '@/components/social/verified-badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/use-toast';
import { normalizeStorageUrl } from '@/lib/utils';

interface ThreadSidebarProps {
  thread: SpaceThread;
  parentConversationId: string;
  spaceId?: string | null;
  parentMessage?: {
    id: string;
    body: string;
    senderId: string | null;
    createdAt: string;
    deleted?: boolean;
    authorName?: string | null;
    authorUsername?: string | null;
    authorAvatarUrl?: string | null;
    authorVerified?: boolean;
  } | null;
  canSendMessages: boolean;
  canManageMessages: boolean;
  slowModeSeconds?: number;
  nicknameMap?: Record<string, string>;
  onThreadUpdated?: (thread: SpaceThread) => void;
  onClose: () => void;
}

export function ThreadSidebar({
  thread,
  parentConversationId,
  spaceId,
  parentMessage,
  canSendMessages,
  canManageMessages,
  slowModeSeconds = 0,
  nicknameMap,
  onThreadUpdated,
  onClose,
}: ThreadSidebarProps) {
  const queryClient = useQueryClient();
  const { data: profile } = useProfile();
  const { subscribeChannel, status: wsStatus } = useWsClient();
  const [localThread, setLocalThread] = useState<SpaceThread>(thread);
  const [archiving, setArchiving] = useState(false);

  useEffect(() => {
    setLocalThread(thread);
  }, [thread]);

  const threadConvId = localThread.threadConversationId;
  const {
    messages,
    isLoading,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    deleteMessage,
  } = useMessages(threadConvId);

  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setCooldownSeconds((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  const { sendMessage } = useSendMessage(threadConvId, {
    onSlowMode: (retryAfter) => {
      setCooldownSeconds(retryAfter);
      toast({
        variant: 'destructive',
        title: 'Slow mode active',
        description: `Please wait ${retryAfter}s before sending another message.`,
      });
    },
  });

  useEffect(() => {
    if (!threadConvId || wsStatus !== 'connected') return;
    subscribeChannel(threadConvId);
  }, [threadConvId, wsStatus, subscribeChannel]);

  useWsEvent('thread.updated', (payload: { thread?: SpaceThread; threadConversationId?: string }) => {
    if (payload?.threadConversationId === threadConvId && payload.thread) {
      setLocalThread(payload.thread);
      onThreadUpdated?.(payload.thread);
    }
  });

  const isArchived = Boolean(localThread.archivedAt);
  const canToggleArchive =
    Boolean(profile?.userId && localThread.createdBy === profile.userId) || canManageMessages;

  const handleToggleArchive = async () => {
    setArchiving(true);
    try {
      const res = isArchived
        ? await chatApi.unarchiveThread(threadConvId)
        : await chatApi.archiveThread(threadConvId);
      setLocalThread(res.thread);
      onThreadUpdated?.(res.thread);
      queryClient.invalidateQueries({ queryKey: ['chat', 'threads', parentConversationId] });
      queryClient.invalidateQueries({ queryKey: ['chat', 'forum-threads', parentConversationId] });
      toast({ title: isArchived ? 'Thread unarchived' : 'Thread archived' });
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Could not update thread',
        description: err instanceof Error ? err.message : 'Action failed',
      });
    } finally {
      setArchiving(false);
    }
  };

  const parentLabel = useMemo(() => {
    if (!parentMessage) return null;
    if (parentMessage.senderId && nicknameMap?.[parentMessage.senderId]) {
      return nicknameMap[parentMessage.senderId];
    }
    return parentMessage.authorName || parentMessage.authorUsername || 'Member';
  }, [parentMessage, nicknameMap]);

  return (
    <aside
      data-testid="thread-sidebar"
      className="w-full sm:w-96 border-l bg-card flex flex-col shrink-0 h-full overflow-hidden"
    >
      {/* Header */}
      <div className="h-14 border-b px-3.5 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <MessageSquare className="w-4 h-4 text-primary shrink-0" />
          <div className="min-w-0">
            <h3 className="text-sm font-semibold truncate">
              {localThread.title || 'Thread'}
            </h3>
            <p className="text-[11px] text-muted-foreground truncate">
              {isArchived ? 'Archived' : `${localThread.messageCount} messages`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {canToggleArchive && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              disabled={archiving}
              onClick={handleToggleArchive}
              title={isArchived ? 'Unarchive thread' : 'Archive thread'}
              aria-label={isArchived ? 'Unarchive thread' : 'Archive thread'}
              data-testid="thread-archive-toggle"
            >
              {isArchived ? (
                <ArchiveRestore className="w-4 h-4" />
              ) : (
                <Archive className="w-4 h-4" />
              )}
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={onClose}
            aria-label="Close thread"
          >
            <X className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Pinned parent starter message */}
      {parentMessage && (
        <div className="border-b bg-muted/35 p-3 space-y-1.5 shrink-0">
          <div className="flex items-center gap-2 text-xs">
            <Avatar className="w-5 h-5 border">
              {parentMessage.authorAvatarUrl && (
                <AvatarImage
                  src={normalizeStorageUrl(parentMessage.authorAvatarUrl)}
                  alt={parentLabel || 'Author'}
                />
              )}
              <AvatarFallback className="text-[9px]">
                {(parentLabel?.[0] || 'M').toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <span className="font-semibold truncate">{parentLabel}</span>
            <VerifiedBadge verified={Boolean(parentMessage.authorVerified)} size="sm" />
            <span className="text-[10px] text-muted-foreground ml-auto shrink-0">
              Original message
            </span>
          </div>
          <p className="text-xs text-foreground/90 whitespace-pre-wrap break-words line-clamp-4">
            {parentMessage.deleted ? '[Message deleted]' : parentMessage.body}
          </p>
        </div>
      )}

      {/* Thread messages */}
      <div className="flex-1 min-h-0 flex flex-col">
        {isLoading && messages.length === 0 ? (
          <div className="flex-1 flex items-center justify-center text-xs text-muted-foreground">
            Loading replies...
          </div>
        ) : (
          <MessageList
            conversationKey={threadConvId}
            messages={messages}
            currentUserId={profile?.userId || null}
            isGroupChat={true}
            hideReadReceipts={true}
            canDeleteAny={canManageMessages}
            nicknameMap={nicknameMap}
            spaceId={spaceId}
            isLoadingMore={isFetchingNextPage}
            hasMore={hasNextPage}
            onLoadMore={() => fetchNextPage()}
            onRetry={(msg) => sendMessage(msg.body, msg.replyToId || undefined)}
            onDelete={deleteMessage}
          />
        )}
      </div>

      <TypingIndicator conversationId={threadConvId} />

      {/* Composer or archived notice */}
      {isArchived ? (
        <div
          data-testid="thread-archived-banner"
          className="border-t bg-muted/40 px-3 py-2.5 flex items-center justify-between gap-2 text-xs text-muted-foreground"
        >
          <span className="flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5" /> This thread is archived.
          </span>
          {canToggleArchive && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 text-xs"
              onClick={handleToggleArchive}
              disabled={archiving}
            >
              Unarchive
            </Button>
          )}
        </div>
      ) : canSendMessages ? (
        <MessageComposer
          conversationId={threadConvId}
          spaceId={spaceId}
          onSend={(text, replyToId) => {
            if (slowModeSeconds > 0 && cooldownSeconds === 0) {
              setCooldownSeconds(slowModeSeconds);
            }
            sendMessage(text, replyToId);
          }}
          cooldownSeconds={cooldownSeconds}
          slowModeSeconds={slowModeSeconds}
          placeholder="Reply in thread..."
        />
      ) : (
        <div className="border-t bg-muted/40 px-3 py-2.5 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
          <Lock className="w-3.5 h-3.5" /> You cannot reply in this channel.
        </div>
      )}
    </aside>
  );
}
