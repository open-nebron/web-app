'use client';

import React, { useEffect, useRef, useState } from 'react';
import { create } from 'zustand';
import { GripHorizontal } from 'lucide-react';

export type DockKind = 'space' | 'call';
export const useVideoSlot = create<Record<DockKind, HTMLDivElement | null>>(() => ({
  space: null,
  call: null,
}));

export function FloatingCall({ kind, children }: { kind: DockKind; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const offset = useRef({ x: 0, y: 0 });
  const [position, setPosition] = useState<{ left: number; top: number }>();
  useEffect(() => {
    useVideoSlot.setState({ [kind]: slot.current });
    const reset = () => setPosition(undefined);
    window.addEventListener('resize', reset);
    return () => {
      useVideoSlot.setState({ [kind]: null });
      window.removeEventListener('resize', reset);
    };
  }, [kind]);
  return (
    <div
      ref={ref}
      style={position}
      className={
        'fixed w-64 max-w-[94vw] rounded-2xl border bg-background text-foreground shadow-2xl overflow-hidden z-[60] ' +
        (position ? '' : kind === 'space' ? 'right-3 top-20' : 'right-3 bottom-24')
      }
    >
      <div
        aria-label="Move call window"
        className="grid h-6 touch-none cursor-grab place-items-center text-muted-foreground active:cursor-grabbing"
        onPointerDown={(e) => {
          const rect = ref.current!.getBoundingClientRect();
          offset.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const box = ref.current!;
          setPosition({
            left: Math.max(0, Math.min(innerWidth - box.offsetWidth, e.clientX - offset.current.x)),
            top: Math.max(0, Math.min(innerHeight - box.offsetHeight, e.clientY - offset.current.y)),
          });
        }}
      >
        <GripHorizontal className="size-4" />
      </div>
      <div ref={slot} />
      {children}
    </div>
  );
}
