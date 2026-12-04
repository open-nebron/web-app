'use client';

import * as React from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BarChart2, Loader2, Play, Plus, Split, Square } from 'lucide-react';
import { recommendationAdminApi } from '@/lib/social-api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/use-toast';

export default function AdminRecommendationsExperimentsPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['admin', 'recommendations', 'experiments'],
    queryFn: () => recommendationAdminApi.listExperiments(),
  });

  const [key, setKey] = React.useState('');
  const [name, setName] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [controlWeight, setControlWeight] = React.useState('50');
  const [testWeight, setTestWeight] = React.useState('50');
  const [testConfigJson, setTestConfigJson] = React.useState('{"mmrLambda": 0.5}');
  const [initialStatus, setInitialStatus] = React.useState<'draft' | 'running'>('running');

  const createMutation = useMutation({
    mutationFn: () => {
      let parsedTestConfig: Record<string, unknown> = {};
      if (testConfigJson.trim()) {
        parsedTestConfig = JSON.parse(testConfigJson);
      }
      return recommendationAdminApi.createExperiment({
        key: key.trim(),
        name: name.trim(),
        description: description.trim(),
        status: initialStatus,
        variants: [
          { key: 'control', weight: Number(controlWeight), config: {} },
          { key: 'test', weight: Number(testWeight), config: parsedTestConfig },
        ],
      });
    },
    onSuccess: () => {
      toast({ title: 'Experiment created' });
      setKey('');
      setName('');
      setDescription('');
      queryClient.invalidateQueries({ queryKey: ['admin', 'recommendations', 'experiments'] });
    },
    onError: (err: unknown) => {
      toast({
        variant: 'destructive',
        title: 'Failed to create experiment',
        description: err instanceof Error ? err.message : 'Check experiment inputs and weights.',
      });
    },
  });

  const statusMutation = useMutation({
    mutationFn: (vars: { expKey: string; status: 'running' | 'stopped' }) =>
      recommendationAdminApi.updateExperimentStatus(vars.expKey, vars.status),
    onSuccess: () => {
      toast({ title: 'Experiment status updated' });
      queryClient.invalidateQueries({ queryKey: ['admin', 'recommendations', 'experiments'] });
    },
    onError: (err: unknown) => {
      toast({
        variant: 'destructive',
        title: 'Failed to update experiment',
        description: err instanceof Error ? err.message : 'Error updating status',
      });
    },
  });

  const weightSum = (Number(controlWeight) || 0) + (Number(testWeight) || 0);
  const weightsValid = Math.abs(weightSum - 100) <= 0.001;
  const experiments = data?.data ?? [];

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6" data-testid="admin-experiments-page">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Split className="w-5 h-5 text-primary" />
            Recommendation Experiments
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Deterministic A/B experiments for tuning ranking weights, MMR lambda, and exploration.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => recommendationAdminApi.runJob('experiment_rollup')}
          data-testid="run-experiment-rollup-btn"
        >
          Run Rollup Job
        </Button>
      </div>

      {/* Create New Experiment */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Plus className="w-4 h-4 text-primary" /> Create Experiment
          </CardTitle>
          <CardDescription>
            Assigns users deterministically via sha256(experiment.key + &apos;:&apos; + userId) % 100.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              createMutation.mutate();
            }}
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="exp-key">Experiment Key</Label>
                <Input
                  id="exp-key"
                  placeholder="feed-mmr-tune"
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                  required
                  data-testid="exp-key-input"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="exp-name">Name</Label>
                <Input
                  id="exp-name"
                  placeholder="Lower MMR Lambda Test"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  data-testid="exp-name-input"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="exp-desc">Description</Label>
              <Input
                id="exp-desc"
                placeholder="Compare mmrLambda 0.5 vs default 0.7"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="exp-ctrl-w">Control Weight (%)</Label>
                <Input
                  id="exp-ctrl-w"
                  type="number"
                  min={0}
                  max={100}
                  value={controlWeight}
                  onChange={(e) => setControlWeight(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="exp-test-w">Test Weight (%)</Label>
                <Input
                  id="exp-test-w"
                  type="number"
                  min={0}
                  max={100}
                  value={testWeight}
                  onChange={(e) => setTestWeight(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="exp-status">Initial Status</Label>
                <select
                  id="exp-status"
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm"
                  value={initialStatus}
                  onChange={(e) => setInitialStatus(e.target.value as 'draft' | 'running')}
                >
                  <option value="running">Running</option>
                  <option value="draft">Draft</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="exp-test-cfg">Test Variant Config (JSON)</Label>
              <Input
                id="exp-test-cfg"
                value={testConfigJson}
                onChange={(e) => setTestConfigJson(e.target.value)}
                placeholder='{"mmrLambda": 0.5}'
              />
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-muted-foreground">
                Weight sum: {weightSum}% {!weightsValid && '(must equal 100%)'}
              </span>
              <Button
                type="submit"
                disabled={createMutation.isPending || !weightsValid || !key.trim() || !name.trim()}
                data-testid="create-experiment-btn"
              >
                {createMutation.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                Create Experiment
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Experiments List */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">All Experiments</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {isLoading ? (
            <Skeleton className="h-32 w-full" />
          ) : experiments.length === 0 ? (
            <p className="text-sm text-muted-foreground">No experiments created yet.</p>
          ) : (
            experiments.map((exp) => (
              <div
                key={exp.key}
                className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl border bg-muted/20"
                data-testid={`experiment-row-${exp.key}`}
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Link
                      href={`/admin/recommendations/experiments/${encodeURIComponent(exp.key)}`}
                      className="font-semibold text-sm hover:underline"
                    >
                      {exp.name}
                    </Link>
                    <code className="text-xs bg-muted px-1.5 py-0.5 rounded">{exp.key}</code>
                    <Badge
                      variant={
                        exp.status === 'running'
                          ? 'default'
                          : exp.status === 'stopped'
                            ? 'secondary'
                            : 'outline'
                      }
                    >
                      {exp.status}
                    </Badge>
                  </div>
                  {exp.description && (
                    <p className="text-xs text-muted-foreground">{exp.description}</p>
                  )}
                  <div className="flex flex-wrap gap-2 pt-1">
                    {exp.variants.map((v) => (
                      <span
                        key={v.key}
                        className="text-[11px] bg-background border rounded-full px-2 py-0.5 text-muted-foreground"
                      >
                        {v.key}: {v.weight}%
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {exp.status === 'draft' && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={statusMutation.isPending}
                      onClick={() =>
                        statusMutation.mutate({ expKey: exp.key, status: 'running' })
                      }
                    >
                      <Play className="w-3.5 h-3.5 mr-1" /> Start
                    </Button>
                  )}
                  {exp.status === 'running' && (
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={statusMutation.isPending}
                      onClick={() =>
                        statusMutation.mutate({ expKey: exp.key, status: 'stopped' })
                      }
                    >
                      <Square className="w-3.5 h-3.5 mr-1" /> Stop
                    </Button>
                  )}
                  <Button asChild size="sm" variant="secondary">
                    <Link
                      href={`/admin/recommendations/experiments/${encodeURIComponent(exp.key)}`}
                      data-testid={`view-metrics-${exp.key}`}
                    >
                      <BarChart2 className="w-3.5 h-3.5 mr-1" /> Metrics
                    </Link>
                  </Button>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
