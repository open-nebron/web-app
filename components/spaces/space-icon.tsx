'use client';

import React, { useState } from 'react';
import { SpaceLink } from './space-link';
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
import type { DockEdge } from '@/lib/spaces-store';
import { toast } from '@/components/ui/use-toast';
import { cn, normalizeStorageUrl } from '@/lib/utils';

const OPPOSITE_SIDE: Record<DockEdge, 'top' | 'bottom' | 'left' | 'right'> = {
  bottom: 'top',
  top: 'bottom',
  left: 'right',
  right: 'left',
};

interface SpaceIconProps {
  space: Space;
  isActive: boolean;
  unreadCount?: number;
  mentionCount?: number;
  edge?: DockEdge;
  suppressTooltip?: boolean;
}

export function SpaceIcon({
  space,
  isActive,
  unreadCount = 0,
  mentionCount = 0,
  edge = 'bottom',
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

  const isHorizontal = edge === 'bottom' || edge === 'top';
  const isFloatingBottom = edge === 'bottom';
  const oppositeSide = OPPOSITE_SIDE[edge];
  const badgePositionClass = edge === 'right' ? '-top-1 left-0.5' : '-top-1 right-0';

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
                  isHorizontal ? 'shrink-0' : 'w-full'
                )}
              >
                <SpaceLink
                  spaceId={space.id}
                  draggable={false}
                  data-testid={`space-rail-item-${space.id}`}
                  aria-label={space.name}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'relative flex shrink-0 items-center justify-center text-xs font-semibold overflow-hidden transition-[border-radius,background-color] duration-150 focus-visible:outline-offset-2',
                    isHorizontal ? 'size-9' : 'size-10',
                    isActive
                      ? 'rounded-[13px] bg-foreground text-background ring-2 ring-foreground ring-offset-2 ring-offset-card'
                      : 'rounded-full bg-foreground/10 text-foreground hover:rounded-[13px] hover:bg-foreground/20'
                  )}
                >
                  {space.iconKey ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={normalizeStorageUrl(space.iconKey)}
                      alt={space.name}
                      draggable={false}
                      loading="lazy" decoding="async" className="w-full h-full object-cover"
                    />
                  ) : (
                    <>
                      <span>{initials || 'S'}</span>
                      <span className="sr-only"> {space.name}</span>
                    </>
                  )}
                </SpaceLink>

                {mentionCount > 0 ? (
                  <span
                    role="status"
                    aria-label={`${mentionCount} mentions`}
                    className={cn(
                      'pointer-events-none absolute min-w-[15px] h-[15px] px-1 rounded-full bg-foreground text-background text-[9px] font-bold flex items-center justify-center ring-2 ring-card',
                      badgePositionClass
                    )}
                  >
                    {mentionCount > 99 ? '99+' : mentionCount}
                  </span>
                ) : unreadCount > 0 ? (
                  <span
                    role="status"
                    aria-label={`${unreadCount} unread messages`}
                    className={cn('pointer-events-none absolute size-2.5 rounded-full bg-foreground ring-2 ring-card',
                      isHorizontal ? '-top-0.5 -right-0.5' : edge === 'right' ? 'left-1 top-0' : 'right-1 top-0')}
                  />
                ) : null}
              </div>
            </PopoverAnchor>
          </TooltipTrigger>
          <TooltipContent
            side={oppositeSide}
            sideOffset={isFloatingBottom ? 10 : 6}
            className="font-medium text-xs"
          >
            {space.name}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>

      <MuteDurationMenuContent
        side={oppositeSide}
        title={`Mute ${space.name}`}
        unmuteLabel="Unmute Space"
        onClose={() => setMenuOpen(false)}
        onSelectDuration={handleMute}
      />
    </Popover>
  );
}
