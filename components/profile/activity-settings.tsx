'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Gamepad2, Music2, X } from 'lucide-react';
import { useActivity, useActivityPrivacy, useGameDetection } from '@/hooks/use-activity';
import { useAuthStore } from '@/lib/auth-store';
import { apiFetch } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/use-toast';
import { LiveActivity } from './live-activity';
import { gameVisible, sameGame, updateRules, type ActivityProvider, type ActivityPrivacy, type Audience, type DetectedGame, type PrivacyResponse } from "@/lib/live-activity";
import { socialApi } from "@/lib/social-api";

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

function People({ label, ids, people, onChange }: {
  label: string; ids: string[]; people: PrivacyResponse['people']; onChange: (ids: string[]) => void;
}) {
  const userId = useAuthStore(s => s.user?.userId);
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQuery(input.trim()), 250);
    return () => clearTimeout(timer);
  }, [input]);
  const search = useQuery({
    queryKey: ['activity-search', userId, query],
    queryFn: () => socialApi.searchUsers(query, 8),
    enabled: !!query && query === input.trim(),
    retry: false,
  });
  const matches = search.data?.filter(p => p.userId !== userId && !ids.includes(p.userId));
  return <div className="mt-3">
    <label className="text-xs font-medium">{label}
      <Input className="mt-1" placeholder="Search by username" value={input} disabled={ids.length >= 200}
        onChange={e => setInput(e.target.value)} />
    </label>
    {query && query === input.trim() && <div className="mt-1 rounded-xl border p-2 text-sm">
      {search.isError ? 'Search unavailable' : search.isFetching ? 'Searching…' : matches?.length ?
        matches.map(person => <button key={person.userId} type="button"
          className="block w-full truncate rounded-lg px-2 py-1 text-left hover:bg-muted"
          onClick={() => { onChange([...ids, person.userId]); setInput(''); }}>@{person.username}</button>) : 'No matches'}
    </div>}
    <div className="mt-2 flex flex-wrap gap-1 empty:hidden">
      {ids.map(id => <button key={id} type="button" onClick={() => onChange(ids.filter(v => v !== id))}
        className="flex max-w-full items-center gap-2 rounded-full bg-muted px-3 py-1 text-xs">
        <span className="truncate">@{people.find(p => p.userId === id)?.username ?? id}</span>
        <X className="size-3 shrink-0" aria-label="Remove" />
      </button>)}
    </div>
  </div>;
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: () => void }) {
  return <button type="button" role="switch" aria-label={label} aria-checked={checked} onClick={onChange}
    className={'flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ' +
      (checked ? 'bg-foreground' : 'bg-muted-foreground/40')}>
    <span className={'size-4 rounded-full bg-background transition-transform ' + (checked ? 'translate-x-4' : '')} />
  </button>;
}

function GameControls({ data, detected, save }: {
  data: PrivacyResponse; detected?: DetectedGame; save: (patch: Partial<ActivityPrivacy>) => void;
}) {
  const detection = useGameDetection();
  const [filter, setFilter] = useState('');
  const { settings, desktopGames } = data;
  const games: DetectedGame[] = [...settings.rules];
  for (const game of desktopGames) if (!games.some(g => sameGame(g, game))) games.push(game);
  const results = games.filter(g => !sameGame(g, detected ?? { title: '' }) &&
    g.title.toLowerCase().includes(filter.trim().toLowerCase()));
  const row = (game: DetectedGame, playing = false) => {
    const visible = gameVisible(settings, game);
    return <div key={game.title} className="flex items-center justify-between gap-3 py-2">
      <div className="min-w-0">
        {playing && <p className="text-xs text-muted-foreground">Detected now · {visible ? 'Allowed' : 'Hidden'}</p>}
        <p className="truncate font-medium">{game.title}</p>
      </div>
      {settings.rules.some(rule => sameGame(rule, game)) &&
        <button type="button" className="ml-auto text-xs text-muted-foreground hover:underline"
          onClick={() => save({ rules: updateRules(settings, game) })}>Reset</button>}
      <Toggle label={'Show ' + game.title} checked={visible}
        onChange={() => save({ rules: updateRules(settings, game, !visible) })} />
    </div>;
  };
  return <div className="mt-4 space-y-3 border-t pt-4">
    {detection.supported ? <div className="flex items-center justify-between gap-4">
      <div>Automatically detect games on this device
        <p className="mt-1 text-xs text-muted-foreground">Checks locally and sends only a recognized game ID to Nebron.</p>
      </div>
      <Toggle label="Automatically detect games" checked={detection.enabled} onChange={detection.toggle} />
    </div> : <p className="text-xs leading-relaxed text-muted-foreground">
      Use the Nebron desktop app to detect running games. In a browser, detection requires a connected Steam account.
    </p>}
    {detected && <div className="rounded-xl bg-muted/60 px-3">{row(detected, true)}</div>}
    <div className="flex items-center justify-between gap-3">
      <span>Show newly detected games by default</span>
      <Toggle label="Show new games" checked={settings.showNewGames}
        onChange={() => save({ showNewGames: !settings.showNewGames })} />
    </div>
    <details>
      <summary className="cursor-pointer text-sm font-medium">Game visibility · {settings.rules.length} customized</summary>
      <p className="my-2 text-xs text-muted-foreground">Reset a game to use the default. Steam titles also appear while you play.</p>
      <Input type="search" placeholder="Filter games" value={filter} onChange={e => setFilter(e.target.value)} />
      <div className="mt-2 max-h-60 divide-y overflow-y-auto pr-2">
        {results.length ? results.map(g => row(g)) : <p className="py-2 text-xs">No other games match.</p>}
      </div>
    </details>
  </div>;
}

