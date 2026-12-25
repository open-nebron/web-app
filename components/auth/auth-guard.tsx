'use client';

import * as React from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthStore } from '@/lib/auth-store';
import { Skeleton } from '@/components/ui/skeleton';
import {
  PublicPostView,
  PublicProfileView,
  PublicReelView,
} from '@/components/public/public-content-shell';

const RESERVED_APP_SEGMENTS = new Set([
  'login',
  'register',
  'chat',
  'settings',
  'explore',
  'spaces',
  'calls',
  'saved',
  'starred',
  'profile',
  'analytics',
  'admin',
  'live',
  'reels',
  'posts',
  'apps',
  'find-friends',
  'search',
  'hashtag',
  'stickers',
  'stories',
  'join',
  'u',
  'users',
  'oauth',
  'bots',
  'community',
]);

function resolvePublicRoute(
  pathname: string | null
): { kind: 'reel'; id: string } | { kind: 'post'; id: string } | { kind: 'profile'; username: string } | null {
  if (!pathname) return null;
  const reelMatch = pathname.match(/^\/reels\/([0-9a-fA-F]{24})\/?$/);
  if (reelMatch) return { kind: 'reel', id: reelMatch[1] };

  const postMatch = pathname.match(/^\/posts\/([0-9a-fA-F]{24})\/?$/);
  if (postMatch) return { kind: 'post', id: postMatch[1] };

  const profileMatch = pathname.match(/^\/([a-zA-Z0-9_.-]+)\/?$/);
  if (profileMatch && !RESERVED_APP_SEGMENTS.has(profileMatch[1].toLowerCase())) {
    return { kind: 'profile', username: profileMatch[1] };
  }

  return null;
}

function FullScreenSkeleton() {
  return (
    <div className="flex h-screen w-full">
      <div className="hidden md:flex w-64 flex-col border-r p-4 space-y-4">
        <Skeleton className="h-10 w-36" />
        <div className="space-y-2 pt-4">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
        </div>
      </div>
      <div className="flex-1 flex flex-col">
        <div className="h-14 border-b flex items-center justify-between px-6">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-8 w-8 rounded-full" />
        </div>
        <div className="p-6 space-y-6 max-w-4xl w-full mx-auto">
          <Skeleton className="h-44 w-full rounded-xl" />
          <div className="flex items-center space-x-4">
            <Skeleton className="h-20 w-20 rounded-full" />
            <div className="space-y-2">
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-4 w-32" />
            </div>
          </div>
          <Skeleton className="h-32 w-full rounded-lg" />
        </div>
      </div>
    </div>
  );
}

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const status = useAuthStore((s) => s.status);
  const pathname = usePathname();
  const router = useRouter();
  const publicRoute = resolvePublicRoute(pathname);

  React.useEffect(() => {
    if (status === 'unauthenticated' && !publicRoute) {
      router.replace('/login');
    }
  }, [status, publicRoute, router]);

  if (status === 'unauthenticated' && publicRoute) {
    if (publicRoute.kind === 'reel') return <PublicReelView id={publicRoute.id} />;
    if (publicRoute.kind === 'post') return <PublicPostView id={publicRoute.id} />;
    return <PublicProfileView username={publicRoute.username} />;
  }

  if (status !== 'authenticated') {
    return <FullScreenSkeleton />;
  }

  return <>{children}</>;
}
