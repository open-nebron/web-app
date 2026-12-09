'use client';

import React, { useRef, useEffect, useState, useLayoutEffect } from 'react';
import type { ChatMessage } from '@/lib/chat-types';
import { MessageGroup } from './message-group';
import { DayDivider } from './day-divider';
import { UnreadDivider } from './unread-divider';
import { NewMessageButton } from './new-message-button';
import { Skeleton } from '@/components/ui/skeleton';
import { throttle16ms } from '@/lib/performance';
import { isSameDay } from 'date-fns';
import { Hash } from 'lucide-react';
import { cn } from '@/lib/utils';

interface MessageListProps {
  messages: ChatMessage[];
  currentUserId: string | null;
  layout?: 'bubble' | 'channel';
  channelName?: string;
  channelTopic?: string | null;
  isGroupChat?: boolean;
  canDeleteAny?: boolean;
  hideReadReceipts?: boolean;
  initialUnreadCount?: number;
  searchQuery?: string;
  nicknameMap?: Record<string, string>;
  customEmojis?: Record<string, string>;
  spaceId?: string | null;
  canPin?: boolean;
  onPinToggle?: (message: ChatMessage) => void;
  canOpenThread?: boolean;
  onOpenThread?: (message: ChatMessage) => void;
  isEncrypted?: boolean;
  isLoadingMore?: boolean;
  hasMore?: boolean;
  onLoadMore?: () => void;
  onRetry?: (message: ChatMessage) => void;
  onMarkRead?: (messageId: string) => void;
  onDelete?: (messageId: string) => Promise<void> | void;
}

interface ClusteredGroup {
  date: Date;
  senderId: string;
  isSelf: boolean;
  messages: ChatMessage[];
}

