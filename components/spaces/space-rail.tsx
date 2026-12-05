'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ChevronLeft,
  ChevronRight,
  GripVertical,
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
const PRIMARY_ORDER_STORAGE_KEY = 'nebron:dock_primary_order';
const SPACE_ORDER_STORAGE_KEY = 'nebron:dock_space_order';
const DOCK_ALIGN_STORAGE_KEY = 'nebron:dock_align';

type PrimaryItemId = 'home' | 'chat' | 'spaces';
type DockAlign = 'start' | 'center' | 'end';

const DEFAULT_PRIMARY_ORDER: PrimaryItemId[] = ['home', 'chat', 'spaces'];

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

function readStoredStringArray(key: string): string[] | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.every((item) => typeof item === 'string')
      ? parsed
      : null;
  } catch {
    return null;
  }
}

function persistJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota/private-mode errors
  }
}

function applyPrimaryOrder(savedOrder: PrimaryItemId[] | null): PrimaryItemId[] {
  if (!savedOrder) return DEFAULT_PRIMARY_ORDER;
  const valid = new Set<PrimaryItemId>(DEFAULT_PRIMARY_ORDER);
  const next = savedOrder.filter((id): id is PrimaryItemId => valid.has(id));
  DEFAULT_PRIMARY_ORDER.forEach((id) => {
    if (!next.includes(id)) next.push(id);
  });
  return next;
}

function applySpaceOrder(spaces: Space[], savedOrder: string[]): Space[] {
  if (savedOrder.length === 0) return spaces;
  const byId = new Map(spaces.map((s) => [s.id, s]));
  const ordered: Space[] = [];
  const added = new Set<string>();

  for (const id of savedOrder) {
    const found = byId.get(id);
    if (found && !added.has(id)) {
      ordered.push(found);
      added.add(id);
    }
  }
  for (const space of spaces) {
    if (!added.has(space.id)) {
      ordered.push(space);
    }
  }
  return ordered;
}

function partitionDockSpaces(
  orderedSpaces: Space[],
  activeSpaceId: string | undefined,
  unreadBySpace: Record<string, number>,
  mentionsBySpace: Record<string, number>,
  hasCustomOrder: boolean
): { dockSpaces: Space[]; overflowSpaces: Space[] } {
  if (orderedSpaces.length <= MAX_DOCK_SPACES) {
    return { dockSpaces: orderedSpaces, overflowSpaces: [] };
  }

  // Respect user's manual dock order when customized, keeping the active space visible.
  if (hasCustomOrder) {
    const baseDock = orderedSpaces.slice(0, MAX_DOCK_SPACES);
    if (activeSpaceId && !baseDock.some((s) => s.id === activeSpaceId)) {
      const active = orderedSpaces.find((s) => s.id === activeSpaceId);
      if (active) {
        const dockSpaces = [active, ...baseDock.slice(0, MAX_DOCK_SPACES - 1)];
        const visibleIds = new Set(dockSpaces.map((s) => s.id));
        return {
          dockSpaces,
          overflowSpaces: orderedSpaces.filter((s) => !visibleIds.has(s.id)),
        };
      }
    }
    return {
      dockSpaces: baseDock,
      overflowSpaces: orderedSpaces.slice(MAX_DOCK_SPACES),
    };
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
    const active = orderedSpaces.find((s) => s.id === activeSpaceId);
    if (active) pushUnique(active);
  }
  orderedSpaces.filter((s) => (mentionsBySpace[s.id] || 0) > 0).forEach(pushUnique);
  orderedSpaces.filter((s) => (unreadBySpace[s.id] || 0) > 0).forEach(pushUnique);
  orderedSpaces.forEach(pushUnique);

  return {
    dockSpaces: prioritized,
    overflowSpaces: orderedSpaces.filter((s) => !added.has(s.id)),
  };
}

