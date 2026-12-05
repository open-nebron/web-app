'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ChevronLeft,
  ChevronRight,
  Home,
  Layers,
  MessageSquare,
  Plus,
  Search,
} from 'lucide-react';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useMySpaces } from '@/hooks/useSpaces';
import { useConversations } from '@/hooks/use-conversations';
import { useSpacesStore } from '@/lib/spaces-store';
import type { Space } from '@/lib/spaces-api';
import { SpaceIcon } from './space-icon';
import { CreateSpaceDialog } from './create-space-dialog';
import { cn, normalizeStorageUrl } from '@/lib/utils';

const MAX_DOCK_SPACES = 12;

interface SpaceRailProps {
  activeSpaceId?: string;
  orientation?: 'dock' | 'vertical';
  sidebarInsetClass?: string;
}

function getSpaceInitials(name: string): string {
  const words = name.trim().split(/\s+/);
  if (words.length >= 2) {
    return `${words[0][0] || ''}${words[1][0] || ''}`.toUpperCase() || 'S';
  }
  return name.slice(0, 2).toUpperCase() || 'S';
}

function partitionDockSpaces(
  spaces: Space[],
  activeSpaceId: string | undefined,
  unreadBySpace: Record<string, number>,
  mentionsBySpace: Record<string, number>
): { dockSpaces: Space[]; overflowSpaces: Space[] } {
  if (spaces.length <= MAX_DOCK_SPACES) {
    return { dockSpaces: spaces, overflowSpaces: [] };
  }

  const prioritized: Space[] = [];
  const added = new Set<string>();

  const pushUnique = (space: Space) => {
    if (!added.has(space.id) && prioritized.length < MAX_DOCK_SPACES) {
      added.add(space.id);
      prioritized.push(space);
    }
  };

  if (activeSpaceId) {
    const active = spaces.find((s) => s.id === activeSpaceId);
    if (active) pushUnique(active);
  }
  spaces.filter((s) => (mentionsBySpace[s.id] || 0) > 0).forEach(pushUnique);
  spaces.filter((s) => (unreadBySpace[s.id] || 0) > 0).forEach(pushUnique);
  spaces.forEach(pushUnique);

  return {
    dockSpaces: prioritized,
    overflowSpaces: spaces.filter((s) => !added.has(s.id)),
  };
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
  const [stackOpen, setStackOpen] = useState(false);
  const [stackQuery, setStackQuery] = useState('');
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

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

  const { dockSpaces, overflowSpaces } = useMemo(
    () =>
      isDock
        ? partitionDockSpaces(spaces, activeSpaceId, unreadBySpace, mentionsBySpace)
        : { dockSpaces: spaces, overflowSpaces: [] },
    [isDock, spaces, activeSpaceId, unreadBySpace, mentionsBySpace]
  );

  const overflowMentions = useMemo(
    () => overflowSpaces.reduce((sum, s) => sum + (mentionsBySpace[s.id] || 0), 0),
    [overflowSpaces, mentionsBySpace]
  );
  const overflowUnread = useMemo(
    () => overflowSpaces.reduce((sum, s) => sum + (unreadBySpace[s.id] || 0), 0),
    [overflowSpaces, unreadBySpace]
  );

  const filteredStackSpaces = useMemo(() => {
    const q = stackQuery.trim().toLowerCase();
    if (!q) return spaces;
    return spaces.filter((s) => s.name.toLowerCase().includes(q));
  }, [spaces, stackQuery]);

  const updateScrollEdges = useCallback(() => {
    const el = scrollRef.current;
    if (!el || !isDock) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, [isDock]);

  useEffect(() => {
    if (!isDock) return;
    updateScrollEdges();
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateScrollEdges);
    observer.observe(el);
    return () => observer.disconnect();
  }, [isDock, dockSpaces.length, updateScrollEdges]);

  useEffect(() => {
    if (!isDock || !activeSpaceId || !scrollRef.current) return;
    const target = scrollRef.current.querySelector<HTMLElement>(
      `[data-testid="space-rail-item-${activeSpaceId}"]`
    );
    target?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
  }, [isDock, activeSpaceId, dockSpaces.length]);

  const handleDockWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!isDock || !scrollRef.current) return;
    const el = scrollRef.current;
    if (el.scrollWidth <= el.clientWidth) return;
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    }
  };

  const scrollDockBy = (delta: number) => {
    scrollRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const tileBaseClass = cn(
    'flex items-center justify-center transition-all duration-200 ease-out border',
    isDock
      ? 'w-10 h-10 rounded-[11px] hover:-translate-y-1 hover:scale-105'
      : 'w-9 h-9 rounded-2xl hover:rounded-xl'
  );

  const renderPrimaryTile = ({
    href,
    label,
    isActive,
    icon,
    testId,
    badgeCount = 0,
  }: {
    href: string;
    label: string;
    isActive: boolean;
    icon: React.ReactNode;
    testId?: string;
    badgeCount?: number;
  }) => (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <div className="relative flex items-center justify-center group shrink-0">
            {isDock && (
              <span
                className={cn(
                  'absolute -bottom-1.5 left-1/2 -translate-x-1/2 h-1 rounded-full bg-foreground transition-all duration-150',
                  isActive
                    ? 'w-3 opacity-100'
                    : 'w-0 opacity-0 group-hover:w-1.5 group-hover:opacity-60'
                )}
              />
            )}
            <Link
              href={href}
              aria-label={label}
              data-testid={testId}
              className={cn(
                tileBaseClass,
                isActive
                  ? 'bg-foreground text-background border-foreground shadow-sm'
                  : 'bg-muted/85 text-muted-foreground border-border/60 hover:bg-accent hover:text-foreground'
              )}
            >
              {icon}
            </Link>
            {badgeCount > 0 && (
              <span
                role="status"
                aria-label={`${badgeCount} unread messages`}
                className={cn(
                  'pointer-events-none absolute min-w-[15px] h-[15px] px-1 rounded-full bg-foreground text-background text-[9px] font-bold flex items-center justify-center ring-2 ring-card',
                  isDock ? '-top-1 -right-1' : '-bottom-0.5 right-0.5'
                )}
              >
                {badgeCount > 99 ? '99+' : badgeCount}
              </span>
            )}
          </div>
        </TooltipTrigger>
        <TooltipContent side={tooltipSide} sideOffset={tooltipOffset} className="text-xs font-medium">
          {label}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );

  const addSpaceButton = (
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
  );

  const stackLauncher =
    isDock && overflowSpaces.length > 0 ? (
      <Popover
        open={stackOpen}
        onOpenChange={(open) => {
          setStackOpen(open);
          if (!open) setStackQuery('');
        }}
      >
        <TooltipProvider delayDuration={150}>
          <Tooltip>
            <TooltipTrigger asChild>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label={`View all ${spaces.length} spaces`}
                  data-testid="space-dock-stack-btn"
                  className={cn(
                    tileBaseClass,
                    'relative shrink-0 bg-muted/85 text-foreground border-border/70 hover:bg-accent font-mono text-[11px] font-semibold tracking-tight'
                  )}
                >
                  <span>+{overflowSpaces.length > 99 ? '99' : overflowSpaces.length}</span>
                  {(overflowMentions > 0 || overflowUnread > 0) && (
                    <span
                      className={cn(
                        'pointer-events-none absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full ring-2 ring-card',
                        overflowMentions > 0 ? 'bg-destructive' : 'bg-foreground'
                      )}
                    />
                  )}
                </button>
              </PopoverTrigger>
            </TooltipTrigger>
            <TooltipContent side="top" sideOffset={10} className="text-xs font-medium">
              All Spaces ({spaces.length})
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>

        <PopoverContent
          side="top"
          align="end"
          sideOffset={12}
          className="w-80 sm:w-96 p-3 rounded-2xl border border-[color:var(--home-hairline)] bg-[color:var(--home-surface)]/95 backdrop-blur-xl shadow-2xl"
        >
          <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-[color:var(--home-hairline)]">
            <div className="flex items-center gap-2">
              <span className="font-display text-sm font-semibold text-foreground">
                Spaces
              </span>
              <span className="text-[11px] font-mono text-muted-foreground tabular-nums">
                {spaces.length}
              </span>
            </div>
            <Link
              href="/spaces"
              onClick={() => setStackOpen(false)}
              className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              Directory
            </Link>
          </div>

          <div className="relative mb-2.5">
            <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={stackQuery}
              onChange={(e) => setStackQuery(e.target.value)}
              placeholder={`Search ${spaces.length} spaces...`}
              aria-label="Filter spaces"
              autoFocus
              className="w-full h-8 pl-8 pr-2.5 rounded-lg border border-[color:var(--home-hairline)] bg-[color:var(--home-surface-subtle)] text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-foreground/40"
            />
          </div>

          {filteredStackSpaces.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              No spaces match &ldquo;{stackQuery}&rdquo;.
            </p>
          ) : (
            <div className="max-h-64 overflow-y-auto grid grid-cols-3 gap-1.5 pr-0.5">
              {filteredStackSpaces.map((space) => {
                const isActive = space.id === activeSpaceId;
                const mentions = mentionsBySpace[space.id] || 0;
                const unread = unreadBySpace[space.id] || 0;
                return (
                  <Link
                    key={space.id}
                    href={`/spaces/${space.id}`}
                    onClick={() => setStackOpen(false)}
                    className={cn(
                      'relative flex flex-col items-center gap-1.5 p-2 rounded-xl border text-center transition-colors',
                      isActive
                        ? 'bg-accent border-foreground/30 text-foreground'
                        : 'bg-[color:var(--home-surface-subtle)]/50 border-transparent hover:bg-accent/70 hover:border-[color:var(--home-hairline)] text-foreground'
                    )}
                  >
                    <div
                      className={cn(
                        'relative w-9 h-9 rounded-[10px] overflow-hidden border flex items-center justify-center text-xs font-bold shrink-0',
                        isActive
                          ? 'bg-foreground text-background border-foreground'
                          : 'bg-muted text-foreground border-border/60'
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
                        <span>{getSpaceInitials(space.name)}</span>
                      )}
                    </div>
                    <span className="text-[11px] font-medium leading-tight truncate w-full">
                      {space.name}
                    </span>
                    {mentions > 0 ? (
                      <span className="absolute top-1.5 right-1.5 min-w-[14px] h-[14px] px-1 rounded-full bg-destructive text-destructive-foreground text-[9px] font-bold flex items-center justify-center">
                        {mentions > 99 ? '99+' : mentions}
                      </span>
                    ) : unread > 0 ? (
                      <span className="absolute top-1.5 right-1.5 min-w-[14px] h-[14px] px-1 rounded-full bg-foreground text-background text-[9px] font-bold flex items-center justify-center">
                        {unread > 99 ? '99+' : unread}
                      </span>
                    ) : null}
                  </Link>
                );
              })}
            </div>
          )}
        </PopoverContent>
      </Popover>
    ) : null;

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
      {renderPrimaryTile({
        href: '/',
        label: 'Home Feed',
        isActive: isHomeActive,
        icon: <Home className="w-4 h-4" />,
      })}

      {renderPrimaryTile({
        href: '/chat',
        label: 'Direct Messages',
        isActive: isChatActive,
        icon: <MessageSquare className="w-4 h-4" />,
        badgeCount: totalUnreadMessages,
      })}

      {renderPrimaryTile({
        href: '/spaces',
        label: 'Spaces',
        isActive: isSpacesHubActive,
        icon: <Layers className="w-4 h-4" />,
        testId: 'space-rail-hub-btn',
      })}

      <div
        className={cn(
          'shrink-0 bg-[color:var(--home-hairline)]',
          isDock ? 'w-px h-6 mx-1' : 'w-6 h-px my-0.5'
        )}
      />

      {dockSpaces.length > 0 && (
        <div
          className={cn(
            'relative flex items-center',
            isDock ? 'min-w-0' : 'flex-1 w-full flex-col overflow-hidden'
          )}
        >
          {isDock && canScrollLeft && (
            <button
              type="button"
              onClick={() => scrollDockBy(-180)}
              aria-label="Scroll spaces left"
              className="shrink-0 mr-1 w-6 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent/70 transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          )}

          <div
            ref={scrollRef}
            onScroll={updateScrollEdges}
            onWheel={handleDockWheel}
            className={cn(
              '[scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
              isDock
                ? 'flex items-center gap-1.5 max-w-[42vw] overflow-x-auto py-2 -my-2 px-1'
                : 'flex-1 w-full overflow-y-auto overflow-x-hidden flex flex-col items-center gap-2 py-0.5'
            )}
          >
            {dockSpaces.map((space) => (
              <SpaceIcon
                key={space.id}
                space={space}
                isActive={space.id === activeSpaceId}
                unreadCount={unreadBySpace[space.id] || 0}
                mentionCount={mentionsBySpace[space.id] || 0}
                orientation={orientation}
              />
            ))}
          </div>

          {isDock && canScrollRight && (
            <button
              type="button"
              onClick={() => scrollDockBy(180)}
              aria-label="Scroll spaces right"
              className="shrink-0 ml-1 w-6 h-8 rounded-lg flex items-center justify-center text-muted-foreground hover:text-foreground hover:bg-accent/70 transition-colors"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Pinned Stack (+N) & Create/Join (+) controls */}
      <div
        className={cn(
          'shrink-0 flex items-center gap-1.5',
          isDock
            ? dockSpaces.length > 0
              ? 'pl-0.5'
              : ''
            : 'flex-col pt-1.5 border-t border-border/50 w-full'
        )}
      >
        {stackLauncher}
        {addSpaceButton}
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
