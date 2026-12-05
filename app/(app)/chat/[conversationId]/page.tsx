'use client';

import React, { useEffect, useMemo, useRef } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { ConversationList } from '@/components/chat/conversation-list';
import { ConversationHeader } from '@/components/chat/conversation-header';
import { InThreadSearchBar } from '@/components/chat/in-thread-search-bar';
import { MessageList } from '@/components/chat/message-list';
import { TypingIndicator } from '@/components/chat/typing-indicator';
import { MessageComposer } from '@/components/chat/message-composer';
import { useConversations } from '@/hooks/use-conversations';
import { useMessages } from '@/hooks/use-messages';
import { useSendMessage } from '@/hooks/use-send-message';
import { useAuthStore } from '@/lib/auth-store';
import { getDesktopWorkspaceHeightClass, useSpacesStore } from '@/lib/spaces-store';
import { cn } from '@/lib/utils';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { chatApi, isValidConversationId } from '@/lib/chat-api';
import { useWsClient } from '@/hooks/use-ws';
import { useChatStore } from '@/lib/chat-store';
import { useCrypto } from '@/hooks/use-crypto';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/use-toast';
import { AlertTriangle, Loader2, Phone, Lock } from 'lucide-react';
import type { ChatMessage, Conversation } from '@/lib/chat-types';
import { voiceApi } from '@/lib/voice-api';
import { useCallStore } from '@/lib/call-store';
import { keysApi } from '@/lib/keys-api';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export default function ConversationPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const messageIdParam = searchParams?.get('messageId');
  const conversationId = params?.conversationId as string;
  const isValidId = isValidConversationId(conversationId);
  const currentUserId = useAuthStore((s) => s.user?.userId || null);
  const accessToken = useAuthStore((s) => s.accessToken);
  const { subscribeChannel, status: wsStatus } = useWsClient();
  const { setActiveConversation } = useChatStore();
  const dockEdge = useSpacesStore((s) => s.dockEdge);
  const queryClient = useQueryClient();
  const [isAcceptedLocally, setIsAcceptedLocally] = React.useState(false);
  const [isActingOnRequest, setIsActingOnRequest] = React.useState(false);
  const [threadSearchOpen, setThreadSearchOpen] = React.useState(false);
  const [threadSearchQuery, setThreadSearchQuery] = React.useState('');
  const [encryptionDetailsOpen, setEncryptionDetailsOpen] = React.useState(false);
  const hasScrolledToMessageRef = useRef<string | null>(null);
  const { inspectPeerSafety, acknowledgeIdentityChange } = useCrypto();

  // Cmd/Ctrl+F opens inline thread search inside conversation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setThreadSearchOpen(true);
      } else if (e.key === 'Escape' && threadSearchOpen) {
        setThreadSearchOpen(false);
        setThreadSearchQuery('');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [threadSearchOpen]);

  const { data: pendingRequests = [] } = useQuery({
    queryKey: ['conversation-requests'],
    queryFn: () => chatApi.listRequests(),
    enabled: Boolean(accessToken),
    staleTime: 10 * 1000,
  });

  const pendingRequest = useMemo(
    () => pendingRequests.find((r) => r.id === conversationId),
    [pendingRequests, conversationId]
  );

  const { conversations, isLoading: isLoadingConvos } = useConversations();
  const {
    messages,
    isLoading: isLoadingMessages,
    isError: isMessagesError,
    refetch: refetchMessages,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    markAsRead,
    deleteMessage,
  } = useMessages(conversationId);

  useEffect(() => {
    if (conversationId && !isValidId) {
      router.replace('/chat');
    }
  }, [conversationId, isValidId, router]);

  // Set active conversation in store
  useEffect(() => {
    setActiveConversation(isValidId ? conversationId : null);
    return () => {
      setActiveConversation(null);
    };
  }, [conversationId, isValidId, setActiveConversation]);

  // Ensure WS socket subscribes to this conversation room immediately (e.g. newly created DM)
  useEffect(() => {
    if (isValidId && wsStatus === 'connected') {
      subscribeChannel(conversationId);
    }
  }, [conversationId, isValidId, wsStatus, subscribeChannel]);

  // Find conversation object
  const conversation: Conversation | undefined = useMemo(() => {
    return conversations.find((c) => c.id === conversationId);
  }, [conversations, conversationId]);

  // Fallback conversation object if not yet loaded in list or if pending request
  const activeConversation: Conversation = useMemo(() => {
    if (conversation) {
      return {
        ...conversation,
        peerUserId: conversation.peerUserId || pendingRequest?.senderId || pendingRequest?.peerUserId,
      };
    }
    if (pendingRequest) {
      return {
        ...pendingRequest,
        peerUserId: pendingRequest.senderId || pendingRequest.peerUserId,
      };
    }
    return {
      id: conversationId,
      kind: 'direct',
      unreadCount: 0,
      lastMessage: null,
      lastMessageAt: null,
    };
  }, [conversation, pendingRequest, conversationId]);

  const isPendingForMe = Boolean(
    (pendingRequest || (conversation && (conversation.requestState === 'pending' || conversation.request_state === 'pending') && conversation.peerUserId !== currentUserId && !conversation.isPending)) &&
    !isAcceptedLocally
  );

  const isDirect = activeConversation.kind === 'direct';
  const isGroup = activeConversation.kind === 'group';
  const [locallyEncrypted, setLocallyEncrypted] = React.useState(false);
  const [enableE2EDialogOpen, setEnableE2EDialogOpen] = React.useState(false);
  const [enablingE2E, setEnablingE2E] = React.useState(false);
  const isEncryptionLocked = Boolean(
    (isDirect || isGroup) &&
      (activeConversation.encryptionLocked ||
        activeConversation.encryption_locked ||
        locallyEncrypted)
  );
  const { sendMessage } = useSendMessage(conversationId, {
    encrypted: isEncryptionLocked,
    peerUserId: activeConversation.peerUserId,
    conversationKind: isGroup ? 'group' : 'direct',
  });

  React.useEffect(() => {
    setLocallyEncrypted(false);
  }, [conversationId]);

  const handleConfirmEnableEncryption = async () => {
    const peerId = activeConversation.peerUserId;
    if (isDirect && !peerId) return;
    setEnablingE2E(true);
    try {
      if (isDirect && peerId) {
        const peerKeys = await keysApi.getUserKeys(peerId);
        if (!peerKeys.devices?.length) {
          toast({
            variant: 'destructive',
            title: 'Peer keys unavailable',
            description: 'This user has not published end-to-end encryption keys yet.',
          });
          return;
        }
      }
      await chatApi.enableConversationEncryption(conversationId);
      setLocallyEncrypted(true);
      queryClient.setQueriesData<Conversation[]>(
        { queryKey: ['conversations'] },
        (old) =>
          old?.map((c) =>
            c.id === conversationId
              ? { ...c, encryptionLocked: true, encryption_locked: true }
              : c
          )
      );
      setEnableE2EDialogOpen(false);
      toast({
        title: 'End-to-end encryption enabled',
        description: isGroup
          ? 'Group messages will now use Signal Sender Keys.'
          : 'All future messages in this conversation are encrypted.',
      });
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Could not enable encryption',
        description:
          err instanceof Error ? err.message : 'Unable to enable encryption',
      });
    } finally {
      setEnablingE2E(false);
    }
  };
  const { data: relationship } = useQuery({
    queryKey: ['relationship', activeConversation.peerUserId],
    queryFn: () => chatApi.getRelationship(activeConversation.peerUserId!),
    enabled: Boolean(isDirect && activeConversation.peerUserId),
    staleTime: 60 * 1000,
  });
  const { data: peerSafetyState } = useQuery({
    queryKey: ['peer-verification', activeConversation.peerUserId],
    queryFn: () => inspectPeerSafety(activeConversation.peerUserId!),
    enabled: Boolean(
      isDirect &&
        (activeConversation.encryptionLocked || activeConversation.encryption_locked) &&
        activeConversation.peerUserId
    ),
    staleTime: 30 * 1000,
    retry: false,
  });
  const isPeerBlocked = isDirect && Boolean(relationship?.blocked);

  // Check active group call
  const currentCallState = useCallStore((s) => s.state);
  const isNotInThisCall = currentCallState.kind === 'idle';
  const [isJoiningCall, setIsJoiningCall] = React.useState(false);

  const { data: activeCallData } = useQuery({
    queryKey: ['active-group-call', conversationId],
    queryFn: () => voiceApi.getConversationCall(conversationId, 'active'),
    enabled: isValidId && Boolean(accessToken) && activeConversation.kind === 'group',
    staleTime: 5000,
    refetchInterval: 10000,
  });

  const activeGroupCall = activeCallData?.call;
  const showCallBanner = Boolean(
    activeConversation.kind === 'group' &&
    activeGroupCall &&
    activeGroupCall.state === 'accepted' &&
    isNotInThisCall
  );

  const handleJoinCall = async () => {
    if (!activeGroupCall) return;
    try {
      setIsJoiningCall(true);
      const res = await voiceApi.joinGroupCall(activeGroupCall.id);
      useCallStore.getState().setState({
        kind: 'connecting',
        callId: activeGroupCall.id,
        roomName: res.roomName,
        livekitUrl: res.livekitUrl,
        token: res.token,
        peerId: activeGroupCall.hostId || activeGroupCall.callerId,
        startedAt: activeGroupCall.startedAt,
        mode: activeGroupCall.mode || 'audio',
        isGroup: true,
        conversationId,
        hostId: activeGroupCall.hostId || undefined,
        participants: activeGroupCall.participants,
      });
    } catch (err: unknown) {
      const errorObj = err as { message?: string };
      toast({
        variant: 'destructive',
        title: 'Could not join call',
        description: errorObj.message || 'The call may have ended or reached capacity.',
      });
    } finally {
      setIsJoiningCall(false);
    }
  };

  // Track the latest message ID that was already marked as read
  const lastMarkedReadIdRef = useRef<string | null>(null);

  useEffect(() => {
    lastMarkedReadIdRef.current = null;
  }, [conversationId]);

  // Mark read when entering conversation or when new peer messages arrive
  useEffect(() => {
    if (messages.length === 0) return;
    // Find the latest message sent by another user that needs reading
    const latestPeerMsg = [...messages].reverse().find((m) => m.senderId !== currentUserId);
    if (!latestPeerMsg?.id) return;

    if (lastMarkedReadIdRef.current === latestPeerMsg.id) {
      return;
    }

    lastMarkedReadIdRef.current = latestPeerMsg.id;
    markAsRead(latestPeerMsg.id);
  }, [conversationId, messages, currentUserId, markAsRead]);

  // Handle jump & flash to target message if messageId query param or URL hash provided
  useEffect(() => {
    const hashId =
      typeof window !== 'undefined' && window.location.hash
        ? window.location.hash.replace(/^#/, '')
        : null;
    const targetMessageId = messageIdParam || hashId;
    if (!targetMessageId || messages.length === 0) return;
    if (hasScrolledToMessageRef.current === targetMessageId) return;

    const el = document.getElementById(`message-${targetMessageId}`);
    if (el) {
      hasScrolledToMessageRef.current = targetMessageId;
      setTimeout(() => {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.classList.add('bg-amber-400/30', 'ring-2', 'ring-amber-400');
        setTimeout(() => {
          el.classList.remove('bg-amber-400/30', 'ring-2', 'ring-amber-400');
        }, 1500);
      }, 100);
    }
  }, [messageIdParam, messages]);

  // Handle retry
  const handleRetry = (msg: ChatMessage) => {
    if (msg.body) {
      sendMessage(msg.body);
    }
  };

  const handleAcceptRequest = async () => {
    try {
      setIsActingOnRequest(true);
      await chatApi.acceptRequest(conversationId);
      if (isValidId && wsStatus === 'connected') {
        subscribeChannel(conversationId);
      }
      setIsAcceptedLocally(true);
      await queryClient.invalidateQueries({ queryKey: ['conversation-requests'] });
      await queryClient.invalidateQueries({ queryKey: ['conversations'] });
      toast({
        title: 'Message request accepted',
        description: 'Conversation moved to your messages.',
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Could not accept request',
        description: err.message || 'Action failed',
      });
    } finally {
      setIsActingOnRequest(false);
    }
  };

  const handleDeclineRequest = async () => {
    try {
      setIsActingOnRequest(true);
      await chatApi.rejectRequest(conversationId);
      await queryClient.invalidateQueries({ queryKey: ['conversation-requests'] });
      await queryClient.invalidateQueries({ queryKey: ['conversations'] });
      toast({
        title: 'Message request declined',
      });
      router.push('/chat/requests');
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Could not decline request',
        description: err.message || 'Action failed',
      });
    } finally {
      setIsActingOnRequest(false);
    }
  };

  const handleBlockRequest = async () => {
    try {
      setIsActingOnRequest(true);
      const peerId = activeConversation.peerUserId;
      if (peerId) {
        await chatApi.blockUser(peerId);
      }
      await chatApi.rejectRequest(conversationId);
      await queryClient.invalidateQueries({ queryKey: ['conversation-requests'] });
      await queryClient.invalidateQueries({ queryKey: ['conversations'] });
      if (peerId) {
        await queryClient.invalidateQueries({ queryKey: ['relationship', peerId] });
      }
      toast({
        title: 'User blocked',
        description: 'User blocked and request declined.',
      });
      router.push('/chat/requests');
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Could not block user',
        description: err.message || 'Action failed',
      });
    } finally {
      setIsActingOnRequest(false);
    }
  };

  if (!isValidId) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-background p-6">
        <div className="w-full max-w-md space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-12 w-full rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'flex h-[calc(100dvh-3.5rem)] w-full overflow-hidden bg-background',
        getDesktopWorkspaceHeightClass(dockEdge, 'dvh')
      )}
    >
      {/* Desktop Conversation Sidebar */}
      <div className="hidden md:block w-80 lg:w-96 shrink-0 h-full border-r">
        <ConversationList activeId={conversationId} />
      </div>

      {/* Main Chat Thread */}
      <div className="flex-1 flex flex-col h-full min-w-0 bg-background">
        <ConversationHeader
          conversation={activeConversation}
          onOpenThreadSearch={() => setThreadSearchOpen((prev) => !prev)}
          encryptionDetailsOpen={encryptionDetailsOpen}
          onEncryptionDetailsOpenChange={setEncryptionDetailsOpen}
        />

        <InThreadSearchBar
          open={threadSearchOpen}
          conversationId={conversationId}
          isEncrypted={isEncryptionLocked}
          messages={messages}
          query={threadSearchQuery}
          onQueryChange={setThreadSearchQuery}
          onClose={() => {
            setThreadSearchOpen(false);
            setThreadSearchQuery('');
          }}
        />

        {/* End-to-end encryption opt-in banner for unlocked 1:1 DMs and Groups */}
        {!isEncryptionLocked &&
          ((isDirect && activeConversation.peerUserId) || isGroup) &&
          !isPendingForMe && (
          <div
            data-testid="e2e-available-banner"
            className="bg-muted/50 border-b border-border/70 px-4 py-2 flex items-center justify-between gap-3 text-xs shrink-0"
          >
            <div className="flex items-center gap-2 text-muted-foreground min-w-0">
              <Lock className="w-3.5 h-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate">End-to-end encryption available</span>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="h-7 px-2.5 text-xs shrink-0"
              onClick={() => setEnableE2EDialogOpen(true)}
            >
              Enable encryption
            </Button>
          </div>
        )}

        {/* Identity / Security Code Change Warning Banner */}
        {isDirect &&
          isEncryptionLocked &&
          peerSafetyState?.verification?.identityChanged && (
            <div
              data-testid="identity-change-warning-banner"
              className="bg-amber-500/15 border-b border-amber-500/30 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200 shrink-0"
            >
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500" />
                <span>
                  Security code changed. Verify before sending sensitive information.
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 px-2.5 text-xs"
                  onClick={() => setEncryptionDetailsOpen(true)}
                >
                  Verify safety number
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2.5 text-xs"
                  onClick={() => {
                    if (!activeConversation.peerUserId || !peerSafetyState?.peerIdentityPublicKey) {
                      return;
                    }
                    void acknowledgeIdentityChange({
                      peerUserId: activeConversation.peerUserId,
                      peerIdentityPublicKey: peerSafetyState.peerIdentityPublicKey,
                    }).then((next) => {
                      queryClient.setQueryData(
                        ['peer-verification', activeConversation.peerUserId],
                        { ...peerSafetyState, verification: next }
                      );
                    });
                  }}
                >
                  Accept risk
                </Button>
              </div>
            </div>
          )}

        {/* Active Group Call Recovery Banner */}
        {showCallBanner && activeGroupCall && (
          <div className="bg-emerald-500/10 border-b border-emerald-500/20 px-4 py-2.5 flex items-center justify-between text-xs text-foreground shrink-0 animate-in fade-in">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                Active {activeGroupCall.mode === 'video' ? 'video' : 'voice'} call in progress
              </span>
              {activeGroupCall.participants && (
                <span className="text-muted-foreground text-[11px]">
                  ({activeGroupCall.participants.length} participants)
                </span>
              )}
            </div>
            <Button
              size="sm"
              variant="default"
              className="text-xs h-7 gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-medium"
              onClick={handleJoinCall}
              disabled={isJoiningCall}
            >
              {isJoiningCall ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Phone className="w-3.5 h-3.5" />}
              <span>Join Call</span>
            </Button>
          </div>
        )}

        {/* Message Request Banner */}
        {isPendingForMe && (
          <div className="bg-muted/80 border-b border-border/80 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-semibold text-foreground truncate">
                Message request from {activeConversation.peerProfile?.name || activeConversation.peerProfile?.username || 'this user'}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button
                size="sm"
                variant="outline"
                className="text-xs h-8 text-destructive border-destructive/30 hover:bg-destructive/10"
                onClick={handleBlockRequest}
                disabled={isActingOnRequest}
              >
                Block
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="text-xs h-8"
                onClick={handleDeclineRequest}
                disabled={isActingOnRequest}
              >
                Decline
              </Button>
              <Button
                size="sm"
                variant="default"
                className="text-xs h-8"
                onClick={handleAcceptRequest}
                disabled={isActingOnRequest}
              >
                {isActingOnRequest ? <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" /> : null}
                Accept
              </Button>
            </div>
          </div>
        )}

        {isLoadingMessages && messages.length === 0 ? (
          <div className="flex-1 overflow-y-auto px-4 md:px-6 py-4 space-y-3">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => {
              const isSelf = i % 2 === 0;
              return (
                <div
                  key={i}
                  className={isSelf ? 'flex justify-end' : 'flex items-end gap-2 justify-start'}
                >
                  {!isSelf && <Skeleton className="w-8 h-8 rounded-full shrink-0" />}
                  <Skeleton
                    className={
                      i % 3 === 0
                        ? 'h-12 w-60 rounded-xl'
                        : isSelf
                          ? 'h-10 w-48 rounded-xl'
                          : 'h-10 w-56 rounded-xl'
                    }
                  />
                </div>
              );
            })}
          </div>
        ) : isMessagesError && messages.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center min-h-[400px] px-4 text-center space-y-3">
            <p className="text-sm text-destructive">Failed to load messages for this conversation.</p>
            <Button variant="outline" size="sm" onClick={() => refetchMessages()}>
              Retry
            </Button>
          </div>
        ) : (
          <MessageList
            messages={messages}
            currentUserId={currentUserId}
            isGroupChat={activeConversation.kind === 'group'}
            initialUnreadCount={activeConversation.unreadCount}
            searchQuery={threadSearchOpen ? threadSearchQuery : undefined}
            isLoadingMore={isFetchingNextPage}
            hasMore={Boolean(hasNextPage)}
            onLoadMore={() => fetchNextPage()}
            onRetry={handleRetry}
            onMarkRead={(msgId) => markAsRead(msgId)}
            onDelete={deleteMessage}
          />
        )}

        <TypingIndicator conversationId={conversationId} />

        <MessageComposer
          conversationId={conversationId}
          onSend={(text, replyToId) => sendMessage(text, replyToId)}
          isEncrypted={isEncryptionLocked}
          disabled={isPeerBlocked || isPendingForMe}
          placeholder={isPendingForMe ? 'Accept this request to reply' : undefined}
        />

        <Dialog open={enableE2EDialogOpen} onOpenChange={setEnableE2EDialogOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-emerald-500" />
                Enable End-to-End Encryption?
              </DialogTitle>
              <DialogDescription>
                This conversation will be encrypted. Search and moderation won&apos;t work on future messages.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                variant="outline"
                onClick={() => setEnableE2EDialogOpen(false)}
                disabled={enablingE2E}
              >
                Cancel
              </Button>
              <Button
                onClick={() => void handleConfirmEnableEncryption()}
                disabled={enablingE2E}
              >
                {enablingE2E ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                Enable Encryption
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
