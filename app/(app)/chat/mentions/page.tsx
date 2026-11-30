'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { formatDistanceToNow } from 'date-fns';
import { AtSign, Loader2, MessageSquare } from 'lucide-react';
import { chatApi } from '@/lib/chat-api';
import type { MentionItem } from '@/lib/chat-types';
import { useChatStore } from '@/lib/chat-store';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { VerifiedBadge } from '@/components/social/verified-badge';
import { Button } from '@/components/ui/button';

const LAST_VISIT_KEY = 'nebron_mentions_last_visit';

export default function ChatMentionsPage() {
  const [items, setItems] = useState<MentionItem[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const setUnreadMentionsCount = useChatStore((s) => s.setUnreadMentionsCount);
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(LAST_VISIT_KEY, new Date().toISOString());
    } catch {
      // Ignore storage errors
    }
    setUnreadMentionsCount(0);
  }, [setUnreadMentionsCount]);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    try {
      const res = await chatApi.listMentions({ limit: 20 });
      setItems(res.data || []);
      setHasMore(Boolean(res.hasMore));
    } catch {
      setItems([]);
      setHasMore(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  const loadMore = useCallback(async () => {
    if (loadingMore || !hasMore || items.length === 0) return;
    setLoadingMore(true);
    try {
      const last = items[items.length - 1];
      const res = await chatApi.listMentions({ limit: 20, before: last.createdAt });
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
          loadMore();
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loadMore]);

  return (
    <div className="max-w-3xl mx-auto px-4 py-6">
      <div className="flex items-center gap-2.5 mb-6">
        <div className="h-9 w-9 rounded-full bg-primary/10 text-primary flex items-center justify-center">
          <AtSign className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Mentions</h1>
          <p className="text-sm text-muted-foreground">
            Messages where you were mentioned across chats
          </p>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin mr-2" />
          <span>Loading mentions...</span>
        </div>
      ) : items.length === 0 ? (
        <div className="border rounded-xl p-10 text-center bg-card">
          <AtSign className="h-10 w-10 mx-auto text-muted-foreground/60 mb-3" />
          <p className="text-base font-medium">You haven&apos;t been mentioned yet</p>
          <p className="text-sm text-muted-foreground mt-1">
            When someone types @your_username in a conversation, it will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {items.map((item) => {
            const convTitle =
              item.conversationPreview.name ||
              item.conversationPreview.peerName ||
              'Conversation';
            const senderDisplay = item.sender.name || item.sender.username;
            const timeAgo = formatDistanceToNow(new Date(item.createdAt), { addSuffix: true });

            return (
              <Link
                key={`${item.conversationId}-${item.messageId}`}
                href={`/chat/${item.conversationId}#${item.messageId}`}
                className="flex items-start gap-3 p-3.5 rounded-xl border bg-card hover:bg-accent/40 transition-colors"
              >
                <Avatar className="h-10 w-10 shrink-0">
                  <AvatarImage src={item.sender.avatarUrl || undefined} alt={item.sender.username} />
                  <AvatarFallback>
                    {senderDisplay.slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>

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
                    <MessageSquare className="h-3.5 w-3.5" />
                    <span className="truncate">{convTitle}</span>
                  </div>
                </div>
              </Link>
            );
          })}

          <div ref={sentinelRef} className="h-4" />

          {hasMore && (
            <div className="flex justify-center pt-2">
              <Button variant="outline" size="sm" onClick={loadMore} disabled={loadingMore}>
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
