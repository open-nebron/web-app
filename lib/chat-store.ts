import { create } from 'zustand';

export interface TypingUser {
  userId: string;
  expiresAt: number; // epoch ms
}

export interface PresenceInfo {
  status: 'online' | 'offline';
  state?: 'active' | 'away' | 'focus' | 'hidden' | 'offline';
  lastSeenAt?: string;
}

const PINNED_CONVS_KEY = 'nebron:pinned_conversations';
const LOCALLY_UNREAD_KEY = 'nebron:locally_unread_conversations';
const CHAT_DRAFT_PREFIX = 'nebron:chat_draft_';

function readStorageArray(key: string): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeStorageArray(key: string, values: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(values));
  } catch {
    // Ignore storage quota errors
  }
}

export function readPersistedChatDraft(conversationId: string): string {
  if (typeof window === 'undefined' || !conversationId) return '';
  try {
    return localStorage.getItem(`${CHAT_DRAFT_PREFIX}${conversationId}`) || '';
  } catch {
    return '';
  }
}

export interface ChatState {
  typingByConversation: Record<string, TypingUser[]>;
  drafts: Record<string, string>;
  pinnedConversationIds: string[];
  locallyUnreadConversationIds: string[];
  activeConversationId: string | null;
  wsStatus: 'connecting' | 'connected' | 'disconnected' | 'auth-failed';
  myPresenceState: 'active' | 'away' | 'focus' | 'hidden';
  myPresenceOverride: 'active' | 'away' | 'focus' | 'hidden' | null;
  presenceByUser: Record<string, PresenceInfo>;
  editingMessageId: string | null;
  editingMessage: import('./chat-types').ChatMessage | null;
  starredMessageIds: Set<string>;
  replyingTo: import('./chat-types').ChatMessage | null;
  unreadMentionsCount: number;
  pendingFollowRequestsCount: number;

  addTyping: (conversationId: string, userId: string) => void;
  clearTyping: (conversationId: string, userId: string) => void;
  pruneExpiredTyping: () => void;
  setDraft: (conversationId: string, text: string) => void;
  clearDraft: (conversationId: string) => void;
  hydrateChatPreferences: () => void;
  togglePinConversation: (conversationId: string) => boolean;
  toggleLocallyUnreadConversation: (conversationId: string) => boolean;
  clearLocallyUnreadConversation: (conversationId: string) => void;
  setActiveConversation: (id: string | null) => void;
  setWsStatus: (status: ChatState['wsStatus']) => void;
  setMyPresenceState: (state: ChatState['myPresenceState']) => void;
  setMyPresenceOverride: (override: ChatState['myPresenceOverride']) => void;
  setPresence: (userId: string, presence: PresenceInfo) => void;
  batchSetPresence: (entries: Record<string, PresenceInfo>) => void;
  setEditingMessageId: (id: string | null) => void;
  setEditingMessage: (msg: import('./chat-types').ChatMessage | null) => void;
  clearEditingMessage: () => void;
  setReplyingTo: (msg: import('./chat-types').ChatMessage | null) => void;
  clearReplyingTo: () => void;
  starMessageId: (id: string) => void;
  unstarMessageId: (id: string) => void;
  setStarredMessageIds: (ids: string[]) => void;
  setUnreadMentionsCount: (count: number) => void;
  incrementUnreadMentions: () => void;
  setPendingFollowRequestsCount: (count: number) => void;
  incrementPendingFollowRequests: () => void;
  decrementPendingFollowRequests: () => void;
}

