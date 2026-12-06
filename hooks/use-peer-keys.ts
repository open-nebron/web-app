'use client';

import { useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useWsEvent } from '@/hooks/use-ws';
import {
  getPeerKeyStatus,
  invalidatePeerKeyCache,
  isPeerCacheNegative,
  type PeerKeySummary,
} from '@/lib/crypto/peer-keys';

/**
 * React hook tracking live E2E key availability for conversation recipients and refreshing automatically
 * when a peer publishes (`device_added`) or removes (`device_removed`) device keys.
 */
export function usePeerKeyStatus(userIds: string[]) {
  const queryClient = useQueryClient();
  const sortedKey = useMemo(
    () => Array.from(new Set(userIds.filter(Boolean))).sort().join(','),
    [userIds]
  );
  const targetIds = useMemo(
    () => (sortedKey ? sortedKey.split(',') : []),
    [sortedKey]
  );

  useWsEvent('device_added', (payload: { userId?: string }) => {
    if (payload?.userId) {
      invalidatePeerKeyCache(payload.userId);
      if (targetIds.includes(payload.userId)) {
        void queryClient.invalidateQueries({ queryKey: ['peer-key-status'] });
      }
    }
  });

  useWsEvent('device_removed', (payload: { userId?: string }) => {
    if (payload?.userId) {
      invalidatePeerKeyCache(payload.userId);
      if (targetIds.includes(payload.userId)) {
        void queryClient.invalidateQueries({ queryKey: ['peer-key-status'] });
      }
    }
  });

  useEffect(() => {
    if (targetIds.length > 0 && targetIds.some((id) => isPeerCacheNegative(id))) {
      void queryClient.invalidateQueries({ queryKey: ['peer-key-status', sortedKey] });
    }
  }, [sortedKey, targetIds, queryClient]);

  return useQuery<PeerKeySummary>({
    queryKey: ['peer-key-status', sortedKey],
    queryFn: () => getPeerKeyStatus(targetIds, { bypassUnkeyedCache: true }),
    enabled: targetIds.length > 0,
    staleTime: 10_000,
    refetchOnWindowFocus: true,
  });
}
