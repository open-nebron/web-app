'use client';

import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, GripVertical, Layers, MoveHorizontal, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export const DOCK_TUTORIAL_SEEN_KEY = 'nebron:dock_tutorial_seen';

interface TutorialStep {
  title: string;
  description: string;
  icon: React.ReactNode;
}

const TUTORIAL_STEPS: TutorialStep[] = [
  {
    title: 'Quick navigation dock',
    description:
      'Switch between Home, Direct Messages, and Spaces from here. In chat and channel screens, hover or click the bottom Dock tab (or press Alt+D) to bring it up.',
    icon: <Layers className="w-4 h-4" />,
  },
  {
    title: 'Hold & reorder icons',
    description:
      'Press and drag any shortcut or Space icon left or right to set your own order. With 13+ spaces, a searchable Stack grid keeps them all one click away.',
    icon: <MoveHorizontal className="w-4 h-4" />,
  },
  {
    title: 'Move to any screen edge',
    description:
      'Grab the grip handle on the bar edge to snap it to the Left sidebar, Right sidebar, Top bar, or Bottom dock. Double-click the grip anytime to recenter.',
    icon: <GripVertical className="w-4 h-4" />,
  },
];

interface DockTutorialProps {
  open: boolean;
  align?: 'start' | 'center' | 'end';
  sidebarInsetClass?: string;
  onDismiss: () => void;
}

export function DockTutorial({
  open,
  align = 'center',
  sidebarInsetClass,
  onDismiss,
}: DockTutorialProps) {
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    if (!open) return;
    setStepIndex(0);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onDismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onDismiss]);

  if (!open) return null;

  const step = TUTORIAL_STEPS[stepIndex];
  const isLast = stepIndex === TUTORIAL_STEPS.length - 1;
  const justifyClass =
    align === 'start'
      ? 'justify-start'
      : align === 'end'
      ? 'justify-end'
      : 'justify-center';

  return (
    <div
      className={cn(
        'pointer-events-none fixed bottom-20 left-0 right-0 z-40 hidden md:flex px-4 animate-in fade-in-0 slide-in-from-bottom-2 duration-200',
        justifyClass,
        sidebarInsetClass
      )}
    >
      <div
        role="dialog"
        aria-label="Navigation dock guide"
        data-testid="dock-tutorial-card"
        className="pointer-events-auto relative w-80 rounded-2xl border border-[color:var(--home-hairline)] bg-[color:var(--home-surface)]/95 backdrop-blur-xl p-4 shadow-[0_18px_48px_-12px_rgba(0,0,0,0.45)] dark:shadow-[0_22px_54px_-10px_rgba(0,0,0,0.9)]"
      >
        <div className="flex items-start justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-foreground text-background flex items-center justify-center shrink-0">
              {step.icon}
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-mono text-muted-foreground tabular-nums">
                {stepIndex + 1} / {TUTORIAL_STEPS.length}
              </p>
              <h3 className="font-display text-sm font-semibold text-foreground leading-tight">
                {step.title}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Close tutorial"
            data-testid="dock-tutorial-close"
            className="w-7 h-7 -mr-1 -mt-1 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent transition-colors shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <p className="text-xs leading-relaxed text-muted-foreground mb-4">
          {step.description}
        </p>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1" aria-hidden="true">
            {TUTORIAL_STEPS.map((item, idx) => (
              <span
                key={item.title}
                className={cn(
                  'h-1.5 rounded-full transition-all duration-150',
                  idx === stepIndex
                    ? 'w-4 bg-foreground'
                    : 'w-1.5 bg-muted-foreground/30'
                )}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {stepIndex === 0 ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onDismiss}
                data-testid="dock-tutorial-skip"
                className="h-7 px-2.5 text-xs text-muted-foreground hover:text-foreground"
              >
                Skip
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
                data-testid="dock-tutorial-back"
                className="h-7 px-2.5 text-xs gap-1"
              >
                <ArrowLeft className="w-3 h-3" />
                Back
              </Button>
            )}

            <Button
              type="button"
              size="sm"
              onClick={() => {
                if (isLast) {
                  onDismiss();
                } else {
                  setStepIndex((prev) => prev + 1);
                }
              }}
              data-testid="dock-tutorial-next"
              className="h-7 px-3 text-xs gap-1 rounded-lg"
            >
              <span>{isLast ? 'Got it' : 'Next'}</span>
              {!isLast && <ArrowRight className="w-3 h-3" />}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