export const useChatStore = create<ChatState>((set, get) => ({
  typingByConversation: {},
  drafts: {},
  pinnedConversationIds: [],
  locallyUnreadConversationIds: [],
  activeConversationId: null,
  wsStatus: 'disconnected',
  myPresenceState: 'active',
  myPresenceOverride: null,
  presenceByUser: {},
  editingMessageId: null,
  editingMessage: null,
  starredMessageIds: new Set<string>(),
  replyingTo: null,
  unreadMentionsCount: 0,
  pendingFollowRequestsCount: 0,

  addTyping: (conversationId, userId) =>
    set((state) => {
      const now = Date.now();
      const currentList = state.typingByConversation[conversationId] || [];
      const updated = currentList.filter((u) => u.userId !== userId);
      updated.push({ userId, expiresAt: now + 5000 });

      return {
        typingByConversation: {
          ...state.typingByConversation,
          [conversationId]: updated,
        },
      };
    }),

  clearTyping: (conversationId, userId) =>
    set((state) => {
      const currentList = state.typingByConversation[conversationId] || [];
      const updated = currentList.filter((u) => u.userId !== userId);

      return {
        typingByConversation: {
          ...state.typingByConversation,
          [conversationId]: updated,
        },
      };
    }),

  pruneExpiredTyping: () =>
    set((state) => {
      const now = Date.now();
      let changed = false;
      const nextMap: Record<string, TypingUser[]> = {};

      for (const [convId, list] of Object.entries(state.typingByConversation)) {
        const valid = list.filter((u) => u.expiresAt > now);
        if (valid.length !== list.length) {
          changed = true;
        }
        if (valid.length > 0) {
          nextMap[convId] = valid;
        }
      }

      if (!changed) return state;

      return {
        typingByConversation: nextMap,
      };
    }),

  setDraft: (conversationId, text) => {
    if (typeof window !== 'undefined' && conversationId) {
      try {
        if (text) {
          localStorage.setItem(`${CHAT_DRAFT_PREFIX}${conversationId}`, text);
        } else {
          localStorage.removeItem(`${CHAT_DRAFT_PREFIX}${conversationId}`);
        }
      } catch {
        // Ignore storage errors
      }
    }
    set((state) => ({
      drafts: {
        ...state.drafts,
        [conversationId]: text,
      },
    }));
  },

  clearDraft: (conversationId) => {
    if (typeof window !== 'undefined' && conversationId) {
      try {
        localStorage.removeItem(`${CHAT_DRAFT_PREFIX}${conversationId}`);
      } catch {
        // Ignore storage errors
      }
    }
    set((state) => {
      const nextDrafts = { ...state.drafts };
      delete nextDrafts[conversationId];
      return { drafts: nextDrafts };
    });
  },

  hydrateChatPreferences: () => {
    set({
      pinnedConversationIds: readStorageArray(PINNED_CONVS_KEY),
      locallyUnreadConversationIds: readStorageArray(LOCALLY_UNREAD_KEY),
    });
  },

  togglePinConversation: (conversationId) => {
    const current = get().pinnedConversationIds;
    const isPinned = current.includes(conversationId);
    const next = isPinned
      ? current.filter((id) => id !== conversationId)
      : [conversationId, ...current];
    writeStorageArray(PINNED_CONVS_KEY, next);
    set({ pinnedConversationIds: next });
    return !isPinned;
  },

  toggleLocallyUnreadConversation: (conversationId) => {
    const current = get().locallyUnreadConversationIds;
    const isUnread = current.includes(conversationId);
    const next = isUnread
      ? current.filter((id) => id !== conversationId)
      : [conversationId, ...current];
    writeStorageArray(LOCALLY_UNREAD_KEY, next);
    set({ locallyUnreadConversationIds: next });
    return !isUnread;
  },

  clearLocallyUnreadConversation: (conversationId) => {
    const current = get().locallyUnreadConversationIds;
    if (!current.includes(conversationId)) return;
    const next = current.filter((id) => id !== conversationId);
    writeStorageArray(LOCALLY_UNREAD_KEY, next);
    set({ locallyUnreadConversationIds: next });
  },

  setActiveConversation: (id) => set({ activeConversationId: id }),

  setWsStatus: (wsStatus) => set({ wsStatus }),

  setMyPresenceState: (myPresenceState) => set({ myPresenceState }),

  setMyPresenceOverride: (myPresenceOverride) => set({ myPresenceOverride }),

  setPresence: (userId, presence) =>
    set((state) => ({
      presenceByUser: {
        ...state.presenceByUser,
        [userId]: presence,
      },
    })),

  batchSetPresence: (entries) =>
    set((state) => ({
      presenceByUser: {
        ...state.presenceByUser,
        ...entries,
      },
    })),

  setEditingMessageId: (id) =>
    set({
      editingMessageId: id,
    }),

  setEditingMessage: (msg) =>
    set({
      editingMessage: msg,
      editingMessageId: msg?.id || null,
    }),

  clearEditingMessage: () =>
    set({
      editingMessage: null,
      editingMessageId: null,
    }),

  setReplyingTo: (msg) =>
    set({
      replyingTo: msg,
    }),

  clearReplyingTo: () =>
    set({
      replyingTo: null,
    }),

  starMessageId: (id) =>
    set((state) => {
      const next = new Set(state.starredMessageIds);
      next.add(id);
      return { starredMessageIds: next };
    }),

  unstarMessageId: (id) =>
    set((state) => {
      const next = new Set(state.starredMessageIds);
      next.delete(id);
      return { starredMessageIds: next };
    }),

  setStarredMessageIds: (ids) =>
    set({
      starredMessageIds: new Set(ids),
    }),

  setUnreadMentionsCount: (count) => set({ unreadMentionsCount: Math.max(0, count) }),

  incrementUnreadMentions: () =>
    set((state) => ({ unreadMentionsCount: state.unreadMentionsCount + 1 })),

  setPendingFollowRequestsCount: (count) =>
    set({ pendingFollowRequestsCount: Math.max(0, count) }),

  incrementPendingFollowRequests: () =>
    set((state) => ({ pendingFollowRequestsCount: state.pendingFollowRequestsCount + 1 })),

  decrementPendingFollowRequests: () =>
    set((state) => ({
      pendingFollowRequestsCount: Math.max(0, state.pendingFollowRequestsCount - 1),
    })),
}));

// Auto-expiry interval for typing status (runs once in browser environment)
if (typeof window !== 'undefined') {
  setInterval(() => {
    useChatStore.getState().pruneExpiredTyping();
  }, 1000);
}
