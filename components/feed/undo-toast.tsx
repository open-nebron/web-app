'use client';

import * as React from 'react';
import { toast } from '@/components/ui/use-toast';
import { ToastAction } from '@/components/ui/toast';
import { socialApi } from '@/lib/social-api';
import { undoFeedFeedback } from '@/lib/feed-feedback';
import type { RecommendationFeedbackTargetType } from '@/lib/types';

export interface UndoFeedToastOptions {
  targetType: RecommendationFeedbackTargetType;
  targetId: string;
  title?: string;
  description?: string;
  onUndoSuccess?: () => void;
}

/**
 * Displays a 5-second "Hidden. Undo?" toast that deletes the submitted negative feedback signal.
 */
export function showFeedUndoToast({
  targetType,
  targetId,
  title = 'Hidden.',
  description = 'We will adjust your feed preferences.',
  onUndoSuccess,
}: UndoFeedToastOptions) {
  const handleUndo = async () => {
    const ok = await undoFeedFeedback({ targetType, targetId, onUndoSuccess });
    if (ok) {
      toast({
        title: 'Restored',
        description: 'Feed preference undone.',
      });
    } else {
      toast({
        variant: 'destructive',
        title: 'Failed to undo',
        description: 'Could not restore item right now.',
      });
    }
  };

  return toast({
    title,
    description,
    duration: 5000,
    action: (
      <ToastAction
        altText="Undo hiding this item"
        onClick={() => void handleUndo()}
        data-testid="feed-undo-btn"
      >
        Undo
      </ToastAction>
    ),
  });
}

export function UndoToastBanner({
  message = 'Hidden.',
  onUndo,
}: {
  message?: string;
  onUndo: () => void;
}) {
  return (
    <div
      data-testid="feed-inline-undo"
      className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl border bg-muted/40 text-sm text-muted-foreground"
    >
      <span>{message}</span>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onUndo();
        }}
        className="text-xs font-semibold text-primary hover:underline"
      >
        Undo
      </button>
    </div>
  );
}
