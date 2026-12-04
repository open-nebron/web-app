'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRecommendedUsers, formatSuggestionReasonLabel } from '@/hooks/use-recommendations';
import { FollowButton } from './FollowButton';
import { VerifiedBadge } from './verified-badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { normalizeStorageUrl } from '@/lib/utils';

export function SuggestedUsersWidget() {
  const { data: suggestions, isLoading } = useRecommendedUsers(5);

  if (isLoading) {
    return (
      <div className="p-4 border border-[color:var(--home-hairline)] rounded-xl bg-[color:var(--home-surface-subtle)] space-y-3">
        <Skeleton className="h-4 w-32" />
        {[1, 2, 3].map((i) => (
          <div key={i} className="flex items-center justify-between py-1">
            <div className="flex items-center gap-2.5">
              <Skeleton className="w-9 h-9 rounded-full" />
              <div className="space-y-1">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-2.5 w-16" />
              </div>
            </div>
            <Skeleton className="h-7 w-16" />
          </div>
        ))}
      </div>
    );
  }

  if (!suggestions || suggestions.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Suggested creators"
      className="p-4 border border-[color:var(--home-hairline)] rounded-xl bg-[color:var(--home-surface-subtle)] space-y-3"
      data-testid="suggested-users-widget"
    >
      <div className="flex items-center justify-between">
        <h2 className="font-display text-sm font-semibold tracking-tight text-foreground">
          Suggested creators
        </h2>
        <Link
          href="/explore"
          className="text-xs text-[color:var(--home-accent)] hover:underline font-medium"
        >
          Explore
        </Link>
      </div>

      <div className="divide-y divide-[color:var(--home-hairline)]">
        {suggestions.slice(0, 5).map((user) => {
          const initials = (user.name || user.username || 'U')
            .slice(0, 2)
            .toUpperCase();
          const reasonLabel = formatSuggestionReasonLabel(user);

          return (
            <div
              key={user.userId}
              className="flex items-center justify-between py-2.5 first:pt-1 last:pb-0 gap-2.5"
            >
              <Link
                href={`/${user.username}`}
                className="flex items-center gap-2.5 min-w-0 flex-1 group"
              >
                <Avatar className="w-9 h-9 shrink-0 transition-opacity group-hover:opacity-85">
                  <AvatarImage
                    src={user.avatarUrl ? normalizeStorageUrl(user.avatarUrl) : undefined}
                    alt={user.username}
                  />
                  <AvatarFallback className="text-xs">{initials}</AvatarFallback>
                </Avatar>

                <div className="min-w-0 flex-1">
                  <div className="font-medium text-xs group-hover:underline text-foreground flex items-center gap-1 min-w-0">
                    <span className="truncate">{user.name || user.username}</span>
                    <VerifiedBadge verified={user.verified} size="sm" />
                  </div>
                  <div className="text-[11px] text-muted-foreground truncate">
                    @{user.username}
                  </div>
                  {reasonLabel && (
                    <div className="text-[11px] text-[color:var(--home-accent)] font-medium truncate">
                      {reasonLabel}
                    </div>
                  )}
                </div>
              </Link>

              <FollowButton
                userId={user.userId}
                initialIsFollowing={false}
                initialFollowerCount={user.followerCount}
                followSource="suggestion"
                size="sm"
                className="shrink-0"
              />
            </div>
          );
        })}
      </div>
    </section>
  );
}
