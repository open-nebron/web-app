'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Eye } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ViewerCountBadgeProps {
  count: number;
  className?: string;
}

export function ViewerCountBadge({ count, className }: ViewerCountBadgeProps) {
  const [bump, setBump] = useState(false);
  const prevCountRef = useRef(count);

  useEffect(() => {
    if (prevCountRef.current !== count) {
      prevCountRef.current = count;
      setBump(true);
      const t = setTimeout(() => setBump(false), 320);
      return () => clearTimeout(t);
    }
  }, [count]);

  return (
    <span
      data-testid="live-viewer-count"
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full bg-black/70 text-white px-2.5 py-1 text-xs font-semibold tabular-nums transition-transform duration-300',
        bump && 'scale-110 bg-primary/90',
        className
      )}
    >
      <Eye className="w-3.5 h-3.5 shrink-0" />
      <span>{count.toLocaleString()}</span>
    </span>
  );
}
