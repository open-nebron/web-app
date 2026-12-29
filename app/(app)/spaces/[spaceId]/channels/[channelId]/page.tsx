'use client';

import dynamic from 'next/dynamic';

import React, { useEffect, useMemo, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Bot,
  Clock,
  Crown,
  Hash,
  Loader2,
  Lock,
  Megaphone,
  MessageSquare,
  MessageSquareText,
  Pin,
  PinOff,
  Search,
  Settings,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChannelEmptyState } from '@/components/spaces/channel-empty-state';
import { ChannelIcon } from '@/components/spaces/channel-icon';
import {
  canCreateInvites,
  canDeafenMembers,
  canKickMembers,
  canManageChannels,
  canManageMessages,
  canManageNicknames,
  canManageRoles,
  canManageSpace,
  canMuteMembers,
  canSend,
  canConnectVoice,
  canSpeak,
  canVideo,
  parsePermissions,
  type MemberRoleSummary,
  type SpaceMember,
} from '@/lib/spaces-api';
import {
  useChannelPermissions,
  useKickMember,
  useSpaceDetail,
  useSpaceEmojis,
  useSpaceMembers,
  useUpdateMemberNickname,
} from '@/hooks/useSpaces';
import { chatApi } from '@/lib/chat-api';
import type { ChatMessage, SpaceThread } from '@/lib/chat-types';
import { useProfile } from '@/hooks/use-profile';
import { useMessages } from '@/hooks/use-messages';
import { useSendMessage } from '@/hooks/use-send-message';
import { usePeerKeyStatus } from '@/hooks/use-peer-keys';
import { EncryptionLockIndicator } from '@/components/chat/encryption-lock-indicator';
import {
  EncryptionFailureDialog,
  type PendingEncryptFailure,
} from '@/components/chat/encryption-failure-dialog';
import { useWsClient, useWsEvent } from '@/hooks/use-ws';
import { InThreadSearchBar } from '@/components/chat/in-thread-search-bar';
import { useSearchStore } from '@/lib/search-store';
import {
  getDesktopWorkspaceHeightClass,
  useSpacesStore,
} from '@/lib/spaces-store';
import { SidebarSearch } from '@/components/spaces/sidebar-search';
import { ChannelPanel } from '@/components/spaces/channel-panel';
import { useWideScreen } from '@/hooks/use-desktop';
import { useUser } from '@/hooks/use-user';
import { usePresence } from '@/hooks/use-presence';
import { MessageList } from '@/components/chat/message-list';
import { MessageComposer } from '@/components/chat/message-composer';
import { TypingIndicator } from '@/components/chat/typing-indicator';
import { VerifiedBadge } from '@/components/social/verified-badge';
import { UserPopover, type UserPopoverSpaceContext } from '@/components/users/user-popover';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/use-toast';
import { ForumChannelView } from '@/components/spaces/forum-channel-view';
import { WelcomeModal } from '@/components/spaces/welcome-modal';
import { cn, normalizeStorageUrl } from '@/lib/utils';
import {
  getBotPresences,
  listChannelCommands,
  listSpaceBots,
  sendBotInteraction,
  type BotCommandItem,
  type BotPresenceEntry,
} from '@/lib/bot-interactions-api';

const VoiceStage = dynamic(() => import('@/components/spaces/voice-stage').then((m) => m.VoiceStage), { ssr: false });
const SpaceInviteDialog = dynamic(() => import('@/components/spaces/invite-dialog').then((m) => m.SpaceInviteDialog), { ssr: false });
const ChannelSettingsDialog = dynamic(() => import('@/components/spaces/channel-settings-dialog').then((m) => m.ChannelSettingsDialog), { ssr: false });
const ThreadSidebar = dynamic(() => import('@/components/spaces/thread-sidebar').then((m) => m.ThreadSidebar), { ssr: false });

