'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Send,
  Loader2,
  MessageSquare,
  Pin,
  PinOff,
  ShieldAlert,
  VolumeX,
  UserPlus,
  ArrowDown,
  X,
  Heart,
  Smile,
  Clock,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { VerifiedBadge } from '@/components/social/verified-badge';
import { MentionText } from '@/components/chat/mention-text';
import { useWsClient, useWsEvent } from '@/hooks/use-ws';
import { useAuthStore } from '@/lib/auth-store';
import { liveApi, type LiveChatMessageDTO } from '@/lib/live-api';
import { chatApi } from '@/lib/chat-api';
import { toast } from '@/components/ui/use-toast';
import { cn, normalizeStorageUrl } from '@/lib/utils';

export interface LiveChatProps {
  streamId: string;
  hostId: string;
  disabled?: boolean;
  isHost?: boolean;
  isMuted?: boolean;
  pinnedMessage?: LiveChatMessageDTO | null;
  onPinMessage?: (msg: LiveChatMessageDTO | null) => void;
  onQuickHeart?: () => void;
  onBanned?: () => void;
  className?: string;
}

interface LiveSystemNotice {
  id: string;
  kind: 'follow' | 'hearts';
  text: string;
  count?: number;
}

const REACTION_CODEPOINTS = [0x1f44f, 0x1f525, 0x2764, 0x1f602, 0x1f389, 0x1f64c];