function SortableDockSlot({
  id,
  isDock,
  recentDragAtRef,
  children,
}: {
  id: string;
  isDock: boolean;
  recentDragAtRef: React.MutableRefObject<number>;
  children: React.ReactNode;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled: !isDock });

  const clampedTransform = transform
    ? CSS.Transform.toString({
        ...transform,
        y: isDock ? 0 : transform.y,
        scaleX: 1,
        scaleY: 1,
      })
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={{
        transform: clampedTransform,
        transition,
      }}
      {...(isDock ? attributes : {})}
      {...(isDock ? listeners : {})}
      onClickCapture={(e) => {
        if (Date.now() - recentDragAtRef.current < 260) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      className={cn(
        'touch-none',
        isDock ? 'shrink-0' : 'w-full',
        isDragging && 'z-20 scale-105 opacity-90 cursor-grabbing'
      )}
    >
      {children}
    </div>
  );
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
  const [primaryOrder, setPrimaryOrder] = useState<PrimaryItemId[]>(DEFAULT_PRIMARY_ORDER);
  const [spaceOrder, setSpaceOrder] = useState<string[]>([]);
  const [dockAlign, setDockAlign] = useState<DockAlign>('center');
  const [dockDragOffsetX, setDockDragOffsetX] = useState(0);
  const [isDraggingDockBar, setIsDraggingDockBar] = useState(false);
  const [draggingPrimaryId, setDraggingPrimaryId] = useState<string | null>(null);
  const [draggingSpaceId, setDraggingSpaceId] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const recentDragAtRef = useRef(0);

  const isDock = orientation === 'dock';

  useEffect(() => {
    const storedPrimary = readStoredStringArray(PRIMARY_ORDER_STORAGE_KEY);
    if (storedPrimary) {
      setPrimaryOrder(applyPrimaryOrder(storedPrimary as PrimaryItemId[]));
    }
    const storedSpaces = readStoredStringArray(SPACE_ORDER_STORAGE_KEY);
    if (storedSpaces) {
      setSpaceOrder(storedSpaces);
    }
    try {
      const storedAlign = localStorage.getItem(DOCK_ALIGN_STORAGE_KEY);
      if (storedAlign === 'start' || storedAlign === 'center' || storedAlign === 'end') {
        setDockAlign(storedAlign);
      }
    } catch {
      // Ignore storage error
    }
  }, []);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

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

  const orderedSpaces = useMemo(
    () => applySpaceOrder(spaces, spaceOrder),
    [spaces, spaceOrder]
  );

  const { dockSpaces, overflowSpaces } = useMemo(
    () =>
      isDock
        ? partitionDockSpaces(
            orderedSpaces,
            activeSpaceId,
            unreadBySpace,
            mentionsBySpace,
            spaceOrder.length > 0
          )
        : { dockSpaces: orderedSpaces, overflowSpaces: [] },
    [isDock, orderedSpaces, activeSpaceId, unreadBySpace, mentionsBySpace, spaceOrder.length]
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
    if (!q) return orderedSpaces;
    return orderedSpaces.filter((s) => s.name.toLowerCase().includes(q));
  }, [orderedSpaces, stackQuery]);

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

  const handlePrimaryDragStart = (event: DragStartEvent) => {
    setDraggingPrimaryId(String(event.active.id));
  };

  const handlePrimaryDragEnd = (event: DragEndEvent) => {
    setDraggingPrimaryId(null);
    recentDragAtRef.current = Date.now();
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setPrimaryOrder((prev) => {
      const oldIndex = prev.indexOf(active.id as PrimaryItemId);
      const newIndex = prev.indexOf(over.id as PrimaryItemId);
      if (oldIndex === -1 || newIndex === -1) return prev;
      const next = arrayMove(prev, oldIndex, newIndex);
      persistJson(PRIMARY_ORDER_STORAGE_KEY, next);
      return next;
    });
  };

  const handleSpaceDragStart = (event: DragStartEvent) => {
    setDraggingSpaceId(String(event.active.id));
  };

  const handleSpaceDragEnd = (event: DragEndEvent) => {
    setDraggingSpaceId(null);
    recentDragAtRef.current = Date.now();
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const fullIds = orderedSpaces.map((s) => s.id);
    const oldIndex = fullIds.indexOf(String(active.id));
    const newIndex = fullIds.indexOf(String(over.id));
    if (oldIndex === -1 || newIndex === -1) return;
    const next = arrayMove(fullIds, oldIndex, newIndex);
    setSpaceOrder(next);
    persistJson(SPACE_ORDER_STORAGE_KEY, next);
  };

  const updateDockAlign = (next: DockAlign) => {
    setDockAlign(next);
    try {
      localStorage.setItem(DOCK_ALIGN_STORAGE_KEY, next);
    } catch {
      // Ignore storage error
    }
  };

  const handleGripPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!isDock || e.button !== 0) return;
    e.preventDefault();
    const startX = e.clientX;
    setIsDraggingDockBar(true);

    const onMove = (moveEvent: PointerEvent) => {
      setDockDragOffsetX(moveEvent.clientX - startX);
    };

    const onUp = (upEvent: PointerEvent) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setIsDraggingDockBar(false);
      setDockDragOffsetX(0);

      const containerRect = containerRef.current?.getBoundingClientRect();
      if (!containerRect || containerRect.width <= 0) return;
      const ratio = (upEvent.clientX - containerRect.left) / containerRect.width;
      const nextAlign: DockAlign =
        ratio < 0.34 ? 'start' : ratio > 0.66 ? 'end' : 'center';
      updateDockAlign(nextAlign);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp, { once: true });
  };

  const tileBaseClass = cn(
    'flex items-center justify-center transition-all duration-200 ease-out border',
    isDock
      ? 'w-10 h-10 rounded-[11px] hover:-translate-y-1 hover:scale-105'
      : 'w-9 h-9 rounded-2xl hover:rounded-xl'
  );

  const primaryItems: Record<
    PrimaryItemId,
    {
      href: string;
      label: string;
      isActive: boolean;
      icon: React.ReactNode;
      testId?: string;
      badgeCount?: number;
    }
  > = {
    home: {
      href: '/',
      label: 'Home Feed',
      isActive: isHomeActive,
      icon: <Home className="w-4 h-4" />,
    },
    chat: {
      href: '/chat',
      label: 'Direct Messages',
      isActive: isChatActive,
      icon: <MessageSquare className="w-4 h-4" />,
      badgeCount: totalUnreadMessages,
    },
    spaces: {
      href: '/spaces',
      label: 'Spaces',
      isActive: isSpacesHubActive,
      icon: <Layers className="w-4 h-4" />,
      testId: 'space-rail-hub-btn',
    },
  };

  const renderPrimaryTile = (id: PrimaryItemId) => {
    const { href, label, isActive, icon, testId, badgeCount = 0 } = primaryItems[id];
    const tile = (
      <TooltipProvider delayDuration={150}>
        <Tooltip open={draggingPrimaryId ? false : undefined}>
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
                draggable={false}
                aria-label={label}
                data-testid={testId || `dock-primary-${id}`}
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

    if (!isDock) {
      return <React.Fragment key={id}>{tile}</React.Fragment>;
    }

    return (
      <SortableDockSlot key={id} id={id} isDock={isDock} recentDragAtRef={recentDragAtRef}>
        {tile}
      </SortableDockSlot>
    );
  };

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
          align={dockAlign}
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
      style={
        isDock && dockDragOffsetX !== 0
          ? { transform: `translateX(${dockDragOffsetX}px)` }
          : undefined
      }
      className={cn(
        'select-none',
        isDock
          ? cn(
              'pointer-events-auto flex items-center gap-1.5 pl-1.5 pr-2.5 pt-2 pb-2.5 rounded-2xl border border-[color:var(--home-hairline)] bg-[color:var(--home-surface)]/88 backdrop-blur-xl shadow-[0_14px_38px_-10px_rgba(0,0,0,0.42)] dark:shadow-[0_18px_44px_-8px_rgba(0,0,0,0.88)] max-w-full',
              !isDraggingDockBar && 'transition-transform duration-200 ease-out'
            )
          : 'w-12 shrink-0 h-screen sticky top-0 border-r bg-card/95 flex flex-col items-center py-2.5 gap-2 z-20'
      )}
    >
      {isDock && (
        <TooltipProvider delayDuration={300}>
          <Tooltip open={isDraggingDockBar ? false : undefined}>
            <TooltipTrigger asChild>
              <button
                type="button"
                data-testid="macos-dock-grip"
                aria-label="Drag dock to left, center, or right"
                onPointerDown={handleGripPointerDown}
                onDoubleClick={() => updateDockAlign('center')}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    updateDockAlign(dockAlign === 'end' ? 'center' : 'start');
                  } else if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    updateDockAlign(dockAlign === 'start' ? 'center' : 'end');
                  }
                }}
                className="w-4 h-8 -mr-0.5 rounded-md flex items-center justify-center text-muted-foreground/45 hover:text-foreground hover:bg-accent/50 cursor-grab active:cursor-grabbing shrink-0 transition-colors"
              >
                <GripVertical className="w-3.5 h-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="top" sideOffset={10} className="text-xs">
              Drag left, center, or right (double-click to center)
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      )}

      {isDock ? (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={handlePrimaryDragStart}
          onDragEnd={handlePrimaryDragEnd}
          onDragCancel={() => setDraggingPrimaryId(null)}
        >
          <SortableContext items={primaryOrder} strategy={horizontalListSortingStrategy}>
            <div className="flex items-center gap-1.5">
              {primaryOrder.map(renderPrimaryTile)}
            </div>
          </SortableContext>
        </DndContext>
      ) : (
        primaryOrder.map(renderPrimaryTile)
      )}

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
            {isDock ? (
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragStart={handleSpaceDragStart}
                onDragEnd={handleSpaceDragEnd}
                onDragCancel={() => setDraggingSpaceId(null)}
              >
                <SortableContext
                  items={dockSpaces.map((s) => s.id)}
                  strategy={horizontalListSortingStrategy}
                >
                  <div className="flex items-center gap-1.5">
                    {dockSpaces.map((space) => (
                      <SortableDockSlot
                        key={space.id}
                        id={space.id}
                        isDock={isDock}
                        recentDragAtRef={recentDragAtRef}
                      >
                        <SpaceIcon
                          space={space}
                          isActive={space.id === activeSpaceId}
                          unreadCount={unreadBySpace[space.id] || 0}
                          mentionCount={mentionsBySpace[space.id] || 0}
                          orientation={orientation}
                          suppressTooltip={Boolean(draggingSpaceId)}
                        />
                      </SortableDockSlot>
                    ))}
                  </div>
                </SortableContext>
              </DndContext>
            ) : (
              dockSpaces.map((space) => (
                <SpaceIcon
                  key={space.id}
                  space={space}
                  isActive={space.id === activeSpaceId}
                  unreadCount={unreadBySpace[space.id] || 0}
                  mentionCount={mentionsBySpace[space.id] || 0}
                  orientation={orientation}
                />
              ))
            )}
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

  const justifyClass =
    dockAlign === 'start'
      ? 'justify-start'
      : dockAlign === 'end'
      ? 'justify-end'
      : 'justify-center';

  return (
    <>
      {isDock ? (
        <div
          ref={containerRef}
          className={cn(
            'pointer-events-none fixed bottom-3.5 left-0 right-0 z-30 hidden md:flex px-4',
            justifyClass,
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
