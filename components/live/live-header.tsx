'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Copy, Flag, Loader2, MoreVertical, Radio, Share2, Square } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { VerifiedBadge } from '@/components/social/verified-badge';
import { FollowButton } from '@/components/social/FollowButton';
import { ViewerCountBadge } from './viewer-count-badge';
import type { LiveStreamDTO } from '@/lib/live-api';
import { cn } from '@/lib/utils';

interface LiveHeaderProps {
  stream: LiveStreamDTO;
  viewerCount: number;
  overlayMode?: boolean;
  isHost?: boolean;
  onEndStream?: () => void;
  endingStream?: boolean;
  onShare?: () => void;
  onCopyLink?: () => void;
  onReport?: () => void;
}

function formatElapsed(startedAt: string | null): string {
  if (!startedAt) return '00:00';
  const secs = Math.max(0, Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000));
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function LiveHeader({
  stream,
  viewerCount,
  overlayMode = false,
  isHost = false,
  onEndStream,
  endingStream = false,
  onShare,
  onCopyLink,
  onReport,
}: LiveHeaderProps) {
  const [elapsed, setElapsed] = useState(() => formatElapsed(stream.startedAt));

  useEffect(() => {
    if (stream.status !== 'live' || !stream.startedAt) return;
    const t = setInterval(() => setElapsed(formatElapsed(stream.startedAt)), 1000);
    return () => clearInterval(t);
  }, [stream.status, stream.startedAt]);

  const host = stream.host;
  const hostName = host?.name || host?.username || 'Broadcaster';
  const initial = hostName.slice(0, 2).toUpperCase();

  return (
    <div
      data-testid="live-watch-header"
      className={cn(
        'flex items-center justify-between gap-3 px-3 py-2.5 lg:px-5 lg:py-3',
        overlayMode
          ? 'bg-gradient-to-b from-black/85 via-black/45 to-transparent text-white border-b-0'
          : 'rounded-2xl border border-border/70 bg-card/95 backdrop-blur shadow-sm'
      )}
    >
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <Link
          href="/live"
          className={cn(
            'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors',
            overlayMode
              ? 'bg-black/40 text-white hover:bg-black/60'
              : 'hover:bg-muted text-muted-foreground hover:text-foreground'
          )}
          aria-label="Back to live directory"
          data-testid="live-header-back-btn"
        >
          <ArrowLeft className="w-4 h-4" />
        </Link>

        <Link
          href={host ? `/profile/${encodeURIComponent(host.username)}` : '#'}
          className="flex items-center gap-2 min-w-0"
        >
          <Avatar
            className={cn(
              'w-9 h-9 lg:w-10 lg:h-10 border shrink-0',
              stream.status === 'live' && 'ring-2 ring-red-500/80 ring-offset-2 ring-offset-background'
            )}
          >
            <AvatarImage src={host?.avatarUrl || undefined} alt={hostName} />
            <AvatarFallback className="text-xs font-semibold">{initial}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs lg:text-sm font-semibold truncate max-w-[150px] sm:max-w-xs">
                {stream.title}
              </span>
              {stream.status === 'live' ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white shrink-0">
                  <Radio className="w-2.5 h-2.5 animate-pulse" />
                  LIVE
                </span>
              ) : (
                <span className="inline-flex items-center rounded-full bg-muted px-1.5 py-0.5 text-[9px] font-semibold uppercase text-muted-foreground shrink-0">
                  ENDED
                </span>
              )}
            </div>
            <div
              className={cn(
                'flex items-center gap-1 text-[11px] truncate',
                overlayMode ? 'text-white/80' : 'text-muted-foreground'
              )}
            >
              <span className="truncate">@{host?.username || 'host'}</span>
              {host?.verified && <VerifiedBadge size="sm" />}
              <span
                className={cn(
                  'hidden sm:inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-medium capitalize',
                  overlayMode ? 'bg-white/15 text-white' : 'bg-muted text-muted-foreground'
                )}
              >
                {stream.category}
              </span>
              {stream.status === 'live' && stream.startedAt && (
                <span className="font-mono hidden sm:inline tabular-nums">• {elapsed}</span>
              )}
            </div>
          </div>
        </Link>

        {stream.hostId && (
          <div className="ml-1 shrink-0 hidden sm:block">
            <FollowButton
              userId={stream.hostId}
              initialIsFollowing={Boolean(stream.isFollowingHost)}
              size="sm"
            />
          </div>
        )}
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {isHost && stream.status === 'live' && onEndStream && (
          <Button
            type="button"
            variant="destructive"
            size="sm"
            onClick={onEndStream}
            disabled={endingStream}
            className="h-8 px-2.5 gap-1 text-xs font-semibold"
            data-testid="watch-header-end-stream-btn"
          >
            {endingStream ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Square className="w-3 h-3 fill-current" />
            )}
            <span>End</span>
          </Button>
        )}

        <ViewerCountBadge count={viewerCount} />

        {(onShare || onCopyLink || onReport || (isHost && stream.status === 'live' && onEndStream)) && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                size="icon"
                variant={overlayMode ? 'ghost' : 'outline'}
                className={cn(
                  'h-8 w-8 rounded-full',
                  overlayMode && 'text-white hover:bg-black/50 hover:text-white'
                )}
                aria-label="More stream options"
                data-testid="live-header-more-btn"
              >
                <MoreVertical className="w-4 h-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              {onShare && (
                <DropdownMenuItem onClick={onShare} className="gap-2 text-xs">
                  <Share2 className="w-3.5 h-3.5" />
                  Share stream
                </DropdownMenuItem>
              )}
              {onCopyLink && (
                <DropdownMenuItem onClick={onCopyLink} className="gap-2 text-xs">
                  <Copy className="w-3.5 h-3.5" />
                  Copy link
                </DropdownMenuItem>
              )}
              {isHost && stream.status === 'live' && onEndStream && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={onEndStream}
                    disabled={endingStream}
                    className="gap-2 text-xs text-destructive focus:text-destructive"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                    End stream
                  </DropdownMenuItem>
                </>
              )}
              {onReport && !isHost && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={onReport}
                    className="gap-2 text-xs text-destructive focus:text-destructive"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    Report stream
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </div>
  );
}
