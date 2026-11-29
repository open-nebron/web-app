'use client';

import * as React from 'react';
import { ShieldCheck, Lock, UserCheck, Users } from 'lucide-react';
import {
  AdminAnalyticsHeader,
  AdminStatCard,
  formatCompactNumber,
  formatPct,
  formatShortDate,
} from '@/components/admin/admin-analytics-shell';
import {
  AnalyticsLineChart,
  TrafficSourcesPieChart,
} from '@/components/analytics/analytics-charts';
import { Skeleton } from '@/components/ui/skeleton';
import { useAdminAnalyticsUsers } from '@/hooks/useAdminAnalytics';
import { useAnalyticsDateRange } from '@/components/analytics/analytics-controls';

export default function AdminUsersAnalyticsPage() {
  const { range, setPeriod, setRange } = useAnalyticsDateRange('30d');
  const query = useAdminAnalyticsUsers(range);
  const data = query.data;

  const growthRows = React.useMemo(() => {
    if (!data?.growth) return [];
    return data.growth.map((pt) => ({
      dateLabel: formatShortDate(pt.date),
      total: pt.total,
      newUsers: pt.new,
    }));
  }, [data]);

  const agePieData = React.useMemo(() => {
    if (!data?.demographics?.ageDistribution) return [];
    return data.demographics.ageDistribution
      .filter((b) => b.count > 0)
      .map((b) => ({ name: b.bucket, value: b.count }));
  }, [data]);

  return (
    <div className="p-8 space-y-6 max-w-7xl mx-auto">
      <AdminAnalyticsHeader
        title="Users & Retention"
        subtitle="Account growth, D1/D7/D30 activity and retention ratios, age demographics, and weekly cohorts."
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
          Failed to load users analytics.
        </div>
      ) : (
        <>
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <AdminStatCard
              label="Total Registered"
              value={formatCompactNumber(data.total)}
              subvalue={`+${data.new} joined in ${range.from && range.to ? `${range.from}..${range.to}` : range.period}`}
              icon={Users}
            />
            <AdminStatCard
              label="Active (D1 / D7 / D30)"
              value={`${data.active.d1} / ${data.active.d7} / ${data.active.d30}`}
              subvalue="Unique active accounts across rolling windows"
              icon={UserCheck}
            />
            <AdminStatCard
              label="Retention (D1 / D7 / D30)"
              value={`${formatPct(data.retention.d1)} / ${formatPct(data.retention.d7)} / ${formatPct(data.retention.d30)}`}
              subvalue="Share of eligible signups still returning"
              icon={ShieldCheck}
            />
            <AdminStatCard
              label="Verified & Private"
              value={`${data.demographics.verifiedCount} / ${data.demographics.privateCount}`}
              subvalue="Verified badges / private accounts"
              icon={Lock}
            />
          </section>

          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 rounded-xl border bg-card p-5 shadow-sm space-y-3">
              <div>
                <h2 className="text-sm font-semibold">Cumulative User Growth</h2>
                <p className="text-xs text-muted-foreground">Total accounts vs daily signups</p>
              </div>
              <AnalyticsLineChart
                data={growthRows}
                xKey="dateLabel"
                height={270}
                testId="chart-user-growth"
                series={[
                  { dataKey: 'total', name: 'Total Users', color: '#6366f1' },
                  { dataKey: 'newUsers', name: 'New Signups', color: '#14b8a6' },
                ]}
              />
            </div>

            <div className="rounded-xl border bg-card p-5 shadow-sm space-y-3">
              <div>
                <h2 className="text-sm font-semibold">Age Distribution</h2>
                <p className="text-xs text-muted-foreground">Profile demographics breakdown</p>
              </div>
              <TrafficSourcesPieChart
                data={agePieData}
                height={270}
                emptyText="No age demographic records available yet."
                testId="chart-age-distribution"
              />
            </div>
          </section>

          <section className="rounded-xl border bg-card shadow-sm overflow-hidden">
            <div className="px-5 py-4 border-b">
              <h2 className="text-sm font-semibold">Signup Cohorts & 30-Day Retention</h2>
              <p className="text-xs text-muted-foreground">
                Weekly signup batches and users retained after 30 days
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/40 text-xs text-muted-foreground uppercase">
                  <tr>
                    <th className="px-5 py-3 text-left font-medium">Signup Week</th>
                    <th className="px-5 py-3 text-right font-medium">Total Users</th>
                    <th className="px-5 py-3 text-right font-medium">Retained (30d+)</th>
                    <th className="px-5 py-3 text-right font-medium">30d Retention</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.cohorts.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-5 py-6 text-center text-muted-foreground">
                        No signup cohorts recorded yet.
                      </td>
                    </tr>
                  ) : (
                    data.cohorts.map((cohort) => {
                      const pct =
                        cohort.totalUsers > 0
                          ? (cohort.retainedAfter30d / cohort.totalUsers) * 100
                          : 0;
                      return (
                        <tr key={cohort.signupWeek} className="hover:bg-muted/20">
                          <td className="px-5 py-3 font-medium">{cohort.signupWeek}</td>
                          <td className="px-5 py-3 text-right tabular-nums">{cohort.totalUsers}</td>
                          <td className="px-5 py-3 text-right tabular-nums">
                            {cohort.retainedAfter30d}
                          </td>
                          <td className="px-5 py-3 text-right tabular-nums">
                            <span className="font-semibold">{pct.toFixed(1)}%</span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
