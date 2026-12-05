'use client';

import * as React from 'react';
import Link from 'next/link';
import { useProfile } from '@/hooks/use-profile';
import { useWsStatus } from '@/hooks/use-ws';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { normalizeStorageUrl } from '@/lib/utils';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

interface AppHeaderProps {
  title: string;
  actions?: React.ReactNode;
  leading?: React.ReactNode;
  center?: React.ReactNode;
}

export function AppHeader({ title, actions, leading, center }: AppHeaderProps) {
  const { data: profile, isLoading } = useProfile();
  const wsStatus = useWsStatus();

  const userInitial = profile?.name
    ? profile.name[0].toUpperCase()
    : profile?.username
    ? profile.username[0].toUpperCase()
    : 'U';

  const wsStatusText = {
    connected: 'Real-time connected',
    connecting: 'Connecting to chat server...',
    disconnected: 'Disconnected. Reconnecting...',
    'auth-failed': 'Authentication failed. Please re-login.',
  }[wsStatus] || 'Connecting...';

  const wsDotColor = {
    connected: 'bg-emerald-500',
    connecting: 'bg-amber-500',
    disconnected: 'bg-rose-500',
    'auth-failed': 'bg-rose-600',
  }[wsStatus] || 'bg-amber-500';

  return (
    <header
      className={cn(
        'border-b border-[color:var(--home-hairline)] px-3 sm:px-4 md:px-6 flex items-center justify-between gap-x-3 bg-[color:var(--home-canvas)]/92 backdrop-blur supports-[backdrop-filter]:bg-[color:var(--home-canvas)]/75 sticky top-0 z-sticky',
        center ? 'flex-wrap md:flex-nowrap md:h-16' : 'h-14 md:h-16 gap-2'
      )}
    >
      <div
        className={cn(
          'flex items-center gap-2 md:gap-3 min-w-0',
          center && 'order-1 h-14 md:h-full shrink-0'
        )}
      >
        {leading}
        <h1 className="font-display text-lg md:text-xl font-semibold tracking-tight text-foreground truncate">
          {title}
        </h1>

        {/* Real-time status badge */}
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger asChild>
              <div
                aria-label={wsStatusText}
                className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-muted/60 border text-[11px] text-muted-foreground cursor-default select-none shrink-0"
              >
                <span className={cn('w-2 h-2 rounded-full', wsDotColor)} />
                <span className="hidden sm:inline capitalize">{wsStatus}</span>
              </div>
            </TooltipTrigger>
            <TooltipContent side="bottom">
              <p>{wsStatusText}</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>

      {center && (
        <div className="order-3 md:order-2 w-full md:w-auto min-w-0 border-t border-[color:var(--home-hairline)] md:border-t-0 md:h-full flex items-center md:justify-center">
          {center}
        </div>
      )}

      <div
        className={cn(
          'flex items-center space-x-2 sm:space-x-4 shrink-0',
          center && 'order-2 md:order-3 h-14 md:h-full'
        )}
      >
        {actions && <div className="flex items-center space-x-2">{actions}</div>}

        <Link
          href="/profile"
          aria-label="View your profile"
          className="rounded-full ring-offset-background transition-opacity hover:opacity-80 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
        >
          {isLoading ? (
            <Skeleton className="h-8 w-8 rounded-full" />
          ) : (
            <Avatar className="h-8 w-8">
              {profile?.avatarUrl && (
                <AvatarImage src={normalizeStorageUrl(profile.avatarUrl)} alt={profile.name || profile.username} />
              )}
              <AvatarFallback className="text-xs">{userInitial}</AvatarFallback>
            </Avatar>
          )}
        </Link>
      </div>
    </header>
  );
}
