'use client';
import { parseNebronShareLink } from '@/lib/share-utils';

import React, { useState, useRef } from 'react';
import { format, isToday, isYesterday } from 'date-fns';
import type { Conversation } from '@/lib/chat-types';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import { PresenceDot } from './presence-dot';
import { useUser } from '@/hooks/use-user';
import { usePresence } from '@/hooks/use-presence';
import { useTyping } from '@/hooks/use-typing';
import { stripChatMarkdown } from '@/lib/chat-markdown';
import { Users, BellOff, Pin, MailOpen, Mail } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { prefetchMessages } from '@/lib/message-prefetch';
import { chatApi } from '@/lib/chat-api';
import { cn } from '@/lib/utils';

interface ConversationItemProps {
  conversation: Conversation;
  isActive: boolean;
  isPinned?: boolean;
  isLocallyUnread?: boolean;
  onClick: (conversationId: string) => void;
  onTogglePin?: (conversationId: string) => void;
  onToggleUnread?: (conversationId: string) => void;
  onMute?: (peerId?: string, name?: string) => void;
}

export const ConversationItem = React.memo(function ConversationItem({
  conversation,
  isActive,
  isPinned = false,
  isLocallyUnread = false,
  onClick,
  onTogglePin,
  onToggleUnread,
  onMute,
}: ConversationItemProps) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const isDirect = conversation.kind === 'direct';
  // Only fetch peer user when peerProfile is missing (eliminates N+1 burst!)
  const { data: peerUser } = useUser(
    isDirect && !conversation.peerProfile ? conversation.peerUserId : undefined
  );
  const resolvedPeer = conversation.peerProfile || peerUser;
  const presence = usePresence(isDirect ? conversation.peerUserId : undefined);
  const typingUsers = useTyping(conversation.id);
  const isTyping = typingUsers.length > 0;

  const [menuOpen, setMenuOpen] = useState(false);
  const [swipeSide, setSwipeSide] = useState<'left' | 'right' | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const longPressRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Determine display title
  const title = isDirect
    ? resolvedPeer?.name || resolvedPeer?.username || 'User'
    : conversation.name || 'Group Chat';

  const avatarUrl = isDirect ? resolvedPeer?.avatarUrl : undefined;
  const initial = (title[0] || 'C').toUpperCase();

  // Lazily fetch relationship only when context menu is opened (avoids 20-40 parallel requests on mount!)
  const { data: relationship } = useQuery({
    queryKey: ['relationship', conversation.peerUserId],
    queryFn: () => chatApi.getRelationship(conversation.peerUserId!),
    enabled: Boolean(isDirect && conversation.peerUserId && menuOpen),
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });

  const handlePrefetch = () => {
    if (isActive) return;
    router.prefetch(`/chat/${conversation.id}`);
    prefetchMessages(queryClient, conversation.id);
  };

  const muteState = relationship?.mute || relationship?.muted;
  const isMuted = Boolean(muteState?.messages || muteState?.calls);

  const isPending = Boolean(
    conversation.isPending ||
    conversation.requestState === 'pending' ||
    conversation.request_state === 'pending'
  );

  // Format timestamp of last message
  let formattedTime = '';
  if (conversation.lastMessageAt) {
    const d = new Date(conversation.lastMessageAt);
    if (isToday(d)) {
      formattedTime = format(d, 'h:mm a');
    } else if (isYesterday(d)) {
      formattedTime = 'Yesterday';
    } else {
      formattedTime = format(d, 'MMM d');
    }
  }

  // Format last message preview with markdown stripped
  const rawBody = conversation.lastMessage?.body ?? '';
  let lastMsgSnippet = rawBody || 'No messages yet';
  if (rawBody.startsWith('{') && rawBody.includes('"stickerId"')) {
    lastMsgSnippet = '[Sticker]';
  } else if (rawBody.startsWith('{') && rawBody.includes('"shareId"')) {
    lastMsgSnippet = '[Location]';
  } else if (rawBody) {
    const preview = rawBody.replace(/https?:\/\/[^\s]+/gi, url => parseNebronShareLink(url)?.label ?? url);
    lastMsgSnippet = stripChatMarkdown(preview) || preview;
  }

  const effectiveUnread = conversation.unreadCount > 0 || isLocallyUnread;
  const unreadDisplayCount =
    conversation.unreadCount > 0 ? conversation.unreadCount : isLocallyUnread ? 1 : 0;

  const clearLongPress = () => {
    if (longPressRef.current) {
      clearTimeout(longPressRef.current);
      longPressRef.current = null;
    }
  };

  return (
    <Popover open={menuOpen} onOpenChange={setMenuOpen}>
      <PopoverAnchor asChild>
        <div
          onMouseEnter={handlePrefetch}
          onFocus={handlePrefetch}
          onClick={() => {
            if (swipeSide) {
              setSwipeSide(null);
              return;
            }
            onClick(conversation.id);
          }}
          onContextMenu={(e) => {
            if (!onTogglePin && !onToggleUnread && !onMute) return;
            e.preventDefault();
            setMenuOpen(true);
          }}
          onTouchStart={(e) => {
            touchStartXRef.current = e.touches[0]?.clientX ?? null;
            if (onTogglePin || onToggleUnread || onMute) {
              longPressRef.current = setTimeout(() => {
                setMenuOpen(true);
              }, 500);
            }
          }}
          onTouchMove={(e) => {
            clearLongPress();
            if (touchStartXRef.current === null) return;
            const dx = (e.touches[0]?.clientX ?? touchStartXRef.current) - touchStartXRef.current;
            if (dx > 48) {
              setSwipeSide('right');
            } else if (dx < -48) {
              setSwipeSide('left');
            }
          }}
          onTouchEnd={() => {
            clearLongPress();
            touchStartXRef.current = null;
          }}
          className={cn(
            'group flex items-center gap-3 px-3.5 py-3 rounded-lg cursor-pointer transition-colors relative select-none overflow-hidden',
            isActive
              ? 'bg-accent text-accent-foreground font-medium'
              : 'hover:bg-muted/60 text-foreground'
          )}
        >
          {/* Swipe-right quick actions (Pin / Mark unread) */}
          {swipeSide === 'right' && (
            <div
              className="flex items-center gap-1 shrink-0 animate-in fade-in slide-in-from-left-2"
              onClick={(e) => e.stopPropagation()}
            >
              {onTogglePin && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="h-8 px-2 text-xs"
                  onClick={() => {
                    onTogglePin(conversation.id);
                    setSwipeSide(null);
                  }}
                >
                  <Pin className="w-3.5 h-3.5 mr-1" />
                  {isPinned ? 'Unpin' : 'Pin'}
                </Button>
              )}
              {onToggleUnread && (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  className="h-8 px-2 text-xs"
                  onClick={() => {
                    onToggleUnread(conversation.id);
                    setSwipeSide(null);
                  }}
                >
                  {effectiveUnread ? 'Read' : 'Unread'}
                </Button>
              )}
            </div>
          )}

          {/* Avatar with Presence dot */}
          <div className="relative shrink-0">
            <Avatar className="w-12 h-12 border border-border/40">
              <AvatarImage src={avatarUrl || undefined} alt={title} />
              <AvatarFallback
                className={cn(
                  'text-sm font-semibold',
                  !isDirect && 'bg-primary/10 text-primary'
                )}
              >
                {isDirect ? initial : <Users className="w-5 h-5" />}
              </AvatarFallback>
            </Avatar>

            {isDirect && (
              <div className="absolute bottom-0 right-0">
                <PresenceDot status={presence.status} state={presence.state} size="md" />
              </div>
            )}
          </div>

          {/* Info column */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-1 mb-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <h4 className="text-sm font-semibold truncate leading-tight">{title}</h4>
                {isPinned && (
                  <Pin
                    className="w-3 h-3 text-primary/70 shrink-0"
                    aria-label="Pinned conversation"
                  />
                )}
                {isMuted && (
                  <BellOff className="w-3 h-3 text-muted-foreground/60 shrink-0" aria-label="Muted" />
                )}
              </div>
              {formattedTime && (
                <span className="text-[11px] text-muted-foreground shrink-0 font-normal">
                  {formattedTime}
                </span>
              )}
            </div>

            <div className="flex items-center justify-between gap-2">
              {isTyping ? (
                <p className="text-xs truncate text-primary font-medium leading-normal animate-pulse">
                  typing...
                </p>
              ) : (
                <p
                  className={cn(
                    'text-xs truncate text-muted-foreground leading-normal',
                    lastMsgSnippet === 'Message deleted' && 'italic',
                    effectiveUnread &&
                      lastMsgSnippet !== 'Message deleted' &&
                      'font-semibold text-foreground'
                  )}
                >
                  {lastMsgSnippet}
                </p>
              )}

              {isPending ? (
                <span className="text-[10px] text-muted-foreground bg-muted/80 px-1.5 py-0.5 rounded shrink-0 font-medium border border-border/50">
                  Awaiting response
                </span>
              ) : unreadDisplayCount > 0 ? (
                <Badge
                  variant="default"
                  className={cn(
                    'rounded-full shrink-0 flex items-center justify-center font-bold leading-none',
                    unreadDisplayCount > 10
                      ? 'h-5 min-w-5 px-1.5 text-[11px]'
                      : 'h-4 min-w-4 px-1.5 text-[10px]'
                  )}
                >
                  {unreadDisplayCount > 99 ? '99+' : unreadDisplayCount}
                </Badge>
              ) : null}
            </div>
          </div>

          {/* Swipe-left quick mute action */}
          {swipeSide === 'left' && onMute && (
            <div
              className="flex items-center shrink-0 animate-in fade-in slide-in-from-right-2"
              onClick={(e) => e.stopPropagation()}
            >
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 px-2 text-xs"
                onClick={() => {
                  onMute(conversation.peerUserId, conversation.peerProfile?.name || conversation.peerProfile?.username);
                  setSwipeSide(null);
                }}
              >
                <BellOff className="w-3.5 h-3.5 mr-1" />
                Mute
              </Button>
            </div>
          )}
        </div>
      </PopoverAnchor>

      <PopoverContent align="start" className="w-44 p-1">
        <div className="space-y-0.5" role="menu">
          {onTogglePin && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onTogglePin(conversation.id);
              }}
              className="w-full flex items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent hover:text-accent-foreground text-left"
            >
              <Pin className="w-3.5 h-3.5" />
              <span>{isPinned ? 'Unpin chat' : 'Pin chat'}</span>
            </button>
          )}
          {onToggleUnread && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onToggleUnread(conversation.id);
              }}
              className="w-full flex items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent hover:text-accent-foreground text-left"
            >
              {effectiveUnread ? (
                <>
                  <MailOpen className="w-3.5 h-3.5" />
                  <span>Mark as read</span>
                </>
              ) : (
                <>
                  <Mail className="w-3.5 h-3.5" />
                  <span>Mark as unread</span>
                </>
              )}
            </button>
          )}
          {onMute && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onMute(conversation.peerUserId, conversation.peerProfile?.name || conversation.peerProfile?.username);
              }}
              className="w-full flex items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent hover:text-accent-foreground text-left"
            >
              <BellOff className="w-3.5 h-3.5" />
              <span>Mute notifications</span>
            </button>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
});
