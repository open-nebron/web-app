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
import { VerifiedBadge } from '@/components/social/verified-badge';
import { MentionText } from '@/components/chat/mention-text';
import { useWsClient, useWsEvent } from '@/hooks/use-ws';
import { liveApi, type LiveChatMessageDTO } from '@/lib/live-api';
import { chatApi } from '@/lib/chat-api';
import { toast } from '@/components/ui/use-toast';
import { cn, normalizeStorageUrl } from '@/lib/utils';

export interface LiveChatProps {
  streamId: string;
  hostId: string;
  disabled?: boolean;
  isHost?: boolean;
  pinnedMessage?: LiveChatMessageDTO | null;
  onPinMessage?: (msg: LiveChatMessageDTO | null) => void;
  className?: string;
}

interface LiveSystemNotice {
  id: string;
  username: string;
  at: string;
}

export function LiveChat({
  streamId,
  hostId,
  disabled = false,
  isHost = false,
  pinnedMessage: controlledPinnedMessage,
  onPinMessage,
  className,
}: LiveChatProps) {
  const { sendLiveChat } = useWsClient();
  const [messages, setMessages] = useState<LiveChatMessageDTO[]>([]);
  const [systemNotices, setSystemNotices] = useState<LiveSystemNotice[]>([]);
  const [localPinnedMessage, setLocalPinnedMessage] = useState<LiveChatMessageDTO | null>(null);
  const [mutedUserIds, setMutedUserIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [isAtBottom, setIsAtBottom] = useState(true);
  const [hasUnreadBelow, setHasUnreadBelow] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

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
      return [...prev.slice(-19), { id: noticeId, username: p.username || 'viewer', at: p.at }];
    });
  });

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

  const handleMuteUser = async (userId: string, username: string) => {
    try {
      await chatApi.muteUser(userId, { messages: true, calls: false });
      setMutedUserIds((prev) => new Set(prev).add(userId));
      setMessages((prev) => prev.filter((m) => m.userId !== userId));
      toast({ title: `@${username} muted`, description: 'Messages hidden from this stream.' });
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || sending || disabled) return;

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
      toast({
        variant: 'destructive',
        title: 'Message failed',
        description: err instanceof Error ? err.message : 'Unable to send chat message',
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      data-testid="live-chat-panel"
      className={cn('flex flex-col h-full border rounded-xl bg-card overflow-hidden', className)}
    >
      <div className="px-3.5 py-2.5 border-b flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-3.5 h-3.5" />
          <span>Live Chat</span>
        </div>
        <span
          className="text-[10px] font-medium normal-case tracking-normal text-muted-foreground/80"
          data-testid="live-chat-rate-limit"
        >
          Rate limit: 30/min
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
          className="flex-1 overflow-y-auto p-3 space-y-2.5"
        >
          {systemNotices.map((notice) => (
            <div
              key={notice.id}
              className="flex items-center gap-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1.5 text-[11px] text-emerald-600 dark:text-emerald-300"
              data-testid="live-follower-notice"
            >
              <UserPlus className="w-3.5 h-3.5 shrink-0" />
              <span className="font-semibold">@{notice.username}</span>
              <span>followed</span>
            </div>
          ))}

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
                  <div key={msg.id} className="flex items-start gap-2 text-xs group">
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
                              onClick={() => handleMuteUser(msg.userId, msg.username)}
                              className="gap-2 text-xs"
                            >
                              <VolumeX className="w-3.5 h-3.5" />
                              Mute user
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => handleBanUser(msg.userId, msg.username)}
                              className="gap-2 text-xs text-destructive focus:text-destructive"
                            >
                              <ShieldAlert className="w-3.5 h-3.5" />
                              Ban user
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-semibold mr-1.5">
                          <span>@{msg.username}</span>
                          {msg.verified && <VerifiedBadge size="sm" />}
                          {msgIsHost && (
                            <span className="rounded bg-red-600/15 text-red-600 px-1 py-0.2 text-[9px] font-bold uppercase">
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

      <form onSubmit={handleSubmit} className="p-2.5 border-t flex items-center gap-2 bg-muted/30">
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={200}
          disabled={disabled || sending}
          placeholder={disabled ? 'Chat disabled' : 'Send a message (max 200)...'}
          className="h-8 text-xs"
          data-testid="live-chat-input"
        />
        <Button
          type="submit"
          size="icon"
          className="h-8 w-8 shrink-0"
          disabled={disabled || sending || !text.trim()}
          aria-label="Send live chat message"
          data-testid="live-chat-send-btn"
        >
          {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
        </Button>
      </form>
    </div>
  );
}
