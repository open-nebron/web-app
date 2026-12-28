'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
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
import { useToast } from '@/components/ui/use-toast';
import {
  buildZenuxsConnectUrl,
  connectionsApi,
  formatSocialCount,
  SOCIAL_PROVIDER_META,
} from '@/lib/connections-api';
import type { ConnectedSocialAccount, SocialConnectionProvider } from '@/lib/types';

const PROVIDERS: SocialConnectionProvider[] = ['youtube', 'github', 'x', 'linkedin', 'facebook'];

function ProviderIcon({ provider, className }: { provider: SocialConnectionProvider; className?: string }) {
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

function ConnectionsSettingsInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const handledProofRef = React.useRef<string | null>(null);

  const { data: connections = [], isLoading } = useQuery<ConnectedSocialAccount[]>({
    queryKey: ['my-connections'],
    queryFn: () => connectionsApi.listMine(),
    staleTime: 30_000,
  });

  const verifyMutation = useMutation({
    mutationFn: (proof: string) => connectionsApi.verifyProof(proof),
    onSuccess: (res) => {
      queryClient.setQueryData(['my-connections'], res.connections);
      void queryClient.invalidateQueries({ queryKey: ['profile'] });
      void queryClient.invalidateQueries({ queryKey: ['me'] });
      toast({
        title: `${SOCIAL_PROVIDER_META[res.connection.provider].label} connected`,
        description: `Verified signature for @${res.connection.username.replace(/^@/, '')}. Now displayed on your profile.`,
      });
    },
    onError: (err: unknown) => {
      const message = err instanceof Error ? err.message : 'Signature verification failed.';
      toast({
        variant: 'destructive',
        title: 'Verification failed',
        description: message,
      });
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: (provider: SocialConnectionProvider) => connectionsApi.disconnect(provider),
    onSuccess: (res, provider) => {
      queryClient.setQueryData(['my-connections'], res.connections);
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

  // Automatically verify RS256-signed proof returned by Zenuxs Connect
  React.useEffect(() => {
    const proof = searchParams.get('proof');
    const errParam = searchParams.get('error');
    if (errParam) {
      toast({
        variant: 'destructive',
        title: 'Connection canceled',
        description: errParam,
      });
      router.replace('/settings/connections');
      return;
    }
    if (proof && handledProofRef.current !== proof) {
      handledProofRef.current = proof;
      router.replace('/settings/connections');
      verifyMutation.mutate(proof);
    }
  }, [searchParams, router, toast, verifyMutation]);

  const handleConnect = (provider: SocialConnectionProvider) => {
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
          Link your verified social accounts via Zenuxs OAuth. Connected badges appear automatically on your profile.
        </p>
      </div>

      <Card className="border-emerald-500/20 bg-emerald-500/5">
        <CardContent className="flex items-start gap-3 p-4">
          <ShieldCheck className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
          <div className="text-xs text-muted-foreground leading-relaxed">
            <span className="font-semibold text-foreground">Cryptographically verified (RS256):</span>{' '}
            Every connection proof is signed by Zenuxs Auth and verified against its public JWKS before being saved. No third-party access tokens are exposed or stored on your profile.
          </div>
        </CardContent>
      </Card>

      {verifyMutation.isPending ? (
        <Card>
          <CardContent className="flex items-center gap-3 p-4 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
            Verifying connection signature...
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-3">
        {PROVIDERS.map((provider) => {
          const meta = SOCIAL_PROVIDER_META[provider];
          const account = connectedByProvider.get(provider);
          const count = formatSocialCount(account?.count);

          return (
            <Card key={provider} className="overflow-hidden">
              <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0 p-4">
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
                          <BadgeCheck className="h-3 w-3 text-sky-400" />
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
                        disabled={verifyMutation.isPending}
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
                      disabled={verifyMutation.isPending}
                    >
                      Connect
                    </Button>
                  )}
                </div>
              </CardHeader>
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
