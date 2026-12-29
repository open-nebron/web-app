'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Gamepad2 } from 'lucide-react';
import { useActivity, useGameDetection } from '@/hooks/use-activity';
import { useAuthStore } from '@/lib/auth-store';
import { apiFetch } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/use-toast';
import { LiveActivity } from './live-activity';
import type { ActivityProvider } from '@/lib/live-activity';

function useUpdate(path: string, method: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (data: object) => apiFetch('/api/core/me/activity' + path, { method, body: JSON.stringify(data) }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['live-activity'] }),
    onError: () => toast({ title: 'Could not update activity. Try again.', variant: 'destructive' }),
  });
}

export function ProviderSharing({ provider }: { provider: ActivityProvider }) {
  const userId = useAuthStore(s => s.user?.userId);
  const { data, isLoading, isError } = useActivity(userId);
  const update = useUpdate('', 'PATCH');
  const enabled = Boolean(data?.enabled?.includes(provider));
  return (
    <div className="mx-4 flex items-center justify-between gap-3 border-t py-3 text-sm">
      <span>{data?.errors?.includes(provider) ? 'Activity unavailable. Try reconnecting.' :
        provider === 'spotify' ? 'Share what I’m listening to' : 'Share my current Steam game'}</span>
      <Button role="switch" aria-label={'Share ' + provider + ' activity'} aria-checked={enabled}
        disabled={isLoading || isError || update.isPending} size="sm" variant={enabled ? 'default' : 'outline'}
        onClick={() => update.mutate({ provider, enabled: !enabled })}>{enabled ? 'On' : 'Off'}</Button>
    </div>
  );
}

export function ActivitySettings() {
  const userId = useAuthStore(s => s.user?.userId);
  const { data } = useActivity(userId);
  const [title, setTitle] = useState('');
  const update = useUpdate('/game', 'PUT');
  const detection = useGameDetection();
  return (
    <section className="rounded-2xl border bg-card p-4 sm:p-5">
      <h2 className="text-base font-semibold">Live activity</h2>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        Activity appears on your profile and in chats while you’re online. Your presence and profile privacy settings apply.
      </p>
      <LiveActivity userId={userId} />
      {detection.supported && (
        <label className="mt-4 flex cursor-pointer items-center justify-between gap-4 border-t pt-4 text-sm">
          <span>Detect and share games on this device
            <span className="mt-1 block text-xs text-muted-foreground">Checks running apps locally. Only a recognized game title is sent.</span>
          </span>
          <input type="checkbox" checked={detection.enabled} onChange={detection.toggle} className="size-4 shrink-0 accent-foreground" />
        </label>
      )}
      <form className="mt-4 border-t pt-4" onSubmit={event => {
        event.preventDefault();
        if (title.trim()) update.mutate({ title: title.trim() }, { onSuccess: () => setTitle('') });
      }}>
        <label className="flex items-center gap-2 text-sm font-medium" htmlFor="game-title"><Gamepad2 className="size-4" /> Game status</label>
        <div className="mt-2 flex gap-2">
          <Input id="game-title" className="min-w-0 flex-1" maxLength={80} placeholder="What are you playing?"
            value={title} onChange={e => setTitle(e.target.value)} />
          <Button disabled={!title.trim() || update.isPending}>{data?.manual ? 'Update' : 'Start'}</Button>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Manual status expires after four hours. Detected games take priority.</p>
        {data?.manual && <div className="mt-2 flex items-center justify-between gap-2 text-sm">
          <span className="truncate">{data.manual.title}</span>
          <Button type="button" size="sm" variant="outline" disabled={update.isPending}
            onClick={() => update.mutate({ title: null })}>Stop sharing</Button>
        </div>}
      </form>
    </section>
  );
}
