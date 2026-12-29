'use client';

import dynamic from 'next/dynamic';

import React, { useEffect, useRef, useState } from 'react';
import { format } from 'date-fns';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ChatMessage } from '@/lib/chat-types';
import { MessageStatusIcon } from './message-status';
import { MessageLockBadge } from './message-lock-badge';
import { UserPopover } from '@/components/users/user-popover';
import { VerifiedBadge } from '@/components/social/verified-badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { toast } from '@/components/ui/use-toast';
import { useUser } from '@/hooks/use-user';
import { useProfile } from '@/hooks/use-profile';
import { cn, normalizeStorageUrl } from '@/lib/utils';
import { RotateCcw, Trash2, Pencil, Star, Copy, Loader2, SmilePlus, Reply, Forward, Flag, Pin, PinOff, MessageSquarePlus, Languages, Sticker, UserPlus, LogOut, UserMinus, Shield, Hash, Info, Bot, ChevronRight, Download } from 'lucide-react';
import { getCachedMediaObjectUrl } from '@/lib/chat-media';
import { listChannelCommands, sendBotInteraction, type BotCommandItem } from '@/lib/bot-interactions-api';
import { useChatStore } from '@/lib/chat-store';
import { chatApi, type MessageTranslationResult } from '@/lib/chat-api';
import { useAutoTranslatePreference } from '@/lib/translation-prefs';
import {
  parseStickerMessageBody,
  type StickerItem,
  type StickerMessagePayload,
} from '@/lib/stickers-api';
import { StickerMessage } from '@/components/stickers/sticker-message';
import { LocationMessage } from '@/components/location/location-message';
import { MessageReactions } from './message-reactions';
import { EmojiPicker } from './emoji-picker';
import { CallInviteCard } from './call-invite-card';
import { LiveStreamChatCard } from '@/components/live/live-stream-chat-card';
import { MentionText } from './mention-text';
import { MessageRichBody } from './MessageRichBody';
import { useAuthStore } from '@/lib/auth-store';

const ForwardDialog = dynamic(() => import('./forward-dialog').then((m) => m.ForwardDialog), { ssr: false });
const ReportDialog = dynamic(() => import('@/components/reports/ReportDialog').then((m) => m.ReportDialog), { ssr: false });
const StickerPicker = dynamic(() => import('@/components/stickers/sticker-picker').then((m) => m.StickerPicker), { ssr: false });
const StickerInspectDialog = dynamic(() => import('@/components/stickers/sticker-inspect-dialog').then((m) => m.StickerInspectDialog), { ssr: false });

const REPLY_ACCENT_COLORS = [
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#8b5cf6',
  '#ec4899',
  '#06b6d4',
];

function getSenderAccentColor(senderId?: string | null): string {
  if (!senderId) return '#71717a';
  let hash = 0;
  for (let i = 0; i < senderId.length; i++) {
    hash = (hash * 31 + senderId.charCodeAt(i)) | 0;
  }
  return REPLY_ACCENT_COLORS[Math.abs(hash) % REPLY_ACCENT_COLORS.length] || '#71717a';
}

interface MessageRowProps {
  message: ChatMessage;
  isSelf: boolean;
  layout?: 'bubble' | 'channel';
  isConsecutive?: boolean;
  showAvatar?: boolean;
  showSenderName?: boolean;
  canDeleteAny?: boolean;
  hideReadReceipts?: boolean;
  nicknameMap?: Record<string, string>;
  customEmojis?: Record<string, string>;
  spaceId?: string | null;
  canPin?: boolean;
  onPinToggle?: (message: ChatMessage) => void;
  canOpenThread?: boolean;
  onOpenThread?: (message: ChatMessage) => void;
  isEncrypted?: boolean;
  searchQuery?: string;
  onRetry?: (message: ChatMessage) => void;
  onDelete?: (messageId: string) => Promise<void> | void;
}

function renderSystemMessageParts(body: string): {
  icon: React.ReactNode;
  content: React.ReactNode;
} {
  try {
    const parsed = JSON.parse(body) as {
      type?: string;
      data?: Record<string, string | undefined>;
    };
    const d = parsed?.data || {};
    switch (parsed?.type) {
      case 'member_joined':
        return {
          icon: <UserPlus className="w-3.5 h-3.5 text-emerald-500 shrink-0" />,
          content: (
            <>
              <strong className="font-medium text-zinc-700 dark:text-zinc-300">
                {d.name || 'Member'}
              </strong>{' '}
              joined the space.
            </>
          ),
        };
      case 'member_left':
        return {
          icon: <LogOut className="w-3.5 h-3.5 text-zinc-500 shrink-0" />,
          content: (
            <>
              <strong className="font-medium text-zinc-700 dark:text-zinc-300">
                {d.name || 'Member'}
              </strong>{' '}
              left the space.
            </>
          ),
        };
      case 'member_kicked':
        return {
          icon: <UserMinus className="w-3.5 h-3.5 text-amber-500 shrink-0" />,
          content: (
            <>
              <strong className="font-medium text-zinc-700 dark:text-zinc-300">
                {d.name || 'Member'}
              </strong>{' '}
              was kicked by{' '}
              <strong className="font-medium text-zinc-700 dark:text-zinc-300">
                {d.adminName || 'an admin'}
              </strong>
              .
            </>
          ),
        };
      case 'role_changed': {
        const cleanRole = (d.roleName || 'role').replace(/^@/, '');
        return {
          icon: <Shield className="w-3.5 h-3.5 text-indigo-400 shrink-0" />,
          content: (
            <>
              <strong className="font-medium text-zinc-700 dark:text-zinc-300">
                {d.name || 'Member'}
              </strong>{' '}
              was given the{' '}
              <strong className="font-medium text-zinc-700 dark:text-zinc-300">
                @{cleanRole}
              </strong>{' '}
              role.
            </>
          ),
        };
      }
      case 'channel_created':
        return {
          icon: <Hash className="w-3.5 h-3.5 text-zinc-400 shrink-0" />,
          content: (
            <>
              <strong className="font-medium text-zinc-700 dark:text-zinc-300">
                {d.adminName || 'Admin'}
              </strong>{' '}
              created channel{' '}
              <strong className="font-medium text-zinc-700 dark:text-zinc-300">
                #{d.name || 'channel'}
              </strong>
              .
            </>
          ),
        };
      case 'pin_added':
        return {
          icon: <Pin className="w-3.5 h-3.5 text-amber-500 shrink-0" />,
          content: (
            <>
              <strong className="font-medium text-zinc-700 dark:text-zinc-300">
                {d.adminName || 'Moderator'}
              </strong>{' '}
              pinned a message.
            </>
          ),
        };
      default:
        return {
          icon: <Info className="w-3.5 h-3.5 text-zinc-500 shrink-0" />,
          content: body,
        };
    }
  } catch {
    return {
      icon: <Info className="w-3.5 h-3.5 text-zinc-500 shrink-0" />,
      content: body,
    };
  }
}

