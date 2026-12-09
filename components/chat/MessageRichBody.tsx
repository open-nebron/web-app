'use client';

import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ExternalLink, EyeOff, Loader2, Bot, X } from 'lucide-react';
import type { ChatMessage } from '@/lib/chat-types';
import {
  normalizeEmbedColor,
  parseBotMessagePayload,
  sendBotInteraction,
  type BotCard,
  type BotClickableComponent,
  type BotComponentItem,
  type BotDropdownComponent,
  type BotPanel,
} from '@/lib/bot-interactions-api';
import { toast } from '@/components/ui/use-toast';
import { MentionText } from './mention-text';
import { LiveStreamChatCard } from '@/components/live/live-stream-chat-card';
import { cn } from '@/lib/utils';

interface MessageRichBodyProps {
  message: ChatMessage;
  isSelf: boolean;
  nicknameMap?: Record<string, string>;
  customEmojis?: Record<string, string>;
  searchQuery?: string;
}

function resolveButtonStyle(style?: BotClickableComponent['style']): string {
  const norm = typeof style === 'string' ? style.toLowerCase() : style;
  if (norm === 'danger' || norm === 4) {
    return 'bg-red-600 hover:bg-red-700 text-white border-red-700';
  }
  if (norm === 'secondary' || norm === 2) {
    return 'bg-zinc-600 hover:bg-zinc-700 text-white border-zinc-700';
  }
  if (norm === 'link' || norm === 5) {
    return 'bg-transparent hover:bg-muted text-foreground border-border';
  }
  // Primary (1) default
  return 'bg-indigo-600 hover:bg-indigo-700 text-white border-indigo-700';
}

function isLinkButton(btn: BotClickableComponent): boolean {
  const norm = typeof btn.style === 'string' ? btn.style.toLowerCase() : btn.style;
  return (norm === 'link' || norm === 5) && Boolean(btn.url);
}

function isSelectComponent(comp: BotComponentItem): comp is BotDropdownComponent {
  return (
    comp.type === 'dropdown' ||
    comp.type === 3 ||
    comp.type === 'select' ||
    Array.isArray((comp as BotDropdownComponent).options)
  );
}

