'use client';
import { Gamepad2, Music2 } from 'lucide-react';

import { ActivitySettings, ProviderSharing } from '@/components/profile/activity-settings';
import { apiFetch } from '@/lib/api';
import type { ActivityProvider } from '@/lib/live-activity';
import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BadgeCheck,
  ExternalLink,
  Github,
  Globe,
  Link2,
  Linkedin,
  Loader2,
  ShieldCheck,
  Trash2,
  Youtube,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { toast } from '@/components/ui/use-toast';
import {
  buildZenuxsConnectUrl,
  connectionsApi,
  formatSocialCount,
  SOCIAL_PROVIDER_META,
} from '@/lib/connections-api';
import type { ConnectedSocialAccount, SocialConnectionProvider } from '@/lib/types';

const PROVIDERS: SocialConnectionProvider[] = ['spotify', 'steam', 'youtube', 'github', 'x', 'linkedin', 'facebook'];

function ProviderIcon({ provider, className }: { provider: SocialConnectionProvider; className?: string }) {
  if (provider === 'spotify') return <Music2 className={className} />;
  if (provider === 'steam') return <Gamepad2 className={className} />;
  if (provider === 'youtube') return <Youtube className={className} />;
  if (provider === 'github') return <Github className={className} />;
  if (provider === 'linkedin') return <Linkedin className={className} />;
  if (provider === 'x') {
    return (
      <span className={`font-bold text-sm leading-none inline-flex items-center justify-center ${className ?? ''}`}>
        𝕏
      </span>
    );
  }
  return <Globe className={className} />;
}

function spotifyFailure(reason: string | null) {
  switch (reason) {
    case 'denied': return 'Spotify authorization was canceled. Choose Connect to try again.';
    case 'expired': return 'This connection request expired or was already used. Start a new connection below.';
    case 'access': return 'Spotify denied profile access after approval. If the app is in development mode, its owner should check your Spotify account in the dashboard under User Management.';
    case 'busy': return 'Spotify is temporarily unavailable or limiting requests. Wait a few minutes before reconnecting.';
    case 'permissions': return 'Spotify did not grant playback access. Reconnect and allow access to your playback state.';
    case 'token': return 'Spotify could not exchange the authorization code. Start a fresh connection. If it repeats, ask the app owner to check the Spotify credentials and redirect URI.';
    case 'profile': return 'Zenuxs could not read your Spotify profile. Try again in a few minutes.';
    case 'save': return 'Zenuxs could not save the connection. Try again later.';
    default: return 'Spotify did not finish connecting. Start a fresh connection below.';
  }
}

