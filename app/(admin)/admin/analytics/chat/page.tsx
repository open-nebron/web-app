'use client';

import * as React from 'react';
import { Clock, MessageCircle, MessageSquare, PhoneCall } from 'lucide-react';
import {
  AdminAnalyticsHeader,
  AdminStatCard,
  formatCompactNumber,
  formatShortDate,
} from '@/components/admin/admin-analytics-shell';
import {
  AnalyticsBarChart,
  AnalyticsLineChart,
  TrafficSourcesPieChart,
} from '@/components/analytics/analytics-charts';
import { Skeleton } from '@/components/ui/skeleton';
import { useAdminAnalyticsChat } from '@/hooks/useAdminAnalytics';
import { useAnalyticsDateRange } from '@/components/analytics/analytics-controls';

export default function AdminChatAnalyticsPage() {
  const { range, setPeriod, setRange } = useAnalyticsDateRange('30d');
  const query = useAdminAnalyticsChat(range);
  const data = query.data;

  const dailyRows = React.useMemo(() => {
    if (!data?.daily) return [];
    return data.daily.map((d) => ({
      dateLabel: formatShortDate(d.date),
      messages: d.messages,
      activeConversations: d.activeConversations,
    }));
  }, [data]);

  const callTypePie = React.useMemo(() => {
    if (!data?.calls?.byType) return [];
    return [
      { name: 'Audio Calls', value: data.calls.byType.audio },
      { name: 'Video Calls', value: data.calls.byType.video },
    ].filter((d) => d.value > 0);
  }, [data]);

  const convMixPie = React.useMemo(() => {
    if (!data) return [];
    const dmCount = Math.max(0, data.totalConversations - data.groups.totalGroups);
    return [
      { name: 'Direct Messages', value: dmCount },
      { name: 'Group Chats', value: data.groups.totalGroups },
    ].filter((d) => d.value > 0);
  }, [data]);

  return (
    <div className="p-8 space-y-6 max-w-7xl mx-auto">
      <AdminAnalyticsHeader
        title="Chat & Voice Calls"
        subtitle="Messaging volume, group vs direct conversation breakdown, call duration histograms, and audio/video usage."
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
          Failed to load chat and voice analytics.
        </div>
      ) : (
        <>
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <AdminStatCard
              label="Messages Sent"
              value={formatCompactNumber(data.totalMessages)}
              subvalue={`${data.avgMessagesPerConversation} avg per conversation`}
              icon={MessageSquare}
            />
            <AdminStatCard
              label="Group Chats"
              value={`${data.groups.activeGroups} / ${data.groups.totalGroups}`}
              subvalue={`Active groups / ${data.totalConversations} total convs`}
              icon={MessageCircle}
            />
            <AdminStatCard
              label="Calls Made"
              value={formatCompactNumber(data.calls.total)}
              subvalue={`${data.calls.byType.audio} audio • ${data.calls.byType.video} video`}
              icon={PhoneCall}
            />
            <AdminStatCard
              label="Call Minutes"
              value={`${data.calls.totalMinutes}m`}
              subvalue={`Avg call duration: ${data.calls.avgDurationSeconds}s`}
              icon={Clock}
            />
          </section>

          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 rounded-xl border bg-card p-5 shadow-sm space-y-3">
              <div>
                <h2 className="text-sm font-semibold">Daily Messages & Active Conversations</h2>
                <p className="text-xs text-muted-foreground">Messaging cadence over selected window</p>
              </div>
              <AnalyticsLineChart
                data={dailyRows}
                xKey="dateLabel"
                height={260}
                testId="chart-chat-daily"
                series={[
                  { dataKey: 'messages', name: 'Messages', color: '#8b5cf6' },
                  { dataKey: 'activeConversations', name: 'Active Conversations', color: '#14b8a6' },
                ]}
              />
            </div>

            <div className="rounded-xl border bg-card p-5 shadow-sm space-y-3">
              <div>
                <h2 className="text-sm font-semibold">Group vs DM Conversations</h2>
                <p className="text-xs text-muted-foreground">Total conversation split</p>
              </div>
              <TrafficSourcesPieChart
                data={convMixPie}
                height={260}
                emptyText="No conversations recorded yet."
                testId="chart-conv-split"
              />
            </div>
          </section>

          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border bg-card p-5 shadow-sm space-y-3">
              <div>
                <h2 className="text-sm font-semibold">Call Duration Distribution</h2>
                <p className="text-xs text-muted-foreground">Completed calls grouped by length</p>
              </div>
              <AnalyticsBarChart
                data={data.calls.durationHistogram}
                xKey="bucket"
                height={250}
                testId="chart-call-histogram"
                bars={[{ dataKey: 'count', name: 'Calls', color: '#3b82f6' }]}
              />
            </div>

            <div className="rounded-xl border bg-card p-5 shadow-sm space-y-3">
              <div>
                <h2 className="text-sm font-semibold">Audio vs Video Calls</h2>
                <p className="text-xs text-muted-foreground">Call mode breakdown</p>
              </div>
              <TrafficSourcesPieChart
                data={callTypePie}
                height={250}
                emptyText="No calls recorded in this period."
                testId="chart-call-mode-pie"
              />
            </div>
          </section>
        </>
      )}
    </div>
  );
}
