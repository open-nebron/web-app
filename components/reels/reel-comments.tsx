'use client';

import * as React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Loader2, RefreshCw, Send } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CommentList } from '@/components/social/comment-list';
import {
  TokenAutocompleteDropdown,
  useTokenComposerInput,
} from '@/components/social/token-autocomplete';
import { useCreateComment } from '@/hooks/useComments';
import { cn } from '@/lib/utils';

interface ReelCommentsProps {
  reelId: string;
  reelAuthorId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ReelComments({
  reelId,
  reelAuthorId,
  open,
  onOpenChange,
}: ReelCommentsProps) {
  const shouldReduceMotion = useReducedMotion();
  const queryClient = useQueryClient();
  const [body, setBody] = React.useState('');
  const [isRefreshingComments, setIsRefreshingComments] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const listScrollRef = React.useRef<HTMLDivElement | null>(null);
  const sheetTouchStartY = React.useRef<number | null>(null);
  const listTouchStartY = React.useRef<number | null>(null);
  const addComment = useCreateComment(reelId, 'reel');

  const submitReelComment = React.useCallback(async () => {
    const trimmed = body.trim();
    if (!trimmed || trimmed.length > 300 || addComment.isPending) return;
    await addComment.mutateAsync({ body: trimmed });
    setBody('');
    inputRef.current?.focus();
  }, [addComment, body]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitReelComment();
  };

  const handleRefreshComments = async () => {
    setIsRefreshingComments(true);
    try {
      await queryClient.invalidateQueries({ queryKey: ['comments', 'reel', reelId] });
      await queryClient.invalidateQueries({ queryKey: ['comments', reelId] });
    } finally {
      setTimeout(() => setIsRefreshingComments(false), 350);
    }
  };

  const autocomplete = useTokenComposerInput({
    value: body,
    setValue: setBody,
    inputRef,
    onSubmit: submitReelComment,
    submitOnEnter: true,
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="reel-comments-drawer"
        className="max-sm:left-0 max-sm:bottom-0 max-sm:top-auto max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-t-2xl max-sm:rounded-b-none sm:max-w-md max-h-[82vh] flex flex-col p-0 gap-0 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <motion.div
          initial={shouldReduceMotion ? false : { y: 24, opacity: 0.9 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className="flex flex-col max-h-[82vh] w-full"
        >
          {/* Swipe-down handle & header */}
          <DialogHeader
            className="px-4 py-3 border-b select-none touch-none"
            onTouchStart={(e) => {
              sheetTouchStartY.current = e.touches[0]?.clientY ?? null;
            }}
            onTouchEnd={(e) => {
              if (sheetTouchStartY.current !== null) {
                const dy = (e.changedTouches[0]?.clientY ?? 0) - sheetTouchStartY.current;
                if (dy > 60) {
                  onOpenChange(false);
                }
              }
              sheetTouchStartY.current = null;
            }}
          >
            <div className="w-10 h-1 rounded-full bg-muted-foreground/30 mx-auto mb-2 sm:hidden" />
            <div className="flex items-center justify-between pr-6">
              <DialogTitle className="text-base">Comments</DialogTitle>
              <button
                type="button"
                onClick={() => void handleRefreshComments()}
                aria-label="Refresh comments"
                className="text-muted-foreground hover:text-foreground p-1 rounded"
              >
                <RefreshCw className={cn('w-3.5 h-3.5', isRefreshingComments && 'animate-spin')} />
              </button>
            </div>
          </DialogHeader>

          <div
            ref={listScrollRef}
            onTouchStart={(e) => {
              if ((listScrollRef.current?.scrollTop ?? 0) <= 0) {
                listTouchStartY.current = e.touches[0]?.clientY ?? null;
              }
            }}
            onTouchEnd={(e) => {
              if (
                listTouchStartY.current !== null &&
                (listScrollRef.current?.scrollTop ?? 0) <= 0
              ) {
                const dy = (e.changedTouches[0]?.clientY ?? 0) - listTouchStartY.current;
                if (dy > 60) {
                  void handleRefreshComments();
                }
              }
              listTouchStartY.current = null;
            }}
            className="flex-1 overflow-y-auto px-4 py-2 min-h-[240px] max-h-[55vh]"
          >
            {open && (
              <CommentList
                postId={reelId}
                postAuthorId={reelAuthorId}
                targetType="reel"
              />
            )}
          </div>

          <form onSubmit={handleSubmit} className="p-3 border-t flex items-center gap-2 bg-muted/20 relative">
            <div className="relative flex-1">
              <TokenAutocompleteDropdown
                activeToken={autocomplete.activeToken}
                options={autocomplete.options}
                isLoading={autocomplete.isLoading}
                highlightedIndex={autocomplete.highlightedIndex}
                position="above"
                onSelect={autocomplete.handleSelectOption}
              />
              <Input
                ref={inputRef}
                value={body}
                onChange={autocomplete.handleInputChange}
                onClick={autocomplete.handleCursorEvent}
                onKeyUp={autocomplete.handleCursorEvent}
                onBlur={autocomplete.clearAutocomplete}
                onKeyDown={autocomplete.handleKeyDown}
                maxLength={300}
                placeholder="Add a comment..."
                data-testid="reel-comment-input"
                className="w-full"
              />
            </div>
            <Button
              type="submit"
              size="icon"
              disabled={!body.trim() || addComment.isPending}
              aria-label="Post reel comment"
              data-testid="reel-comment-submit"
            >
              {addComment.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
            </Button>
          </form>
        </motion.div>
      </DialogContent>
    </Dialog>
  );
}
