'use client';

import { create } from 'zustand';
import type { LaunchedActivitySession } from '@/lib/bot-interactions-api';

interface ActivityStoreState {
  session: LaunchedActivitySession | null;
  mode: 'expanded' | 'minimized';
  launch: (session: LaunchedActivitySession) => void;
  minimize: () => void;
  expand: () => void;
  leave: () => void;
}

export const useActivityStore = create<ActivityStoreState>((set) => ({
  session: null,
  mode: 'expanded',
  launch: (session) => set({ session, mode: 'expanded' }),
  minimize: () => set((s) => (s.session ? { mode: 'minimized' } : s)),
  expand: () => set((s) => (s.session ? { mode: 'expanded' } : s)),
  leave: () => set({ session: null, mode: 'expanded' }),
}));
