'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Play, Radio } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { liveApi } from '@/lib/live-api';
import { cn } from '@/lib/utils';

interface LiveStreamChatCardProps {
  streamId: string;
  isSelf?: boolean;
}

export function LiveStreamChatCard({ streamId, isSelf = false }: LiveStreamChatCardProps) {
  const { data: stream, isError } = useQuery({
    queryKey: ['live-stream-chat-card', streamId],
    queryFn: () => liveApi.getStream(streamId),
    staleTime: 30_000,
    retry: false,
  });

  if (isError && !stream) {
    return (
      <Link
        href={`/live/${streamId}`}
        data-testid={`chat-live-card-${streamId}`}
        className={cn(
          'mt-1.5 flex items-center justify-between gap-2 rounded-xl border p-2.5 text-xs transition-colors',
          isSelf
            ? 'bg-primary-foreground/10 border-primary-foreground/25 text-primary-foreground'
            : 'bg-background border-border text-foreground hover:border-primary/40'
        )}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Radio className="w-4 h-4 text-red-500 shrink-0" />
          <span className="font-medium truncate">Nebron Live Broadcast</span>
        </div>
        <span className="font-semibold underline shrink-0">Watch stream</span>
      </Link>
    );
  }

  const host = stream?.host;
  const hostName = host?.name || host?.username || 'Broadcaster';
  const isEnded = stream?.status === 'ended';

  return (
    <div
      data-testid={`chat-live-card-${streamId}`}
      className={cn(
        'mt-2 rounded-xl border overflow-hidden max-w-xs transition-colors',
        isSelf
          ? 'bg-primary-foreground/10 border-primary-foreground/25 text-primary-foreground'
          : 'bg-background border-border text-foreground'
      )}
    >
      <div className="relative aspect-video bg-zinc-950 flex items-center justify-center overflow-hidden">
        {stream?.thumbnailUrl ? (
          <img
            src={stream.thumbnailUrl}
            alt={stream.title}
            className="w-full h-full object-cover"
          />
        ) : (
          <Avatar className="w-11 h-11 border border-white/25">
            <AvatarImage src={host?.avatarUrl || undefined} alt={hostName} />
            <AvatarFallback className="text-xs font-bold bg-zinc-800 text-white">
              {hostName.slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
        )}

        <div className="absolute top-2 left-2">
          {isEnded ? (
            <span className="rounded bg-black/75 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-white">
              ENDED
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded bg-red-600 px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
              <Radio className="w-2.5 h-2.5 animate-pulse" />
              LIVE
            </span>
          )}
        </div>
      </div>

      <div className="p-2.5 space-y-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold line-clamp-1">
            {stream?.title || 'Live Broadcast'}
          </p>
          <p
            className={cn(
              'text-[11px] truncate',
              isSelf ? 'text-primary-foreground/75' : 'text-muted-foreground'
            )}
          >
            @{host?.username || 'host'}
          </p>
        </div>

        <Button asChild size="sm" variant={isSelf ? 'secondary' : 'default'} className="w-full h-7 text-xs gap-1.5">
          <Link href={`/live/${streamId}`}>
            <Play className="w-3 h-3 fill-current" />
            {isEnded ? 'View stream summary' : 'Watch stream'}
          </Link>
        </Button>
      </div>
    </div>
  );
}
