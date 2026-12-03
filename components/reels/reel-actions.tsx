'use client';

import * as React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Bookmark, Heart, MessageCircle, Share2, Eye, Trash2, Loader2 } from 'lucide-react';
import { useToggleReelLike, useDeleteReel } from '@/hooks/useReels';
import { useToggleReelSave } from '@/hooks/useSaved';
import { ShareDialog } from '@/components/social/ShareDialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { triggerHaptic } from '@/lib/haptics';
import type { ReelItem } from '@/lib/types';

interface ReelActionsProps {
  reel: ReelItem;
  isOwn: boolean;
  onOpenComments: () => void;
}

export function ReelActions({ reel, isOwn, onOpenComments }: ReelActionsProps) {
  const shouldReduceMotion = useReducedMotion();
  const [confirmDeleteOpen, setConfirmDeleteOpen] = React.useState(false);
  const [shareOpen, setShareOpen] = React.useState(false);
  const toggleLike = useToggleReelLike();
  const toggleSave = useToggleReelSave();
  const deleteReel = useDeleteReel();

  const isSaved = Boolean(reel.savedByViewer);
  const saveCount = reel.saveCount ?? 0;
  const shareCount = reel.shareCount ?? 0;

  const handleLike = (e: React.MouseEvent) => {
    e.stopPropagation();
    triggerHaptic('light');
    toggleLike.mutate({ reelId: reel.id, likedByMe: reel.likedByMe });
  };

  const handleSave = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (toggleSave.isPending) return;
    toggleSave.mutate({ reelId: reel.id, currentlySaved: isSaved });
  };

  const handleShare = (e: React.MouseEvent) => {
    e.stopPropagation();
    setShareOpen(true);
  };

  const handleDelete = async () => {
    await deleteReel.mutateAsync(reel.id);
    setConfirmDeleteOpen(false);
  };

  return (
    <>
      <div
        className="flex flex-col items-center gap-4 text-white z-20"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Like button */}
        <div className="flex flex-col items-center gap-1">
          <button
            type="button"
            onClick={handleLike}
            data-testid="reel-like-btn"
            aria-label={reel.likedByMe ? 'Unlike reel' : 'Like reel'}
            className="p-2.5 rounded-full bg-black/45 hover:bg-black/65 transition-colors backdrop-blur-sm"
          >
            <motion.div
              key={reel.likedByMe ? 'liked' : 'unliked'}
              initial={shouldReduceMotion ? false : { scale: 0.75 }}
              animate={shouldReduceMotion ? undefined : { scale: reel.likedByMe ? [1.25, 1] : 1 }}
              transition={{ type: 'spring', stiffness: 450, damping: 18 }}
            >
              <Heart
                className={cn(
                  'w-6 h-6 transition-colors',
                  reel.likedByMe ? 'fill-red-500 text-red-500' : 'text-white'
                )}
              />
            </motion.div>
          </button>
          <span
            data-testid="reel-like-count"
            className="text-xs font-semibold drop-shadow"
          >
            {reel.likeCount}
          </span>
        </div>

        {/* Comments button */}
        <div className="flex flex-col items-center gap-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenComments();
            }}
            data-testid="reel-comment-btn"
            aria-label="Open comments"
            className="p-2.5 rounded-full bg-black/45 hover:bg-black/65 transition-colors backdrop-blur-sm"
          >
            <MessageCircle className="w-6 h-6 text-white" />
          </button>
          <span
            data-testid="reel-comment-count"
            className="text-xs font-semibold drop-shadow"
          >
            {reel.commentCount}
          </span>
        </div>

        {/* View count */}
        <div className="flex flex-col items-center gap-1" title={`${reel.viewCount} views`}>
          <div className="p-2 rounded-full bg-black/35 backdrop-blur-sm">
            <Eye className="w-5 h-5 text-white/90" />
          </div>
          <span
            data-testid="reel-view-count"
            className="text-xs font-medium text-white/90 drop-shadow"
          >
            {reel.viewCount}
          </span>
        </div>

        {/* Bookmark / Save button */}
        <div className="flex flex-col items-center gap-1">
          <button
            type="button"
            onClick={handleSave}
            disabled={toggleSave.isPending}
            data-testid="reel-save-btn"
            aria-label={isSaved ? 'Unsave reel' : 'Save reel'}
            className="p-2.5 rounded-full bg-black/45 hover:bg-black/65 transition-colors backdrop-blur-sm"
          >
            <motion.div
              key={isSaved ? 'saved' : 'unsaved'}
              initial={shouldReduceMotion ? false : { scale: 0.75 }}
              animate={shouldReduceMotion ? undefined : { scale: isSaved ? [1.25, 0.95, 1] : 1 }}
              transition={{ type: 'spring', stiffness: 420, damping: 16 }}
            >
              <Bookmark
                className={cn(
                  'w-6 h-6 transition-colors',
                  isSaved ? 'fill-primary text-primary' : 'text-white'
                )}
              />
            </motion.div>
          </button>
          <span
            data-testid="reel-save-count"
            className="text-xs font-semibold drop-shadow"
          >
            {saveCount}
          </span>
        </div>

        {/* Share button */}
        <div className="flex flex-col items-center gap-1">
          <button
            type="button"
            onClick={handleShare}
            data-testid="reel-share-btn"
            aria-label="Share reel"
            className="p-2.5 rounded-full bg-black/45 hover:bg-black/65 transition-colors backdrop-blur-sm"
          >
            <Share2 className="w-5 h-5 text-white" />
          </button>
          <span
            data-testid="reel-share-count"
            className="text-xs font-semibold drop-shadow"
          >
            {shareCount}
          </span>
        </div>

        {/* Delete button (owner only) */}
        {isOwn && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setConfirmDeleteOpen(true);
            }}
            data-testid="reel-delete-btn"
            aria-label="Delete reel"
            className="p-2.5 rounded-full bg-black/45 hover:bg-destructive/80 transition-colors backdrop-blur-sm"
          >
            <Trash2 className="w-5 h-5 text-white" />
          </button>
        )}
      </div>

      <Dialog open={confirmDeleteOpen} onOpenChange={setConfirmDeleteOpen}>
        <DialogContent className="sm:max-w-md" onClick={(e) => e.stopPropagation()}>
          <DialogHeader>
            <DialogTitle>Delete Reel?</DialogTitle>
            <DialogDescription>
              This reel will be permanently removed from your profile and feeds.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              onClick={() => setConfirmDeleteOpen(false)}
              disabled={deleteReel.isPending}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDelete}
              disabled={deleteReel.isPending}
              data-testid="confirm-delete-reel-btn"
              className="gap-2"
            >
              {deleteReel.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ShareDialog
        contentType="reel"
        contentId={reel.id}
        previewText={reel.caption ?? undefined}
        open={shareOpen}
        onOpenChange={setShareOpen}
      />
    </>
  );
}