function CompactMemberEntry({
  member,
  spaceContext,
  showPresenceDot = true,
  userContextCommands = [],
  conversationId,
}: {
  member: SpaceMember;
  spaceContext: UserPopoverSpaceContext;
  showPresenceDot?: boolean;
  userContextCommands?: BotCommandItem[];
  conversationId?: string;
}) {
  const { data: user } = useUser(
    member.userId.startsWith('bot:') || member.name || member.username ? undefined : member.userId
  );
  const presence = usePresence(member.userId);
  const [appsOpen, setAppsOpen] = useState(false);
  const baseName = member.name || user?.name || member.username || user?.username || member.userId.slice(0, 8);
  const displayName = member.nickname || baseName;
  const initial = (displayName[0] || 'U').toUpperCase();
  const isOnline = member.online || presence?.status === 'online';
  const roleColor = member.topRole?.color || null;

  return (
    <div
      className="relative"
      onContextMenu={(e) => {
        if (userContextCommands.length > 0 && conversationId) {
          e.preventDefault();
          setAppsOpen((v) => !v);
        }
      }}
    >
      <UserPopover userId={member.userId} spaceContext={spaceContext}>
        <button
          type="button"
          data-testid={`member-sidebar-item-${member.userId}`}
          className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-xl hover:bg-foreground/5 transition-colors text-left"
        >
          <div className="relative shrink-0">
            <Avatar className="w-8 h-8 border border-border/70 dark:border-zinc-800">
              {(member.avatarUrl || user?.avatarUrl) && (
                <AvatarImage
                  src={normalizeStorageUrl((member.avatarUrl || user?.avatarUrl) as string)}
                  alt={displayName}
                />
              )}
              <AvatarFallback className="text-[11px] font-semibold">{initial}</AvatarFallback>
            </Avatar>
            {showPresenceDot && (
              <span
                className={cn(
                  'absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-zinc-100 dark:border-zinc-950',
                  isOnline ? 'bg-emerald-500' : 'bg-zinc-400 dark:bg-zinc-600'
                )}
              />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1 min-w-0">
              <span
                className="text-[13px] font-semibold truncate text-foreground"
              >
                {displayName}
              </span>
              <VerifiedBadge verified={Boolean(member.verified || user?.verified)} size="sm" />
              {member.isOwner && <Crown className="w-3 h-3 text-amber-500 shrink-0" />}
            </div>
            {member.topRole?.name && (
              <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                {roleColor && <span className="size-2 rounded-full shrink-0 ring-1 ring-foreground/20" style={{ backgroundColor: roleColor }} />}
                <span className="truncate">{member.topRole.name}</span>
              </p>
            )}
          </div>
        </button>
      </UserPopover>
      {appsOpen && userContextCommands.length > 0 && conversationId && (
        <div className="mt-1 ml-2 rounded-lg border border-border bg-popover p-1.5 shadow-md space-y-0.5 z-20">
          <div className="flex items-center justify-between px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            <span className="flex items-center gap-1">
              <Bot className="w-3 h-3 text-indigo-500" />
              Apps
            </span>
            <button type="button" onClick={() => setAppsOpen(false)} className="hover:text-foreground">
              <X className="w-3 h-3" />
            </button>
          </div>
          {userContextCommands.map((cmd) => (
            <button
              key={`${cmd.botId}:${cmd.name}`}
              type="button"
              onClick={() => {
                setAppsOpen(false);
                void sendBotInteraction({
                  type: 'context_user',
                  botId: cmd.botId,
                  conversationId,
                  targetUserId: member.userId,
                  triggerName: cmd.name,
                  commandName: cmd.name,
                })
                  .then(() =>
                    toast({ title: `Triggered ${cmd.name}`, description: `Sent to ${cmd.botName}` })
                  )
                  .catch((err: any) =>
                    toast({
                      variant: 'destructive',
                      title: 'App action failed',
                      description: err?.message || 'Failed to invoke app',
                    })
                  );
              }}
              className="w-full flex items-center justify-between gap-2 rounded px-2 py-1 text-xs hover:bg-accent text-left"
            >
              <span className="truncate font-medium">{cmd.name}</span>
              <span className="text-[10px] text-muted-foreground shrink-0">{cmd.botName}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function SpaceChannelPage() {
  const [, , spaceId, , channelId] = usePathname().split('/');
  return <ChannelContent key={channelId} spaceId={spaceId} channelId={channelId} />;
}

function ChannelContent({ spaceId, channelId }: { spaceId: string; channelId: string }) {
  const searchParams = useSearchParams();
  const showWelcomeParam = searchParams?.get('welcome') === '1';

  const { data: profile } = useProfile();
  const { data: detail, isLoading: isLoadingSpace } = useSpaceDetail(spaceId);
  const { data: chPermData } = useChannelPermissions(spaceId, channelId, profile?.userId);
  const { data: membersData } = useSpaceMembers(spaceId);
  const { data: spaceBots } = useQuery({
    queryKey: ['space-bots', spaceId],
    queryFn: () => listSpaceBots(spaceId),
    enabled: Boolean(spaceId),
    staleTime: 2 * 60 * 1000,
  });
  const installedBots = useMemo(() => {
    const seen = new Set<string>();
    const unique: typeof spaceBots = [];
    for (const bot of spaceBots ?? []) {
      if (!bot?.botId || seen.has(bot.botId)) continue;
      seen.add(bot.botId);
      unique.push(bot);
    }
    return unique;
  }, [spaceBots]);
  const installedBotIds = useMemo(
    () => installedBots.map((b) => b.botId).filter(Boolean),
    [installedBots]
  );
  const installedBotIdSet = useMemo(() => new Set(installedBotIds), [installedBotIds]);
  const botPresencesQuery = useQuery<Record<string, BotPresenceEntry>>({
    queryKey: ['bot-presences', installedBotIds.join(',')],
    queryFn: () => getBotPresences(installedBotIds),
    enabled: installedBotIds.length > 0,
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });
  const activeConvIdForApps = detail?.channels?.find((c) => c.id === channelId)?.conversationId;
  const userContextQuery = useQuery({
    queryKey: ['channel-commands', activeConvIdForApps],
    queryFn: () => listChannelCommands(activeConvIdForApps!),
    enabled: Boolean(activeConvIdForApps),
    staleTime: 2 * 60 * 1000,
  });
  const userContextCommands = useMemo(
    () => (userContextQuery.data ?? []).filter((c) => c.type === 'user_context'),
    [userContextQuery.data]
  );

  const queryClient = useQueryClient();
  const { subscribeChannel, status: wsStatus } = useWsClient();
  const clearChannelUnread = useSpacesStore((s) => s.clearChannelUnread);
  const dockEdge = useSpacesStore((s) => s.dockEdge);
  const kickMemberMutation = useKickMember(spaceId);
  const updateMemberNicknameMutation = useUpdateMemberNickname(spaceId);

  const wide = useWideScreen();
  const [memberListOverride, setShowMemberList] = useState<boolean>();
  React.useEffect(() => setShowMemberList(undefined), [wide]);
  const [showPinnedDrawer, setShowPinnedDrawer] = useState(false);
  const [showThreadsDrawer, setShowThreadsDrawer] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  useEffect(() => {
    setFindOpen(false);
    setFindQuery('');
  }, [channelId]);
  const openSearch = useSearchStore((s) => s.openSearch);
  const [activeThread, setActiveThread] = useState<{
    thread: SpaceThread;
    parentMessage?: {
      id: string;
      body: string;
      senderId: string | null;
      createdAt: string;
      deleted?: boolean;
      authorName?: string | null;
      authorUsername?: string | null;
      authorAvatarUrl?: string | null;
      authorVerified?: boolean;
    } | null;
  } | null>(null);
  const showMemberList = memberListOverride ?? (wide && !showThreadsDrawer && !showPinnedDrawer && !activeThread);
  const [welcomeModalOpen, setWelcomeModalOpen] = useState(false);
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [channelSettingsOpen, setChannelSettingsOpen] = useState(false);

  const channel = useMemo(
    () => detail?.channels.find((c) => c.id === channelId),
    [detail?.channels, channelId]
  );

  const conversationId = channel && channel.kind !== 'voice' ? channel.conversationId || '' : '';
  const slowModeSeconds = channel?.slowModeSeconds ?? 0;
  const isTextChannel = channel?.kind === 'text';
  const [pendingEncryptFailure, setPendingEncryptFailure] =
    useState<PendingEncryptFailure | null>(null);
  const spaceMemberIds = useMemo(
    () => (membersData?.members || []).map((m) => m.userId),
    [membersData?.members]
  );
  const otherSpaceMemberIds = useMemo(
    () => spaceMemberIds.filter((uid) => uid && uid !== profile?.userId),
    [spaceMemberIds, profile?.userId]
  );
  const peerKeySummary = undefined;
  const isCheckingKeys = false;
  const isChannelEncrypted = false;

  useEffect(() => {
    if (showWelcomeParam && detail?.space?.welcomeScreen?.enabled) {
      setWelcomeModalOpen(true);
    }
  }, [showWelcomeParam, detail?.space?.welcomeScreen?.enabled]);

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = setInterval(() => {
      setCooldownSeconds((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldownSeconds]);

  const {
    messages,
    isLoading: isLoadingMessages,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    deleteMessage,
    markAsRead,
  } = useMessages(conversationId, { memberUserIds: spaceMemberIds, explicitRead: true });

  const { sendMessage } = useSendMessage(conversationId, {
    encrypted: false,
    skipE2E: true,
    conversationKind: 'channel',
    memberUserIds: spaceMemberIds,
    onEncryptFailure: setPendingEncryptFailure,
    onSlowMode: React.useCallback((retryAfter: number) => {
      setCooldownSeconds(retryAfter);
      toast({
        variant: 'destructive',
        title: 'Slow mode active',
        description: `Please wait ${retryAfter}s before sending another message.`,
      });
    }, []),
  });
  const retryMessage = React.useCallback((msg: ChatMessage) => {
    void sendMessage(msg.body, msg.replyToId || undefined);
  }, [sendMessage]);

  const { data: pinnedData } = useQuery({
    queryKey: ['chat', 'pinned', conversationId],
    queryFn: () => chatApi.listPinnedMessages(conversationId, { limit: 50 }),
    enabled: Boolean(conversationId) && channel?.kind !== 'forum',
    staleTime: 15 * 1000,
  });
  const pinnedMessages = pinnedData?.data || [];

  const { data: channelThreadsData } = useQuery({
    queryKey: ['chat', 'threads', conversationId],
    queryFn: () => chatApi.listChannelThreads(conversationId, true),
    enabled: Boolean(conversationId) && channel?.kind === 'text',
    staleTime: 15 * 1000,
  });
  const channelThreads = channelThreadsData?.threads || [];

  useWsEvent('thread.created', (payload: { conversationId?: string }) => {
    if (payload?.conversationId === conversationId) {
      queryClient.invalidateQueries({ queryKey: ['chat', 'threads', conversationId] });
      queryClient.invalidateQueries({ queryKey: ['chat', 'forum-threads', conversationId] });
      queryClient.invalidateQueries({ queryKey: ['messages', conversationId] });
    }
  });
  useWsEvent('thread.reply', (payload: { conversationId?: string }) => {
    if (payload?.conversationId === conversationId) {
      queryClient.invalidateQueries({ queryKey: ['chat', 'threads', conversationId] });
      queryClient.invalidateQueries({ queryKey: ['chat', 'forum-threads', conversationId] });
      queryClient.invalidateQueries({ queryKey: ['messages', conversationId] });
    }
  });

  useWsEvent('message.pinned', (payload: { conversationId?: string }) => {
    if (payload?.conversationId === conversationId) {
      queryClient.invalidateQueries({ queryKey: ['chat', 'pinned', conversationId] });
      queryClient.invalidateQueries({ queryKey: ['messages', conversationId] });
    }
  });
  useWsEvent('message.unpinned', (payload: { conversationId?: string }) => {
    if (payload?.conversationId === conversationId) {
      queryClient.invalidateQueries({ queryKey: ['chat', 'pinned', conversationId] });
      queryClient.invalidateQueries({ queryKey: ['messages', conversationId] });
    }
  });
  useWsEvent('conversation.encryption_locked', (payload: { conversationId?: string }) => {
    if (payload?.conversationId === conversationId) {
      queryClient.invalidateQueries({ queryKey: ['spaces', 'detail', spaceId] });
    }
  });

  // Subscribe WS to this channel's conversation for live updates & typing
  useEffect(() => {
    if (!conversationId || wsStatus !== 'connected') return;
    subscribeChannel(conversationId);
  }, [conversationId, wsStatus, subscribeChannel]);

  const latest = messages[messages.length - 1];
  const latestId = latest?.id;
  useEffect(() => {
    if (!conversationId || !latestId || latestId.startsWith('temp-')) return;
    const read = () => {
      if (document.hidden) return;
      clearChannelUnread(spaceId, channelId, latest?.createdAt);
      void markAsRead(latestId);
    };
    read();
    document.addEventListener('visibilitychange', read);
    return () => document.removeEventListener('visibilitychange', read);
  }, [spaceId, channelId, conversationId, latestId, latest?.createdAt, clearChannelUnread, markAsRead]);

  const effectivePerms = useMemo(() => {
    try {
      return parsePermissions(chPermData?.permissions ?? detail?.myPermissions ?? '0');
    } catch {
      return BigInt(0);
    }
  }, [chPermData?.permissions, detail?.myPermissions]);

  const isOwner = Boolean(detail?.isOwner);
  const permsCanSend = isOwner || canSend(effectivePerms);
  const permsCanManageMessages = isOwner || canManageMessages(effectivePerms);
  const permsCanManageChannels = isOwner || canManageChannels(effectivePerms);
  const permsCanManageRoles = isOwner || canManageRoles(effectivePerms);
  const permsCanManageSpace = isOwner || canManageSpace(effectivePerms);
  const permsCanCreateInvites = isOwner || canCreateInvites(effectivePerms);
  const permsCanManageNicknames = isOwner || canManageNicknames(effectivePerms);
  const permsCanKick = isOwner || canKickMembers(effectivePerms);
  const permsCanConnect = isOwner || canConnectVoice(effectivePerms);
  const permsCanSpeak = isOwner || canSpeak(effectivePerms);
  const permsCanVideo = isOwner || canVideo(effectivePerms);
  const permsCanMuteMembers = isOwner || canMuteMembers(effectivePerms);
  const permsCanDeafenMembers = isOwner || canDeafenMembers(effectivePerms);

  const { data: spaceEmojis = [] } = useSpaceEmojis(spaceId, Boolean(spaceId));
  const customEmojiMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const e of spaceEmojis) {
      map[e.name.toLowerCase()] = normalizeStorageUrl(e.imageUrl);
    }
    return map;
  }, [spaceEmojis]);
  const normalizedSpaceEmojis = useMemo(
    () =>
      spaceEmojis.map((e) => ({
        id: e.id,
        name: e.name,
        imageUrl: normalizeStorageUrl(e.imageUrl),
      })),
    [spaceEmojis]
  );

  const nicknameMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const m of membersData?.members || []) {
      if (m.nickname) {
        map[m.userId] = m.nickname;
      }
    }
    return map;
  }, [membersData?.members]);

  const hasMemberPresence = useMemo(
    () => (membersData?.members || []).some((m) => typeof m.online === 'boolean'),
    [membersData?.members]
  );

  const [memberSearch, setMemberSearch] = useState('');
  const memberFilter = memberSearch.trim().toLowerCase();
  const visibleBots = useMemo(() => memberFilter
    ? installedBots.filter((bot) => bot.name?.toLowerCase().includes(memberFilter))
    : installedBots, [memberFilter, installedBots]);

  const groupedMembers = useMemo(() => {
    // Bots are rendered in their own dedicated "BOTS" section below with live
    // presence & avatars — exclude them here so they never appear twice.
    const rawMembers = membersData?.members || [];
    const seenUserIds = new Set<string>();
    const members = rawMembers.filter((m) => {
      const uid = m.userId || '';
      if (!uid || seenUserIds.has(uid)) return false;
      if (uid.startsWith('bot:') || installedBotIdSet.has(uid) || installedBotIdSet.has(uid.replace(/^bot:/, ''))) {
        return false;
      }
      seenUserIds.add(uid);
      return !memberFilter || [m.nickname, m.username, m.name, m.topRole?.name]
        .some((value) => value?.toLowerCase().includes(memberFilter));
    });
    if (!hasMemberPresence) {
      return {
        hasPresence: false,
        all: members,
        online: [] as SpaceMember[],
        offline: [] as SpaceMember[],
      };
    }
    const online: SpaceMember[] = [];
    const offline: SpaceMember[] = [];
    for (const m of members) {
      if (m.online) online.push(m);
      else offline.push(m);
    }
    return { hasPresence: true, all: members, online, offline };
  }, [membersData?.members, hasMemberPresence, installedBotIdSet, memberFilter]);

  const handlePinToggle = React.useCallback(async (msg: ChatMessage) => {
    if (!conversationId || !msg.id) return;
    try {
      if (msg.pinnedAt) {
        await chatApi.unpinMessage(conversationId, msg.id);
        toast({ title: 'Message unpinned' });
      } else {
        await chatApi.pinMessage(conversationId, msg.id);
        toast({ title: 'Message pinned' });
      }
      queryClient.invalidateQueries({ queryKey: ['chat', 'pinned', conversationId] });
      queryClient.invalidateQueries({ queryKey: ['messages', conversationId] });
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Pin action failed',
        description: err instanceof Error ? err.message : 'Unable to update pin',
      });
    }
  }, [conversationId, queryClient]);

  const handleOpenMessageThread = React.useCallback(async (msg: ChatMessage) => {
    if (!conversationId || !msg.id) return;
    try {
      let thread: SpaceThread;
      if (msg.threadSummary) {
        const res = await chatApi.getThreadByMessage(conversationId, msg.id);
        thread = res.thread;
      } else {
        const titlePreview = msg.body ? msg.body.slice(0, 48) : 'Thread';
        const res = await chatApi.createThread(conversationId, msg.id, {
          title: titlePreview,
        });
        thread = res.thread;
        queryClient.invalidateQueries({ queryKey: ['messages', conversationId] });
        queryClient.invalidateQueries({ queryKey: ['chat', 'threads', conversationId] });
      }
      setActiveThread({
        thread,
        parentMessage: {
          id: msg.id,
          body: msg.body,
          senderId: msg.senderId,
          createdAt: msg.createdAt,
          deleted: msg.deleted,
          authorName: msg.senderProfile?.name,
          authorUsername: msg.senderProfile?.username,
          authorAvatarUrl: msg.senderProfile?.avatarUrl,
          authorVerified: msg.senderProfile?.verified,
        },
      });
      setShowMemberList(false);
      setShowPinnedDrawer(false);
      setShowThreadsDrawer(false);
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Could not open thread',
        description: err instanceof Error ? err.message : 'Unable to start thread',
      });
    }
  }, [conversationId, queryClient]);

  const handleOpenForumThread = (thread: SpaceThread) => {
    setActiveThread({
      thread,
      parentMessage: thread.starterMessage
        ? {
            id: thread.starterMessage.id,
            body: thread.starterMessage.body,
            senderId: thread.createdBy,
            createdAt: thread.starterMessage.createdAt,
            deleted: thread.starterMessage.deleted,
            authorName: thread.author?.name,
            authorUsername: thread.author?.username,
            authorAvatarUrl: thread.author?.avatarUrl,
            authorVerified: thread.author?.verified,
          }
        : null,
    });
    setShowMemberList(false);
    setShowPinnedDrawer(false);
    setShowThreadsDrawer(false);
  };

  const handleJumpToPinned = (messageId: string) => {
    const el = document.getElementById(`message-${messageId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('bg-amber-400/30', 'ring-2', 'ring-amber-400');
      setTimeout(() => {
        el.classList.remove('bg-amber-400/30', 'ring-2', 'ring-amber-400');
      }, 1500);
    } else {
      toast({ title: 'Pinned message is older', description: 'Scroll up to load earlier messages.' });
    }
  };

  if (isLoadingSpace) {
    return (
      <div className="flex h-[80vh] items-center justify-center text-sm text-muted-foreground gap-2">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading channel...
      </div>
    );
  }

  if (!detail || !channel) {
    return (
      <div className="flex h-[80vh] flex-col items-center justify-center p-6 text-center space-y-3">
        <h2 className="text-lg font-semibold">Channel unavailable</h2>
        <p className="text-sm text-muted-foreground">
          You may not have access to this channel, or it may have been deleted.
        </p>
        <Button asChild variant="outline">
          <Link href={`/spaces/${spaceId}`}>Back to Space</Link>
        </Button>
      </div>
    );
  }

  if (channel.kind === 'voice') {
    return (
      <VoiceStage
        spaceId={spaceId}
        spaceName={detail.space.name}
        channel={channel}
        canConnect={permsCanConnect}
        canSpeakPerm={permsCanSpeak}
        canVideoPerm={permsCanVideo}
        canMuteMembersPerm={permsCanMuteMembers}
        canDeafenMembersPerm={permsCanDeafenMembers}
      />
    );
  }

  return (
    <div
      data-testid="space-channel-workspace"
      className={cn(
        'flex h-[calc(100dvh-7rem)] bg-background overflow-hidden',
        getDesktopWorkspaceHeightClass(dockEdge, 'dvh')
      )}
    >
      {/* Main Channel Thread */}
      <div className="flex-1 flex flex-col min-w-0 bg-background">
        {/* Header */}
        <header className="border-b border-border/60 px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-3 min-w-0 flex-1 basis-24">
            <div className="size-10 shrink-0 rounded-xl border border-border bg-foreground/5 hidden lg:grid place-items-center">
              {channel.kind === 'text' && !channel.icon ? (
                <MessageSquareText className="size-5" style={{ color: channel.iconColor || undefined }} />
              ) : (
                <ChannelIcon icon={channel.icon} iconColor={channel.iconColor} kind={channel.kind} className="size-5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h1 className="font-semibold tracking-tight text-base sm:text-lg truncate" data-testid="channel-header-name">
                  {channel.name}
                </h1>
                {channel.kind === 'announcement' && (
                  <Badge variant="secondary" className="text-[10px] shrink-0 hidden lg:inline-flex">
                    Announcement
                  </Badge>
                )}
                {slowModeSeconds > 0 && (
                  <Badge
                    variant="outline"
                    className="text-[10px] gap-1 shrink-0"
                    data-testid="channel-slowmode-badge"
                  >
                    <Clock className="w-3 h-3" />
                    {slowModeSeconds >= 3600
                      ? `${Math.floor(slowModeSeconds / 3600)}h`
                      : slowModeSeconds >= 60
                      ? `${Math.floor(slowModeSeconds / 60)}m`
                      : `${slowModeSeconds}s`}
                  </Badge>
                )}
              </div>
              <p
                className="text-xs text-muted-foreground dark:text-zinc-400 truncate max-w-xl"
                data-testid="channel-header-topic"
              >
                {channel.topic?.trim() || detail.space.name}
              </p>
            </div>
          </div>

          <div className="flex items-center lg:gap-1 shrink-0 rounded-full border border-border/70 p-1 [&>button]:rounded-full max-lg:[&>button]:px-1.5 max-lg:[&>button]:w-7 max-lg:[&_span]:hidden">
            {conversationId && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-muted-foreground hover:text-foreground"
                onClick={() => channel.kind === 'forum' ? openSearch(conversationId) : setFindOpen(!findOpen)}
                aria-label="Search channel messages"
                title="Search channel messages"
                data-testid="channel-search-btn"
              >
                <Search className="w-4 h-4" />
              </Button>
            )}

            {channel.kind === 'text' && (
              <Button
                type="button"
                variant={showThreadsDrawer ? 'secondary' : 'ghost'}
                size="sm"
                className="h-8 gap-1 px-2 text-muted-foreground hover:text-foreground"
                onClick={() => {
                  setShowThreadsDrawer((v) => !v);
                  setShowPinnedDrawer(false);
                  setShowMemberList(false);
                }}
                aria-label="Channel threads"
                title="Channel threads"
                data-testid="channel-threads-btn"
              >
                <MessageSquare className="w-4 h-4" />
                {channelThreads.filter((t) => !t.archivedAt).length > 0 && (
                  <span className="text-[11px] font-semibold">
                    {channelThreads.filter((t) => !t.archivedAt).length}
                  </span>
                )}
              </Button>
            )}

            {channel.kind !== 'forum' && (
              <Button
                type="button"
                variant={showPinnedDrawer ? 'secondary' : 'ghost'}
                size="sm"
                className="h-8 gap-1 px-2 text-muted-foreground hover:text-foreground"
                onClick={() => {
                  setShowPinnedDrawer((v) => !v);
                  setShowThreadsDrawer(false);
                  setShowMemberList(false);
                }}
                aria-label="Pinned messages"
                title="Pinned messages"
                data-testid="channel-pins-btn"
              >
                <Pin className="w-4 h-4" />
                {pinnedMessages.length > 0 && (
                  <span className="text-[11px] font-semibold">{pinnedMessages.length}</span>
                )}
              </Button>
            )}

            <Button
              type="button"
              variant={showMemberList ? 'secondary' : 'ghost'}
              size="icon"
              className="h-8 w-8 text-muted-foreground hover:text-foreground"
              onClick={() => {
                setShowMemberList(!showMemberList);
                setShowPinnedDrawer(false);
                setShowThreadsDrawer(false);
              }}
              aria-label="Toggle members list"
              title="Toggle members list"
              data-testid="channel-members-toggle-btn"
            >
              <Users className="w-4 h-4" />
            </Button>

            {permsCanCreateInvites && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-muted-foreground hover:text-foreground"
                onClick={() => setInviteOpen(true)}
                aria-label="Invite people"
                title="Invite people"
              >
                <UserPlus className="w-4 h-4" />
              </Button>
            )}

            {(permsCanManageChannels || permsCanManageRoles) && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-muted-foreground hover:text-foreground"
                onClick={() => setChannelSettingsOpen(true)}
                aria-label="Channel settings"
                title="Channel settings"
                data-testid="channel-settings-btn"
              >
                <Settings className="w-4 h-4" />
              </Button>
            )}
          </div>
        </header>

        {channel.kind === 'forum' ? (
          <ForumChannelView
            conversationId={conversationId}
            channelName={channel.name}
            canSendMessages={permsCanSend}
            activeThreadId={activeThread?.thread.threadConversationId}
            onSelectThread={handleOpenForumThread}
          />
        ) : (
          <>
            {findOpen && <InThreadSearchBar
              open
              conversationId={conversationId}
              messages={messages}
              members={membersData?.members}
              query={findQuery}
              onQueryChange={setFindQuery}
              hasOlder={Boolean(hasNextPage)}
              loadingOlder={isFetchingNextPage}
              loadOlder={fetchNextPage}
              onClose={() => { setFindOpen(false); setFindQuery(''); }}
            />}
            {/* Message List */}
            {isLoadingMessages && messages.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-muted-foreground gap-2 text-sm">
                <Loader2 className="w-4 h-4 animate-spin" /> Loading messages...
              </div>
            ) : (
              <MessageList
                searchQuery={findOpen ? findQuery : undefined}
                conversationKey={conversationId || channelId}
                messages={messages}
                currentUserId={profile?.userId || null}
                layout="channel"
                emptyState={
                  <ChannelEmptyState
                    name={channel.name}
                    canSend={permsCanSend}
                    announcement={channel.kind === 'announcement'}
                    onInvite={permsCanCreateInvites ? () => setInviteOpen(true) : undefined}
                  />
                }
                isGroupChat={true}
                hideReadReceipts={true}
                canDeleteAny={permsCanManageMessages}
                nicknameMap={nicknameMap}
                customEmojis={customEmojiMap}
                spaceId={spaceId}
                canPin={permsCanManageMessages}
                onPinToggle={handlePinToggle}
                canOpenThread={channel.kind === 'text' && permsCanSend}
                onOpenThread={channel.kind === 'text' ? handleOpenMessageThread : undefined}
                isLoadingMore={isFetchingNextPage}
                hasMore={hasNextPage}
                onLoadMore={fetchNextPage}
                onRetry={retryMessage}
                onDelete={deleteMessage}
              />
            )}

            {/* Typing Indicator */}
            {conversationId && <TypingIndicator conversationId={conversationId} />}

            {/* Composer or Read-Only Notice */}
            {permsCanSend ? (
              <>
                <MessageComposer
                  conversationId={conversationId}
                  spaceId={spaceId}
                  userPermissions={effectivePerms.toString()}
                  isSpaceOwner={isOwner}
                  isEncrypted={isChannelEncrypted}
                  conversationKind="channel"
                  keySummary={isTextChannel ? peerKeySummary : undefined}
                  isCheckingKeys={isTextChannel ? isCheckingKeys : false}
                  customEmojis={normalizedSpaceEmojis}
                  onSend={(text, replyToId) => {
                    if (slowModeSeconds > 0 && cooldownSeconds === 0) {
                      setCooldownSeconds(slowModeSeconds);
                    }
                    sendMessage(text, replyToId);
                  }}
                  cooldownSeconds={cooldownSeconds}
                  slowModeSeconds={slowModeSeconds}
                  placeholder={`Message ${channel.name}`}
                />
                <EncryptionFailureDialog
                  pendingFailure={pendingEncryptFailure}
                  onCancel={() => setPendingEncryptFailure(null)}
                  onRetry={async (pending) => {
                    setPendingEncryptFailure(null);
                    await sendMessage(pending.body, pending.replyToId, pending.forwardOf);
                  }}
                  onSendUnencrypted={async (pending) => {
                    setPendingEncryptFailure(null);
                    await sendMessage(pending.body, pending.replyToId, pending.forwardOf, {
                      forcePlaintextFallback: true,
                    });
                  }}
                />
              </>
            ) : (
              <div
                data-testid="channel-readonly-banner"
                className="border-t bg-muted/40 px-4 py-3 flex items-center justify-center gap-2 text-xs text-muted-foreground"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>
                  {channel.kind === 'announcement'
                    ? `Only moderators can post announcements in #${channel.name}. You can read and react.`
                    : `You do not have permission to send messages in #${channel.name}.`}
                </span>
              </div>
            )}
          </>
        )}
      </div>

      {/* Active Thread Sidebar */}
      {activeThread && conversationId && (
        <ThreadSidebar
          thread={activeThread.thread}
          parentConversationId={conversationId}
          spaceId={spaceId}
          parentMessage={activeThread.parentMessage}
          canSendMessages={permsCanSend}
          canManageMessages={permsCanManageMessages}
          slowModeSeconds={slowModeSeconds}
          nicknameMap={nicknameMap}
          onThreadUpdated={(updated) =>
            setActiveThread((prev) => (prev ? { ...prev, thread: updated } : prev))
          }
          onClose={() => setActiveThread(null)}
        />
      )}

      {/* Channel Threads List Drawer */}
      {showThreadsDrawer && !activeThread && (
        <ChannelPanel
          kind="threads"
          inline={wide}
          onClose={() => setShowThreadsDrawer(false)}
        >
          <div className="flex items-center justify-between px-1 pb-2 border-b">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5" /> Threads ({channelThreads.length})
            </p>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              onClick={() => setShowThreadsDrawer(false)}
              aria-label="Close threads panel"
            >
              <X className="w-3.5 h-3.5" />
            </Button>
          </div>
          {channelThreads.length === 0 ? (
            <p className="text-xs text-muted-foreground py-6 text-center">
              No threads in this channel yet. Hover any message to start a thread.
            </p>
          ) : (
            <div className="space-y-2">
              {channelThreads.map((t) => (
                <button
                  key={t.threadConversationId}
                  type="button"
                  onClick={() => handleOpenForumThread(t)}
                  className="w-full text-left rounded-lg border bg-background p-2.5 space-y-1 hover:border-primary/40 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold truncate">
                      {t.title || t.starterMessage?.body || 'Thread'}
                    </span>
                    {t.archivedAt && (
                      <Badge variant="secondary" className="text-[9px] shrink-0">
                        Archived
                      </Badge>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {t.messageCount} replies
                  </p>
                </button>
              ))}
            </div>
          )}
        </ChannelPanel>
      )}

      {/* Pinned Messages Panel */}
      {showPinnedDrawer && (
        <ChannelPanel
          kind="pins"
          inline={wide}
          onClose={() => setShowPinnedDrawer(false)}
        >
          <div className="flex items-center justify-between px-1 pb-2 border-b">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Pin className="w-3.5 h-3.5" /> Pinned ({pinnedMessages.length})
            </p>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-6 w-6"
              onClick={() => setShowPinnedDrawer(false)}
              aria-label="Close pinned messages"
            >
              <X className="w-3.5 h-3.5" />
            </Button>
          </div>
          {pinnedMessages.length === 0 ? (
            <p className="text-xs text-muted-foreground py-6 text-center">
              No pinned messages in this channel yet.
            </p>
          ) : (
            <div className="space-y-2">
              {pinnedMessages.map((pm) => {
                const authorLabel =
                  (pm.senderId && nicknameMap[pm.senderId]) || pm.senderId?.slice(0, 8) || 'Member';
                return (
                  <div
                    key={pm.id}
                    className="rounded-lg border bg-background p-2.5 space-y-1.5 hover:border-primary/40 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                      <span className="font-semibold text-foreground truncate">{authorLabel}</span>
                      {permsCanManageMessages && (
                        <button
                          type="button"
                          onClick={() => handlePinToggle(pm)}
                          aria-label="Unpin message"
                          className="text-muted-foreground hover:text-destructive"
                        >
                          <PinOff className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleJumpToPinned(pm.id)}
                      className="text-left text-xs text-foreground/90 line-clamp-3 hover:underline w-full"
                    >
                      {pm.body}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </ChannelPanel>
      )}

      {/* Collapsible Right Member List Sidebar */}
      {showMemberList && (
        <ChannelPanel
          kind="members"
          inline={wide}
          onClose={() => setShowMemberList(false)}
        >
          <div className="space-y-3">
            <div className="flex items-center gap-2 h-11 px-1">
              <Users className="size-4" />
              <h2 className="text-[15px] font-semibold tracking-tight">Members</h2>
              <span className="rounded-full bg-foreground/10 text-xs px-2 py-0.5 tabular-nums">
                {detail.space.memberCount ?? membersData?.members?.length ?? 0}
              </span>
              <Link
                href={`/spaces/${spaceId}/settings?tab=members`}
                className="ml-auto text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                Manage
              </Link>
            </div>
            <SidebarSearch label="Find people or bots" value={memberSearch} onChange={setMemberSearch} />
          </div>

          {memberFilter && !groupedMembers.all.length && !visibleBots.length && (
            <p className="text-sm text-muted-foreground px-2">No matching members or bots</p>
          )}

          {(groupedMembers.hasPresence
            ? [
                { label: 'Online', list: groupedMembers.online },
                { label: 'Offline', list: groupedMembers.offline },
              ]
            : [{ label: 'Members', list: groupedMembers.all }]
          )
            .filter((g) => g.list.length > 0)
            .map((group) => (
              <div key={group.label} className="space-y-2">
                <p
                  data-testid="member-sidebar-group-heading"
                  className="flex items-center gap-2 text-[11px] uppercase font-semibold tracking-wider text-muted-foreground px-2"
                >
                  {groupedMembers.hasPresence && (
                    <span className={cn('size-1.5 rounded-full', group.list === groupedMembers.online ? 'bg-emerald-500' : 'bg-muted-foreground')} />
                  )}
                  {group.label}
                  <span className="h-px flex-1 bg-border/60" />
                  <span className="tabular-nums">{group.list.length}</span>
                </p>
                <div className="space-y-0.5">
                  {group.list.map((m) => (
                    <CompactMemberEntry
                      key={m.userId}
                      member={m}
                      showPresenceDot={groupedMembers.hasPresence}
                      userContextCommands={userContextCommands}
                      conversationId={conversationId ?? undefined}
                      spaceContext={{
                        spaceId,
                        nickname: m.nickname,
                        roles: Array.isArray(m.roles)
                          ? (m.roles.filter((r) => typeof r !== 'string') as MemberRoleSummary[])
                          : [],
                        canManageNicknames: permsCanManageNicknames,
                        canKick: permsCanKick,
                        onUpdateNickname: async (uid, nick) => {
                          await updateMemberNicknameMutation.mutateAsync({ userId: uid, nickname: nick });
                          toast({ title: nick ? 'Nickname updated' : 'Nickname cleared' });
                        },
                        onKick: async (uid) => {
                          await kickMemberMutation.mutateAsync(uid);
                          toast({ title: 'Member kicked' });
                        },
                      }}
                    />
                  ))}
                </div>
              </div>
            ))}

          {visibleBots.length > 0 && (
            <div className="space-y-2">
              <p
                data-testid="member-sidebar-group-heading"
                className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground px-2"
              >
                <Bot className="size-3.5" /> Bots
                <span className="h-px flex-1 bg-border/60" />
                <span className="tabular-nums">{visibleBots.length}</span>
              </p>
              <div className="space-y-0.5">
                {visibleBots.map((bot) => {
                  const pres = botPresencesQuery.data?.[bot.botId];
                  const status = pres?.status ?? 'offline';
                  const dotColor =
                    status === 'online'
                      ? 'bg-emerald-500'
                      : status === 'idle'
                        ? 'bg-amber-400'
                        : status === 'dnd'
                          ? 'bg-rose-500'
                          : 'bg-zinc-400 dark:bg-zinc-600';
                  return (
                    <UserPopover key={bot.botId} userId={`bot:${bot.botId}`} botProfile={bot}>
                      <button
                        type="button"
                        data-testid={`bot-sidebar-item-${bot.botId}`}
                        className="w-full text-left flex items-center gap-2.5 px-2 py-1.5 rounded-xl hover:bg-foreground/5 transition-colors"
                      >
                        <div className="relative shrink-0">
                          <Avatar className="w-8 h-8 border border-border/70 dark:border-zinc-800">
                            {bot.avatarUrl && (
                              <AvatarImage src={normalizeStorageUrl(bot.avatarUrl)} alt={bot.name} />
                            )}
                            <AvatarFallback className="text-[11px] font-semibold bg-foreground/10 text-foreground">
                              {(bot.name?.[0] || 'B').toUpperCase()}
                            </AvatarFallback>
                          </Avatar>
                          <span
                            className={cn(
                              'absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-zinc-100 dark:border-zinc-950',
                              dotColor
                            )}
                            title={status}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-[13px] font-semibold truncate text-foreground">
                              {bot.name}
                            </span>
                            <span className="inline-flex items-center rounded bg-foreground/10 text-foreground px-1 py-0.5 text-[9px] font-bold uppercase shrink-0">
                              BOT
                            </span>
                          </div>
                          {pres?.activity && (
                            <p className="text-[10px] text-muted-foreground truncate">
                              {pres.activity}
                            </p>
                          )}
                        </div>
                      </button>
                    </UserPopover>
                  );
                })}
              </div>
            </div>
          )}
        </ChannelPanel>
      )}

      {/* Dialogs */}
      {inviteOpen && (
        <SpaceInviteDialog
          spaceId={spaceId}
          spaceName={detail.space.name}
          canViewAllInvites={permsCanManageSpace}
          open={inviteOpen}
          onOpenChange={setInviteOpen}
        />
      )}

      {channelSettingsOpen && (
        <ChannelSettingsDialog
          spaceId={spaceId}
          channel={channel}
          categories={detail.categories}
          roles={detail.roles}
          canManageChannels={permsCanManageChannels}
          canManageRoles={permsCanManageRoles}
          open={channelSettingsOpen}
          onOpenChange={setChannelSettingsOpen}
        />
      )}

      {detail.space.welcomeScreen && (
        <WelcomeModal
          spaceId={spaceId}
          spaceName={detail.space.name}
          welcomeScreen={detail.space.welcomeScreen}
          channels={detail.channels}
          open={welcomeModalOpen}
          onOpenChange={setWelcomeModalOpen}
        />
      )}
    </div>
  );
}
