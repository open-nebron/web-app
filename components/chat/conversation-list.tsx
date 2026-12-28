'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { socialApi } from '@/lib/social-api';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { cn, normalizeStorageUrl } from '@/lib/utils';
import { ConversationItem } from './conversation-item';
import { CreateGroupDialog } from '@/components/groups/create-group-dialog';
import { MemberPicker } from '@/components/groups/member-picker';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useConversations } from '@/hooks/use-conversations';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { chatApi } from '@/lib/chat-api';
import { useUser } from '@/hooks/use-user';
import { spacesApi, type ActiveFriendVoice } from '@/lib/spaces-api';
import { useSpacesStore } from '@/lib/spaces-store';
import { useAuthStore } from '@/lib/auth-store';
import { useChatStore } from '@/lib/chat-store';
import { sortConversations } from '@/lib/chat-markdown';
import type { PublicUser } from '@/lib/chat-types';
import { MessageSquarePlus, UserPlus, Users, Search, Loader2, Volume2 } from 'lucide-react';
import { toast } from '@/components/ui/use-toast';

interface ConversationListProps {
  activeId?: string | null;
  onSelect?: (id: string) => void;
}

export function ConversationList({ activeId, onSelect }: ConversationListProps) {
  const router = useRouter();
  const accessToken = useAuthStore((s) => s.accessToken);
  const [filter, setFilter] = useState<'all' | 'direct' | 'group'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [startDirectOpen, setStartDirectOpen] = useState(false);
  const [selectedUserForDirect, setSelectedUserForDirect] = useState<PublicUser[]>([]);
  const [isStartingDirect, setIsStartingDirect] = useState(false);

  const queryClient = useQueryClient();
  const pinnedConversationIds = useChatStore((s) => s.pinnedConversationIds);
  const locallyUnreadConversationIds = useChatStore((s) => s.locallyUnreadConversationIds);
  const {
    hydrateChatPreferences,
    togglePinConversation,
    toggleLocallyUnreadConversation,
    clearLocallyUnreadConversation,
  } = useChatStore.getState();

  useEffect(() => {
    hydrateChatPreferences();
  }, [hydrateChatPreferences]);

  const {
    conversations,
    isLoading,
    isError,
    refetch,
  } = useConversations({ kind: 'all' });

  const { data: pendingRequests = [] } = useQuery({
    queryKey: ['conversation-requests'],
    queryFn: () => chatApi.listRequests(),
    enabled: Boolean(accessToken),
    staleTime: 60 * 1000,
    refetchInterval: 60 * 1000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
  });

  const userId = useAuthStore((s) => s.user?.userId);
  const presence = useChatStore((s) => s.presenceByUser);
  const { data: following } = useQuery({
    queryKey: ['following', userId, 'activity'],
    queryFn: () => socialApi.getFollowing(userId!, { limit: 100 }),
    enabled: Boolean(userId && accessToken),
    staleTime: 120_000,
  });
  const friendMeta = useMemo(() => {
    const map = new Map<string, Friend>();
    for (const user of following ?? []) map.set(user.userId, { profile: user });
    for (const c of conversations) {
      const id = c.peerUserId ?? c.peerProfile?.userId;
      if (c.kind === 'direct' && id && !c.isPending &&
          (c.requestState ?? c.request_state ?? 'active') === 'active') {
        map.set(id, { profile: c.peerProfile ?? map.get(id)?.profile, conversationId: c.id });
      }
    }
    return map;
  }, [conversations, following]);

  const friendIds = useMemo(() => Array.from(friendMeta.keys()).slice(0, 500).sort(), [friendMeta]);
  const friendIdsKey = useMemo(() => friendIds.join(','), [friendIds]);

  const { data: activeVcData } = useQuery({
    queryKey: ['active-friends-vc', userId, friendIdsKey],
    queryFn: () => spacesApi.getActiveFriendsInVoice(friendIds),
    enabled: Boolean(accessToken) && friendIds.length > 0,
    staleTime: 60 * 1000,
    refetchInterval: 60 * 1000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
  });

  const activeInVc = (activeVcData?.active ?? []).filter((entry) =>
    entry.isCommonSpace && entry.canJoin && entry.channelId && entry.spaceId && friendMeta.has(entry.userId)
  );
  const inVoice = new Map(activeInVc.map((entry) => [entry.userId, entry]));
  const online = [...inVoice.keys(), ...Array.from(friendMeta.keys()).filter((id) =>
    !inVoice.has(id) && presence[id]?.status === 'online' && presence[id]?.state !== 'hidden'
  )];
  const setActiveVoice = useSpacesStore((s) => s.setActiveVoice);

  const handleJoinFriendVc = async (entry: (typeof activeInVc)[number]) => {
    if (!entry.spaceId || !entry.channelId) return;
    if (useSpacesStore.getState().activeVoice?.channelId === entry.channelId) {
      router.push(`/spaces/${entry.spaceId}/channels/${entry.channelId}`);
      return;
    }
    try {
      const res = await spacesApi.joinVoiceChannel(entry.spaceId, entry.channelId);
      setActiveVoice({
        spaceId: entry.spaceId,
        spaceName: entry.spaceName || 'Space',
        channelId: entry.channelId,
        channelName: entry.channelName || 'Voice',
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
      router.push(`/spaces/${entry.spaceId}/channels/${entry.channelId}`);
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Unable to join voice',
        description: err instanceof Error ? err.message : 'Missing voice permission',
      });
    }
  };

  // Sort unread first -> pinned -> latest, then filter by search query
  const filteredConversations = useMemo(() => {
    const sorted = sortConversations(
      filter === 'all' ? conversations : conversations.filter((c) => c.kind === filter),
      pinnedConversationIds,
      locallyUnreadConversationIds
    );
    if (!searchQuery.trim()) return sorted;
    const q = searchQuery.toLowerCase();
    return sorted.filter((c) => {
      const name = (c.name || '').toLowerCase();
      const peer = (c.peerProfile?.name || c.peerProfile?.username || '').toLowerCase();
      const last = (c.lastMessage?.body || '').toLowerCase();
      return name.includes(q) || peer.includes(q) || last.includes(q);
    });
  }, [filter, conversations, pinnedConversationIds, locallyUnreadConversationIds, searchQuery]);

  const handleSelect = React.useCallback((conversationId: string) => {
    clearLocallyUnreadConversation(conversationId);
    if (onSelect) {
      onSelect(conversationId);
    } else {
      router.push(`/chat/${conversationId}`);
    }
  }, [clearLocallyUnreadConversation, onSelect, router]);

  const handleTogglePin = React.useCallback((conversationId: string) => {
    const pinned = togglePinConversation(conversationId);
    toast({ title: pinned ? 'Conversation pinned' : 'Conversation unpinned' });
  }, [togglePinConversation]);

  const handleToggleUnread = React.useCallback((conversationId: string) => {
    const markedUnread = toggleLocallyUnreadConversation(conversationId);
    toast({ title: markedUnread ? 'Marked as unread' : 'Marked as read' });
  }, [toggleLocallyUnreadConversation]);

  const handleMutePeer = React.useCallback(async (peerUserId?: string, peerName?: string) => {
    if (!peerUserId) return;
    try {
      await chatApi.muteUser(peerUserId, { messages: true, calls: false });
      queryClient.invalidateQueries({ queryKey: ['relationship', peerUserId] });
      toast({ title: 'Muted notifications', description: peerName ? `Muted ${peerName}` : undefined });
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Could not mute notifications',
        description: err instanceof Error ? err.message : 'Action failed',
      });
    }
  }, [queryClient]);

  const handleDirectUserSelect = async (users: PublicUser[]) => {
    if (users.length === 0) return;
    const targetUser = users[users.length - 1];

    try {
      setIsStartingDirect(true);
      const res = await chatApi.createDirect(targetUser.userId);
      if (!res.conversationId) {
        throw new Error('Could not resolve conversation ID');
      }
      setStartDirectOpen(false);
      setSelectedUserForDirect([]);
      if (res.requestState === 'pending' || res.request_state === 'pending') {
        toast({
          title: 'Message request sent',
          description: 'Message request sent — awaiting acceptance',
        });
      }
      handleSelect(res.conversationId);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Could not start chat',
        description: err.message || 'Failed to start direct conversation',
      });
    } finally {
      setIsStartingDirect(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-background border-r">
      {/* Header with New chat & New group buttons */}
      <div className="p-3.5 border-b space-y-3">
        <div className="flex items-center justify-between">
          <h1 className="text-lg font-bold tracking-tight">Messages</h1>
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground hover:text-foreground"
              aria-label="New direct chat"
              title="New direct chat"
              onClick={() => setStartDirectOpen(true)}
            >
              <UserPlus className="w-4 h-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground hover:text-foreground"
              aria-label="New group chat"
              title="New group chat"
              onClick={() => setCreateGroupOpen(true)}
            >
              <Users className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search conversations..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-8 h-9 text-xs"
          />
        </div>

        {/* Filter Tabs */}
        <div
          role="tablist"
          aria-label="Filter conversations"
          className="grid grid-cols-3 w-full h-7 p-0.5 items-center rounded-md bg-muted text-muted-foreground"
        >
          {(
            [
              { value: 'all', label: 'All' },
              { value: 'direct', label: 'Direct' },
              { value: 'group', label: 'Groups' },
            ] as const
          ).map((tab) => {
            const selected = filter === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={selected}
                data-state={selected ? 'active' : 'inactive'}
                onClick={() => setFilter(tab.value)}
                className={cn(
                  'inline-flex items-center justify-center whitespace-nowrap rounded-sm px-2 py-1 text-xs font-medium ring-offset-background transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
                  selected
                    ? 'bg-background text-foreground shadow-sm'
                    : 'hover:text-foreground'
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {online.length > 0 && !searchQuery.trim() && (
        <div aria-label="Online friends" role="region" className="flex shrink-0 gap-1 overflow-x-auto px-3 py-2 border-b border-border/50">
          {online.map((id) => {
            const friend = friendMeta.get(id)!;
            const vc = inVoice.get(id);
            return (
              <ActivityFriend key={id} id={id} profile={friend.profile} vc={vc}
                onClick={() => {
                  if (vc) void handleJoinFriendVc(vc);
                  else if (friend.conversationId) handleSelect(friend.conversationId);
                  else if (friend.profile) void handleDirectUserSelect([friend.profile]);
                }} />
            );
          })}
        </div>
      )}

      {/* Message Requests Banner (if any pending) */}
      {pendingRequests.length > 0 && (
        <div className="px-3 pt-2 pb-1">
          <button
            onClick={() => router.push('/chat/requests')}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-primary/10 hover:bg-primary/15 text-primary text-xs font-semibold transition-colors border border-primary/20"
          >
            <div className="flex items-center gap-2">
              <MessageSquarePlus className="w-4 h-4" />
              <span>Message requests</span>
            </div>
            <Badge variant="default" className="h-5 px-2 text-[11px] rounded-full font-bold">
              {pendingRequests.length}
            </Badge>
          </button>
        </div>
      )}

      {/* Conversation List Scrollable */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {isLoading && (
          <div className="space-y-1">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex items-center gap-3 p-3 rounded-lg">
                <Skeleton className="w-10 h-10 rounded-full shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-44" />
                </div>
              </div>
            ))}
          </div>
        )}

        {isError && (
          <div className="text-center py-8 px-4 space-y-3">
            <p className="text-sm text-destructive">
              Failed to load conversations. Please check your connection.
            </p>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        )}

        {!isLoading && !isError && filteredConversations.length === 0 && (
          <div className="min-h-[320px] flex flex-col items-center justify-center text-center px-4 space-y-3">
            <MessageSquarePlus className="w-12 h-12 text-muted-foreground" />
            <div className="space-y-1">
              <p className="text-lg font-medium text-foreground">
                {searchQuery ? 'No matching conversations' : 'No conversations yet'}
              </p>
              <p className="text-sm text-muted-foreground max-w-sm text-center">
                {searchQuery
                  ? 'Try a different name or message keyword.'
                  : 'No conversations yet — start a chat or find friends'}
              </p>
            </div>
            {!searchQuery && (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button
                  size="sm"
                  className="gap-1.5"
                  onClick={() => setStartDirectOpen(true)}
                >
                  <UserPlus className="w-4 h-4" />
                  Start a chat
                </Button>
              </div>
            )}
          </div>
        )}

        {filteredConversations.map((convo) => (
          <ConversationItem
            key={convo.id}
            conversation={convo}
            isActive={convo.id === activeId}
            isPinned={pinnedConversationIds.includes(convo.id)}
            isLocallyUnread={locallyUnreadConversationIds.includes(convo.id)}
            onClick={handleSelect}
            onTogglePin={handleTogglePin}
            onToggleUnread={handleToggleUnread}
            onMute={
              convo.kind === 'direct' && convo.peerUserId
                ? handleMutePeer
                : undefined
            }
          />
        ))}
      </div>

      {/* New Direct Chat Dialog */}
      <Dialog open={startDirectOpen} onOpenChange={setStartDirectOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Start a Conversation</DialogTitle>
            <DialogDescription>
              Search for a person by name or username to start chatting.
            </DialogDescription>
          </DialogHeader>

          <div className="py-2">
            <MemberPicker
              selectedUsers={selectedUserForDirect}
              onSelectedChange={handleDirectUserSelect}
            />
          </div>
          {isStartingDirect && (
            <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground py-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              Opening conversation...
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Create Group Dialog */}
      {createGroupOpen && (
        <CreateGroupDialog open={createGroupOpen} onOpenChange={setCreateGroupOpen} />
      )}
    </div>
  );
}

type Friend = { profile?: PublicUser; conversationId?: string };

function ActivityFriend({ id, profile, vc, onClick }: {
  id: string;
  profile?: PublicUser;
  vc?: ActiveFriendVoice;
  onClick: () => void;
}) {
  // Share the same cached profile as ConversationItem for ID-only DM responses.
  const { data } = useUser(profile ? undefined : id);
  const user = profile ?? data;
  const name = user?.name || user?.username || 'Friend';
  const others = vc?.others?.map((o) => o.name || o.username).filter(Boolean).join(', ');
  const label = vc
    ? `Join ${name} in ${vc.spaceName} · ${vc.channelName}${others ? ' with ' + others : ''}`
    : `Message ${name}`;
  return (
    <button type="button" title={label} aria-label={label}
      onClick={onClick}
      className={cn('flex shrink-0 items-center rounded-xl hover:bg-foreground/10 p-1.5',
        vc ? 'gap-2 text-left bg-foreground/5 pr-3' : 'flex-col gap-1 w-16')}>
      <span className="relative">
        <Avatar className="size-9">
          <AvatarImage src={normalizeStorageUrl(user?.avatarUrl) || undefined} />
          <AvatarFallback>{name?.[0]}</AvatarFallback>
        </Avatar>
        <span className="absolute bottom-0 right-0 size-3 rounded-full border-2 border-background bg-emerald-500" />
      </span>
      <span className="max-w-full truncate text-xs">
        <span className="flex items-center gap-1 truncate font-medium">
          {vc && <Volume2 className="size-3 text-emerald-500" />}{name}
        </span>
        {vc && <span className="block max-w-40 truncate text-muted-foreground">{vc.spaceName} · {vc.channelName}</span>}
        {others && <span className="block max-w-40 truncate text-muted-foreground">With {others}</span>}
      </span>
    </button>
  );
}
