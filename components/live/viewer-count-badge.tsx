'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Eye } from 'lucide-react';
import { formatCompactViewerCount } from '@/lib/live-api';
import { cn } from '@/lib/utils';

interface ViewerCountBadgeProps {
  count: number;
  className?: string;
}

export function ViewerCountBadge({ count, className }: ViewerCountBadgeProps) {
  const [bump, setBump] = useState(false);
  const prevCountRef = useRef(count);

  useEffect(() => {
    if (prevCountRef.current < count) {
      setBump(true);
      const t = setTimeout(() => setBump(false), 320);
      prevCountRef.current = count;
      return () => clearTimeout(t);
    }
    prevCountRef.current = count;
  }, [count]);

  return (
    <span
      data-testid="live-viewer-count"
      aria-label={`${count.toLocaleString()} viewers`}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full bg-black/75 text-white px-2.5 py-1 text-xs font-semibold tabular-nums transition-transform duration-300 motion-reduce:transition-none',
        bump && 'motion-safe:scale-110 bg-primary/90',
        className
      )}
    >
      <Eye className="w-3.5 h-3.5 shrink-0" />
      <span>{formatCompactViewerCount(count)}</span>
    </span>
  );
}
