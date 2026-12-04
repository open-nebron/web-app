'use client';

import * as React from 'react';
import { Compass, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { getScoreBreakdownEntries } from '@/lib/rec-ui-prefs';
import type { RecommendationScoreBreakdown } from '@/lib/types';

interface ReasonLabelProps {
  label: string | null | undefined;
  dismissed?: boolean;
  onDismiss?: () => void;
  scoreBreakdown?: RecommendationScoreBreakdown;
  showAdminBreakdown?: boolean;
  className?: string;
  testId?: string;
}

export function ReasonLabel({
  label,
  dismissed = false,
  onDismiss,
  scoreBreakdown,
  showAdminBreakdown = false,
  className,
  testId,
}: ReasonLabelProps) {
  if (!label || dismissed) return null;

  const breakdownEntries = getScoreBreakdownEntries(scoreBreakdown, showAdminBreakdown);

  const pill = (
    <div
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border border-[color:var(--home-hairline)] bg-[color:var(--home-surface-subtle)] text-muted-foreground px-2.5 py-0.5 text-xs font-medium max-w-full',
        breakdownEntries && 'cursor-help',
        className
      )}
      data-testid={testId ?? 'feed-reason-label'}
    >
      <Compass className="w-3 h-3 shrink-0 opacity-75" />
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

  if (!breakdownEntries) {
    return pill;
  }

  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>{pill}</TooltipTrigger>
        <TooltipContent
          side="top"
          className="max-w-xs p-2.5 text-[11px]"
          data-testid="admin-score-breakdown-tooltip"
        >
          <p className="font-semibold mb-1">Ranking signals (admin)</p>
          <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 tabular-nums">
            {breakdownEntries.map((entry) => (
              <React.Fragment key={entry.key}>
                <span className="opacity-80">{entry.label}</span>
                <span className="text-right font-mono">{entry.value.toFixed(3)}</span>
              </React.Fragment>
            ))}
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
