'use client';

import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { EyeOff, Flag, MoreHorizontal, ThumbsDown, VolumeX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { toast } from '@/components/ui/use-toast';
import { socialApi } from '@/lib/social-api';
import type { RecommendationFeedbackTargetType } from '@/lib/types';
import { showFeedUndoToast } from './undo-toast';

export interface FeedItemMenuProps {
  contentId: string;
  authorId: string;
  authorUsername: string;
  isOwnContent?: boolean;
  /** When true, renders DropdownMenuItem items inside an existing DropdownMenuContent */
  asMenuItems?: boolean;
  onHidden?: (reason: 'not_interested' | 'show_fewer_like_this' | 'mute_author') => void;
  onRestored?: () => void;
  onReport?: () => void;
  triggerClassName?: string;
}

export function FeedItemMenu({
  contentId,
  authorId,
  authorUsername,
  isOwnContent = false,
  asMenuItems = false,
  onHidden,
  onRestored,
  onReport,
  triggerClassName,
}: FeedItemMenuProps) {
  const queryClient = useQueryClient();
  const [muteConfirmOpen, setMuteConfirmOpen] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);

  const sendFeedback = async (
    targetType: RecommendationFeedbackTargetType,
    targetId: string,
    reason: 'not_interested' | 'show_fewer_like_this' | 'mute_author'
  ) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      await socialApi.submitFeedFeedback({ targetType, targetId, reason });
      onHidden?.(reason);
      void queryClient.invalidateQueries({ queryKey: ['recommendations', 'feed'] });
      void queryClient.invalidateQueries({ queryKey: ['recommendations', 'feedback'] });

      showFeedUndoToast({
        targetType,
        targetId,
        title: reason === 'mute_author' ? `Muted @${authorUsername}. Undo?` : 'Hidden. Undo?',
        description:
          reason === 'mute_author'
            ? `Posts from @${authorUsername} won't appear in your feed.`
            : reason === 'show_fewer_like_this'
              ? 'We will show fewer items like this.'
              : 'This item was removed from your feed.',
        onUndoSuccess: () => {
          onRestored?.();
          void queryClient.invalidateQueries({ queryKey: ['recommendations', 'feed'] });
          void queryClient.invalidateQueries({ queryKey: ['recommendations', 'feedback'] });
        },
      });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Could not update feed preference',
        description: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (isOwnContent) {
    return null;
  }

  const menuItems = (
    <>
      <DropdownMenuItem
        disabled={submitting}
        onClick={(e) => {
          e.stopPropagation();
          void sendFeedback('content', contentId, 'not_interested');
        }}
        data-testid={`feed-menu-not-interested-${contentId}`}
      >
        <EyeOff className="w-4 h-4 mr-2" />
        Not interested
      </DropdownMenuItem>
      <DropdownMenuItem
        disabled={submitting}
        onClick={(e) => {
          e.stopPropagation();
          void sendFeedback('content', contentId, 'show_fewer_like_this');
        }}
        data-testid={`feed-menu-show-fewer-${contentId}`}
      >
        <ThumbsDown className="w-4 h-4 mr-2" />
        Show fewer like this
      </DropdownMenuItem>
      <DropdownMenuItem
        disabled={submitting}
        onClick={(e) => {
          e.stopPropagation();
          setMuteConfirmOpen(true);
        }}
        data-testid={`feed-menu-mute-author-${authorId}`}
      >
        <VolumeX className="w-4 h-4 mr-2" />
        Mute @{authorUsername}
      </DropdownMenuItem>
      {onReport && (
        <>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={(e) => {
              e.stopPropagation();
              onReport();
            }}
            className="text-destructive focus:text-destructive"
            data-testid={`feed-menu-report-${contentId}`}
          >
            <Flag className="w-4 h-4 mr-2" />
            Report
          </DropdownMenuItem>
        </>
      )}
    </>
  );

  const confirmDialog = (
    <Dialog open={muteConfirmOpen} onOpenChange={setMuteConfirmOpen}>
      <DialogContent
        onClick={(e) => e.stopPropagation()}
        data-testid={`mute-author-confirm-${authorId}`}
      >
        <DialogHeader>
          <DialogTitle>Mute @{authorUsername}?</DialogTitle>
          <DialogDescription>
            You will no longer see posts or reels from @{authorUsername} in your personalized feed.
            You can unmute them anytime in Privacy Settings.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => setMuteConfirmOpen(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={submitting}
            onClick={() => {
              setMuteConfirmOpen(false);
              void sendFeedback('author', authorId, 'mute_author');
            }}
            data-testid="confirm-mute-author-btn"
          >
            Mute author
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );

  if (asMenuItems) {
    return (
      <>
        {menuItems}
        {confirmDialog}
      </>
    );
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className={triggerClassName ?? 'h-8 w-8 text-muted-foreground hover:text-foreground'}
            onClick={(e) => e.stopPropagation()}
            data-testid={`feed-item-menu-trigger-${contentId}`}
          >
            <MoreHorizontal className="w-4 h-4" />
            <span className="sr-only">Feed item options</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          {menuItems}
        </DropdownMenuContent>
      </DropdownMenu>
      {confirmDialog}
    </>
  );
}
