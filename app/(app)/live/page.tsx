'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Compass, Loader2, Plus, Radio, RefreshCw, Square, Users } from 'lucide-react';
import { AppHeader } from '@/components/layout/app-header';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { LiveStreamCard } from '@/components/live/live-stream-card';
import { EndStreamConfirmModal } from '@/components/live/live-host-modals';
import { SuggestedUsersWidget } from '@/components/social/SuggestedUsersWidget';
import { liveApi, type LiveStreamCategory } from '@/lib/live-api';
import { useAuthStore } from '@/lib/auth-store';
import { useLiveStore } from '@/lib/live-store';
import { toast } from '@/components/ui/use-toast';
import { cn } from '@/lib/utils';

type FeedFilterTab = 'all' | 'following' | LiveStreamCategory;

const FILTER_TABS: Array<{ value: FeedFilterTab; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'following', label: 'Following' },
  { value: 'talk', label: 'Talk' },
  { value: 'gaming', label: 'Gaming' },
  { value: 'music', label: 'Music' },
  { value: 'education', label: 'Education' },
  { value: 'other', label: 'Other' },
];

export default function LiveDirectoryPage() {
  const queryClient = useQueryClient();
  const currentUserId = useAuthStore((s) => s.user?.userId);
  const [activeTab, setActiveTab] = useState<FeedFilterTab>('all');
  const [limit, setLimit] = useState(18);
  const [endConfirmOpen, setEndConfirmOpen] = useState(false);
  const [endingStream, setEndingStream] = useState(false);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const selectedCategory: LiveStreamCategory | undefined =
    activeTab !== 'all' && activeTab !== 'following' ? activeTab : undefined;

  const { data: streams = [], isLoading, refetch, isFetching } = useQuery({
    queryKey: ['live-streams', 'directory', selectedCategory ?? 'all', limit],
    queryFn: () =>
      liveApi.listStreams({
        status: 'live',
        category: selectedCategory,
        limit,
      }),
    staleTime: 25_000,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });

  const { data: myStreams = [], refetch: refetchMyStreams } = useQuery({
    queryKey: ['live-streams', 'mine', currentUserId],
    queryFn: () => liveApi.listUserStreams(currentUserId!, 5),
    enabled: Boolean(currentUserId),
    staleTime: 25_000,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });

  const myLiveStream = useMemo(
    () =>
      (currentUserId
        ? streams.find((s) => s.hostId === currentUserId && s.status === 'live') ??
          myStreams.find((s) => s.status === 'live' || s.status === 'scheduled') ??
          null
        : null),
    [streams, myStreams, currentUserId]
  );

  const handleEndMyLive = async () => {
    if (!myLiveStream || endingStream) return;
    setEndingStream(true);
    try {
      await liveApi.endStream(myLiveStream.id, 'host_ended');
      setEndConfirmOpen(false);
      useLiveStore.getState().onLiveEnded(myLiveStream.id);
      await queryClient.invalidateQueries({ queryKey: ['live-streams'] });
      await Promise.all([refetch(), refetchMyStreams()]);
      toast({ title: 'Stream ended', description: 'Your live broadcast has been stopped.' });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Failed to end stream',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setEndingStream(false);
    }
  };

  const visibleStreams = useMemo(() => {
    const filtered =
      activeTab === 'following' ? streams.filter((s) => Boolean(s.isFollowingHost)) : streams;
    return [...filtered].sort((a, b) => b.viewerCount - a.viewerCount);
  }, [streams, activeTab]);

  // Infinite scroll trigger when scrolling near bottom and server returned a full page
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || streams.length < limit || limit >= 50) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && !isFetching) {
          setLimit((prev) => Math.min(50, prev + 12));
        }
      },
      { rootMargin: '160px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [streams.length, limit, isFetching]);

  return (
    <div>
      <AppHeader title="Live" />

      <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <Radio className="w-5 h-5 text-red-500 animate-pulse" />
              Live Streams
            </h1>
            <p className="text-sm text-muted-foreground">
              Watch live broadcasts from creators or go live from your browser or OBS.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => refetch()}
              disabled={isFetching}
              className="gap-1.5"
            >
              <RefreshCw className={cn('w-3.5 h-3.5', isFetching && 'animate-spin')} />
              Refresh
            </Button>
            <Button
              asChild
              size="sm"
              className="gap-1.5 bg-red-600 hover:bg-red-700 text-white"
              data-testid="go-live-cta"
            >
              <Link href="/live/create">
                <Plus className="w-4 h-4" />
                Go Live
              </Link>
            </Button>
          </div>
        </div>

        {/* Active Broadcast Host Banner */}
        {myLiveStream && (
          <div
            data-testid="my-active-live-banner"
            className="rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-red-600 dark:text-red-400 flex items-center gap-1.5">
                <Radio className="w-3.5 h-3.5 animate-pulse" />
                {myLiveStream.status === 'scheduled'
                  ? 'You have a pending scheduled stream'
                  : 'You are currently live'}
              </p>
              <p className="text-sm font-semibold truncate">
                {myLiveStream.title} · {myLiveStream.viewerCount.toLocaleString()} watching
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button asChild size="sm" variant="outline">
                <Link href="/live/create">Manage</Link>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                onClick={() => setEndConfirmOpen(true)}
                disabled={endingStream}
                className="gap-1.5 font-semibold"
                data-testid="directory-end-stream-btn"
              >
                {endingStream ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Square className="w-3.5 h-3.5 fill-current" />
                )}
                End Stream
              </Button>
            </div>
          </div>
        )}

        {/* All / Following / Categories tabs */}
        <div className="flex flex-wrap items-center gap-2" data-testid="live-filter-tabs">
          {FILTER_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => {
                setActiveTab(tab.value);
                setLimit(18);
              }}
              data-testid={`live-filter-tab-${tab.value}`}
              className={cn(
                'px-3 py-1.5 rounded-full text-xs font-medium border transition-colors',
                activeTab === tab.value
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-card text-muted-foreground hover:text-foreground'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="space-y-2">
                <Skeleton className="aspect-video w-full rounded-xl" />
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/2" />
              </div>
            ))}
          </div>
        ) : visibleStreams.length === 0 ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            <div
              data-testid="live-empty-state"
              className="lg:col-span-2 rounded-xl border border-dashed p-10 text-center space-y-4 bg-card/50"
            >
              <div className="mx-auto w-14 h-14 rounded-full bg-red-500/10 flex items-center justify-center">
                <Radio className="w-7 h-7 text-red-500" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-base font-semibold">
                  {activeTab === 'following'
                    ? 'No followed creators are live right now'
                    : 'No one is live right now'}
                </h2>
                <p className="text-sm text-muted-foreground max-w-md mx-auto">
                  Follow creators to catch their broadcasts in your live feed, or start streaming
                  yourself right now.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <Button asChild size="sm" className="gap-1.5 bg-red-600 hover:bg-red-700 text-white">
                  <Link href="/live/create">
                    <Plus className="w-4 h-4" />
                    Go live
                  </Link>
                </Button>
                {activeTab === 'following' ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setActiveTab('all')}
                    className="gap-1.5"
                  >
                    <Compass className="w-4 h-4" />
                    Browse all live
                  </Button>
                ) : (
                  <Button asChild size="sm" variant="outline" className="gap-1.5">
                    <Link href="/explore">
                      <Users className="w-4 h-4" />
                      Follow creators to see them here
                    </Link>
                  </Button>
                )}
              </div>
            </div>

            <div className="lg:col-span-1">
              <SuggestedUsersWidget />
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {visibleStreams.map((stream) => (
                <LiveStreamCard key={stream.id} stream={stream} />
              ))}
            </div>
            <div ref={sentinelRef} className="h-4" aria-hidden="true" />
          </>
        )}
      </div>

      {myLiveStream && (
        <EndStreamConfirmModal
          open={endConfirmOpen}
          onOpenChange={setEndConfirmOpen}
          viewerCount={myLiveStream.viewerCount}
          ending={endingStream}
          onConfirmEnd={handleEndMyLive}
        />
      )}
    </div>
  );
}
