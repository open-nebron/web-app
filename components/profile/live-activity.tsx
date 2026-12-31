'use client';

import { useEffect, useState } from 'react';
import { ArrowUpRight, Gamepad2, Music2 } from 'lucide-react';
import { useActivity } from '@/hooks/use-activity';
import { clock, timing, type Activity } from '@/lib/live-activity';
import { cn } from '@/lib/utils';

function ActivityItem({ item, inline }: { item: Activity; inline: boolean }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const time = timing(item, now);
  if (!time) return null;
  const music = item.kind === 'spotify' || item.kind === 'zenuxs';
  const Icon = music ? Music2 : Gamepad2;
  if (inline) return (
    <span className="inline-flex min-w-0 items-center gap-1 text-[11px] text-muted-foreground">
      <Icon className="size-3 shrink-0" />
      <span className="truncate">{music ? 'Listening to' : 'Playing'} {item.title}</span>
      <span className="tabular-nums shrink-0">{clock(time.elapsed)}</span>
    </span>
  );
  const href = item.kind === 'zenuxs' ? 'https://music.zenuxs.in/track/' + item.id : music ? 'https://open.spotify.com/track/' + item.id
    : item.kind === 'steam' ? 'https://store.steampowered.com/app/' + item.id : null;
  return (
    <div className="relative flex min-w-0 flex-1 basis-64 items-center gap-3 overflow-hidden rounded-2xl border border-white/10 bg-[#141414] p-3 text-white">
      <div className={cn('grid size-12 shrink-0 place-items-center overflow-hidden',
        music ? 'bg-emerald-300/10 text-emerald-300' : 'rounded-xl bg-white/[.07] text-white')}>
        {music && item.artwork ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="size-full object-contain" src={item.artwork} loading="lazy" alt="" referrerPolicy="no-referrer" />
        ) : <Icon className="size-6" />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className={cn('text-[11px] font-medium', music ? 'text-emerald-300' : 'text-neutral-300')}>
            {item.kind === 'zenuxs' ? 'Listening on Zenuxs Music' : music ? 'Listening on Spotify' : item.kind === 'steam' ? 'Playing on Steam' : 'Playing'}
          </span>
          {href && <a href={href} target="_blank" rel="noopener noreferrer" aria-label={'Open ' + item.title}
            className="text-neutral-400 hover:text-white after:absolute after:inset-0">
            <ArrowUpRight className="size-3.5" />
          </a>}
        </div>
        <p className="truncate text-sm font-semibold" title={item.title}>{item.title}</p>
        {music ? (
          <>
            <p className="truncate text-xs text-neutral-400">{item.artist}</p>
            <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/15" role="progressbar"
              aria-label="Song progress" aria-valuenow={Math.round(time.percent)}>
              <div className="h-full rounded-full bg-emerald-300 transition-[width]" style={{ width: time.percent + '%' }} />
            </div>
            <div className="mt-1 flex justify-between text-[10px] tabular-nums text-neutral-300">
              <span>{clock(time.elapsed)}</span><span>{clock(Math.ceil(time.left / 1000) * 1000)} left</span>
            </div>
          </>
        ) : <p className="text-xs tabular-nums text-neutral-400">
          First seen · {clock(time.elapsed)} ago
        </p>}
      </div>
    </div>
  );
}

export function LiveActivity({ userId, inline = false }: { userId?: string; inline?: boolean }) {
  const { data, isError } = useActivity(userId, false, !inline);
  if (isError || !data?.items?.length) return null;
  if (inline) return <ActivityItem item={data.items[0]} inline />;
  return (
    <div className="mt-3 flex min-w-0 max-w-3xl flex-wrap gap-2 empty:hidden" aria-label="Live activity">
      {data.items.map(item => <ActivityItem key={item.kind} item={item} inline={false} />)}
    </div>
  );
}
