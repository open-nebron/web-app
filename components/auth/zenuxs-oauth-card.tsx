'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';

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
  const [error, setError] = React.useState<string | null>(null);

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

      const state = randomString(24);
      const codeVerifier = randomString(48);
      const codeChallenge = await sha256Base64Url(codeVerifier);
      const redirectUri = `${window.location.origin}${cfg.redirectPath || '/oauth/callback'}`;

      sessionStorage.setItem('nebron_oauth_state', state);
      sessionStorage.setItem('nebron_oauth_verifier', codeVerifier);
      sessionStorage.setItem('nebron_oauth_redirect', redirectUri);

      const params = new URLSearchParams(window.location.search);
      const returnTo = params.get('returnTo');
      if (returnTo && returnTo.startsWith('/')) {
        sessionStorage.setItem('nebron_oauth_return', returnTo);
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
      setError(err instanceof Error ? err.message : 'Unable to start sign in');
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
          Sign in securely with your Zenuxs account
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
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
          {loading ? 'Redirecting to Zenuxs...' : 'Continue with Zenuxs'}
        </Button>
      </CardContent>
    </Card>
  );
}
