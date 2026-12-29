import { preferredMute } from './voice-preferences';
import { create } from 'zustand';

export type DockEdge = 'bottom' | 'left' | 'right' | 'top';
export type DockAlign = 'start' | 'center' | 'end';

export const DOCK_EDGE_STORAGE_KEY = 'nebron:dock_edge';
export const DOCK_ALIGN_STORAGE_KEY = 'nebron:dock_align';

export function isImmersiveDockRoute(pathname: string): boolean {
  if (pathname === '/chat') return true;
  if (/^\/chat\/[^/]+$/.test(pathname)) {
    return pathname !== '/chat/mentions' && pathname !== '/chat/requests';
  }
  if (/^\/spaces\/[^/]+\/channels(?:\/|$)/.test(pathname)) return true;
  if (pathname.startsWith('/reels')) return true;
  return false;
}

export function getDesktopWorkspaceHeightClass(
  dockEdge: DockEdge,
  unit: 'dvh' | 'screen' = 'dvh'
): string {
  if (dockEdge === 'top') {
    return unit === 'dvh' ? 'md:h-[calc(100dvh-3.5rem)]' : 'md:h-[calc(100vh-3.5rem)]';
  }
  return unit === 'dvh' ? 'md:h-dvh' : 'md:h-screen';
}

export interface ActiveSpaceVoiceSession {
  spaceId: string;
  spaceName: string;
  channelId: string;
  channelName: string;
  roomName: string;
  livekitUrl: string;
  token: string;
  canPublish: boolean;
  canPublishVideo?: boolean;
  videoLimitReached?: boolean;
  serverMuted?: boolean;
  serverDeafened?: boolean;
  isAfkChannel?: boolean;
  joinedAt: string;
}

export interface VoiceRoomParticipant {
  identity: string;
  isSpeaking: boolean;
  isMuted: boolean;
  isDeafened?: boolean;
  serverMuted?: boolean;
  serverDeafened?: boolean;
  isCameraEnabled: boolean;
  isScreenShareEnabled: boolean;
}

interface SpacesStoreState {
  activeVoice: ActiveSpaceVoiceSession | null;
  voiceConnectionState: 'disconnected' | 'connecting' | 'connected';
  isMuted: boolean;
  isDeafened: boolean;
  localSpeaking: boolean;
  serverMuted: boolean;
  serverDeafened: boolean;
  videoLimitReached: boolean;
  isCameraEnabled: boolean;
  isScreenShareEnabled: boolean;
  pushToTalk: boolean;
  pttKey: string;
  afkAutoMove: boolean;
  participantsByChannel: Record<string, VoiceRoomParticipant[]>;
  readThrough: Record<string, number>;
  unreadByChannel: Record<string, number>;
  unreadBySpace: Record<string, number>;
  mentionsByChannel: Record<string, number>;
  mentionsBySpace: Record<string, number>;
  collapsedCategories: Record<string, boolean>;
  dockEdge: DockEdge;
  dockAlign: DockAlign;

  setDockEdge: (edge: DockEdge) => void;
  setDockAlign: (align: DockAlign) => void;

  setActiveVoice: (session: ActiveSpaceVoiceSession | null) => void;
  updateActiveVoiceToken: (patch: Partial<ActiveSpaceVoiceSession>) => void;
  setVoiceConnectionState: (state: 'disconnected' | 'connecting' | 'connected') => void;
  setMuted: (muted: boolean) => void;
  setDeafened: (deafened: boolean) => void;
  setServerModeration: (mod: { serverMuted?: boolean; serverDeafened?: boolean }) => void;
  setVoicePrefs: (prefs: { pushToTalk?: boolean; pttKey?: string; afkAutoMove?: boolean }) => void;
  setCameraEnabled: (enabled: boolean) => void;
  setScreenShareEnabled: (enabled: boolean) => void;
  setLocalSpeaking: (speaking: boolean) => void;
  setChannelParticipants: (channelId: string, participants: VoiceRoomParticipant[]) => void;
  clearActiveVoice: () => void;
  incrementUnread: (spaceId: string, channelId: string) => void;
  incrementMention: (spaceId: string, channelId: string) => void;
  setSpaceUnreadSnapshot: (
    spaceId: string,
    channels: Array<{ channelId: string; unreadCount: number; hasMention: boolean; mentionCount?: number; lastMessageAt?: string | null }>
  ) => void;
  clearChannelUnread: (spaceId: string, channelId: string, createdAt?: string) => void;
  toggleCategoryCollapsed: (categoryId: string) => void;
}

