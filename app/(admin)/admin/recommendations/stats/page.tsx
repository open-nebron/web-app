'use client';

import * as React from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { recommendationAdminApi } from '@/lib/social-api';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { toast } from '@/components/ui/use-toast';
import { BarChart3, Play, RefreshCw } from 'lucide-react';

type JobType = 'embeddings' | 'affinity' | 'similarity';

export default function AdminRecommendationStatsPage() {
  const queryClient = useQueryClient();
  const [confirmJob, setConfirmJob] = React.useState<JobType | null>(null);

  const { data: stats, isLoading: isStatsLoading, refetch: refetchStats } = useQuery({
    queryKey: ['admin', 'recommendations', 'stats'],
    queryFn: () => recommendationAdminApi.getStats(),
  });

  const { data: config } = useQuery({
    queryKey: ['admin', 'recommendations', 'config'],
    queryFn: () => recommendationAdminApi.getConfig(),
  });

  const runJobMutation = useMutation({
    mutationFn: (job: JobType) => recommendationAdminApi.runJob(job),
    onSuccess: (res) => {
      toast({
        title: `Triggered ${res.job} job`,
        description: 'The batch job is running asynchronously.',
      });
      setConfirmJob(null);
      setTimeout(() => {
        queryClient.invalidateQueries({ queryKey: ['admin', 'recommendations'] });
      }, 2000);
    },
    onError: (err: any) => {
      toast({
        variant: 'destructive',
        title: 'Failed to trigger job',
        description: err?.message || 'Rate limit or server error',
      });
    },
  });

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6" data-testid="admin-rec-stats-page">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-primary" />
            Recommendation Stats & Jobs
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Monitor vector embeddings, interaction ingestion, cache hit rates, and batch job runs.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => refetchStats()} className="gap-1.5">
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </Button>
      </div>

      {isStatsLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-28 rounded-xl" />
          ))}
        </div>
      ) : stats ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Embeddings</CardDescription>
              <CardTitle className="text-2xl">{stats.totalEmbeddings}</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              OpenAI: {stats.embeddingsByProvider.openai} · Xenova: {stats.embeddingsByProvider.xenova}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Interactions</CardDescription>
              <CardTitle className="text-2xl">{stats.totalInteractions}</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              Tracked likes, saves, shares &amp; comments
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Users With Affinity / Similarity</CardDescription>
              <CardTitle className="text-2xl">
                {stats.usersWithAffinity} / {stats.usersWithSimilarity}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              Avg affinity age: {stats.avgAffinityComputeAgeHours}h
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Feed Cache Hit Rate</CardDescription>
              <CardTitle className="text-2xl">
                {(stats.feedCacheHitRate * 100).toFixed(1)}%
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              Redis cache efficiency
            </CardContent>
          </Card>
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Batch Job Controls</CardTitle>
          <CardDescription>
            Last affinity update:{' '}
            {config?.lastAffinityUpdateAt
              ? new Date(config.lastAffinityUpdateAt).toLocaleString()
              : 'Never'}{' '}
            · Last similarity update:{' '}
            {config?.lastSimilarityUpdateAt
              ? new Date(config.lastSimilarityUpdateAt).toLocaleString()
              : 'Never'}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Button
            variant="outline"
            onClick={() => setConfirmJob('embeddings')}
            data-testid="trigger-job-embeddings"
            className="gap-1.5"
          >
            <Play className="w-3.5 h-3.5" />
            Trigger Embeddings Job
          </Button>
          <Button
            variant="outline"
            onClick={() => setConfirmJob('affinity')}
            data-testid="trigger-job-affinity"
            className="gap-1.5"
          >
            <Play className="w-3.5 h-3.5" />
            Trigger Affinity Job
          </Button>
          <Button
            variant="outline"
            onClick={() => setConfirmJob('similarity')}
            data-testid="trigger-job-similarity"
            className="gap-1.5"
          >
            <Play className="w-3.5 h-3.5" />
            Trigger Similarity Job
          </Button>
        </CardContent>
      </Card>

      <Dialog open={confirmJob !== null} onOpenChange={(open) => !open && setConfirmJob(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Run {confirmJob} job now?</DialogTitle>
            <DialogDescription>
              This immediately executes the background {confirmJob} recomputation job asynchronously.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmJob(null)}>
              Cancel
            </Button>
            <Button
              disabled={runJobMutation.isPending || !confirmJob}
              onClick={() => confirmJob && runJobMutation.mutate(confirmJob)}
            >
              Confirm Run
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
