'use client';

import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api';
import { useAuthStore } from '@/lib/auth-store';
import { getDesktopBridge } from '@/lib/desktop-bridge';
import type { ActivityResponse } from '@/lib/live-activity';

export function useActivity(userId?: string, background = false) {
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
      return q.state.data?.items?.length || q.state.data?.enabled?.length ? 15000 : 30000;
    },
    refetchIntervalInBackground: background,
  });
}

const changed = 'nebron-game-detection';
const storageKey = (userId: string) => 'nebron:share-games:' + userId;

export function useGameDetection() {
  const userId = useAuthStore(s => s.user?.userId);
  const [supported, setSupported] = useState(false);
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    function read() {
      setSupported(Boolean(getDesktopBridge()?.activeGame));
      try { setEnabled(Boolean(userId && localStorage.getItem(storageKey(userId)) === 'yes')); }
      catch { setEnabled(false); }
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
  useEffect(() => {
    if (!supported || !enabled || !userId) return;
    let stopped = false;
    let previous: string | null = null;
    let timer: ReturnType<typeof setTimeout>;
    const current = () => useAuthStore.getState().user?.userId === userId;
    const report = async (title: string | null) => {
      await apiFetch('/api/core/me/activity/desktop', { method: 'PUT', body: JSON.stringify({ title }) });
      if (title !== previous) {
        previous = title;
        void client.invalidateQueries({ queryKey: ['live-activity', userId, userId] });
      }
    };
    async function poll() {
      try {
        const title = await getDesktopBridge()?.activeGame?.() ?? null;
        if (stopped || !current()) return;
        if (title || previous) await report(title);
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
  }, [supported, enabled, userId, client]);
  return null;
}
