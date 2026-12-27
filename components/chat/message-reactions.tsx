'use client';

import dynamic from 'next/dynamic';

import React, { useState } from 'react';
import type { ReactionSummary } from '@/lib/chat-types';
import { useAuthStore } from '@/lib/auth-store';
import { useUser } from '@/hooks/use-user';
import { chatApi } from '@/lib/chat-api';
import { normalizeStorageUrl } from '@/lib/utils';
import { toast } from '@/components/ui/use-toast';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { EmojiPicker } from './emoji-picker';
import type { StickerItem } from '@/lib/stickers-api';
import { cn } from '@/lib/utils';
import { Plus, Sticker } from 'lucide-react';

const StickerPicker = dynamic(() => import('@/components/stickers/sticker-picker').then((m) => m.StickerPicker), { ssr: false });

interface MessageReactionsProps {
  conversationId: string;
  messageId: string;
  reactions?: ReactionSummary[];
  disabled?: boolean;
  spaceId?: string | null;
}

function ReactionUserRow({ userId }: { userId: string }) {
  const currentUserId = useAuthStore((s) => s.user?.userId);
  const { data: user } = useUser(userId);
  const isSelf = currentUserId === userId;
  const name = isSelf ? 'You' : user?.name || user?.username || 'User';

  return (
    <div className="flex items-center gap-2 py-0.5">
      <Avatar className="w-4 h-4 shrink-0">
        <AvatarImage src={user?.avatarUrl || undefined} />
        <AvatarFallback className="text-[8px] font-semibold">
          {(name[0] || 'U').toUpperCase()}
        </AvatarFallback>
      </Avatar>
      <span className="text-xs text-foreground truncate max-w-[130px]">{name}</span>
    </div>
  );
}

export function MessageReactions({
  conversationId,
  messageId,
  reactions = [],
  disabled = false,
  spaceId,
}: MessageReactionsProps) {
  const currentUserId = useAuthStore((s) => s.user?.userId);
  const [stickerPickerOpen, setStickerPickerOpen] = useState(false);

  if (!reactions || reactions.length === 0) {
    return null;
  }

  const handleToggle = async (r: ReactionSummary, hasReacted: boolean) => {
    if (disabled || !conversationId || !messageId) return;

    try {
      const isSticker = r.emoji.startsWith('sticker:');
      const stickerId = r.stickerId || (isSticker ? r.emoji.slice('sticker:'.length) : undefined);

      if (hasReacted) {
        if (isSticker && stickerId) {
          await chatApi.removeStickerReaction(conversationId, messageId, stickerId);
        } else {
          await chatApi.removeReaction(conversationId, messageId, r.emoji);
        }
      } else {
        if (isSticker && stickerId) {
          await chatApi.addStickerReaction(conversationId, messageId, stickerId);
        } else {
          await chatApi.addReaction(conversationId, messageId, r.emoji);
        }
      }
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Could not update reaction',
        description: err instanceof Error ? err.message : 'Action failed',
      });
    }
  };

  const handleAddReaction = async (emoji: string) => {
    if (disabled || !conversationId || !messageId) return;
    try {
      await chatApi.addReaction(conversationId, messageId, emoji);
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Could not add reaction',
        description: err instanceof Error ? err.message : 'Action failed',
      });
    }
  };

  const handleAddStickerReaction = async (sticker: StickerItem) => {
    if (disabled || !conversationId || !messageId) return;
    try {
      await chatApi.addStickerReaction(conversationId, messageId, sticker.id);
    } catch (err: unknown) {
      toast({
        variant: 'destructive',
        title: 'Could not add sticker reaction',
        description: err instanceof Error ? err.message : 'Action failed',
      });
    }
  };

  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex flex-wrap items-center gap-1 mt-1 select-none">
        {reactions.map((r) => {
          const hasReacted = Boolean(currentUserId && r.userIds.includes(currentUserId));
          const maxVisibleUsers = 5;
          const visibleUserIds = r.userIds.slice(0, maxVisibleUsers);
          const overflowCount = r.count - visibleUserIds.length;
          const isSticker = r.emoji.startsWith('sticker:') || Boolean(r.stickerUrl);
          const stickerImgUrl = r.stickerUrl ? normalizeStorageUrl(r.stickerUrl) : '';

          return (
            <Tooltip key={r.emoji}>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => handleToggle(r, hasReacted)}
                  disabled={disabled}
                  className={cn(
                    'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium border transition-all cursor-pointer',
                    hasReacted
                      ? 'bg-primary/15 border-primary/50 text-primary font-semibold hover:bg-primary/25 shadow-xs'
                      : 'bg-muted/50 border-border/70 text-muted-foreground hover:text-foreground hover:bg-muted'
                  )}
                  aria-label={
                    isSticker
                      ? `Sticker reaction ${r.stickerName || 'sticker'}, count ${r.count}`
                      : `Reaction ${r.emoji}, count ${r.count}`
                  }
                >
                  {isSticker && stickerImgUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={stickerImgUrl}
                      alt={r.stickerName || 'sticker'}
                      className="w-4 h-4 object-contain"
                    />
                  ) : (
                    <span className="text-sm leading-none">{isSticker ? '🏷️' : r.emoji}</span>
                  )}
                  <span className="text-[11px] tabular-nums font-medium">{r.count}</span>
                </button>
              </TooltipTrigger>
              <TooltipContent
                side="top"
                align="center"
                className="bg-popover text-popover-foreground border shadow-md p-2 min-w-[140px] max-w-[200px]"
              >
                <div className="text-[11px] font-semibold text-muted-foreground mb-1 pb-1 border-b flex items-center justify-between">
                  <span>Reactions</span>
                  {isSticker && stickerImgUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={stickerImgUrl}
                      alt={r.stickerName || 'sticker'}
                      className="w-4 h-4 object-contain"
                    />
                  ) : (
                    <span className="text-sm leading-none">{r.emoji}</span>
                  )}
                </div>
                <div className="space-y-0.5">
                  {visibleUserIds.map((uId) => (
                    <ReactionUserRow key={uId} userId={uId} />
                  ))}
                  {overflowCount > 0 && (
                    <p className="text-[11px] text-muted-foreground pt-1">
                      +{overflowCount} others
                    </p>
                  )}
                </div>
              </TooltipContent>
            </Tooltip>
          );
        })}

        {/* Plus emoji reaction button */}
        {!disabled && (
          <EmojiPicker onSelect={handleAddReaction}>
            <button
              type="button"
              className="inline-flex items-center justify-center h-6 w-6 rounded-full border border-dashed border-border text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors"
              aria-label="Add reaction"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </EmojiPicker>
        )}

        {/* Sticker reaction button */}
        {!disabled && (
          <>
            <button
              type="button"
              onClick={() => setStickerPickerOpen(true)}
              className="inline-flex items-center justify-center h-6 w-6 rounded-full border border-dashed border-border text-muted-foreground hover:text-foreground hover:bg-muted/70 transition-colors"
              aria-label="React with sticker"
              data-testid="react-sticker-pill-btn"
            >
              <Sticker className="w-3.5 h-3.5" />
            </button>
            {stickerPickerOpen && (
              <StickerPicker
                open={stickerPickerOpen}
                onOpenChange={setStickerPickerOpen}
                onSelectSticker={handleAddStickerReaction}
                spaceId={spaceId}
                title="React with Sticker"
              />
            )}
          </>
        )}
      </div>
    </TooltipProvider>
  );
}
