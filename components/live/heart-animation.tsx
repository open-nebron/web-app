'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Heart } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useWsClient, useWsEvent } from '@/hooks/use-ws';
import { cn } from '@/lib/utils';

interface FloatingHeart {
  id: string;
  offsetClass: string;
  colorClass: string;
}

const HEART_OFFSETS = [
  '-translate-x-5',
  '-translate-x-3',
  '-translate-x-1',
  'translate-x-0',
  'translate-x-1',
  'translate-x-3',
  'translate-x-5',
];

interface HeartAnimationProps {
  streamId: string;
  disabled?: boolean;
  showButton?: boolean;
  className?: string;
}

const HEART_COLORS = [
  'text-rose-500 fill-rose-500',
  'text-pink-500 fill-pink-500',
  'text-red-500 fill-red-500',
  'text-fuchsia-500 fill-fuchsia-500',
];

export function HeartAnimation({
  streamId,
  disabled = false,
  showButton = true,
  className,
}: HeartAnimationProps) {
  const { sendLiveHeart } = useWsClient();
  const [hearts, setHearts] = useState<FloatingHeart[]>([]);
  const batchCountRef = useRef(0);
  const batchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const spawnHearts = useCallback((count: number) => {
    const capped = Math.min(count, 8);
    const created: FloatingHeart[] = Array.from({ length: capped }).map((_, idx) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${idx}`,
      offsetClass: HEART_OFFSETS[Math.floor(Math.random() * HEART_OFFSETS.length)],
      colorClass: HEART_COLORS[Math.floor(Math.random() * HEART_COLORS.length)],
    }));
    setHearts((prev) => [...prev.slice(-24), ...created]);
    setTimeout(() => {
      const ids = new Set(created.map((c) => c.id));
      setHearts((prev) => prev.filter((h) => !ids.has(h.id)));
    }, 1800);
  }, []);

  useWsEvent('live.heart', (raw: unknown) => {
    const p = (raw as { payload?: { streamId?: string; count?: number } })?.payload ??
      (raw as { streamId?: string; count?: number });
    if (p?.streamId === streamId) {
      spawnHearts(Math.max(1, Math.min(Number(p.count) || 1, 5)));
    }
  });

  useEffect(() => {
    return () => {
      if (batchTimerRef.current) clearTimeout(batchTimerRef.current);
    };
  }, []);

  const handleTapHeart = () => {
    if (disabled) return;
    spawnHearts(1);
    batchCountRef.current += 1;
    if (!batchTimerRef.current) {
      batchTimerRef.current = setTimeout(() => {
        const count = batchCountRef.current;
        batchCountRef.current = 0;
        batchTimerRef.current = null;
        if (count > 0) {
          sendLiveHeart(streamId, count);
        }
      }, 1000);
    }
  };

  return (
    <>
      {/* Floating heart stream overlay anchored bottom-right */}
      <div
        className="pointer-events-none fixed bottom-20 right-6 z-40 h-56 w-24 overflow-visible"
        aria-hidden="true"
      >
        {hearts.map((heart) => (
          <div
            key={heart.id}
            className={cn(
              'absolute bottom-0 right-4 animate-bounce opacity-90 transition-all duration-1000',
              heart.offsetClass
            )}
          >
            <Heart className={cn('w-7 h-7 drop-shadow-md', heart.colorClass)} />
          </div>
        ))}
      </div>

      {showButton && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          onClick={handleTapHeart}
          data-testid="live-heart-btn"
          className={cn(
            'gap-1.5 text-rose-500 border-rose-500/30 hover:bg-rose-500/10 hover:text-rose-600',
            className
          )}
        >
          <Heart className="w-4 h-4 fill-rose-500" />
          Like
        </Button>
      )}
    </>
  );
}
