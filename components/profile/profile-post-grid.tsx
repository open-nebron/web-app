'use client';

import * as React from 'react';
import Link from 'next/link';
import { FileText, Grid3x3, Heart, LayoutList, MessageCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { OptimizedImage } from '@/components/ui/optimized-image';
import { Skeleton } from '@/components/ui/skeleton';
import { PostList } from '@/components/social/PostList';
import { normalizeStorageUrl } from '@/lib/utils';
import type { Post } from '@/lib/types';

interface ProfilePostGridProps {
  posts: Post[];
  isLoading: boolean;
  hasNextPage?: boolean;
  isFetchingNextPage?: boolean;
  fetchNextPage?: () => void;
  impressionSource?: 'profile' | 'feed' | 'explore' | 'hashtag';
  emptyMessage?: string;
  emptyDescription?: string;
}

export function ProfilePostGrid({
  posts,
  isLoading,
  hasNextPage,
  isFetchingNextPage,
  fetchNextPage,
  impressionSource = 'profile',
  emptyMessage = 'No posts yet',
  emptyDescription = 'Posts will appear here once published.',
}: ProfilePostGridProps) {
  const [viewMode, setViewMode] = React.useState<'grid' | 'list'>('grid');
  const sentinelRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasNextPage || isFetchingNextPage || !fetchNextPage || viewMode !== 'grid') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          fetchNextPage();
        }
      },
      { rootMargin: '600px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, viewMode]);

  if (isLoading) {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3" data-testid="profile-posts-skeleton">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
          <Skeleton key={i} className="aspect-square w-full rounded-lg" />
        ))}
      </div>
    );
  }

  if (posts.length === 0) {
    return (
      <div
        data-testid="profile-posts-empty"
        className="min-h-[190px] flex flex-col items-center justify-center text-center border border-dashed rounded-3xl bg-muted/10 px-4 py-8 space-y-2"
      >
        <FileText className="size-9 text-muted-foreground" />
        <p className="text-lg font-medium text-foreground">{emptyMessage}</p>
        <p className="text-sm text-muted-foreground max-w-sm text-center">{emptyDescription}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <div className="inline-flex items-center rounded-lg border bg-card p-0.5">
          <Button
            type="button"
            size="sm"
            variant={viewMode === 'grid' ? 'secondary' : 'ghost'}
            onClick={() => setViewMode('grid')}
            className="h-7 px-2.5 text-xs gap-1"
            aria-label="Grid view"
          >
            <Grid3x3 className="w-3.5 h-3.5" />
            Grid
          </Button>
          <Button
            type="button"
            size="sm"
            variant={viewMode === 'list' ? 'secondary' : 'ghost'}
            onClick={() => setViewMode('list')}
            className="h-7 px-2.5 text-xs gap-1"
            aria-label="List view"
          >
            <LayoutList className="w-3.5 h-3.5" />
            Feed
          </Button>
        </div>
      </div>

      {viewMode === 'list' ? (
        <PostList
          posts={posts}
          isLoading={isLoading}
          hasNextPage={hasNextPage}
          isFetchingNextPage={isFetchingNextPage}
          fetchNextPage={fetchNextPage}
          impressionSource={impressionSource}
          emptyMessage={emptyMessage}
          emptyDescription={emptyDescription}
        />
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3" data-testid="profile-post-grid">
            {posts.map((post) => (
              <Link
                key={post.id}
                href={`/posts/${post.id}`}
                data-testid={`profile-post-tile-${post.id}`}
                className="group relative aspect-square rounded-2xl overflow-hidden border bg-card hover:border-primary/50 transition-colors"
              >
                {post.imageUrl ? (
                  <OptimizedImage
                    src={normalizeStorageUrl(post.imageUrl)}
                    alt={post.body || 'Post media'}
                    fill
                    sizes="(max-width: 768px) 33vw, 280px"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                  />
                ) : (
                  <div className="w-full h-full p-3 sm:p-5 flex flex-col justify-between bg-muted/30 text-left">
                    <p className="text-sm sm:text-base break-words text-foreground/90 line-clamp-4 sm:line-clamp-5 leading-snug">
                      {post.body}
                    </p>
                    <span className="text-[10px] text-muted-foreground hidden sm:inline">
                      @{post.author.username}
                    </span>
                  </div>
                )}

                {/* Hover engagement preview overlay */}
                <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center p-2 text-white text-xs text-center gap-2">
                  {post.imageUrl && post.body && (
                    <p className="hidden sm:line-clamp-2 text-[11px] text-white/90 px-1">
                      {post.body}
                    </p>
                  )}
                  <div className="flex items-center gap-3 font-semibold">
                    <span className="inline-flex items-center gap-1">
                      <Heart className="w-3.5 h-3.5 fill-current" /> {post.likeCount}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MessageCircle className="w-3.5 h-3.5 fill-current" /> {post.commentCount}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>

          {hasNextPage && (
            <div ref={sentinelRef} className="pt-2 flex justify-center">
              {isFetchingNextPage ? (
                <div className="flex items-center gap-1.5 py-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/60 animate-bounce" />
                  <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/60 animate-bounce [animation-delay:150ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/60 animate-bounce [animation-delay:300ms]" />
                </div>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fetchNextPage?.()}
                >
                  Load more
                </Button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
