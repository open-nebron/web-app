'use client';

import { useChatStore, type PresenceInfo } from '@/lib/chat-store';

const offline: PresenceInfo = { status: 'offline' };

export function usePresence(userId?: string): PresenceInfo {
  return useChatStore((s) => {
    if (!userId) return offline;
    return s.presenceByUser[userId] || offline;
  });
}
