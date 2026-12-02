'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Send, Loader2, MessageSquare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { VerifiedBadge } from '@/components/social/verified-badge';
import { MentionText } from '@/components/chat/mention-text';
import { useWsClient, useWsEvent } from '@/hooks/use-ws';
import { liveApi, type LiveChatMessageDTO } from '@/lib/live-api';
import { toast } from '@/components/ui/use-toast';
import { cn, normalizeStorageUrl } from '@/lib/utils';

interface LiveChatProps {
  streamId: string;
  hostId: string;
  disabled?: boolean;
  className?: string;
}

export function LiveChat({ streamId, hostId, disabled = false, className }: LiveChatProps) {
  const { sendLiveChat } = useWsClient();
  const [messages, setMessages] = useState<LiveChatMessageDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);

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
      if (prev.some((m) => m.id === nextMsg.id)) return prev;
      return [...prev.slice(-199), nextMsg];
    });
  });

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length]);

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
      <div className="px-3.5 py-2.5 border-b flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        <MessageSquare className="w-3.5 h-3.5" />
        <span>Live Chat</span>
      </div>

      <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-2.5 min-h-[240px]">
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
          messages.map((msg) => {
            const isHost = msg.userId === hostId;
            return (
              <div key={msg.id} className="flex items-start gap-2 text-xs">
                <Avatar className="w-6 h-6 shrink-0 mt-0.5">
                  <AvatarImage src={msg.avatarUrl || undefined} alt={msg.username} />
                  <AvatarFallback className="text-[10px]">
                    {(msg.username || 'U').slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1 break-words leading-relaxed">
                  <span className="inline-flex items-center gap-1 font-semibold mr-1.5">
                    <span>@{msg.username}</span>
                    {msg.verified && <VerifiedBadge size="sm" />}
                    {isHost && (
                      <span className="rounded bg-red-600/15 text-red-600 px-1 py-0.2 text-[9px] font-bold uppercase">
                        Host
                      </span>
                    )}
                  </span>
                  <span className="text-foreground/90">
                    <MentionText body={msg.body} />
                  </span>
                </div>
              </div>
            );
          })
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
