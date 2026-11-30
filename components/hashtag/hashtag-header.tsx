'use client';

import * as React from 'react';
import { AlertTriangle, Hash } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { HashtagFollowButton } from './follow-button';

export interface HashtagHeaderProps {
  tag: string;
  postCount: number;
  followerCount?: number;
  followedByViewer?: boolean;
  banned?: boolean;
  reason?: string;
  isLoading?: boolean;
}

export function HashtagHeader({
  tag,
  postCount,
  followerCount = 0,
  followedByViewer = false,
  banned = false,
  reason,
  isLoading = false,
}: HashtagHeaderProps) {
  return (
    <div
      data-testid="hashtag-header"
      className="p-5 border rounded-2xl bg-card flex items-center justify-between gap-4 shadow-sm"
    >
      <div className="flex items-center gap-4 min-w-0">
        <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
          <Hash className="w-6 h-6" />
        </div>
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-xl font-bold tracking-tight truncate">#{tag}</h2>
            {banned && (
              <Badge variant="destructive" className="gap-1">
                <AlertTriangle className="h-3 w-3" />
                This tag is restricted
              </Badge>
            )}
          </div>
          {isLoading ? (
            <Skeleton className="h-4 w-28" />
          ) : (
            <p className="text-sm text-muted-foreground" data-testid="hashtag-post-count">
              {postCount} {postCount === 1 ? 'post' : 'posts'} · {followerCount}{' '}
              {followerCount === 1 ? 'follower' : 'followers'}
            </p>
          )}
          {banned && reason && (
            <p className="text-xs text-destructive">{reason}</p>
          )}
        </div>
      </div>

      {!banned && !isLoading && (
        <HashtagFollowButton tag={tag} initialFollowed={followedByViewer} />
      )}
    </div>
  );
}
