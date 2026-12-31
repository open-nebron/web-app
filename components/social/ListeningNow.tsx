'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowUpRight, AudioLines } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/lib/auth-store';
import { clock, timing, type TrackActivity } from '@/lib/live-activity';
import { TrackCover } from '@/components/profile/track-cover';

type Listener = { username: string; track: TrackActivity };

export function ListeningNow() {
  const viewer = useAuthStore(s => s.user?.userId);
  const [desktop, setDesktop] = useState(false);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const media = matchMedia('(min-width: 1024px)');
    const refresh = () => setDesktop(media.matches);
    refresh();
    media.addEventListener('change', refresh);
    return () => media.removeEventListener('change', refresh);
  }, []);
  const { data, isError } = useQuery({
    queryKey: ['following-music', viewer],
    queryFn: ({ signal }) => apiFetch<{ listeners: Listener[] }>('/api/core/me/activity/following-music',
      { signal, cache: 'no-store' }),
    enabled: desktop && Boolean(viewer), retry: false, refetchInterval: 5000, gcTime: 15000,
  });
  useEffect(() => {
    if (!desktop || !data?.listeners.length) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [desktop, data?.listeners.length]);
  if (!desktop || isError || !data?.listeners.length) return null;
  const rows = data.listeners.map(({ username, track }) => {
    const time = timing(track, now);
    if (!time) return null;
    return <div key={username} className="flex items-center gap-3 py-2">
      <TrackCover item={track}/>
      <div className="min-w-0 flex-1">
        <Link href={'/'+encodeURIComponent(username)} className="block truncate text-xs text-muted-foreground hover:underline">@{username}</Link>
        <a target="_blank" rel="noopener noreferrer" href={'https://music.zenuxs.in/track/'+track.id}
          className="flex items-center gap-1 text-sm font-semibold hover:underline" title={track.title}>
          <span className="truncate">{track.title}</span><ArrowUpRight className="size-3 shrink-0"/>
        </a>
        <div className="flex justify-between gap-2 text-xs text-muted-foreground">
          <span className="truncate">{track.artist}</span><span className="tabular-nums">{clock(time.elapsed)}</span>
        </div>
        <div className="mt-1.5 h-0.5 rounded bg-foreground/10">
          <div className="h-full rounded bg-foreground/70" style={{width:time.percent+'%'}}/>
        </div>
      </div>
    </div>;
  }).filter(Boolean);
  if (!rows.length) return null;
  return <section aria-label="Listening now" className="rounded-xl border border-[color:var(--home-hairline)] bg-[color:var(--home-surface)] px-4 py-3">
    <h2 className="mb-1 flex items-center gap-2 text-sm font-semibold"><AudioLines className="size-4"/>Listening now</h2>
    <div className="max-h-64 overflow-y-auto">{rows}</div>
  </section>;
}
