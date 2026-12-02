'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Plus, Radio, RefreshCw } from 'lucide-react';
import { AppHeader } from '@/components/layout/app-header';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { LiveStreamCard } from '@/components/live/live-stream-card';
import { liveApi, type LiveStreamCategory } from '@/lib/live-api';
import { cn } from '@/lib/utils';

const CATEGORIES: Array<{ value: 'all' | LiveStreamCategory; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'gaming', label: 'Gaming' },
  { value: 'music', label: 'Music' },
  { value: 'talk', label: 'Talk' },
  { value: 'education', label: 'Education' },
  { value: 'other', label: 'Other' },
];

export default function LiveDirectoryPage() {
  const [category, setCategory] = useState<'all' | LiveStreamCategory>('all');

  const { data: streams = [], isLoading, refetch, isFetching } = useQuery({
    queryKey: ['live-streams', 'directory', category],
    queryFn: () =>
      liveApi.listStreams({
        status: 'live',
        category: category === 'all' ? undefined : category,
        limit: 30,
      }),
    refetchInterval: 15_000,
  });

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
              Watch active broadcasts or start your own live stream from browser or OBS.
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
            <Button asChild size="sm" className="gap-1.5 bg-red-600 hover:bg-red-700 text-white" data-testid="go-live-cta">
              <Link href="/live/create">
                <Plus className="w-4 h-4" />
                Go Live
              </Link>
            </Button>
          </div>
        </div>

        {/* Category Filter */}
        <div className="flex flex-wrap items-center gap-2">
          {CATEGORIES.map((c) => (
            <button
              key={c.value}
              type="button"
              onClick={() => setCategory(c.value)}
              className={cn(
                'px-3 py-1.5 rounded-full text-xs font-medium border transition-colors',
                category === c.value
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-card text-muted-foreground hover:text-foreground'
              )}
            >
              {c.label}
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
        ) : streams.length === 0 ? (
          <div
            data-testid="live-empty-state"
            className="rounded-xl border border-dashed p-12 text-center space-y-3 bg-card/50"
          >
            <Radio className="w-10 h-10 text-muted-foreground mx-auto" />
            <h2 className="text-base font-semibold">No live streams right now</h2>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              Be the first to go live! Broadcast directly from your webcam or stream via OBS RTMP.
            </p>
            <Button asChild size="sm" className="gap-1.5 bg-red-600 hover:bg-red-700 text-white">
              <Link href="/live/create">
                <Plus className="w-4 h-4" />
                Start Broadcast
              </Link>
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {streams.map((stream) => (
              <LiveStreamCard key={stream.id} stream={stream} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
