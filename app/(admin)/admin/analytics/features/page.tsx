'use client';

import * as React from 'react';
import { AlertTriangle, Layers, Sparkles, Users } from 'lucide-react';
import {
  AdminAnalyticsHeader,
  AdminStatCard,
  formatPct,
  formatShortDate,
} from '@/components/admin/admin-analytics-shell';
import { AnalyticsLineChart } from '@/components/analytics/analytics-charts';
import { Skeleton } from '@/components/ui/skeleton';
import { useAdminAnalyticsFeatures } from '@/hooks/useAdminAnalytics';
import { useAnalyticsDateRange } from '@/components/analytics/analytics-controls';

interface FeatureMetricRow {
  key: string;
  label: string;
  users: number;
  adoptionRate: number;
  extra?: string;
}

function barColorClass(rate: number): string {
  if (rate >= 0.25) return 'bg-emerald-500';
  if (rate >= 0.1) return 'bg-amber-500';
  return 'bg-rose-500';
}

export default function AdminFeaturesAnalyticsPage() {
  const { range, setPeriod, setRange, rangeLabel } = useAnalyticsDateRange('30d');
  const query = useAdminAnalyticsFeatures(range);
  const data = query.data;

  const featuresList = React.useMemo<FeatureMetricRow[]>(() => {
    if (!data) return [];
    return [
      {
        key: 'stories',
        label: 'Stories',
        users: data.stories.users,
        adoptionRate: data.stories.adoptionRate,
        extra: `${data.stories.totalCreated} created`,
      },
      {
        key: 'reels',
        label: 'Reels',
        users: data.reels.users,
        adoptionRate: data.reels.adoptionRate,
        extra: `${data.reels.totalCreated} created`,
      },
      {
        key: 'spaces',
        label: 'Spaces',
        users: data.spaces.members,
        adoptionRate: data.spaces.adoptionRate,
        extra: `${data.spaces.activeSpaces}/${data.spaces.spaces} active`,
      },
      {
        key: 'calls',
        label: 'Voice & Video Calls',
        users: data.calls.users,
        adoptionRate: data.calls.adoptionRate,
      },
      {
        key: 'comments',
        label: 'Comments',
        users: data.comments.users,
        adoptionRate: data.comments.adoptionRate,
      },
      {
        key: 'reactions',
        label: 'Comment Reactions',
        users: data.reactions.users,
        adoptionRate: data.reactions.adoptionRate,
      },
    ];
  }, [data]);

  const underusedFeatures = React.useMemo(() => {
    return [...featuresList].sort((a, b) => a.adoptionRate - b.adoptionRate).slice(0, 3);
  }, [featuresList]);

  const seriesRows = React.useMemo(() => {
    if (!data?.adoptionSeries) return [];
    return data.adoptionSeries.map((pt) => ({
      dateLabel: formatShortDate(pt.date),
      stories: pt.stories,
      reels: pt.reels,
      comments: pt.comments,
      reactions: pt.reactions,
    }));
  }, [data]);

  return (
    <div className="p-8 space-y-6 max-w-7xl mx-auto">
      <AdminAnalyticsHeader
        title="Feature Adoption"
        subtitle="Platform feature penetration rates, active adoption curves, and bottom-3 underused product surfaces."
        period={range.period}
        onPeriodChange={setPeriod}
        range={range}
        onRangeChange={setRange}
      />

      {query.isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-32 rounded-xl" />
          ))}
        </div>
      ) : query.isError || !data ? (
        <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-6 text-sm text-destructive">
          Failed to load feature adoption analytics.
        </div>
      ) : (
        <>
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            <AdminStatCard
              label="Registered User Base"
              value={data.totalUsers}
              subvalue="Baseline denominator for adoption rate"
              icon={Users}
            />
            <AdminStatCard
              label="Top Adopted Feature"
              value={
                [...featuresList].sort((a, b) => b.adoptionRate - a.adoptionRate)[0]?.label ?? '-'
              }
              subvalue={formatPct(
                [...featuresList].sort((a, b) => b.adoptionRate - a.adoptionRate)[0]
                  ?.adoptionRate ?? 0
              )}
              icon={Sparkles}
            />
            <AdminStatCard
              label="Spaces Communities"
              value={`${data.spaces.activeSpaces} / ${data.spaces.spaces}`}
              subvalue={`${data.spaces.members} total space memberships`}
              icon={Layers}
            />
          </section>

          {/* Adoption Bars */}
          <section className="rounded-xl border bg-card p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold">Feature Adoption Breakdown</h2>
                <p className="text-xs text-muted-foreground">
                  {'Green >= 25%, Amber 10-25%, Rose < 10%'}
                </p>
              </div>
            </div>

            <div className="space-y-4">
              {featuresList.map((f) => {
                const widthPct = Math.min(100, Math.max(0, f.adoptionRate * 100));
                return (
                  <div key={f.key} className="space-y-1.5" data-testid={`feature-bar-${f.key}`}>
                    <div className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{f.label}</span>
                        {f.extra && (
                          <span className="text-xs text-muted-foreground">({f.extra})</span>
                        )}
                      </div>
                      <span className="font-semibold tabular-nums">
                        {f.users} users ({formatPct(f.adoptionRate)})
                      </span>
                    </div>
                    <progress
                      value={Math.max(widthPct, f.users > 0 ? 3 : 0)}
                      max={100}
                      className={`block h-2.5 w-full appearance-none rounded-full bg-muted overflow-hidden [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:transition-all [&::-webkit-progress-value]:rounded-full [&::-moz-progress-bar]:rounded-full ${
                        f.adoptionRate >= 30
                          ? '[&::-webkit-progress-value]:bg-emerald-500 [&::-moz-progress-bar]:bg-emerald-500'
                          : f.adoptionRate >= 10
                            ? '[&::-webkit-progress-value]:bg-primary [&::-moz-progress-bar]:bg-primary'
                            : '[&::-webkit-progress-value]:bg-amber-500 [&::-moz-progress-bar]:bg-amber-500'
                      }`}
                    />
                  </div>
                );
              })}
            </div>
          </section>

          {/* Underused Features Highlight */}
          <section
            data-testid="underused-features-section"
            className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-5 space-y-3"
          >
            <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
              <AlertTriangle className="h-4 w-4" />
              <h2 className="text-sm font-semibold">Underused Features (Bottom 3)</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {underusedFeatures.map((f) => (
                <div key={f.key} className="rounded-lg border bg-card p-4 space-y-1">
                  <p className="text-sm font-semibold">{f.label}</p>
                  <p className="text-xl font-bold tabular-nums">{formatPct(f.adoptionRate)}</p>
                  <p className="text-xs text-muted-foreground">
                    {f.users} active users in {rangeLabel}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* Multi-line Usage Growth Over Time */}
          <section className="rounded-xl border bg-card p-5 shadow-sm space-y-3">
            <div>
              <h2 className="text-sm font-semibold">Feature Usage Over Time</h2>
              <p className="text-xs text-muted-foreground">
                Daily active creators across Stories, Reels, Comments, and Reactions
              </p>
            </div>
            <AnalyticsLineChart
              data={seriesRows}
              xKey="dateLabel"
              height={280}
              testId="chart-features-timeline"
              series={[
                { dataKey: 'stories', name: 'Stories', color: '#f59e0b' },
                { dataKey: 'reels', name: 'Reels', color: '#ec4899' },
                { dataKey: 'comments', name: 'Comments', color: '#6366f1' },
                { dataKey: 'reactions', name: 'Reactions', color: '#14b8a6' },
              ]}
            />
          </section>
        </>
      )}
    </div>
  );
}
