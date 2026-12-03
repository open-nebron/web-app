'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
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
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { PresenceDot } from './presence-dot';
import { useUser } from '@/hooks/use-user';
import { usePresence } from '@/hooks/use-presence';
import { UserPopover } from '@/components/users/user-popover';
import { VerifiedBadge } from '@/components/social/verified-badge';
import { GroupSettingsDialog } from '@/components/groups/group-settings-dialog';
import { StartGroupCallDialog } from '@/components/call/start-group-call-dialog';
import { ReportDialog } from '@/components/reports/ReportDialog';
import { CallButton } from '@/components/call/call-button';
import type { Conversation } from '@/lib/chat-types';
import {
  ArrowLeft,
  Phone,
  Video,
  Users,
  Settings,
  ShieldAlert,
  Search,
  MoreVertical,
  User as UserIcon,
  Pin,
  BellOff,
  Bell,
  Flag,
  UserCheck,
  Loader2,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { chatApi } from '@/lib/chat-api';
import { voiceApi } from '@/lib/voice-api';
import { useCallStore } from '@/lib/call-store';
import { useChatStore } from '@/lib/chat-store';
import { useSearchStore } from '@/lib/search-store';
import { useCrypto } from '@/hooks/use-crypto';
import type { SafetyNumberResult } from '@/lib/crypto/types';
import { Badge } from '@/components/ui/badge';
import { toast } from '@/components/ui/use-toast';

interface ConversationHeaderProps {
  conversation: Conversation;
  onOpenThreadSearch?: () => void;
}

export function ConversationHeader({ conversation, onOpenThreadSearch }: ConversationHeaderProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const openSearch = useSearchStore((state) => state.openSearch);
  const currentCallState = useCallStore((s) => s.state);
  const { pinnedConversationIds, togglePinConversation } = useChatStore();
  const [groupSettingsOpen, setGroupSettingsOpen] = useState(false);
  const [startGroupCallOpen, setStartGroupCallOpen] = useState(false);
  const [showBlockDialog, setShowBlockDialog] = useState(false);
  const [showReportDialog, setShowReportDialog] = useState(false);
  const [showSafetyDialog, setShowSafetyDialog] = useState(false);
  const [safetyLoading, setSafetyLoading] = useState(false);
  const [safetyResult, setSafetyResult] = useState<SafetyNumberResult | null>(null);
  const [safetyError, setSafetyError] = useState<string | null>(null);
  const { getSafetyNumber } = useCrypto();
  const isDirect = conversation.kind === 'direct';
  const isEncryptionLocked = Boolean(
    conversation.encryptionLocked || conversation.encryption_locked
  );
  const isPinned = pinnedConversationIds.includes(conversation.id);

  const { data: peerUser } = useUser(isDirect ? conversation.peerUserId : undefined);
  const presence = usePresence(isDirect ? conversation.peerUserId : undefined);

  const { data: relationship } = useQuery({
    queryKey: ['relationship', conversation.peerUserId],
    queryFn: () => chatApi.getRelationship(conversation.peerUserId!),
    enabled: Boolean(isDirect && conversation.peerUserId),
    staleTime: 60 * 1000,
  });

  const isBlocked = Boolean(relationship?.blocked);
  const muteState = relationship?.mute || relationship?.muted;
  const isMutedMessages = Boolean(muteState?.messages || muteState?.calls);

  const blockMutation = useMutation({
    mutationFn: async () => {
      if (conversation.peerUserId) {
        await chatApi.blockUser(conversation.peerUserId);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['relationship', conversation.peerUserId] });
      setShowBlockDialog(false);
      toast({
        title: 'User blocked',
        description: `${title} has been blocked.`,
      });
    },
    onError: (err: unknown) => {
      toast({
        variant: 'destructive',
        title: 'Could not block user',
        description: err instanceof Error ? err.message : 'Action failed',
      });
    },
  });

  const handleMuteForDuration = async (hours: number | null) => {
    if (!conversation.peerUserId) return;
    try {
      const until =
        hours === null ? null : new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
      await chatApi.muteUser(conversation.peerUserId, { messages: true, calls: false, until });
      queryClient.invalidateQueries({ queryKey: ['relationship', conversation.peerUserId] });
      toast({
        title: hours ? `Muted for ${hours}h` : 'Notifications muted',
      });
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Could not mute notifications',
        description: err instanceof Error ? err.message : 'Action failed',
      });
    }
  };

  const handleUnmute = async () => {
    if (!conversation.peerUserId) return;
    try {
      await chatApi.unmuteUser(conversation.peerUserId);
      queryClient.invalidateQueries({ queryKey: ['relationship', conversation.peerUserId] });
      toast({ title: 'Notifications unmuted' });
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Could not unmute notifications',
        description: err instanceof Error ? err.message : 'Action failed',
      });
    }
  };

  const unblockMutation = useMutation({
    mutationFn: async () => {
      if (conversation.peerUserId) {
        await chatApi.unblockUser(conversation.peerUserId);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['relationship', conversation.peerUserId] });
      toast({
        title: 'User unblocked',
        description: 'You can now send and receive messages with this user.',
      });
    },
    onError: (err: any) => {
      toast({
        variant: 'destructive',
        title: 'Could not unblock user',
        description: err.message || 'Action failed',
      });
    },
  });

  const title = isDirect
    ? peerUser?.name || peerUser?.username || 'User'
    : conversation.name || 'Group Chat';

  const avatarUrl = isDirect ? peerUser?.avatarUrl : undefined;
  const initial = (title[0] || 'C').toUpperCase();

  return (
    <>
      <header className="h-16 border-b px-4 flex items-center justify-between bg-background/95 backdrop-blur shrink-0 z-10">
        <div className="flex items-center gap-3 min-w-0">
          {/* Back button on mobile */}
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden h-8 w-8 shrink-0 -ml-1 text-muted-foreground"
            onClick={() => router.push('/chat')}
            aria-label="Back to conversations"
          >
            <ArrowLeft className="w-5 h-5" />
          </Button>

          {/* Avatar and user/group details */}
          {isDirect && conversation.peerUserId ? (
            <UserPopover userId={conversation.peerUserId}>
              <div className="flex items-center gap-3 cursor-pointer group min-w-0">
                <div className="relative shrink-0">
                  <Avatar className="w-10 h-10 border border-border/40 group-hover:opacity-90 transition-opacity">
                    <AvatarImage src={avatarUrl || undefined} alt={title} />
                    <AvatarFallback className="font-semibold text-sm">{initial}</AvatarFallback>
                  </Avatar>
                  <div className="absolute bottom-0 right-0">
                    <PresenceDot status={presence.status} size="sm" />
                  </div>
                </div>

                <div className="min-w-0">
                  <h3 className="font-semibold text-sm truncate leading-tight group-hover:underline inline-flex items-center gap-1">
                    {title}
                    <VerifiedBadge verified={peerUser?.verified} category={peerUser?.verificationCategory} size="sm" />
                  </h3>
                  <div className="flex items-center gap-2 min-w-0">
                    <p className="text-[11px] text-muted-foreground truncate leading-normal">
                      {presence.status === 'online' ? (
                        <span className="text-emerald-500 font-medium">Online</span>
                      ) : (
                        'Offline'
                      )}
                    </p>
                    {isEncryptionLocked && (
                      <Badge
                        variant="secondary"
                        className="h-4 px-1.5 text-[10px] font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                        data-testid="header-e2e-badge"
                      >
                        <Lock className="w-2.5 h-2.5 mr-1" />
                        End-to-end encrypted
                      </Badge>
                    )}
                  </div>
                </div>
              </div>
            </UserPopover>
          ) : (
            <div
              onClick={() => setGroupSettingsOpen(true)}
              className="flex items-center gap-3 cursor-pointer group min-w-0"
            >
              <div className="relative shrink-0">
                <Avatar className="w-10 h-10 border border-border/40 group-hover:opacity-90 transition-opacity">
                  <AvatarFallback className="bg-primary/10 text-primary font-semibold text-sm">
                    <Users className="w-5 h-5" />
                  </AvatarFallback>
                </Avatar>
              </div>

              <div className="min-w-0">
                <h3 className="font-semibold text-sm truncate leading-tight group-hover:underline">
                  {title}
                </h3>
                <div className="flex items-center gap-2 min-w-0">
                  <p className="text-[11px] text-muted-foreground truncate leading-normal">
                    {conversation.memberCount
                      ? `${conversation.memberCount} members`
                      : 'Group'}
                  </p>
                  {isEncryptionLocked && (
                    <Badge
                      variant="secondary"
                      className="h-4 px-1.5 text-[10px] font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                      data-testid="header-e2e-badge"
                    >
                      <Lock className="w-2.5 h-2.5 mr-1" />
                      End-to-end encrypted
                    </Badge>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Action icons on right */}
        <div className="flex items-center gap-1">
          {/* Search messages in conversation */}
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-muted-foreground hover:text-foreground"
            onClick={() => (onOpenThreadSearch ? onOpenThreadSearch() : openSearch(conversation.id))}
            aria-label="Search in conversation"
          >
            <Search className="w-4 h-4" />
          </Button>

          {/* Voice call button (1:1 only) */}
          {isDirect && conversation.peerUserId && (
            <CallButton peerUserId={conversation.peerUserId} />
          )}

          {/* Group call button (group only) */}
          {!isDirect && (
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground hover:text-foreground"
              onClick={() => setStartGroupCallOpen(true)}
              title="Start group call"
              aria-label="Start group call"
            >
              <Phone className="w-4 h-4" />
            </Button>
          )}

          {/* Start video call option in conversation header */}
          {isDirect && conversation.peerUserId && currentCallState.kind === 'idle' && (
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground hover:text-foreground"
              onClick={async () => {
                try {
                  const res = await voiceApi.startCall(conversation.peerUserId!, 'video');
                  useCallStore.getState().setState({
                    kind: 'outgoing',
                    callId: res.call.id,
                    calleeId: conversation.peerUserId!,
                    roomName: res.call.roomName,
                    startedAt: res.call.startedAt || new Date().toISOString(),
                    mode: 'video',
                  });
                } catch (err: unknown) {
                  const errorObj = err as { status?: number; message?: string };
                  toast({
                    variant: 'destructive',
                    title: 'Could not start video call',
                    description: errorObj.message || 'Failed to initiate video call.',
                  });
                }
              }}
              title="Start video call"
              aria-label="Start video call"
            >
              <Video className="w-4 h-4" />
            </Button>
          )}

          {/* Consolidated Conversation Options Menu */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-muted-foreground hover:text-foreground"
                aria-label="Conversation options"
              >
                <MoreVertical className="w-4 h-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              {isDirect && peerUser?.username && (
                <DropdownMenuItem onClick={() => router.push(`/${peerUser.username}`)}>
                  <UserIcon className="w-4 h-4 mr-2" />
                  View profile
                </DropdownMenuItem>
              )}
              {!isDirect && (
                <DropdownMenuItem onClick={() => setGroupSettingsOpen(true)}>
                  <Settings className="w-4 h-4 mr-2" />
                  Group settings
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                onClick={() =>
                  onOpenThreadSearch ? onOpenThreadSearch() : openSearch(conversation.id)
                }
              >
                <Search className="w-4 h-4 mr-2" />
                Search in conversation
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  const pinned = togglePinConversation(conversation.id);
                  toast({ title: pinned ? 'Conversation pinned' : 'Conversation unpinned' });
                }}
              >
                <Pin className="w-4 h-4 mr-2" />
                {isPinned ? 'Unpin conversation' : 'Pin conversation'}
              </DropdownMenuItem>
              {isDirect && conversation.peerUserId && (
                <DropdownMenuItem
                  onClick={() => {
                    setShowSafetyDialog(true);
                    setSafetyLoading(true);
                    setSafetyError(null);
                    setSafetyResult(null);
                    void getSafetyNumber(conversation.peerUserId!)
                      .then((res) => setSafetyResult(res))
                      .catch((err) =>
                        setSafetyError(
                          err instanceof Error
                            ? err.message
                            : 'Safety number unavailable'
                        )
                      )
                      .finally(() => setSafetyLoading(false));
                  }}
                >
                  <ShieldCheck className="w-4 h-4 mr-2" />
                  Verify safety number
                </DropdownMenuItem>
              )}

              {isDirect && conversation.peerUserId && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuLabel className="text-[11px] font-medium text-muted-foreground">
                    Notifications
                  </DropdownMenuLabel>
                  {isMutedMessages ? (
                    <DropdownMenuItem onClick={handleUnmute}>
                      <Bell className="w-4 h-4 mr-2" />
                      Unmute notifications
                    </DropdownMenuItem>
                  ) : (
                    <>
                      <DropdownMenuItem onClick={() => handleMuteForDuration(1)}>
                        <BellOff className="w-4 h-4 mr-2" />
                        Mute for 1 hour
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => handleMuteForDuration(8)}>
                        <BellOff className="w-4 h-4 mr-2" />
                        Mute for 8 hours
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => handleMuteForDuration(null)}>
                        <BellOff className="w-4 h-4 mr-2" />
                        Mute always
                      </DropdownMenuItem>
                    </>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() =>
                      isBlocked ? unblockMutation.mutate() : setShowBlockDialog(true)
                    }
                    className={isBlocked ? undefined : 'text-destructive focus:text-destructive'}
                  >
                    {isBlocked ? (
                      <>
                        <UserCheck className="w-4 h-4 mr-2" />
                        Unblock user
                      </>
                    ) : (
                      <>
                        <ShieldAlert className="w-4 h-4 mr-2" />
                        Block user
                      </>
                    )}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => setShowReportDialog(true)}
                    className="text-destructive focus:text-destructive"
                  >
                    <Flag className="w-4 h-4 mr-2" />
                    Report
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {/* Blocked peer banner */}
      {isDirect && isBlocked && (
        <div className="bg-destructive/10 border-b border-destructive/20 px-4 py-2.5 flex items-center justify-between text-xs text-destructive shrink-0">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>You blocked this user. Unblock to send messages.</span>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="h-6 px-2.5 text-xs border-destructive/30 hover:bg-destructive/15 text-destructive font-medium"
            onClick={() => unblockMutation.mutate()}
            disabled={unblockMutation.isPending}
          >
            {unblockMutation.isPending ? 'Unblocking...' : 'Unblock'}
          </Button>
        </div>
      )}

      {/* Group settings dialog */}
      {!isDirect && (
        <GroupSettingsDialog
          conversation={conversation}
          open={groupSettingsOpen}
          onOpenChange={setGroupSettingsOpen}
        />
      )}

      {/* Group call dialog */}
      {!isDirect && (
        <StartGroupCallDialog
          conversation={conversation}
          open={startGroupCallOpen}
          onOpenChange={setStartGroupCallOpen}
        />
      )}

      {/* Block user confirmation dialog */}
      {isDirect && conversation.peerUserId && (
        <Dialog open={showBlockDialog} onOpenChange={setShowBlockDialog}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Block {title}?</DialogTitle>
              <DialogDescription>
                They will no longer be able to send you direct messages or call you.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="gap-2 sm:gap-0">
              <Button variant="outline" onClick={() => setShowBlockDialog(false)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={() => blockMutation.mutate()}
                disabled={blockMutation.isPending}
                className="gap-2"
              >
                {blockMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
                Block
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Report user dialog */}
      {isDirect && conversation.peerUserId && (
        <ReportDialog
          open={showReportDialog}
          onOpenChange={setShowReportDialog}
          targetType="user"
          targetId={conversation.peerUserId}
          targetTitle={title}
        />
      )}

      {/* Verify safety number dialog */}
      {isDirect && conversation.peerUserId && (
        <Dialog open={showSafetyDialog} onOpenChange={setShowSafetyDialog}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-500" />
                Safety Number with {title}
              </DialogTitle>
              <DialogDescription>
                Compare this 60-digit Signal safety number with {title} out-of-band to verify your end-to-end encrypted session.
              </DialogDescription>
            </DialogHeader>
            {safetyLoading ? (
              <div className="flex items-center justify-center py-8 text-sm text-muted-foreground gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                Computing safety number...
              </div>
            ) : safetyError ? (
              <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
                {safetyError}
              </div>
            ) : safetyResult ? (
              <div
                data-testid="dialog-safety-number"
                className="grid grid-cols-4 gap-2 rounded-lg border bg-muted/30 p-3 font-mono text-sm tracking-wider text-center"
              >
                {safetyResult.formatted
                  .split(' ')
                  .filter(Boolean)
                  .map((block, idx) => (
                    <span key={`${block}-${idx}`}>{block}</span>
                  ))}
              </div>
            ) : null}
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowSafetyDialog(false)}>
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}
