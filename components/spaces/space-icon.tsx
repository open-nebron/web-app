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
  orientation?: 'dock' | 'vertical';
  suppressTooltip?: boolean;
}

export function SpaceIcon({
  space,
  isActive,
  unreadCount = 0,
  mentionCount = 0,
  orientation = 'dock',
  suppressTooltip = false,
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

  const isDock = orientation === 'dock';

  return (
    <Popover open={menuOpen} onOpenChange={setMenuOpen}>
      <TooltipProvider delayDuration={150}>
        <Tooltip open={suppressTooltip ? false : undefined}>
          <TooltipTrigger asChild>
            <PopoverAnchor asChild>
              <div
                onContextMenu={(e) => {
                  e.preventDefault();
                  setMenuOpen(true);
                }}
                className={cn(
                  'relative flex items-center justify-center group',
                  isDock ? 'shrink-0' : 'w-full'
                )}
              >
                {/* Active / hover indicator pill */}
                {isDock ? (
                  <span
                    className={cn(
                      'absolute -bottom-1.5 left-1/2 -translate-x-1/2 h-1 rounded-full bg-foreground transition-all duration-150',
                      isActive
                        ? 'w-3 opacity-100'
                        : unreadCount > 0 || mentionCount > 0
                        ? 'w-1 opacity-90 group-hover:w-2'
                        : 'w-0 opacity-0 group-hover:w-1.5 group-hover:opacity-60'
                    )}
                  />
                ) : (
                  <span
                    className={cn(
                      'absolute left-0 w-1 rounded-r-full bg-foreground transition-all duration-150',
                      isActive
                        ? 'h-7'
                        : unreadCount > 0 || mentionCount > 0
                        ? 'h-2 group-hover:h-4'
                        : 'h-0 group-hover:h-4'
                    )}
                  />
                )}

                <Link
                  href={`/spaces/${space.id}`}
                  draggable={false}
                  data-testid={`space-rail-item-${space.id}`}
                  className={cn(
                    'relative flex items-center justify-center text-xs font-bold transition-all duration-200 ease-out overflow-hidden border',
                    isDock
                      ? 'w-10 h-10 rounded-[11px] hover:-translate-y-1 hover:scale-105'
                      : 'w-9 h-9 rounded-2xl hover:rounded-xl',
                    isActive
                      ? 'bg-foreground text-background border-foreground shadow-sm'
                      : 'bg-muted/85 text-foreground border-border/60 hover:bg-accent hover:text-foreground'
                  )}
                >
                  {space.iconKey ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={normalizeStorageUrl(space.iconKey)}
                      alt={space.name}
                      draggable={false}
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
                    className={cn(
                      'pointer-events-none absolute min-w-[15px] h-[15px] px-1 rounded-full bg-destructive text-destructive-foreground text-[9px] font-bold flex items-center justify-center ring-2 ring-card',
                      isDock ? '-top-1 -right-1' : '-bottom-0.5 right-0.5'
                    )}
                  >
                    {mentionCount > 99 ? '99+' : mentionCount}
                  </span>
                ) : unreadCount > 0 ? (
                  <span
                    role="status"
                    aria-label={`${unreadCount} unread messages`}
                    className={cn(
                      'pointer-events-none absolute min-w-[15px] h-[15px] px-1 rounded-full bg-foreground text-background text-[9px] font-bold flex items-center justify-center ring-2 ring-card',
                      isDock ? '-top-1 -right-1' : '-bottom-0.5 right-0.5'
                    )}
                  >
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                ) : null}
              </div>
            </PopoverAnchor>
          </TooltipTrigger>
          <TooltipContent
            side={isDock ? 'top' : 'right'}
            sideOffset={isDock ? 10 : 6}
            className="font-medium text-xs"
          >
            {space.name}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>

      <MuteDurationMenuContent
        side={isDock ? 'top' : 'right'}
        title={`Mute ${space.name}`}
        unmuteLabel="Unmute Space"
        onClose={() => setMenuOpen(false)}
        onSelectDuration={handleMute}
      />
    </Popover>
  );
}
