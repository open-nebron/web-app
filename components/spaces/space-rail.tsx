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
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  GripHorizontal,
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
import {
  DOCK_ALIGN_STORAGE_KEY,
  DOCK_EDGE_STORAGE_KEY,
  isImmersiveDockRoute,
  useSpacesStore,
  type DockAlign,
  type DockEdge,
} from '@/lib/spaces-store';
import type { Space } from '@/lib/spaces-api';
import { SpaceIcon } from './space-icon';
import { CreateSpaceDialog } from './create-space-dialog';
import { DOCK_TUTORIAL_SEEN_KEY, DockTutorial } from './dock-tutorial';
import { cn, normalizeStorageUrl } from '@/lib/utils';

const MAX_DOCK_SPACES = 12;
const PRIMARY_ORDER_STORAGE_KEY = 'nebron:dock_primary_order';
const SPACE_ORDER_STORAGE_KEY = 'nebron:dock_space_order';

type PrimaryItemId = 'home' | 'chat' | 'spaces';

const DEFAULT_PRIMARY_ORDER: PrimaryItemId[] = ['home', 'chat', 'spaces'];

const OPPOSITE_SIDE: Record<DockEdge, 'top' | 'bottom' | 'left' | 'right'> = {
  bottom: 'top',
  top: 'bottom',
  left: 'right',
  right: 'left',
};

const EDGE_LABELS: Record<DockEdge, string> = {
  left: 'Left sidebar',
  right: 'Right sidebar',
  top: 'Top bar',
  bottom: 'Bottom dock',
};

