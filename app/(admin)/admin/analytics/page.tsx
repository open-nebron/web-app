'use client';

import * as React from 'react';
import Link from 'next/link';
import {
  Activity,
  FileText,
  Heart,
  MessageSquare,
  PhoneCall,
  RefreshCw,
  ShieldAlert,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  AdminAnalyticsHeader,
  AdminStatCard,
  formatCompactNumber,
  formatShortDate,
} from '@/components/admin/admin-analytics-shell';
import {
  ComparisonToggleSwitch,
  useAnalyticsDateRange,
} from '@/components/analytics/analytics-controls';
import { AnalyticsLineChart } from '@/components/analytics/analytics-charts';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  useAdminAnalyticsLive,
  useAdminAnalyticsOverview,
} from '@/hooks/useAdminAnalytics';

export default function AdminAnalyticsOverviewPage() {
  const { range, setPeriod, setRange, rangeLabel } = useAnalyticsDateRange('30d');
  const [compare, setCompare] = React.useState(false);
  const overviewQuery = useAdminAnalyticsOverview(range, compare);
  const liveQuery = useAdminAnalyticsLive();

  const data = overviewQuery.data;
  const live = liveQuery.data;

  const totalContentCreated = data
    ? data.content.postsCreated + data.content.reelsCreated + data.content.storiesCreated
    : 0;
  const prevContentCreated = data?.comparison
    ? data.comparison.content.postsCreated +
      data.comparison.content.reelsCreated +
      data.comparison.content.storiesCreated
    : 0;
  const contentDeltaPct =
    compare && data?.comparison
      ? prevContentCreated === 0
        ? totalContentCreated > 0
          ? 100
          : 0
        : Number((((totalContentCreated - prevContentCreated) / prevContentCreated) * 100).toFixed(1))
      : undefined;

  const totalInteractions = data
    ? data.content.totalLikes +
      data.content.totalComments +
      data.content.totalShares +
      data.content.totalSaves
    : 0;
  const prevInteractions = data?.comparison
    ? data.comparison.content.totalLikes +
      data.comparison.content.totalComments +
      data.comparison.content.totalShares +
      data.comparison.content.totalSaves
    : 0;
  const engDeltaPct =
    compare && data?.comparison
      ? prevInteractions === 0
        ? totalInteractions > 0
          ? 100
          : 0
        : Number((((totalInteractions - prevInteractions) / prevInteractions) * 100).toFixed(1))
      : undefined;

  const engagementPerUser =
    data && data.users.active30d > 0
      ? (totalInteractions / Math.max(1, data.users.active30d)).toFixed(1)
      : '0.0';

  const timelineRows = React.useMemo(() => {
    if (!data?.timeline) return [];
    const prevTimeline = data.comparison?.timeline ?? [];
    return data.timeline.map((pt, idx) => {
      const prevPt = prevTimeline[idx];
      return {
        dateLabel: formatShortDate(pt.date),
        usersActive: pt.users.active,
        usersNew: pt.users.new,
        prevUsersNew: prevPt?.users?.new ?? 0,
        posts: pt.content.posts,
        reels: pt.content.reels,
        stories: pt.content.stories,
        prevTotalContent: prevPt
          ? prevPt.content.posts + prevPt.content.reels + prevPt.content.stories
          : 0,
        messages: pt.chat.messages,
        prevMessages: prevPt?.chat?.messages ?? 0,
      };
    });
  }, [data]);

  return (
    <div className="p-8 space-y-6 max-w-7xl mx-auto">
      <AdminAnalyticsHeader
        title="Platform Analytics"
        subtitle="Real-time health, growth, engagement, chat activity, and moderation across Nebron."
        period={range.period}
        onPeriodChange={setPeriod}
        range={range}
        onRangeChange={setRange}
        extraControls={
          <ComparisonToggleSwitch checked={compare} onCheckedChange={setCompare} />
        }
      />

      {/* Live counters strip (30s polling) */}
      <section
        data-testid="live-counters-strip"
        className="rounded-xl border bg-card/80 px-5 py-3.5 shadow-sm flex flex-wrap items-center justify-between gap-4"
      >
        <div className="flex items-center gap-2.5">
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
          </span>
          <span className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            Live Telemetry (30s poll)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-6 text-sm">
          <div>
            <span className="text-xs text-muted-foreground mr-1.5">Online Users:</span>
            <span className="font-bold tabular-nums">{live?.onlineUsers ?? 0}</span>
          </div>
          <div>
            <span className="text-xs text-muted-foreground mr-1.5">Active Convs (5m):</span>
            <span className="font-bold tabular-nums">{live?.activeConversations ?? 0}</span>
          </div>
          <div>
            <span className="text-xs text-muted-foreground mr-1.5">Active Calls:</span>
            <span className="font-bold tabular-nums">{live?.activeCalls ?? 0}</span>
          </div>
          <div>
            <span className="text-xs text-muted-foreground mr-1.5">Msgs / min:</span>
            <span className="font-bold tabular-nums">{live?.messagesLastMinute ?? 0}</span>
          </div>
          <div>
            <span className="text-xs text-muted-foreground mr-1.5">Signups / hr:</span>
            <span className="font-bold tabular-nums">{live?.signupsLastHour ?? 0}</span>
          </div>
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => liveQuery.refetch()}
          disabled={liveQuery.isFetching}
          className="h-8 text-xs gap-1.5"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${liveQuery.isFetching ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </section>

      {overviewQuery.isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-32 rounded-xl" />
          ))}
        </div>
      ) : overviewQuery.isError || !data ? (
        <div className="rounded-xl border border-destructive/40 bg-destructive/5 p-6 text-sm text-destructive">
          Failed to load platform overview analytics.
        </div>
      ) : (
        <>
          {/* 4 Summary KPI cards */}
          <section
            data-testid="overview-kpi-grid"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5"
          >
            <AdminStatCard
              label="Total Users"
              value={formatCompactNumber(data.users.total)}
              subvalue={`+${data.users.new} new • ${data.users.active24h} DAU / ${data.users.active7d} WAU / ${data.users.active30d} MAU`}
              trendPct={compare ? data.deltas?.usersNew : data.trend.users}
              icon={Users}
              testId="kpi-total-users"
            />
            <AdminStatCard
              label="Content Created"
              value={formatCompactNumber(totalContentCreated)}
              subvalue={`${data.content.postsCreated} posts • ${data.content.reelsCreated} reels • ${data.content.storiesCreated} stories`}
              trendPct={compare ? contentDeltaPct : data.trend.content}
              icon={FileText}
              testId="kpi-content-created"
            />
            <AdminStatCard
              label="Engagement Rate"
              value={`${engagementPerUser} / MAU`}
              subvalue={`${formatCompactNumber(totalInteractions)} actions (${data.content.totalLikes} likes, ${data.content.totalComments} comments)`}
              trendPct={engDeltaPct}
              icon={Heart}
              testId="kpi-engagement-rate"
            />
            <AdminStatCard
              label="Messages & Calls"
              value={formatCompactNumber(data.chat.messagesSent)}
              subvalue={`${data.chat.conversationsActive} active convs • ${data.chat.callsMade} calls (${data.chat.callMinutes}m)`}
              trendPct={compare ? data.deltas?.messagesSent : data.trend.chat}
              icon={MessageSquare}
              testId="kpi-messages-calls"
            />
          </section>

          {/* Secondary Moderation & Verified Strip */}
          <section className="rounded-xl border bg-card p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-6 text-sm">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-amber-500" />
                <span className="text-muted-foreground">Pending Reports:</span>
                <span className="font-semibold">{data.moderation.pendingBacklog}</span>
              </div>
              <div>
                <span className="text-muted-foreground">Created ({rangeLabel}):</span>{' '}
                <span className="font-semibold">{data.moderation.reportsCreated}</span>
              </div>
              <div>
                <span className="text-muted-foreground">Resolved:</span>{' '}
                <span className="font-semibold">{data.moderation.reportsResolved}</span>
              </div>
              <div>
                <span className="text-muted-foreground">Avg Resolution:</span>{' '}
                <span className="font-semibold">{data.moderation.avgResolutionTimeHours}h</span>
              </div>
              <div>
                <span className="text-muted-foreground">Banned / Verified:</span>{' '}
                <span className="font-semibold">
                  {data.users.banned} / {data.users.verified}
                </span>
              </div>
            </div>
            <Link
              href="/admin/analytics/moderation"
              className="text-xs font-medium text-primary hover:underline"
            >
              View Moderation Analytics →
            </Link>
          </section>

          {/* 3 Timeline Line Charts */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="rounded-xl border bg-card p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold">Active & New Users</h2>
                  <p className="text-xs text-muted-foreground">Daily active vs new signups</p>
                </div>
                <UserPlus className="h-4 w-4 text-muted-foreground" />
              </div>
              <AnalyticsLineChart
                data={timelineRows}
                xKey="dateLabel"
                height={230}
                testId="chart-users-timeline"
                series={[
                  { dataKey: 'usersActive', name: 'Active Users', color: '#6366f1' },
                  { dataKey: 'usersNew', name: 'New Users', color: '#14b8a6' },
                  ...(compare
                    ? [
                        {
                          dataKey: 'prevUsersNew',
                          name: 'Prev New Users',
                          color: '#94a3b8',
                          dashed: true,
                        },
                      ]
                    : []),
                ]}
              />
            </div>

            <div className="rounded-xl border bg-card p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold">Content Created</h2>
                  <p className="text-xs text-muted-foreground">Posts, reels, and stories</p>
                </div>
                <Activity className="h-4 w-4 text-muted-foreground" />
              </div>
              <AnalyticsLineChart
                data={timelineRows}
                xKey="dateLabel"
                height={230}
                testId="chart-content-timeline"
                series={[
                  { dataKey: 'posts', name: 'Posts', color: '#3b82f6' },
                  { dataKey: 'reels', name: 'Reels', color: '#ec4899' },
                  { dataKey: 'stories', name: 'Stories', color: '#f59e0b' },
                  ...(compare
                    ? [
                        {
                          dataKey: 'prevTotalContent',
                          name: 'Prev Total Content',
                          color: '#94a3b8',
                          dashed: true,
                        },
                      ]
                    : []),
                ]}
              />
            </div>

            <div className="rounded-xl border bg-card p-5 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold">Chat Messages Volume</h2>
                  <p className="text-xs text-muted-foreground">Daily message throughput</p>
                </div>
                <PhoneCall className="h-4 w-4 text-muted-foreground" />
              </div>
              <AnalyticsLineChart
                data={timelineRows}
                xKey="dateLabel"
                height={230}
                testId="chart-messages-timeline"
                series={[
                  { dataKey: 'messages', name: 'Messages', color: '#8b5cf6' },
                  ...(compare
                    ? [
                        {
                          dataKey: 'prevMessages',
                          name: 'Previous Period',
                          color: '#94a3b8',
                          dashed: true,
                        },
                      ]
                    : []),
                ]}
              />
            </div>
          </section>

          {live?.liveStreams && (
            <section className="rounded-xl border bg-card p-5 shadow-sm space-y-3" data-testid="admin-overview-live-streams">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold">Live Streaming Pulse</h2>
                  <p className="text-xs text-muted-foreground">
                    Streams today, weekly watch hours, and active broadcasts
                  </p>
                </div>
                <Button asChild size="sm" variant="outline">
                  <Link href="/admin/analytics/live">Full Live Analytics</Link>
                </Button>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                <div className="rounded-lg border bg-muted/30 p-3">
                  <p className="text-xs text-muted-foreground">Active Now</p>
                  <p className="text-lg font-bold tabular-nums">{live.liveStreams.activeStreamsNow}</p>
                </div>
                <div className="rounded-lg border bg-muted/30 p-3">
                  <p className="text-xs text-muted-foreground">Streams Today</p>
                  <p className="text-lg font-bold tabular-nums">{live.liveStreams.streamsToday}</p>
                </div>
                <div className="rounded-lg border bg-muted/30 p-3">
                  <p className="text-xs text-muted-foreground">Streams This Week</p>
                  <p className="text-lg font-bold tabular-nums">{live.liveStreams.streamsThisWeek}</p>
                </div>
                <div className="rounded-lg border bg-muted/30 p-3">
                  <p className="text-xs text-muted-foreground">Total Watch Hours</p>
                  <p className="text-lg font-bold tabular-nums">{live.liveStreams.totalWatchHours}h</p>
                </div>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
