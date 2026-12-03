'use client';

import * as React from 'react';
import { Activity, Clock, MessageSquare, PhoneCall, Radio, RefreshCw, Users } from 'lucide-react';
import {
  AdminAnalyticsHeader,
  AdminStatCard,
  formatCompactNumber,
} from '@/components/admin/admin-analytics-shell';
import { useAnalyticsDateRange } from '@/components/analytics/analytics-controls';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useAdminAnalyticsLive } from '@/hooks/useAdminAnalytics';

function formatAvgDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

export default function AdminAnalyticsLivePage() {
  const { range, setPeriod, setRange } = useAnalyticsDateRange('7d');
  const liveQuery = useAdminAnalyticsLive();
  const live = liveQuery.data;
  const ls = live?.liveStreams;

  return (
    <div className="space-y-6 pb-12">
      <AdminAnalyticsHeader
        title="Platform Live Analytics"
        subtitle="Real-time concurrency alongside platform-wide live streaming activity and top categories"
        period={range.period}
        onPeriodChange={setPeriod}
        range={range}
        onRangeChange={setRange}
        hidePeriodControls
        extraControls={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => liveQuery.refetch()}
            disabled={liveQuery.isFetching}
            className="gap-1.5"
          >
            <RefreshCw className={liveQuery.isFetching ? 'w-3.5 h-3.5 animate-spin' : 'w-3.5 h-3.5'} />
            Refresh
          </Button>
        }
      />

      {liveQuery.isLoading ? (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          {[1, 2, 3, 4, 5].map((n) => (
            <Skeleton key={n} className="h-24 rounded-xl" />
          ))}
        </div>
      ) : (
        <>
          <section className="space-y-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Real-Time Concurrency
            </h2>
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              <AdminStatCard
                label="Online Users"
                value={formatCompactNumber(live?.onlineUsers ?? 0)}
                icon={Users}
              />
              <AdminStatCard
                label="Active Chats"
                value={formatCompactNumber(live?.activeConversations ?? 0)}
                icon={MessageSquare}
              />
              <AdminStatCard
                label="Active Calls"
                value={formatCompactNumber(live?.activeCalls ?? 0)}
                icon={PhoneCall}
              />
              <AdminStatCard
                label="Msgs / min"
                value={formatCompactNumber(live?.messagesLastMinute ?? 0)}
                icon={Activity}
              />
              <AdminStatCard
                label="Live Streams Now"
                value={formatCompactNumber(ls?.activeStreamsNow ?? 0)}
                icon={Radio}
              />
            </div>
          </section>

          <section className="space-y-2" data-testid="admin-live-streams-section">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Live Streaming Volume
            </h2>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <AdminStatCard
                label="Streams Today"
                value={formatCompactNumber(ls?.streamsToday ?? 0)}
                icon={Radio}
              />
              <AdminStatCard
                label="Streams This Week"
                value={formatCompactNumber(ls?.streamsThisWeek ?? 0)}
                icon={Radio}
              />
              <AdminStatCard
                label="Avg Stream Duration"
                value={formatAvgDuration(ls?.avgDurationSeconds ?? 0)}
                icon={Clock}
              />
              <AdminStatCard
                label="Total Watch Hours"
                value={`${ls?.totalWatchHours ?? 0}h`}
                icon={Activity}
              />
            </div>
          </section>

          <section className="rounded-xl border bg-card p-5 space-y-3">
            <h2 className="text-sm font-semibold">Top Live Categories (Last 7 Days)</h2>
            {ls?.topCategories && ls.topCategories.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {ls.topCategories.map((cat) => (
                  <div key={cat.category} className="rounded-lg border bg-muted/30 p-3 space-y-1">
                    <p className="text-xs font-semibold capitalize">{cat.category}</p>
                    <p className="text-lg font-bold tabular-nums">
                      {cat.count} {cat.count === 1 ? 'stream' : 'streams'}
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                No category breakdown recorded yet in the last 7 days.
              </p>
            )}
          </section>
        </>
      )}
    </div>
  );
}
