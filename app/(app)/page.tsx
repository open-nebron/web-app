'use client';

import * as React from 'react';
import Link from 'next/link';
import { useFeed } from '@/hooks/useFeed';
import {
  useRecommendedFeed,
  useRecommendedUsers,
  formatSuggestionReasonLabel,
} from '@/hooks/use-recommendations';
import { useProfile } from '@/hooks/use-profile';
import { AppHeader } from '@/components/layout/app-header';
import { PostComposer } from '@/components/social/PostComposer';
import { PostList } from '@/components/social/PostList';
import { StoryBar } from '@/components/stories/story-bar';
import { GoLiveBanner } from '@/components/live/go-live-banner';
import { FollowButton } from '@/components/social/FollowButton';
import { SuggestedUsersWidget } from '@/components/social/SuggestedUsersWidget';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { normalizeStorageUrl } from '@/lib/utils';
import { Users, Sparkles, MessageSquareOff, X, UserPlus } from 'lucide-react';

const COLD_START_DISMISS_KEY = 'nebron:coldstart_banner_dismissed';
const FIND_FRIENDS_BANNER_DISMISS_KEY = 'nebron:find_friends_banner_dismissed';

export default function HomePage() {
  const [feedMode, setFeedMode] = React.useState<'for_you' | 'following' | 'following_tags'>('for_you');
  const [coldStartDismissed, setColdStartDismissed] = React.useState(false);
  const [findFriendsDismissed, setFindFriendsDismissed] = React.useState(true);

  React.useEffect(() => {
    try {
      if (localStorage.getItem(COLD_START_DISMISS_KEY) === '1') {
        setColdStartDismissed(true);
      }
      setFindFriendsDismissed(localStorage.getItem(FIND_FRIENDS_BANNER_DISMISS_KEY) === '1');
    } catch {
      // ignore storage errors
    }
  }, []);

  const dismissFindFriendsBanner = () => {
    setFindFriendsDismissed(true);
    try {
      localStorage.setItem(FIND_FRIENDS_BANNER_DISMISS_KEY, '1');
    } catch {
      // ignore
    }
  };

  const dismissColdStartBanner = () => {
    setColdStartDismissed(true);
    try {
      localStorage.setItem(COLD_START_DISMISS_KEY, '1');
    } catch {
      // ignore
    }
  };

  const { data: profile } = useProfile();
  const isWithinFirst7Days = Boolean(
    profile?.createdAt &&
      Date.now() - new Date(profile.createdAt).getTime() <= 7 * 24 * 60 * 60 * 1000
  );

  const recommended = useRecommendedFeed(20);
  const chronological = useFeed(feedMode === 'following_tags');

  const isForYou = feedMode === 'for_you';
  const posts = isForYou ? recommended.posts : chronological.posts;
  const isFeedLoading = isForYou ? recommended.isLoading : chronological.isLoading;
  const isFeedError = isForYou ? recommended.isError : chronological.isError;
  const refetchFeed = isForYou ? recommended.refetch : chronological.refetch;
  const hasNextPage = isForYou ? recommended.hasNextPage : chronological.hasNextPage;
  const isFetchingNextPage = isForYou
    ? recommended.isFetchingNextPage
    : chronological.isFetchingNextPage;
  const fetchNextPage = isForYou ? recommended.fetchNextPage : chronological.fetchNextPage;

  const isFollowingZero = (profile?.followingCount ?? 0) === 0;
  const { data: suggestions, isLoading: isSuggestionsLoading } = useRecommendedUsers(6);

  return (
    <div>
      <AppHeader title="Home" />

      <div className="max-w-5xl mx-auto px-4 md:px-6 py-6 flex gap-8 items-start justify-center">
        <div className="flex-1 max-w-2xl space-y-6">
          {/* Stories bar at top of home feed */}
          <StoryBar />

          {/* Active live streams strip (max 3, followed prioritized) */}
          <GoLiveBanner />

          {/* Dismissible Find Friends banner for new users (first 7 days) */}
          {isWithinFirst7Days && !findFriendsDismissed && (
            <div
              data-testid="find-friends-onboarding-banner"
              className="flex items-center justify-between gap-3 rounded-xl border border-primary/25 bg-primary/5 px-4 py-3 text-sm"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <UserPlus className="w-4 h-4 text-primary shrink-0" />
                <p className="text-foreground">
                  New to Nebron? Find friends by syncing a CSV of your contacts.
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Link href="/find-friends">
                  <Button type="button" size="sm" variant="default" className="h-7 text-xs">
                    Find friends
                  </Button>
                </Link>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6"
                  onClick={dismissFindFriendsBanner}
                  aria-label="Dismiss find friends banner"
                >
                  <X className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          )}

          {/* Post composer at the top of feed */}
          <PostComposer
            placeholder="What's happening?"
            onSuccess={() => {
              recommended.refetch();
              chronological.refetch();
            }}
          />

          {/* Feed mode tabs */}
          <Tabs
            value={feedMode}
            onValueChange={(v) => setFeedMode(v as 'for_you' | 'following' | 'following_tags')}
          >
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="for_you" data-testid="feed-tab-for-you">
                For you
              </TabsTrigger>
              <TabsTrigger value="following" data-testid="feed-tab-following">
                Following
              </TabsTrigger>
              <TabsTrigger value="following_tags" data-testid="feed-tab-following-tags">
                Following tags
              </TabsTrigger>
            </TabsList>
          </Tabs>

          {isForYou && recommended.isColdStart && !coldStartDismissed && (
            <div
              className="flex items-start justify-between gap-3 rounded-xl border border-primary/25 bg-primary/5 px-4 py-3 text-sm"
              data-testid="cold-start-banner"
            >
              <div className="flex items-center gap-2.5 text-foreground">
                <Sparkles className="w-4 h-4 text-primary shrink-0" />
                <p>
                  Welcome! Here&apos;s what&apos;s popular. Like a few posts to see personalized
                  recommendations.
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-6 w-6 shrink-0"
                onClick={dismissColdStartBanner}
                aria-label="Dismiss banner"
              >
                <X className="w-3.5 h-3.5" />
              </Button>
            </div>
          )}

          {/* Loading state */}
          {isFeedLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="p-4 border rounded-xl bg-card space-y-3">
                  <div className="flex items-center gap-3">
                    <Skeleton className="w-10 h-10 rounded-full" />
                    <div className="space-y-1.5 flex-1">
                      <Skeleton className="h-4 w-32" />
                      <Skeleton className="h-3 w-20" />
                    </div>
                  </div>
                  <Skeleton className="h-12 w-full" />
                </div>
              ))}
            </div>
          ) : isFeedError && posts.length === 0 ? (
            <div className="min-h-[400px] flex flex-col items-center justify-center p-8 text-center border rounded-xl bg-card space-y-3 my-4">
              <MessageSquareOff className="w-12 h-12 text-muted-foreground" />
              <div className="space-y-1">
                <h3 className="text-lg font-medium text-foreground">Unable to load your feed</h3>
                <p className="text-sm text-muted-foreground max-w-sm text-center">
                  Check your connection and try refreshing your feed.
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={() => refetchFeed()}>
                Retry
              </Button>
            </div>
          ) : posts.length > 0 ? (
            <PostList
              posts={posts}
              hasNextPage={hasNextPage}
              isFetchingNextPage={isFetchingNextPage}
              fetchNextPage={fetchNextPage}
              impressionSource={isForYou ? 'recommendations' : 'feed'}
            />
          ) : isFollowingZero || isForYou ? (
            /* Empty state when feed is empty: suggestions */
            <Card className="border-dashed">
              <CardHeader className="text-center pb-4">
                <div className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto mb-2">
                  <Users className="w-6 h-6" />
                </div>
                <CardTitle className="text-lg">Find people to follow</CardTitle>
                <CardDescription className="max-w-sm mx-auto">
                  Your home feed is quiet right now. Follow creators and friends to see their latest updates here.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {isSuggestionsLoading ? (
                  <div className="space-y-3">
                    {[1, 2, 3].map((i) => (
                      <div key={i} className="flex items-center justify-between p-2">
                        <div className="flex items-center gap-3">
                          <Skeleton className="w-10 h-10 rounded-full" />
                          <div className="space-y-1.5">
                            <Skeleton className="h-4 w-28" />
                            <Skeleton className="h-3 w-16" />
                          </div>
                        </div>
                        <Skeleton className="h-8 w-20" />
                      </div>
                    ))}
                  </div>
                ) : suggestions && suggestions.length > 0 ? (
                  <div className="divide-y divide-border/60">
                    {suggestions.map((user) => {
                      const initials = (user.name || user.username || 'U')
                        .slice(0, 2)
                        .toUpperCase();
                      const reasonLabel = formatSuggestionReasonLabel(user);
                      return (
                        <div
                          key={user.userId}
                          className="flex items-center justify-between py-3 first:pt-0 last:pb-0"
                        >
                          <Link
                            href={`/${user.username}`}
                            className="flex items-center gap-3 min-w-0 group hover:opacity-85"
                          >
                            <Avatar className="w-10 h-10 shrink-0">
                              <AvatarImage
                                src={
                                  user.avatarUrl
                                    ? normalizeStorageUrl(user.avatarUrl)
                                    : undefined
                                }
                                alt={user.username}
                              />
                              <AvatarFallback>{initials}</AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <p className="font-semibold text-sm group-hover:underline truncate">
                                {user.name || user.username}
                              </p>
                              <p className="text-xs text-muted-foreground truncate">
                                @{user.username} · {user.followerCount}{' '}
                                {user.followerCount === 1 ? 'follower' : 'followers'}
                              </p>
                              {reasonLabel && (
                                <p className="text-[11px] text-primary font-medium truncate">
                                  {reasonLabel}
                                </p>
                              )}
                            </div>
                          </Link>
                          <FollowButton
                            userId={user.userId}
                            initialIsFollowing={false}
                            initialFollowerCount={user.followerCount}
                            followSource="suggestion"
                            size="sm"
                          />
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-center py-6 text-sm text-muted-foreground">
                    <Sparkles className="w-6 h-6 mx-auto mb-2 opacity-40" />
                    No suggestions available right now. Check back soon!
                  </div>
                )}
              </CardContent>
            </Card>
          ) : (
            /* Empty state when user follows people but they haven't posted yet */
            <div className="min-h-[400px] flex flex-col items-center justify-center p-8 text-center border rounded-xl bg-card space-y-2 my-4">
              <MessageSquareOff className="w-12 h-12 text-muted-foreground mb-1" />
              <h3 className="text-lg font-medium text-foreground">
                No posts yet from people you follow
              </h3>
              <p className="text-sm max-w-sm text-center text-muted-foreground">
                When people you follow post updates or thoughts, they will appear here in your feed.
              </p>
            </div>
          )}
        </div>

        {/* Right rail on desktop (hidden on mobile) */}
        <aside className="hidden lg:block w-80 shrink-0 sticky top-6">
          <SuggestedUsersWidget />
        </aside>
      </div>
    </div>
  );
}
