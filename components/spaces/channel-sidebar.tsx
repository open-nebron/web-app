'use client';

import dynamic from 'next/dynamic';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BellOff,
  ChevronDown,
  FolderPlus,
  Hash,
  Loader2,
  LogOut,
  Megaphone,
  MessageSquareText,
  Pencil,
  Plus,
  Settings,
  SlidersHorizontal,
  UserPlus,
  Volume2,
} from 'lucide-react';
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, verticalListSortingStrategy } from '@dnd-kit/sortable';
import {
  canCreateInvites,
  canManageChannels,
  canManageRoles,
  canManageSpace,
  groupChannelsByCategory,
  parsePermissions,
  spacesApi,
  type MuteDuration,
  type SpaceChannel,
  type SpaceChannelKind,
} from '@/lib/spaces-api';
import { useQueryClient } from '@tanstack/react-query';
import {
  spacesQueryKeys,
  useCreateCategory,
  useCreateChannel,
  useKickMember,
  useMuteChannel,
  useMuteSpace,
  useReorderCategories,
  useReorderChannels,
  useSpaceDetail,
  useSpaceMutes,
  useSpaceUnread,
  useUpdateMyNickname,
} from '@/hooks/useSpaces';
import { useSpacesStore } from '@/lib/spaces-store';
import { useProfile } from '@/hooks/use-profile';
import { useWsClient, useWsEvent } from '@/hooks/use-ws';
import type { WSMessageNewPayload } from '@/lib/chat-types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { toast } from '@/components/ui/use-toast';
import { cn, normalizeStorageUrl } from '@/lib/utils';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useHiddenChannels } from './channel-menu';
import { SidebarSearch } from './sidebar-search';
import { SidebarUserMenu } from '@/components/layout/sidebar-user-menu';
import { CategoryGroup } from './category-group';
import { ChannelItem } from './channel-item';
import { ChannelIconPicker } from './channel-icon';

const VoiceChannelPanel = dynamic(() => import('./voice-channel-panel').then((m) => m.VoiceChannelPanel), { ssr: false });
const SpaceInviteDialog = dynamic(() => import('./invite-dialog').then((m) => m.SpaceInviteDialog), { ssr: false });
const SpaceSettingsDialog = dynamic(() => import('./space-settings-dialog').then((m) => m.SpaceSettingsDialog), { ssr: false });
const ChannelSettingsDialog = dynamic(() => import('./channel-settings-dialog').then((m) => m.ChannelSettingsDialog), { ssr: false });

interface ChannelSidebarProps {
  spaceId: string;
  activeChannelId?: string;
}

