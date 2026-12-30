'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { authApi } from '@/lib/api';
import { useAuthStore } from '@/lib/auth-store';
import { getDesktopBridge } from '@/lib/desktop-bridge';
import { clearReturnTo, readAttribution, readReturnTo } from '@/lib/attribution';
import { Button } from '@/components/ui/button';

const DESKTOP_STATE_PREFIX = 'dsk.';

function readOAuthValue(key: string): string {
  return sessionStorage.getItem(key) || localStorage.getItem(key) || '';
}

function clearOAuthValues() {
  for (const key of [
    'nebron_oauth_state',
    'nebron_oauth_verifier',
    'nebron_oauth_redirect',
    'nebron_oauth_return',
  ]) {
    sessionStorage.removeItem(key);
    localStorage.removeItem(key);
  }
}

export default function OAuthCallbackPage() {
  const router = useRouter();
  const [error, setError] = React.useState<string | null>(null);
  const [desktopDeepLink, setDesktopDeepLink] = React.useState<string | null>(null);
  const ranRef = React.useRef(false);

  React.useEffect(() => {
    if (ranRef.current) return;
    ranRef.current = true;

    (async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const oauthError = params.get('error_description') || params.get('error');
        if (oauthError) throw new Error(oauthError);

        const code = params.get('code');
        const state = params.get('state') || '';
        if (!code) throw new Error('Missing authorization code from Zenuxs.');

        const savedState = readOAuthValue('nebron_oauth_state');
        const codeVerifier = readOAuthValue('nebron_oauth_verifier');
        const hasMatchingLocalPkce = Boolean(codeVerifier && savedState && savedState === state);
        const inTauriWebview =
          Boolean(getDesktopBridge()) ||
          Boolean((window as unknown as { __TAURI__?: unknown }).__TAURI__) ||
          Boolean((window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__);

        // If this OAuth flow was started from Nebron Desktop and returned in the system browser
        // (i.e. NOT inside Tauri and NOT the window holding the matching PKCE verifier),
        // hand the single-use code straight back to the desktop app via nebron:///oauth/callback.
        if (state.startsWith(DESKTOP_STATE_PREFIX) && !inTauriWebview && !hasMatchingLocalPkce) {
          const qs = new URLSearchParams({ code, state });
          const deepLink = `nebron:///oauth/callback?${qs.toString()}`;
          setDesktopDeepLink(deepLink);
          window.location.href = deepLink;
          return;
        }

        const redirectUri =
          readOAuthValue('nebron_oauth_redirect') ||
          `${window.location.origin}/oauth/callback`;
        const returnTo = readReturnTo() || '/';
        const attribution = readAttribution();

        clearOAuthValues();
        clearReturnTo();

        if (savedState && state !== savedState) {
          throw new Error('Invalid OAuth state. Please try signing in again.');
        }

        const res = await fetch('/api/auth-cookie/zenuxs/exchange', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            code,
            codeVerifier,
            redirectUri,
            ...(attribution ? { attribution } : {}),
          }),
        });

        const data = (await res.json().catch(() => ({}))) as {
          accessToken?: string;
          message?: string;
          error?: { message?: string } | string;
        };

        if (!res.ok || !data.accessToken) {
          const msg =
            (typeof data.error === 'string' ? data.error : data.error?.message) ||
            data.message ||
            'Failed to complete Zenuxs sign-in.';
          throw new Error(msg);
        }

        useAuthStore.getState().setAccessToken(data.accessToken);
        try {
          const meData = await authApi.me();
          useAuthStore.getState().setUser({ userId: meData.userId, email: meData.email });
        } catch {
          // Proceed if token is valid
        }
        useAuthStore.getState().setStatus('authenticated');
        router.replace(returnTo.startsWith('/') ? returnTo : '/');
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'OAuth sign-in failed');
      }
    })();
  }, [router]);

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md rounded-lg border bg-card p-6 text-center shadow-lg space-y-4">
        <img
          src="/logo-icon.jpg"
          alt="Nebron"
          className="mx-auto h-12 w-12 rounded-xl object-cover ring-1 ring-white/10"
        />
        <h1 className="text-xl font-semibold">
          {error
            ? 'Sign-in failed'
            : desktopDeepLink
              ? 'Opening Nebron Desktop...'
              : 'Signing you in with Zenuxs...'}
        </h1>
        {error ? (
          <>
            <p className="text-sm text-destructive">{error}</p>
            <Button onClick={() => router.replace('/login')} className="w-full">
              Back to Sign In
            </Button>
          </>
        ) : desktopDeepLink ? (
          <>
            <p className="text-sm text-muted-foreground">
              You&apos;re signed in! Return to Nebron Desktop, or click the button below if it didn&apos;t open automatically.
            </p>
            <Button asChild className="w-full">
              <a href={desktopDeepLink}>Open Nebron Desktop</a>
            </Button>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Completing OAuth verification…</p>
        )}
      </div>
    </div>
  );
}
