'use client';

import * as React from 'react';
import Link from 'next/link';
import { Film, Compass, RefreshCw, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useReelsFeed, useTrendingReelsFeed, useRecordReelView } from '@/hooks/useReels';
import { useProfile } from '@/hooks/use-profile';
import { ReelCard } from './reel-card';
import { MIN_REEL_DURATION_SECONDS, MAX_REEL_DURATION_SECONDS } from '@/lib/reels-api';
import { cn } from '@/lib/utils';
import type { ReelItem } from '@/lib/types';

export type ReelsFeedTab = 'for_you' | 'following';

interface ReelsFeedProps {
  initialReel?: ReelItem | null;
  onOpenUploader?: () => void;
  activeTab?: ReelsFeedTab;
}

const MUTE_STORAGE_KEY = 'nebron:reels_muted';
const PULL_THRESHOLD_PX = 60;

export function ReelsFeed({
  initialReel,
  onOpenUploader,
  activeTab = 'for_you',
}: ReelsFeedProps) {
  const { data: myProfile } = useProfile();
  const followingFeed = useReelsFeed();
  const forYouFeed = useTrendingReelsFeed();

  const isForYou = activeTab === 'for_you';
  const recordView = useRecordReelView();
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = React.useState(0);
  const [isMuted, setIsMuted] = React.useState(true);
  const [pullPx, setPullPx] = React.useState(0);
  const [isRefreshingPull, setIsRefreshingPull] = React.useState(false);
  const [pullTimedOut, setPullTimedOut] = React.useState(false);
  const touchStartYRef = React.useRef<number | null>(null);
  const pullTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  // Persist mute preference across scroll & sessions
  React.useEffect(() => {
    try {
      const saved = localStorage.getItem(MUTE_STORAGE_KEY);
      if (saved === 'false') setIsMuted(false);
      else if (saved === 'true') setIsMuted(true);
    } catch {
      // ignore
    }
  }, []);

  const handleToggleMute = React.useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(MUTE_STORAGE_KEY, String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  React.useEffect(() => {
    return () => {
      if (pullTimeoutRef.current) clearTimeout(pullTimeoutRef.current);
    };
  }, []);

  const rawForYouReels = React.useMemo(() => {
    const trending = forYouFeed.data?.items ?? [];
    const following = followingFeed.data?.pages.flatMap((p) => p.items) ?? [];
    if (trending.length > 0) return trending;
    return following;
  }, [forYouFeed.data, followingFeed.data]);

  const rawFollowingReels = React.useMemo(
    () => followingFeed.data?.pages.flatMap((p) => p.items) ?? [],
    [followingFeed.data]
  );

  const reels = React.useMemo(() => {
    const feedItems = isForYou ? rawForYouReels : rawFollowingReels;
    if (!initialReel) return feedItems;
    return [initialReel, ...feedItems.filter((item) => item.id !== initialReel.id)];
  }, [isForYou, rawForYouReels, rawFollowingReels, initialReel]);

  const isLoading = isForYou
    ? forYouFeed.isLoading && followingFeed.isLoading
    : followingFeed.isLoading;
  const isError = isForYou
    ? forYouFeed.isError && followingFeed.isError
    : followingFeed.isError;
  const refetch = React.useCallback(
    () => (isForYou ? forYouFeed.refetch() : followingFeed.refetch()),
    [isForYou, forYouFeed, followingFeed]
  );

  const hasNextPage = isForYou ? false : followingFeed.hasNextPage;
  const isFetchingNextPage = isForYou ? false : followingFeed.isFetchingNextPage;
  const fetchNextPage = followingFeed.fetchNextPage;

  React.useEffect(() => {
    setActiveIndex(0);
    if (containerRef.current) {
      containerRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [activeTab]);

  // IntersectionObserver tracks which reel occupies >= 65% of the viewport
  React.useEffect(() => {
    const container = containerRef.current;
    if (!container || reels.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.65) {
            const idxAttr = entry.target.getAttribute('data-reel-index');
            if (idxAttr !== null) {
              const idx = Number.parseInt(idxAttr, 10);
              if (Number.isFinite(idx)) {
                setActiveIndex(idx);
              }
            }
          }
        }
      },
      {
        root: container,
        threshold: [0.5, 0.65, 0.8],
      }
    );

    const cards = container.querySelectorAll('[data-reel-index]');
    cards.forEach((c) => observer.observe(c));

    return () => observer.disconnect();
  }, [reels.length]);

  React.useEffect(() => {
    const activeReel = reels[activeIndex];
    if (!activeReel) return;

    const timer = setTimeout(() => {
      recordView(activeReel.id);
    }, 600);

    return () => clearTimeout(timer);
  }, [activeIndex, reels, recordView]);

  React.useEffect(() => {
    if (
      !isForYou &&
      reels.length > 0 &&
      activeIndex >= reels.length - 3 &&
      hasNextPage &&
      !isFetchingNextPage
    ) {
      fetchNextPage();
    }
  }, [isForYou, activeIndex, reels.length, hasNextPage, isFetchingNextPage, fetchNextPage]);

  const scrollToReelIndex = React.useCallback(
    (targetIdx: number) => {
      const container = containerRef.current;
      if (!container || targetIdx < 0 || targetIdx >= reels.length) return;
      const card = container.querySelector<HTMLElement>(`[data-reel-index="${targetIdx}"]`);
      card?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    [reels.length]
  );

  const handlePullRefresh = React.useCallback(async () => {
    setPullTimedOut(false);
    setIsRefreshingPull(true);
    if (pullTimeoutRef.current) clearTimeout(pullTimeoutRef.current);
    pullTimeoutRef.current = setTimeout(() => {
      setIsRefreshingPull(false);
      setPullTimedOut(true);
    }, 10_000);
    try {
      await refetch();
      if (pullTimeoutRef.current) clearTimeout(pullTimeoutRef.current);
      setIsRefreshingPull(false);
    } catch {
      if (pullTimeoutRef.current) clearTimeout(pullTimeoutRef.current);
      setIsRefreshingPull(false);
      setPullTimedOut(true);
    }
  }, [refetch]);

  if (isLoading && reels.length === 0) {
    return (
      <div className="h-[calc(100vh-2rem)] flex items-center justify-center px-4">
        <Skeleton className="w-full max-w-[420px] aspect-[9/16] max-h-[82vh] rounded-2xl bg-zinc-900" />
      </div>
    );
  }

  if (isError && reels.length === 0) {
    return (
      <div className="min-h-[400px] h-[calc(100vh-4rem)] flex flex-col items-center justify-center text-center px-4 md:px-6 gap-4">
        <Film className="w-12 h-12 text-muted-foreground" />
        <div className="space-y-1 max-w-sm">
          <h2 className="text-lg font-medium">Unable to load reels</h2>
          <p className="text-sm text-muted-foreground">
            Check your connection and try loading the reels feed again.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => refetch()}
          className="gap-2 border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white"
        >
          <RefreshCw className="w-4 h-4" />
          Retry
        </Button>
      </div>
    );
  }

  if (reels.length === 0) {
    return (
      <div
        data-testid="reels-empty-state"
        className="min-h-[400px] h-[calc(100vh-4rem)] flex flex-col items-center justify-center text-center px-4 md:px-6 gap-4"
      >
        <Film className="w-12 h-12 text-muted-foreground" />
        <div className="space-y-1 max-w-sm">
          <h2 className="text-lg font-medium">No reels yet</h2>
          <p className="text-sm text-muted-foreground">
            Follow creators or upload your own short vertical video reel ({MIN_REEL_DURATION_SECONDS}-{MAX_REEL_DURATION_SECONDS}s MP4).
          </p>
        </div>
        <div className="flex items-center gap-3">
          {onOpenUploader && (
            <Button onClick={onOpenUploader} data-testid="empty-upload-reel-btn">
              Upload Reel
            </Button>
          )}
          <Button
            asChild
            variant="outline"
            className="border-white/20 bg-white/10 text-white hover:bg-white/20 hover:text-white"
          >
            <Link href="/explore">
              <Compass className="w-4 h-4 mr-2" />
              Explore Creators
            </Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      data-testid="reels-feed-container"
      onTouchStart={(e) => {
        if ((containerRef.current?.scrollTop ?? 0) <= 0 && !isRefreshingPull) {
          touchStartYRef.current = e.touches[0]?.clientY ?? null;
        }
      }}
      onTouchMove={(e) => {
        if (touchStartYRef.current === null || isRefreshingPull) return;
        const dy = (e.touches[0]?.clientY ?? 0) - touchStartYRef.current;
        if (dy > 0 && (containerRef.current?.scrollTop ?? 0) <= 0) {
          setPullPx(Math.min(84, dy));
        } else {
          setPullPx(0);
        }
      }}
      onTouchEnd={() => {
        if (touchStartYRef.current !== null && pullPx >= PULL_THRESHOLD_PX) {
          void handlePullRefresh();
        }
        touchStartYRef.current = null;
        setPullPx(0);
      }}
      className="h-[calc(100vh-1rem)] overflow-y-scroll snap-y snap-mandatory scroll-smooth"
    >
      {(pullPx > 12 || isRefreshingPull || pullTimedOut) && (
        <div className="sticky top-14 z-20 flex justify-center py-2">
          {pullTimedOut ? (
            <button
              type="button"
              onClick={() => void handlePullRefresh()}
              className="px-3 py-1 rounded-full bg-black/70 text-xs text-red-300 backdrop-blur-sm border border-white/15"
            >
              Refresh timed out, tap to retry
            </button>
          ) : (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-black/70 text-xs text-white/90 backdrop-blur-sm border border-white/15">
              <RefreshCw
                className={cn('w-3.5 h-3.5', isRefreshingPull && 'animate-spin')}
              />
              <span>{isRefreshingPull ? 'Refreshing...' : 'Pull to refresh'}</span>
            </div>
          )}
        </div>
      )}

      {reels.map((reel, index) => (
        <ReelCard
          key={reel.id}
          reel={reel}
          index={index}
          isActive={index === activeIndex}
          shouldLoad={Math.abs(index - activeIndex) <= 1}
          preloadMode={index === activeIndex + 1 ? 'auto' : 'metadata'}
          isMuted={isMuted}
          onToggleMute={handleToggleMute}
          onPrevReel={index > 0 ? () => scrollToReelIndex(index - 1) : undefined}
          onNextReel={index < reels.length - 1 ? () => scrollToReelIndex(index + 1) : undefined}
          currentUserId={myProfile?.userId}
        />
      ))}

      {isFetchingNextPage && (
        <div className="py-6 flex justify-center">
          <Skeleton className="w-full max-w-[420px] h-24 rounded-xl bg-zinc-900" />
        </div>
      )}

      {!hasNextPage && reels.length > 0 && (
        <div
          data-testid="reels-end-of-feed"
          className="snap-start py-10 flex flex-col items-center justify-center gap-2 text-center text-white/70 px-4"
        >
          <CheckCircle2 className="w-6 h-6 text-white/60" />
          <p className="text-sm font-medium text-white">You&apos;ve seen everything</p>
          <p className="text-xs text-white/60">Come back tomorrow for new reels.</p>
        </div>
      )}
    </div>
  );
}
