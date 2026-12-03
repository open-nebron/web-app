import { create } from 'zustand';

export interface ActiveLiveStartedNotice {
  streamId: string;
  hostId: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
  title: string;
  category?: string;
  at: string;
}

const WATCHED_STORAGE_KEY = 'nebron:live_watched_hosts';
const FOUR_HOURS_MS = 4 * 60 * 60 * 1000;

function readWatchedMap(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = sessionStorage.getItem(WATCHED_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeWatchedMap(map: Record<string, number>): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(WATCHED_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage restriction
  }
}

interface LiveNotificationState {
  unreadLiveCount: number;
  activeFollowedStreams: ActiveLiveStartedNotice[];
  onLiveStarted: (notice: ActiveLiveStartedNotice) => void;
  onLiveEnded: (streamId: string) => void;
  clearUnreadLive: () => void;
  markLiveWatched: (hostId: string) => void;
  canToastForHost: (hostId: string) => boolean;
}

export const useLiveStore = create<LiveNotificationState>((set) => ({
  unreadLiveCount: 0,
  activeFollowedStreams: [],

  onLiveStarted: (notice) =>
    set((state) => {
      const exists = state.activeFollowedStreams.some((s) => s.streamId === notice.streamId);
      const nextList = exists
        ? state.activeFollowedStreams
        : [notice, ...state.activeFollowedStreams].slice(0, 20);
      return {
        unreadLiveCount: exists ? state.unreadLiveCount : state.unreadLiveCount + 1,
        activeFollowedStreams: nextList,
      };
    }),

  onLiveEnded: (streamId) =>
    set((state) => ({
      activeFollowedStreams: state.activeFollowedStreams.filter((s) => s.streamId !== streamId),
    })),

  clearUnreadLive: () => set({ unreadLiveCount: 0 }),

  markLiveWatched: (hostId) => {
    if (!hostId) return;
    const map = readWatchedMap();
    map[hostId] = Date.now();
    writeWatchedMap(map);
  },

  canToastForHost: (hostId) => {
    if (!hostId) return true;
    const map = readWatchedMap();
    const last = map[hostId];
    if (!last) return true;
    return Date.now() - last >= FOUR_HOURS_MS;
  },
}));
