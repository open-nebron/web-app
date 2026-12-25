'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { formatDistanceToNow } from 'date-fns';
import { AtSign, CheckCheck, Hash, Loader2 } from 'lucide-react';
import { chatApi } from '@/lib/chat-api';
import type { MentionItem } from '@/lib/chat-types';
import { useChatStore } from '@/lib/chat-store';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { VerifiedBadge } from '@/components/social/verified-badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';

export default function ChatMentionsPage() {
  const [items, setItems] = useState<MentionItem[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [markingAll, setMarkingAll] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const setUnreadMentionsCount = useChatStore((s) => s.setUnreadMentionsCount);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await chatApi.listMentions({ limit: 30 });
      const data = res.data || [];
      setItems(data);
      setHasMore(Boolean(res.hasMore));
      const unread =
        typeof res.unreadCount === 'number'
          ? res.unreadCount
          : data.filter((m) => !m.isRead).length;
      setUnreadMentionsCount(unread);
    } catch (err: unknown) {
      setItems([]);
      setHasMore(false);
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load mentions');
    } finally {
      setLoading(false);
    }
  }, [setUnreadMentionsCount]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  const handleMarkAllRead = async () => {
    if (markingAll) return;
    setMarkingAll(true);
    try {
      await chatApi.markMentionsRead();
      setItems((prev) => prev.map((m) => ({ ...m, isRead: true })));
      setUnreadMentionsCount(0);
    } catch {
      // Ignore error
    } finally {
      setMarkingAll(false);
    }
  };

  const handleItemClick = (item: MentionItem) => {
    if (!item.isRead) {
      setItems((prev) =>
        prev.map((m) =>
          m.conversationId === item.conversationId && m.messageId === item.messageId
            ? { ...m, isRead: true }
            : m
        )
      );
      setUnreadMentionsCount(
        Math.max(0, items.filter((m) => !m.isRead).length - 1)
      );
      void chatApi
        .markMentionsRead({
          conversationId: item.conversationId,
          messageId: item.messageId,
        })
        .catch(() => undefined);
    }
  };

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore || items.length === 0) return;
    setLoadingMore(true);
    try {
      const last = items[items.length - 1];
      const res = await chatApi.listMentions({ limit: 30, before: last.createdAt });
      setItems((prev) => [...prev, ...(res.data || [])]);
      setHasMore(Boolean(res.hasMore));
    } catch {
      // Ignore load-more error
    } finally {
      setLoadingMore(false);
    }
  }, [loadingMore, hasMore, items]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void loadMore();
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loadMore]);

  const unreadCount = items.filter((m) => !m.isRead).length;

  return (
    <div className="max-w-3xl mx-auto px-4 md:px-6 py-6 space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-full bg-primary/10 text-primary flex items-center justify-center">
            <AtSign className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Space Mentions</h1>
            <p className="text-sm text-muted-foreground">
              Mentions from Spaces — reading in a Space also clears them here
            </p>
          </div>
        </div>

        {unreadCount > 0 && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => void handleMarkAllRead()}
            disabled={markingAll}
            className="shrink-0"
          >
            {markingAll ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
            ) : (
              <CheckCheck className="h-3.5 w-3.5 mr-1.5" />
            )}
            Mark all read
          </Button>
        )}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex items-start gap-3 p-4 rounded-xl bg-[#1a1a1c]">
              <Skeleton className="h-10 w-10 rounded-full shrink-0" />
              <div className="flex-1 space-y-2">
                <Skeleton className="h-4 w-40" />
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-24" />
              </div>
            </div>
          ))}
        </div>
      ) : errorMsg ? (
        <div className="min-h-[400px] flex flex-col items-center justify-center text-center rounded-xl bg-[#1a1a1c] p-6 space-y-3">
          <p className="text-sm text-destructive">{errorMsg}</p>
          <Button variant="outline" size="sm" onClick={() => void loadInitial()}>
            Retry
          </Button>
        </div>
      ) : items.length === 0 ? (
        <div className="min-h-[400px] rounded-xl p-8 flex flex-col items-center justify-center text-center bg-[#1a1a1c] space-y-2">
          <AtSign className="h-12 w-12 text-muted-foreground mb-1" />
          <p className="text-lg font-medium">No Space mentions yet</p>
          <p className="text-sm text-muted-foreground max-w-sm text-center">
            When someone @mentions you or tags @everyone in a Space channel, it will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {items.map((item) => {
            const convTitle = item.conversationPreview.name || 'Space channel';
            const senderDisplay = item.sender.name || item.sender.username;
            const timeAgo = formatDistanceToNow(new Date(item.createdAt), { addSuffix: true });
            const href =
              item.spaceId && (item.channelId || item.conversationId)
                ? `/spaces/${item.spaceId}/channels/${item.channelId || item.conversationId}?messageId=${item.messageId}`
                : `/chat/${item.conversationId}#${item.messageId}`;

            return (
              <Link
                key={`${item.conversationId}-${item.messageId}`}
                href={href}
                onClick={() => handleItemClick(item)}
                className={`flex items-start gap-3 p-3.5 rounded-2xl transition-colors ${
                  item.isRead
                    ? 'bg-[#1a1a1c]/60 hover:bg-[#1a1a1c]'
                    : 'bg-[#1f1f24] hover:bg-[#25252b] ring-1 ring-primary/35'
                }`}
              >
                <div className="relative shrink-0">
                  <Avatar className="h-10 w-10">
                    <AvatarImage src={item.sender.avatarUrl || undefined} alt={item.sender.username} />
                    <AvatarFallback>
                      {senderDisplay.slice(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  {!item.isRead && (
                    <span className="absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full bg-primary ring-2 ring-[#1f1f24]" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1 min-w-0">
                      <span className="font-semibold text-sm truncate">{senderDisplay}</span>
                      <VerifiedBadge verified={item.sender.verified} size="sm" />
                      <span className="text-xs text-muted-foreground truncate">
                        @{item.sender.username}
                      </span>
                    </div>
                    <span className="text-xs text-muted-foreground shrink-0">{timeAgo}</span>
                  </div>

                  <p className="text-sm text-foreground mt-1 line-clamp-2 break-words">
                    {item.body}
                  </p>

                  <div className="flex items-center gap-1.5 mt-1.5 text-xs text-muted-foreground">
                    <Hash className="h-3.5 w-3.5" />
                    <span className="truncate">{convTitle.replace(/^#/, '')}</span>
                  </div>
                </div>
              </Link>
            );
          })}

          <div ref={sentinelRef} className="h-4" />

          {hasMore && (
            <div className="flex justify-center pt-2">
              <Button variant="outline" size="sm" onClick={() => void loadMore()} disabled={loadingMore}>
                {loadingMore && <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />}
                Load more
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
