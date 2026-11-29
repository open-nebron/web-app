'use client';

import * as React from 'react';
import { CheckCircle2, Clock, ShieldAlert, UserX } from 'lucide-react';
import {
  AdminAnalyticsHeader,
  AdminStatCard,
} from '@/components/admin/admin-analytics-shell';
import {
  AnalyticsBarChart,
  TrafficSourcesPieChart,
} from '@/components/analytics/analytics-charts';
import { Skeleton } from '@/components/ui/skeleton';
import { useAdminAnalyticsModeration } from '@/hooks/useAdminAnalytics';
import { useAnalyticsDateRange } from '@/components/analytics/analytics-controls';

export default function AdminModerationAnalyticsPage() {
  const { range, setPeriod, setRange, rangeLabel } = useAnalyticsDateRange('30d');
  const query = useAdminAnalyticsModeration(range);
  const data = query.data;

  const byTypePie = React.useMemo(() => {
    if (!data?.byType) return [];
    return Object.entries(data.byType)
      .filter(([, count]) => count > 0)
      .map(([name, value]) => ({ name, value }));
  }, [data]);

  const byReasonPie = React.useMemo(() => {
    if (!data?.byReason) return [];
    return Object.entries(data.byReason)
      .filter(([, count]) => count > 0)
      .map(([name, value]) => ({ name: name.replace(/_/g, ' '), value }));
  }, [data]);

  const handledTotal = data ? data.reports.resolved + data.reports.dismissed : 0;
  const clearanceDenom = data ? handledTotal + data.reports.pending : 0;
  const backlogRatio = clearanceDenom > 0 ? Math.round((data!.reports.pending / clearanceDenom) * 100) : 0;

  return (
    <div className="p-8 space-y-6 max-w-7xl mx-auto">
      <AdminAnalyticsHeader
        title="Moderation Analytics"
        subtitle="Report queue throughput, resolution latency distribution, enforcement actions, and moderator activity."
        period={range.period}
        onPeriodChange={setPeriod}
        range={range}
        onRangeChange={setRange}
      />

      {query.isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32 rounded-xl" />
          ))}
        </div>
      ) : query.isError || !data ? (
        <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-6 text-sm text-destructive">
          Failed to load moderation analytics.
        </div>
      ) : (
        <>
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <AdminStatCard
              label="Reports Created"
              value={data.reports.created}
              subvalue={`${data.reports.pending} currently pending`}
              icon={ShieldAlert}
            />
            <AdminStatCard
              label="Resolved / Dismissed"
              value={`${data.reports.resolved} / ${data.reports.dismissed}`}
              subvalue={`${handledTotal} total handled in ${rangeLabel}`}
              icon={CheckCircle2}
            />
            <AdminStatCard
              label="Avg Resolution Time"
              value={`${data.reports.avgResolutionTimeHours}h`}
              subvalue="Mean turnaround from report to action"
              icon={Clock}
            />
            <AdminStatCard
              label="Users Banned"
              value={data.actions.users_banned}
              subvalue={`${data.actions.users_warned} warnings • ${data.actions.deleted_posts} posts deleted`}
              icon={UserX}
            />
          </section>

          {/* Pending Backlog Gauge */}
          <section
            data-testid="moderation-backlog-gauge"
            className="rounded-xl border bg-card p-5 shadow-sm space-y-2.5"
          >
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold">Pending Backlog Gauge</span>
              <span className="text-xs text-muted-foreground">
                {data.reports.pending} pending ({backlogRatio}% open share vs handled)
              </span>
            </div>
            <div className="h-3 w-full rounded-full bg-muted overflow-hidden flex">
              <div
                className="h-full bg-emerald-500 transition-all"
                style={{ width: `${Math.max(0, 100 - backlogRatio)}%` }}
                title={`Handled: ${handledTotal}`}
              />
              <div
                className="h-full bg-amber-500 transition-all"
                style={{ width: `${backlogRatio}%` }}
                title={`Pending: ${data.reports.pending}`}
              />
            </div>
          </section>

          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="rounded-xl border bg-card p-5 shadow-sm space-y-3">
              <div>
                <h2 className="text-sm font-semibold">Reports by Target Type</h2>
                <p className="text-xs text-muted-foreground">User, post, comment, message</p>
              </div>
              <TrafficSourcesPieChart
                data={byTypePie}
                height={240}
                emptyText="No reports created in this period."
                testId="chart-reports-by-type"
              />
            </div>

            <div className="rounded-xl border bg-card p-5 shadow-sm space-y-3">
              <div>
                <h2 className="text-sm font-semibold">Reports by Reason</h2>
                <p className="text-xs text-muted-foreground">Abuse category breakdown</p>
              </div>
              <TrafficSourcesPieChart
                data={byReasonPie}
                height={240}
                emptyText="No report reasons recorded yet."
                testId="chart-reports-by-reason"
              />
            </div>

            <div className="rounded-xl border bg-card p-5 shadow-sm space-y-3">
              <div>
                <h2 className="text-sm font-semibold">Resolution Time Histogram</h2>
                <p className="text-xs text-muted-foreground">Turnaround speed buckets</p>
              </div>
              <AnalyticsBarChart
                data={data.resolutionTimeHistogram}
                xKey="bucket"
                height={240}
                testId="chart-resolution-histogram"
                bars={[{ dataKey: 'count', name: 'Resolved Reports', color: '#6366f1' }]}
              />
            </div>
          </section>

          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border bg-card shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b">
                <h2 className="text-sm font-semibold">Enforcement Actions Breakdown</h2>
                <p className="text-xs text-muted-foreground">Moderator actions executed in {rangeLabel}</p>
              </div>
              <div className="divide-y text-sm">
                {[
                  ['Deleted Posts', data.actions.deleted_posts],
                  ['Deleted Comments', data.actions.deleted_comments],
                  ['Deleted Messages', data.actions.deleted_messages],
                  ['Users Banned', data.actions.users_banned],
                  ['Users Warned', data.actions.users_warned],
                ].map(([label, count]) => (
                  <div key={String(label)} className="px-5 py-3 flex items-center justify-between">
                    <span className="text-muted-foreground">{label}</span>
                    <span className="font-semibold tabular-nums">{count}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border bg-card shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b">
                <h2 className="text-sm font-semibold">Top Moderators</h2>
                <p className="text-xs text-muted-foreground">Admin actions leaderboard</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted/40 text-xs text-muted-foreground uppercase">
                    <tr>
                      <th className="px-5 py-2.5 text-left font-medium">Admin</th>
                      <th className="px-5 py-2.5 text-right font-medium">Actions Taken</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {data.topAdmins.length === 0 ? (
                      <tr>
                        <td colSpan={2} className="px-5 py-6 text-center text-muted-foreground">
                          No admin actions recorded yet.
                        </td>
                      </tr>
                    ) : (
                      data.topAdmins.map((admin) => (
                        <tr key={admin.adminId}>
                          <td className="px-5 py-3 font-medium">@{admin.username}</td>
                          <td className="px-5 py-3 text-right font-semibold tabular-nums">
                            {admin.actionsTaken}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
