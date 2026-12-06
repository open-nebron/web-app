'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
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
  Settings,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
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
import {
  getDesktopWorkspaceHeightClass,
  useSpacesStore,
} from '@/lib/spaces-store';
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
import { VoiceStage } from '@/components/spaces/voice-stage';
import { SpaceInviteDialog } from '@/components/spaces/invite-dialog';
import { ChannelSettingsDialog } from '@/components/spaces/channel-settings-dialog';
import { ThreadSidebar } from '@/components/spaces/thread-sidebar';
import { ForumChannelView } from '@/components/spaces/forum-channel-view';
import { WelcomeModal } from '@/components/spaces/welcome-modal';
import { cn, normalizeStorageUrl } from '@/lib/utils';

function CompactMemberEntry({
  member,
  spaceContext,
}: {
  member: SpaceMember;
  spaceContext: UserPopoverSpaceContext;
}) {
  const { data: user } = useUser(member.userId);
  const presence = usePresence(member.userId);
  const baseName = member.name || user?.name || member.username || user?.username || member.userId.slice(0, 8);
  const displayName = member.nickname || baseName;
  const initial = (displayName[0] || 'U').toUpperCase();
  const isOnline = member.online || presence?.status === 'online';
  const roleColor = member.topRole?.color || null;

  return (
    <UserPopover userId={member.userId} spaceContext={spaceContext}>
      <button
        type="button"
        className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-md hover:bg-accent/50 transition-colors text-left"
      >
        <div className="relative shrink-0">
          <Avatar className="w-7 h-7 border">
            {(member.avatarUrl || user?.avatarUrl) && (
              <AvatarImage
                src={normalizeStorageUrl((member.avatarUrl || user?.avatarUrl) as string)}
                alt={displayName}
              />
            )}
            <AvatarFallback className="text-[10px]">{initial}</AvatarFallback>
          </Avatar>
          <span
            className={cn(
              'absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-card',
              isOnline ? 'bg-emerald-500' : 'bg-muted-foreground/40'
            )}
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1 min-w-0">
            {roleColor && (
              <svg className="w-2 h-2 shrink-0" viewBox="0 0 8 8" aria-hidden="true">
                <circle cx="4" cy="4" r="4" fill={roleColor} />
              </svg>
            )}
            <span className="text-xs font-medium truncate text-foreground">
              {displayName}
            </span>
            <VerifiedBadge verified={Boolean(member.verified || user?.verified)} size="sm" />
            {member.isOwner && <Crown className="w-3 h-3 text-amber-500 shrink-0" />}
          </div>
          {member.topRole?.name && (
            <p className="text-[10px] text-muted-foreground truncate">{member.topRole.name}</p>
          )}
        </div>
      </button>
    </UserPopover>
  );
}

