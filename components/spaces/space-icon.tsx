'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { Popover, PopoverAnchor } from '@/components/ui/popover';
import { MuteDurationMenuContent } from './mute-duration-popover';
import { spacesApi, type MuteDuration, type Space } from '@/lib/spaces-api';
import { useQueryClient } from '@tanstack/react-query';
import { spacesQueryKeys } from '@/hooks/useSpaces';
import { toast } from '@/components/ui/use-toast';
import { cn, normalizeStorageUrl } from '@/lib/utils';

interface SpaceIconProps {
  space: Space;
  isActive: boolean;
  unreadCount?: number;
  mentionCount?: number;
}

export function SpaceIcon({
  space,
  isActive,
  unreadCount = 0,
  mentionCount = 0,
}: SpaceIconProps) {
  const queryClient = useQueryClient();
  const [menuOpen, setMenuOpen] = useState(false);

  const handleMute = async (duration: MuteDuration) => {
    try {
      await spacesApi.muteSpace(space.id, duration);
      queryClient.invalidateQueries({ queryKey: spacesQueryKeys.mutes(space.id) });
      toast({ title: duration ? `Muted ${space.name}` : `Unmuted ${space.name}` });
    } catch {
      toast({ variant: 'destructive', title: 'Failed to update mute setting' });
    } finally {
      setMenuOpen(false);
    }
  };

  const words = space.name.trim().split(/\s+/);
  const initials =
    words.length >= 2
      ? `${words[0][0] || ''}${words[1][0] || ''}`.toUpperCase()
      : space.name.slice(0, 2).toUpperCase();

  return (
    <Popover open={menuOpen} onOpenChange={setMenuOpen}>
      <TooltipProvider delayDuration={150}>
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverAnchor asChild>
              <div
                onContextMenu={(e) => {
                  e.preventDefault();
                  setMenuOpen(true);
                }}
                className="relative flex items-center justify-center w-full group"
              >
                {/* Active / hover indicator pill */}
                <span
                  className={cn(
                    'absolute left-0 w-1 rounded-r-full bg-primary transition-all duration-150',
                    isActive
                      ? 'h-7'
                      : unreadCount > 0 || mentionCount > 0
                      ? 'h-2 group-hover:h-4'
                      : 'h-0 group-hover:h-4'
                  )}
                />

                <Link
                  href={`/spaces/${space.id}`}
                  data-testid={`space-rail-item-${space.id}`}
                  className={cn(
                    'relative w-9 h-9 flex items-center justify-center text-xs font-bold transition-all duration-150 overflow-hidden border',
                    isActive
                      ? 'rounded-xl bg-primary text-primary-foreground border-primary shadow-sm'
                      : 'rounded-2xl bg-muted text-foreground border-border/60 hover:rounded-xl hover:bg-primary/90 hover:text-primary-foreground'
                  )}
                >
                  {space.iconKey ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={normalizeStorageUrl(space.iconKey)}
                      alt={space.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <>
                      <span>{initials || 'S'}</span>
                      <span className="sr-only"> {space.name}</span>
                    </>
                  )}
                </Link>

                {mentionCount > 0 ? (
                  <span
                    role="status"
                    aria-label={`${mentionCount} mentions`}
                    className="pointer-events-none absolute -bottom-0.5 right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-destructive text-destructive-foreground text-[9px] font-bold flex items-center justify-center ring-2 ring-card"
                  >
                    {mentionCount > 99 ? '99+' : mentionCount}
                  </span>
                ) : unreadCount > 0 ? (
                  <span
                    role="status"
                    aria-label={`${unreadCount} unread messages`}
                    className="pointer-events-none absolute -bottom-0.5 right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-primary text-primary-foreground text-[9px] font-bold flex items-center justify-center ring-2 ring-card"
                  >
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                ) : null}
              </div>
            </PopoverAnchor>
          </TooltipTrigger>
          <TooltipContent side="right" className="font-medium text-xs">
            {space.name}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>

      <MuteDurationMenuContent
        side="right"
        title={`Mute ${space.name}`}
        unmuteLabel="Unmute Space"
        onClose={() => setMenuOpen(false)}
        onSelectDuration={handleMute}
      />
    </Popover>
  );
}