export function MessageRichBody({
  message,
  isSelf,
  nicknameMap,
  customEmojis,
  searchQuery,
}: MessageRichBodyProps) {
  const queryClient = useQueryClient();
  const [busyCustomId, setBusyCustomId] = useState<string | null>(null);
  const parsed = parseBotMessagePayload(message);

  const dismissEphemeral = () => {
    queryClient.setQueriesData<any>(
      { queryKey: ['messages', message.conversationId] },
      (old: any) => {
        if (!old?.pages) return old;
        return {
          ...old,
          pages: old.pages.map((p: any) => ({
            ...p,
            data: (p.data || []).filter((m: ChatMessage) => m.id !== message.id),
          })),
        };
      }
    );
  };

  const triggerButton = async (btn: BotClickableComponent) => {
    const customId = btn.id ?? btn.customId ?? btn.custom_id ?? '';
    if (!customId || !message.senderId) return;
    setBusyCustomId(customId);
    try {
      await sendBotInteraction({
        type: 'clickable',
        botId: message.senderId,
        conversationId: message.conversationId,
        messageId: message.id,
        id: customId,
        customId,
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Interaction failed',
        description: err?.message || 'Could not reach bot gateway',
      });
    } finally {
      setBusyCustomId(null);
    }
  };

  const triggerSelect = async (sel: BotDropdownComponent, value: string) => {
    const customId = sel.id ?? sel.customId ?? sel.custom_id ?? '';
    if (!customId || !value || !message.senderId) return;
    setBusyCustomId(customId);
    try {
      await sendBotInteraction({
        type: 'dropdown',
        botId: message.senderId,
        conversationId: message.conversationId,
        messageId: message.id,
        id: customId,
        customId,
        values: [value],
      });
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Selection failed',
        description: err?.message || 'Could not reach bot gateway',
      });
    } finally {
      setBusyCustomId(null);
    }
  };

  const bodyText = parsed.isBotPayload ? parsed.text : (message.body || '');

  return (
    <div className="space-y-2">
      {(message.ephemeral || parsed.isBotPayload) && (
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-1.5">
            {parsed.isBotPayload && (
              <span className="inline-flex items-center gap-1 rounded bg-indigo-600/90 text-white px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide">
                <Bot className="w-3 h-3" />
                {parsed.botName ? `${parsed.botName} [BOT]` : '[BOT]'}
              </span>
            )}
            {message.ephemeral && (
              <span className="inline-flex items-center gap-1 text-muted-foreground font-medium">
                <EyeOff className="w-3 h-3" />
                Only you can see this
              </span>
            )}
          </div>
          {message.ephemeral && (
            <button
              type="button"
              onClick={dismissEphemeral}
              className="text-muted-foreground hover:text-foreground inline-flex items-center gap-0.5 text-[11px]"
              aria-label="Dismiss ephemeral message"
            >
              <X className="w-3 h-3" />
              Dismiss
            </button>
          )}
        </div>
      )}

      {bodyText ? (
        <>
          <MentionText
            body={bodyText}
            mentions={message.mentions}
            isSelf={isSelf}
            nicknameMap={nicknameMap}
            customEmojis={customEmojis}
            searchQuery={searchQuery}
          />
          {(() => {
            const match = bodyText.match(/\/live\/([a-f0-9]{24})/i);
            return match?.[1] ? <LiveStreamChatCard streamId={match[1]} isSelf={isSelf} /> : null;
          })()}
        </>
      ) : null}

      {parsed.cards.map((embed: BotCard, idx: number) => {
        const borderColor = normalizeEmbedColor(embed.color);
        const imageUrl = typeof embed.image === 'string' ? embed.image : embed.image?.url;
        const footerText = typeof embed.footer === 'string' ? embed.footer : embed.footer?.text;
        return (
          <div
            key={idx}
            style={{ borderLeftColor: borderColor }}
            className="rounded-lg border border-border/80 border-l-4 bg-background/80 dark:bg-zinc-900/90 p-3 space-y-2 max-w-md shadow-xs"
          >
            {embed.title && (
              embed.url ? (
                <a
                  href={embed.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block font-semibold text-sm text-blue-500 hover:underline"
                >
                  {embed.title}
                </a>
              ) : (
                <div className="font-semibold text-sm text-foreground">{embed.title}</div>
              )
            )}
            {embed.description && (
              <p className="text-xs text-muted-foreground whitespace-pre-wrap leading-relaxed">
                {embed.description}
              </p>
            )}
            {Array.isArray(embed.fields) && embed.fields.length > 0 && (
              <div className="grid grid-cols-12 gap-2 pt-1">
                {embed.fields.map((field, fIdx) => (
                  <div
                    key={fIdx}
                    className={cn(field.inline ? 'col-span-6 sm:col-span-4' : 'col-span-12')}
                  >
                    <div className="text-[11px] font-semibold text-foreground">{field.name}</div>
                    <div className="text-xs text-muted-foreground whitespace-pre-wrap">{field.value}</div>
                  </div>
                ))}
              </div>
            )}
            {imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={imageUrl}
                alt={embed.title || 'Embed image'}
                className="rounded-md max-h-60 w-full object-cover border border-border/60"
              />
            )}
            {footerText && (
              <div className="text-[11px] text-muted-foreground pt-1 border-t border-border/50">
                {footerText}
              </div>
            )}
          </div>
        );
      })}

      {parsed.panels.map((row: BotPanel, rowIdx: number) => (
        <div key={rowIdx} className="flex flex-wrap items-center gap-2 pt-0.5">
          {(row.components || []).map((comp, cIdx) => {
            if (isSelectComponent(comp)) {
              const cId = comp.id ?? comp.customId ?? comp.custom_id ?? `sel_${rowIdx}_${cIdx}`;
              return (
                <select
                  key={cId}
                  disabled={Boolean(comp.disabled) || busyCustomId === cId}
                  defaultValue=""
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val) {
                      void triggerSelect(comp, val);
                    }
                  }}
                  aria-label={comp.placeholder || 'Select an option'}
                  className="h-8 rounded-md border border-border bg-background px-2.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 min-w-[180px]"
                >
                  <option value="" disabled>
                    {comp.placeholder || 'Select an option...'}
                  </option>
                  {(comp.options || []).map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              );
            }

            const btn = comp as BotClickableComponent;
            const cId = btn.id ?? btn.customId ?? btn.custom_id ?? `btn_${rowIdx}_${cIdx}`;
            if (isLinkButton(btn)) {
              return (
                <a
                  key={cId}
                  href={btn.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors',
                    resolveButtonStyle(btn.style)
                  )}
                >
                  <span>{btn.label}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              );
            }

            const isBusy = busyCustomId === cId;
            return (
              <button
                key={cId}
                type="button"
                disabled={Boolean(btn.disabled) || isBusy}
                onClick={() => void triggerButton(btn)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50',
                  resolveButtonStyle(btn.style)
                )}
              >
                {isBusy && <Loader2 className="w-3 h-3 animate-spin" />}
                <span>{btn.label}</span>
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
