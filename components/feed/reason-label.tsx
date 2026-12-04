'use client';

import * as React from 'react';
import { Sparkles, X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ReasonLabelProps {
  label: string | null | undefined;
  dismissed?: boolean;
  onDismiss?: () => void;
  className?: string;
  testId?: string;
}

export function ReasonLabel({
  label,
  dismissed = false,
  onDismiss,
  className,
  testId,
}: ReasonLabelProps) {
  if (!label || dismissed) return null;

  return (
    <div
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full bg-muted/70 text-muted-foreground px-2.5 py-0.5 text-[11px] font-medium max-w-full',
        className
      )}
      data-testid={testId ?? 'feed-reason-label'}
    >
      <Sparkles className="w-3 h-3 shrink-0 opacity-75" />
      <span className="truncate">{label}</span>
      {onDismiss && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDismiss();
          }}
          aria-label="Dismiss recommendation reason"
          data-testid="dismiss-reason-label"
          className="ml-0.5 rounded-full p-0.5 hover:bg-muted-foreground/20 text-muted-foreground/80 hover:text-foreground transition-colors"
        >
          <X className="w-2.5 h-2.5" />
        </button>
      )}
    </div>
  );
}