function ConnectionsSettingsInner() {
  const [spotifyError, setSpotifyError] = React.useState<string | null>(null);
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const { data: connections = [], isLoading } = useQuery<ConnectedSocialAccount[]>({
    queryKey: ['my-connections'],
    queryFn: () => connectionsApi.listMine(),
    staleTime: 30_000,
  });

  const { data: availability, isLoading: checking } = useQuery({
    queryKey: ['activity-providers'],
    queryFn: () => apiFetch<{ providers: ActivityProvider[] }>('/api/core/me/activity/providers'),
    staleTime: 60000, retry: false,
  });
  const start = useMutation({
    mutationFn: (provider: ActivityProvider) => apiFetch<{ url: string }>('/api/core/me/activity/connect', {
      method: 'POST', body: JSON.stringify({ provider }),
    }),
    onSuccess: ({ url }) => window.location.assign(url),
    onError: () => toast({ title: 'Connection unavailable. Please try again later.', variant: 'destructive' }),
  });

  const verifyMutation = useMutation({
    mutationFn: (proof: string) => connectionsApi.verifyProof(proof),
    onSuccess: (res) => {
      queryClient.setQueryData(['my-connections'], res.connections);
      void queryClient.invalidateQueries({ queryKey: ['live-activity'] });
      void queryClient.invalidateQueries({ queryKey: ['profile'] });
      void queryClient.invalidateQueries({ queryKey: ['me'] });
      toast({
        title: `${SOCIAL_PROVIDER_META[res.connection.provider].label} connected`,
        description: `@${res.connection.username.replace(/^@/, '')} is now on your profile.`,
      });
    },
    onError: (err: unknown) => {
      const message = err instanceof Error ? err.message : 'Signature verification failed.';
      toast({
        variant: 'destructive',
        title: 'Connection failed',
        description: message,
      });
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: (provider: SocialConnectionProvider) => connectionsApi.disconnect(provider),
    onSuccess: (res, provider) => {
      queryClient.setQueryData(['my-connections'], res.connections);
      void queryClient.invalidateQueries({ queryKey: ['live-activity'] });
      void queryClient.invalidateQueries({ queryKey: ['profile'] });
      void queryClient.invalidateQueries({ queryKey: ['me'] });
      toast({
        title: `${SOCIAL_PROVIDER_META[provider].label} disconnected`,
        description: 'Removed from your profile.',
      });
    },
    onError: () => {
      toast({
        variant: 'destructive',
        title: 'Could not disconnect',
        description: 'Please try again.',
      });
    },
  });

  const verifyProof = verifyMutation.mutate;
  React.useEffect(() => {
    // Consume the current URL synchronously, before a toast or mutation can
    // trigger another render. A second effect pass sees the cleaned URL.
    const url = new URL(window.location.href);
    const fragment = new URLSearchParams(url.hash.slice(1));
    const proof = fragment.get('activityProof') || url.searchParams.get('proof');
    const error = url.searchParams.get('error');
    if (!error && !proof) return;

    const reason = url.searchParams.get('reason');
    url.searchParams.delete('reason');
    url.searchParams.delete('proof');
    url.searchParams.delete('error');
    if (fragment.has('activityProof')) url.hash = '';
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);

    if (error === 'spotify_connection_failed') {
      setSpotifyError(spotifyFailure(reason));
    } else if (error) {
      const provider = error === 'steam_connection_failed' ? 'Steam' : null;
      toast({
        variant: 'destructive',
        title: provider ? "Couldn’t connect " + provider : "Connection canceled",
        description: 'Try connecting again and approve the requested permissions.',
      });
    } else if (proof) {
      setSpotifyError(null);
      verifyProof(proof);
    }
  }, [searchParams, verifyProof]);

  const handleConnect = (provider: SocialConnectionProvider) => {
    if (provider === 'steam' || provider === 'spotify') {
      start.mutate(provider);
      return;
    }
    const redirectTo = `${window.location.origin}/settings/connections`;
    window.location.href = buildZenuxsConnectUrl(provider, redirectTo);
  };

  const connectedByProvider = new Map(connections.map((c) => [c.provider, c]));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Link2 className="h-6 w-6 text-primary" />
          Connections
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Connect music, games and social accounts to your Nebron profile.
        </p>
      </div>

      <p className="text-xs text-muted-foreground flex items-center gap-1.5">
        <ShieldCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
        Zenuxs verifies your account. Live sharing stays off until you turn it on.
      </p>

      {spotifyError && (
        <div role="alert" className="rounded-xl border bg-card p-4 text-sm">
          <h2 className="font-semibold">Couldn’t connect Spotify</h2>
          <p className="mt-1 text-muted-foreground">{spotifyError}</p>
          <Button size="sm" className="mt-3" disabled={start.isPending || verifyMutation.isPending}
            onClick={() => handleConnect('spotify')}>Reconnect Spotify</Button>
        </div>
      )}

      {verifyMutation.isPending ? (
        <Card>
          <CardContent className="flex items-center gap-3 p-4 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
            Verifying connection signature...
          </CardContent>
        </Card>
      ) : null}

      <ActivitySettings />
      <div className="grid gap-3">
        {PROVIDERS.map((provider) => {
          const meta = SOCIAL_PROVIDER_META[provider];
          const account = connectedByProvider.get(provider);
          const activity = provider === 'steam' || provider === 'spotify' ? provider : null;
          const unavailable = Boolean(activity && !availability?.providers?.includes(activity));
          const count = formatSocialCount(account?.count);

          return (
            <Card key={provider} className="overflow-hidden">
              <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 space-y-0 p-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                    style={{ backgroundColor: `${meta.accent}1f`, color: meta.accent }}
                  >
                    <ProviderIcon provider={provider} className="h-5 w-5" />
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <CardTitle className="text-base">{meta.label}</CardTitle>
                      {account ? (
                        <Badge variant="secondary" className="gap-1 text-[10px] font-medium">
                          <BadgeCheck className="h-3 w-3 text-emerald-400" />
                          Verified
                        </Badge>
                      ) : null}
                    </div>
                    {account ? (
                      <div className="flex items-center gap-2 mt-0.5 text-xs text-muted-foreground flex-wrap">
                        <span className="font-medium text-foreground truncate max-w-[200px]">
                          @{account.username.replace(/^@/, '')}
                        </span>
                        {count ? (
                          <span className="font-mono">
                            · {count} {meta.countLabel}
                          </span>
                        ) : null}
                        {account.profileUrl ? (
                          <a
                            href={account.profileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-0.5 text-primary hover:underline"
                          >
                            View <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : null}
                      </div>
                    ) : (
                      <CardDescription className="text-xs mt-0.5">
                        {meta.description}
                      </CardDescription>
                    )}
                  </div>
                </div>

                <div className="shrink-0 flex items-center gap-2">
                  {isLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                  ) : account ? (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleConnect(provider)}
                        disabled={unavailable || start.isPending || verifyMutation.isPending}
                      >
                        Refresh
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive hover:bg-destructive/10"
                        disabled={disconnectMutation.isPending}
                        onClick={() => disconnectMutation.mutate(provider)}
                        aria-label={`Disconnect ${meta.label}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </>
                  ) : (
                    <Button
                      size="sm"
                      onClick={() => handleConnect(provider)}
                      disabled={unavailable || start.isPending || verifyMutation.isPending}
                    >
                      {unavailable ? (checking ? 'Checking…' : 'Unavailable') : 'Connect'}
                    </Button>
                  )}
                </div>
              </CardHeader>
              {activity && account && <ProviderSharing provider={activity} />}
            </Card>
          );
        })}
      </div>
    </div>
  );
}

export default function ConnectionsSettingsPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          Loading connections...
        </div>
      }
    >
      <ConnectionsSettingsInner />
    </React.Suspense>
  );
}