// Keep unread tracking alive when the mobile drawer is closed.
export function ChannelEvents({ spaceId, activeChannelId }: ChannelSidebarProps) {
  const queryClient = useQueryClient();
  const { data: detail } = useSpaceDetail(spaceId);
  const { data: profile } = useProfile();
  const { subscribeChannel, status: wsStatus } = useWsClient();
  const { data: unreadData, dataUpdatedAt, isFetchedAfterMount } = useSpaceUnread(spaceId);
  const setSpaceUnreadSnapshot = useSpacesStore((s) => s.setSpaceUnreadSnapshot);
  const incrementUnread = useSpacesStore((s) => s.incrementUnread);

  // Subscribe to all visible text/announcement/forum channel conversations for unread tracking
  useEffect(() => {
    if (!detail?.channels || wsStatus !== 'connected') return;
    detail.channels.forEach((ch) => {
      if (ch.kind !== 'voice' && ch.conversationId) {
        subscribeChannel(ch.conversationId);
      }
    });
  }, [detail?.channels, wsStatus, subscribeChannel]);

  // Only hydrate on a new snapshot. Switching tabs must not replay cached counts.
  const activeId = React.useRef(activeChannelId);
  activeId.current = activeChannelId;
  useEffect(() => {
    if (!unreadData?.channels || !isFetchedAfterMount) return;
    for (const ch of unreadData.channels) {
      if (!ch.unreadCount || !ch.conversationId) continue;
      const key = ['messages', ch.conversationId];
      const cached = queryClient.getQueryState(key);
      if (cached && (!ch.lastMessageAt || Date.parse(ch.lastMessageAt) > cached.dataUpdatedAt)) {
        void queryClient.invalidateQueries({ queryKey: key });
      }
    }
    setSpaceUnreadSnapshot(spaceId, unreadData.channels.map((ch) =>
      ch.channelId === activeId.current && !document.hidden
        ? { ...ch, unreadCount: 0, hasMention: false, mentionCount: 0 }
        : ch
    ));
  }, [spaceId, dataUpdatedAt, unreadData, isFetchedAfterMount, queryClient, setSpaceUnreadSnapshot]);

  // Increment unread badge for background channel messages (even if muted; toast suppressed)
  useWsEvent('message.new', (payload: WSMessageNewPayload) => {
    const convId = payload?.message?.conversationId;
    if (!convId || !detail?.channels) return;
    if (payload.message.senderId === profile?.userId || payload.message.kind === 'system') return;
    const targetCh = detail.channels.find((c) => c.conversationId === convId);
    if (targetCh && (targetCh.id !== activeChannelId || document.hidden)) {
      void queryClient.invalidateQueries({ queryKey: ['messages', convId], refetchType: 'none' });
      incrementUnread(spaceId, targetCh.id);
    }
  });

  useWsEvent('space.voice_state', (payload: { spaceId?: string; channelId?: string; afkChannelId?: string }) => {
    if (!payload?.spaceId || payload.spaceId !== spaceId || !payload.channelId) return;
    queryClient.invalidateQueries({
      queryKey: spacesQueryKeys.voiceState(spaceId, payload.channelId),
    });
    if (payload.afkChannelId) {
      queryClient.invalidateQueries({
        queryKey: spacesQueryKeys.voiceState(spaceId, payload.afkChannelId),
      });
    }
  });

  return null;
}

