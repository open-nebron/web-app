'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import TextareaAutosize from 'react-textarea-autosize';
import { motion, useReducedMotion } from 'framer-motion';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Send, Paperclip, Pencil, X, Reply, Clock, SmilePlus, Sticker, MapPin, Navigation, Link2, Terminal } from 'lucide-react';
import {
  listChannelCommands,
  sendBotInteraction,
  type BotCommandItem,
} from '@/lib/bot-interactions-api';
import { Button } from '@/components/ui/button';
import { EmojiPicker } from './emoji-picker';
import { StickerPicker } from '@/components/stickers/sticker-picker';
import { LocationPicker } from '@/components/location/location-picker';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useChatStore, readPersistedChatDraft } from '@/lib/chat-store';
import { useStartTyping } from '@/hooks/use-typing';
import { chatApi } from '@/lib/chat-api';
import { extractFirstUrl } from '@/lib/chat-markdown';
import type { ChatMessage, PublicUser } from '@/lib/chat-types';
import type { StickerItem } from '@/lib/stickers-api';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { VerifiedBadge } from '@/components/social/verified-badge';
import { toast } from '@/components/ui/use-toast';
import { triggerHaptic } from '@/lib/haptics';
import { useSpacesStore } from '@/lib/spaces-store';
import { cn } from '@/lib/utils';
import type { PeerKeySummary } from '@/lib/crypto/peer-keys';
import {
  ComposerEncryptionLock,
  ComposerEncryptionWarning,
} from './composer-encryption-status';

interface MessageComposerProps {
  conversationId: string;
  onSend: (text: string, replyToId?: string) => void;
  onSendSticker?: (sticker: StickerItem, replyToId?: string) => Promise<void> | void;
  spaceId?: string | null;
  disabled?: boolean;
  placeholder?: string;
  slowModeSeconds?: number;
  cooldownSeconds?: number;
  customEmojis?: Array<{ id?: string; name: string; imageUrl: string }>;
  isEncrypted?: boolean;
  conversationKind?: 'direct' | 'group' | 'channel';
  peerName?: string | null;
  keySummary?: PeerKeySummary | null;
  isCheckingKeys?: boolean;
}

