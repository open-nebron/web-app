'use client';

import React from 'react';
import { BellOff } from 'lucide-react';
import type { MuteDuration } from '@/lib/spaces-api';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';

export const MUTE_DURATION_OPTIONS: ReadonlyArray<{ label: string; duration: MuteDuration }> = [
  { label: 'For 1 Hour', duration: 'hour' },
  { label: 'For 8 Hours', duration: '8hours' },
  { label: 'For 1 Week', duration: 'week' },
  { label: 'Forever', duration: 'forever' },
];

interface MuteDurationMenuContentProps {
  title: string;
  unmuteLabel: string;
  onClose: () => void;
  onSelectDuration: (duration: MuteDuration) => void;
  side?: 'top' | 'right' | 'bottom' | 'left';
  align?: 'start' | 'center' | 'end';
}

/**
 * Shared mute-duration popover content for spaces and channels.
 */
export function MuteDurationMenuContent({
  title,
  unmuteLabel,
  onClose,
  onSelectDuration,
  side = 'bottom',
  align = 'end',
}: MuteDurationMenuContentProps) {
  return (
    <PopoverContent
      side={side}
      align={align}
      className="w-44 p-1"
      onOpenAutoFocus={(e) => e.preventDefault()}
    >
      <div className="px-2 py-1.5 text-xs font-semibold flex items-center gap-1.5">
        <BellOff className="w-3.5 h-3.5" />
        <span className="truncate">{title}</span>
      </div>
      <div className="-mx-1 my-1 h-px bg-muted" />
      <div className="space-y-0.5" role="menu">
        {MUTE_DURATION_OPTIONS.map((option) => (
          <button
            key={option.label}
            type="button"
            role="menuitem"
            onClick={() => {
              onClose();
              onSelectDuration(option.duration);
            }}
            className="w-full text-left flex cursor-pointer select-none items-center rounded-sm px-2 py-1.5 text-sm outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground"
          >
            {option.label}
          </button>
        ))}
        <div className="-mx-1 my-1 h-px bg-muted" />
        <button
          type="button"
          role="menuitem"
          onClick={() => {
            onClose();
            onSelectDuration(null);
          }}
          className="w-full text-left flex cursor-pointer select-none items-center rounded-sm px-2 py-1.5 text-sm outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground"
        >
          {unmuteLabel}
        </button>
      </div>
    </PopoverContent>
  );
}

interface MuteDurationPopoverProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  unmuteLabel: string;
  onSelectDuration: (duration: MuteDuration) => void;
  side?: 'top' | 'right' | 'bottom' | 'left';
  align?: 'start' | 'center' | 'end';
  disabled?: boolean;
  children: React.ReactNode;
}

/**
 * Anchors a right-click mute duration menu without binding left-click pointer
 * or keyboard trigger handlers to nested buttons or links.
 */
export function MuteDurationPopover({
  open,
  onOpenChange,
  title,
  unmuteLabel,
  onSelectDuration,
  side = 'bottom',
  align = 'end',
  disabled = false,
  children,
}: MuteDurationPopoverProps) {
  if (disabled) {
    return <>{children}</>;
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverAnchor asChild>{children}</PopoverAnchor>
      <MuteDurationMenuContent
        side={side}
        align={align}
        title={title}
        unmuteLabel={unmuteLabel}
        onClose={() => onOpenChange(false)}
        onSelectDuration={onSelectDuration}
      />
    </Popover>
  );
}