export default function SpaceChannelPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const spaceId = params?.spaceId as string;
  const channelId = params?.channelId as string;
  const showWelcomeParam = searchParams?.get('welcome') === '1';

  const { data: profile } = useProfile();
  const { data: detail, isLoading: isLoadingSpace } = useSpaceDetail(spaceId);
  const { data: chPermData } = useChannelPermissions(spaceId, channelId, profile?.userId);
  const { data: membersData } = useSpaceMembers(spaceId);

  const queryClient = useQueryClient();
  const { subscribeChannel, status: wsStatus } = useWsClient();
  const clearChannelUnread = useSpacesStore((s) => s.clearChannelUnread);
  const dockEdge = useSpacesStore((s) => s.dockEdge);
  const kickMemberMutation = useKickMember(spaceId);
  const updateMemberNicknameMutation = useUpdateMemberNickname(spaceId);

  const [showMemberList, setShowMemberList] = useState(false);
  const [showPinnedDrawer, setShowPinnedDrawer] = useState(false);
  const [showThreadsDrawer, setShowThreadsDrawer] = useState(false);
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
  const { data: peerKeySummary, isLoading: isCheckingKeys } = usePeerKeyStatus(
    isTextChannel ? otherSpaceMemberIds : []
  );
  const isChannelEncrypted = Boolean(
    isTextChannel &&
      (peerKeySummary?.mode === 'encrypted' || peerKeySummary?.mode === 'partial')
  );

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
  } = useMessages(conversationId, { memberUserIds: spaceMemberIds });

  const { sendMessage } = useSendMessage(conversationId, {
    encrypted: isChannelEncrypted,
    skipE2E: !isTextChannel,
    conversationKind: 'channel',
    memberUserIds: spaceMemberIds,
    onEncryptFailure: (failure) => setPendingEncryptFailure(failure),
    onSlowMode: (retryAfter) => {
      setCooldownSeconds(retryAfter);
      toast({
        variant: 'destructive',
        title: 'Slow mode active',
        description: `Please wait ${retryAfter}s before sending another message.`,
      });
    },
  });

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

  useEffect(() => {
    if (spaceId && channelId) {
      clearChannelUnread(spaceId, channelId);
    }
  }, [spaceId, channelId, clearChannelUnread]);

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

  const groupedMembers = useMemo(() => {
    const admins: SpaceMember[] = [];
    const online: SpaceMember[] = [];
    const offline: SpaceMember[] = [];
    for (const m of membersData?.members || []) {
      const isAdmin = m.isOwner || (m.topRole?.position ?? 0) >= 10;
      if (isAdmin) admins.push(m);
      else if (m.online) online.push(m);
      else offline.push(m);
    }
    return { admins, online, offline };
  }, [membersData?.members]);

  const handlePinToggle = async (msg: ChatMessage) => {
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
  };

  const handleOpenMessageThread = async (msg: ChatMessage) => {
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
  };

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
      className={cn(
        'flex h-[calc(100vh-3.5rem)] bg-background overflow-hidden',
        getDesktopWorkspaceHeightClass(dockEdge, 'screen')
      )}
    >
      {/* Main Channel Thread */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="h-14 border-b px-4 flex items-center justify-between gap-3 shrink-0 bg-background/95">
          <div className="flex items-center gap-2 min-w-0">
            {channel.kind === 'announcement' ? (
              <Megaphone className="w-5 h-5 text-amber-500 shrink-0" />
            ) : channel.kind === 'forum' ? (
              <MessageSquareText className="w-5 h-5 text-sky-500 shrink-0" />
            ) : (
              <Hash className="w-5 h-5 text-muted-foreground shrink-0" />
            )}
            <h1 className="font-bold text-base truncate" data-testid="channel-header-name">
              {channel.name}
            </h1>
            {channel.kind === 'announcement' && (
              <Badge variant="secondary" className="text-[10px] shrink-0">
                Announcement
              </Badge>
            )}
            {isTextChannel && (
              <EncryptionLockIndicator
                messages={messages}
                peerKeySummary={peerKeySummary}
              />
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
            {channel.topic && (
              <span className="hidden sm:inline-block text-xs text-muted-foreground border-l pl-2 truncate max-w-md">
                {channel.topic}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {permsCanCreateInvites && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8"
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
                className="h-8 w-8"
                onClick={() => setChannelSettingsOpen(true)}
                aria-label="Channel settings"
                title="Channel settings"
              >
                <Settings className="w-4 h-4" />
              </Button>
            )}

            {channel.kind === 'text' && (
              <Button
                type="button"
                variant={showThreadsDrawer ? 'secondary' : 'ghost'}
                size="sm"
                className="h-8 gap-1 px-2"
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
                className="h-8 gap-1 px-2"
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
              className="h-8 w-8"
              onClick={() => {
                setShowMemberList((v) => !v);
                setShowPinnedDrawer(false);
                setShowThreadsDrawer(false);
              }}
              aria-label="Toggle members list"
              title="Toggle members list"
            >
              <Users className="w-4 h-4" />
            </Button>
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
            {/* Message List */}
            {isLoadingMessages && messages.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-muted-foreground gap-2 text-sm">
                <Loader2 className="w-4 h-4 animate-spin" /> Loading messages...
              </div>
            ) : (
              <MessageList
                messages={messages}
                currentUserId={profile?.userId || null}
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
                onLoadMore={() => fetchNextPage()}
                onRetry={(msg) => sendMessage(msg.body, msg.replyToId || undefined)}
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
                  placeholder={`Message #${channel.name}`}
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
        <aside
          data-testid="channel-threads-panel"
          className="hidden sm:flex w-72 border-l bg-card flex-col p-3 overflow-y-auto shrink-0 space-y-2"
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
        </aside>
      )}

      {/* Pinned Messages Panel */}
      {showPinnedDrawer && (
        <aside
          data-testid="pinned-messages-panel"
          className="hidden sm:flex w-72 border-l bg-card flex-col p-3 overflow-y-auto shrink-0 space-y-2"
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
        </aside>
      )}

      {/* Collapsible Right Member List Drawer */}
      {showMemberList && (
        <aside className="hidden lg:flex w-60 border-l bg-card flex-col p-3 overflow-y-auto shrink-0 space-y-3">
          <div className="flex items-center justify-between px-1 pb-1 border-b">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Members — {detail.space.memberCount}
            </p>
            <Link
              href={`/spaces/${spaceId}/settings?tab=members`}
              className="text-[11px] text-primary hover:underline"
            >
              Manage
            </Link>
          </div>

          {[
            { label: `Admins — ${groupedMembers.admins.length}`, list: groupedMembers.admins },
            { label: `Online — ${groupedMembers.online.length}`, list: groupedMembers.online },
            { label: `Offline — ${groupedMembers.offline.length}`, list: groupedMembers.offline },
          ]
            .filter((g) => g.list.length > 0)
            .map((group) => (
              <div key={group.label} className="space-y-1">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground px-2">
                  {group.label}
                </p>
                <div className="space-y-0.5">
                  {group.list.map((m) => (
                    <CompactMemberEntry
                      key={m.userId}
                      member={m}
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
        </aside>
      )}

      {/* Dialogs */}
      <SpaceInviteDialog
        spaceId={spaceId}
        spaceName={detail.space.name}
        canViewAllInvites={permsCanManageSpace}
        open={inviteOpen}
        onOpenChange={setInviteOpen}
      />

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
