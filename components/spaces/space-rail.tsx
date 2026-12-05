'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Layers, Plus, MessageSquare } from 'lucide-react';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useMySpaces } from '@/hooks/useSpaces';
import { useConversations } from '@/hooks/use-conversations';
import { useSpacesStore } from '@/lib/spaces-store';
import { SpaceIcon } from './space-icon';
import { CreateSpaceDialog } from './create-space-dialog';
import { cn } from '@/lib/utils';

interface SpaceRailProps {
  activeSpaceId?: string;
  orientation?: 'dock' | 'vertical';
  sidebarInsetClass?: string;
}

export function SpaceRail({
  activeSpaceId,
  orientation = 'dock',
  sidebarInsetClass,
}: SpaceRailProps) {
  const pathname = usePathname();
  const { data: spaces = [] } = useMySpaces();
  const { conversations } = useConversations();
  const unreadBySpace = useSpacesStore((s) => s.unreadBySpace);
  const mentionsBySpace = useSpacesStore((s) => s.mentionsBySpace);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);

  const isDock = orientation === 'dock';
  const totalUnreadMessages = conversations.reduce(
    (sum, c) => sum + (c.unreadCount || 0),
    0
  );

  const isHomeActive =
    !activeSpaceId && !pathname.startsWith('/chat') && !pathname.startsWith('/spaces');
  const isChatActive = !activeSpaceId && pathname.startsWith('/chat');
  const isSpacesHubActive = !activeSpaceId && pathname.startsWith('/spaces');

  const tooltipSide = isDock ? 'top' : 'right';
  const tooltipOffset = isDock ? 10 : 6;

  const dockContent = (
    <aside
      aria-label="Spaces rail"
      data-testid={isDock ? 'macos-dock' : 'spaces-rail-vertical'}
      className={cn(
        'select-none',
        isDock
          ? 'pointer-events-auto flex items-center gap-1.5 px-2.5 pt-2 pb-2.5 rounded-2xl border border-[color:var(--home-hairline)] bg-[color:var(--home-surface)]/88 backdrop-blur-xl shadow-[0_14px_38px_-10px_rgba(0,0,0,0.42)] dark:shadow-[0_18px_44px_-8px_rgba(0,0,0,0.88)] max-w-full'
          : 'w-12 shrink-0 h-screen sticky top-0 border-r bg-card/95 flex flex-col items-center py-2.5 gap-2 z-20'
      )}
    >
      {/* Home icon */}
      <TooltipProvider delayDuration={150}>
        <Tooltip>
          <TooltipTrigger asChild>
            <div className="relative flex items-center justify-center group shrink-0">
              {isDock && (
                <span
                  className={cn(
                    'absolute -bottom-1.5 left-1/2 -translate-x-1/2 h-1 rounded-full bg-foreground transition-all duration-150',
                    isHomeActive
                      ? 'w-3 opacity-100'
                      : 'w-0 opacity-0 group-hover:w-1.5 group-hover:opacity-60'
                  )}
                />
              )}
              <Link
                href="/"
                aria-label="Home"
                className={cn(
                  'flex items-center justify-center transition-all duration-200 ease-out border',
                  isDock
                    ? 'w-10 h-10 rounded-[11px] hover:-translate-y-1 hover:scale-105'
                    : 'w-9 h-9 rounded-2xl hover:rounded-xl',
                  isHomeActive
                    ? 'bg-foreground text-background border-foreground shadow-sm'
                    : 'bg-muted/85 text-muted-foreground border-border/60 hover:bg-accent hover:text-foreground'
                )}
              >
                <Home className="w-4 h-4" />
              </Link>
            </div>
          </TooltipTrigger>
          <TooltipContent side={tooltipSide} sideOffset={tooltipOffset} className="text-xs font-medium">
            Home Feed
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>

      {/* Direct / Group Chat quick switcher */}
      <TooltipProvider delayDuration={150}>
        <Tooltip>
          <TooltipTrigger asChild>
            <div className="relative flex items-center justify-center group shrink-0">
              {isDock && (
                <span
                  className={cn(
                    'absolute -bottom-1.5 left-1/2 -translate-x-1/2 h-1 rounded-full bg-foreground transition-all duration-150',
                    isChatActive
                      ? 'w-3 opacity-100'
                      : 'w-0 opacity-0 group-hover:w-1.5 group-hover:opacity-60'
                  )}
                />
              )}
              <Link
                href="/chat"
                aria-label="Direct Messages"
                className={cn(
                  'flex items-center justify-center transition-all duration-200 ease-out border',
                  isDock
                    ? 'w-10 h-10 rounded-[11px] hover:-translate-y-1 hover:scale-105'
                    : 'w-9 h-9 rounded-2xl hover:rounded-xl',
                  isChatActive
                    ? 'bg-foreground text-background border-foreground shadow-sm'
                    : 'bg-muted/85 text-muted-foreground border-border/60 hover:bg-accent hover:text-foreground'
                )}
              >
                <MessageSquare className="w-4 h-4" />
              </Link>
              {totalUnreadMessages > 0 && (
                <span
                  role="status"
                  aria-label={`${totalUnreadMessages} unread messages`}
                  className={cn(
                    'pointer-events-none absolute min-w-[15px] h-[15px] px-1 rounded-full bg-foreground text-background text-[9px] font-bold flex items-center justify-center ring-2 ring-card',
                    isDock ? '-top-1 -right-1' : '-bottom-0.5 right-0.5'
                  )}
                >
                  {totalUnreadMessages > 99 ? '99+' : totalUnreadMessages}
                </span>
              )}
            </div>
          </TooltipTrigger>
          <TooltipContent side={tooltipSide} sideOffset={tooltipOffset} className="text-xs font-medium">
            Direct Messages
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>

      {/* All Spaces directory switcher */}
      <TooltipProvider delayDuration={150}>
        <Tooltip>
          <TooltipTrigger asChild>
            <div className="relative flex items-center justify-center group shrink-0">
              {isDock && (
                <span
                  className={cn(
                    'absolute -bottom-1.5 left-1/2 -translate-x-1/2 h-1 rounded-full bg-foreground transition-all duration-150',
                    isSpacesHubActive
                      ? 'w-3 opacity-100'
                      : 'w-0 opacity-0 group-hover:w-1.5 group-hover:opacity-60'
                  )}
                />
              )}
              <Link
                href="/spaces"
                aria-label="Spaces"
                data-testid="space-rail-hub-btn"
                className={cn(
                  'flex items-center justify-center transition-all duration-200 ease-out border',
                  isDock
                    ? 'w-10 h-10 rounded-[11px] hover:-translate-y-1 hover:scale-105'
                    : 'w-9 h-9 rounded-2xl hover:rounded-xl',
                  isSpacesHubActive
                    ? 'bg-foreground text-background border-foreground shadow-sm'
                    : 'bg-muted/85 text-muted-foreground border-border/60 hover:bg-accent hover:text-foreground'
                )}
              >
                <Layers className="w-4 h-4" />
              </Link>
            </div>
          </TooltipTrigger>
          <TooltipContent side={tooltipSide} sideOffset={tooltipOffset} className="text-xs font-medium">
            Spaces
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>

      <div
        className={cn(
          'shrink-0 bg-[color:var(--home-hairline)]',
          isDock ? 'w-px h-6 mx-1' : 'w-6 h-px my-0.5'
        )}
      />

      {/* Space icons list */}
      <div
        className={cn(
          '[scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
          isDock
            ? 'flex items-center gap-1.5 max-w-[46vw] overflow-x-auto py-2 -my-2 px-1'
            : 'flex-1 w-full overflow-y-auto overflow-x-hidden flex flex-col items-center gap-2 py-0.5'
        )}
      >
        {spaces.map((space) => (
          <SpaceIcon
            key={space.id}
            space={space}
            isActive={space.id === activeSpaceId}
            unreadCount={unreadBySpace[space.id] || 0}
            mentionCount={mentionsBySpace[space.id] || 0}
            orientation={orientation}
          />
        ))}

        {/* Create or Join Space (+) button */}
        <TooltipProvider delayDuration={150}>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => setCreateDialogOpen(true)}
                aria-label="Create or join a space"
                data-testid="space-rail-add-btn"
                className={cn(
                  'border border-dashed border-border/80 bg-muted/40 hover:bg-accent hover:text-foreground hover:border-foreground/40 text-muted-foreground flex items-center justify-center transition-all duration-200 ease-out shrink-0',
                  isDock
                    ? 'w-10 h-10 rounded-[11px] hover:-translate-y-1 hover:scale-105'
                    : 'w-9 h-9 rounded-2xl hover:rounded-xl'
                )}
              >
                <Plus className="w-4 h-4" />
              </button>
            </TooltipTrigger>
            <TooltipContent side={tooltipSide} sideOffset={tooltipOffset} className="text-xs font-medium">
              Create or Join Space
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </div>
    </aside>
  );

  return (
    <>
      {isDock ? (
        <div
          className={cn(
            'pointer-events-none fixed bottom-3.5 left-0 right-0 z-30 hidden md:flex justify-center px-4',
            sidebarInsetClass
          )}
        >
          {dockContent}
        </div>
      ) : (
        dockContent
      )}

      <CreateSpaceDialog open={createDialogOpen} onOpenChange={setCreateDialogOpen} />
    </>
  );
}
