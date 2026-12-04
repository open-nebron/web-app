'use client';

import * as React from 'react';
import { WifiOff, RefreshCw } from 'lucide-react';
import { toast } from '@/components/ui/use-toast';

/**
 * Displays connection status banners ("You're offline", "Reconnecting...") and
 * surfaces live HTTP 429 rate-limit retry countdown notifications.
 */
function formatCountdown(secs: number): string {
  if (secs < 60) return `${secs}s`;
  const mins = Math.floor(secs / 60);
  const remSecs = secs % 60;
  if (mins < 60) return remSecs > 0 ? `${mins}m ${remSecs}s` : `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
}

export function NetworkStatusBanner() {
  const [status, setStatus] = React.useState<'online' | 'offline' | 'reconnecting'>('online');
  const [rateLimitSecs, setRateLimitSecs] = React.useState<number | null>(null);
  const reconnectTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setStatus('offline');
    }

    const handleOffline = () => {
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      setStatus('offline');
    };

    const handleOnline = () => {
      setStatus('reconnecting');
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = setTimeout(() => {
        setStatus('online');
      }, 2000);
    };

    const handleRateLimit = (e: Event) => {
      const detail = (e as CustomEvent<{ retryAfterSeconds?: number; message?: string }>).detail;
      const secs = Math.max(1, detail?.retryAfterSeconds ?? 15);
      setRateLimitSecs(secs);
      toast({
        variant: 'destructive',
        title: 'Too many requests',
        description: detail?.message || `Please wait ${formatCountdown(secs)} before trying again.`,
      });
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    window.addEventListener('nebron:rate-limit', handleRateLimit);

    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('nebron:rate-limit', handleRateLimit);
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
    };
  }, []);

  React.useEffect(() => {
    if (rateLimitSecs === null || rateLimitSecs <= 0) {
      if (rateLimitSecs === 0) setRateLimitSecs(null);
      return;
    }
    const timer = setTimeout(() => {
      setRateLimitSecs((prev) => (prev !== null && prev > 1 ? prev - 1 : null));
    }, 1000);
    return () => clearTimeout(timer);
  }, [rateLimitSecs]);

  if (status === 'online' && rateLimitSecs === null) return null;

  return (
    <div
      role="status"
      aria-live="assertive"
      data-testid="network-status-banner"
      className="sticky top-0 z-toast w-full"
    >
      {status === 'offline' && (
        <div className="bg-destructive text-destructive-foreground px-4 py-2 text-xs sm:text-sm font-medium flex items-center justify-center gap-2 shadow-sm">
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>You&apos;re offline. Check your internet connection.</span>
        </div>
      )}
      {status === 'reconnecting' && (
        <div className="bg-amber-500 text-amber-950 px-4 py-2 text-xs sm:text-sm font-medium flex items-center justify-center gap-2 shadow-sm">
          <RefreshCw className="w-4 h-4 shrink-0 animate-spin" />
          <span>Reconnecting...</span>
        </div>
      )}
      {status === 'online' && rateLimitSecs !== null && (
        <div className="bg-amber-500/95 text-amber-950 px-4 py-1.5 text-xs sm:text-sm font-medium flex items-center justify-center gap-2 shadow-sm">
          <span>Rate limit reached. Try again in {formatCountdown(rateLimitSecs)}.</span>
        </div>
      )}
    </div>
  );
}
