'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { getQueryClient } from '@/lib/query-client';
import { ThemeProvider } from '@/components/layout/theme-provider';
import { Toaster } from '@/components/ui/toaster';
import { GlobalActivityHost } from '@/components/chat/ActivityPlayerModal';
import {
  authApi,
  getProactiveRefreshDelayMs,
  isTransientAuthRefreshStatus,
  shouldSkipInitialRefresh,
} from '@/lib/api';
import { useAuthStore } from '@/lib/auth-store';
import { toast } from '@/components/ui/use-toast';
import { BanBanner } from '@/components/auth/ban-banner';
import { NetworkStatusBanner } from '@/components/layout/network-status-banner';
import { initAnalytics, identifyUser, resetUser } from '@/lib/analytics';
import { initWebPushOnLogin } from '@/lib/notifications';
import {
  attachIdbQueryPersister,
  clearIdbCache,
  hydrateQueryCacheFromIdb,
} from '@/lib/idb-cache';

let initAuthPromise: Promise<void> | null = null;

function AuthInitializer({ children }: { children: React.ReactNode }) {
  const setStatus = useAuthStore((s) => s.setStatus);
  const setUser = useAuthStore((s) => s.setUser);
  const clear = useAuthStore((s) => s.clear);
  const accessToken = useAuthStore((s) => s.accessToken);
  const status = useAuthStore((s) => s.status);
  const user = useAuthStore((s) => s.user);
  const pushSubscribedUserRef = React.useRef<string | null>(null);

  const router = useRouter();

  React.useEffect(() => {
    initAnalytics();
  }, []);

  React.useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === 'NEBRON_NAVIGATE' && typeof event.data.url === 'string') {
        const dest = event.data.url;
        if (dest && dest.startsWith('/')) {
          router.push(dest);
        }
      }
    };
    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [router]);

  React.useEffect(() => {
    if (status === 'unauthenticated') {
      pushSubscribedUserRef.current = null;
      void clearIdbCache();
      return;
    }
    if (status !== 'authenticated' || !user?.userId) return;
    if (pushSubscribedUserRef.current === user.userId) return;
    pushSubscribedUserRef.current = user.userId;
    initWebPushOnLogin().catch(() => {});
  }, [status, user?.userId]);

  // Persistent IndexedDB cache: hydrate chats, spaces, messages, profiles & feed instantly across restarts
  React.useEffect(() => {
    if (status !== 'authenticated' || !user?.userId) return;
    const qc = getQueryClient();
    void hydrateQueryCacheFromIdb(qc, user.userId);
    const detach = attachIdbQueryPersister(qc, user.userId);
    return () => {
      detach();
    };
  }, [status, user?.userId]);

  React.useEffect(() => {
    if (status !== 'authenticated' || !accessToken) return;
    const delayMs = getProactiveRefreshDelayMs(accessToken, 60);
    if (delayMs === null) return;
    const timer = window.setTimeout(() => {
      authApi.refresh().catch(() => {});
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [accessToken, status]);

  React.useEffect(() => {
    if (initAuthPromise) return;

    // Skip silent /refresh/cookie on unauthenticated /login, /register, or signed print pages
    // to prevent expected 401 noise in the browser console.
    if (
      typeof window !== 'undefined' &&
      useAuthStore.getState().status !== 'authenticated' &&
      shouldSkipInitialRefresh(window.location.pathname, window.location.search)
    ) {
      setStatus('unauthenticated');
      return;
    }

    initAuthPromise = (async () => {
      setStatus('loading');
      const retryDelaysMs = [1000, 2500];
      let attempt = 0;

      while (true) {
        try {
          await authApi.refresh();
          const me = await authApi.me();
          setUser({ userId: me.userId, email: me.email });
          identifyUser(me.userId, me.email);
          setStatus('authenticated');
          break;
        } catch (err: unknown) {
          const error = err as { status?: number; message?: string };
          // Retry transient 429 / 5xx / offline failures instead of clearing a valid cookie session.
          if (isTransientAuthRefreshStatus(error?.status) && attempt < retryDelaysMs.length) {
            const delay = retryDelaysMs[attempt++];
            await new Promise((resolve) => setTimeout(resolve, delay));
            continue;
          }

          if (isTransientAuthRefreshStatus(error?.status)) {
            if (error?.status === 0) {
              toast({
                variant: 'destructive',
                title: 'Connection error',
                description: 'Cannot reach server. Please check your connection.',
              });
            }
            // Keep transient failure non-destructive if retries exhausted without an explicit 401.
            setStatus('unauthenticated');
            break;
          }

          resetUser();
          clear();
          setStatus('unauthenticated');
          break;
        }
      }
      initAuthPromise = null;
    })();
  }, [setStatus, setUser, clear]);

  return (
    <>
      <NetworkStatusBanner />
      <BanBanner />
      {children}
    </>
  );
}

export function Providers({ children }: { children: React.ReactNode }) {
  const queryClient = getQueryClient();

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider
        attribute="class"
        defaultTheme="system"
        enableSystem
        disableTransitionOnChange
      >
        <AuthInitializer>
          {children}
          <GlobalActivityHost />
          <Toaster />
        </AuthInitializer>
      </ThemeProvider>
      {process.env.NODE_ENV === 'development' && (
        <ReactQueryDevtools initialIsOpen={false} />
      )}
    </QueryClientProvider>
  );
}

