'use client';

import { useQuery } from '@tanstack/react-query';
import { chatApi } from '@/lib/chat-api';
import type { PublicUser } from '@/lib/chat-types';

export function useUser(userId?: string | null) {
  const isBotId = Boolean(userId && userId.startsWith('bot:'));
  return useQuery<PublicUser | null>({
    queryKey: ['user', userId],
    queryFn: async () => {
      if (!userId || isBotId) return null;
      return chatApi.getUserById(userId);
    },
    enabled: Boolean(userId) && !isBotId,
    staleTime: 15 * 60 * 1000, // 15 minutes cache
    gcTime: 60 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    retry: (failureCount, err: any) => {
      if (err?.status === 404) return false;
      return failureCount < 2;
    },
  });
}

export function useUserByUsername(username?: string | null) {
  return useQuery<PublicUser | null>({
    queryKey: ['user-by-username', username],
    queryFn: async () => {
      if (!username) return null;
      return chatApi.getUserByUsername(username);
    },
    enabled: Boolean(username),
    staleTime: 15 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });
}
