'use client';

import * as React from 'react';
import { Rocket, Share2, TrendingUp } from 'lucide-react';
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
import { useAdminAnalyticsGrowth } from '@/hooks/useAdminAnalytics';
import { useAnalyticsDateRange } from '@/components/analytics/analytics-controls';

function heatCellClass(rate: number): string {
  if (rate >= 0.7) return 'bg-emerald-500/80 text-white';
  if (rate >= 0.4) return 'bg-emerald-500/50 text-foreground';
  if (rate >= 0.15) return 'bg-emerald-500/25 text-foreground';
  if (rate > 0) return 'bg-emerald-500/10 text-foreground';
  return 'bg-muted/40 text-muted-foreground';
}

export default function AdminGrowthAnalyticsPage() {
  const { range, setPeriod, setRange } = useAnalyticsDateRange('90d');
  const query = useAdminAnalyticsGrowth(range);
  const data = query.data;

  const dailyRows = React.useMemo(() => {
    if (!data?.daily) return [];
    return data.daily.map((pt) => ({
      dateLabel: formatShortDate(pt.date),
      total: pt.total,
      newUsers: pt.new,
      churn: pt.churn,
    }));
  }, [data]);

  const projectionRows = React.useMemo(() => {
    if (!data?.daily || data.daily.length === 0) return [];
    const currentTotal = data.daily[data.daily.length - 1]?.total ?? 0;
    return [
      { horizon: 'Current', projected: currentTotal },
      { horizon: '+30d', projected: data.projectedGrowth['30d'] },
      { horizon: '+60d', projected: data.projectedGrowth['60d'] },
      { horizon: '+90d', projected: data.projectedGrowth['90d'] },
    ];
  }, [data]);

  const sourcePie = React.useMemo(() => {
    if (!data?.signupSources) return [];
    return data.signupSources
      .filter((s) => s.count > 0)
      .map((s) => ({ name: s.source, value: s.count }));
  }, [data]);

  return (
    <div className="p-8 space-y-6 max-w-7xl mx-auto">
      <AdminAnalyticsHeader
        title="Growth & Retention Cohorts"
        subtitle="Viral K-factor coefficient, signup/referral attribution, 90-day trajectory, cohort retention heatmap, and projections."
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
          Failed to load growth analytics.
        </div>
      ) : (
        <>
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <AdminStatCard
              label="Viral Coefficient (K)"
              value={data.viralCoefficient.toFixed(2)}
              subvalue="Shares + suggestion follows per user"
              icon={Share2}
              testId="kpi-viral-k"
            />
            <AdminStatCard
              label="Projected (+30d)"
              value={formatCompactNumber(data.projectedGrowth['30d'])}
              subvalue="30-day linear projection"
              icon={TrendingUp}
            />
            <AdminStatCard
              label="Projected (+60d)"
              value={formatCompactNumber(data.projectedGrowth['60d'])}
              subvalue="60-day linear projection"
              icon={TrendingUp}
            />
            <AdminStatCard
              label="Projected (+90d)"
              value={formatCompactNumber(data.projectedGrowth['90d'])}
              subvalue="90-day linear projection"
              icon={Rocket}
            />
          </section>

          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 rounded-xl border bg-card p-5 shadow-sm space-y-3">
              <div>
                <h2 className="text-sm font-semibold">User Growth & Churn Curve</h2>
                <p className="text-xs text-muted-foreground">Cumulative accounts, signups, and bans</p>
              </div>
              <AnalyticsLineChart
                data={dailyRows}
                xKey="dateLabel"
                height={260}
                testId="chart-growth-curve"
                series={[
                  { dataKey: 'total', name: 'Total Users', color: '#6366f1' },
                  { dataKey: 'newUsers', name: 'New', color: '#14b8a6' },
                  { dataKey: 'churn', name: 'Churned', color: '#ef4444' },
                ]}
              />
            </div>

            <div className="rounded-xl border bg-card p-5 shadow-sm space-y-3">
              <div>
                <h2 className="text-sm font-semibold">Signup & Attribution Sources</h2>
                <p className="text-xs text-muted-foreground">Acquisition source mix</p>
              </div>
              <TrafficSourcesPieChart
                data={sourcePie}
                height={260}
                emptyText="No attribution sources recorded yet."
                testId="chart-signup-sources"
              />
            </div>
          </section>

          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="rounded-xl border bg-card p-5 shadow-sm space-y-3">
              <div>
                <h2 className="text-sm font-semibold">Growth Projection Trajectory</h2>
                <p className="text-xs text-muted-foreground">30 / 60 / 90 day forecast</p>
              </div>
              <AnalyticsLineChart
                data={projectionRows}
                xKey="horizon"
                height={240}
                testId="chart-growth-projection"
                series={[{ dataKey: 'projected', name: 'Projected Users', color: '#8b5cf6' }]}
              />
            </div>

            <div className="lg:col-span-2 rounded-xl border bg-card shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b">
                <h2 className="text-sm font-semibold">Cohort Retention Heatmap (D1 / D7 / D30)</h2>
                <p className="text-xs text-muted-foreground">
                  Weekly cohorts shaded by retention intensity
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm" data-testid="cohort-retention-heatmap">
                  <thead className="bg-muted/40 text-xs text-muted-foreground uppercase">
                    <tr>
                      <th className="px-4 py-2.5 text-left font-medium">Week</th>
                      <th className="px-4 py-2.5 text-right font-medium">Cohort Size</th>
                      <th className="px-4 py-2.5 text-center font-medium">D1</th>
                      <th className="px-4 py-2.5 text-center font-medium">D7</th>
                      <th className="px-4 py-2.5 text-center font-medium">D30</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {data.retentionCohorts.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">
                          No retention cohort data yet.
                        </td>
                      </tr>
                    ) : (
                      data.retentionCohorts.map((c) => (
                        <tr key={c.week}>
                          <td className="px-4 py-2.5 font-medium">{c.week}</td>
                          <td className="px-4 py-2.5 text-right tabular-nums">{c.cohortSize}</td>
                          <td className="px-2 py-2 text-center">
                            <span
                              className={`inline-block w-full py-1 rounded text-xs font-semibold tabular-nums ${heatCellClass(c.d1)}`}
                            >
                              {formatPct(c.d1)}
                            </span>
                          </td>
                          <td className="px-2 py-2 text-center">
                            <span
                              className={`inline-block w-full py-1 rounded text-xs font-semibold tabular-nums ${heatCellClass(c.d7)}`}
                            >
                              {formatPct(c.d7)}
                            </span>
                          </td>
                          <td className="px-2 py-2 text-center">
                            <span
                              className={`inline-block w-full py-1 rounded text-xs font-semibold tabular-nums ${heatCellClass(c.d30)}`}
                            >
                              {formatPct(c.d30)}
                            </span>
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
