'use client';

import * as React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Award, Clock, Eye, Heart, MessageSquare, Plus, Radio, Users } from 'lucide-react';
import { AnalyticsHeader, AnalyticsStatCard } from '@/components/analytics/analytics-shell';
import { AnalyticsLineChart } from '@/components/analytics/analytics-charts';
import { useAnalyticsDateRange } from '@/components/analytics/analytics-controls';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { analyticsApi } from '@/lib/analytics-api';
import { formatCompactViewerCount } from '@/lib/live-api';

function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return h > 0 ? `${h}h ${m}m` : m > 0 ? `${m}m ${s}s` : `${s}s`;
}

export default function CreatorLiveAnalyticsPage() {
  const { range, setPeriod, setRange } = useAnalyticsDateRange('30d');

  const { data, isLoading } = useQuery({
    queryKey: ['analytics', 'live', range.period, range.from ?? '', range.to ?? ''],
    queryFn: () => analyticsApi.getLiveAnalytics(range),
    staleTime: 30_000,
  });

  const summary = data?.summary;
  const streams = data?.streams ?? [];
  const timeline = data?.timeline ?? [];

  return (
    <div className="pb-12">
      <AnalyticsHeader
        title="Live Stream Analytics"
        subtitle="Track peak viewership, watch duration, chat activity, hearts, and follower growth across your broadcasts"
        period={range.period}
        onPeriodChange={setPeriod}
        range={range}
        onRangeChange={setRange}
        extraControls={
          <Button asChild size="sm" className="gap-1.5 bg-red-600 hover:bg-red-700 text-white">
            <Link href="/live/create">
              <Plus className="w-4 h-4" />
              Go Live
            </Link>
          </Button>
        }
      />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {isLoading ? (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {[1, 2, 3, 4, 5].map((n) => (
              <Skeleton key={n} className="h-24 rounded-xl" />
            ))}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3" data-testid="creator-live-stats-grid">
              <AnalyticsStatCard
                label="Broadcasts"
                value={String(summary?.totalStreams ?? 0)}
                icon={Radio}
              />
              <AnalyticsStatCard
                label="Peak Viewers"
                value={formatCompactViewerCount(summary?.peakViewersAllTime ?? 0)}
                icon={Eye}
              />
              <AnalyticsStatCard
                label="Watch Time"
                value={formatDuration(summary?.totalWatchSeconds ?? 0)}
                icon={Clock}
              />
              <AnalyticsStatCard
                label="Hearts Received"
                value={formatCompactViewerCount(summary?.totalHearts ?? 0)}
                icon={Heart}
              />
              <AnalyticsStatCard
                label="Chat Messages"
                value={formatCompactViewerCount(summary?.totalChatMessages ?? 0)}
                icon={MessageSquare}
              />
            </div>

            {summary?.bestStreamThisMonth && (
              <div
                data-testid="best-stream-this-month"
                className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Award className="w-6 h-6 text-amber-500 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-600 dark:text-amber-300">
                      Your best stream this month
                    </p>
                    <p className="text-sm font-bold truncate">
                      {summary.bestStreamThisMonth.title}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs font-semibold tabular-nums">
                    Peak: {formatCompactViewerCount(summary.bestStreamThisMonth.peakViewerCount)} viewers
                  </span>
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/live/${summary.bestStreamThisMonth.id}`}>View</Link>
                  </Button>
                </div>
              </div>
            )}

            <div className="rounded-xl border bg-card p-5 space-y-3">
              <div>
                <h2 className="text-sm font-semibold">Viewer Count Over Time</h2>
                <p className="text-xs text-muted-foreground">
                  Peak and average viewership across recent live broadcasts
                </p>
              </div>
              {timeline.length > 0 ? (
                <AnalyticsLineChart
                  data={timeline}
                  xKey="dateLabel"
                  height={240}
                  testId="chart-live-viewers"
                  series={[
                    { dataKey: 'peakViewers', name: 'Peak Viewers', color: '#ef4444' },
                    { dataKey: 'avgViewers', name: 'Avg Viewers', color: '#3b82f6' },
                  ]}
                />
              ) : (
                <div className="h-44 flex flex-col items-center justify-center text-center text-sm text-muted-foreground space-y-2">
                  <Radio className="w-8 h-8 opacity-40" />
                  <p>No live streams recorded in this date range yet.</p>
                </div>
              )}
            </div>

            <div className="rounded-xl border bg-card overflow-hidden">
              <div className="px-4 py-3 border-b flex items-center justify-between">
                <h2 className="text-sm font-semibold">Recent Broadcasts</h2>
                <span className="text-xs text-muted-foreground">{streams.length} streams</span>
              </div>
              {streams.length === 0 ? (
                <div className="p-8 text-center text-sm text-muted-foreground">
                  Go live from your browser or OBS to start tracking stream performance.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-muted/40 text-muted-foreground uppercase text-[10px]">
                      <tr>
                        <th className="px-4 py-2.5">Title</th>
                        <th className="px-4 py-2.5">Category</th>
                        <th className="px-4 py-2.5">Duration</th>
                        <th className="px-4 py-2.5">Peak</th>
                        <th className="px-4 py-2.5">Avg</th>
                        <th className="px-4 py-2.5">Unique</th>
                        <th className="px-4 py-2.5">Chat</th>
                        <th className="px-4 py-2.5">Hearts</th>
                        <th className="px-4 py-2.5">New Follows</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {streams.map((s) => (
                        <tr key={s.id} className="hover:bg-muted/30">
                          <td className="px-4 py-3 font-medium">
                            <Link href={`/live/${s.id}`} className="hover:underline">
                              {s.title}
                            </Link>
                          </td>
                          <td className="px-4 py-3 capitalize">{s.category}</td>
                          <td className="px-4 py-3 tabular-nums">{formatDuration(s.durationSeconds)}</td>
                          <td className="px-4 py-3 tabular-nums font-semibold">{s.peakViewerCount}</td>
                          <td className="px-4 py-3 tabular-nums">{s.avgViewerCount}</td>
                          <td className="px-4 py-3 tabular-nums">{s.uniqueViewersCount}</td>
                          <td className="px-4 py-3 tabular-nums">{s.chatMessagesCount}</td>
                          <td className="px-4 py-3 tabular-nums">{s.heartsCount}</td>
                          <td className="px-4 py-3 tabular-nums">
                            <span className="inline-flex items-center gap-1">
                              <Users className="w-3 h-3 text-muted-foreground" />
                              {s.newFollowersCount}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