function formatReplySnippet(raw?: string | null): string {
  if (!raw) return 'message';
  const trimmed = raw.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      if (typeof parsed.stickerId === 'string' && parsed.stickerId) {
        return typeof parsed.name === 'string' && parsed.name ? `[Sticker] :${parsed.name}:` : '[Sticker]';
      }
      if (parsed.shareId && typeof parsed.lat === 'number' && typeof parsed.lng === 'number') {
        return parsed.isLive ? '[Live Location]' : typeof parsed.label === 'string' && parsed.label ? `[Location] ${parsed.label}` : '[Location]';
      }
    } catch {
      // Fall through to raw string
    }
  }
  return raw;
}

export const MessageRow = React.memo(function MessageRow({
  message,
  isSelf,
  layout = 'bubble',
  isConsecutive = false,
  showAvatar = true,
  showSenderName = false,
  canDeleteAny = false,
  hideReadReceipts = false,
  nicknameMap,
  customEmojis,
  spaceId,
  canPin = false,
  onPinToggle,
  canOpenThread = false,
  onOpenThread,
  isEncrypted = false,
  searchQuery,
  onRetry,
  onDelete,
}: MessageRowProps) {
  const queryClient = useQueryClient();
  const isSystem = message.kind === 'system';
  const isSticker = message.kind === 'sticker';
  const isLocation = message.kind === 'location_static' || message.kind === 'location_live';
  const isBotSender = Boolean(
    message.isBot || message.kind === 'bot' || message.senderId?.startsWith('bot:')
  );
  const { data: sender } = useUser(
    !isSelf && !isSystem && !isBotSender && !message.senderProfile && message.senderId
      ? message.senderId
      : undefined
  );
  const { data: myProfile } = useProfile();
  const [autoTranslateEnabled] = useAutoTranslatePreference();
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [showForwardDialog, setShowForwardDialog] = useState(false);
  const [showReportDialog, setShowReportDialog] = useState(false);
  const [actionsMounted, setActionsMounted] = useState(false);
  const [stickerReactOpen, setStickerReactOpen] = useState(false);
  const [stickerInspectOpen, setStickerInspectOpen] = useState(false);
  const parsedSticker: StickerMessagePayload | null = isSticker
    ? parseStickerMessageBody(message.body)
    : null;
  const [isDeleting, setIsDeleting] = useState(false);
  const [contextMenuOpen, setContextMenuOpen] = useState(false);
  const [appsSubmenuOpen, setAppsSubmenuOpen] = useState(false);
  const [translation, setTranslation] = useState<MessageTranslationResult | null>(null);
  const [translationHidden, setTranslationHidden] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const autoTranslatedKeyRef = useRef<string | null>(null);
  const swipe = React.useRef<{x:number;y:number} | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const preferredLang = myProfile?.language || 'en';
  const canTranslate =
    !isSystem &&
    !isSticker &&
    !isLocation &&
    !message.deleted &&
    message.kind !== 'call_invite' &&
    Boolean(message.id) &&
    Boolean(message.body?.trim()) &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(message.id || '');

  const isConversationEncrypted = false;

  const channelCommandsQuery = useQuery({
    queryKey: ['channel-commands', message.conversationId],
    queryFn: () => listChannelCommands(message.conversationId),
    enabled: Boolean(message.conversationId && contextMenuOpen && !isConversationEncrypted),
    staleTime: 30_000,
  });

  const contextMenuApps: BotCommandItem[] = !contextMenuOpen || isConversationEncrypted
    ? []
    : (channelCommandsQuery.data ?? []).filter(
        (cmd) => cmd.type === 'message_context' || cmd.type === 'user_context'
      );

  const handleTriggerContextApp = async (cmd: BotCommandItem) => {
    setContextMenuOpen(false);
    setAppsSubmenuOpen(false);
    try {
      await sendBotInteraction({
        type: cmd.type === 'user_context' ? 'context_user' : 'context_message',
        botId: cmd.botId,
        conversationId: message.conversationId,
        messageId: message.id,
        targetMessageId: message.id,
        targetUserId: message.senderId,
        triggerName: cmd.name,
        commandName: cmd.name,
      });
      toast({ title: `Triggered ${cmd.name}`, description: `Sent to ${cmd.botName}` });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'App action failed',
        description: err?.message || 'Could not trigger bot action',
      });
    }
  };

  useEffect(() => {
    if (!autoTranslateEnabled || isSelf || !canTranslate || !message.id) return;
    const key = `${message.id}:${message.body}:${preferredLang}`;
    if (autoTranslatedKeyRef.current === key) return;
    autoTranslatedKeyRef.current = key;

    let cancelled = false;
    setIsTranslating(true);
    chatApi
      .translateMessage(message.id, preferredLang)
      .then((res) => {
        if (cancelled) return;
        const srcBase = res.detectedLang?.toLowerCase().split('-')[0];
        const dstBase = preferredLang.toLowerCase().split('-')[0];
        if (srcBase && dstBase && srcBase === dstBase && res.translatedText.trim() === message.body?.trim()) {
          return;
        }
        setTranslation(res);
        setTranslationHidden(false);
      })
      .catch(() => {
        // Silent fallback on background auto-translate
      })
      .finally(() => {
        if (!cancelled) setIsTranslating(false);
      });

    return () => {
      cancelled = true;
    };
  }, [autoTranslateEnabled, isSelf, canTranslate, message.id, message.body, preferredLang]);

  const setEditingMessage = useChatStore((s) => s.setEditingMessage);
  const setReplyingTo = useChatStore((s) => s.setReplyingTo);
  const isStarredInStore = useChatStore((s) => s.starredMessageIds.has(message.id));
  const starMessageId = useChatStore((s) => s.starMessageId);
  const unstarMessageId = useChatStore((s) => s.unstarMessageId);
  const currentUserId = useAuthStore((s) => s.user?.userId || null);
  const isStarred = Boolean(message.id && isStarredInStore);
  const mentionsMe = Boolean(currentUserId && message.mentions?.includes(currentUserId));

  const resolvedReplyMeta = React.useMemo(() => {
    const base = message.replyTo;
    const targetId = base?.id || message.replyToId;
    let foundMsg: ChatMessage | null = null;
    if (targetId && message.conversationId) {
      const cached = queryClient.getQueryData<any>(['messages', message.conversationId]);
      for (const page of cached?.pages || []) {
        const found = (page?.data || []).find((m: ChatMessage) => m.id === targetId);
        if (found) {
          foundMsg = found;
          break;
        }
      }
    }
    if (base && base.body && base.body !== '[Encrypted message]') {
      return {
        replyTo: base,
        isBot: Boolean(foundMsg?.isBot || foundMsg?.kind === 'bot' || base.senderId?.startsWith('bot:')),
        botName: foundMsg?.botName || foundMsg?.senderProfile?.name || null,
      };
    }
    if (foundMsg) {
      return {
        replyTo: {
          id: foundMsg.id,
          senderId: foundMsg.senderId,
          body: foundMsg.deleted ? '' : foundMsg.body || base?.body || '',
          deleted: Boolean(foundMsg.deleted),
          createdAt: foundMsg.createdAt || base?.createdAt || '',
        },
        isBot: Boolean(foundMsg.isBot || foundMsg.kind === 'bot' || foundMsg.senderId?.startsWith('bot:')),
        botName: foundMsg.botName || foundMsg.senderProfile?.name || null,
      };
    }
    return {
      replyTo: base ?? null,
      isBot: Boolean(base?.senderId?.startsWith('bot:')),
      botName: null,
    };
  }, [message.replyTo, message.replyToId, message.conversationId, queryClient]);

  const resolvedReplyTo = resolvedReplyMeta.replyTo;

  const { data: replySender } = useUser(
    !isSystem && !resolvedReplyMeta.isBot ? resolvedReplyTo?.senderId : undefined
  );
  const { data: forwardSender } = useUser(!isSystem ? message.forwardedFrom?.senderId : undefined);
  const replySenderName =
    (resolvedReplyTo?.senderId && nicknameMap?.[resolvedReplyTo.senderId]) ||
    resolvedReplyMeta.botName ||
    replySender?.name ||
    replySender?.username ||
    'User';
  const forwardSenderName = forwardSender?.name || forwardSender?.username || message.forwardedFrom?.senderId?.substring(0, 8) || 'user';

  const isChannel = layout === 'channel';
  // Borderless layout: text always uses foreground contrast, never colored bubble contrast
  const useBubbleSelfStyle = false;
  const time = message.createdAt ? format(new Date(message.createdAt), 'h:mm a') : '';
  const compactTime = message.createdAt ? format(new Date(message.createdAt), 'h:mm') : '';
  const senderProfile = isSelf ? myProfile : sender ?? message.senderProfile;
  const senderAvatar =
    senderProfile?.avatarUrl || message.senderProfile?.avatarUrl || undefined;
  const senderVerified = Boolean(senderProfile?.verified ?? message.senderProfile?.verified);
  const senderName =
    (message.senderId && nicknameMap?.[message.senderId]) ||
    senderProfile?.name ||
    senderProfile?.username ||
    message.senderProfile?.name ||
    message.senderProfile?.username ||
    'User';

  if (isSystem) {
    const sys = renderSystemMessageParts(message.body);
    return (
      <div
        id={message.id ? `message-${message.id}` : undefined}
        data-testid="system-message-row"
        className="flex items-center justify-start gap-2 px-4 my-2 text-xs text-zinc-500"
      >
        {sys.icon}
        <span className="min-w-0 truncate sm:whitespace-normal">{sys.content}</span>
        <span className="text-[11px] text-zinc-500/75 shrink-0">{time}</span>
      </div>
    );
  }

  const handleJumpToMessage = (targetId?: string) => {
    if (!targetId) return;
    const el = document.getElementById(`message-${targetId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('bg-amber-400/30', 'ring-2', 'ring-amber-400');
      setTimeout(() => {
        el.classList.remove('bg-amber-400/30', 'ring-2', 'ring-amber-400');
      }, 1500);
    }
  };

  const handleCopy = async () => {
    if (!message.body) return;
    try {
      await navigator.clipboard.writeText(message.body);
      toast({
        title: 'Copied to clipboard',
      });
    } catch {
      toast({
        variant: 'destructive',
        title: 'Could not copy to clipboard',
      });
    }
  };

  const handleToggleStar = async () => {
    if (!message.id || !message.conversationId) return;
    try {
      if (isStarred) {
        unstarMessageId(message.id);
        await chatApi.unstarMessage(message.conversationId, message.id);
      } else {
        starMessageId(message.id);
        await chatApi.starMessage(message.conversationId, message.id);
      }
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Could not update star',
        description: err instanceof Error ? err.message : 'Action failed',
      });
    }
  };

  const handleEdit = () => {
    setEditingMessage(message);
  };

  const handleTranslate = async () => {
    if (!message.id || isTranslating) return;
    setContextMenuOpen(false);
    if (translation && !translationHidden) {
      setTranslationHidden(true);
      return;
    }
    if (translation && translationHidden) {
      setTranslationHidden(false);
      return;
    }
    try {
      setIsTranslating(true);
      const res = await chatApi.translateMessage(message.id, preferredLang);
      setTranslation(res);
      setTranslationHidden(false);
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Translation failed',
        description: err instanceof Error ? err.message : 'Could not translate message',
      });
    } finally {
      setIsTranslating(false);
    }
  };

  const handleCopyTranslation = async () => {
    if (!translation?.translatedText) return;
    try {
      await navigator.clipboard.writeText(translation.translatedText);
      toast({ title: 'Translation copied' });
    } catch {
      toast({ variant: 'destructive', title: 'Could not copy translation' });
    }
  };

  const handleConfirmDelete = async () => {
    if (!onDelete || !message.id) return;
    try {
      setIsDeleting(true);
      await onDelete(message.id);
      setShowDeleteDialog(false);
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Could not delete message',
        description: err instanceof Error ? err.message : 'Failed to delete message',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleReaction = async (emoji: string) => {
    if (!message.id || !message.conversationId) return;
    try {
      await chatApi.addReaction(message.conversationId, message.id, emoji);
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Could not add reaction',
        description: err instanceof Error ? err.message : 'Action failed',
      });
    }
  };

  return (
    <>
      <div
        id={message.id ? `message-${message.id}` : undefined}
        tabIndex={!message.deleted && message.id ? 0 : undefined}
        onFocus={() => setActionsMounted(true)}
        onPointerEnter={(event) => {
          if (event.pointerType !== 'touch') setActionsMounted(true);
        }}
        data-testid={isChannel ? 'channel-message-row' : undefined}
        data-consecutive={isChannel ? String(isConsecutive) : undefined}
        className={cn(
          isChannel
            ? cn(
                'group relative flex items-start gap-2.5 max-w-full',
                isSelf && 'flex-row-reverse',
                isConsecutive ? 'mt-1' : 'mt-2'
              )
            : cn(
                'group relative flex gap-3 px-4 py-1 items-start max-w-full hover:bg-muted/30 transition-colors',
                isSelf && 'flex-row-reverse',
                isConsecutive && 'mt-[2px]'
              )
        )}
      >
        {/* Avatars follow the message alignment */}
        <div className={cn("shrink-0", isChannel ? "w-8" : "w-10")}>
          {showAvatar ? (
            <UserPopover
              userId={message.senderId}
              botProfile={
                message.isBot || message.kind === 'bot' || message.senderId?.startsWith('bot:')
                  ? {
                      botId: message.senderId.replace(/^bot:/, ''),
                      name: senderName,
                      avatarUrl: senderAvatar ?? null,
                    }
                  : undefined
              }
            >
              <Avatar className={cn("mt-0.5 cursor-pointer hover:opacity-85 transition-opacity", isChannel ? "size-8" : "size-10")}>
                <AvatarImage
                  src={senderAvatar ? normalizeStorageUrl(senderAvatar) : undefined}
                />
                <AvatarFallback className="text-xs font-semibold">
                  {(senderName[0] || 'U').toUpperCase()}
                </AvatarFallback>
              </Avatar>
            </UserPopover>
          ) : (
            <div
              className={cn(
                'w-full pt-0.5 text-[11px] tabular-nums text-muted-foreground select-none opacity-0 group-hover:opacity-100',
                isChannel && 'text-center group-focus-within:opacity-100',
                !isChannel && isSelf ? 'text-left pl-1' : !isChannel && 'text-right pr-1'
              )}
            >
              {compactTime}
            </div>
          )}
        </div>

        {/* Hover action bar (desktop hover; mobile uses long-press context menu) */}
        {actionsMounted && !message.deleted && message.id && (
          <div
            className={cn(
              'hidden md:flex opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity items-center gap-0.5 absolute -top-3.5 z-20 rounded-full border border-border dark:border-white/10 bg-card dark:bg-[#1a1a1c] shadow-lg px-1.5 py-0.5',
              isSelf ? 'left-4' : 'right-4'
            )}
          >
            {/* React with emoji */}
            <EmojiPicker onSelect={handleReaction}>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-muted-foreground hover:text-foreground rounded-full"
                aria-label="Add reaction"
              >
                <SmilePlus className="w-3.5 h-3.5" />
              </Button>
            </EmojiPicker>

            {/* React with sticker */}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setStickerReactOpen(true)}
              className="h-7 w-7 text-muted-foreground hover:text-foreground rounded-full"
              aria-label="React with sticker"
              data-testid="msg-react-sticker-btn"
            >
              <Sticker className="w-3.5 h-3.5" />
            </Button>
            {stickerReactOpen && (
              <StickerPicker
                open={stickerReactOpen}
                onOpenChange={setStickerReactOpen}
                spaceId={spaceId}
                title="React with Sticker"
                onSelectSticker={async (sticker) => {
                  if (!message.id || !message.conversationId) return;
                  try {
                    await chatApi.addStickerReaction(message.conversationId, message.id, sticker.id);
                  } catch (err: unknown) {
                    toast({
                      variant: 'destructive',
                      title: 'Could not add sticker reaction',
                      description: err instanceof Error ? err.message : 'Action failed',
                    });
                  }
                }}
              />
            )}

            {/* Reply */}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground hover:text-foreground rounded-full"
              onClick={() => setReplyingTo(message)}
              aria-label="Reply to message"
            >
              <Reply className="w-3.5 h-3.5" />
            </Button>

            {/* Forward */}
            {message.kind !== 'call_invite' && !isLocation && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-muted-foreground hover:text-foreground rounded-full"
                onClick={() => setShowForwardDialog(true)}
                aria-label="Forward message"
              >
                <Forward className="w-3.5 h-3.5" />
              </Button>
            )}

            {/* Copy button */}
            {message.body && message.kind !== 'call_invite' && !isSticker && !isLocation && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-muted-foreground hover:text-foreground rounded-full"
                onClick={handleCopy}
                aria-label="Copy message"
              >
                <Copy className="w-3.5 h-3.5" />
              </Button>
            )}

            {/* Translate button */}
            {canTranslate && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className={cn(
                  'h-7 w-7 rounded-full',
                  translation && !translationHidden
                    ? 'text-primary hover:text-primary/80'
                    : 'text-muted-foreground hover:text-foreground'
                )}
                onClick={handleTranslate}
                disabled={isTranslating}
                aria-label={translation && !translationHidden ? 'Hide translation' : 'Translate message'}
                title={translation && !translationHidden ? 'Hide translation' : 'Translate message'}
                data-testid="msg-translate-btn"
              >
                {isTranslating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Languages className="w-3.5 h-3.5" />
                )}
              </Button>
            )}

            {/* Star toggle */}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className={cn(
                'h-7 w-7 rounded-full',
                isStarred ? 'text-amber-500 hover:text-amber-600' : 'text-muted-foreground hover:text-foreground'
              )}
              onClick={handleToggleStar}
              aria-label={isStarred ? 'Unstar message' : 'Star message'}
            >
              <Star className={cn('w-3.5 h-3.5', isStarred && 'fill-amber-400')} />
            </Button>

            {/* Thread reply trigger (space text channels) */}
            {canOpenThread && onOpenThread && message.kind !== 'call_invite' && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-muted-foreground hover:text-foreground rounded-full"
                onClick={() => onOpenThread(message)}
                aria-label="Reply in thread"
                title="Reply in thread"
                data-testid="msg-open-thread-btn"
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
              </Button>
            )}

            {/* Pin / Unpin (channels with MANAGE_MESSAGES) */}
            {canPin && onPinToggle && message.kind !== 'call_invite' && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className={cn(
                  'h-7 w-7 rounded-full',
                  message.pinnedAt
                    ? 'text-primary hover:text-primary/80'
                    : 'text-muted-foreground hover:text-foreground'
                )}
                onClick={() => onPinToggle(message)}
                aria-label={message.pinnedAt ? 'Unpin message' : 'Pin message'}
                title={message.pinnedAt ? 'Unpin message' : 'Pin message'}
              >
                {message.pinnedAt ? (
                  <PinOff className="w-3.5 h-3.5" />
                ) : (
                  <Pin className="w-3.5 h-3.5" />
                )}
              </Button>
            )}

            {/* Report (peer messages only) */}
            {!isSelf && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-muted-foreground hover:text-destructive rounded-full"
                onClick={() => setShowReportDialog(true)}
                aria-label="Report message"
                title="Report message"
              >
                <Flag className="w-3.5 h-3.5" />
              </Button>
            )}

            {/* Edit (own messages only) */}
            {isSelf && message.kind !== 'call_invite' && !isSticker && !isLocation && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-muted-foreground hover:text-foreground rounded-full"
                onClick={handleEdit}
                aria-label="Edit message"
              >
                <Pencil className="w-3.5 h-3.5" />
              </Button>
            )}

            {/* Delete (own messages or moderator with MANAGE_MESSAGES) */}
            {(isSelf || canDeleteAny) && onDelete && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-muted-foreground hover:text-destructive hover:bg-destructive/10 rounded-full"
                onClick={() => setShowDeleteDialog(true)}
                aria-label="Delete message"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
        )}

        {/* Message content + meta */}
        <div
          className={cn(
            isChannel
              ? cn('flex flex-col min-w-0 max-w-[82%] sm:max-w-[76%]', isSelf ? 'items-end' : 'items-start')
              : cn(
                  'flex flex-col min-w-0 max-w-[82%] sm:max-w-[65%]',
                  isSelf ? 'items-end' : 'items-start'
                )
          )}
        >
          {/* Header line (Name + Bot badge + Timestamp + Lock + Edited) */}
          {(isChannel ? showSenderName : showSenderName || showAvatar) && (
            <div
              className={cn(
                'flex items-center gap-2 leading-5',
                isSelf && 'flex-row-reverse',
                isChannel && 'mb-1'
              )}
            >
              <UserPopover
                userId={message.senderId}
                botProfile={
                  message.isBot || message.kind === 'bot' || message.senderId?.startsWith('bot:')
                    ? {
                        botId: message.senderId.replace(/^bot:/, ''),
                        name: senderName,
                        avatarUrl: senderAvatar ?? null,
                      }
                    : undefined
                }
              >
                <span
                  className={cn(
                    'text-sm font-semibold cursor-pointer hover:underline inline-flex items-center gap-1',
                    message.isBot || message.kind === 'bot'
                      ? 'text-blue-500'
                      : 'text-foreground'
                  )}
                >
                  {isSelf ? 'You' : senderName}
                  <VerifiedBadge verified={senderVerified} size="sm" />
                </span>
              </UserPopover>
              {(message.isBot || message.kind === 'bot') && (
                <span
                  data-testid="bot-badge"
                  className="inline-flex items-center rounded bg-blue-600 text-white px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide select-none"
                >
                  [BOT]
                </span>
              )}
              <span className="text-[11px] text-zinc-500 select-none">{time}</span>
              {message.editedAt && (
                <span className="text-[10px] text-zinc-500 select-none">(edited)</span>
              )}
              {isStarred && (
                <Star className="w-3 h-3 fill-amber-400 text-amber-400 inline" aria-label="Starred" />
              )}
            </div>
          )}

          {message.deleted ? (
            <div className="relative py-0.5 text-xs italic text-muted-foreground select-none flex items-center gap-1.5">
              <span>Message deleted</span>
              <span className="text-[10px] not-italic text-muted-foreground/60">{time}</span>
            </div>
          ) : message.kind === 'call_invite' ? (
            <div className="flex flex-col items-start w-full">
              <CallInviteCard message={message} />
              <div
                className={cn(
                  'flex items-center gap-1 mt-1 text-[10px] select-none text-muted-foreground',
                  isSelf && 'self-end'
                )}
              >
                {isStarred && (
                  <Star className="w-3 h-3 fill-amber-400 text-amber-400 inline" aria-label="Starred" />
                )}
                <span>{time}</span>
              </div>
            </div>
          ) : isSticker ? (
            <div className="flex flex-col w-full">
              <StickerMessage
                body={message.body}
                spaceId={spaceId}
                replyTo={
                  resolvedReplyTo
                    ? {
                        id: resolvedReplyTo.id,
                        body: formatReplySnippet(resolvedReplyTo.body),
                        senderName: replySenderName,
                        deleted: resolvedReplyTo.deleted,
                      }
                    : undefined
                }
                onJumpToReply={() => handleJumpToMessage(resolvedReplyTo?.id)}
                onSendStickerBack={async (sticker: StickerItem) => {
                  if (!message.conversationId) return;
                  try {
                    const sent = await chatApi.sendStickerMessage(message.conversationId, sticker.id);
                    queryClient.setQueryData<any>(['messages', message.conversationId], (old: any) => {
                      if (!old?.pages || old.pages.length === 0) return old;
                      const exists = old.pages.some((p: any) =>
                        (p.data || []).some((m: ChatMessage) => m.id === sent.id)
                      );
                      if (exists) return old;
                      const firstPage = old.pages[0];
                      return {
                        ...old,
                        pages: [
                          { ...firstPage, data: [sent, ...(firstPage.data || [])] },
                          ...old.pages.slice(1),
                        ],
                      };
                    });
                  } catch (err: unknown) {
                    toast({
                      variant: 'destructive',
                      title: 'Could not send sticker',
                      description: err instanceof Error ? err.message : 'Action failed',
                    });
                  }
                }}
              />
              <div
                className={cn(
                  'flex items-center gap-1 mt-0.5 text-[10px] select-none text-muted-foreground',
                  useBubbleSelfStyle && 'self-end'
                )}
              >
                {isStarred && (
                  <Star className="w-3 h-3 fill-amber-400 text-amber-400 inline" aria-label="Starred" />
                )}
                <span>{time}</span>
                {!hideReadReceipts && isSelf && <MessageStatusIcon status={message.status} />}
              </div>
            </div>
          ) : isLocation ? (
            <div className="flex flex-col w-full">
              <LocationMessage
                body={message.body}
                isLiveHint={message.kind === 'location_live'}
                isSelf={useBubbleSelfStyle}
                senderLabel={isSelf ? 'You' : senderProfile?.name || senderProfile?.username || undefined}
              />
              <div
                className={cn(
                  'flex items-center gap-1 mt-0.5 text-[10px] select-none text-muted-foreground',
                  useBubbleSelfStyle && 'self-end'
                )}
              >
                {isStarred && (
                  <Star className="w-3 h-3 fill-amber-400 text-amber-400 inline" aria-label="Starred" />
                )}
                <span>{time}</span>
                {!hideReadReceipts && isSelf && <MessageStatusIcon status={message.status} />}
              </div>
            </div>
          ) : (
            <Popover open={contextMenuOpen} onOpenChange={setContextMenuOpen}>
              <PopoverAnchor asChild>
                <div
                  onContextMenu={(e) => {
                    if (message.deleted) return;
                    e.preventDefault();
                    setContextMenuOpen(true);
                  }}
                  onDoubleClick={e => {
                    if (!message.deleted && !(e.target as HTMLElement).closest('button,a,input,video,audio')) void handleReaction('❤️');
                  }}
                  onTouchStart={e => {
                    const t = e.touches[0];
                    swipe.current = e.touches.length === 1 && !(e.target as HTMLElement).closest('button,a,input,video,audio')
                      ? {x:t.clientX,y:t.clientY} : null;
                    if (!swipe.current) return;
                    longPressTimerRef.current = setTimeout(() => {
                      setContextMenuOpen(true);
                    }, 500);
                  }}
                  onTouchCancel={() => {
                    swipe.current = null;
                    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
                  }}
                  onTouchEnd={e => {
                    const t = e.changedTouches[0];
                    const start = swipe.current;
                    swipe.current = null;
                    if (start && !contextMenuOpen && !message.deleted && t.clientX-start.x > 65 && Math.abs(t.clientY-start.y)<32) {
                      e.stopPropagation();
                      setReplyingTo(message);
                    }
                    if (longPressTimerRef.current) {
                      clearTimeout(longPressTimerRef.current);
                      longPressTimerRef.current = null;
                    }
                  }}
                  onTouchMove={() => {
                    if (longPressTimerRef.current) {
                      clearTimeout(longPressTimerRef.current);
                      longPressTimerRef.current = null;
                    }
                  }}
                  className={cn(
                    'relative text-sm break-words leading-relaxed text-foreground transition-opacity w-full',
                    isChannel && 'rounded-2xl px-3.5 py-2 [overflow-wrap:anywhere]',
                    isChannel && (isSelf ? 'bg-foreground/[0.12] rounded-tr-md' : 'bg-foreground/[0.05] rounded-tl-md'),
                    !isChannel && isSelf && 'text-right',
                    mentionsMe && !isSelf && 'rounded-r bg-amber-500/10 border-l-2 border-amber-500 pl-2.5 py-0.5',
                    message.status === 'sending' ? 'opacity-70' : 'opacity-100'
                  )}
                >
                  {/* Forwarded from indicator */}
                  {message.forwardedFrom && (
                    <div
                      className={cn(
                        'flex items-center gap-1 text-[11px] mb-1 font-medium select-none',
                        useBubbleSelfStyle ? 'text-primary-foreground/80' : 'text-muted-foreground'
                      )}
                    >
                      <Forward className="w-3 h-3" />
                      <span>Forwarded from @{forwardSenderName}</span>
                    </div>
                  )}

                  {/* Reply-to quote block */}
                  {resolvedReplyTo && (
                    <div
                      onClick={() => handleJumpToMessage(resolvedReplyTo.id)}
                      style={{
                        borderLeftColor: getSenderAccentColor(resolvedReplyTo.senderId),
                      }}
                      className="text-xs pl-2 mb-1 border-l-2 cursor-pointer transition-colors select-none text-left text-muted-foreground hover:text-foreground"
                    >
                      <div className="font-semibold text-[11px] flex items-center gap-1">
                        <Reply className="w-3 h-3 rotate-180" />
                        <span>{replySenderName}</span>
                      </div>
                      <div className="line-clamp-1 text-[11px] opacity-90">
                        {resolvedReplyTo.deleted
                          ? '(original message deleted)'
                          : formatReplySnippet(resolvedReplyTo.body)}
                      </div>
                    </div>
                  )}

                  {message.body || message.fileKey || message.embeds?.length || message.components?.length || message.ephemeral ? (
                    <MessageRichBody
                      message={message}
                      isSelf={useBubbleSelfStyle}
                      nicknameMap={nicknameMap}
                      customEmojis={customEmojis}
                      searchQuery={searchQuery}
                    />
                  ) : message.forwardedFrom ? (
                    <span className="italic text-xs opacity-70">(Forwarded message)</span>
                  ) : null}

                  {/* Ephemeral translation block */}
                  {translation && !translationHidden && (
                    <div
                      data-testid="msg-translation-block"
                      className={cn(
                        'mt-2 pt-1.5 border-t space-y-1',
                        useBubbleSelfStyle ? 'border-primary-foreground/25' : 'border-border/70'
                      )}
                    >
                      <p
                        className={cn(
                          'text-xs italic leading-relaxed',
                          useBubbleSelfStyle ? 'text-primary-foreground/90' : 'text-foreground/90'
                        )}
                      >
                        {translation.translatedText}
                      </p>
                      <div
                        className={cn(
                          'flex items-center justify-between gap-2 text-[10px]',
                          useBubbleSelfStyle ? 'text-primary-foreground/75' : 'text-muted-foreground'
                        )}
                      >
                        <button
                          type="button"
                          onClick={() => setTranslationHidden(true)}
                          className="hover:underline text-left"
                          title="Click to hide translation"
                          data-testid="msg-hide-translation-btn"
                        >
                          Translated from {translation.detectedLang}
                        </button>
                        <button
                          type="button"
                          onClick={handleCopyTranslation}
                          aria-label="Copy translation"
                          title="Copy translation"
                          className="p-0.5 rounded hover:bg-background/20"
                          data-testid="msg-copy-translation-btn"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  )}

                    {!isChannel && !hideReadReceipts && isSelf && (
                      <div className="flex items-center gap-1 justify-end mt-0.5 text-[10px] text-muted-foreground select-none">
                        <MessageStatusIcon status={message.status} />
                      </div>
                    )}
                </div>
              </PopoverAnchor>

              <PopoverContent
                align={useBubbleSelfStyle ? 'end' : 'start'}
                className="w-52 p-1.5 rounded-xl shadow-lg"
                onOpenAutoFocus={(e) => e.preventDefault()}
              >
                <div className="space-y-0.5" role="menu">
                  {canTranslate && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleTranslate}
                      data-testid="msg-context-translate-item"
                      className="w-full flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm hover:bg-accent hover:text-accent-foreground text-left"
                    >
                      <Languages className="w-3.5 h-3.5" />
                      <span>
                        {translation && !translationHidden ? 'Hide translation' : 'Translate'}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setContextMenuOpen(false);
                      setReplyingTo(message);
                    }}
                    className="w-full flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm hover:bg-accent hover:text-accent-foreground text-left"
                  >
                    <Reply className="w-3.5 h-3.5" />
                    <span>Reply</span>
                  </button>
                  {parsedSticker && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setContextMenuOpen(false);
                        setStickerInspectOpen(true);
                      }}
                      data-testid="msg-context-sticker-inspect-item"
                      className="w-full flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm hover:bg-accent hover:text-accent-foreground text-left"
                    >
                      <Sticker className="w-3.5 h-3.5 text-primary" />
                      <span>Sticker pack &amp; options</span>
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setContextMenuOpen(false);
                      setShowForwardDialog(true);
                    }}
                    className="w-full flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm hover:bg-accent hover:text-accent-foreground text-left"
                  >
                    <Forward className="w-3.5 h-3.5" />
                    <span>Forward</span>
                  </button>
                  {message.fileKey && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={async () => {
                        setContextMenuOpen(false);
                        try {
                          const url = await getCachedMediaObjectUrl({
                            fileKey: message.fileKey!,
                            mimeType: message.mimeType,
                            isEncrypted: message.isEncrypted,
                            envelope: message.envelope,
                          });
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = message.fileKey!.split('/').pop() || 'attachment';
                          document.body.appendChild(a);
                          a.click();
                          document.body.removeChild(a);
                          setTimeout(() => URL.revokeObjectURL(url), 1000);
                        } catch {
                          // Ignore download errors
                        }
                      }}
                      className="w-full flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm hover:bg-accent hover:text-accent-foreground text-left"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download</span>
                    </button>
                  )}
                  {(message.body || message.fileKey) && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setContextMenuOpen(false);
                        void handleCopy();
                      }}
                      className="w-full flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm hover:bg-accent hover:text-accent-foreground text-left"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setContextMenuOpen(false);
                      void handleToggleStar();
                    }}
                    className="w-full flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm hover:bg-accent hover:text-accent-foreground text-left"
                  >
                    <Star className={cn('w-3.5 h-3.5', isStarred && 'fill-amber-400 text-amber-400')} />
                    <span>{isStarred ? 'Unstar' : 'Star'}</span>
                  </button>
                  {!isConversationEncrypted && contextMenuApps.length > 0 && (
                    <div className="pt-1 mt-1 border-t border-border/60">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => setAppsSubmenuOpen((prev) => !prev)}
                        className="w-full flex items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-sm hover:bg-accent hover:text-accent-foreground text-left"
                      >
                        <span className="flex items-center gap-2">
                          <Bot className="w-3.5 h-3.5 text-indigo-500" />
                          <span>Apps</span>
                        </span>
                        <ChevronRight
                          className={cn(
                            'w-3.5 h-3.5 text-muted-foreground transition-transform',
                            appsSubmenuOpen && 'rotate-90'
                          )}
                        />
                      </button>
                      {appsSubmenuOpen && (
                        <div className="pl-4 pr-1 py-1 space-y-0.5">
                          {contextMenuApps.map((cmd) => (
                            <button
                              key={`${cmd.botId}:${cmd.name}`}
                              type="button"
                              role="menuitem"
                              onClick={() => void handleTriggerContextApp(cmd)}
                              className="w-full flex items-center justify-between gap-2 rounded-md px-2 py-1 text-xs hover:bg-accent hover:text-accent-foreground text-left"
                            >
                              <span className="truncate font-medium">{cmd.name}</span>
                              <span className="text-[10px] text-muted-foreground shrink-0">
                                {cmd.botName}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  {isSelf && message.kind !== 'call_invite' && !isSticker && !isLocation && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setContextMenuOpen(false);
                        setEditingMessage(message);
                      }}
                      className="w-full flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm hover:bg-accent hover:text-accent-foreground text-left"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                  )}
                  {(isSelf || canDeleteAny) && onDelete && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setContextMenuOpen(false);
                        setShowDeleteDialog(true);
                      }}
                      className="w-full flex items-center gap-2 rounded-md px-2.5 py-1.5 text-sm text-destructive hover:bg-destructive/10 text-left"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  )}
                </div>
              </PopoverContent>
            </Popover>
          )}

          {/* Reaction pills row */}
          {!message.deleted && message.id && (
            <MessageReactions
              conversationId={message.conversationId}
              messageId={message.id}
              reactions={message.reactions}
              spaceId={spaceId}
            />
          )}

          {/* Thread summary pill */}
          {!message.deleted && message.threadSummary && onOpenThread && (
            <button
              type="button"
              onClick={() => onOpenThread(message)}
              data-testid="msg-thread-summary-pill"
              className="mt-1 inline-flex items-center gap-1.5 rounded-full border bg-card/80 hover:bg-accent px-2.5 py-0.5 text-[11px] font-medium text-primary transition-colors"
            >
              <MessageSquarePlus className="w-3 h-3" />
              <span>
                {message.threadSummary.messageCount === 1
                  ? '1 reply'
                  : message.threadSummary.messageCount > 1
                  ? `${message.threadSummary.messageCount} replies`
                  : 'Open thread'}
              </span>
              {message.threadSummary.archivedAt && (
                <span className="text-[10px] text-muted-foreground">(archived)</span>
              )}
            </button>
          )}

          {/* Retry button for failed messages */}
          {message.status === 'failed' && onRetry && (
            <button
              onClick={() => onRetry(message)}
              className="flex items-center gap-1 text-[11px] text-destructive hover:underline mt-1 mr-1"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Failed. Tap to retry</span>
            </button>
          )}
        </div>
      </div>

      {/* Delete confirmation dialog */}
      {showDeleteDialog && (
        <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Delete message?</DialogTitle>
              <DialogDescription>
                This message will be deleted for everyone in this conversation. This cannot be undone.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                variant="outline"
                onClick={() => setShowDeleteDialog(false)}
                disabled={isDeleting}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="gap-2"
              >
                {isDeleting && <Loader2 className="w-4 h-4 animate-spin" />}
                Delete
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* Forward message dialog */}
      {showForwardDialog && (
        <ForwardDialog
          open={showForwardDialog}
          onOpenChange={setShowForwardDialog}
          message={message}
        />
      )}

      {/* Report message dialog */}
      {showReportDialog && (
        <ReportDialog
          open={showReportDialog}
          onOpenChange={setShowReportDialog}
          targetType="message"
          targetId={`${message.conversationId}:${message.id}`}
          targetTitle={message.body ? message.body.slice(0, 40) : 'message'}
        />
      )}

      {parsedSticker && stickerInspectOpen && (
        <StickerInspectDialog
          open={stickerInspectOpen}
          onOpenChange={setStickerInspectOpen}
          sticker={parsedSticker}
          onSendSticker={async (sticker) => {
            if (!message.conversationId) return;
            try {
              const sent = await chatApi.sendStickerMessage(message.conversationId, sticker.id);
              queryClient.setQueryData<any>(['messages', message.conversationId], (old: any) => {
                if (!old?.pages || old.pages.length === 0) return old;
                const exists = old.pages.some((p: any) =>
                  (p.data || []).some((m: ChatMessage) => m.id === sent.id)
                );
                if (exists) return old;
                const firstPage = old.pages[0];
                return {
                  ...old,
                  pages: [
                    { ...firstPage, data: [sent, ...(firstPage.data || [])] },
                    ...old.pages.slice(1),
                  ],
                };
              });
            } catch (err: unknown) {
              toast({
                variant: 'destructive',
                title: 'Could not send sticker',
                description: err instanceof Error ? err.message : 'Action failed',
              });
            }
          }}
        />
      )}
    </>
  );
});
