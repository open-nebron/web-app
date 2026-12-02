'use client';

import * as React from 'react';
import Link from 'next/link';
import { formatDistanceToNow } from 'date-fns';
import { Eye } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Skeleton } from '@/components/ui/skeleton';
import { useStoryViewers } from '@/hooks/useStories';
import { normalizeStorageUrl } from '@/lib/utils';

interface StoryViewersSheetProps {
  storyId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function StoryViewersSheet({
  storyId,
  open,
  onOpenChange,
}: StoryViewersSheetProps) {
  const { data, isLoading } = useStoryViewers(storyId, open);
  const viewers = React.useMemo(() => {
    const raw = data?.viewers ?? [];
    return [...raw].sort(
      (a, b) => new Date(b.viewedAt).getTime() - new Date(a.viewedAt).getTime()
    );
  }, [data?.viewers]);
  const viewerCount = data?.viewerCount ?? viewers.length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md z-[60] max-sm:top-auto max-sm:bottom-0 max-sm:left-0 max-sm:right-0 max-sm:translate-x-0 max-sm:translate-y-0 max-sm:max-w-full max-sm:rounded-b-none max-sm:rounded-t-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Eye className="w-4 h-4 text-primary" />
            <span>Seen by {viewerCount}</span>
          </DialogTitle>
          <DialogDescription>
            Recent viewers appear at the top.
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-80 overflow-y-auto divide-y divide-border/60 pr-1">
          {isLoading ? (
            <div className="space-y-3 py-2">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="flex items-center justify-between px-2 py-1.5">
                  <div className="flex items-center gap-3">
                    <Skeleton className="w-9 h-9 rounded-full shrink-0" />
                    <div className="space-y-1.5">
                      <Skeleton className="h-3.5 w-28" />
                      <Skeleton className="h-3 w-20" />
                    </div>
                  </div>
                  <Skeleton className="h-3 w-12" />
                </div>
              ))}
            </div>
          ) : viewers.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              No viewers yet.
            </div>
          ) : (
            viewers.map((viewer) => {
              const initials = (viewer.name || viewer.username || 'U')
                .slice(0, 2)
                .toUpperCase();
              return (
                <Link
                  key={viewer.userId}
                  href={`/${viewer.username}`}
                  onClick={() => onOpenChange(false)}
                  className="flex items-center justify-between py-3 hover:bg-muted/40 px-2 rounded-lg transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar className="w-9 h-9 shrink-0">
                      {viewer.avatarUrl && (
                        <AvatarImage
                          src={normalizeStorageUrl(viewer.avatarUrl)}
                          alt={viewer.username}
                        />
                      )}
                      <AvatarFallback className="text-xs">{initials}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">
                        {viewer.name || viewer.username}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        @{viewer.username}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] text-muted-foreground shrink-0 ml-2">
                    {formatDistanceToNow(new Date(viewer.viewedAt), { addSuffix: true })}
                  </span>
                </Link>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