export function LiveChat({
  streamId,
  hostId,
  disabled = false,
  isHost = false,
  isMuted = false,
  pinnedMessage: controlledPinnedMessage,
  onPinMessage,
  onQuickHeart,
  onBanned,
  className,
}: LiveChatProps) {
  const { sendLiveChat } = useWsClient();
  const currentUserId = useAuthStore((s) => s.user?.userId ?? '');
  const [messages, setMessages] = useState<LiveChatMessageDTO[]>([]);
  const [systemNotices, setSystemNotices] = useState<LiveSystemNotice[]>([]);
  const [localPinnedMessage, setLocalPinnedMessage] = useState<LiveChatMessageDTO | null>(null);
  const [mutedUserIds, setMutedUserIds] = useState<Set<string>>(new Set());
  const [selfMuted, setSelfMuted] = useState(isMuted);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [throttleSeconds, setThrottleSeconds] = useState(0);
  const [isAtBottom, setIsAtBottom] = useState(true);
  const [hasUnreadBelow, setHasUnreadBelow] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const heartAggCountRef = useRef(0);
  const heartAggTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setSelfMuted(isMuted);
  }, [isMuted]);

  const activePinned =
    controlledPinnedMessage !== undefined ? controlledPinnedMessage : localPinnedMessage;

  const setPinned = (msg: LiveChatMessageDTO | null) => {
    if (onPinMessage) {
      onPinMessage(msg);
    } else {
      setLocalPinnedMessage(msg);
    }
  };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    liveApi
      .listChat(streamId, { limit: 50 })
      .then((res) => {
        if (!cancelled) {
          setMessages(res.messages);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [streamId]);

  useWsEvent('live.chat', (raw: unknown) => {
    const p = (raw as { payload?: any })?.payload ?? (raw as any);
    if (!p || p.streamId !== streamId) return;

    const msgId = String(p.id || `${p.userId}-${p.at}-${p.body}`);
    const nextMsg: LiveChatMessageDTO = {
      id: msgId,
      streamId: p.streamId,
      userId: p.userId,
      body: p.body,
      createdAt: p.at || p.createdAt || new Date().toISOString(),
      username: p.username || 'viewer',
      name: p.name ?? null,
      avatarUrl: p.avatarUrl ? normalizeStorageUrl(p.avatarUrl) : null,
      verified: Boolean(p.verified),
    };

    setMessages((prev) => {
      if (mutedUserIds.has(nextMsg.userId)) return prev;
      if (prev.some((m) => m.id === nextMsg.id)) return prev;
      return [...prev.slice(-199), nextMsg];
    });
  });

  useWsEvent('live.new_follower', (raw: unknown) => {
    const p = (raw as { payload?: any })?.payload ?? (raw as any);
    if (!p || p.streamId !== streamId) return;
    const noticeId = `follow-${p.userId}-${p.at || Date.now()}`;
    setSystemNotices((prev) => {
      if (prev.some((n) => n.id === noticeId)) return prev;
      return [
        ...prev.slice(-19),
        { id: noticeId, kind: 'follow', text: `@${p.username || 'viewer'} followed` },
      ];
    });
  });

  useWsEvent('live.heart', (raw: unknown) => {
    const p = (raw as { payload?: any })?.payload ?? (raw as any);
    if (!p || p.streamId !== streamId) return;
    heartAggCountRef.current += Math.max(1, Number(p.count) || 1);
    if (!heartAggTimerRef.current) {
      heartAggTimerRef.current = setTimeout(() => {
        const count = heartAggCountRef.current;
        heartAggCountRef.current = 0;
        heartAggTimerRef.current = null;
        if (count >= 3) {
          setSystemNotices((prev) => {
            const last = prev[prev.length - 1];
            if (last?.kind === 'hearts') {
              const total = (last.count || 0) + count;
              return [
                ...prev.slice(-9, -1),
                {
                  ...last,
                  count: total,
                  text: `Viewers sent ${total.toLocaleString()} hearts`,
                },
              ];
            }
            return [
              ...prev.slice(-9),
              {
                id: `hearts-${Date.now()}`,
                kind: 'hearts',
                count,
                text: `Viewers sent ${count.toLocaleString()} hearts`,
              },
            ];
          });
        }
      }, 2200);
    }
  });

  useWsEvent('live.moderation', (raw: unknown) => {
    const p = (raw as { payload?: any })?.payload ?? (raw as any);
    if (!p || p.streamId !== streamId || !currentUserId || p.targetUserId !== currentUserId) {
      return;
    }
    if (p.action === 'muted') {
      setSelfMuted(true);
      toast({
        variant: 'destructive',
        title: 'You are muted in this stream',
        description: 'You can keep watching, but chat messages are disabled.',
      });
    } else if (p.action === 'unmuted') {
      setSelfMuted(false);
    } else if (p.action === 'banned') {
      setSelfMuted(true);
      onBanned?.();
    }
  });

  useEffect(() => {
    if (throttleSeconds <= 0) return;
    const t = setInterval(() => {
      setThrottleSeconds((s) => (s <= 1 ? 0 : s - 1));
    }, 1000);
    return () => clearInterval(t);
  }, [throttleSeconds]);

  useEffect(() => {
    return () => {
      if (heartAggTimerRef.current) clearTimeout(heartAggTimerRef.current);
    };
  }, []);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 64;
    setIsAtBottom(nearBottom);
    if (nearBottom) setHasUnreadBelow(false);
  };

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (isAtBottom) {
      el.scrollTop = el.scrollHeight;
      setHasUnreadBelow(false);
    } else if (messages.length > 0) {
      setHasUnreadBelow(true);
    }
  }, [messages.length, systemNotices.length, isAtBottom]);

  const scrollToBottom = () => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    setIsAtBottom(true);
    setHasUnreadBelow(false);
  };

  const handleMuteUser = async (
    userId: string,
    username: string,
    durationMinutes: number | null
  ) => {
    const until = durationMinutes ? new Date(Date.now() + durationMinutes * 60_000).toISOString() : null;
    try {
      await chatApi.muteUser(userId, { messages: true, calls: false, until });
      setMutedUserIds((prev) => new Set(prev).add(userId));
      setMessages((prev) => prev.filter((m) => m.userId !== userId));
      toast({
        title: `@${username} muted`,
        description: durationMinutes
          ? `Muted in chat for ${durationMinutes >= 60 ? '1 hour' : `${durationMinutes} min`}.`
          : 'Muted for the rest of this stream.',
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Mute failed',
        description: err instanceof Error ? err.message : 'Unable to mute user',
      });
    }
  };

  const handleBanUser = async (userId: string, username: string) => {
    try {
      await chatApi.blockUser(userId);
      setMutedUserIds((prev) => new Set(prev).add(userId));
      setMessages((prev) => prev.filter((m) => m.userId !== userId));
      toast({ title: `@${username} banned from stream` });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Ban failed',
        description: err instanceof Error ? err.message : 'Unable to ban user',
      });
    }
  };

  const inputBlocked = disabled || selfMuted || throttleSeconds > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || sending || inputBlocked) return;

    setSending(true);
    setText('');
    try {
      try {
        await sendLiveChat(streamId, trimmed);
      } catch {
        const sent = await liveApi.postChat(streamId, trimmed);
        setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
      }
    } catch (err) {
      setText(trimmed);
      const errMsg = err instanceof Error ? err.message : 'Unable to send chat message';
      if (/rate|limit|429|many requests/i.test(errMsg)) {
        setThrottleSeconds(3);
      } else if (/muted/i.test(errMsg)) {
        setSelfMuted(true);
      }
      toast({
        variant: 'destructive',
        title: 'Message failed',
        description: errMsg,
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      data-testid="live-chat-panel"
      className={cn(
        'flex flex-col h-full border border-border/70 rounded-2xl bg-card/95 backdrop-blur shadow-sm overflow-hidden',
        className
      )}
    >
      <div className="px-4 py-3 border-b border-border/70 flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground bg-muted/20">
        <div className="flex items-center gap-2 text-foreground">
          <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
          <MessageSquare className="w-3.5 h-3.5 text-muted-foreground" />
          <span>Live Chat</span>
        </div>
        <span
          className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium normal-case tracking-normal text-muted-foreground"
          data-testid="live-chat-rate-limit"
        >
          30 msgs/min
        </span>
      </div>

      {activePinned && (
        <div
          className="px-3 py-2 border-b bg-amber-500/10 flex items-start justify-between gap-2 text-xs"
          data-testid="live-pinned-message"
        >
          <div className="min-w-0 flex-1 flex items-start gap-1.5">
            <Pin className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <span className="font-semibold text-amber-600 dark:text-amber-300 mr-1.5">
                @{activePinned.username}
              </span>
              <span className="break-words text-foreground/90">{activePinned.body}</span>
            </div>
          </div>
          {isHost && (
            <button
              type="button"
              onClick={() => setPinned(null)}
              className="text-muted-foreground hover:text-foreground shrink-0"
              aria-label="Unpin message"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      <div className="relative flex-1 min-h-[240px] flex flex-col overflow-hidden">
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="flex-1 overflow-y-auto px-3 py-2.5 space-y-1.5"
        >
          {systemNotices.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pb-1">
              {systemNotices.slice(-3).map((notice) => (
                <div
                  key={notice.id}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium border',
                    notice.kind === 'hearts'
                      ? 'bg-rose-500/10 border-rose-500/20 text-rose-500 dark:text-rose-300'
                      : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-600 dark:text-emerald-300'
                  )}
                  data-testid={notice.kind === 'hearts' ? 'live-heart-notice' : 'live-follower-notice'}
                >
                  {notice.kind === 'hearts' ? (
                    <Heart className="w-3 h-3 shrink-0 fill-current" />
                  ) : (
                    <UserPlus className="w-3 h-3 shrink-0" />
                  )}
                  <span>{notice.text}</span>
                </div>
              ))}
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center h-full text-xs text-muted-foreground gap-1.5">
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading chat...
            </div>
          ) : messages.length === 0 ? (
            <div className="flex items-center justify-center h-full text-center text-xs text-muted-foreground px-4">
              Say hello in the live chat! Supports @mentions.
            </div>
          ) : (
            messages
              .filter((m) => !mutedUserIds.has(m.userId))
              .map((msg) => {
                const msgIsHost = msg.userId === hostId;
                const isPinned = activePinned?.id === msg.id;
                return (
                  <div
                    key={msg.id}
                    className={cn(
                      'flex items-start gap-2.5 text-xs group rounded-lg px-2 py-1.5 transition-colors hover:bg-muted/40',
                      isPinned && 'bg-amber-500/5 border border-amber-500/20'
                    )}
                  >
                    <Avatar className="w-6 h-6 shrink-0 mt-0.5">
                      <AvatarImage src={msg.avatarUrl || undefined} alt={msg.username} />
                      <AvatarFallback className="text-[10px]">
                        {(msg.username || 'U').slice(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0 flex-1 break-words leading-relaxed">
                      {isHost && !msgIsHost ? (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button
                              type="button"
                              className="inline-flex items-center gap-1 font-semibold mr-1.5 hover:underline text-left"
                              data-testid={`live-chat-mod-${msg.username}`}
                            >
                              <span>@{msg.username}</span>
                              {msg.verified && <VerifiedBadge size="sm" />}
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="start" className="w-44">
                            <DropdownMenuItem
                              onClick={() => setPinned(isPinned ? null : msg)}
                              className="gap-2 text-xs"
                            >
                              {isPinned ? (
                                <>
                                  <PinOff className="w-3.5 h-3.5" />
                                  Unpin message
                                </>
                              ) : (
                                <>
                                  <Pin className="w-3.5 h-3.5" />
                                  Pin message
                                </>
                              )}
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onClick={() => handleMuteUser(msg.userId, msg.username, 10)}
                              className="gap-2 text-xs"
                            >
                              <Clock className="w-3.5 h-3.5" />
                              Mute 10 min
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => handleMuteUser(msg.userId, msg.username, 60)}
                              className="gap-2 text-xs"
                            >
                              <Clock className="w-3.5 h-3.5" />
                              Mute 1 hour
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => handleMuteUser(msg.userId, msg.username, null)}
                              className="gap-2 text-xs"
                            >
                              <VolumeX className="w-3.5 h-3.5" />
                              Mute rest of stream
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => handleBanUser(msg.userId, msg.username)}
                              className="gap-2 text-xs text-destructive focus:text-destructive"
                            >
                              <ShieldAlert className="w-3.5 h-3.5" />
                              Ban from stream
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-semibold mr-1.5">
                          <span className={msgIsHost ? 'text-amber-500' : undefined}>
                            @{msg.username}
                          </span>
                          {msg.verified && <VerifiedBadge size="sm" />}
                          {msgIsHost && (
                            <span className="rounded bg-amber-500/15 text-amber-600 dark:text-amber-300 px-1 py-0.2 text-[9px] font-bold uppercase">
                              Host
                            </span>
                          )}
                        </span>
                      )}
                      {isHost && msgIsHost && (
                        <button
                          type="button"
                          onClick={() => setPinned(isPinned ? null : msg)}
                          className="ml-1 inline-flex items-center text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity"
                          aria-label={isPinned ? 'Unpin message' : 'Pin message'}
                        >
                          <Pin className="w-3 h-3" />
                        </button>
                      )}
                      <span className="text-foreground/90">
                        <MentionText body={msg.body} />
                      </span>
                    </div>
                  </div>
                );
              })
          )}
        </div>

        {hasUnreadBelow && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={scrollToBottom}
            className="absolute bottom-2 left-1/2 -translate-x-1/2 h-7 rounded-full shadow-md text-[11px] gap-1 px-3"
          >
            <ArrowDown className="w-3 h-3" />
            New messages
          </Button>
        )}
      </div>

      {selfMuted && (
        <div
          data-testid="live-muted-banner"
          className="px-3 py-1.5 border-t bg-amber-500/10 text-amber-600 dark:text-amber-300 text-[11px] font-medium flex items-center gap-1.5"
        >
          <VolumeX className="w-3.5 h-3.5 shrink-0" />
          <span>You are muted in this stream</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="p-2.5 border-t space-y-1 bg-muted/30">
        <div className="flex items-center gap-1.5">
          {!disabled && !selfMuted && (
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground"
                  aria-label="Open reactions"
                  data-testid="live-chat-emoji-btn"
                >
                  <Smile className="w-4 h-4" />
                </Button>
              </PopoverTrigger>
              <PopoverContent side="top" align="start" className="w-auto p-1.5 flex items-center gap-1">
                {REACTION_CODEPOINTS.map((cp) => {
                  const sym = String.fromCodePoint(cp);
                  return (
                    <button
                      key={cp}
                      type="button"
                      onClick={() => setText((prev) => `${prev}${sym}`.slice(0, 200))}
                      className="h-8 w-8 rounded hover:bg-muted text-base flex items-center justify-center"
                    >
                      {sym}
                    </button>
                  );
                })}
              </PopoverContent>
            </Popover>
          )}

          <Input
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={200}
            disabled={inputBlocked || sending}
            placeholder={
              selfMuted
                ? 'You are muted in chat'
                : throttleSeconds > 0
                ? `Wait ${throttleSeconds}s...`
                : disabled
                ? 'Chat disabled'
                : 'Say something nice...'
            }
            className="h-9 rounded-full px-3.5 text-xs bg-background/80"
            data-testid="live-chat-input"
          />

          {onQuickHeart && !disabled && (
            <Button
              type="button"
              size="icon"
              variant="outline"
              onClick={onQuickHeart}
              className="h-8 w-8 shrink-0 text-rose-500 border-rose-500/30 hover:bg-rose-500/10"
              aria-label="Send heart"
              data-testid="live-chat-quick-heart-btn"
            >
              <Heart className="w-3.5 h-3.5 fill-rose-500" />
            </Button>
          )}

          {text.trim().length > 0 && (
            <Button
              type="submit"
              size="icon"
              className="h-8 w-8 shrink-0"
              disabled={inputBlocked || sending}
              aria-label="Send live chat message"
              data-testid="live-chat-send-btn"
            >
              {sending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
            </Button>
          )}
        </div>

        <div className="flex items-center justify-between text-[10px] text-muted-foreground px-1">
          <span>{throttleSeconds > 0 ? `Wait ${throttleSeconds}s` : 'Press Enter to send'}</span>
          <span className="tabular-nums">{text.length}/200</span>
        </div>
      </form>
    </div>
  );
}
