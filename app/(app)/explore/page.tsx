'use client';

import * as React from 'react';
import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AppHeader } from '@/components/layout/app-header';
import { PostCard } from '@/components/social/PostCard';
import { FollowButton } from '@/components/social/FollowButton';
import { HashtagFollowButton } from '@/components/hashtag/follow-button';
import { VerifiedBadge } from '@/components/social/verified-badge';
import { SpaceSearchRow } from '@/components/search/search-results';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useTrendingHashtags } from '@/hooks/usePosts';
import { exploreApi } from '@/lib/explore-api';
import { socialApi } from '@/lib/social-api';
import { spacesApi } from '@/lib/spaces-api';
import { buildSearchPageUrl } from '@/lib/search-utils';
import { formatSuggestionReasonLabel } from '@/hooks/use-recommendations';
import { normalizeStorageUrl } from '@/lib/utils';
import type {
  ExploreSuggestionItem,
  ExploreTrendingPeriod,
  ExploreTrendingType,
  Post,
  ReelItem,
  UserFollowItem,
} from '@/lib/types';
import {
  ArrowRight,
  Compass,
  Film,
  Flame,
  Hash,
  Heart,
  Layers,
  Play,
  RefreshCw,
  Search,
  Sparkles,
  UserX,
  Users,
} from 'lucide-react';

