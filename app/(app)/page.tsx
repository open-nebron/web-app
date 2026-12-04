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
import { useWsEvent } from '@/hooks/use-ws';
import { AppHeader } from '@/components/layout/app-header';
import { PostComposer } from '@/components/social/PostComposer';
import { PostList } from '@/components/social/PostList';
import { StoryBar } from '@/components/stories/story-bar';
import { GoLiveBanner } from '@/components/live/go-live-banner';
import { FollowButton } from '@/components/social/FollowButton';
import { SuggestedUsersWidget } from '@/components/social/SuggestedUsersWidget';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { cn, normalizeStorageUrl } from '@/lib/utils';
import { throttle16ms } from '@/lib/performance';
import { triggerHaptic } from '@/lib/haptics';
import { ArrowUp, MessageSquareOff, RefreshCw, Sparkles, UserPlus, Users, X } from 'lucide-react';

const COLD_START_DISMISS_KEY = 'nebron:coldstart_banner_dismissed';
const FIND_FRIENDS_BANNER_DISMISS_KEY = 'nebron:find_friends_banner_dismissed';
const FEED_TAB_STORAGE_KEY = 'nebron:feed_tab';
const SCROLL_RESTORE_MAX_AGE_MS = 5 * 60 * 1000;
const PULL_THRESHOLD_PX = 60;
const STAGGER_DELAY_CLASSES = [
  '[animation-delay:0ms]',
  '[animation-delay:100ms]',
  '[animation-delay:200ms]',
] as const;

const FEED_TABS = [
  { value: 'for_you', label: 'For you', testId: 'feed-tab-for-you' },
  { value: 'following', label: 'Following', testId: 'feed-tab-following' },
  { value: 'following_tags', label: 'Following tags', testId: 'feed-tab-following-tags' },
] as const;