export function ActivitySettings() {
  const userId = useAuthStore(s => s.user?.userId);
  const { data: activity } = useActivity(userId);
  const { data, isError, refetch } = useActivityPrivacy();
  const [tab, setTab] = useState<'games' | 'music'>('games');
  const client = useQueryClient();
  const update = useMutation({
    mutationFn: (settings: ActivityPrivacy) => apiFetch('/api/core/me/activity/privacy',
      { method: 'PUT', body: JSON.stringify(settings) }),
    onSuccess: async (_, settings) => {
      const queryKey = ['activity-privacy', userId];
      client.setQueryData(queryKey, { ...data, settings });
      await Promise.all([client.invalidateQueries({ queryKey }), client.invalidateQueries({ queryKey: ['live-activity'] })]);
    },
    onError: () => toast({ title: 'Privacy changes were not saved. Try again.', variant: 'destructive' }),
  });
  if (!data) return isError ? <Button variant="outline" onClick={() => refetch()}>Retry activity settings</Button> :
    <p className="text-sm text-muted-foreground">Loading activity settings…</p>;
  const { settings, people } = data;
  const policy = settings[tab];
  const save = (patch: Partial<ActivityPrivacy>) => update.mutate({ ...settings, ...patch });
  const edit = (patch: Partial<Audience>) => save({ [tab]: { ...policy, ...patch } });
  return <section className="rounded-2xl border bg-card p-4 text-sm sm:p-5">
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-base font-semibold">Live activity</h2>
      <Button size="sm" variant={settings.paused ? 'default' : 'outline'} disabled={update.isPending}
        onClick={() => save({ paused: !settings.paused })}>{settings.paused ? 'Resume sharing' : 'Pause sharing'}</Button>
    </div>
    <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{settings.paused ?
      'Sharing is paused for everyone. Only you can see this preview.' :
      'Your preview is private. Others see activity only while you’re online and your profile and presence settings allow it.'}</p>
    <LiveActivity userId={userId} />
    <div className="my-4 flex rounded-xl bg-muted/60 p-1">
      {(['games', 'music'] as const).map(key => <button type="button" key={key} aria-pressed={tab === key}
        className="flex flex-1 items-center justify-center gap-2 rounded-lg py-2 text-muted-foreground transition-colors aria-pressed:bg-background aria-pressed:text-foreground"
        onClick={() => setTab(key)}>{key === 'games' ? <><Gamepad2 size={16} /> Games</> : <><Music2 size={16} /> Music</>}</button>)}
    </div>
    <fieldset key={tab} disabled={update.isPending} className="min-w-0">
      <label className="flex flex-wrap items-center justify-between gap-2">Who can see my {tab}?
        <select className="rounded-lg border bg-background px-3 py-2" value={policy.audience}
          onChange={e => edit({ audience: e.target.value as Audience['audience'] })}>
          <option value="everyone">Everyone on Nebron</option>
          <option value="followers">My followers</option>
          <option value="following">People I follow</option>
          <option value="mutuals">Mutual followers</option>
          <option value="selected">Selected people only</option>
          <option value="nobody">Only me</option>
        </select>
      </label>
      {policy.audience === 'selected' && <People label="Share only with" people={people} ids={policy.allow} onChange={allow => edit({ allow })} />}
      {policy.audience !== 'nobody' && <People label="Never share with (overrides your audience)" people={people}
        ids={policy.exclude} onChange={exclude => edit({ exclude })} />}
      {tab === 'games' ? <GameControls data={data} detected={activity?.detected} save={save} /> :
        <p className="mt-4 border-t pt-4 text-xs text-muted-foreground">Connect Spotify and enable listening activity below to share your current track and progress.</p>}
    </fieldset>
  </section>;
}