export function ChannelSidebar({ spaceId, activeChannelId }: ChannelSidebarProps) {
  const router = useRouter();
  const { data: detail, isLoading, isError } = useSpaceDetail(spaceId);
  const { data: profile } = useProfile();
  const dockEdge = useSpacesStore((s) => s.dockEdge);

  const createChannelMutation = useCreateChannel(spaceId);
  const createCategoryMutation = useCreateCategory(spaceId);
  const reorderCategoriesMutation = useReorderCategories(spaceId);
  const reorderChannelsMutation = useReorderChannels(spaceId);
  const leaveMutation = useKickMember(spaceId);
  const muteSpaceMutation = useMuteSpace(spaceId);
  const muteChannelMutation = useMuteChannel(spaceId);
  const updateNicknameMutation = useUpdateMyNickname(spaceId);
  const { data: mutesData } = useSpaceMutes(spaceId);

  const dndSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } })
  );

  const unreadByChannel = useSpacesStore((s) => s.unreadByChannel);
  const mentionsByChannel = useSpacesStore((s) => s.mentionsByChannel);
  const activeVoice = useSpacesStore((s) => s.activeVoice);
  const setActiveVoice = useSpacesStore((s) => s.setActiveVoice);

  const [inviteOpen, setInviteOpen] = useState(false);
  const [quickSettingsOpen, setQuickSettingsOpen] = useState(false);
  const [settingsChannel, setSettingsChannel] = useState<SpaceChannel | null>(null);
  const [nicknameOpen, setNicknameOpen] = useState(false);
  const [draftNickname, setDraftNickname] = useState('');

  const [createChannelOpen, setCreateChannelOpen] = useState(false);
  const [newChannelName, setNewChannelName] = useState('');
  const [newChannelKind, setNewChannelKind] = useState<SpaceChannelKind>('text');
  const [newChannelCategoryId, setNewChannelCategoryId] = useState<string>('none');
  const [newChannelIcon, setNewChannelIcon] = useState<string | null>(null);
  const [newChannelIconColor, setNewChannelIconColor] = useState<string | null>(null);

  const [createCategoryOpen, setCreateCategoryOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');

  const myPerms = useMemo(() => {
    try {
      return parsePermissions(detail?.myPermissions || '0');
    } catch {
      return BigInt(0);
    }
  }, [detail?.myPermissions]);

  const isOwner = Boolean(detail?.isOwner);
  const permsCanManageChannels = isOwner || canManageChannels(myPerms);
  const permsCanManageRoles = isOwner || canManageRoles(myPerms);
  const permsCanManageSpace = isOwner || canManageSpace(myPerms);
  const permsCanCreateInvites = isOwner || canCreateInvites(myPerms);

  const mutedChannelIds = useMemo(
    () => new Set((mutesData?.channelMutes || []).map((m) => m.channelId)),
    [mutesData?.channelMutes]
  );

  const handleMuteSpace = async (duration: MuteDuration) => {
    try {
      await muteSpaceMutation.mutateAsync(duration);
      toast({ title: duration ? 'Space muted' : 'Space unmuted' });
    } catch {
      toast({ variant: 'destructive', title: 'Failed to update mute' });
    }
  };

  const handleMuteChannel = async (channelId: string, duration: MuteDuration) => {
    try {
      await muteChannelMutation.mutateAsync({ channelId, duration });
      toast({ title: duration ? 'Channel muted' : 'Channel unmuted' });
    } catch {
      toast({ variant: 'destructive', title: 'Failed to update mute' });
    }
  };

  const handleSaveNickname = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const cleaned = draftNickname.trim();
      await updateNicknameMutation.mutateAsync(cleaned.length > 0 ? cleaned : null);
      setNicknameOpen(false);
      toast({ title: cleaned.length > 0 ? 'Nickname updated' : 'Nickname reset' });
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Could not update nickname',
        description: err instanceof Error ? err.message : 'Failed to update nickname',
      });
    }
  };

  const [channelSearch, setChannelSearch] = useState('');
  useEffect(() => setChannelSearch(''), [spaceId]);
  const filter = channelSearch.trim().toLowerCase();
  const { hidden, toggle } = useHiddenChannels(spaceId);
  const grouped = useMemo(() => {
    if (!detail) return { categorized: [], uncategorized: [] };
    return groupChannelsByCategory(detail.categories, detail.channels);
  }, [detail]);

  // Search across collapsed categories, keeping the original drag order intact.
  const visibleChannels = useMemo(() => filter
    ? detail?.channels.filter((channel) => channel.name.toLowerCase().includes(filter)) ?? []
    : grouped.uncategorized.filter((ch) => !hidden.includes(ch.id)), [detail?.channels, filter, grouped.uncategorized, hidden]);
  const visibleCategories = filter ? [] : grouped.categorized.map((group) => ({
    ...group, channels: group.channels.filter((ch) => !hidden.includes(ch.id)),
  }));

  const openChannel = (id: string) => {
    const href = `/spaces/${spaceId}/channels/${id}`;
    // The channel page already has the route code and space detail. During a call,
    // skip the RSC round trip that can fall back to a document load on failure.
    if (useSpacesStore.getState().activeVoice && activeChannelId &&
        window.location.pathname === `/spaces/${spaceId}/channels/${activeChannelId}`) {
      if (window.location.pathname !== href) window.history.pushState(null, '', href);
      return;
    }
    router.push(href);
  };

  const handleSelectChannel = async (channel: SpaceChannel) => {
    if (channel.kind !== 'voice') {
      openChannel(channel.id);
      return;
    }

    // Voice channel: connect to LiveKit + open voice stage
    if (activeVoice?.channelId !== channel.id) {
      try {
        const res = await spacesApi.joinVoiceChannel(spaceId, channel.id);
        setActiveVoice({
          spaceId,
          spaceName: detail?.space.name || 'Space',
          channelId: channel.id,
          channelName: channel.name,
          roomName: res.roomName,
          livekitUrl: res.livekitUrl,
          token: res.token,
          canPublish: res.canPublish,
          canPublishVideo: res.canPublishVideo,
          videoLimitReached: res.videoLimitReached,
          serverMuted: res.serverMuted,
          serverDeafened: res.serverDeafened,
          isAfkChannel: res.isAfkChannel,
          joinedAt: new Date().toISOString(),
        });
      } catch (err: unknown) {
        toast({
          variant: 'destructive',
          title: 'Cannot join voice channel',
          description: err instanceof Error ? err.message : 'Missing voice permission',
        });
        return;
      }
    }
    openChannel(channel.id);
  };

  const handleSidebarDragEnd = async (event: DragEndEvent) => {
    if (!permsCanManageChannels || !detail) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;

    const activeData = active.data.current as
      | { type: 'category'; categoryId: string }
      | { type: 'channel'; channelId: string; categoryId: string }
      | undefined;
    const overData = over.data.current as
      | { type: 'category'; categoryId: string }
      | { type: 'channel'; channelId: string; categoryId: string }
      | undefined;
    if (!activeData || !overData) return;

    if (activeData.type === 'category' && overData.type === 'category') {
      const catIds = grouped.categorized.map((g) => g.category.id);
      const oldIdx = catIds.indexOf(activeData.categoryId);
      const newIdx = catIds.indexOf(overData.categoryId);
      if (oldIdx !== -1 && newIdx !== -1 && oldIdx !== newIdx) {
        const nextOrder = arrayMove(catIds, oldIdx, newIdx);
        try {
          await reorderCategoriesMutation.mutateAsync(nextOrder);
        } catch {
          toast({ variant: 'destructive', title: 'Could not reorder categories' });
        }
      }
      return;
    }

    if (
      activeData.type === 'channel' &&
      overData.type === 'channel' &&
      activeData.categoryId === overData.categoryId
    ) {
      const bucketId = activeData.categoryId;
      const bucketChannels =
        bucketId === 'uncategorized'
          ? grouped.uncategorized
          : grouped.categorized.find((g) => g.category.id === bucketId)?.channels || [];
      const ids = bucketChannels.map((c) => c.id);
      const oldIdx = ids.indexOf(activeData.channelId);
      const newIdx = ids.indexOf(overData.channelId);
      if (oldIdx !== -1 && newIdx !== -1 && oldIdx !== newIdx) {
        const nextOrder = arrayMove(ids, oldIdx, newIdx);
        try {
          await reorderChannelsMutation.mutateAsync({ catId: bucketId, order: nextOrder });
        } catch {
          toast({ variant: 'destructive', title: 'Could not reorder channels' });
        }
      }
    }
  };

  const handleOpenCreateChannel = (categoryId?: string) => {
    setNewChannelCategoryId(categoryId || 'none');
    setNewChannelName('');
    setNewChannelKind('text');
    setNewChannelIcon(null);
    setNewChannelIconColor(null);
    setCreateChannelOpen(true);
  };

  const handleCreateChannelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newChannelName.trim();
    if (!cleaned) return;
    try {
      const ch = await createChannelMutation.mutateAsync({
        name: cleaned,
        kind: newChannelKind,
        categoryId: newChannelCategoryId === 'none' ? null : newChannelCategoryId,
        icon: newChannelIcon,
        iconColor: newChannelIconColor,
      });
      setCreateChannelOpen(false);
      setNewChannelName('');
      toast({ title: 'Channel created', description: `#${ch.name}` });
      if (ch.kind === 'text') {
        router.push(`/spaces/${spaceId}/channels/${ch.id}`);
      }
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Could not create channel',
        description: err instanceof Error ? err.message : 'Failed to create channel',
      });
    }
  };

  const handleCreateCategorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newCategoryName.trim();
    if (!cleaned) return;
    try {
      await createCategoryMutation.mutateAsync({ name: cleaned });
      setCreateCategoryOpen(false);
      setNewCategoryName('');
      toast({ title: 'Category created' });
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Could not create category',
        description: err instanceof Error ? err.message : 'Failed to create category',
      });
    }
  };

  const handleLeaveSpace = async () => {
    if (!profile?.userId) return;
    try {
      await leaveMutation.mutateAsync(profile.userId);
      toast({ title: 'Left space' });
      router.push('/');
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Cannot leave space',
        description: err instanceof Error ? err.message : 'Failed to leave space',
      });
    }
  };

  return (
    <>
      <aside
        aria-label="Space channels sidebar"
        data-testid="space-channel-sidebar"
        className={cn(
          'workspace-sidebar w-64 shrink-0 border-r border-border dark:border-white/5 bg-background flex flex-col select-none',
          dockEdge === 'top' ? 'h-full md:h-[calc(100vh-3.5rem)]' : 'h-screen sticky top-0'
        )}
      >
        {/* Space Header */}
        <div className="h-[68px] px-3 flex items-center justify-between shrink-0">
          {isLoading ? (
            <Skeleton className="h-5 w-36" />
          ) : detail ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  aria-label="Space menu"
                  data-testid="space-header-menu-btn"
                  className="w-full flex items-center gap-3 px-1 py-1.5 rounded-xl hover:bg-accent transition-colors text-left"
                >
                  <Avatar className="size-10 rounded-xl">
                    {detail.space.iconKey && <AvatarImage src={normalizeStorageUrl(detail.space.iconKey)} alt="" />}
                    <AvatarFallback className="rounded-xl bg-foreground text-background font-bold text-sm">
                      {detail.space.name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <span className="flex-1 min-w-0">
                    <span className="block font-semibold text-[15px] tracking-tight truncate">{detail.space.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {detail.channels.length} {detail.channels.length === 1 ? 'channel' : 'channels'}
                    </span>
                  </span>
                  <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56">
                {permsCanCreateInvites && (
                  <DropdownMenuItem onClick={() => setInviteOpen(true)}>
                    <UserPlus className="w-4 h-4 mr-2" />
                    <span>Invite People</span>
                  </DropdownMenuItem>
                )}

                {permsCanManageChannels && (
                  <>
                    <DropdownMenuItem onClick={() => handleOpenCreateChannel()}>
                      <Plus className="w-4 h-4 mr-2" />
                      <span>Create Channel</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setCreateCategoryOpen(true)}>
                      <FolderPlus className="w-4 h-4 mr-2" />
                      <span>Create Category</span>
                    </DropdownMenuItem>
                  </>
                )}

                {permsCanManageSpace && (
                  <DropdownMenuItem onClick={() => setQuickSettingsOpen(true)}>
                    <SlidersHorizontal className="w-4 h-4 mr-2" />
                    <span>Edit Space Profile</span>
                  </DropdownMenuItem>
                )}

                <DropdownMenuItem asChild>
                  <Link href={`/spaces/${spaceId}/settings`} className="cursor-pointer">
                    <Settings className="w-4 h-4 mr-2" />
                    <span>Space Settings</span>
                  </Link>
                </DropdownMenuItem>

                <DropdownMenuItem
                  onClick={() => {
                    setDraftNickname('');
                    setNicknameOpen(true);
                  }}
                >
                  <Pencil className="w-4 h-4 mr-2" />
                  <span>Edit Server Nickname</span>
                </DropdownMenuItem>

                <DropdownMenuSeparator />
                {mutesData?.spaceMuted ? (
                  <DropdownMenuItem onClick={() => handleMuteSpace(null)}>
                    <BellOff className="w-4 h-4 mr-2" />
                    <span>Unmute Space</span>
                  </DropdownMenuItem>
                ) : (
                  <>
                    <DropdownMenuItem onClick={() => handleMuteSpace('hour')}>
                      <BellOff className="w-4 h-4 mr-2" />
                      <span>Mute Space (1h)</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleMuteSpace('week')}>
                      <BellOff className="w-4 h-4 mr-2" />
                      <span>Mute Space (1w)</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => handleMuteSpace('forever')}>
                      <BellOff className="w-4 h-4 mr-2" />
                      <span>Mute Space (Forever)</span>
                    </DropdownMenuItem>
                  </>
                )}

                {!isOwner && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={handleLeaveSpace}
                      className="text-destructive focus:text-destructive"
                    >
                      <LogOut className="w-4 h-4 mr-2" />
                      <span>Leave Space</span>
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <span className="text-sm font-medium text-muted-foreground">Space</span>
          )}
        </div>

        {detail && (
          <div className="px-3 pb-2">
            <SidebarSearch label="Find a channel" value={channelSearch} onChange={setChannelSearch} />
          </div>
        )}

        {/* Channel Tree */}
        <div className="flex-1 overflow-y-auto px-3 py-2 space-y-4">
          {isLoading ? (
            <div className="space-y-2 px-1">
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-7 w-full" />
              <Skeleton className="h-7 w-full" />
              <Skeleton className="h-4 w-24 mt-3" />
              <Skeleton className="h-7 w-full" />
            </div>
          ) : isError || !detail ? (
            <div className="px-2 py-4 text-xs text-muted-foreground">
              Unable to load channels for this space.
            </div>
          ) : filter && visibleChannels.length === 0 ? (
            <p className="text-sm text-muted-foreground px-2">No matching channels</p>
          ) : (
            <DndContext
              sensors={dndSensors}
              collisionDetection={closestCenter}
              onDragEnd={handleSidebarDragEnd}
            >
              {visibleChannels.length > 0 && (
                <SortableContext
                  items={visibleChannels.map((ch) => `ch:${ch.id}`)}
                  strategy={verticalListSortingStrategy}
                >
                  <div className="space-y-0.5">
                    {visibleChannels.map((ch) => (
                      <ChannelItem
                        key={ch.id}
                        channel={ch}
                        isActive={ch.id === activeChannelId}
                        canManage={permsCanManageChannels || permsCanManageRoles}
                        draggable={!filter && permsCanManageChannels}
                        unreadCount={unreadByChannel[ch.id] || 0}
                        mentionCount={mentionsByChannel[ch.id] || 0}
                        isMuted={mutedChannelIds.has(ch.id)}
                        onSelect={handleSelectChannel}
                        onOpenSettings={setSettingsChannel}
                        onMuteChannel={handleMuteChannel}
                      />
                    ))}
                  </div>
                </SortableContext>
              )}

              <SortableContext
                items={visibleCategories.map(({ category }) => `cat:${category.id}`)}
                strategy={verticalListSortingStrategy}
              >
                {visibleCategories.map(({ category, channels }) => (
                  <CategoryGroup
                    key={category.id}
                    category={category}
                    channels={channels}
                    activeChannelId={activeChannelId}
                    canManageChannels={permsCanManageChannels}
                    canManageRoles={permsCanManageRoles}
                    mutedChannelIds={mutedChannelIds}
                    onSelectChannel={handleSelectChannel}
                    onAddChannel={handleOpenCreateChannel}
                    onOpenChannelSettings={setSettingsChannel}
                    onMuteChannel={handleMuteChannel}
                  />
                ))}
              </SortableContext>
              {!filter && hidden.length > 0 && (
                <details className="text-xs text-muted-foreground px-2">
                  <summary className="cursor-pointer py-2">Hidden channels</summary>
                  {detail.channels.filter((ch) => hidden.includes(ch.id)).map((ch) => (
                    <button key={ch.id} type="button" className="flex justify-between w-full py-2 gap-2 hover:text-foreground" onClick={() => toggle(ch.id)}>
                      <span className="truncate">{ch.name}</span> Show
                    </button>
                  ))}
                </details>
              )}
            </DndContext>
          )}
        </div>

        {/* Persistent Active Voice Channel Control Strip */}
        {activeVoice && activeChannelId === activeVoice.channelId && <VoiceChannelPanel />}

        {/* Unified Bottom User Menu */}
        <SidebarUserMenu />
      </aside>

      {/* Modals */}
      {detail && (
        <>
          {inviteOpen && (
            <SpaceInviteDialog
              spaceId={spaceId}
              spaceName={detail.space.name}
              canViewAllInvites={permsCanManageSpace}
              open={inviteOpen}
              onOpenChange={setInviteOpen}
            />
          )}
          {quickSettingsOpen && (
            <SpaceSettingsDialog
              space={detail.space}
              open={quickSettingsOpen}
              onOpenChange={setQuickSettingsOpen}
            />
          )}
          {settingsChannel && (
            <ChannelSettingsDialog
              spaceId={spaceId}
              channel={settingsChannel}
              categories={detail.categories}
              roles={detail.roles}
              canManageChannels={permsCanManageChannels}
              canManageRoles={permsCanManageRoles}
              open={Boolean(settingsChannel)}
              onOpenChange={(open) => {
                if (!open) setSettingsChannel(null);
              }}
              onDeleted={() => {
                if (settingsChannel?.id === activeChannelId) {
                  router.push(`/spaces/${spaceId}`);
                }
              }}
            />
          )}
        </>
      )}

      {/* Create Channel Modal */}
      <Dialog open={createChannelOpen} onOpenChange={setCreateChannelOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Create Channel</DialogTitle>
            <DialogDescription>Add a text or voice channel to this space.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateChannelSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label>Channel Type</Label>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant={newChannelKind === 'text' ? 'default' : 'outline'}
                  className="justify-start gap-2"
                  onClick={() => setNewChannelKind('text')}
                >
                  <Hash className="w-4 h-4" /> Text
                </Button>
                <Button
                  type="button"
                  variant={newChannelKind === 'voice' ? 'default' : 'outline'}
                  className="justify-start gap-2"
                  onClick={() => setNewChannelKind('voice')}
                >
                  <Volume2 className="w-4 h-4" /> Voice
                </Button>
                <Button
                  type="button"
                  variant={newChannelKind === 'announcement' ? 'default' : 'outline'}
                  className="justify-start gap-2"
                  onClick={() => setNewChannelKind('announcement')}
                >
                  <Megaphone className="w-4 h-4" /> Announcement
                </Button>
                <Button
                  type="button"
                  variant={newChannelKind === 'forum' ? 'default' : 'outline'}
                  className="justify-start gap-2"
                  onClick={() => setNewChannelKind('forum')}
                >
                  <MessageSquareText className="w-4 h-4" /> Forum
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                {newChannelKind === 'announcement'
                  ? 'Moderators post announcements; members read and react.'
                  : newChannelKind === 'forum'
                  ? 'Post topics with tags; each topic opens a dedicated discussion thread.'
                  : newChannelKind === 'voice'
                  ? 'Live audio/video stage and screen share.'
                  : 'Real-time messages, pinning, and inline threads.'}
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="new-channel-name">Channel Name</Label>
              <Input
                id="new-channel-name"
                value={newChannelName}
                onChange={(e) => setNewChannelName(e.target.value)}
                placeholder={newChannelKind === 'text' ? 'announcements' : 'Lounge'}
                maxLength={100}
                required
              />
            </div>

            <div className="space-y-2">
              <Label>Icon &amp; Color</Label>
              <ChannelIconPicker
                icon={newChannelIcon}
                iconColor={newChannelIconColor}
                kind={newChannelKind}
                onChange={({ icon, iconColor }) => {
                  setNewChannelIcon(icon);
                  setNewChannelIconColor(iconColor);
                }}
              />
            </div>

            {detail && detail.categories.length > 0 && (
              <div className="space-y-2">
                <Label>Category</Label>
                <Select value={newChannelCategoryId} onValueChange={setNewChannelCategoryId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No Category</SelectItem>
                    {detail.categories.map((cat) => (
                      <SelectItem key={cat.id} value={cat.id}>
                        {cat.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateChannelOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createChannelMutation.isPending}>
                {createChannelMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Create Channel
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Create Category Modal */}
      <Dialog open={createCategoryOpen} onOpenChange={setCreateCategoryOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Create Category</DialogTitle>
            <DialogDescription>Group channels together under a collapsible header.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateCategorySubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="new-category-name">Category Name</Label>
              <Input
                id="new-category-name"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="Engineering"
                maxLength={100}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateCategoryOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createCategoryMutation.isPending}>
                Create Category
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Self Nickname Modal */}
      <Dialog open={nicknameOpen} onOpenChange={setNicknameOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Edit Server Nickname</DialogTitle>
            <DialogDescription>
              Set a custom display name just for {detail?.space.name || 'this space'}. Leave blank to reset.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveNickname} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="self-nickname-input">Nickname</Label>
              <Input
                id="self-nickname-input"
                value={draftNickname}
                onChange={(e) => setDraftNickname(e.target.value)}
                placeholder={profile?.name || profile?.username || 'Nickname'}
                maxLength={32}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setNicknameOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={updateNicknameMutation.isPending}>
                Save Nickname
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
