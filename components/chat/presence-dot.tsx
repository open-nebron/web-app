'use client';

import React from 'react';
import { Circle, EyeOff, MinusCircle, Moon } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { PresenceStateValue } from '@/lib/chat-types';

export type AnyPresenceState = PresenceStateValue | 'online' | 'offline';

interface PresenceDotProps {
  status?: 'online' | 'offline';
  state?: AnyPresenceState;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function resolveEffectivePresenceState(
  status?: 'online' | 'offline',
  state?: AnyPresenceState
): PresenceStateValue {
  if (state === 'online') return 'active';
  if (state === 'active' || state === 'away' || state === 'focus' || state === 'hidden' || state === 'offline') {
    return state;
  }
  return status === 'online' ? 'active' : 'offline';
}

export function getPresenceBorderClass(state?: AnyPresenceState): string {
  const effective = resolveEffectivePresenceState(
    state === 'online' ? 'online' : undefined,
    state
  );
  switch (effective) {
    case 'active':
      return 'ring-2 ring-emerald-500';
    case 'away':
      return 'ring-2 ring-yellow-500';
    case 'focus':
      return 'ring-2 ring-red-500';
    case 'hidden':
    case 'offline':
    default:
      return 'ring-2 ring-zinc-400 dark:ring-zinc-600';
  }
}

export function getPresenceLabel(state: AnyPresenceState): string {
  const effective = resolveEffectivePresenceState(
    state === 'online' ? 'online' : undefined,
    state
  );
  switch (effective) {
    case 'active':
      return 'Active';
    case 'away':
      return 'Away';
    case 'focus':
      return 'Focus';
    case 'hidden':
      return 'Hidden';
    case 'offline':
    default:
      return 'Offline';
  }
}

export function PresenceStatusIcon({
  state,
  size = 12,
  className,
}: {
  state: AnyPresenceState;
  size?: number;
  className?: string;
}) {
  const effective = resolveEffectivePresenceState(
    state === 'online' ? 'online' : undefined,
    state
  );

  switch (effective) {
    case 'active':
      return (
        <Circle
          size={size}
          className={cn('fill-emerald-500 text-emerald-500 shrink-0', className)}
          aria-hidden="true"
        />
      );
    case 'away':
      return (
        <Moon
          size={size}
          className={cn('fill-yellow-500 text-yellow-500 shrink-0', className)}
          aria-hidden="true"
        />
      );
    case 'focus':
      return (
        <MinusCircle
          size={size}
          className={cn('fill-red-500 text-white dark:text-zinc-950 shrink-0', className)}
          aria-hidden="true"
        />
      );
    case 'hidden':
      return (
        <EyeOff
          size={size}
          className={cn('text-zinc-500 dark:text-zinc-400 shrink-0', className)}
          aria-hidden="true"
        />
      );
    case 'offline':
    default:
      return (
        <Circle
          size={size}
          className={cn('fill-zinc-400 text-zinc-400 dark:fill-zinc-600 dark:text-zinc-600 shrink-0', className)}
          aria-hidden="true"
        />
      );
  }
}

export function PresenceDot({
  status = 'offline',
  state,
  className,
  size = 'md',
}: PresenceDotProps) {
  const effective = resolveEffectivePresenceState(status, state);
  const label = getPresenceLabel(effective);

  const iconSizes = {
    sm: 9,
    md: 11,
    lg: 13,
  };

  return (
    <span
      role="img"
      className={cn(
        'inline-flex items-center justify-center rounded-full bg-background ring-2 ring-background shrink-0',
        effective === 'active' && 'animate-pulse',
        className
      )}
      title={label}
      aria-label={label}
    >
      <PresenceStatusIcon state={effective} size={iconSizes[size]} />
    </span>
  );
}
