'use client';

import React from 'react';
import Link from 'next/link';
import { Radio } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { VerifiedBadge } from '@/components/social/verified-badge';
import { ViewerCountBadge } from './viewer-count-badge';
import type { LiveStreamDTO } from '@/lib/live-api';

interface LiveStreamCardProps {
  stream: LiveStreamDTO;
}

export function LiveStreamCard({ stream }: LiveStreamCardProps) {
  const host = stream.host;
  const displayName = host?.name || host?.username || 'Host';
  const initials = displayName.slice(0, 2).toUpperCase();

  return (
    <Link href={`/live/${stream.id}`} data-testid={`live-card-${stream.id}`}>
      <Card className="group overflow-hidden transition-all hover:border-primary/50 hover:shadow-md">
        <div className="relative aspect-video bg-gradient-to-br from-slate-900 via-zinc-900 to-slate-800 flex items-center justify-center overflow-hidden">
          {stream.thumbnailUrl ? (
            <img
              src={stream.thumbnailUrl}
              alt={stream.title}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            <Avatar className="w-16 h-16 border-2 border-white/20 shadow-lg transition-transform duration-200 group-hover:scale-105">
              <AvatarImage src={host?.avatarUrl || undefined} alt={displayName} />
              <AvatarFallback className="text-lg font-bold bg-primary/20 text-white">
                {initials}
              </AvatarFallback>
            </Avatar>
          )}

          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />

          {/* Top-left LIVE badge + Top-right Viewer Count */}
          <div className="absolute top-2.5 left-2.5">
            {stream.status === 'live' ? (
              <span className="inline-flex items-center gap-1 rounded-md bg-red-600 px-2 py-0.5 text-[10px] font-bold uppercase text-white shadow">
                <Radio className="w-3 h-3 animate-pulse" />
                LIVE
              </span>
            ) : (
              <span className="inline-flex items-center rounded-md bg-black/75 px-2 py-0.5 text-[10px] font-semibold uppercase text-white">
                ENDED
              </span>
            )}
          </div>

          <div className="absolute top-2.5 right-2.5">
            <ViewerCountBadge count={stream.viewerCount} />
          </div>

          {/* Bottom-left host avatar + title, Bottom-right category chip */}
          <div className="absolute inset-x-2.5 bottom-2.5 flex items-end justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <Avatar className="w-9 h-9 shrink-0 border-2 border-white/80 shadow">
                <AvatarImage src={host?.avatarUrl || undefined} alt={displayName} />
                <AvatarFallback className="text-xs font-semibold bg-zinc-800 text-white">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <h3 className="text-xs font-semibold text-white line-clamp-2 leading-snug drop-shadow">
                  {stream.title}
                </h3>
                <div className="flex items-center gap-1 text-[11px] text-white/80 truncate mt-0.5">
                  <span className="truncate">@{host?.username || 'host'}</span>
                  {host?.verified && <VerifiedBadge size="sm" />}
                </div>
              </div>
            </div>

            <span className="rounded-md bg-black/70 border border-white/15 px-2 py-0.5 text-[10px] font-medium capitalize text-white/95 shrink-0">
              {stream.category}
            </span>
          </div>
        </div>
      </Card>
    </Link>
  );
}
