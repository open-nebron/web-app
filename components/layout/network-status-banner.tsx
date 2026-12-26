'use client';

import * as React from 'react';
import { Clock, WifiOff, X } from 'lucide-react';
import { useAuthStore } from '@/lib/auth-store';
import { useChatStore } from '@/lib/chat-store';
import { cn } from '@/lib/utils';

const WS_INITIAL_GRACE_MS = 15_000;
const WS_RECONNECT_GRACE_MS = 2_500;

function formatCountdown(secs: number): string {
  if (secs < 60) return `${secs}s`;
  const mins = Math.floor(secs / 60);
  const remSecs = secs % 60;
  if (mins < 60) return remSecs > 0 ? `${mins}m ${remSecs}s` : `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
}

/**
 * Surfaces a single non-intrusive popup only when disconnected or unable to
 * connect (offline, WebSocket unreachable/dropped, auth failure, or rate limit).
 */
export function NetworkStatusBanner() {
  const authStatus = useAuthStore((s) => s.status);
  const wsStatus = useChatStore((s) => s.wsStatus);

  const [isOffline, setIsOffline] = React.useState(false);
  const [wsTimedOut, setWsTimedOut] = React.useState(false);
  const [everConnected, setEverConnected] = React.useState(false);
  const [rateLimitSecs, setRateLimitSecs] = React.useState<number | null>(null);
  const [dismissedKey, setDismissedKey] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setIsOffline(true);
    }

    const handleOffline = () => setIsOffline(true);
    const handleOnline = () => setIsOffline(false);

    const handleRateLimit = (e: Event) => {
      const detail = (e as CustomEvent<{ retryAfterSeconds?: number }>).detail;
      const secs = Math.max(1, detail?.retryAfterSeconds ?? 15);
      setRateLimitSecs(secs);
      setDismissedKey(null);
    };

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    window.addEventListener('nebron:rate-limit', handleRateLimit);

    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('nebron:rate-limit', handleRateLimit);
    };
  }, []);

  React.useEffect(() => {
    if (authStatus !== 'authenticated') {
      setEverConnected(false);
      setWsTimedOut(false);
      return;
    }

    if (wsStatus === 'connected') {
      setEverConnected(true);
      setWsTimedOut(false);
      setDismissedKey(null);
      return;
    }

    if (wsStatus === 'auth-failed') {
      setWsTimedOut(true);
      return;
    }

    const delay = everConnected ? WS_RECONNECT_GRACE_MS : WS_INITIAL_GRACE_MS;
    const timer = setTimeout(() => {
      setWsTimedOut(true);
    }, delay);
    return () => clearTimeout(timer);
  }, [authStatus, wsStatus, everConnected]);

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

  const activeAlert = React.useMemo<{
    key: string;
    title: string;
    description: string;
    isRateLimit?: boolean;
  } | null>(() => {
    if (isOffline) {
      return {
        key: 'offline',
        title: 'Disconnected',
        description: "You're offline. Check your internet connection.",
      };
    }

    if (authStatus === 'authenticated') {
      if (wsStatus === 'auth-failed') {
        return {
          key: 'auth-failed',
          title: 'Unable to connect',
          description: 'Session could not authenticate. Try signing in again.',
        };
      }
      if (wsStatus !== 'connected' && wsTimedOut) {
        if (!everConnected) {
          return {
            key: `ws-initial-${wsStatus}`,
            title: 'Still connecting',
            description: 'Establishing real-time connection...',
          };
        }
        return {
          key: `ws-${wsStatus}`,
          title: wsStatus === 'disconnected' ? 'Disconnected' : 'Unable to connect',
          description: 'Lost connection to real-time server. Retrying automatically...',
        };
      }
    }

    if (rateLimitSecs !== null) {
      return {
        key: 'rate-limit',
        title: 'Rate limit reached',
        description: `Too many requests. Try again in ${formatCountdown(rateLimitSecs)}.`,
        isRateLimit: true,
      };
    }

    return null;
  }, [isOffline, authStatus, wsStatus, everConnected, wsTimedOut, rateLimitSecs]);

  if (!activeAlert || dismissedKey === activeAlert.key) return null;

  return (
    <div
      role="status"
      aria-live="assertive"
      data-testid="network-status-banner"
      className="fixed bottom-20 md:bottom-5 right-4 sm:right-6 z-toast max-w-sm animate-in fade-in-0 slide-in-from-bottom-2 duration-200"
    >
      <div className="flex items-start gap-3 rounded-xl border border-[color:var(--home-hairline)] bg-card/95 backdrop-blur-xl px-4 py-3 shadow-[0_14px_38px_-10px_rgba(0,0,0,0.42)] dark:shadow-[0_18px_44px_-8px_rgba(0,0,0,0.88)]">
        <div
          className={cn(
            'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border',
            activeAlert.isRateLimit
              ? 'border-amber-500/30 bg-amber-500/10 text-amber-500'
              : 'border-destructive/30 bg-destructive/10 text-destructive'
          )}
        >
          {activeAlert.isRateLimit ? (
            <Clock className="h-3.5 w-3.5" />
          ) : (
            <WifiOff className="h-3.5 w-3.5" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="font-display text-xs font-semibold text-foreground leading-tight">
            {activeAlert.title}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground leading-snug">
            {activeAlert.description}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setDismissedKey(activeAlert.key)}
          aria-label="Dismiss connection notice"
          data-testid="network-status-dismiss"
          className="-mr-1 -mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
