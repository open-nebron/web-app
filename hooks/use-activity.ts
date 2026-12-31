'use client';

import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/lib/auth-store';
import { getDesktopBridge } from '@/lib/desktop-bridge';
import type { ActivityResponse, PrivacyResponse } from '@/lib/live-activity';

export function useActivity(userId?: string, background = false, liveProfile = false) {
  const viewer = useAuthStore(s => s.user?.userId);
  return useQuery({
    queryKey: ['live-activity', viewer, userId],
    queryFn: ({ signal }) => apiFetch<ActivityResponse>('/api/core/users/' + encodeURIComponent(userId!) + '/activity', {
      signal, cache: 'no-store',
    }),
    enabled: Boolean(userId && viewer),
    staleTime: 10000, gcTime: 60000, retry: false,
    refetchInterval: q => {
      if (background) return q.state.data?.enabled?.includes('steam') ? 40000 : false;
      if (liveProfile) return 3000;
      return q.state.data?.items?.length || q.state.data?.enabled?.length ? 15000 : 30000;
    },
    refetchIntervalInBackground: background,
  });
}

export function useActivityPrivacy(enabled = true) {
  const userId = useAuthStore(s => s.user?.userId);
  return useQuery({
    queryKey: ['activity-privacy', userId],
    queryFn: ({ signal }) => apiFetch<PrivacyResponse>('/api/core/me/activity/privacy', { signal, cache: 'no-store' }),
    enabled: Boolean(userId && enabled),
    staleTime: 30000,
  });
}

const changed = 'nebron-game-detection';
const storageKey = (userId: string) => 'nebron:share-games:' + userId;

export function useGameDetection() {
  const userId = useAuthStore(s => s.user?.userId);
  const [supported, setSupported] = useState(false);
  const [activeAccount, setActiveAccount] = useState<string>();
  const enabled = Boolean(userId && activeAccount === userId);
  useEffect(() => {
    function read() {
      setSupported(Boolean(getDesktopBridge()?.activeGame));
      try { setActiveAccount(userId && localStorage.getItem(storageKey(userId)) === 'yes' ? userId : undefined); }
      catch { setActiveAccount(undefined); }
    }
    read();
    const delayed = setTimeout(read, 1500);
    window.addEventListener(changed, read);
    window.addEventListener('storage', read);
    return () => {
      clearTimeout(delayed);
      window.removeEventListener(changed, read);
      window.removeEventListener('storage', read);
    };
  }, [userId]);
  return { supported, enabled, toggle() {
    if (!userId) return;
    if (enabled) localStorage.removeItem(storageKey(userId));
    else localStorage.setItem(storageKey(userId), 'yes');
    window.dispatchEvent(new Event(changed));
  } };
}

export function ActivitySync() {
  const userId = useAuthStore(s => s.user?.userId);
  const client = useQueryClient();
  useActivity(userId, true);
  const { supported, enabled } = useGameDetection();
  const games = useActivityPrivacy(supported && enabled).data?.desktopGames;
  useEffect(() => {
    if (!games || !supported || !enabled || !userId) return;
    let stopped = false;
    let previous: string | null = null;
    let timer: ReturnType<typeof setTimeout>;
    const current = () => useAuthStore.getState().user?.userId === userId;
    const report = async (gameId: string | null) => {
      await apiFetch('/api/core/me/activity/desktop', { method: 'PUT', body: JSON.stringify({ gameId }) });
      if (gameId !== previous) {
        previous = gameId;
        void client.invalidateQueries({ queryKey: ['live-activity', userId, userId] });
      }
    };
    async function poll() {
      try {
        const title = await getDesktopBridge()?.activeGame?.() ?? null;
        if (stopped || !current()) return;
        const id = games?.find(game => game.title === title)?.id ?? null;
        if (id || previous) await report(id);
        if (stopped && previous && current()) await report(null);
      } catch { /* The server expires missed heartbeats. */ }
      finally { if (!stopped) timer = setTimeout(poll, 20000); }
    }
    void poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
      if (previous && current()) void report(null).catch(() => {});
    };
  }, [supported, enabled, userId, client, games]);
  return null;
}
