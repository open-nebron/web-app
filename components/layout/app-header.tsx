'use client';

import * as React from 'react';
import Link from 'next/link';
import { useProfile } from '@/hooks/use-profile';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { NotificationBell } from '@/components/layout/notification-bell';
import { normalizeStorageUrl } from '@/lib/utils';

interface AppHeaderProps {
  title: string;
  actions?: React.ReactNode;
  leading?: React.ReactNode;
}

export function AppHeader({ title, actions, leading }: AppHeaderProps) {
  const { data: profile, isLoading } = useProfile();

  const userInitial = profile?.name
    ? profile.name[0].toUpperCase()
    : profile?.username
    ? profile.username[0].toUpperCase()
    : 'U';

  return (
    <header className="h-14 md:h-16 border-b border-[color:var(--home-hairline)] px-3 sm:px-4 md:px-6 flex items-center justify-between gap-2 bg-background/92 backdrop-blur supports-[backdrop-filter]:bg-background/75 sticky top-0 z-sticky">
      <div className="flex items-center gap-2 md:gap-3 min-w-0">
        {leading}
        <h1 className="font-display text-lg md:text-xl font-semibold tracking-tight text-foreground truncate">
          {title}
        </h1>
      </div>

      <div className="flex items-center space-x-2 sm:space-x-3 shrink-0">
        {actions && <div className="flex items-center space-x-2">{actions}</div>}
        <NotificationBell />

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
