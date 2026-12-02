'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Radio } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { VerifiedBadge } from '@/components/social/verified-badge';
import { ViewerCountBadge } from './viewer-count-badge';
import type { LiveStreamDTO } from '@/lib/live-api';

interface LiveHeaderProps {
  stream: LiveStreamDTO;
  viewerCount: number;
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

export function LiveHeader({ stream, viewerCount }: LiveHeaderProps) {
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
    <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-card/90 backdrop-blur px-4 py-3">
      <div className="flex items-center gap-3 min-w-0">
        <Link
          href="/live"
          className="inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
          aria-label="Back to live directory"
        >
          <ArrowLeft className="w-4 h-4" />
        </Link>

        <Link href={host ? `/${host.username}` : '#'} className="flex items-center gap-2.5 min-w-0">
          <Avatar className="w-9 h-9 border">
            <AvatarImage src={host?.avatarUrl || undefined} alt={hostName} />
            <AvatarFallback className="text-xs font-semibold">{initial}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-sm font-semibold truncate">{stream.title}</span>
              {stream.status === 'live' ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold uppercase text-white shrink-0">
                  <Radio className="w-3 h-3 animate-pulse" />
                  LIVE
                </span>
              ) : (
                <span className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-[10px] font-semibold uppercase text-muted-foreground shrink-0">
                  ENDED
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 text-xs text-muted-foreground truncate">
              <span className="truncate">@{host?.username || 'host'}</span>
              {host?.verified && <VerifiedBadge size="sm" />}
              <span className="capitalize">• {stream.category}</span>
              {stream.status === 'live' && stream.startedAt && (
                <span className="font-mono">• {elapsed}</span>
              )}
            </div>
          </div>
        </Link>
      </div>

      <div className="flex items-center gap-2">
        <ViewerCountBadge count={viewerCount} />
      </div>
    </div>
  );
}
