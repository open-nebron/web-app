'use client';

import * as React from 'react';
import { PostCard } from './PostCard';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import type { AnalyticsSource, Post } from '@/lib/types';
import { CheckCircle2, MessageSquareOff, RefreshCw } from 'lucide-react';

interface PostListProps {
  posts: Post[];
  isLoading?: boolean;
  hasNextPage?: boolean;
  isFetchingNextPage?: boolean;
  isFetchNextPageError?: boolean;
  fetchNextPage?: () => void;
  emptyMessage?: string;
  emptyDescription?: string;
  impressionSource?: AnalyticsSource;
  focusedIndex?: number;
  variant?: 'card' | 'timeline';
  className?: string;
}

export function PostList({
  posts,
  isLoading = false,
  hasNextPage = false,
  isFetchingNextPage = false,
  isFetchNextPageError = false,
  fetchNextPage,
  emptyMessage = 'No posts yet',
  emptyDescription = 'Posts will appear here once published.',
  impressionSource = 'feed',
  focusedIndex = -1,
  variant = 'card',
  className,
}: PostListProps) {
  const sentinelRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasNextPage || isFetchingNextPage || isFetchNextPageError || !fetchNextPage) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          fetchNextPage();
        }
      },
      { rootMargin: '800px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage]);

  if (isLoading) {
    return (
      <div className="space-y-4">
        {[1, 2, 3].map((i) => (
          <div key={i} className="space-y-1.5">
            <div className="px-1">
              <Skeleton className="h-5 w-40 rounded-full" />
            </div>
            <div className="p-4 border rounded-xl bg-card space-y-3 min-h-[168px]">
              <div className="flex items-center gap-3">
                <Skeleton className="w-10 h-10 rounded-full shrink-0" />
                <div className="space-y-1.5 flex-1">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-20" />
                </div>
              </div>
              <Skeleton className="h-16 w-full" />
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (posts.length === 0) {
    return (
      <div className="min-h-[320px] flex flex-col items-center justify-center p-8 text-center border rounded-xl bg-card space-y-2 my-4">
        <MessageSquareOff className="w-12 h-12 text-muted-foreground mb-1" />
        <h3 className="text-lg font-medium text-foreground">{emptyMessage}</h3>
        <p className="text-sm text-muted-foreground max-w-sm text-center">{emptyDescription}</p>
      </div>
    );
  }

  return (
    <div className={className}>
      <div
        className={
          variant === 'timeline'
            ? 'divide-y divide-[color:var(--home-hairline)]'
            : 'space-y-4'
        }
      >
        {posts.map((post, idx) => (
          <PostCard
            key={post.id}
            post={post}
            impressionSource={impressionSource}
            isFocused={focusedIndex === idx}
            variant={variant}
          />
        ))}
      </div>

      {/* IntersectionObserver sentinel 800px ahead of bottom */}
      <div ref={sentinelRef} className="h-1" aria-hidden="true" />

      {isFetchingNextPage && (
        <div
          className="flex items-center justify-center gap-2 py-6 text-xs text-muted-foreground"
          aria-label="Loading more posts"
          data-testid="feed-loading-dots"
        >
          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          <span>Loading more posts</span>
        </div>
      )}

      {isFetchNextPageError && hasNextPage && !isFetchingNextPage && (
        <div
          data-testid="feed-next-page-error"
          className="mt-4 flex items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3 text-sm"
        >
          <span className="text-muted-foreground">Could not load more posts</span>
          <Button variant="outline" size="sm" onClick={() => fetchNextPage?.()} className="gap-1.5">
            <RefreshCw className="w-3.5 h-3.5" />
            Retry
          </Button>
        </div>
      )}

      {!hasNextPage && posts.length > 0 && (
        <div
          data-testid="feed-end-banner"
          className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground"
        >
          <CheckCircle2 className="w-4 h-4 text-muted-foreground/70" />
          <span>You&apos;re all caught up</span>
        </div>
      )}
    </div>
  );
}
