'use client';

import * as React from 'react';
import Link from 'next/link';
import { Film, FileText, Radio, Sparkles } from 'lucide-react';
import {
  AdminAnalyticsHeader,
  AdminStatCard,
  formatCompactNumber,
  formatPct,
} from '@/components/admin/admin-analytics-shell';
import { TrafficSourcesPieChart } from '@/components/analytics/analytics-charts';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useAdminAnalyticsContent } from '@/hooks/useAdminAnalytics';
import { useAnalyticsDateRange } from '@/components/analytics/analytics-controls';

export default function AdminContentAnalyticsPage() {
  const { range, setPeriod, setRange } = useAnalyticsDateRange('30d');
  const query = useAdminAnalyticsContent(range);
  const data = query.data;

  const engagementPie = React.useMemo(() => {
    if (!data?.engagement?.byType) return [];
    const t = data.engagement.byType;
    return [
      { name: 'Likes', value: t.like },
      { name: 'Comments', value: t.comment },
      { name: 'Reactions', value: t.reaction },
      { name: 'Shares', value: t.share },
      { name: 'Saves', value: t.save },
      { name: 'Long Views', value: t.viewLong },
    ].filter((d) => d.value > 0);
  }, [data]);

  return (
    <div className="p-8 space-y-6 max-w-7xl mx-auto">
      <AdminAnalyticsHeader
        title="Content & Engagement"
        subtitle="Platform-wide performance across posts, reels, stories, engagement types, and top content."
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
          Failed to load content analytics.
        </div>
      ) : (
        <>
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <AdminStatCard
              label="Posts"
              value={formatCompactNumber(data.posts.created)}
              subvalue={`${formatCompactNumber(data.posts.impressions)} imps • ${formatPct(data.posts.avgEngagementRate)} eng rate`}
              icon={FileText}
            />
            <AdminStatCard
              label="Reels"
              value={formatCompactNumber(data.reels.created)}
              subvalue={`${formatCompactNumber(data.reels.views)} views • ${formatPct(data.reels.completionRate)} complete (${data.reels.avgWatchSeconds}s)`}
              icon={Film}
            />
            <AdminStatCard
              label="Stories"
              value={formatCompactNumber(data.stories.created)}
              subvalue={`${formatCompactNumber(data.stories.views)} views • ${data.stories.uniqueViewers} unique viewers`}
              icon={Radio}
            />
            <AdminStatCard
              label="Total Engagements"
              value={formatCompactNumber(data.engagement.totalEngagements)}
              subvalue={`${data.engagement.byType.like} likes • ${data.engagement.byType.comment} comments • ${data.engagement.byType.reaction} reactions`}
              icon={Sparkles}
            />
          </section>

          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="rounded-xl border bg-card p-5 shadow-sm space-y-3">
              <div>
                <h2 className="text-sm font-semibold">Engagement Breakdown</h2>
                <p className="text-xs text-muted-foreground">Platform interaction mix</p>
              </div>
              <TrafficSourcesPieChart
                data={engagementPie}
                height={270}
                emptyText="No engagement interactions recorded in this period."
                testId="chart-engagement-pie"
              />
            </div>

            <div className="lg:col-span-2 rounded-xl border bg-card shadow-sm overflow-hidden">
              <div className="px-5 py-4 border-b flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold">Top Content Across Platform</h2>
                  <p className="text-xs text-muted-foreground">
                    Highest engagement-scoring items (unfiltered platform view)
                  </p>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-muted/40 text-xs text-muted-foreground uppercase">
                    <tr>
                      <th className="px-4 py-2.5 text-left font-medium">Type</th>
                      <th className="px-4 py-2.5 text-left font-medium">Preview</th>
                      <th className="px-4 py-2.5 text-right font-medium">Imps / Views</th>
                      <th className="px-4 py-2.5 text-right font-medium">Likes</th>
                      <th className="px-4 py-2.5 text-right font-medium">Comments</th>
                      <th className="px-4 py-2.5 text-right font-medium">Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {data.topContent.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-6 text-center text-muted-foreground">
                          No content activity recorded in this period.
                        </td>
                      </tr>
                    ) : (
                      data.topContent.map((item) => (
                        <tr key={`${item.contentType}:${item.contentId}`} className="hover:bg-muted/20">
                          <td className="px-4 py-2.5">
                            <Badge variant="outline" className="capitalize text-[11px]">
                              {item.contentType}
                            </Badge>
                          </td>
                          <td className="px-4 py-2.5 max-w-[240px]">
                            <p className="truncate font-medium">{item.preview}</p>
                            {item.authorId && (
                              <Link
                                href={`/admin/users?q=${encodeURIComponent(item.authorId)}`}
                                className="text-[11px] text-primary hover:underline"
                              >
                                Inspect author
                              </Link>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums">
                            {item.metrics.impressions || item.metrics.views}
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums">
                            {item.metrics.likes}
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums">
                            {item.metrics.comments}
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                            {item.metrics.engagementScore}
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