function ExploreReelCard({ reel }: { reel: ReelItem }) {
  return (
    <Link
      href={`/reels/${reel.id}`}
      data-testid={`explore-reel-card-${reel.id}`}
      className="group relative rounded-xl border bg-zinc-950 overflow-hidden aspect-[9/14] flex flex-col justify-between p-3 text-white hover:border-primary/60 transition-colors"
    >
      {reel.thumbnailUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={normalizeStorageUrl(reel.thumbnailUrl)}
          alt={reel.caption || 'Reel'}
          className="absolute inset-0 w-full h-full object-cover opacity-80 group-hover:scale-105 transition-transform duration-300"
        />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-indigo-950/90 via-zinc-900 to-zinc-950" />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-black/30" />

      <div className="relative z-10 flex items-center justify-between text-[11px] text-white/90">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/50 backdrop-blur-sm">
          <Film className="w-3 h-3" /> Reel
        </span>
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/50 backdrop-blur-sm">
          <Play className="w-3 h-3 fill-current" /> {reel.viewCount}
        </span>
      </div>

      <div className="relative z-10 space-y-1">
        <p className="text-xs font-semibold line-clamp-2">
          {reel.caption || `@${reel.author.username}`}
        </p>
        <div className="flex items-center justify-between text-[11px] text-white/80">
          <span className="truncate">@{reel.author.username}</span>
          <span className="inline-flex items-center gap-1 shrink-0">
            <Heart className="w-3 h-3" /> {reel.likeCount}
          </span>
        </div>
      </div>
    </Link>
  );
}

type ExploreTab = 'for_you' | 'trending' | 'people' | 'hashtags' | 'spaces';

export default function ExplorePage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [searchResults, setSearchResults] = useState<UserFollowItem[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const [activeTab, setActiveTab] = useState<ExploreTab>('for_you');
  const [trendingType, setTrendingType] = useState<ExploreTrendingType>('posts');
  const [trendingPeriod, setTrendingPeriod] = useState<ExploreTrendingPeriod>('7d');

  // Progressive pagination limits per tab for infinite scroll
  const [forYouLimit, setForYouLimit] = useState(10);
  const [trendingLimit, setTrendingLimit] = useState(20);
  const [peopleLimit, setPeopleLimit] = useState(12);
  const [hashtagsLimit, setHashtagsLimit] = useState(20);
  const [spacesLimit, setSpacesLimit] = useState(15);

  // Pull-to-refresh (mobile touch)
  const [pullDistance, setPullDistance] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshTimedOut, setRefreshTimedOut] = useState(false);
  const touchStartYRef = useRef<number | null>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  const { data: suggestions, isLoading: isSuggestionsLoading, isFetching: isSuggestionsFetching } =
    useQuery<ExploreSuggestionItem[]>({
      queryKey: ['explore', 'suggestions', peopleLimit],
      queryFn: async () => {
        try {
          const res = await socialApi.getRecommendedUsers(peopleLimit);
          if (res.users && res.users.length > 0) {
            return res.users.map((u) => {
              const label =
                formatSuggestionReasonLabel(u) ||
                (u.mutualFollowers > 0 ? `${u.mutualFollowers} mutual followers` : 'Recommended');
              return {
                userId: u.userId,
                username: u.username,
                name: u.name,
                avatarUrl: u.avatarUrl,
                verified: u.verified,
                followerCount: u.followerCount,
                reason: u.reason === 'followed_by_friends' ? 'friends_of_friends' : u.reason,
                contextLabel:
                  u.mutualFollowers > 0 && u.reason !== 'followed_by_friends'
                    ? `${label} · ${u.mutualFollowers} mutual followers`
                    : label,
              };
            });
          }
        } catch {
          // Fallback to core-backend explore suggestions on 503/network error
        }
        return exploreApi.getSuggestions(peopleLimit);
      },
      staleTime: 60_000,
    });

  const {
    data: trendingHashtags,
    isLoading: isHashtagsLoading,
    isFetching: isHashtagsFetching,
  } = useTrendingHashtags(hashtagsLimit);

  const {
    data: discoverSpacesRes,
    isLoading: isSpacesLoading,
    isFetching: isSpacesFetching,
  } = useQuery({
    queryKey: ['explore', 'spaces-discover', spacesLimit],
    queryFn: () => spacesApi.discoverSpaces({ limit: spacesLimit }),
    enabled: activeTab === 'spaces',
    staleTime: 20_000,
  });

  const {
    data: forYouPostsRes,
    isLoading: isForYouPostsLoading,
    isFetching: isForYouPostsFetching,
  } = useQuery({
    queryKey: ['explore', 'trending', 'posts', '7d', forYouLimit],
    queryFn: () => exploreApi.getTrending({ type: 'posts', period: '7d', limit: forYouLimit }),
    staleTime: 60_000,
  });

  const { data: forYouReelsRes, isLoading: isForYouReelsLoading } = useQuery({
    queryKey: ['explore', 'trending', 'reels', '7d', 6],
    queryFn: () => exploreApi.getTrending({ type: 'reels', period: '7d', limit: 6 }),
    staleTime: 60_000,
  });

  const {
    data: trendingTabRes,
    isLoading: isTrendingTabLoading,
    isFetching: isTrendingTabFetching,
  } = useQuery({
    queryKey: ['explore', 'trending', trendingType, trendingPeriod, trendingLimit],
    queryFn: () =>
      exploreApi.getTrending({
        type: trendingType,
        period: trendingPeriod,
        limit: trendingLimit,
      }),
    enabled: activeTab === 'trending',
    staleTime: 60_000,
  });

  const { data: postSearchRes, isLoading: isSearchingPosts } = useQuery({
    queryKey: ['explore', 'search-social', 'posts', debouncedQuery],
    queryFn: () => exploreApi.searchSocial({ q: debouncedQuery, type: 'posts', limit: 15 }),
    enabled: debouncedQuery.length > 0,
    staleTime: 15_000,
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    if (!debouncedQuery) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    let active = true;
    setIsSearching(true);

    socialApi
      .searchUsers(debouncedQuery, 15)
      .then((list) => {
        if (active) setSearchResults(list);
      })
      .catch(() => {
        if (active) setSearchResults([]);
      })
      .finally(() => {
        if (active) setIsSearching(false);
      });

    return () => {
      active = false;
    };
  }, [debouncedQuery]);

  const forYouPosts = (forYouPostsRes?.items ?? []) as Post[];
  const forYouReels = (forYouReelsRes?.items ?? []) as ReelItem[];
  const spacesList = discoverSpacesRes?.data ?? [];

  // Mix top posts + reels cleanly for the 7-day masonry grid on "For you"
  const masonryItems = React.useMemo(() => {
    const mixed: Array<{ kind: 'post'; post: Post } | { kind: 'reel'; reel: ReelItem }> = [];
    let rIdx = 0;
    for (let i = 0; i < forYouPosts.length; i++) {
      mixed.push({ kind: 'post', post: forYouPosts[i] });
      if ((i + 1) % 2 === 0 && rIdx < forYouReels.length) {
        mixed.push({ kind: 'reel', reel: forYouReels[rIdx++] });
      }
    }
    while (rIdx < forYouReels.length) {
      mixed.push({ kind: 'reel', reel: forYouReels[rIdx++] });
    }
    return mixed;
  }, [forYouPosts, forYouReels]);

  const canLoadMoreActiveTab = React.useMemo(() => {
    if (debouncedQuery) return false;
    switch (activeTab) {
      case 'for_you':
        return forYouPosts.length >= forYouLimit && forYouLimit < 50;
      case 'trending':
        return (trendingTabRes?.items?.length ?? 0) >= trendingLimit && trendingLimit < 50;
      case 'people':
        return (suggestions?.length ?? 0) >= peopleLimit && peopleLimit < 50;
      case 'hashtags':
        return (trendingHashtags?.length ?? 0) >= hashtagsLimit && hashtagsLimit < 50;
      case 'spaces':
        return Boolean(discoverSpacesRes?.hasMore);
      default:
        return false;
    }
  }, [
    debouncedQuery,
    activeTab,
    forYouPosts.length,
    forYouLimit,
    trendingTabRes?.items?.length,
    trendingLimit,
    suggestions?.length,
    peopleLimit,
    trendingHashtags?.length,
    hashtagsLimit,
    discoverSpacesRes?.hasMore,
  ]);

  const isFetchingMoreActive =
    (activeTab === 'for_you' && isForYouPostsFetching && !isForYouPostsLoading) ||
    (activeTab === 'trending' && isTrendingTabFetching && !isTrendingTabLoading) ||
    (activeTab === 'people' && isSuggestionsFetching && !isSuggestionsLoading) ||
    (activeTab === 'hashtags' && isHashtagsFetching && !isHashtagsLoading) ||
    (activeTab === 'spaces' && isSpacesFetching && !isSpacesLoading);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !canLoadMoreActiveTab) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting) return;
        switch (activeTab) {
          case 'for_you':
            setForYouLimit((prev) => Math.min(50, prev + 10));
            break;
          case 'trending':
            setTrendingLimit((prev) => Math.min(50, prev + 10));
            break;
          case 'people':
            setPeopleLimit((prev) => Math.min(50, prev + 10));
            break;
          case 'hashtags':
            setHashtagsLimit((prev) => Math.min(50, prev + 10));
            break;
          case 'spaces':
            setSpacesLimit((prev) => Math.min(50, prev + 15));
            break;
        }
      },
      { rootMargin: '600px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [activeTab, canLoadMoreActiveTab]);

  const triggerRefresh = async () => {
    setIsRefreshing(true);
    setRefreshTimedOut(false);
    const timeoutId = setTimeout(() => {
      setIsRefreshing(false);
      setRefreshTimedOut(true);
    }, 10_000);

    try {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['explore'] }),
        queryClient.invalidateQueries({ queryKey: ['trending-hashtags'] }),
        queryClient.invalidateQueries({ queryKey: ['spaces', 'discover'] }),
      ]);
      clearTimeout(timeoutId);
      setIsRefreshing(false);
    } catch {
      clearTimeout(timeoutId);
      setIsRefreshing(false);
    }
  };

  return (
    <div
      onTouchStart={(e) => {
        if (window.scrollY <= 2) {
          touchStartYRef.current = e.touches[0]?.clientY ?? null;
        }
      }}
      onTouchMove={(e) => {
        if (touchStartYRef.current === null || isRefreshing) return;
        const dy = (e.touches[0]?.clientY ?? touchStartYRef.current) - touchStartYRef.current;
        if (dy > 0 && window.scrollY <= 2) {
          setPullDistance(Math.min(80, dy));
        }
      }}
      onTouchEnd={() => {
        if (pullDistance >= 60 && !isRefreshing) {
          void triggerRefresh();
        }
        setPullDistance(0);
        touchStartYRef.current = null;
      }}
    >
      <AppHeader title="Explore" />

      {(pullDistance > 10 || isRefreshing || refreshTimedOut) && (
        <div className="flex items-center justify-center py-2 text-xs text-muted-foreground border-b bg-muted/30">
          {refreshTimedOut ? (
            <button type="button" onClick={() => void triggerRefresh()} className="hover:underline">
              Refresh timed out, tap to retry
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-primary' : ''}`} />
              <span>{isRefreshing ? 'Refreshing...' : 'Release to refresh'}</span>
            </div>
          )}
        </div>
      )}

      <div className="max-w-3xl mx-auto px-4 md:px-6 py-6 space-y-6">
        {/* Search Bar */}
        <div className="relative">
          <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && searchQuery.trim()) {
                router.push(buildSearchPageUrl(searchQuery.trim(), 'all'));
              }
            }}
            placeholder="Search people, posts, #hashtags, or spaces..."
            data-testid="explore-search-input"
            className="pl-10 h-11 bg-card rounded-xl text-sm"
          />
        </div>

        {/* Search Results Mode */}
        {debouncedQuery ? (
          <div className="space-y-6" data-testid="explore-search-results">
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground">
                Showing quick matches for <strong className="text-foreground">&ldquo;{debouncedQuery}&rdquo;</strong>
              </p>
              <Link
                href={buildSearchPageUrl(debouncedQuery, 'all')}
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
              >
                <span>Open full search</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                People
              </h3>
              {isSearching ? (
                <div className="border rounded-xl bg-card divide-y divide-border/50">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="p-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <Skeleton className="w-10 h-10 rounded-full shrink-0" />
                        <div className="space-y-1.5">
                          <Skeleton className="h-4 w-28" />
                          <Skeleton className="h-3 w-20" />
                        </div>
                      </div>
                      <Skeleton className="h-8 w-20 rounded-md" />
                    </div>
                  ))}
                </div>
              ) : searchResults.length > 0 ? (
                <div className="border rounded-xl bg-card divide-y divide-border/50 overflow-hidden">
                  {searchResults.map((user) => {
                    const initials = (user.name || user.username || 'U').slice(0, 2).toUpperCase();
                    return (
                      <div
                        key={user.userId}
                        className="p-3 flex items-center justify-between gap-3 hover:bg-accent/40 transition-colors"
                      >
                        <Link href={`/${user.username}`} className="flex items-center gap-3 min-w-0 group">
                          <Avatar className="w-10 h-10">
                            <AvatarImage
                              src={user.avatarUrl ? normalizeStorageUrl(user.avatarUrl) : undefined}
                              alt={user.username}
                            />
                            <AvatarFallback>{initials}</AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <div className="font-semibold text-sm text-foreground group-hover:underline truncate">
                              {user.name || user.username}
                            </div>
                            <div className="text-xs text-muted-foreground truncate">
                              @{user.username}
                            </div>
                          </div>
                        </Link>
                        <FollowButton
                          userId={user.userId}
                          initialIsFollowing={Boolean(user.isFollowedByViewer)}
                          initialFollowerCount={user.followerCount ?? 0}
                          followSource="search"
                        />
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="min-h-[200px] flex flex-col items-center justify-center text-center p-6 border rounded-xl bg-card space-y-2">
                  <UserX className="w-12 h-12 text-muted-foreground" />
                  <p className="text-lg font-medium text-foreground">No people found</p>
                  <p className="text-sm text-muted-foreground max-w-sm text-center">
                    No matching people found for &quot;{debouncedQuery}&quot;.
                  </p>
                </div>
              )}
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Posts
              </h3>
              {isSearchingPosts ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="p-4 border rounded-xl bg-card space-y-3">
                      <div className="flex items-center gap-3">
                        <Skeleton className="w-10 h-10 rounded-full shrink-0" />
                        <div className="space-y-1.5">
                          <Skeleton className="h-4 w-32" />
                          <Skeleton className="h-3 w-20" />
                        </div>
                      </div>
                      <Skeleton className="h-12 w-full" />
                    </div>
                  ))}
                </div>
              ) : (postSearchRes?.items?.length ?? 0) > 0 ? (
                <div className="space-y-4">
                  {(postSearchRes?.items as Post[]).map((post) => (
                    <PostCard key={post.id} post={post} impressionSource="explore" />
                  ))}
                </div>
              ) : (
                <div className="min-h-[200px] flex flex-col items-center justify-center text-center p-6 border rounded-xl bg-card space-y-2">
                  <Compass className="w-12 h-12 text-muted-foreground" />
                  <p className="text-lg font-medium text-foreground">No posts found</p>
                  <p className="text-sm text-muted-foreground max-w-sm text-center">
                    No matching posts found for &quot;{debouncedQuery}&quot;.
                  </p>
                </div>
              )}
            </div>
          </div>
        ) : (
          <Tabs
            value={activeTab}
            onValueChange={(v) => setActiveTab(v as ExploreTab)}
            className="w-full space-y-6"
          >
            <TabsList className="grid w-full grid-cols-5" data-testid="explore-tabs">
              <TabsTrigger value="for_you" data-testid="explore-tab-for-you" className="text-xs sm:text-sm px-2">
                For you
              </TabsTrigger>
              <TabsTrigger value="trending" data-testid="explore-tab-trending" className="text-xs sm:text-sm px-2">
                Trending
              </TabsTrigger>
              <TabsTrigger value="people" data-testid="explore-tab-people" className="text-xs sm:text-sm px-2">
                People
              </TabsTrigger>
              <TabsTrigger value="hashtags" data-testid="explore-tab-hashtags" className="text-xs sm:text-sm px-2">
                Hashtags
              </TabsTrigger>
              <TabsTrigger value="spaces" data-testid="explore-tab-spaces" className="text-xs sm:text-sm px-2">
                Spaces
              </TabsTrigger>
            </TabsList>

            {/* Tab 1: For you (7-day masonry grid of top posts & reels) */}
            <TabsContent value="for_you" className="space-y-4" data-testid="explore-panel-for-you">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground uppercase tracking-wider">
                <Sparkles className="w-4 h-4 text-primary" />
                <span>Picked For You · Last 7 Days</span>
              </div>

              {isForYouPostsLoading || isForYouReelsLoading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {[1, 2, 3, 4].map((i) => (
                    <Skeleton key={i} className="h-44 rounded-xl" />
                  ))}
                </div>
              ) : masonryItems.length > 0 ? (
                <div className="columns-1 md:columns-2 gap-4 space-y-4" data-testid="explore-for-you-masonry">
                  {masonryItems.map((entry) =>
                    entry.kind === 'reel' ? (
                      <div key={`reel-${entry.reel.id}`} className="break-inside-avoid mb-4">
                        <ExploreReelCard reel={entry.reel} />
                      </div>
                    ) : (
                      <div key={`post-${entry.post.id}`} className="break-inside-avoid mb-4">
                        <PostCard post={entry.post} impressionSource="explore" />
                      </div>
                    )
                  )}
                </div>
              ) : (
                <div className="min-h-[320px] flex flex-col items-center justify-center text-center py-12 border rounded-xl bg-card text-muted-foreground space-y-2 px-4">
                  <Compass className="w-12 h-12 text-muted-foreground" />
                  <h4 className="text-lg font-medium text-foreground">Nothing to explore yet</h4>
                  <p className="text-sm text-muted-foreground max-w-sm">
                    Top posts and reels from the past 7 days will appear here.
                  </p>
                </div>
              )}
            </TabsContent>

            {/* Tab 2: Trending (Posts/Reels + 24h/7d/30d period selector) */}
            <TabsContent value="trending" className="space-y-5" data-testid="explore-panel-trending">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center rounded-lg border bg-card p-1">
                  {(['posts', 'reels'] as const).map((t) => (
                    <Button
                      key={t}
                      type="button"
                      size="sm"
                      variant={trendingType === t ? 'secondary' : 'ghost'}
                      onClick={() => setTrendingType(t)}
                      data-testid={`trending-type-${t}`}
                      className="h-7 px-3 text-xs capitalize"
                    >
                      {t}
                    </Button>
                  ))}
                </div>

                <div className="inline-flex items-center rounded-lg border bg-card p-1">
                  {(['24h', '7d', '30d'] as const).map((p) => (
                    <Button
                      key={p}
                      type="button"
                      size="sm"
                      variant={trendingPeriod === p ? 'secondary' : 'ghost'}
                      onClick={() => setTrendingPeriod(p)}
                      data-testid={`trending-period-${p}`}
                      className="h-7 px-3 text-xs"
                    >
                      Last {p}
                    </Button>
                  ))}
                </div>
              </div>

              {isTrendingTabLoading ? (
                <div className="space-y-4">
                  {[1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-32 rounded-xl" />
                  ))}
                </div>
              ) : trendingType === 'posts' ? (
                (trendingTabRes?.items?.length ?? 0) > 0 ? (
                  <div className="space-y-4">
                    {(trendingTabRes?.items as Post[]).map((post) => (
                      <PostCard key={post.id} post={post} impressionSource="explore" />
                    ))}
                  </div>
                ) : (
                  <div className="min-h-[280px] flex flex-col items-center justify-center text-center py-12 border rounded-xl bg-card text-muted-foreground space-y-2 px-4">
                    <Flame className="w-12 h-12 text-muted-foreground" />
                    <p className="text-lg font-medium text-foreground">No trending posts</p>
                    <p className="text-sm text-muted-foreground max-w-sm">
                      No trending posts in the last {trendingPeriod}.
                    </p>
                  </div>
                )
              ) : (trendingTabRes?.items?.length ?? 0) > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {(trendingTabRes?.items as ReelItem[]).map((reel) => (
                    <ExploreReelCard key={reel.id} reel={reel} />
                  ))}
                </div>
              ) : (
                <div className="min-h-[280px] flex flex-col items-center justify-center text-center py-12 border rounded-xl bg-card text-muted-foreground space-y-2 px-4">
                  <Film className="w-12 h-12 text-muted-foreground" />
                  <p className="text-lg font-medium text-foreground">No trending reels</p>
                  <p className="text-sm text-muted-foreground max-w-sm">
                    No trending reels in the last {trendingPeriod}.
                  </p>
                </div>
              )}
            </TabsContent>

            {/* Tab 3: People (with reason context labels) */}
            <TabsContent value="people" className="space-y-4" data-testid="explore-panel-people">
              {isSuggestionsLoading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[1, 2, 3, 4].map((i) => (
                    <Skeleton key={i} className="h-28 rounded-xl" />
                  ))}
                </div>
              ) : suggestions && suggestions.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {suggestions.map((user) => {
                    const initials = (user.name || user.username || 'U').slice(0, 2).toUpperCase();
                    return (
                      <div
                        key={user.userId}
                        data-testid={`explore-person-card-${user.userId}`}
                        className="p-4 border rounded-xl bg-card flex items-center justify-between gap-3 hover:border-primary/40 transition-colors"
                      >
                        <Link href={`/${user.username}`} className="flex items-center gap-3 min-w-0 group">
                          <Avatar className="w-12 h-12 shrink-0">
                            <AvatarImage
                              src={user.avatarUrl ? normalizeStorageUrl(user.avatarUrl) : undefined}
                              alt={user.username}
                            />
                            <AvatarFallback>{initials}</AvatarFallback>
                          </Avatar>
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-1 min-w-0">
                              <p className="font-semibold text-sm text-foreground group-hover:underline truncate">
                                {user.name || user.username}
                              </p>
                              <VerifiedBadge verified={user.verified} size="sm" />
                            </div>
                            <p className="text-xs text-muted-foreground truncate">
                              @{user.username} · {user.followerCount} followers
                            </p>
                            {user.contextLabel && (
                              <p className="text-[11px] text-primary font-medium truncate">
                                {user.contextLabel}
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
                <div className="min-h-[280px] flex flex-col items-center justify-center text-center py-12 border rounded-xl bg-card text-muted-foreground space-y-2 px-4">
                  <Users className="w-12 h-12 text-muted-foreground" />
                  <p className="text-lg font-medium text-foreground">No suggestions right now</p>
                  <p className="text-sm text-muted-foreground max-w-sm">
                    Follow a few people or hashtags to see tailored creator suggestions.
                  </p>
                </div>
              )}
            </TabsContent>

            {/* Tab 4: Hashtags (with post count & FollowButton) */}
            <TabsContent value="hashtags" className="space-y-4" data-testid="explore-panel-hashtags">
              {isHashtagsLoading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[1, 2, 3, 4].map((i) => (
                    <Skeleton key={i} className="h-20 rounded-xl" />
                  ))}
                </div>
              ) : trendingHashtags && trendingHashtags.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" data-testid="explore-trending-hashtags">
                  {trendingHashtags.map((item, idx) => (
                    <div
                      key={item.tag}
                      className="p-4 rounded-xl border bg-card hover:border-primary/50 hover:bg-accent/40 transition-colors flex items-center justify-between gap-3"
                    >
                      <Link
                        href={`/hashtag/${encodeURIComponent(item.tag)}`}
                        className="flex items-center gap-3 min-w-0 flex-1 group"
                      >
                        <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center text-xs font-bold shrink-0">
                          #{idx + 1}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground group-hover:underline truncate">
                            #{item.tag}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {item.postCount} {item.postCount === 1 ? 'post' : 'posts'} this week
                          </p>
                        </div>
                      </Link>
                      <div className="shrink-0">
                        <HashtagFollowButton tag={item.tag} initialFollowed={false} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="min-h-[280px] flex flex-col items-center justify-center text-center py-12 border rounded-xl bg-card text-muted-foreground space-y-2 px-4">
                  <Hash className="w-12 h-12 text-muted-foreground" />
                  <p className="text-lg font-medium text-foreground">No trending hashtags</p>
                  <p className="text-sm text-muted-foreground max-w-sm">
                    Trending topics across Nebron will appear here.
                  </p>
                </div>
              )}
            </TabsContent>

            {/* Tab 5: Spaces (member count + Join / Request-to-join) */}
            <TabsContent value="spaces" className="space-y-4" data-testid="explore-panel-spaces">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Public Spaces
                </span>
                <Link
                  href="/explore/spaces"
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  <span>Full directory</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              {isSpacesLoading ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((i) => (
                    <Skeleton key={i} className="h-20 rounded-xl" />
                  ))}
                </div>
              ) : spacesList.length > 0 ? (
                <div className="border rounded-xl bg-card divide-y divide-border/50 p-1" data-testid="explore-spaces-list">
                  {spacesList.map((space) => (
                    <SpaceSearchRow
                      key={space.id}
                      space={space}
                      query=""
                      onSelect={() => router.push(`/spaces/${space.id}`)}
                    />
                  ))}
                </div>
              ) : (
                <div className="min-h-[280px] flex flex-col items-center justify-center text-center py-12 border rounded-xl bg-card text-muted-foreground space-y-2 px-4">
                  <Layers className="w-12 h-12 text-muted-foreground" />
                  <p className="text-lg font-medium text-foreground">No public spaces yet</p>
                  <p className="text-sm text-muted-foreground max-w-sm">
                    Public communities will appear here once created.
                  </p>
                </div>
              )}
            </TabsContent>
          </Tabs>
        )}

        {/* Infinite scroll sentinel across tabs */}
        {!debouncedQuery && (
          <div ref={sentinelRef} className="py-2 flex justify-center">
            {isFetchingMoreActive ? (
              <div className="flex items-center gap-1.5 py-2">
                <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/60 animate-bounce" />
                <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/60 animate-bounce [animation-delay:150ms]" />
                <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/60 animate-bounce [animation-delay:300ms]" />
              </div>
            ) : !canLoadMoreActiveTab && (
              <span className="text-xs text-muted-foreground">You&apos;re all caught up</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