export function MessageList({
  messages,
  currentUserId,
  layout = 'bubble',
  channelName,
  channelTopic,
  isGroupChat = false,
  canDeleteAny = false,
  hideReadReceipts = false,
  initialUnreadCount = 0,
  searchQuery,
  nicknameMap,
  customEmojis,
  spaceId,
  canPin = false,
  onPinToggle,
  canOpenThread = false,
  onOpenThread,
  isEncrypted = false,
  isLoadingMore = false,
  hasMore = false,
  onLoadMore,
  onRetry,
  onMarkRead,
  onDelete,
}: MessageListProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const unreadRef = useRef<HTMLDivElement>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [unreadWhileScrolled, setUnreadWhileScrolled] = useState(0);
  const prevMessagesLengthRef = useRef(messages.length);
  const previousScrollHeightRef = useRef<number>(0);

  // Determine initial first unread message ID cleanly once on mount/messages ready
  const unreadBoundaryIdRef = useRef<string | null>(null);
  if (!unreadBoundaryIdRef.current && initialUnreadCount > 0 && messages.length > 0) {
    const startIdx = Math.max(0, messages.length - initialUnreadCount);
    const candidate = messages[startIdx];
    if (candidate?.id && candidate.senderId !== currentUserId) {
      unreadBoundaryIdRef.current = candidate.id;
    }
  }

  // Group messages by Day and consecutive sender (< 5 min)
  const clusters: Array<
    | { type: 'day'; date: Date; key: string }
    | { type: 'unread'; key: string }
    | { type: 'group'; group: ClusteredGroup; key: string }
  > = [];

  let currentCluster: ClusteredGroup | null = null;
  let lastDate: Date | null = null;
  let insertedUnread = false;

  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];
    const msgDate = new Date(msg.createdAt);
    const isSelf = Boolean(currentUserId && msg.senderId === currentUserId);
    const isUnreadBoundary = Boolean(
      !insertedUnread && unreadBoundaryIdRef.current && msg.id === unreadBoundaryIdRef.current
    );

    // Check if new day
    if (!lastDate || !isSameDay(lastDate, msgDate)) {
      if (currentCluster) {
        clusters.push({
          type: 'group',
          group: currentCluster,
          key: `group-${currentCluster.messages[0].id || i}`,
        });
        currentCluster = null;
      }
      clusters.push({
        type: 'day',
        date: msgDate,
        key: `day-${msgDate.toISOString()}`,
      });
      lastDate = msgDate;
    }

    if (isUnreadBoundary) {
      if (currentCluster) {
        clusters.push({
          type: 'group',
          group: currentCluster,
          key: `group-${currentCluster.messages[0].id || i}`,
        });
        currentCluster = null;
      }
      clusters.push({ type: 'unread', key: `unread-${msg.id}` });
      insertedUnread = true;
    }

    // Check if continuing same group: same non-system sender and within 5 min
    const prevKind = currentCluster?.messages[0]?.kind;
    const canGroup =
      currentCluster &&
      msg.kind !== 'system' &&
      prevKind !== 'system' &&
      currentCluster.senderId === msg.senderId &&
      Math.abs(
        msgDate.getTime() -
          new Date(
            currentCluster.messages[currentCluster.messages.length - 1].createdAt
          ).getTime()
      ) <
        5 * 60 * 1000;

    if (canGroup && currentCluster) {
      currentCluster.messages.push(msg);
    } else {
      if (currentCluster) {
        clusters.push({
          type: 'group',
          group: currentCluster,
          key: `group-${currentCluster.messages[0].id || i}`,
        });
      }
      currentCluster = {
        date: msgDate,
        senderId: msg.senderId,
        isSelf,
        messages: [msg],
      };
    }
  }

  if (currentCluster) {
    clusters.push({
      type: 'group',
      group: currentCluster,
      key: `group-${currentCluster.messages[0].id || 'last'}`,
    });
  }

  // Scroll to bottom helper
  const scrollToBottom = (behavior: ScrollBehavior = 'smooth') => {
    bottomRef.current?.scrollIntoView({ behavior });
    setShowScrollBottom(false);
    setUnreadWhileScrolled(0);
  };

  // Initial scroll to unread divider or bottom on mount
  useEffect(() => {
    if (unreadRef.current) {
      unreadRef.current.scrollIntoView({ behavior: 'auto', block: 'center' });
    } else {
      bottomRef.current?.scrollIntoView({ behavior: 'auto' });
    }
  }, []);

  // Handle new incoming messages
  useEffect(() => {
    if (messages.length > prevMessagesLengthRef.current) {
      const container = containerRef.current;
      if (!container) return;

      const isNearBottom =
        container.scrollHeight - container.scrollTop - container.clientHeight < 200;

      if (isNearBottom) {
        scrollToBottom('smooth');
        const latest = messages[messages.length - 1];
        if (latest && latest.senderId !== currentUserId && onMarkRead) {
          onMarkRead(latest.id);
        }
      } else {
        setShowScrollBottom(true);
        setUnreadWhileScrolled((prev) => prev + 1);
      }
    }
    prevMessagesLengthRef.current = messages.length;
  }, [messages, currentUserId, onMarkRead]);

  // Maintain scroll position when older messages load at top
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container || !previousScrollHeightRef.current) return;

    if (container.scrollHeight > previousScrollHeightRef.current) {
      const heightDiff = container.scrollHeight - previousScrollHeightRef.current;
      container.scrollTop += heightDiff;
    }
    previousScrollHeightRef.current = 0;
  }, [messages.length]);

  // Handle scroll events (fetch older messages and update scroll button), throttled to 16ms
  const handleScrollImpl = React.useCallback(() => {
    const container = containerRef.current;
    if (!container) return;

    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;

    if (distanceFromBottom > 200) {
      setShowScrollBottom(true);
    } else {
      setShowScrollBottom(false);
      setUnreadWhileScrolled(0);
    }

    // Scroll near top: load more
    if (container.scrollTop < 80 && hasMore && !isLoadingMore && onLoadMore) {
      previousScrollHeightRef.current = container.scrollHeight;
      onLoadMore();
    }
  }, [hasMore, isLoadingMore, onLoadMore]);

  const handleScroll = React.useMemo(() => throttle16ms(handleScrollImpl), [handleScrollImpl]);

  useEffect(() => () => handleScroll.cancel(), [handleScroll]);

  const isChannelLayout = layout === 'channel';

  return (
    <div
      className={cn(
        'relative flex-1 overflow-hidden flex flex-col',
        isChannelLayout ? 'bg-white dark:bg-zinc-900' : 'bg-background/50'
      )}
    >
      <div
        ref={containerRef}
        onScroll={handleScroll}
        className={cn(
          'flex-1 overflow-y-auto select-text',
          isChannelLayout ? 'px-0 py-4 space-y-0' : 'px-2 py-4 space-y-2'
        )}
      >
        {/* Channel Welcome State */}
        {isChannelLayout && channelName && !hasMore && (
          <div
            data-testid="channel-welcome-header"
            className="px-4 pt-4 pb-4 mb-2 border-b border-border/80 dark:border-zinc-800"
          >
            <div className="w-16 h-16 rounded-full bg-zinc-200 dark:bg-zinc-800 flex items-center justify-center mb-3">
              <Hash className="w-9 h-9 text-zinc-700 dark:text-zinc-200" />
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-foreground">
              Welcome to #{channelName}!
            </h2>
            <p className="text-sm text-muted-foreground dark:text-zinc-400 mt-1">
              {channelTopic?.trim() || `This is the start of the #${channelName} channel.`}
            </p>
          </div>
        )}

        {/* Loading older indicator */}
        {isLoadingMore && (
          <div className="space-y-2 px-4 py-2">
            <div className="flex items-center justify-center gap-1.5 py-1">
              <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/60 animate-bounce" />
              <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/60 animate-bounce [animation-delay:150ms]" />
              <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/60 animate-bounce [animation-delay:300ms]" />
            </div>
            <div className="flex items-end gap-2">
              <Skeleton className="w-7 h-7 rounded-full shrink-0" />
              <Skeleton className="h-8 w-44 rounded-xl" />
            </div>
          </div>
        )}

        {/* Message clusters */}
        {clusters.map((item) => {
          if (item.type === 'day') {
            return <DayDivider key={item.key} date={item.date} />;
          }
          if (item.type === 'unread') {
            return (
              <div key={item.key} ref={unreadRef}>
                <UnreadDivider />
              </div>
            );
          }
          return (
            <MessageGroup
              key={item.key}
              messages={item.group.messages}
              isSelf={item.group.isSelf}
              layout={layout}
              isGroupChat={isGroupChat}
              canDeleteAny={canDeleteAny}
              hideReadReceipts={isGroupChat || hideReadReceipts}
              nicknameMap={nicknameMap}
              customEmojis={customEmojis}
              spaceId={spaceId}
              canPin={canPin}
              onPinToggle={onPinToggle}
              canOpenThread={canOpenThread}
              onOpenThread={onOpenThread}
              isEncrypted={isEncrypted}
              searchQuery={searchQuery}
              onRetry={onRetry}
              onDelete={onDelete}
            />
          );
        })}

        <div ref={bottomRef} className="h-2" />
      </div>

      {/* Floating scroll to bottom button */}
      {showScrollBottom && (
        <NewMessageButton
          onClick={() => scrollToBottom('smooth')}
          unreadCount={unreadWhileScrolled}
        />
      )}
    </div>
  );
}
