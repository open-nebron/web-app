'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useJoinInvite } from '@/hooks/useSpaces';
import { spacesApi } from '@/lib/spaces-api';
import { apiFetch } from '@/lib/api';
import { captureAttribution, clearAttribution, readAttribution } from '@/lib/attribution';
import { toast } from '@/components/ui/use-toast';
import { Users, Loader2, AlertCircle, CheckCircle2 } from 'lucide-react';

interface SpaceJoinViaLinkProps {
  code: string;
}

interface InvitePreviewSpace {
  id: string;
  name: string;
  description: string | null;
  iconUrl: string | null;
  bannerUrl: string | null;
  memberCount: number;
  onlineCount: number;
  verified: boolean;
  category: string | null;
  visibility: string;
}

export function SpaceJoinViaLink({ code }: SpaceJoinViaLinkProps) {
  const router = useRouter();
  const joinMutation = useJoinInvite();
  const [status, setStatus] = useState<'loading' | 'prompt' | 'joining' | 'success' | 'error'>('loading');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [preview, setPreview] = useState<InvitePreviewSpace | null>(null);

  useEffect(() => {
    let cancelled = false;
    // Capture invite code / platform attribution right away
    try {
      captureAttribution(new URLSearchParams(window.location.search), window.location.pathname);
    } catch {
      // ignore
    }

    async function loadPreview() {
      try {
        const res = await spacesApi.getInvitePreview(code);
        if (!cancelled) {
          setPreview(res.space);
          setStatus('prompt');
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setStatus('error');
          const errObj = err as { message?: string; data?: { error?: { message?: string } } };
          setErrorMessage(
            errObj?.data?.error?.message ||
              errObj?.message ||
              'This invite link is invalid, expired, or revoked.'
          );
        }
      }
    }

    void loadPreview();
    return () => {
      cancelled = true;
    };
  }, [code]);

  const handleJoin = async () => {
    setStatus('joining');
    try {
      const res = await joinMutation.mutateAsync(code);
      const attr = readAttribution();
      // Best-effort write-once signup attribution for Admin Panel
      apiFetch('/api/core/users/me/attribution', {
        method: 'POST',
        body: JSON.stringify({
          platform: attr?.platform || 'space_invite',
          referrer: attr?.referrer,
          inviteCode: code,
          spaceId: res.space.id,
          spaceName: res.space.name,
        }),
      }).catch(() => undefined);
      clearAttribution();

      const joinedSpace = res.space as unknown as {
        id: string;
        name: string;
        description?: string | null;
        iconUrl?: string | null;
        bannerUrl?: string | null;
        memberCount?: number;
        verified?: boolean;
        category?: string | null;
        visibility?: string;
      };
      setPreview((prev) => prev || {
        id: joinedSpace.id,
        name: joinedSpace.name,
        description: joinedSpace.description ?? null,
        iconUrl: joinedSpace.iconUrl ?? null,
        bannerUrl: joinedSpace.bannerUrl ?? null,
        memberCount: joinedSpace.memberCount ?? 1,
        onlineCount: 0,
        verified: Boolean(joinedSpace.verified),
        category: joinedSpace.category ?? null,
        visibility: joinedSpace.visibility ?? 'unlisted',
      });
      setStatus('success');
      toast({
        title: res.alreadyMember ? 'Already a member' : 'Joined space',
        description: `Welcome to ${res.space.name}!`,
      });
      router.replace(
        res.alreadyMember ? `/spaces/${res.space.id}` : `/spaces/${res.space.id}?welcome=1`
      );
    } catch (err: unknown) {
      setStatus('error');
      const errObj = err as { message?: string; data?: { error?: { message?: string } } };
      setErrorMessage(
        errObj?.data?.error?.message ||
          errObj?.message ||
          'This invite link is invalid, expired, or revoked.'
      );
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <Card className="w-full max-w-md overflow-hidden text-center shadow-2xl border-white/10">
        {preview?.bannerUrl && (
          <div className="h-24 w-full overflow-hidden bg-muted">
            <img
              src={preview.bannerUrl}
              alt=""
              className="h-full w-full object-cover"
            />
          </div>
        )}
        <CardHeader className="space-y-3">
          <div className="mx-auto flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl bg-primary/10 text-primary ring-2 ring-background shadow-md">
            {status === 'loading' || status === 'joining' ? (
              <Loader2 className="h-7 w-7 animate-spin" />
            ) : status === 'error' ? (
              <AlertCircle className="h-7 w-7 text-destructive" />
            ) : preview?.iconUrl ? (
              <img src={preview.iconUrl} alt={preview.name} className="h-full w-full object-cover" />
            ) : (
              <Users className="h-7 w-7" />
            )}
          </div>
          <div className="space-y-1">
            {status === 'prompt' && (
              <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                You&apos;ve been invited to join
              </p>
            )}
            <CardTitle className="flex items-center justify-center gap-1.5 text-xl">
              {status === 'loading'
                ? 'Loading invite…'
                : status === 'joining'
                ? 'Joining space…'
                : status === 'error'
                ? 'Could not join space'
                : status === 'success'
                ? `Joined ${preview?.name || 'Space'}!`
                : preview?.name || 'Space'}
              {preview?.verified && status !== 'error' && (
                <CheckCircle2 className="h-4 w-4 text-primary" />
              )}
            </CardTitle>
          </div>
          <CardDescription>
            {status === 'loading'
              ? 'Checking invite details…'
              : status === 'joining'
              ? 'Setting up your access and channels…'
              : status === 'error'
              ? errorMessage
              : status === 'success'
              ? 'Redirecting into channels…'
              : preview?.description || 'Join this community on Nebron.'}
          </CardDescription>
          {status === 'prompt' && preview && (
            <div className="flex items-center justify-center gap-4 pt-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                {preview.onlineCount} Online
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-muted-foreground/50" />
                {preview.memberCount} Members
              </span>
            </div>
          )}
        </CardHeader>

        {status === 'prompt' && (
          <CardContent className="flex flex-col gap-2 pt-2">
            <Button className="w-full" size="lg" onClick={handleJoin}>
              Join {preview?.name || 'Space'}
            </Button>
            <Button variant="ghost" className="w-full text-xs text-muted-foreground" onClick={() => router.replace('/')}>
              Not now
            </Button>
          </CardContent>
        )}

        {status === 'error' && (
          <CardContent className="pt-2">
            <Button className="w-full text-xs" onClick={() => router.replace('/')}>
              Return Home
            </Button>
          </CardContent>
        )}
      </Card>
    </div>
  );
}