export function MessageComposer({
  conversationId,
  onSend,
  onSendSticker,
  spaceId,
  disabled = false,
  placeholder,
  slowModeSeconds = 0,
  cooldownSeconds = 0,
  customEmojis,
  isEncrypted = false,
  conversationKind = 'direct',
  peerName,
  keySummary,
  isCheckingKeys = false,
}: MessageComposerProps) {
  const queryClient = useQueryClient();
  const prefersReducedMotion = useReducedMotion();
  const { drafts, setDraft, clearDraft, editingMessage, clearEditingMessage, replyingTo, clearReplyingTo } = useChatStore();
  const dockEdge = useSpacesStore((s) => s.dockEdge);
  const initialDraft = drafts[conversationId] || '';
  const [text, setText] = useState(initialDraft);
  const [dismissedPreviewUrl, setDismissedPreviewUrl] = useState<string | null>(null);
  const [stickerPickerOpen, setStickerPickerOpen] = useState(false);
  const [pendingSticker, setPendingSticker] = useState<StickerItem | null>(null);
  const [sendingSticker, setSendingSticker] = useState(false);
  const [locationPickerOpen, setLocationPickerOpen] = useState(false);
  const [locationShareMode, setLocationShareMode] = useState<'static' | 'live'>('static');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const [mentionQuery, setMentionQuery] = useState<{ start: number; end: number; query: string } | null>(null);
  const [mentionResults, setMentionResults] = useState<PublicUser[]>([]);
  const [mentionIndex, setMentionIndex] = useState(0);

  const isEditing = Boolean(editingMessage && editingMessage.conversationId === conversationId);

  const [selectedSlashCmd, setSelectedSlashCmd] = useState<BotCommandItem | null>(null);
  const [slashOptionValues, setSlashOptionValues] = useState<Record<string, string>>({});
  const [slashIndex, setSlashIndex] = useState(0);
  const [sendingCommand, setSendingCommand] = useState(false);

  const slashPrefix = useMemo(() => {
    if (isEditing || selectedSlashCmd || !text.startsWith('/')) return null;
    const raw = text.slice(1);
    if (/\s/.test(raw)) return null;
    return raw.toLowerCase();
  }, [text, isEditing, selectedSlashCmd]);

  const commandsQuery = useQuery({
    queryKey: ['channel-commands', conversationId],
    queryFn: () => listChannelCommands(conversationId),
    enabled: Boolean(conversationId && !isEncrypted),
    staleTime: 30_000,
  });

  const matchingSlashCommands = useMemo(() => {
    if (slashPrefix === null) return [];
    const list = commandsQuery.data ?? [];
    return list.filter(
      (c) =>
        (c.type ?? 'slash') === 'slash' &&
        (c.name.toLowerCase().includes(slashPrefix) ||
          c.description.toLowerCase().includes(slashPrefix))
    );
  }, [slashPrefix, commandsQuery.data]);

  const { reportTyping, stopTypingImmediately } = useStartTyping(conversationId);

  // Sync persisted draft or editing message when conversationId or editingMessage changes
  useEffect(() => {
    if (editingMessage && editingMessage.conversationId === conversationId) {
      setText(editingMessage.body || '');
      setTimeout(() => {
        textareaRef.current?.focus();
      }, 0);
    } else {
      const storeDraft = drafts[conversationId];
      const persisted = storeDraft !== undefined ? storeDraft : readPersistedChatDraft(conversationId);
      setText(persisted || '');
      if (storeDraft === undefined && persisted) {
        setDraft(conversationId, persisted);
      }
    }
  }, [conversationId, drafts, editingMessage, setDraft]);

  const detectedUrl = useMemo(() => extractFirstUrl(text), [text]);
  const showUrlPreview = Boolean(detectedUrl && detectedUrl !== dismissedPreviewUrl);
  const canSendNow =
    Boolean(selectedSlashCmd || text.trim() || (pendingSticker && !isEditing)) &&
    !disabled &&
    !(cooldownSeconds > 0 && !isEditing) &&
    !sendingSticker &&
    !sendingCommand;

  // Focus textarea when replyingTo changes
  useEffect(() => {
    if (replyingTo) {
      textareaRef.current?.focus();
    }
  }, [replyingTo]);

  const updateMentionTrigger = (val: string, cursorPos: number | null) => {
    if (cursorPos === null) {
      setMentionQuery(null);
      return;
    }
    const before = val.slice(0, cursorPos);
    const match = before.match(/(?:^|\s)@([a-z0-9_]{0,20})$/i);
    if (!match) {
      setMentionQuery(null);
      return;
    }
    const fragment = match[1] ?? '';
    const atIndex = before.lastIndexOf('@');
    if (atIndex >= 0) {
      setMentionQuery({ start: atIndex, end: cursorPos, query: fragment });
      setMentionIndex(0);
    } else {
      setMentionQuery(null);
    }
  };

  useEffect(() => {
    if (!mentionQuery || mentionQuery.query.length === 0) {
      setMentionResults([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const users = await chatApi.searchUsers(mentionQuery.query, 5);
        if (!cancelled) {
          setMentionResults(users.slice(0, 5));
          setMentionIndex(0);
        }
      } catch {
        if (!cancelled) setMentionResults([]);
      }
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [mentionQuery]);

  const insertMention = (user: PublicUser) => {
    if (!mentionQuery) return;
    const prefix = text.slice(0, mentionQuery.start);
    const suffix = text.slice(mentionQuery.end);
    const insertion = `@${user.username} `;
    const nextText = `${prefix}${insertion}${suffix}`;
    setText(nextText);
    if (!isEditing) {
      setDraft(conversationId, nextText);
    }
    setMentionQuery(null);
    setMentionResults([]);
    const nextCursor = prefix.length + insertion.length;
    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        textareaRef.current.setSelectionRange(nextCursor, nextCursor);
      }
    }, 0);
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setText(val);
    updateMentionTrigger(val, e.target.selectionStart);
    if (!isEditing) {
      setDraft(conversationId, val);
      reportTyping();
    }
  };

  const handleCancelEdit = () => {
    clearEditingMessage();
    setText(drafts[conversationId] || '');
  };

  const handleSendSticker = async () => {
    if (!pendingSticker || disabled || (cooldownSeconds > 0 && !isEditing) || sendingSticker) return;
    const stickerToSend = pendingSticker;
    const replyTargetId = !isEditing ? replyingTo?.id : undefined;
    setSendingSticker(true);
    try {
      if (onSendSticker) {
        await onSendSticker(stickerToSend, replyTargetId);
      } else {
        const sentMsg = await chatApi.sendStickerMessage(conversationId, stickerToSend.id, replyTargetId);
        queryClient.setQueryData<any>(['messages', conversationId], (old: any) => {
          if (!old?.pages || old.pages.length === 0) {
            return {
              pages: [{ data: [sentMsg], hasMore: false }],
              pageParams: [undefined],
            };
          }
          const exists = old.pages.some((p: any) =>
            (p.data || []).some((m: ChatMessage) => m.id === sentMsg.id)
          );
          if (exists) return old;
          const firstPage = old.pages[0];
          return {
            ...old,
            pages: [
              { ...firstPage, data: [sentMsg, ...(firstPage.data || [])] },
              ...old.pages.slice(1),
            ],
          };
        });
      }
      setPendingSticker(null);
      if (replyTargetId) clearReplyingTo();
      stopTypingImmediately();
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Could not send sticker',
        description: err instanceof Error ? err.message : 'Failed to send sticker',
      });
    } finally {
      setSendingSticker(false);
    }
  };

  const handleSend = async () => {
    if (disabled || (cooldownSeconds > 0 && !isEditing)) return;
    triggerHaptic('light');
    if (selectedSlashCmd && !isEditing) {
      for (const opt of selectedSlashCmd.options || []) {
        if (opt.required && !(slashOptionValues[opt.name] || '').trim()) {
          toast({
            variant: 'destructive',
            title: 'Missing command option',
            description: `Option "${opt.name}" is required`,
          });
          return;
        }
      }
      const coercedOptions: Record<string, unknown> = {};
      for (const opt of selectedSlashCmd.options || []) {
        const rawVal = (slashOptionValues[opt.name] ?? '').trim();
        if (!rawVal) continue;
        if (opt.type === 'integer') {
          const parsedInt = Number.parseInt(rawVal, 10);
          if (Number.isNaN(parsedInt)) {
            toast({
              variant: 'destructive',
              title: 'Invalid integer',
              description: `Option "${opt.name}" expects an integer`,
            });
            return;
          }
          coercedOptions[opt.name] = parsedInt;
        } else if (opt.type === 'boolean') {
          coercedOptions[opt.name] = rawVal === 'true';
        } else {
          coercedOptions[opt.name] = rawVal;
        }
      }
      setSendingCommand(true);
      try {
        await sendBotInteraction({
          type: 'command',
          botId: selectedSlashCmd.botId,
          conversationId,
          commandName: selectedSlashCmd.name,
          options: coercedOptions,
        });
        setSelectedSlashCmd(null);
        setSlashOptionValues({});
        setText('');
        clearDraft(conversationId);
        stopTypingImmediately();
      } catch (err: any) {
        toast({
          variant: 'destructive',
          title: 'Slash command failed',
          description: err?.message || 'Could not dispatch slash command',
        });
      } finally {
        setSendingCommand(false);
      }
      return;
    }
    if (pendingSticker && !text.trim() && !isEditing) {
      await handleSendSticker();
      return;
    }
    if (!text.trim()) return;
    const bodyToSend = text.trim();

    if (isEditing && editingMessage) {
      const msgId = editingMessage.id;
      clearEditingMessage();
      setText('');
      clearDraft(conversationId);
      stopTypingImmediately();

      try {
        await chatApi.editMessage(conversationId, msgId, bodyToSend);
      } catch (err: unknown) {
        toast({
          variant: 'destructive',
          title: 'Could not edit message',
          description: err instanceof Error ? err.message : 'Failed to edit message',
        });
      }
      return;
    }

    const replyTargetId = replyingTo?.id;
    clearReplyingTo();
    setText('');
    setDismissedPreviewUrl(null);
    clearDraft(conversationId);
    stopTypingImmediately();
    onSend(bodyToSend, replyTargetId);

    // Keep focus
    setTimeout(() => {
      textareaRef.current?.focus();
    }, 0);
  };

  const selectSlashCommand = (cmd: BotCommandItem) => {
    setSelectedSlashCmd(cmd);
    setSlashOptionValues({});
    setText(`/${cmd.name} `);
    setTimeout(() => {
      textareaRef.current?.focus();
    }, 0);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (slashPrefix !== null && matchingSlashCommands.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashIndex((prev) => (prev + 1) % matchingSlashCommands.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashIndex((prev) => (prev - 1 + matchingSlashCommands.length) % matchingSlashCommands.length);
        return;
      }
      if (e.key === 'Tab' || e.key === 'Enter') {
        e.preventDefault();
        const chosen = matchingSlashCommands[slashIndex] || matchingSlashCommands[0];
        if (chosen) selectSlashCommand(chosen);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setText('');
        return;
      }
    }

    if (mentionQuery && mentionResults.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setMentionIndex((prev) => (prev + 1) % mentionResults.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setMentionIndex((prev) => (prev - 1 + mentionResults.length) % mentionResults.length);
        return;
      }
      if (e.key === 'Tab' || e.key === 'Enter') {
        e.preventDefault();
        const chosen = mentionResults[mentionIndex] || mentionResults[0];
        if (chosen) insertMention(chosen);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setMentionQuery(null);
        setMentionResults([]);
        return;
      }
    }

    if (e.key === 'Escape') {
      if (mentionQuery) {
        e.preventDefault();
        setMentionQuery(null);
        setMentionResults([]);
        return;
      }
      if (isEditing) {
        e.preventDefault();
        handleCancelEdit();
        return;
      }
      if (replyingTo) {
        e.preventDefault();
        clearReplyingTo();
        return;
      }
    }

    // Enter without Shift sends
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div
      className={cn(
        'relative border-t transition-colors',
        conversationKind === 'channel'
          ? 'px-4 py-3 bg-zinc-50/90 dark:bg-zinc-950/60 border-border/80 dark:border-zinc-800'
          : 'p-3 bg-background',
        dockEdge === 'bottom' && 'md:pb-7'
      )}
    >
      {conversationKind !== 'channel' && (
        <ComposerEncryptionWarning
          conversationId={conversationId}
          conversationKind={conversationKind}
          peerName={peerName}
          keySummary={keySummary}
          isLoading={isCheckingKeys}
        />
      )}
      {slashPrefix !== null && matchingSlashCommands.length > 0 && (
        <div
          className="absolute bottom-full left-3 right-3 mb-1.5 z-30 bg-popover border rounded-xl shadow-lg overflow-hidden max-w-md"
          role="listbox"
          aria-label="Slash command suggestions"
        >
          {matchingSlashCommands.map((cmd, idx) => (
            <button
              key={cmd.id}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                selectSlashCommand(cmd);
              }}
              className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 text-left text-sm transition-colors ${
                idx === slashIndex ? 'bg-accent text-accent-foreground' : 'hover:bg-accent/50'
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 font-medium">
                  <Terminal className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  <span>/{cmd.name}</span>
                  {(cmd.options || []).map((o) => (
                    <span
                      key={o.name}
                      className="text-[10px] rounded bg-muted px-1 py-0.5 text-muted-foreground"
                    >
                      {o.name}
                    </span>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground truncate">{cmd.description}</p>
              </div>
              <span className="text-[11px] font-medium text-indigo-500 shrink-0">{cmd.botName}</span>
            </button>
          ))}
        </div>
      )}
      {selectedSlashCmd && !isEditing && (
        <div className="mb-1.5 rounded-xl border bg-muted/40 px-3 py-2 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-1.5 font-semibold text-foreground">
              <Terminal className="w-3.5 h-3.5 text-indigo-500" />
              <span>/{selectedSlashCmd.name}</span>
              <span className="text-muted-foreground font-normal">by {selectedSlashCmd.botName}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedSlashCmd(null);
                setSlashOptionValues({});
                setText('');
              }}
              className="text-muted-foreground hover:text-foreground"
              aria-label="Cancel slash command"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          {selectedSlashCmd.options && selectedSlashCmd.options.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {selectedSlashCmd.options.map((opt) => (
                <div key={opt.name} className="flex flex-col gap-0.5 min-w-[140px] flex-1">
                  <label className="text-[10px] font-medium text-muted-foreground">
                    {opt.name} ({opt.type === 'integer' ? 'int' : opt.type})
                    {opt.required ? ' *' : ''}
                  </label>
                  {opt.type === 'boolean' ? (
                    <select
                      value={slashOptionValues[opt.name] ?? ''}
                      onChange={(e) =>
                        setSlashOptionValues((prev) => ({ ...prev, [opt.name]: e.target.value }))
                      }
                      className="h-7 rounded-md border border-border bg-background px-2 text-xs"
                    >
                      <option value="">Select...</option>
                      <option value="true">true</option>
                      <option value="false">false</option>
                    </select>
                  ) : (
                    <input
                      type={opt.type === 'integer' ? 'number' : 'text'}
                      value={slashOptionValues[opt.name] ?? ''}
                      onChange={(e) =>
                        setSlashOptionValues((prev) => ({ ...prev, [opt.name]: e.target.value }))
                      }
                      placeholder={
                        opt.type === 'user'
                          ? '@username or userId'
                          : opt.type === 'channel'
                            ? '#channel or channelId'
                            : opt.description
                      }
                      className="h-7 rounded-md border border-border bg-background px-2 text-xs"
                    />
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {mentionQuery && mentionResults.length > 0 && (
        <div
          className="absolute bottom-full left-3 right-3 mb-1.5 z-30 bg-popover border rounded-xl shadow-lg overflow-hidden max-w-sm"
          role="listbox"
          aria-label="Mention suggestions"
        >
          {mentionResults.map((user, idx) => (
            <button
              key={user.userId}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                insertMention(user);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-left text-sm transition-colors ${
                idx === mentionIndex ? 'bg-accent text-accent-foreground' : 'hover:bg-accent/50'
              }`}
            >
              <Avatar className="h-7 w-7 shrink-0">
                <AvatarImage src={user.avatarUrl || undefined} alt={user.username} />
                <AvatarFallback className="text-[10px]">
                  {(user.name || user.username).slice(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1 font-medium truncate">
                  <span className="truncate">{user.name || user.username}</span>
                  <VerifiedBadge verified={user.verified} size="sm" />
                </div>
                <div className="text-xs text-muted-foreground truncate">@{user.username}</div>
              </div>
            </button>
          ))}
        </div>
      )}
      {isEditing && (
        <div className="flex items-center justify-between pb-1.5 px-2 text-xs text-muted-foreground mb-1">
          <div className="flex items-center gap-1.5 font-medium text-foreground">
            <Pencil className="w-3.5 h-3.5 text-primary" />
            <span>Editing message</span>
          </div>
          <button
            type="button"
            onClick={handleCancelEdit}
            className="hover:text-foreground text-muted-foreground p-0.5 rounded transition-colors"
            aria-label="Cancel edit"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {replyingTo && !isEditing && (
        <div className="flex items-center justify-between pb-1.5 px-2 text-xs text-muted-foreground mb-1 bg-muted/40 rounded-lg p-1.5">
          <div className="flex items-center gap-1.5 min-w-0 text-foreground">
            <Reply className="w-3.5 h-3.5 text-primary shrink-0" />
            <span className="font-medium shrink-0">Replying to:</span>
            <span className="truncate italic text-muted-foreground">
              {replyingTo.kind === 'sticker'
                ? '[Sticker]'
                : replyingTo.kind === 'location_live'
                ? '[Live Location]'
                : replyingTo.kind === 'location_static'
                ? '[Location]'
                : replyingTo.body
                ? replyingTo.body.substring(0, 80)
                : 'message'}
            </span>
          </div>
          <button
            type="button"
            onClick={clearReplyingTo}
            className="hover:text-foreground text-muted-foreground p-0.5 rounded transition-colors shrink-0"
            aria-label="Cancel reply"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {pendingSticker && !isEditing && (
        <div
          data-testid="composer-sticker-preview"
          className="flex items-center justify-between gap-2 px-3 py-2 mb-1.5 rounded-xl border bg-muted/40"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={pendingSticker.fileUrl}
              alt={pendingSticker.name}
              className="w-12 h-12 object-contain rounded-lg bg-background p-1 border shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs font-medium truncate">:{pendingSticker.name}:</p>
              <p className="text-[11px] text-muted-foreground">Ready to send sticker</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <Button
              type="button"
              size="sm"
              className="h-7 text-xs"
              disabled={sendingSticker || (cooldownSeconds > 0 && !isEditing)}
              onClick={handleSendSticker}
            >
              Send sticker
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 rounded-full"
              onClick={() => setPendingSticker(null)}
              aria-label="Remove selected sticker"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}

      {showUrlPreview && detectedUrl && (
        <div
          data-testid="composer-url-preview"
          className="flex items-center justify-between gap-2 px-3 py-1.5 mb-1.5 rounded-xl border bg-muted/40 text-xs"
        >
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-6 h-6 rounded-md bg-primary/10 text-primary flex items-center justify-center shrink-0">
              <Link2 className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <p className="font-medium text-foreground truncate">
                {(() => {
                  try {
                    return new URL(detectedUrl).hostname.replace(/^www\./, '');
                  } catch {
                    return 'Link preview';
                  }
                })()}
              </p>
              <p className="text-[11px] text-muted-foreground truncate">{detectedUrl}</p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-6 w-6 rounded-full shrink-0 text-muted-foreground hover:text-foreground"
            onClick={() => setDismissedPreviewUrl(detectedUrl)}
            aria-label="Dismiss URL preview"
          >
            <X className="w-3.5 h-3.5" />
          </Button>
        </div>
      )}

      <div
        className={cn(
          'flex items-end gap-2 border px-3 py-1.5 focus-within:ring-2 focus-within:ring-primary/20 focus-within:border-primary transition-all',
          conversationKind === 'channel'
            ? 'bg-zinc-200/75 dark:bg-zinc-800/90 border-zinc-300/80 dark:border-zinc-700/80 rounded-xl'
            : 'bg-muted/50 rounded-2xl'
        )}
      >
        {/* Attachment / Location menu button */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              disabled={disabled || isEditing}
              className="text-muted-foreground hover:text-foreground disabled:opacity-50 disabled:cursor-not-allowed p-1.5 rounded-full mb-0.5 shrink-0 transition-colors"
              aria-label="Share attachment or location"
              title="Share location"
              data-testid="composer-attach-btn"
            >
              <Paperclip className="w-5 h-5" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" className="w-52">
            <DropdownMenuItem
              onClick={() => {
                setLocationShareMode('static');
                setLocationPickerOpen(true);
              }}
              data-testid="composer-location-static-item"
            >
              <MapPin className="w-4 h-4 mr-2 text-primary" />
              Send current location
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => {
                setLocationShareMode('live');
                setLocationPickerOpen(true);
              }}
              data-testid="composer-location-live-item"
            >
              <Navigation className="w-4 h-4 mr-2 text-emerald-500" />
              Share live location
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <LocationPicker
          open={locationPickerOpen}
          onOpenChange={setLocationPickerOpen}
          mode="chat"
          conversationId={conversationId}
          initialShareType={locationShareMode}
          onChatShared={() => {
            queryClient.invalidateQueries({ queryKey: ['messages', conversationId] });
            queryClient.invalidateQueries({ queryKey: ['conversations'] });
          }}
        />

        {/* Textarea */}
        <TextareaAutosize
          ref={textareaRef}
          value={text}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          placeholder={
            placeholder ||
            (disabled
              ? 'You blocked this contact. Unblock to send messages.'
              : 'Type a message...')
          }
          disabled={disabled}
          minRows={1}
          maxRows={6}
          className="flex-1 bg-transparent border-0 resize-none text-sm placeholder:text-muted-foreground focus:outline-none py-1.5 max-h-32 overflow-y-auto leading-relaxed disabled:opacity-60 disabled:cursor-not-allowed"
        />

        {!disabled && !isEditing && (
          <>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setStickerPickerOpen(true)}
              className="h-8 w-8 rounded-full text-muted-foreground hover:text-foreground shrink-0 mb-0.5"
              aria-label="Send sticker"
              data-testid="composer-sticker-btn"
            >
              <Sticker className="w-4 h-4" />
            </Button>
            <StickerPicker
              open={stickerPickerOpen}
              onOpenChange={setStickerPickerOpen}
              spaceId={spaceId}
              onSelectSticker={(sticker) => setPendingSticker(sticker)}
            />
          </>
        )}

        {!disabled && (
          <EmojiPicker
            customEmojis={customEmojis}
            onSelect={(val) => {
              const insertion = `${text && !text.endsWith(' ') ? ' ' : ''}${val} `;
              const next = `${text}${insertion}`;
              setText(next);
              if (!isEditing) setDraft(conversationId, next);
              setTimeout(() => textareaRef.current?.focus(), 0);
            }}
          >
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 rounded-full text-muted-foreground hover:text-foreground shrink-0 mb-0.5"
              aria-label="Insert emoji"
              data-testid="composer-emoji-btn"
            >
              <SmilePlus className="w-4 h-4" />
            </Button>
          </EmojiPicker>
        )}

        <ComposerEncryptionLock
          conversationKind={conversationKind}
          keySummary={
            keySummary ?? {
              total: 1,
              withKeys: isEncrypted ? ['peer'] : [],
              withoutKeys: isEncrypted ? [] : ['peer'],
              statusMap: { peer: isEncrypted },
              mode: isEncrypted ? 'encrypted' : 'plaintext',
            }
          }
          isLoading={isCheckingKeys}
        />

        <motion.div
          animate={
            prefersReducedMotion
              ? undefined
              : {
                  scale: canSendNow ? 1 : 0.94,
                  opacity: canSendNow ? 1 : 0.7,
                }
          }
          transition={{ duration: 0.15 }}
          className="shrink-0 mb-0.5"
        >
          <Button
            type="button"
            size="icon"
            disabled={!canSendNow}
            onClick={handleSend}
            className="h-8 w-8 rounded-full"
            aria-label="Send message"
          >
            {cooldownSeconds > 0 && !isEditing ? (
              <span className="text-[11px] font-semibold" data-testid="slow-mode-countdown">
                {cooldownSeconds}
              </span>
            ) : (
              <Send className="w-4 h-4" />
            )}
          </Button>
        </motion.div>
      </div>
      {(cooldownSeconds > 0 || slowModeSeconds > 0) && (
        <div className="flex items-center justify-end gap-1.5 pt-1 px-2 text-[11px] text-muted-foreground">
          <Clock className="w-3 h-3" />
          {cooldownSeconds > 0 ? (
            <span className="text-amber-600 dark:text-amber-400 font-medium">
              Slow mode cooldown: {cooldownSeconds}s remaining
            </span>
          ) : (
            <span>Slow mode enabled ({slowModeSeconds}s interval)</span>
          )}
        </div>
      )}
    </div>
  );
}
