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
import { cn } from '@/lib/utils';

import { Wallpaper } from './thread-tools';
import { WindowedGroup } from './windowed-group';

const positions = new Map<string, number>();

interface MessageListProps {
  messages: ChatMessage[];
  currentUserId: string | null;
  conversationKey?: string | null;
  layout?: 'bubble' | 'channel';
  emptyState?: React.ReactNode;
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
  conversationKey,
  layout = 'bubble',
  emptyState,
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
  const contentRef = useRef<HTMLDivElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const unreadRef = useRef<HTMLDivElement>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [unreadWhileScrolled, setUnreadWhileScrolled] = useState(0);
  const prevMessagesLengthRef = useRef(0);
  const prevLastMessageIdRef = useRef<string | null>(null);
  const previousScrollHeightRef = useRef<number>(0);
  const shouldStickToBottomRef = useRef(true);
  const didInitialScrollForKeyRef = useRef<string | null>(null);
  const activeKey = conversationKey || messages[0]?.conversationId || '__default__';

  // Determine initial first unread message ID cleanly once per conversation
  const unreadBoundaryIdRef = useRef<string | null>(null);
  const unreadBoundaryKeyRef = useRef<string | null>(null);
  if (unreadBoundaryKeyRef.current !== activeKey) {
    unreadBoundaryKeyRef.current = activeKey;
    unreadBoundaryIdRef.current = null;
    didInitialScrollForKeyRef.current = null;
    shouldStickToBottomRef.current = true;
    prevMessagesLengthRef.current = 0;
    prevLastMessageIdRef.current = null;
    previousScrollHeightRef.current = 0;
  }
  if (!unreadBoundaryIdRef.current && initialUnreadCount > 0 && messages.length > 0) {
    const startIdx = Math.max(0, messages.length - initialUnreadCount);
    const candidate = messages[startIdx];
    if (candidate?.id && candidate.senderId !== currentUserId) {
      unreadBoundaryIdRef.current = candidate.id;
    }
  }

  // Group messages by Day and consecutive sender (< 5 min)
  const unreadBoundaryId = unreadBoundaryIdRef.current;
  const clusters = React.useMemo(() => {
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
        !insertedUnread && unreadBoundaryId && msg.id === unreadBoundaryId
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
        currentCluster.messages.length < 20 &&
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
    return clusters;
  }, [messages, currentUserId, unreadBoundaryId]);

  // Scroll to bottom helper
  const scrollToBottom = React.useCallback((behavior: ScrollBehavior = 'smooth') => {
    const container = containerRef.current;
    shouldStickToBottomRef.current = true;
    setShowScrollBottom(false);
    setUnreadWhileScrolled(0);
    if (!container) return;
    if (behavior === 'auto') {
      container.scrollTop = container.scrollHeight;
    } else {
      container.scrollTo({ top: container.scrollHeight, behavior });
    }
  }, []);

  // Reset UI badges when switching conversations
  useEffect(() => {
    setShowScrollBottom(false);
    setUnreadWhileScrolled(0);
  }, [activeKey]);

  // Initial scroll: always start from the bottom (or unread divider) as soon as messages arrive
  useLayoutEffect(() => {
    if (messages.length === 0) return;
    if (didInitialScrollForKeyRef.current === activeKey) return;
    didInitialScrollForKeyRef.current = activeKey;

    const saved = positions.get(activeKey);
    if (saved !== undefined && containerRef.current) {
      shouldStickToBottomRef.current = false;
      containerRef.current.scrollTop = saved;
      setShowScrollBottom(true);
    } else if (unreadRef.current && initialUnreadCount > 0 && containerRef.current &&
               containerRef.current.scrollHeight > containerRef.current.clientHeight) {
      shouldStickToBottomRef.current = false;
      unreadRef.current.scrollIntoView({ behavior: 'auto', block: 'center' });
      setShowScrollBottom(true);
    } else {
      scrollToBottom('auto');
      // Second frame safety pin in case layout/fonts settle right after paint
      requestAnimationFrame(() => {
        if (shouldStickToBottomRef.current && containerRef.current) {
          containerRef.current.scrollTop = containerRef.current.scrollHeight;
        }
      });
    }

    prevMessagesLengthRef.current = messages.length;
    prevLastMessageIdRef.current = messages[messages.length - 1]?.id || null;
  }, [activeKey, messages, initialUnreadCount, scrollToBottom]);

