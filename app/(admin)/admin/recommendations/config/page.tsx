'use client';

import * as React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { recommendationAdminApi } from '@/lib/social-api';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/use-toast';
import { Sliders, Trash2, Save, Loader2 } from 'lucide-react';

export default function AdminRecommendationConfigPage() {
  const queryClient = useQueryClient();
  const { data: config, isLoading } = useQuery({
    queryKey: ['admin', 'recommendations', 'config'],
    queryFn: () => recommendationAdminApi.getConfig(),
  });

  const [following, setFollowing] = React.useState('0.4');
  const [similarity, setSimilarity] = React.useState('0.3');
  const [trending, setTrending] = React.useState('0.2');
  const [discovery, setDiscovery] = React.useState('0.1');
  const [coldStartThreshold, setColdStartThreshold] = React.useState('5');
  const [cacheTtlSeconds, setCacheTtlSeconds] = React.useState('300');

  React.useEffect(() => {
    if (config) {
      setFollowing(String(config.feedBlend.following));
      setSimilarity(String(config.feedBlend.similarity));
      setTrending(String(config.feedBlend.trending));
      setDiscovery(String(config.feedBlend.discovery));
      setColdStartThreshold(String(config.coldStartThreshold));
      setCacheTtlSeconds(String(config.cacheTtlSeconds));
    }
  }, [config]);

  const fNum = Number(following) || 0;
  const sNum = Number(similarity) || 0;
  const tNum = Number(trending) || 0;
  const dNum = Number(discovery) || 0;
  const weightSum = fNum + sNum + tNum + dNum;
  const sumValid = Math.abs(weightSum - 1.0) <= 0.01;

  const saveMutation = useMutation({
    mutationFn: () =>
      recommendationAdminApi.updateConfig({
        feedBlend: {
          following: fNum,
          similarity: sNum,
          trending: tNum,
          discovery: dNum,
        },
        coldStartThreshold: Number(coldStartThreshold),
        cacheTtlSeconds: Number(cacheTtlSeconds),
      }),
    onSuccess: () => {
      toast({ title: 'Recommendation tuning configuration saved' });
      queryClient.invalidateQueries({ queryKey: ['admin', 'recommendations', 'config'] });
    },
    onError: (err: any) => {
      toast({
        variant: 'destructive',
        title: 'Failed to save configuration',
        description: err?.message || 'Unknown error',
      });
    },
  });

  const invalidateMutation = useMutation({
    mutationFn: (scope: 'feed' | 'users' | 'similar' | 'all') =>
      recommendationAdminApi.invalidateCache(scope),
    onSuccess: (res) => {
      toast({
        title: 'Cache invalidated',
        description: `Cleared ${res.deletedKeys} keys (${res.scope})`,
      });
    },
  });

  if (isLoading) {
    return (
      <div className="p-6 max-w-4xl mx-auto space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6" data-testid="admin-rec-config-page">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Sliders className="w-5 h-5 text-primary" />
            Recommendation Configuration
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Tune feed blend weights, cold-start threshold, and Redis TTLs at runtime.
          </p>
        </div>

        {config && (
          <div className="flex items-center gap-2">
            <Badge variant="outline">
              Provider: {config.embeddingsProvider} ({config.embeddingsModel})
            </Badge>
          </div>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Feed Blend Weights</CardTitle>
          <CardDescription>
            Weights across candidate pools must sum to 1.00 (currently {weightSum.toFixed(2)}).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <Label htmlFor="weight-following">Following Weight</Label>
              <Input
                id="weight-following"
                type="number"
                step="0.05"
                min="0"
                max="1"
                value={following}
                onChange={(e) => setFollowing(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="weight-similarity">Similarity Weight</Label>
              <Input
                id="weight-similarity"
                type="number"
                step="0.05"
                min="0"
                max="1"
                value={similarity}
                onChange={(e) => setSimilarity(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="weight-trending">Trending Weight</Label>
              <Input
                id="weight-trending"
                type="number"
                step="0.05"
                min="0"
                max="1"
                value={trending}
                onChange={(e) => setTrending(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="weight-discovery">Discovery Weight</Label>
              <Input
                id="weight-discovery"
                type="number"
                step="0.05"
                min="0"
                max="1"
                value={discovery}
                onChange={(e) => setDiscovery(e.target.value)}
              />
            </div>
          </div>

          <div className="rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
            <strong className="text-foreground">Preview:</strong> Setting following to{' '}
            {Math.round(fNum * 100)}%, similarity to {Math.round(sNum * 100)}%, trending to{' '}
            {Math.round(tNum * 100)}%, and discovery to {Math.round(dNum * 100)}% prioritizes{' '}
            {fNum >= sNum ? 'followed creators over embedding affinity' : 'embedding affinity over followed creators'}.
            {!sumValid && (
              <span className="block text-destructive font-medium mt-1">
                Sum must be between 0.99 and 1.01 before saving.
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="space-y-1.5">
              <Label htmlFor="cold-start-threshold">Cold-Start Threshold (interactions / 30d)</Label>
              <Input
                id="cold-start-threshold"
                type="number"
                min="1"
                max="1000"
                value={coldStartThreshold}
                onChange={(e) => setColdStartThreshold(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cache-ttl-seconds">Cache TTL (seconds)</Label>
              <Input
                id="cache-ttl-seconds"
                type="number"
                min="10"
                max="86400"
                value={cacheTtlSeconds}
                onChange={(e) => setCacheTtlSeconds(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <Button
              onClick={() => saveMutation.mutate()}
              disabled={!sumValid || saveMutation.isPending}
              data-testid="save-rec-config-btn"
              className="gap-1.5"
            >
              {saveMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              Save Config
            </Button>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={invalidateMutation.isPending}
                onClick={() => invalidateMutation.mutate('all')}
                className="gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Invalidate All Caches
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
