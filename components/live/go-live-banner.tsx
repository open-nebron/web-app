'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Eye, Radio } from 'lucide-react';
import { formatCompactViewerCount, liveApi, type LiveStreamDTO } from '@/lib/live-api';
import { useLiveStore } from '@/lib/live-store';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { VerifiedBadge } from '@/components/social/verified-badge';

export function GoLiveBanner() {
  const activeFollowedStreams = useLiveStore((s) => s.activeFollowedStreams);

  const { data: streams = [] } = useQuery<LiveStreamDTO[]>({
    queryKey: ['live-streams', 'live'],
    queryFn: () => liveApi.listStreams({ status: 'live', limit: 20 }),
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    staleTime: 60_000,
  });

  const followedStream = streams.find((s) => s.isFollowingHost) || null;
  const wsBannerNotice =
    !followedStream && activeFollowedStreams.length > 0
      ? activeFollowedStreams[0]
      : null;

  if (streams.length === 0 && !wsBannerNotice) return null;

  const prioritized = [...streams]
    .sort((a, b) => {
      const aFollow = a.isFollowingHost ? 1 : 0;
      const bFollow = b.isFollowingHost ? 1 : 0;
      if (bFollow !== aFollow) return bFollow - aFollow;
      return b.viewerCount - a.viewerCount;
    })
    .slice(0, 3);

  const spotlightStreamId = followedStream?.id || wsBannerNotice?.streamId;
  const spotlightName =
    followedStream?.host?.name ||
    followedStream?.host?.username ||
    wsBannerNotice?.name ||
    wsBannerNotice?.username;
  const spotlightUsername =
    followedStream?.host?.username || wsBannerNotice?.username;
  const spotlightTitle = followedStream?.title || wsBannerNotice?.title;
  const spotlightAvatar =
    followedStream?.host?.avatarUrl || wsBannerNotice?.avatarUrl || undefined;

  return (
    <section
      aria-label="Active live streams"
      data-testid="go-live-banner"
      className="space-y-3"
    >
      {spotlightStreamId && spotlightUsername && (
        <Link
          href={`/live/${spotlightStreamId}`}
          data-testid="followed-host-live-feed-banner"
          className="flex items-center justify-between gap-3 rounded-lg border border-[color:var(--home-live)]/30 bg-[color:var(--home-live-soft)] px-3.5 py-2.5 transition-colors hover:border-[color:var(--home-live)]/50"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar className="w-8 h-8 ring-2 ring-[color:var(--home-live)] shrink-0">
              <AvatarImage src={spotlightAvatar} alt={spotlightUsername} />
              <AvatarFallback className="text-[11px] font-bold">
                {spotlightUsername.slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="min-w-0 text-xs">
              <p className="font-semibold text-foreground truncate flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[color:var(--home-live)] font-semibold">
                  <span className="w-1.5 h-1.5 rounded-full bg-[color:var(--home-live)] animate-pulse" />
                  Live
                </span>
                <span className="truncate">{spotlightName}</span>
              </p>
              {spotlightTitle && (
                <p className="text-[11px] text-muted-foreground truncate">
                  {spotlightTitle}
                </p>
              )}
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            className="h-7 px-3 text-xs bg-[color:var(--home-live)] hover:opacity-90 text-white shrink-0"
          >
            Watch
          </Button>
        </Link>
      )}

      {prioritized.length > 0 && (
        <div className="rounded-xl border border-[color:var(--home-hairline)] bg-[color:var(--home-surface)] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Radio className="w-3.5 h-3.5 text-[color:var(--home-live)]" />
              <span className="font-display text-foreground font-semibold">Live now</span>
              <span className="tabular-nums text-[11px] text-muted-foreground">
                · {prioritized.length}
              </span>
            </div>
            <Link
              href="/live"
              className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              View all
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {prioritized.map((stream) => {
              const host = stream.host;
              const label = host?.name || host?.username || 'User';
              return (
                <Link
                  key={stream.id}
                  href={`/live/${stream.id}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[color:var(--home-hairline)] bg-[color:var(--home-surface-subtle)]/50 px-3 py-2 transition-colors hover:bg-[color:var(--home-surface-subtle)]"
                  data-testid={`live-strip-item-${stream.id}`}
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <div className="relative shrink-0">
                      <Avatar className="w-9 h-9 ring-2 ring-[color:var(--home-live)]">
                        <AvatarImage src={host?.avatarUrl || undefined} alt={label} />
                        <AvatarFallback className="text-xs font-semibold">
                          {label.slice(0, 2).toUpperCase()}
                        </AvatarFallback>
                      </Avatar>
                      <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded bg-[color:var(--home-live)] px-1 text-[8px] font-semibold uppercase text-white">
                        LIVE
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1 text-xs font-semibold text-foreground truncate">
                        <span className="truncate">{label}</span>
                        {host?.verified && <VerifiedBadge size="sm" />}
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground min-w-0">
                        <span className="truncate">{stream.title}</span>
                        <span className="inline-flex items-center gap-0.5 shrink-0 font-medium tabular-nums">
                          <Eye className="w-3 h-3" />
                          {formatCompactViewerCount(stream.viewerCount)}
                        </span>
                      </div>
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-7 px-2.5 text-[11px] shrink-0"
                  >
                    Watch
                  </Button>
                  </Link>
                );
              })}
            </div>
          </div>
        )}
      </section>
    );
  }