  // Keep pinned to bottom when images/videos/embeds expand content height
  useEffect(() => {
    const content = contentRef.current;
    const container = containerRef.current;
    if (!content || !container || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (shouldStickToBottomRef.current && !previousScrollHeightRef.current) {
        container.scrollTop = container.scrollHeight;
      }
    });
    ro.observe(content);
    return () => ro.disconnect();
  }, [activeKey]);

  // The first socket event can render before history. When history fills in
  // above that row, pin before paint so virtualization measures the latest rows.
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container || !shouldStickToBottomRef.current || previousScrollHeightRef.current) return;
    if (messages.length > prevMessagesLengthRef.current &&
        messages[messages.length - 1]?.id === prevLastMessageIdRef.current) {
      container.scrollTop = container.scrollHeight;
    }
  }, [messages]);

  // Handle new messages: always force-scroll to bottom when YOU send a message
  useEffect(() => {
    const container = containerRef.current;
    if (!container || messages.length === 0) {
      prevMessagesLengthRef.current = messages.length;
      prevLastMessageIdRef.current = null;
      return;
    }

    // Skip if initial scroll effect hasn't run for this conversation yet
    if (didInitialScrollForKeyRef.current !== activeKey) return;

    const latest = messages[messages.length - 1];
    const lastIdChanged = latest?.id && latest.id !== prevLastMessageIdRef.current;
    const grew = messages.length > prevMessagesLengthRef.current;

    if (grew && lastIdChanged && !previousScrollHeightRef.current) {
      const addedCount = Math.max(1, messages.length - prevMessagesLengthRef.current);
      const addedMessages = messages.slice(-addedCount);
      const isOwnSend = Boolean(
        currentUserId &&
          (latest.senderId === currentUserId ||
            addedMessages.some((m) => m.senderId === currentUserId && String(m.id).startsWith('temp-')))
      );

      if (isOwnSend || shouldStickToBottomRef.current) {
        requestAnimationFrame(() => scrollToBottom('smooth'));
        if (latest && latest.senderId !== currentUserId && onMarkRead) {
          onMarkRead(latest.id);
        }
      } else {
        const incomingOthers = addedMessages.filter(
          (m) => m.senderId !== currentUserId && m.kind !== 'system'
        ).length;
        if (incomingOthers > 0) {
          setShowScrollBottom(true);
          setUnreadWhileScrolled((prev) => prev + incomingOthers);
        }
      }
    }

    prevMessagesLengthRef.current = messages.length;
    prevLastMessageIdRef.current = latest?.id || null;
  }, [activeKey, messages, currentUserId, onMarkRead, scrollToBottom]);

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

    positions.delete(activeKey);
    if (distanceFromBottom > 160) {
      if (positions.size >= 100) positions.delete(positions.keys().next().value!);
      positions.set(activeKey, container.scrollTop);
      shouldStickToBottomRef.current = false;
      setShowScrollBottom(true);
    } else {
      shouldStickToBottomRef.current = true;
      setShowScrollBottom(false);
      setUnreadWhileScrolled(0);
    }

    // Scroll near top: load more
    if (container.scrollTop < 80 && hasMore && !isLoadingMore && onLoadMore) {
      previousScrollHeightRef.current = container.scrollHeight;
      onLoadMore();
    }
  }, [activeKey, hasMore, isLoadingMore, onLoadMore]);

  const handleScroll = React.useMemo(() => throttle16ms(handleScrollImpl), [handleScrollImpl]);

  useEffect(() => () => handleScroll.cancel(), [handleScroll]);

  const isChannelLayout = layout === 'channel';

  return (
    <div
      className={cn(
        'relative flex-1 overflow-hidden flex flex-col',
        isChannelLayout ? 'bg-background' : 'bg-background/50'
      )}
    >
      {!isChannelLayout && <Wallpaper id={activeKey} />}
      <div
        data-chat-scroll
        ref={containerRef}
        onScroll={handleScroll}
        className={cn(
          'flex-1 overflow-y-auto overscroll-contain select-text',
          isChannelLayout ? 'px-3 sm:px-6 py-4' : 'px-2 py-4'
        )}
      >
        <div
          ref={contentRef}
          className={cn(
            isChannelLayout ? 'w-full' : 'space-y-2',
            isChannelLayout && !messages.length && 'min-h-full flex flex-col items-center justify-center'
          )}
        >
        {messages.length === 0 && !hasMore && emptyState}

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
        {clusters.map((item, index) => {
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
          const group = (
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
          if (messages.length < 90) return group;
          return <WindowedGroup key={item.key} messages={item.group.messages} eager={index >= clusters.length - 12}>
            {group}
          </WindowedGroup>;
        })}

        <div ref={bottomRef} className="h-2" />
        </div>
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
