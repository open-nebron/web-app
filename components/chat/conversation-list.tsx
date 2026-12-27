'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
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
import { spacesApi } from '@/lib/spaces-api';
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
  } = useConversations({ kind: filter });

  const { data: pendingRequests = [] } = useQuery({
    queryKey: ['conversation-requests'],
    queryFn: () => chatApi.listRequests(),
    enabled: Boolean(accessToken),
    staleTime: 60 * 1000,
    refetchInterval: 60 * 1000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
  });

  const friendMeta = useMemo(() => {
    const map = new Map<string, { name: string; avatarUrl: string | null }>();
    for (const c of conversations) {
      if (c.kind === 'direct' && c.peerProfile?.userId) {
        map.set(c.peerProfile.userId, {
          name: c.peerProfile.name || c.peerProfile.username || 'Friend',
          avatarUrl: c.peerProfile.avatarUrl ?? null,
        });
      }
    }
    return map;
  }, [conversations]);

  const friendIds = useMemo(() => Array.from(friendMeta.keys()).sort(), [friendMeta]);
  const friendIdsKey = useMemo(() => friendIds.join(','), [friendIds]);

  const { data: activeVcData } = useQuery({
    queryKey: ['active-friends-vc', friendIdsKey],
    queryFn: () => spacesApi.getActiveFriendsInVoice(friendIds),
    enabled: Boolean(accessToken) && friendIds.length > 0,
    staleTime: 60 * 1000,
    refetchInterval: 60 * 1000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
  });

  const activeInVc = activeVcData?.active || [];
  const setActiveVoice = useSpacesStore((s) => s.setActiveVoice);

  const handleJoinFriendVc = async (entry: (typeof activeInVc)[number]) => {
    if (!entry.spaceId || !entry.channelId) return;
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
      conversations,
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
  }, [conversations, pinnedConversationIds, locallyUnreadConversationIds, searchQuery]);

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

      {/* Active in VC strip */}
      {activeInVc.length > 0 && !searchQuery.trim() && (
        <div className="px-3 pt-2 pb-1 space-y-1.5 border-b border-border/50">
          <div className="flex items-center gap-1.5 px-1">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-500">
              Active in VC · {activeInVc.length}
            </span>
          </div>
          <div className="space-y-1.5 pb-2">
            {activeInVc.map((entry) => {
              const meta = friendMeta.get(entry.userId);
              const displayName = meta?.name || 'Friend';
              const others = entry.others || [];
              const otherNames = others.map((o) => o.name || o.username).filter(Boolean);
              const withText =
                otherNames.length > 0
                  ? `with ${otherNames.slice(0, 2).join(', ')}${otherNames.length > 2 ? ` +${otherNames.length - 2}` : ''}`
                  : null;
              return (
                <div
                  key={entry.userId}
                  className="flex items-center gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/5 px-2.5 py-2"
                >
                  <div className="relative shrink-0">
                    {meta?.avatarUrl ? (
                      <img
                        src={meta.avatarUrl}
                        alt={displayName}
                        className="h-8 w-8 rounded-full object-cover ring-2 ring-emerald-500"
                      />
                    ) : (
                      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-muted text-xs font-semibold ring-2 ring-emerald-500">
                        {displayName.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <span className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-emerald-500 text-zinc-950">
                      <Volume2 className="h-2 w-2" />
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-foreground">{displayName}</p>
                    <p className="truncate text-[10px] text-emerald-400">
                      {entry.canJoin
                        ? `${entry.spaceName || 'Space'} · #${entry.channelName || 'Voice'}`
                        : 'In a voice channel'}
                    </p>
                    {withText && (
                      <div className="mt-0.5 flex items-center gap-1">
                        <div className="flex -space-x-1.5">
                          {others.slice(0, 3).map((o) =>
                            o.avatarUrl ? (
                              <img
                                key={o.userId}
                                src={o.avatarUrl}
                                alt={o.name || o.username}
                                className="h-3.5 w-3.5 rounded-full object-cover ring-1 ring-background"
                              />
                            ) : (
                              <div
                                key={o.userId}
                                className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-muted text-[7px] font-bold ring-1 ring-background"
                              >
                                {(o.name || o.username || '?').slice(0, 1).toUpperCase()}
                              </div>
                            )
                          )}
                        </div>
                        <span className="truncate text-[10px] text-muted-foreground">
                          {withText}
                        </span>
                      </div>
                    )}
                  </div>
                  {entry.canJoin && entry.spaceId && entry.channelId && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleJoinFriendVc(entry)}
                      className="h-6 rounded-full bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-[10px] font-bold px-2.5 shrink-0"
                    >
                      Join
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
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
