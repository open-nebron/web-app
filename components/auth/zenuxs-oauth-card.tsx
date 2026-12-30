'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { getDesktopBridge } from '@/lib/desktop-bridge';
import { captureAttribution, saveReturnTo } from '@/lib/attribution';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

const DESKTOP_STATE_PREFIX = 'dsk.';

function randomString(len = 48) {
  const arr = new Uint8Array(len);
  crypto.getRandomValues(arr);
  return btoa(String.fromCharCode(...arr))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

async function sha256Base64Url(input: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return btoa(String.fromCharCode(...new Uint8Array(buf)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function ZenuxsOAuthCard() {
  const [loading, setLoading] = React.useState(false);
  const [waitingForBrowser, setWaitingForBrowser] = React.useState(false);
  const [browserUrl, setBrowserUrl] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const autoStartedRef = React.useRef(false);

  const launchBrowserHandoff = React.useCallback(async (state: string, codeChallenge: string) => {
    const cfgRes = await fetch('/api/auth-cookie/zenuxs/config');
    const cfg = (await cfgRes.json()) as {
      enabled?: boolean;
      authServer?: string;
      clientId?: string;
      scope?: string;
      redirectPath?: string;
    };
    if (!cfg.enabled || !cfg.clientId || !cfg.authServer) {
      throw new Error('Zenuxs OAuth is not configured.');
    }

    const redirectUri = `${window.location.origin}${cfg.redirectPath || '/oauth/callback'}`;
    const qs = new URLSearchParams({
      response_type: 'code',
      client_id: cfg.clientId,
      redirect_uri: redirectUri,
      scope: cfg.scope || 'openid profile email',
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
    });
    window.location.href = `${cfg.authServer.replace(/\/+$/, '')}/oauth/authorize?${qs.toString()}`;
  }, []);

  // When opened in the user's default browser from Nebron Desktop, jump straight to Zenuxs OAuth
  React.useEffect(() => {
    if (autoStartedRef.current) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('desktop_oauth') !== '1') return;
    const extState = params.get('state') || '';
    const extChallenge = params.get('code_challenge') || '';
    if (!extState.startsWith(DESKTOP_STATE_PREFIX) || !extChallenge) return;

    autoStartedRef.current = true;
    setLoading(true);
    launchBrowserHandoff(extState, extChallenge).catch((err: unknown) => {
      setError(err instanceof Error ? err.message : 'Unable to start browser sign in');
      setLoading(false);
    });
  }, [launchBrowserHandoff]);

  const startOAuth = async () => {
    setError(null);
    setLoading(true);
    try {
      const cfgRes = await fetch('/api/auth-cookie/zenuxs/config');
      const cfg = (await cfgRes.json()) as {
        enabled?: boolean;
        authServer?: string;
        clientId?: string;
        scope?: string;
        redirectPath?: string;
      };
      if (!cfg.enabled || !cfg.clientId || !cfg.authServer) {
        throw new Error('Zenuxs OAuth is not configured.');
      }

      const desktop = getDesktopBridge();
      const state = desktop ? `${DESKTOP_STATE_PREFIX}${randomString(24)}` : randomString(24);
      const codeVerifier = randomString(48);
      const codeChallenge = await sha256Base64Url(codeVerifier);
      const redirectUri = `${window.location.origin}${cfg.redirectPath || '/oauth/callback'}`;

      sessionStorage.setItem('nebron_oauth_state', state);
      sessionStorage.setItem('nebron_oauth_verifier', codeVerifier);
      sessionStorage.setItem('nebron_oauth_redirect', redirectUri);
      localStorage.setItem('nebron_oauth_state', state);
      localStorage.setItem('nebron_oauth_verifier', codeVerifier);
      localStorage.setItem('nebron_oauth_redirect', redirectUri);

      const params = new URLSearchParams(window.location.search);
      const returnTo = params.get('returnTo');
      if (returnTo && returnTo.startsWith('/') && !returnTo.startsWith('//')) {
        saveReturnTo(returnTo);
      }
      captureAttribution(params, returnTo);

      if (desktop) {
        const handoff = new URL('/login', window.location.origin);
        handoff.searchParams.set('desktop_oauth', '1');
        handoff.searchParams.set('state', state);
        handoff.searchParams.set('code_challenge', codeChallenge);
        const url = handoff.toString();
        setBrowserUrl(url);
        setWaitingForBrowser(true);
        setLoading(false);
        await desktop.openExternal(url);
        return;
      }

      const qs = new URLSearchParams({
        response_type: 'code',
        client_id: cfg.clientId,
        redirect_uri: redirectUri,
        scope: cfg.scope || 'openid profile email',
        state,
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
      });

      window.location.href = `${cfg.authServer.replace(/\/+$/, '')}/oauth/authorize?${qs.toString()}`;
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : typeof err === 'string' && err.trim()
            ? err
            : 'Unable to start sign in';
      setError(msg);
      setLoading(false);
    }
  };

  return (
    <Card className="w-full max-w-md shadow-lg border-muted">
      <CardHeader className="space-y-3 text-center">
        <div className="mx-auto w-full max-w-[260px] overflow-hidden rounded-xl bg-[#0b1222] ring-1 ring-white/10">
          <img
            src="/logo-wordmark.jpg"
            alt="Nebron by Zenuxs"
            className="w-full h-auto object-cover"
          />
        </div>
        <CardTitle className="text-2xl font-bold tracking-tight">
          Welcome to Nebron
        </CardTitle>
        <CardDescription>
          {waitingForBrowser
            ? 'Finish signing in inside your default browser — Nebron will open automatically.'
            : 'Sign in securely with your Zenuxs account'}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {error && (
          <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </div>
        )}
        <Button
          type="button"
          className="w-full h-11 font-medium"
          onClick={startOAuth}
          disabled={loading}
        >
          {loading
            ? 'Opening sign-in...'
            : waitingForBrowser
              ? 'Open Browser Again'
              : 'Continue with Zenuxs'}
        </Button>
        {waitingForBrowser && browserUrl && (
          <div className="space-y-2">
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={() => {
                navigator.clipboard
                  .writeText(browserUrl)
                  .then(() => {
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  })
                  .catch(() => undefined);
              }}
            >
              {copied ? 'Copied sign-in link!' : 'Copy Sign-In Link'}
            </Button>
            <p className="text-center text-xs text-muted-foreground">
              Browser didn&apos;t open? Copy the link above and paste it into your browser.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
