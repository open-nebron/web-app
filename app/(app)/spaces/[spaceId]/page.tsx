'use client';

import React, { useEffect } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Loader2, Settings, AlertCircle, Lock, Globe, Users, Clock } from 'lucide-react';
import { useRequestJoinSpace, useSpaceDetail, spacesQueryKeys } from '@/hooks/useSpaces';
import { spacesApi } from '@/lib/spaces-api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { toast } from '@/components/ui/use-toast';

export default function SpaceIndexPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const spaceId = params?.spaceId as string;
  const welcomeFlag = searchParams?.get('welcome') === '1';
  const { data: detail, isLoading, isError, error } = useSpaceDetail(spaceId);

  const { data: preview } = useQuery({
    queryKey: spacesQueryKeys.preview(spaceId),
    queryFn: () => spacesApi.getSpacePreview(spaceId),
    enabled: Boolean(spaceId) && isError,
    retry: false,
  });

  const requestJoinMutation = useRequestJoinSpace();

  useEffect(() => {
    if (!detail) return;
    const firstText = detail.channels.find(
      (c) => c.kind === 'text' || c.kind === 'announcement' || c.kind === 'forum'
    );
    const target = firstText || detail.channels[0];
    if (target) {
      router.replace(
        `/spaces/${spaceId}/channels/${target.id}${welcomeFlag ? '?welcome=1' : ''}`
      );
    }
  }, [detail, spaceId, router, welcomeFlag]);

  if (isLoading) {
    return (
      <div className="flex h-[80vh] items-center justify-center text-muted-foreground gap-2 text-sm">
        <Loader2 className="w-4 h-4 animate-spin" /> Loading space...
      </div>
    );
  }

  if (isError && preview && !preview.joined) {
    const handleRequestOrJoin = async () => {
      try {
        const res = await requestJoinMutation.mutateAsync(spaceId);
        if (res.joined) {
          toast({ title: `Joined ${preview.name}` });
        } else {
          toast({ title: 'Join request sent', description: 'An admin will review your request.' });
        }
      } catch (err: unknown) {
        toast({
          variant: 'destructive',
          title: 'Request failed',
          description: err instanceof Error ? err.message : 'Unable to join',
        });
      }
    };

    return (
      <div className="flex h-[80vh] items-center justify-center p-6">
        <Card className="max-w-md w-full">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle className="text-xl">{preview.name}</CardTitle>
              <Badge variant="outline" className="capitalize gap-1">
                {preview.visibility === 'private' ? (
                  <Lock className="w-3 h-3" />
                ) : (
                  <Globe className="w-3 h-3" />
                )}
                {preview.visibility}
              </Badge>
            </div>
            <CardDescription>
              <span className="inline-flex items-center gap-1.5 mr-3">
                <Users className="w-3.5 h-3.5" /> {preview.memberCount} members
              </span>
              <span>{preview.onlineCount} online</span>
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {preview.description || 'You are not a member of this space yet.'}
            </p>
            <div className="flex items-center gap-2 flex-wrap">
              {preview.visibility === 'open' ? (
                <>
                  <Button
                    type="button"
                    disabled={requestJoinMutation.isPending}
                    onClick={handleRequestOrJoin}
                    data-testid="space-preview-join-btn"
                  >
                    {requestJoinMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                    Join Community
                  </Button>
                  <Button variant="secondary" asChild>
                    <Link href={`/community/${spaceId}`}>Browse Channels</Link>
                  </Button>
                </>
              ) : preview.visibility === 'public' ? (
                <Button
                  type="button"
                  disabled={requestJoinMutation.isPending}
                  onClick={handleRequestOrJoin}
                  data-testid="space-preview-join-btn"
                >
                  {requestJoinMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                  Join Space
                </Button>
              ) : preview.visibility === 'private' ? (
                preview.pendingRequest ? (
                  <Button type="button" variant="secondary" disabled className="gap-1.5">
                    <Clock className="w-4 h-4" /> Request Pending
                  </Button>
                ) : (
                  <Button
                    type="button"
                    disabled={requestJoinMutation.isPending}
                    onClick={handleRequestOrJoin}
                    data-testid="space-request-join-btn"
                  >
                    {requestJoinMutation.isPending && (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    )}
                    Request to Join
                  </Button>
                )
              ) : (
                <p className="text-xs text-muted-foreground">
                  This space is unlisted and requires an invite link to join.
                </p>
              )}
              <Button asChild variant="outline">
                <Link href="/explore/spaces">Discover Spaces</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isError || !detail) {
    return (
      <div className="flex h-[80vh] flex-col items-center justify-center p-6 text-center space-y-3">
        <AlertCircle className="w-8 h-8 text-destructive" />
        <h2 className="text-lg font-semibold">Cannot open space</h2>
        <p className="text-sm text-muted-foreground max-w-sm">
          {error instanceof Error ? error.message : 'Space not found or you are not a member.'}
        </p>
        <Button asChild variant="outline">
          <Link href="/">Return Home</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="flex h-[80vh] flex-col items-center justify-center p-6 text-center space-y-3">
      <h2 className="text-xl font-bold">{detail.space.name}</h2>
      <p className="text-sm text-muted-foreground">
        No visible channels found yet in this space.
      </p>
      <Button asChild variant="outline">
        <Link href={`/spaces/${spaceId}/settings`}>
          <Settings className="w-4 h-4 mr-2" /> Open Space Settings
        </Link>
      </Button>
    </div>
  );
}
