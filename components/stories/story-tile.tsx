'use client';

import * as React from 'react';
import { Plus } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn, normalizeStorageUrl } from '@/lib/utils';

interface StoryTileProps {
  username: string;
  name?: string | null;
  avatarUrl?: string | null;
  isMine?: boolean;
  hasStories?: boolean;
  hasUnviewed?: boolean;
  isLive?: boolean;
  onClick: () => void;
  onAddClick?: () => void;
}

export function StoryTile({
  username,
  name,
  avatarUrl,
  isMine = false,
  hasStories = false,
  hasUnviewed = false,
  isLive = false,
  onClick,
  onAddClick,
}: StoryTileProps) {
  const initials = (name || username || 'U').slice(0, 2).toUpperCase();
  const displayName = isMine
    ? hasStories
      ? 'Your story'
      : 'Add to story'
    : name || username;

  const ringClass = isLive
    ? 'border-2 border-[color:var(--home-live)] bg-transparent'
    : hasStories
    ? hasUnviewed
      ? 'border-2 border-[color:var(--home-accent)] bg-transparent'
      : 'border-2 border-[color:var(--home-hairline)] bg-transparent'
    : 'border-2 border-dashed border-muted-foreground/35 bg-transparent';

  return (
    <div
      className="flex flex-col items-center gap-1.5 shrink-0 select-none group"
      data-testid={isMine ? 'story-tile-mine' : `story-tile-${username}`}
      data-ring={hasStories ? (hasUnviewed ? 'unviewed' : 'viewed') : 'empty'}
    >
      <div className="relative">
        <button
          type="button"
          onClick={onClick}
          className={cn(
            'w-16 h-16 rounded-full p-0.5 transition-[opacity,transform] duration-150 group-hover:opacity-90 active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
            ringClass
          )}
        >
          <span className="sr-only">
            {isMine ? (hasStories ? 'View your story ' : 'Add to story ') : `View ${username}'s story `}
          </span>
          <div className="w-full h-full rounded-full p-0.5 bg-background">
            <Avatar className="w-full h-full">
              {avatarUrl && (
                <AvatarImage src={normalizeStorageUrl(avatarUrl)} alt={displayName} />
              )}
              <AvatarFallback className="text-sm font-semibold bg-muted">
                {initials}
              </AvatarFallback>
            </Avatar>
          </div>
        </button>

        {isLive && (
          <span className="pointer-events-none absolute -top-0.5 -right-1 rounded-full bg-[color:var(--home-live)] px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white border-2 border-background">
            Live
          </span>
        )}

        {isMine && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (onAddClick) {
                onAddClick();
              } else {
                onClick();
              }
            }}
            aria-label="Add a story"
            className="absolute bottom-0 right-0 w-5 h-5 rounded-full bg-primary text-primary-foreground border-2 border-background flex items-center justify-center shadow-sm hover:bg-primary/90 transition-colors"
          >
            <Plus className="w-3 h-3 stroke-[3]" />
          </button>
        )}
      </div>

      <span className="text-xs font-medium text-foreground/90 max-w-[84px] truncate text-center">
        {displayName}
      </span>
    </div>
  );
}
