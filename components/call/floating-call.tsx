'use client';

import { usePathname } from 'next/navigation';
import { useAuthStore } from '@/lib/auth-store';
import { useSpacesStore } from '@/lib/spaces-store';
import React, { useLayoutEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { GripHorizontal } from 'lucide-react';

export type DockKind = 'space' | 'call';
export const useVideoSlot = create<Record<DockKind, HTMLDivElement | null>>(() => ({
  space: null,
  call: null,
}));

type Point = { left: number; top: number };
function clamp(box: HTMLElement, point: Point): Point {
  return {
    left: Math.max(0, Math.min(innerWidth - box.offsetWidth, point.left)),
    top: Math.max(0, Math.min(innerHeight - box.offsetHeight, point.top)),
  };
}

export function FloatingCall({ kind, children }: { kind: DockKind; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const offset = useRef({ x: 0, y: 0 });
  const user = useAuthStore(s => s.user?.userId);
  const key = user ? `nebron:voice:${user}:position` : null;
  const pathname = usePathname();
  const edge = useSpacesStore(s => s.dockEdge);
  const [position, setPosition] = useState<Point>();
  const [saved, setSaved] = useState<Point>();
  const drag = useRef<Point>();
  useLayoutEffect(() => {
    useVideoSlot.setState({ [kind]: slot.current });
    return () => { useVideoSlot.setState({ [kind]: null }); };
  }, [kind]);

  useLayoutEffect(() => {
    setSaved(undefined);
    try {
      const point = key && JSON.parse(localStorage.getItem(key) || 'null');
      if (Number.isFinite(point?.left) && Number.isFinite(point?.top)) setSaved(point);
    } catch { /* Storage unavailable */ }
  }, [key]);

  useLayoutEffect(() => {
    const box = ref.current!;
    const menu = document.querySelector<HTMLElement>('[data-sidebar-account]');
    const update = () => {
      const anchor = menu?.getBoundingClientRect();
      const docked = !saved && menu && anchor && anchor.width > 0 && innerWidth >= 768;
      if (docked) menu.style.marginTop = (box.offsetHeight + 12) + 'px';
      const target = saved ?? (docked ? {
        left: anchor.left + (anchor.width - box.offsetWidth) / 2,
        top: anchor.top - box.offsetHeight - 6,
      } : { left: 10, top: innerHeight - box.offsetHeight - 88 });
      setPosition(clamp(box, target));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(box);
    if (menu) observer.observe(menu);
    window.addEventListener('resize', update);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
      if (menu) menu.style.removeProperty('margin-top');
    };
  }, [saved, pathname, edge]);

  function remember(point?: Point) {
    setSaved(point);
    try {
      if (key && point) localStorage.setItem(key, JSON.stringify(point));
      else if (key) localStorage.removeItem(key);
    } catch { /* Keep the current position in memory */ }
  }

  return (
    <div
      ref={ref}
      style={position}
      className="fixed w-64 max-w-[94vw] max-h-[96dvh] rounded-2xl border bg-background text-foreground shadow-2xl overflow-auto z-[60]"
    >
      <div
        aria-label="Move call window"
        title="Drag to move · Double-click to reset"
        onDoubleClick={() => remember()}
        onLostPointerCapture={() => {
          if (drag.current) remember(drag.current);
          drag.current = undefined;
        }}
        className="grid h-6 touch-none cursor-grab place-items-center text-muted-foreground active:cursor-grabbing"
        onPointerDown={(e) => {
          const rect = ref.current!.getBoundingClientRect();
          offset.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          drag.current = clamp(ref.current!, {
            left: e.clientX - offset.current.x,
            top: e.clientY - offset.current.y,
          });
          setPosition(drag.current);
        }}
      >
        <GripHorizontal className="size-4" />
      </div>
      <div ref={slot} />
      {children}
    </div>
  );
}
