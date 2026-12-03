'use client';

import React, { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Heart } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useWsClient, useWsEvent } from '@/hooks/use-ws';
import { triggerHaptic } from '@/lib/haptics';
import { cn } from '@/lib/utils';

interface FloatingHeart {
  id: string;
  xDrift: number;
  rotate: number;
  colorClass: string;
}

export interface HeartAnimationHandle {
  triggerBurst: (amount?: number) => void;
}

interface HeartAnimationProps {
  streamId: string;
  disabled?: boolean;
  showButton?: boolean;
  buttonLabel?: string;
  className?: string;
}

const HEART_COLORS = [
  'text-rose-500 fill-rose-500',
  'text-pink-500 fill-pink-500',
  'text-red-500 fill-red-500',
  'text-fuchsia-500 fill-fuchsia-500',
];

export const HeartAnimation = React.forwardRef<HeartAnimationHandle, HeartAnimationProps>(
  function HeartAnimation(
    { streamId, disabled = false, showButton = true, buttonLabel = 'Like', className },
    ref
  ) {
    const { sendLiveHeart } = useWsClient();
    const prefersReducedMotion = useReducedMotion();
    const [hearts, setHearts] = useState<FloatingHeart[]>([]);
    const [burstBadge, setBurstBadge] = useState<number | null>(null);
    const secondWindowCountRef = useRef(0);
    const secondWindowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const batchCountRef = useRef(0);
    const batchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const spawnHearts = useCallback((count: number) => {
      secondWindowCountRef.current += count;
      if (!secondWindowTimerRef.current) {
        secondWindowTimerRef.current = setTimeout(() => {
          const totalInSec = secondWindowCountRef.current;
          secondWindowCountRef.current = 0;
          secondWindowTimerRef.current = null;
          if (totalInSec > 10) {
            setBurstBadge(totalInSec);
            setTimeout(() => setBurstBadge(null), 1600);
          }
        }, 1000);
      }

      const capped = Math.min(count, 8);
      const created: FloatingHeart[] = Array.from({ length: capped }).map((_, idx) => ({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${idx}`,
        xDrift: Math.round((Math.random() - 0.5) * 44),
        rotate: Math.round((Math.random() - 0.5) * 28),
        colorClass: HEART_COLORS[Math.floor(Math.random() * HEART_COLORS.length)],
      }));
      setHearts((prev) => [...prev.slice(-24), ...created]);
      setTimeout(() => {
        const ids = new Set(created.map((c) => c.id));
        setHearts((prev) => prev.filter((h) => !ids.has(h.id)));
      }, 2000);
    }, []);

    useWsEvent('live.heart', (raw: unknown) => {
      const p = (raw as { payload?: { streamId?: string; count?: number } })?.payload ??
        (raw as { streamId?: string; count?: number });
      if (p?.streamId === streamId) {
        spawnHearts(Math.max(1, Math.min(Number(p.count) || 1, 8)));
      }
    });

    const triggerHeartSend = useCallback(
      (amount = 1) => {
        if (disabled) return;
        triggerHaptic('light');
        spawnHearts(amount);
        batchCountRef.current += amount;
        if (!batchTimerRef.current) {
          batchTimerRef.current = setTimeout(() => {
            const count = batchCountRef.current;
            batchCountRef.current = 0;
            batchTimerRef.current = null;
            if (count > 0) {
              sendLiveHeart(streamId, count);
            }
          }, 900);
        }
      },
      [disabled, sendLiveHeart, spawnHearts, streamId]
    );

    useImperativeHandle(
      ref,
      () => ({
        triggerBurst: (amount = 1) => triggerHeartSend(amount),
      }),
      [triggerHeartSend]
    );

    useEffect(() => {
      return () => {
        if (batchTimerRef.current) clearTimeout(batchTimerRef.current);
        if (secondWindowTimerRef.current) clearTimeout(secondWindowTimerRef.current);
      };
    }, []);

    return (
      <>
        {/* Floating heart stream anchored bottom-right */}
        <div
          className="pointer-events-none fixed bottom-20 right-4 lg:right-8 z-50 h-60 w-28 overflow-visible flex flex-col items-end justify-end"
          aria-hidden="true"
        >
          {burstBadge && (
            <div
              data-testid="live-heart-burst-badge"
              className="mb-2 rounded-full bg-gradient-to-r from-rose-500 to-pink-500 text-white px-2.5 py-0.5 text-xs font-bold shadow-md"
            >
              +{burstBadge} hearts
            </div>
          )}

          <AnimatePresence>
            {hearts.map((heart) =>
              prefersReducedMotion ? (
                <div
                  key={heart.id}
                  className="mb-1 opacity-90"
                >
                  <Heart className={cn('w-6 h-6 drop-shadow', heart.colorClass)} />
                </div>
              ) : (
                <motion.div
                  key={heart.id}
                  initial={{ opacity: 0.95, y: 0, x: 0, scale: 0.75, rotate: 0 }}
                  animate={{
                    opacity: 0,
                    y: -190,
                    x: heart.xDrift,
                    scale: 1.15,
                    rotate: heart.rotate,
                  }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 2, ease: 'easeOut' }}
                  className="absolute bottom-0 right-3"
                >
                  <Heart className={cn('w-7 h-7 drop-shadow-md', heart.colorClass)} />
                </motion.div>
              )
            )}
          </AnimatePresence>
        </div>

        {showButton && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() => triggerHeartSend(1)}
            data-testid="live-heart-btn"
            className={cn(
              'gap-1.5 text-rose-500 border-rose-500/30 hover:bg-rose-500/10 hover:text-rose-600',
              className
            )}
          >
            <Heart className="w-4 h-4 fill-rose-500" />
            {buttonLabel && <span>{buttonLabel}</span>}
          </Button>
        )}
      </>
    );
  }
);
