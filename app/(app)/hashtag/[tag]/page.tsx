'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, Compass, Heart, Image as ImageIcon, MessageCircle } from 'lucide-react';
import { AppHeader } from '@/components/layout/app-header';
import { HashtagHeader } from '@/components/hashtag/hashtag-header';
import { PostCard } from '@/components/social/PostCard';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useHashtagPosts } from '@/hooks/usePosts';
import { hashtagsApi } from '@/lib/hashtags-api';
import { normalizeStorageUrl } from '@/lib/utils';
import type { HashtagFeedTab } from '@/lib/types';

export default function HashtagPage() {
  const params = useParams<{ tag: string }>();
  const rawTag = decodeURIComponent(params?.tag || '');
  const tag = rawTag.replace(/^#/, '').trim().toLowerCase();
  const [activeTab, setActiveTab] = React.useState<HashtagFeedTab>('top');
  const sentinelRef = React.useRef<HTMLDivElement>(null);

  const { data: summary, isLoading: summaryLoading } = useQuery({
    queryKey: ['hashtag-summary', tag],
    queryFn: () => hashtagsApi.getSummary(tag),
    enabled: Boolean(tag),
  });

  const {
    posts,
    postCount,
    isLoading: postsLoading,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useHashtagPosts(tag, activeTab);

  React.useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasNextPage || isFetchingNextPage) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void fetchNextPage();
        }
      },
      { rootMargin: '600px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const isBanned = Boolean(summary?.banned);
  const isLoading = summaryLoading || (!isBanned && postsLoading);
  const mediaPosts = React.useMemo(
    () => posts.filter((p) => Boolean(p.imageUrl)),
    [posts]
  );

  return (
    <div>
      <AppHeader
        title={`#${tag}`}
        leading={
          <Link
            href="/explore"
            aria-label="Back to Explore"
            className="inline-flex items-center justify-center w-8 h-8 rounded-full hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
        }
      />

      <div className="max-w-2xl mx-auto px-4 md:px-6 py-6 space-y-6">
        <HashtagHeader
          tag={tag}
          postCount={summary?.postCount ?? postCount}
          followerCount={summary?.followerCount ?? 0}
          followedByViewer={summary?.followedByViewer ?? false}
          banned={isBanned}
          reason={summary?.reason}
          isLoading={summaryLoading}
        />

        {!isBanned && (
          <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as HashtagFeedTab)}>
            <TabsList className="grid w-full grid-cols-3" data-testid="hashtag-tabs">
              <TabsTrigger value="top" data-testid="hashtag-tab-top">
                Top
              </TabsTrigger>
              <TabsTrigger value="recent" data-testid="hashtag-tab-recent">
                Recent
              </TabsTrigger>
              <TabsTrigger value="media" data-testid="hashtag-tab-media">
                Media
              </TabsTrigger>
            </TabsList>
          </Tabs>
        )}

        {isBanned ? (
          <div className="min-h-[300px] flex flex-col items-center justify-center text-center py-12 border rounded-xl bg-card text-muted-foreground space-y-2 px-4">
            <AlertTriangle className="w-12 h-12 text-destructive" />
            <h3 className="text-lg font-medium text-foreground">This hashtag is not available</h3>
            {summary?.reason && <p className="text-sm text-muted-foreground max-w-sm">{summary.reason}</p>}
          </div>
        ) : isLoading ? (
          activeTab === 'media' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <Skeleton key={i} className="aspect-square rounded-lg" />
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="p-4 border rounded-xl bg-card space-y-3">
                  <div className="flex items-center gap-3">
                    <Skeleton className="w-10 h-10 rounded-full" />
                    <div className="space-y-1.5 flex-1">
                      <Skeleton className="h-4 w-32" />
                      <Skeleton className="h-3 w-20" />
                    </div>
                  </div>
                  <Skeleton className="h-16 w-full" />
                </div>
              ))}
            </div>
          )
        ) : activeTab === 'media' ? (
          mediaPosts.length > 0 ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2" data-testid="hashtag-media-grid">
                {mediaPosts.map((post) => (
                  <Link
                    key={post.id}
                    href={`/posts/${post.id}`}
                    className="group relative aspect-square rounded-lg overflow-hidden border bg-muted"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={normalizeStorageUrl(post.imageUrl!)}
                      alt={post.body || `#${tag}`}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-4 text-white text-xs font-semibold">
                      <span className="inline-flex items-center gap-1">
                        <Heart className="w-4 h-4 fill-current" /> {post.likeCount}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MessageCircle className="w-4 h-4 fill-current" /> {post.commentCount}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
              {hasNextPage && (
                <div ref={sentinelRef} className="pt-2 flex justify-center">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => fetchNextPage()}
                    disabled={isFetchingNextPage}
                  >
                    {isFetchingNextPage ? 'Loading...' : 'Load more'}
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <div className="min-h-[320px] flex flex-col items-center justify-center text-center py-12 border rounded-xl bg-card text-muted-foreground space-y-2 px-4">
              <ImageIcon className="w-12 h-12 text-muted-foreground" />
              <h3 className="text-lg font-medium text-foreground">No media posts for #{tag}</h3>
              <p className="text-sm text-muted-foreground max-w-sm">
                Posts with images tagged #{tag} will appear in this grid.
              </p>
            </div>
          )
        ) : posts.length > 0 ? (
          <div className="space-y-4" data-testid="hashtag-posts-list">
            {posts.map((post) => (
              <PostCard key={post.id} post={post} impressionSource="hashtag" />
            ))}

            {hasNextPage && (
              <div ref={sentinelRef} className="pt-2 flex justify-center">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => fetchNextPage()}
                  disabled={isFetchingNextPage}
                >
                  {isFetchingNextPage ? 'Loading...' : 'Load more'}
                </Button>
              </div>
            )}
          </div>
        ) : (
          <div className="min-h-[320px] flex flex-col items-center justify-center text-center py-12 border rounded-xl bg-card text-muted-foreground space-y-2 px-4">
            <Compass className="w-12 h-12 text-muted-foreground" />
            <h3 className="text-lg font-medium text-foreground">No posts for #{tag} yet</h3>
            <p className="text-sm text-muted-foreground max-w-sm">
              Use #{tag} in a post to start the conversation.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