export const useSpacesStore = create<SpacesStoreState>((set) => ({
  activeVoice: null,
  voiceConnectionState: 'disconnected',
  isMuted: false,
  isDeafened: false,
  localSpeaking: false,
  serverMuted: false,
  serverDeafened: false,
  videoLimitReached: false,
  isCameraEnabled: false,
  isScreenShareEnabled: false,
  pushToTalk: false,
  pttKey: '`',
  afkAutoMove: true,
  participantsByChannel: {},
  readThrough: {},
  unreadByChannel: {},
  unreadBySpace: {},
  mentionsByChannel: {},
  mentionsBySpace: {},
  collapsedCategories: {},
  dockEdge: 'bottom',
  dockAlign: 'center',

  setDockEdge: (dockEdge) => set({ dockEdge }),
  setDockAlign: (dockAlign) => set({ dockAlign }),

  setActiveVoice: (activeVoice) =>
    set((state) => ({
      activeVoice,
      voiceConnectionState: activeVoice ? 'connecting' : 'disconnected',
      isMuted: activeVoice
        ? !activeVoice.canPublish ||
          preferredMute('space') ||
          Boolean(activeVoice.serverDeafened) ||
          Boolean(activeVoice.serverMuted) ||
          Boolean(activeVoice.isAfkChannel) ||
          state.pushToTalk
        : false,
      isDeafened: Boolean(activeVoice?.serverDeafened),
      serverMuted: Boolean(activeVoice?.serverMuted),
      serverDeafened: Boolean(activeVoice?.serverDeafened),
      videoLimitReached: Boolean(activeVoice?.videoLimitReached),
      isCameraEnabled: false,
      isScreenShareEnabled: false,
    })),

  updateActiveVoiceToken: (patch) =>
    set((state) => {
      if (!state.activeVoice) return state;
      const nextVoice = { ...state.activeVoice, ...patch };
      return {
        activeVoice: nextVoice,
        serverMuted: Boolean(nextVoice.serverMuted),
        serverDeafened: Boolean(nextVoice.serverDeafened),
        videoLimitReached: Boolean(nextVoice.videoLimitReached),
        isMuted: nextVoice.serverMuted || nextVoice.isAfkChannel ? true : state.isMuted,
        isDeafened: nextVoice.serverDeafened ? true : state.isDeafened,
      };
    }),

  setVoiceConnectionState: (voiceConnectionState) => set({ voiceConnectionState }),

  setMuted: (isMuted) =>
    set((state) => ({
      isMuted: state.serverMuted || state.serverDeafened ? true : isMuted,
    })),

  setDeafened: (isDeafened) =>
    set((state) => ({
      isDeafened: state.serverDeafened ? true : isDeafened,
      isMuted: state.serverMuted || state.serverDeafened || isDeafened ? true : state.isMuted,
    })),

  setServerModeration: ({ serverMuted, serverDeafened }) =>
    set((state) => {
      const nextServerMuted = serverMuted !== undefined ? serverMuted : state.serverMuted;
      const nextServerDeafened =
        serverDeafened !== undefined ? serverDeafened : state.serverDeafened;
      const liftedDeafen = state.serverDeafened && !nextServerDeafened;
      return {
        serverMuted: nextServerMuted,
        serverDeafened: nextServerDeafened,
        isMuted: nextServerMuted || nextServerDeafened ? true : state.isMuted,
        isDeafened: nextServerDeafened ? true : liftedDeafen ? false : state.isDeafened,
      };
    }),

  setVoicePrefs: (prefs) =>
    set((state) => ({
      pushToTalk: prefs.pushToTalk ?? state.pushToTalk,
      pttKey: prefs.pttKey ?? state.pttKey,
      afkAutoMove: prefs.afkAutoMove ?? state.afkAutoMove,
    })),

  setCameraEnabled: (isCameraEnabled) => set({ isCameraEnabled }),

  setScreenShareEnabled: (isScreenShareEnabled) => set({ isScreenShareEnabled }),

  setLocalSpeaking: (localSpeaking) => set({ localSpeaking }),

  setChannelParticipants: (channelId, participants) =>
    set((state) => ({
      participantsByChannel: {
        ...state.participantsByChannel,
        [channelId]: participants,
      },
    })),

  clearActiveVoice: () =>
    set((state) => {
      const nextParticipants = { ...state.participantsByChannel };
      if (state.activeVoice) {
        delete nextParticipants[state.activeVoice.channelId];
      }
      return {
        activeVoice: null,
        voiceConnectionState: 'disconnected',
        isMuted: false,
        isDeafened: false,
        localSpeaking: false,
        serverMuted: false,
        serverDeafened: false,
        videoLimitReached: false,
        isCameraEnabled: false,
        isScreenShareEnabled: false,
        participantsByChannel: nextParticipants,
      };
    }),

  incrementUnread: (spaceId, channelId) =>
    set((state) => ({
      unreadByChannel: {
        ...state.unreadByChannel,
        [channelId]: (state.unreadByChannel[channelId] || 0) + 1,
      },
      unreadBySpace: {
        ...state.unreadBySpace,
        [spaceId]: (state.unreadBySpace[spaceId] || 0) + 1,
      },
    })),

  incrementMention: (spaceId, channelId) =>
    set((state) => ({
      mentionsByChannel: {
        ...state.mentionsByChannel,
        [channelId]: (state.mentionsByChannel[channelId] || 0) + 1,
      },
      mentionsBySpace: {
        ...state.mentionsBySpace,
        [spaceId]: (state.mentionsBySpace[spaceId] || 0) + 1,
      },
    })),

  setSpaceUnreadSnapshot: (spaceId, channels) =>
    set((state) => {
      const nextUnread = { ...state.unreadByChannel };
      const nextMentions = { ...state.mentionsByChannel };
      let spaceUnread = 0;
      let spaceMentions = 0;
      for (const ch of channels) {
        if (ch.lastMessageAt && state.readThrough[ch.channelId] >= Date.parse(ch.lastMessageAt)) {
          nextUnread[ch.channelId] = 0;
          nextMentions[ch.channelId] = 0;
          continue;
        }
        nextUnread[ch.channelId] = ch.unreadCount;
        spaceUnread += ch.unreadCount;
        const m = ch.hasMention ? Math.max(1, ch.mentionCount ?? nextMentions[ch.channelId] ?? 0) : 0;
        nextMentions[ch.channelId] = m;
        spaceMentions += m;
      }
      return {
        unreadByChannel: nextUnread,
        mentionsByChannel: nextMentions,
        unreadBySpace: { ...state.unreadBySpace, [spaceId]: spaceUnread },
        mentionsBySpace: { ...state.mentionsBySpace, [spaceId]: spaceMentions },
      };
    }),

  clearChannelUnread: (spaceId, channelId, createdAt) =>
    set((state) => {
      const prevCount = state.unreadByChannel[channelId] || 0;
      const prevMention = state.mentionsByChannel[channelId] || 0;
      const through = createdAt ? Date.parse(createdAt) : 0;
      if (!prevCount && !prevMention && through <= (state.readThrough[channelId] || 0)) return state;
      const nextSpaceTotal = Math.max(0, (state.unreadBySpace[spaceId] || 0) - prevCount);
      const nextSpaceMentions = Math.max(0, (state.mentionsBySpace[spaceId] || 0) - prevMention);
      return {
        readThrough: through > (state.readThrough[channelId] || 0)
          ? { ...state.readThrough, [channelId]: through } : state.readThrough,
        unreadByChannel: {
          ...state.unreadByChannel,
          [channelId]: 0,
        },
        mentionsByChannel: {
          ...state.mentionsByChannel,
          [channelId]: 0,
        },
        unreadBySpace: {
          ...state.unreadBySpace,
          [spaceId]: nextSpaceTotal,
        },
        mentionsBySpace: {
          ...state.mentionsBySpace,
          [spaceId]: nextSpaceMentions,
        },
      };
    }),

  toggleCategoryCollapsed: (categoryId) =>
    set((state) => ({
      collapsedCategories: {
        ...state.collapsedCategories,
        [categoryId]: !state.collapsedCategories[categoryId],
      },
    })),
}));