export default function HomePage() {
  const [feedMode, setFeedMode] = React.useState<'for_you' | 'following' | 'following_tags'>('for_you');
  const [coldStartDismissed, setColdStartDismissed] = React.useState(false);
  const [findFriendsDismissed, setFindFriendsDismissed] = React.useState(true);
  const [newPostCount, setNewPostCount] = React.useState(0);
  const [focusedPostIndex, setFocusedPostIndex] = React.useState(-1);

  const [pullPx, setPullPx] = React.useState(0);
  const [isRefreshingPull, setIsRefreshingPull] = React.useState(false);
  const [pullTimedOut, setPullTimedOut] = React.useState(false);
  const touchStartYRef = React.useRef<number | null>(null);
  const pullTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasRestoredScrollRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    try {
      if (localStorage.getItem(COLD_START_DISMISS_KEY) === '1') {
        setColdStartDismissed(true);
      }
      setFindFriendsDismissed(localStorage.getItem(FIND_FRIENDS_BANNER_DISMISS_KEY) === '1');
      const savedTab = localStorage.getItem(FEED_TAB_STORAGE_KEY);
      if (savedTab === 'for_you' || savedTab === 'following' || savedTab === 'following_tags') {
        setFeedMode(savedTab);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleTabChange = (nextTab: 'for_you' | 'following' | 'following_tags') => {
    setFeedMode(nextTab);
    setFocusedPostIndex(-1);
    setNewPostCount(0);
    hasRestoredScrollRef.current = null;
    try {
      localStorage.setItem(FEED_TAB_STORAGE_KEY, nextTab);
    } catch {
      // ignore
    }
  };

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
  const isFetchNextPageError = isForYou
    ? recommended.isFetchNextPageError
    : chronological.isFetchNextPageError;
  const fetchNextPage = isForYou ? recommended.fetchNextPage : chronological.fetchNextPage;

  const isFollowingZero = (profile?.followingCount ?? 0) === 0;
  const { data: suggestions, isLoading: isSuggestionsLoading } = useRecommendedUsers(6);

  React.useEffect(() => {
    const saveScroll = () => {
      try {
        sessionStorage.setItem(
          `feed-scroll-${feedMode}`,
          JSON.stringify({ y: window.scrollY, savedAt: Date.now() })
        );
      } catch {
        // ignore storage errors
      }
    };

    const onScroll = throttle16ms(saveScroll);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      onScroll.cancel();
      window.removeEventListener('scroll', onScroll);
      saveScroll();
    };
  }, [feedMode]);

  React.useEffect(() => {
    if (isFeedLoading || posts.length === 0) return;
    if (hasRestoredScrollRef.current === feedMode) return;
    hasRestoredScrollRef.current = feedMode;
    try {
      const raw = sessionStorage.getItem(`feed-scroll-${feedMode}`);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { y?: number; savedAt?: number };
      if (
        typeof parsed.y === 'number' &&
        parsed.y > 0 &&
        typeof parsed.savedAt === 'number' &&
        Date.now() - parsed.savedAt <= SCROLL_RESTORE_MAX_AGE_MS
      ) {
        requestAnimationFrame(() => {
          window.scrollTo({ top: parsed.y, behavior: 'auto' });
        });
      }
    } catch {
      // ignore
    }
  }, [feedMode, isFeedLoading, posts.length]);

  useWsEvent('core.post.created', () => {
    if (typeof window !== 'undefined' && window.scrollY > 120) {
      setNewPostCount((c) => c + 1);
    }
  });

  React.useEffect(() => {
    if (newPostCount === 0) return;
    const timer = setTimeout(() => setNewPostCount(0), 30_000);
    return () => clearTimeout(timer);
  }, [newPostCount]);

  const handleManualRefresh = React.useCallback(async () => {
    triggerHaptic('light');
    setNewPostCount(0);
    setPullTimedOut(false);
    setIsRefreshingPull(true);
    try {
      sessionStorage.removeItem(`feed-scroll-${feedMode}`);
    } catch {
      // ignore
    }
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    if (pullTimeoutRef.current) clearTimeout(pullTimeoutRef.current);
    pullTimeoutRef.current = setTimeout(() => {
      setIsRefreshingPull(false);
      setPullTimedOut(true);
    }, 10_000);

    try {
      await refetchFeed();
      if (pullTimeoutRef.current) clearTimeout(pullTimeoutRef.current);
      setIsRefreshingPull(false);
    } catch {
      if (pullTimeoutRef.current) clearTimeout(pullTimeoutRef.current);
      setIsRefreshingPull(false);
      setPullTimedOut(true);
    }
  }, [feedMode, refetchFeed]);

  React.useEffect(() => {
    return () => {
      if (pullTimeoutRef.current) clearTimeout(pullTimeoutRef.current);
    };
  }, []);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (document.querySelector('[role="dialog"]')) return;
      if (posts.length === 0) return;

      if (e.key === 'j' || e.key === 'k') {
        e.preventDefault();
        setFocusedPostIndex((prev) => {
          const next =
            e.key === 'j'
              ? Math.min(posts.length - 1, prev + 1)
              : Math.max(0, prev <= 0 ? 0 : prev - 1);
          const nextPost = posts[next];
          if (nextPost) {
            requestAnimationFrame(() => {
              const card = document.querySelector<HTMLElement>(`[data-post-id="${nextPost.id}"]`);
              card?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            });
          }
          return next;
        });
      } else if (e.key === 'Escape') {
        setFocusedPostIndex(-1);
      } else if (focusedPostIndex >= 0 && focusedPostIndex < posts.length) {
        const focused = posts[focusedPostIndex];
        if (!focused) return;
        if (e.key === 'l') {
          e.preventDefault();
          document.querySelector<HTMLButtonElement>(`[data-testid="post-like-btn-${focused.id}"]`)?.click();
        } else if (e.key === 'c') {
          e.preventDefault();
          document.querySelector<HTMLButtonElement>(`[data-testid="post-comment-btn-${focused.id}"]`)?.click();
        } else if (e.key === 's') {
          e.preventDefault();
          document.querySelector<HTMLButtonElement>(`[data-testid="post-save-btn-${focused.id}"]`)?.click();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focusedPostIndex, posts]);

  const showFindFriendsBanner = isWithinFirst7Days && !findFriendsDismissed;
  const showColdStartBanner =
    !showFindFriendsBanner && isForYou && recommended.isColdStart && !coldStartDismissed;

  return (
    <div
      className="min-h-screen bg-[color:var(--home-canvas)]"
      onTouchStart={(e) => {
        if (window.scrollY <= 0 && !isRefreshingPull) {
          touchStartYRef.current = e.touches[0]?.clientY ?? null;
        }
      }}
      onTouchMove={(e) => {
        if (touchStartYRef.current === null || isRefreshingPull) return;
        const dy = (e.touches[0]?.clientY ?? 0) - touchStartYRef.current;
        if (dy > 0 && window.scrollY <= 0) {
          setPullPx(Math.min(84, dy));
        } else {
          setPullPx(0);
        }
      }}
      onTouchEnd={() => {
        if (touchStartYRef.current !== null && pullPx >= PULL_THRESHOLD_PX) {
          void handleManualRefresh();
        }
        touchStartYRef.current = null;
        setPullPx(0);
      }}
    >
      <AppHeader
        title="Home"
        actions={
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => void handleManualRefresh()}
            aria-label="Refresh feed"
            className="h-8 w-8 text-muted-foreground hover:text-foreground"
          >
            <RefreshCw className={cn('w-4 h-4', isRefreshingPull && 'animate-spin text-[color:var(--home-accent)]')} />
          </Button>
        }
      />

      {/* Sticky Editorial Feed Navigation Bar */}
      <div className="sticky top-14 md:top-16 z-sticky border-b border-[color:var(--home-hairline)] bg-[color:var(--home-canvas)]/92 backdrop-blur-md">
        <div className="max-w-[1060px] mx-auto px-3 sm:px-6 flex items-center justify-between gap-4">
          <div
            role="tablist"
            aria-label="Feed views"
            className="flex items-center gap-6 overflow-x-auto no-scrollbar"
          >
            {FEED_TABS.map((tab) => {
              const selected = feedMode === tab.value;
              return (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  data-state={selected ? 'active' : 'inactive'}
                  data-testid={tab.testId}
                  onClick={() => handleTabChange(tab.value)}
                  className={cn(
                    'relative py-3 text-sm font-display whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 rounded-sm',
                    selected
                      ? 'font-semibold text-foreground'
                      : 'font-medium text-muted-foreground hover:text-foreground'
                  )}
                >
                  {tab.label}
                  {selected && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-[color:var(--home-accent)]"
                    />
                  )}
                </button>
              );
            })}
          </div>
          {posts.length > 0 && (
            <span className="hidden sm:inline-flex items-center text-xs text-muted-foreground tabular-nums shrink-0">
              {posts.length} {posts.length === 1 ? 'post' : 'posts'}
            </span>
          )}
        </div>
      </div>

      {/* Mobile pull-to-refresh indicator & new posts floating pill */}
      {(pullPx > 12 || isRefreshingPull) && (
        <div
          data-testid="feed-pull-indicator"
          className="flex items-center justify-center py-2 text-xs text-muted-foreground gap-2"
        >
          <RefreshCw
            className={cn(
              'w-4 h-4',
              isRefreshingPull && 'animate-spin text-[color:var(--home-accent)]',
              !isRefreshingPull && pullPx >= PULL_THRESHOLD_PX && 'text-[color:var(--home-accent)]'
            )}
          />
          <span>
            {isRefreshingPull
              ? 'Refreshing feed...'
              : pullPx >= PULL_THRESHOLD_PX
                ? 'Release to refresh'
                : 'Pull to refresh'}
          </span>
        </div>
      )}

      {pullTimedOut && (
        <div className="flex justify-center pt-2 px-4">
          <button
            type="button"
            onClick={() => void handleManualRefresh()}
            data-testid="feed-refresh-timeout-retry"
            className="text-xs text-destructive hover:underline"
          >
            Refresh timed out — tap to retry
          </button>
        </div>
      )}

      {newPostCount > 0 && (
        <div className="sticky top-28 md:top-[120px] z-sticky flex justify-center pt-2 pointer-events-none">
          <button
            type="button"
            onClick={() => void handleManualRefresh()}
            data-testid="feed-new-posts-banner"
            className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-[color:var(--home-accent)] text-primary-foreground px-3.5 py-1.5 text-xs font-medium shadow-md hover:opacity-95 transition-opacity tabular-nums"
          >
            <ArrowUp className="w-3.5 h-3.5" />
            <span>
              {newPostCount} new {newPostCount === 1 ? 'post' : 'posts'}
            </span>
          </button>
        </div>
      )}

      {/* Primary Two-Column Stream + Context Rail */}
      <div className="max-w-[1060px] mx-auto px-3 sm:px-6 py-4 md:py-6 flex gap-10 items-start justify-center">
        <div className="flex-1 min-w-0 max-w-[640px] space-y-5">
          {/* Inline Stories & Live Pulse */}
          <StoryBar />
          <GoLiveBanner />

          {/* Flush Integrated Composer */}
          <PostComposer
            placeholder="Share a thought, link, or update..."
            className="rounded-none border-0 border-b border-[color:var(--home-hairline)] bg-transparent px-1 pb-5 pt-1 shadow-none"
            onSuccess={() => {
              recommended.refetch();
              chronological.refetch();
            }}
          />

          {/* Single contextual onboarding prompt (never stacked) */}
          {showFindFriendsBanner && (
            <div
              data-testid="find-friends-onboarding-banner"
              className="flex items-center justify-between gap-3 rounded-xl border border-[color:var(--home-accent)]/25 bg-[color:var(--home-accent-soft)] px-4 py-3 text-sm"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <UserPlus className="w-4 h-4 text-[color:var(--home-accent)] shrink-0" />
                <p className="text-foreground">
                  Find friends quickly by importing a CSV contact list.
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
                  className="h-7 w-7"
                  onClick={dismissFindFriendsBanner}
                  aria-label="Dismiss find friends banner"
                >
                  <X className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          )}

          {showColdStartBanner && (
            <div
              className="flex items-center justify-between gap-3 rounded-xl border border-[color:var(--home-accent)]/25 bg-[color:var(--home-accent-soft)] px-4 py-3 text-sm"
              data-testid="cold-start-banner"
            >
              <div className="flex items-center gap-2.5 text-foreground">
                <Sparkles className="w-4 h-4 text-[color:var(--home-accent)] shrink-0" />
                <p>
                  Showing popular posts right now — interact with posts you like to tune your feed.
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7 shrink-0"
                onClick={dismissColdStartBanner}
                aria-label="Dismiss banner"
              >
                <X className="w-3.5 h-3.5" />
              </Button>
            </div>
          )}

          {/* Main Feed Content */}
          {isFeedLoading ? (
            <div className="space-y-4">
              {[0, 1, 2].map((i) => (
                <div key={i} className="space-y-1.5">
                  <div className="px-1">
                    <Skeleton className={cn('h-5 w-40 rounded-full', STAGGER_DELAY_CLASSES[i])} />
                  </div>
                  <div className="p-4 border border-[color:var(--home-hairline)] rounded-xl bg-[color:var(--home-surface)] space-y-3 min-h-[168px]">
                    <div className="flex items-center gap-3">
                      <Skeleton className={cn('w-10 h-10 rounded-full shrink-0', STAGGER_DELAY_CLASSES[i])} />
                      <div className="space-y-1.5 flex-1">
                        <Skeleton className={cn('h-4 w-32', STAGGER_DELAY_CLASSES[i])} />
                        <Skeleton className={cn('h-3 w-20', STAGGER_DELAY_CLASSES[i])} />
                      </div>
                    </div>
                    <Skeleton className={cn('h-16 w-full', STAGGER_DELAY_CLASSES[i])} />
                  </div>
                </div>
              ))}
            </div>
          ) : isFeedError && posts.length === 0 ? (
            <div className="min-h-[360px] flex flex-col items-center justify-center p-8 text-center border border-[color:var(--home-hairline)] rounded-xl bg-[color:var(--home-surface)] space-y-3 my-2">
              <MessageSquareOff className="w-10 h-10 text-muted-foreground" />
              <div className="space-y-1">
                <h2 className="font-display text-lg font-semibold text-foreground">
                  Unable to load your feed
                </h2>
                <p className="text-sm text-muted-foreground max-w-[42ch] text-center">
                  Check your connection and retry to pull the latest posts.
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={() => refetchFeed()}>
                Retry feed
              </Button>
            </div>
          ) : posts.length > 0 ? (
            <PostList
              posts={posts}
              hasNextPage={hasNextPage}
              isFetchingNextPage={isFetchingNextPage}
              isFetchNextPageError={isFetchNextPageError}
              fetchNextPage={fetchNextPage}
              focusedIndex={focusedPostIndex}
              impressionSource={isForYou ? 'recommendations' : 'feed'}
            />
          ) : isFollowingZero || isForYou ? (
            <section className="border border-dashed border-[color:var(--home-hairline)] rounded-xl bg-[color:var(--home-surface)] p-6 space-y-5">
              <div className="text-center space-y-1.5">
                <Users className="w-8 h-8 text-[color:var(--home-accent)] mx-auto" />
                <h2 className="font-display text-lg font-semibold tracking-tight text-foreground">
                  Follow creators to shape your timeline
                </h2>
                <p className="text-sm text-muted-foreground max-w-[46ch] mx-auto">
                  Start with a few active voices below and their posts will stream directly into your feed.
                </p>
              </div>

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
                <div className="divide-y divide-[color:var(--home-hairline)]">
                  {suggestions.map((user) => {
                    const initials = (user.name || user.username || 'U')
                      .slice(0, 2)
                      .toUpperCase();
                    const reasonLabel = formatSuggestionReasonLabel(user);
                    return (
                      <div
                        key={user.userId}
                        className="flex items-center justify-between py-3 first:pt-0 last:pb-0 gap-3"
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
                            <p className="text-xs text-muted-foreground truncate tabular-nums">
                              @{user.username} · {user.followerCount}{' '}
                              {user.followerCount === 1 ? 'follower' : 'followers'}
                            </p>
                            {reasonLabel && (
                              <p className="text-[11px] text-[color:var(--home-accent)] font-medium truncate">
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
                  No creator suggestions available yet. Explore public topics or publish the first post above.
                </div>
              )}
            </section>
          ) : (
            <div className="min-h-[360px] flex flex-col items-center justify-center p-8 text-center border border-[color:var(--home-hairline)] rounded-xl bg-[color:var(--home-surface)] space-y-2 my-2">
              <MessageSquareOff className="w-10 h-10 text-muted-foreground mb-1" />
              <h2 className="font-display text-lg font-semibold text-foreground">
                Quiet timeline for now
              </h2>
              <p className="text-sm max-w-[44ch] text-center text-muted-foreground">
                When accounts or tags you follow publish updates, they will appear here in chronological order.
              </p>
            </div>
          )}
        </div>

        {/* Sticky Context Rail (Desktop) */}
        <aside className="hidden lg:flex flex-col w-[300px] shrink-0 sticky top-32 gap-5">
          <SuggestedUsersWidget />

          <div className="border-t border-[color:var(--home-hairline)] pt-3.5 px-1 space-y-2">
            <p className="font-display text-xs font-medium text-foreground">
              Keyboard shortcuts
            </p>
            <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 rounded border border-[color:var(--home-hairline)] bg-[color:var(--home-surface)] font-sans text-[10px] text-foreground">
                  j / k
                </kbd>
                move
              </span>
              <span className="inline-flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 rounded border border-[color:var(--home-hairline)] bg-[color:var(--home-surface)] font-sans text-[10px] text-foreground">
                  l
                </kbd>
                like
              </span>
              <span className="inline-flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 rounded border border-[color:var(--home-hairline)] bg-[color:var(--home-surface)] font-sans text-[10px] text-foreground">
                  c
                </kbd>
                comment
              </span>
              <span className="inline-flex items-center gap-1">
                <kbd className="px-1.5 py-0.5 rounded border border-[color:var(--home-hairline)] bg-[color:var(--home-surface)] font-sans text-[10px] text-foreground">
                  s
                </kbd>
                save
              </span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
