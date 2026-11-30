'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, Compass, Loader2 } from 'lucide-react';
import { AppHeader } from '@/components/layout/app-header';
import { HashtagHeader } from '@/components/hashtag/hashtag-header';
import { PostCard } from '@/components/social/PostCard';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useHashtagPosts } from '@/hooks/usePosts';
import { hashtagsApi } from '@/lib/hashtags-api';

export default function HashtagPage() {
  const params = useParams<{ tag: string }>();
  const rawTag = decodeURIComponent(params?.tag || '');
  const tag = rawTag.replace(/^#/, '').trim().toLowerCase();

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
  } = useHashtagPosts(tag);

  const isBanned = Boolean(summary?.banned);
  const isLoading = summaryLoading || (!isBanned && postsLoading);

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

      <div className="max-w-2xl mx-auto px-4 py-6 space-y-6">
        <HashtagHeader
          tag={tag}
          postCount={summary?.postCount ?? postCount}
          followerCount={summary?.followerCount ?? 0}
          followedByViewer={summary?.followedByViewer ?? false}
          banned={isBanned}
          reason={summary?.reason}
          isLoading={summaryLoading}
        />

        {isBanned ? (
          <div className="text-center py-12 border rounded-xl bg-card text-muted-foreground space-y-2 px-4">
            <AlertTriangle className="w-8 h-8 mx-auto text-destructive" />
            <h3 className="text-sm font-semibold text-foreground">This hashtag is not available</h3>
            {summary?.reason && <p className="text-xs text-muted-foreground">{summary.reason}</p>}
          </div>
        ) : isLoading ? (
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
        ) : posts.length > 0 ? (
          <div className="space-y-4" data-testid="hashtag-posts-list">
            {posts.map((post) => (
              <PostCard key={post.id} post={post} impressionSource="hashtag" />
            ))}

            {hasNextPage && (
              <div className="pt-2 flex justify-center">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => fetchNextPage()}
                  disabled={isFetchingNextPage}
                  className="gap-2"
                >
                  {isFetchingNextPage && <Loader2 className="w-4 h-4 animate-spin" />}
                  Load more
                </Button>
              </div>
            )}
          </div>
        ) : (
          <div className="text-center py-12 border rounded-xl bg-card text-muted-foreground">
            <Compass className="w-8 h-8 mx-auto mb-2 opacity-40" />
            <h3 className="text-sm font-semibold text-foreground">No posts for #{tag} yet</h3>
            <p className="text-xs text-muted-foreground mt-1">
              Use #{tag} in a post to start the conversation.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
