'use client';

import * as React from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Award, Play, Split, Square } from 'lucide-react';
import { recommendationAdminApi } from '@/lib/social-api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/use-toast';

export default function AdminRecommendationExperimentDetailPage() {
  const params = useParams<{ key: string }>();
  const expKey = decodeURIComponent(params.key || '');
  const queryClient = useQueryClient();
  const [period, setPeriod] = React.useState<'7d' | '30d'>('7d');

  const { data, isLoading, error } = useQuery({
    queryKey: ['admin', 'recommendations', 'experiments', expKey, 'metrics', period],
    queryFn: () => recommendationAdminApi.getExperimentMetrics(expKey, period),
    enabled: Boolean(expKey),
  });

  const statusMutation = useMutation({
    mutationFn: (status: 'running' | 'stopped') =>
      recommendationAdminApi.updateExperimentStatus(expKey, status),
    onSuccess: () => {
      toast({ title: 'Experiment updated' });
      queryClient.invalidateQueries({
        queryKey: ['admin', 'recommendations', 'experiments', expKey],
      });
      queryClient.invalidateQueries({
        queryKey: ['admin', 'recommendations', 'experiments'],
      });
    },
    onError: (err: unknown) => {
      toast({
        variant: 'destructive',
        title: 'Status update failed',
        description: err instanceof Error ? err.message : 'Unable to update status',
      });
    },
  });

  if (isLoading) {
    return (
      <div className="p-6 max-w-5xl mx-auto space-y-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="p-6 max-w-4xl mx-auto space-y-4">
        <Button asChild variant="ghost" size="sm">
          <Link href="/admin/recommendations/experiments">
            <ArrowLeft className="w-4 h-4 mr-1" /> Back to experiments
          </Link>
        </Button>
        <Card>
          <CardContent className="p-6 text-sm text-destructive">
            Failed to load experiment metrics for `{expKey}`.
          </CardContent>
        </Card>
      </div>
    );
  }

  const { experiment, variants, winner, confidence } = data;

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6" data-testid="admin-experiment-detail-page">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <Button asChild variant="ghost" size="sm" className="-ml-2">
            <Link href="/admin/recommendations/experiments">
              <ArrowLeft className="w-4 h-4 mr-1" /> All experiments
            </Link>
          </Button>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <Split className="w-5 h-5 text-primary" />
              {experiment.name}
            </h1>
            <Badge
              variant={
                experiment.status === 'running'
                  ? 'default'
                  : experiment.status === 'stopped'
                    ? 'secondary'
                    : 'outline'
              }
            >
              {experiment.status}
            </Badge>
            <Badge variant="outline">Confidence: {confidence}</Badge>
            {winner && (
              <Badge className="gap-1 bg-emerald-600 text-white hover:bg-emerald-700">
                <Award className="w-3.5 h-3.5" /> Winner: {winner}
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Key: <code>{experiment.key}</code>
            {experiment.description ? ` — ${experiment.description}` : ''}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border p-0.5 bg-muted/40">
            {(['7d', '30d'] as const).map((p) => (
              <Button
                key={p}
                size="sm"
                variant={period === p ? 'default' : 'ghost'}
                onClick={() => setPeriod(p)}
              >
                {p}
              </Button>
            ))}
          </div>

          {experiment.status === 'draft' && (
            <Button
              size="sm"
              disabled={statusMutation.isPending}
              onClick={() => statusMutation.mutate('running')}
            >
              <Play className="w-3.5 h-3.5 mr-1" /> Start
            </Button>
          )}
          {experiment.status === 'running' && (
            <Button
              size="sm"
              variant="destructive"
              disabled={statusMutation.isPending}
              onClick={() => statusMutation.mutate('stopped')}
            >
              <Square className="w-3.5 h-3.5 mr-1" /> Stop Experiment
            </Button>
          )}
        </div>
      </div>

      {/* Per-variant cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {variants.map((v) => {
          const def = experiment.variants.find((item) => item.key === v.key);
          return (
            <Card key={v.key} data-testid={`variant-metrics-${v.key}`}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base">{v.key}</CardTitle>
                  <Badge variant="outline">{def?.weight ?? 0}% traffic</Badge>
                </div>
                <CardDescription className="text-xs">
                  Config: <code>{JSON.stringify(def?.config ?? {})}</code>
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="p-2 rounded-lg border bg-muted/20">
                    <p className="text-xs text-muted-foreground">Exposures</p>
                    <p className="text-lg font-bold">{v.exposures}</p>
                  </div>
                  <div className="p-2 rounded-lg border bg-muted/20">
                    <p className="text-xs text-muted-foreground">Unique Engaged</p>
                    <p className="text-lg font-bold">{v.uniqueEngaged}</p>
                  </div>
                  <div className="p-2 rounded-lg border bg-muted/20">
                    <p className="text-xs text-muted-foreground">Engagement Rate</p>
                    <p className="text-lg font-bold">{(v.engagementRate * 100).toFixed(2)}%</p>
                  </div>
                </div>

                <div className="text-xs text-muted-foreground grid grid-cols-5 gap-1 pt-1 text-center">
                  <span>Likes: {v.breakdown.like}</span>
                  <span>Comments: {v.breakdown.comment}</span>
                  <span>Shares: {v.breakdown.share}</span>
                  <span>Saves: {v.breakdown.save}</span>
                  <span>Views: {v.breakdown.viewLong}</span>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