interface SpaceRailProps {
  activeSpaceId?: string;
  forceVertical?: boolean;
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

function detectSnapTarget(
  clientX: number,
  clientY: number,
  vw: number,
  vh: number,
  sidebarInsetPx: number
): { edge: DockEdge; align: DockAlign } {
  const edgeThresholdX = Math.min(140, vw * 0.14);
  const topThresholdY = vh * 0.28;

  if (clientX <= edgeThresholdX) {
    return { edge: 'left', align: 'center' };
  }
  if (clientX >= vw - edgeThresholdX) {
    return { edge: 'right', align: 'center' };
  }
  if (clientY <= topThresholdY) {
    const ratio = Math.max(0, Math.min(1, clientX / Math.max(1, vw)));
    const align: DockAlign = ratio < 0.34 ? 'start' : ratio > 0.66 ? 'end' : 'center';
    return { edge: 'top', align };
  }

  const workWidth = Math.max(1, vw - sidebarInsetPx);
  const ratio = Math.max(0, Math.min(1, (clientX - sidebarInsetPx) / workWidth));
  const align: DockAlign = ratio < 0.34 ? 'start' : ratio > 0.66 ? 'end' : 'center';
  return { edge: 'bottom', align };
}

function SortableDockSlot({
  id,
  isHorizontal,
  enabled,
  recentDragAtRef,
  children,
}: {
  id: string;
  isHorizontal: boolean;
  enabled: boolean;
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
  } = useSortable({ id, disabled: !enabled });

  const clampedTransform = transform
    ? CSS.Transform.toString({
        ...transform,
        x: isHorizontal ? transform.x : 0,
        y: isHorizontal ? 0 : transform.y,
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
      {...(enabled ? attributes : {})}
      {...(enabled ? listeners : {})}
      onClickCapture={(e) => {
        if (Date.now() - recentDragAtRef.current < 260) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      className={cn(
        'touch-none',
        isHorizontal ? 'shrink-0' : 'w-full flex justify-center',
        isDragging && 'z-20 scale-105 opacity-90 cursor-grabbing'
      )}
    >
      {children}
    </div>
  );
}

export function SpaceRail({
  activeSpaceId,
  forceVertical = false,
  sidebarInsetClass,
}: SpaceRailProps) {
  const pathname = usePathname();
  const { data: spaces = [] } = useMySpaces();
  const { conversations } = useConversations();
  const unreadBySpace = useSpacesStore((s) => s.unreadBySpace);
  const mentionsBySpace = useSpacesStore((s) => s.mentionsBySpace);
  const dockEdge = useSpacesStore((s) => s.dockEdge);
  const dockAlign = useSpacesStore((s) => s.dockAlign);
  const setDockEdge = useSpacesStore((s) => s.setDockEdge);
  const setDockAlign = useSpacesStore((s) => s.setDockAlign);

  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [stackOpen, setStackOpen] = useState(false);
  const [stackQuery, setStackQuery] = useState('');
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);
  const [primaryOrder, setPrimaryOrder] = useState<PrimaryItemId[]>(DEFAULT_PRIMARY_ORDER);
  const [spaceOrder, setSpaceOrder] = useState<string[]>([]);
  const [dragPreview, setDragPreview] = useState<{
    edge: DockEdge;
    align: DockAlign;
    deltaX: number;
    deltaY: number;
  } | null>(null);
  const [draggingPrimaryId, setDraggingPrimaryId] = useState<string | null>(null);
  const [draggingSpaceId, setDraggingSpaceId] = useState<string | null>(null);
  const [dockRevealed, setDockRevealed] = useState(false);
  const [dockPinnedOpen, setDockPinnedOpen] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);

  const dockAsideRef = useRef<HTMLElement>(null);
  const revealHandleRef = useRef<HTMLButtonElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const recentDragAtRef = useRef(0);
  const hideDockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hoverRevealTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const effectiveEdge: DockEdge = forceVertical ? 'left' : dockEdge;
  const isHorizontal = effectiveEdge === 'bottom' || effectiveEdge === 'top';
  const isFloatingBottom = effectiveEdge === 'bottom';
  const isTopBar = effectiveEdge === 'top';
  const autoHideDock = isFloatingBottom && isImmersiveDockRoute(pathname);
  const hasInteractiveLock =
    Boolean(dragPreview) ||
    stackOpen ||
    createDialogOpen ||
    Boolean(draggingPrimaryId) ||
    Boolean(draggingSpaceId);
  const isDockShown =
    !autoHideDock || dockRevealed || dockPinnedOpen || hasInteractiveLock;
  const tooltipSide = OPPOSITE_SIDE[effectiveEdge];
  const tooltipOffset = isFloatingBottom ? 10 : 6;
  const sidebarInsetPx = sidebarInsetClass === 'md:left-60' ? 240 : 256;

  const dismissTutorial = useCallback(() => {
    setTutorialOpen(false);
    try {
      localStorage.setItem(DOCK_TUTORIAL_SEEN_KEY, '1');
    } catch {
      // Ignore storage error
    }
  }, []);

  useEffect(() => {
    if (forceVertical || !isFloatingBottom || autoHideDock) return;
    try {
      if (localStorage.getItem(DOCK_TUTORIAL_SEEN_KEY) === '1') return;
    } catch {
      return;
    }
    const timer = setTimeout(() => {
      setTutorialOpen(true);
    }, 650);
    return () => clearTimeout(timer);
  }, [forceVertical, isFloatingBottom, autoHideDock]);

  useEffect(() => {
    setDockRevealed(false);
    setDockPinnedOpen(false);
    if (hideDockTimerRef.current) {
      clearTimeout(hideDockTimerRef.current);
      hideDockTimerRef.current = null;
    }
    if (hoverRevealTimerRef.current) {
      clearTimeout(hoverRevealTimerRef.current);
      hoverRevealTimerRef.current = null;
    }
  }, [pathname]);

  useEffect(() => {
    return () => {
      if (hideDockTimerRef.current) clearTimeout(hideDockTimerRef.current);
      if (hoverRevealTimerRef.current) clearTimeout(hoverRevealTimerRef.current);
    };
  }, []);

  const clearHoverRevealTimer = useCallback(() => {
    if (hoverRevealTimerRef.current) {
      clearTimeout(hoverRevealTimerRef.current);
      hoverRevealTimerRef.current = null;
    }
  }, []);

  const scheduleHoverRevealDock = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.pointerType !== 'mouse') return;
      clearHoverRevealTimer();
      hoverRevealTimerRef.current = setTimeout(() => {
        if (hideDockTimerRef.current) {
          clearTimeout(hideDockTimerRef.current);
          hideDockTimerRef.current = null;
        }
        setDockRevealed(true);
        hoverRevealTimerRef.current = null;
      }, 80);
    },
    [clearHoverRevealTimer]
  );

  const closeAutoHiddenDock = useCallback(() => {
    clearHoverRevealTimer();
    if (hideDockTimerRef.current) {
      clearTimeout(hideDockTimerRef.current);
      hideDockTimerRef.current = null;
    }
    setDockRevealed(false);
    setDockPinnedOpen(false);
  }, [clearHoverRevealTimer]);

  const toggleAutoHiddenDock = useCallback(() => {
    clearHoverRevealTimer();
    if (hideDockTimerRef.current) {
      clearTimeout(hideDockTimerRef.current);
      hideDockTimerRef.current = null;
    }
    setDockPinnedOpen((prev) => {
      const next = !prev;
      setDockRevealed(next);
      return next;
    });
  }, [clearHoverRevealTimer]);

  const collapseAutoHiddenDockSoon = useCallback(() => {
    if (!autoHideDock || dockPinnedOpen) return;
    if (hideDockTimerRef.current) return;
    hideDockTimerRef.current = setTimeout(() => {
      setDockRevealed(false);
      hideDockTimerRef.current = null;
    }, 200);
  }, [autoHideDock, dockPinnedOpen]);

  useEffect(() => {
    if (!autoHideDock) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        toggleAutoHiddenDock();
      } else if (e.key === 'Escape' && (dockRevealed || dockPinnedOpen) && !stackOpen && !createDialogOpen) {
        closeAutoHiddenDock();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    autoHideDock,
    dockRevealed,
    dockPinnedOpen,
    stackOpen,
    createDialogOpen,
    toggleAutoHiddenDock,
    closeAutoHiddenDock,
  ]);

  useEffect(() => {
    if (!autoHideDock || (!dockRevealed && !dockPinnedOpen)) return;

    const handlePointerMove = (e: PointerEvent) => {
      if (hasInteractiveLock || dockPinnedOpen) {
        if (hideDockTimerRef.current) {
          clearTimeout(hideDockTimerRef.current);
          hideDockTimerRef.current = null;
        }
        return;
      }

      const rect = dockAsideRef.current?.getBoundingClientRect();
      if (!rect) return;

      const dockTopThreshold = Math.min(rect.top - 20, window.innerHeight - 96);
      const insideDockZone =
        e.clientX >= rect.left - 24 &&
        e.clientX <= rect.right + 24 &&
        e.clientY >= dockTopThreshold;

      if (insideDockZone) {
        if (hideDockTimerRef.current) {
          clearTimeout(hideDockTimerRef.current);
          hideDockTimerRef.current = null;
        }
      } else {
        collapseAutoHiddenDockSoon();
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (hasInteractiveLock) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (
        dockAsideRef.current?.contains(target) ||
        revealHandleRef.current?.contains(target) ||
        target.closest('[data-radix-popper-content-wrapper]')
      ) {
        return;
      }
      closeAutoHiddenDock();
    };

    const handleWindowBlur = () => {
      if (!hasInteractiveLock) {
        closeAutoHiddenDock();
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [
    autoHideDock,
    dockRevealed,
    dockPinnedOpen,
    hasInteractiveLock,
    collapseAutoHiddenDockSoon,
    closeAutoHiddenDock,
  ]);

  useEffect(() => {
    const storedPrimary = readStoredStringArray(PRIMARY_ORDER_STORAGE_KEY);
    if (storedPrimary) {
      setPrimaryOrder(applyPrimaryOrder(storedPrimary as PrimaryItemId[]));
    }
    const storedSpaces = readStoredStringArray(SPACE_ORDER_STORAGE_KEY);
    if (storedSpaces) {
      setSpaceOrder(storedSpaces);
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

  const orderedSpaces = useMemo(
    () => applySpaceOrder(spaces, spaceOrder),
    [spaces, spaceOrder]
  );

  const { dockSpaces, overflowSpaces } = useMemo(
    () =>
      !forceVertical
        ? partitionDockSpaces(
            orderedSpaces,
            activeSpaceId,
            unreadBySpace,
            mentionsBySpace,
            spaceOrder.length > 0
          )
        : { dockSpaces: orderedSpaces, overflowSpaces: [] },
    [forceVertical, orderedSpaces, activeSpaceId, unreadBySpace, mentionsBySpace, spaceOrder.length]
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
    if (!el || !isHorizontal) {
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, [isHorizontal]);

  useEffect(() => {
    if (!isHorizontal) return;
    updateScrollEdges();
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateScrollEdges);
    observer.observe(el);
    return () => observer.disconnect();
  }, [isHorizontal, dockSpaces.length, updateScrollEdges]);

  useEffect(() => {
    if (!activeSpaceId || !scrollRef.current) return;
    const target = scrollRef.current.querySelector<HTMLElement>(
      `[data-testid="space-rail-item-${activeSpaceId}"]`
    );
    target?.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
  }, [activeSpaceId, dockSpaces.length, effectiveEdge]);

  const handleDockWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!isHorizontal || !scrollRef.current) return;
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

  const commitDockPlacement = useCallback(
    (edge: DockEdge, align: DockAlign) => {
      setDockEdge(edge);
      setDockAlign(align);
      dismissTutorial();
      try {
        localStorage.setItem(DOCK_EDGE_STORAGE_KEY, edge);
        localStorage.setItem(DOCK_ALIGN_STORAGE_KEY, align);
      } catch {
        // Ignore storage error
      }
    },
    [setDockEdge, setDockAlign, dismissTutorial]
  );

  const startBarEdgeDrag = (e: React.PointerEvent<HTMLElement>) => {
    if (forceVertical || e.button !== 0) return;
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    let moved = false;

    const initialSnap = detectSnapTarget(
      startX,
      startY,
      window.innerWidth,
      window.innerHeight,
      sidebarInsetPx
    );

    const onMove = (moveEvent: PointerEvent) => {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      if (!moved && Math.hypot(dx, dy) < 6) return;
      moved = true;
      const target = detectSnapTarget(
        moveEvent.clientX,
        moveEvent.clientY,
        window.innerWidth,
        window.innerHeight,
        sidebarInsetPx
      );
      setDragPreview({
        edge: target.edge,
        align: target.align,
        deltaX: dx,
        deltaY: dy,
      });
    };

    const onUp = (upEvent: PointerEvent) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (moved) {
        const finalTarget = detectSnapTarget(
          upEvent.clientX,
          upEvent.clientY,
          window.innerWidth,
          window.innerHeight,
          sidebarInsetPx
        );
        commitDockPlacement(finalTarget.edge, finalTarget.align);
      } else if (initialSnap.edge === effectiveEdge) {
        // Click without moving leaves current edge intact
      }
      setDragPreview(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp, { once: true });
  };

  const handleAsidePointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (forceVertical) return;
    if ((e.target as HTMLElement).closest('a, button, input')) return;
    startBarEdgeDrag(e);
  };

  const tileBaseClass = cn(
    'flex items-center justify-center transition-all duration-200 ease-out border',
    isFloatingBottom
      ? 'w-10 h-10 rounded-[11px] hover:-translate-y-1 hover:scale-105'
      : isTopBar
      ? 'w-9 h-9 rounded-[10px] hover:translate-y-0.5 hover:scale-105'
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
    const badgePos = isHorizontal
      ? '-top-1 -right-1'
      : effectiveEdge === 'right'
      ? '-bottom-0.5 left-0.5'
      : '-bottom-0.5 right-0.5';

    const tile = (
      <TooltipProvider delayDuration={150}>
        <Tooltip open={draggingPrimaryId ? false : undefined}>
          <TooltipTrigger asChild>
            <div className="relative flex items-center justify-center group shrink-0">
              {isHorizontal && (
                <span
                  className={cn(
                    'absolute left-1/2 -translate-x-1/2 h-1 rounded-full bg-foreground transition-all duration-150',
                    effectiveEdge === 'bottom' ? '-bottom-1.5' : '-top-1.5',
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
                    badgePos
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

    if (forceVertical) {
      return <React.Fragment key={id}>{tile}</React.Fragment>;
    }

    return (
      <SortableDockSlot
        key={id}
        id={id}
        isHorizontal={isHorizontal}
        enabled={!forceVertical}
        recentDragAtRef={recentDragAtRef}
      >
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
              isFloatingBottom
                ? 'w-10 h-10 rounded-[11px] hover:-translate-y-1 hover:scale-105'
                : isTopBar
                ? 'w-9 h-9 rounded-[10px] hover:translate-y-0.5 hover:scale-105'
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
    !forceVertical && overflowSpaces.length > 0 ? (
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
            <TooltipContent side={tooltipSide} sideOffset={tooltipOffset} className="text-xs font-medium">
              All Spaces ({spaces.length})
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>

        <PopoverContent
          side={tooltipSide}
          align={isHorizontal ? dockAlign : 'end'}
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

  const gripButton = !forceVertical ? (
    <TooltipProvider delayDuration={300}>
      <Tooltip open={dragPreview ? false : undefined}>
        <TooltipTrigger asChild>
          <button
            type="button"
            data-testid="macos-dock-grip"
            aria-label="Drag bar to left, right, top, or bottom edge"
            onPointerDown={startBarEdgeDrag}
            onDoubleClick={() => commitDockPlacement('bottom', 'center')}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') {
                e.preventDefault();
                commitDockPlacement('left', 'center');
              } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                commitDockPlacement('right', 'center');
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                commitDockPlacement('top', 'center');
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                commitDockPlacement('bottom', 'center');
              }
            }}
            className={cn(
              'rounded-md flex items-center justify-center text-muted-foreground/45 hover:text-foreground hover:bg-accent/50 cursor-grab active:cursor-grabbing shrink-0 transition-colors',
              isHorizontal ? 'w-4 h-8 -mr-0.5' : 'w-8 h-4 -mb-0.5'
            )}
          >
            {isHorizontal ? (
              <GripVertical className="w-3.5 h-3.5" />
            ) : (
              <GripHorizontal className="w-3.5 h-3.5" />
            )}
          </button>
        </TooltipTrigger>
        <TooltipContent side={tooltipSide} sideOffset={tooltipOffset} className="text-xs">
          Drag bar to any edge (top, bottom, left, right) • Double-click to reset
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  ) : null;

  const asideClasses = cn(
    'select-none',
    isFloatingBottom
      ? cn(
          isDockShown ? 'pointer-events-auto' : 'pointer-events-none',
          'flex items-center gap-1.5 pl-1.5 pr-2.5 pt-2 pb-2.5 rounded-2xl border border-[color:var(--home-hairline)] bg-[color:var(--home-surface)]/88 backdrop-blur-xl shadow-[0_14px_38px_-10px_rgba(0,0,0,0.42)] dark:shadow-[0_18px_44px_-8px_rgba(0,0,0,0.88)] max-w-full',
          !dragPreview && 'transition-transform duration-200 ease-out'
        )
      : isTopBar
      ? cn(
          'pointer-events-auto flex items-center gap-1.5 max-w-full',
          !dragPreview && 'transition-transform duration-200 ease-out'
        )
      : cn(
          'w-12 shrink-0 bg-card/95 flex flex-col items-center py-2.5 gap-2 z-20',
          forceVertical ? 'h-full border-r' : 'h-screen sticky top-0',
          effectiveEdge === 'left' && !forceVertical && 'border-r',
          effectiveEdge === 'right' && 'border-l'
        )
  );

  const dockContent = (
    <aside
      ref={dockAsideRef}
      aria-label="Spaces rail"
      data-testid={
        forceVertical
          ? 'spaces-rail-vertical'
          : isFloatingBottom
          ? 'macos-dock'
          : `spaces-rail-${effectiveEdge}`
      }
      data-dock-edge={effectiveEdge}
      onPointerDown={handleAsidePointerDown}
      style={
        dragPreview
          ? {
              transform: `translate(${dragPreview.deltaX}px, ${dragPreview.deltaY}px)`,
            }
          : undefined
      }
      className={asideClasses}
    >
      {gripButton}

      {!forceVertical ? (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={handlePrimaryDragStart}
          onDragEnd={handlePrimaryDragEnd}
          onDragCancel={() => setDraggingPrimaryId(null)}
        >
          <SortableContext
            items={primaryOrder}
            strategy={isHorizontal ? horizontalListSortingStrategy : verticalListSortingStrategy}
          >
            <div
              className={cn(
                'flex items-center',
                isHorizontal ? 'flex-row gap-1.5' : 'flex-col gap-2 w-full'
              )}
            >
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
          isHorizontal ? 'w-px h-6 mx-1' : 'w-6 h-px my-0.5'
        )}
      />

      {dockSpaces.length > 0 && (
        <div
          className={cn(
            'relative flex items-center',
            isHorizontal ? 'min-w-0' : 'flex-1 w-full flex-col overflow-hidden'
          )}
        >
          {isHorizontal && canScrollLeft && (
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
              isHorizontal
                ? 'flex items-center gap-1.5 max-w-[42vw] overflow-x-auto py-2 -my-2 px-1'
                : 'flex-1 w-full overflow-y-auto overflow-x-hidden flex flex-col items-center gap-2 py-0.5'
            )}
          >
            {!forceVertical ? (
              <DndContext
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragStart={handleSpaceDragStart}
                onDragEnd={handleSpaceDragEnd}
                onDragCancel={() => setDraggingSpaceId(null)}
              >
                <SortableContext
                  items={dockSpaces.map((s) => s.id)}
                  strategy={isHorizontal ? horizontalListSortingStrategy : verticalListSortingStrategy}
                >
                  <div
                    className={cn(
                      'flex items-center',
                      isHorizontal ? 'flex-row gap-1.5' : 'flex-col gap-2 w-full'
                    )}
                  >
                    {dockSpaces.map((space) => (
                      <SortableDockSlot
                        key={space.id}
                        id={space.id}
                        isHorizontal={isHorizontal}
                        enabled={!forceVertical}
                        recentDragAtRef={recentDragAtRef}
                      >
                        <SpaceIcon
                          space={space}
                          isActive={space.id === activeSpaceId}
                          unreadCount={unreadBySpace[space.id] || 0}
                          mentionCount={mentionsBySpace[space.id] || 0}
                          edge={effectiveEdge}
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
                  edge={effectiveEdge}
                />
              ))
            )}
          </div>

          {isHorizontal && canScrollRight && (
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

      {/* Pinned Stack (+N), Create/Join (+), and Hide controls */}
      <div
        className={cn(
          'shrink-0 flex items-center',
          isHorizontal
            ? cn('gap-1.5', dockSpaces.length > 0 && 'pl-0.5')
            : 'flex-col gap-2 pt-1.5 border-t border-border/50 w-full'
        )}
      >
        {stackLauncher}
        {addSpaceButton}
        {autoHideDock && (
          <TooltipProvider delayDuration={150}>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={closeAutoHiddenDock}
                  aria-label="Hide navigation dock"
                  data-testid="macos-dock-collapse-btn"
                  className="w-8 h-10 rounded-[10px] border border-border/60 bg-muted/60 hover:bg-accent text-muted-foreground hover:text-foreground flex items-center justify-center transition-colors shrink-0"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
              </TooltipTrigger>
              <TooltipContent side="top" sideOffset={10} className="text-xs font-medium">
                Hide dock (Alt+D)
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )}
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
      {isFloatingBottom ? (
        <>
          {autoHideDock && !isDockShown && (
            <div
              className={cn(
                'pointer-events-none fixed bottom-0 left-0 right-0 z-30 hidden md:flex px-4',
                justifyClass,
                sidebarInsetClass
              )}
            >
              <button
                ref={revealHandleRef}
                type="button"
                data-testid="macos-dock-reveal-handle"
                aria-label="Hover or click to toggle navigation dock (Alt+D)"
                onPointerEnter={scheduleHoverRevealDock}
                onPointerLeave={clearHoverRevealTimer}
                onClick={toggleAutoHiddenDock}
                className="pointer-events-auto h-6 w-44 rounded-t-xl border border-b-0 border-[color:var(--home-hairline)] bg-[color:var(--home-surface)]/95 backdrop-blur-md shadow-[0_-4px_18px_rgba(0,0,0,0.22)] flex items-center justify-center gap-1.5 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:h-7 hover:border-foreground/40 transition-all duration-150 focus-visible:ring-1 focus-visible:ring-foreground/50 focus:outline-none"
              >
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Dock</span>
              </button>
            </div>
          )}
          <div
            className={cn(
              'fixed bottom-3.5 left-0 right-0 z-30 hidden md:flex px-4 transition-all duration-200 ease-out',
              justifyClass,
              sidebarInsetClass,
              autoHideDock && !isDockShown
                ? 'pointer-events-none translate-y-[calc(100%+20px)] opacity-0'
                : 'pointer-events-none translate-y-0 opacity-100'
            )}
          >
            {dockContent}
          </div>
          <DockTutorial
            open={tutorialOpen}
            align={dockAlign}
            sidebarInsetClass={sidebarInsetClass}
            onDismiss={dismissTutorial}
          />
        </>
      ) : isTopBar ? (
        <div
          className={cn(
            'hidden md:flex h-14 w-full shrink-0 border-b border-[color:var(--home-hairline)] bg-[color:var(--home-surface)]/95 backdrop-blur-xl px-4 items-center z-30',
            justifyClass
          )}
        >
          {dockContent}
        </div>
      ) : (
        dockContent
      )}

      {dragPreview && (
        <div
          data-testid="dock-edge-drop-overlay"
          className="fixed inset-0 z-50 pointer-events-none"
        >
          <div
            className={cn(
              'fixed top-3 bottom-3 left-3 w-12 rounded-2xl border transition-all duration-150',
              dragPreview.edge === 'left'
                ? 'border-foreground bg-foreground/15 shadow-lg'
                : 'border-[color:var(--home-hairline)] bg-[color:var(--home-surface)]/25 opacity-40'
            )}
          />
          <div
            className={cn(
              'fixed top-3 bottom-3 right-3 w-12 rounded-2xl border transition-all duration-150',
              dragPreview.edge === 'right'
                ? 'border-foreground bg-foreground/15 shadow-lg'
                : 'border-[color:var(--home-hairline)] bg-[color:var(--home-surface)]/25 opacity-40'
            )}
          />
          <div
            className={cn(
              'fixed top-3 left-20 right-20 h-12 rounded-2xl border transition-all duration-150',
              dragPreview.edge === 'top'
                ? 'border-foreground bg-foreground/15 shadow-lg'
                : 'border-[color:var(--home-hairline)] bg-[color:var(--home-surface)]/25 opacity-40'
            )}
          />
          <div
            className={cn(
              'fixed bottom-3 left-20 right-20 h-14 rounded-2xl border transition-all duration-150',
              dragPreview.edge === 'bottom'
                ? 'border-foreground bg-foreground/15 shadow-lg'
                : 'border-[color:var(--home-hairline)] bg-[color:var(--home-surface)]/25 opacity-40'
            )}
          />
          <div className="fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 px-3 py-1.5 rounded-full border border-[color:var(--home-hairline)] bg-[color:var(--home-surface)]/95 text-xs font-medium text-foreground shadow-xl">
            Snap to {EDGE_LABELS[dragPreview.edge]}
          </div>
        </div>
      )}

      <CreateSpaceDialog open={createDialogOpen} onOpenChange={setCreateDialogOpen} />
    </>
  );
}
