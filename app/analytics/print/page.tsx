'use client';

import * as React from 'react';
import { AnalyticsLineChart } from '@/components/analytics/analytics-charts';
import { formatShortDate } from '@/components/analytics/analytics-shell';
import { Button } from '@/components/ui/button';
import { analyticsApi, type VerifyPrintTokenResponse } from '@/lib/analytics-api';
import { useAuthStore } from '@/lib/auth-store';
import type { AnalyticsPeriod } from '@/lib/types';

export default function AnalyticsPrintPage() {
  const authStatus = useAuthStore((s) => s.status);
  const [hasTokenParam] = React.useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return Boolean(new URLSearchParams(window.location.search).get('token'));
  });
  const [report, setReport] = React.useState<VerifyPrintTokenResponse | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    if (!hasTokenParam && authStatus === 'loading') {
      return;
    }

    let cancelled = false;
    async function load() {
      try {
        const sp =
          typeof window !== 'undefined'
            ? new URLSearchParams(window.location.search)
            : new URLSearchParams();
        const token = sp.get('token');
        const period = (sp.get('period') as AnalyticsPeriod) || '30d';
        const from = sp.get('from') || undefined;
        const to = sp.get('to') || undefined;

        if (token) {
          const verified = await analyticsApi.verifyPrintToken(token);
          if (!cancelled) setReport(verified);
        } else if (authStatus !== 'authenticated') {
          if (!cancelled) setError('Sign in or pass a valid print token to view this report.');
        } else {
          const range = from && to ? { period, from, to } : period;
          const [overview, posts, reels, stories, hashtagsRes] = await Promise.all([
            analyticsApi.getOverview(range),
            analyticsApi.getPostsAnalytics({ period, from, to, limit: 20 }),
            analyticsApi.getReelsAnalytics({ period, from, to, limit: 20 }),
            analyticsApi.getStoriesAnalytics({ period, from, to, limit: 20 }),
            analyticsApi.getHashtagsAnalytics(range, 10),
          ]);
          if (!cancelled) {
            setReport({
              valid: true,
              user: { userId: 'me', username: 'creator', name: null },
              range: { period: overview.period, from: overview.from ?? null, to: overview.to ?? null },
              overview,
              posts,
              reels,
              stories,
              hashtags: hashtagsRes.hashtags,
            });
          }
        }
      } catch (err: any) {
        if (!cancelled) {
          setError(err?.message || 'Unable to verify print token or load report.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [authStatus, hasTokenParam]);

  if (loading) {
    return (
      <div className="min-h-screen bg-white text-slate-900 p-10 flex items-center justify-center">
        <p className="text-sm font-medium">Preparing printable analytics report...</p>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="min-h-screen bg-white text-slate-900 p-10 flex flex-col items-center justify-center gap-2">
        <h1 className="text-lg font-bold text-rose-600">Print Report Unavailable</h1>
        <p className="text-sm text-slate-600">{error || 'Invalid report token.'}</p>
      </div>
    );
  }

  const { overview, posts, reels, hashtags, user, range } = report;
  const chartData = overview.dailyActivity.map((d) => ({
    label: formatShortDate(d.date),
    followersGained: d.followersGained,
    engagement: d.engagement,
    views: d.views,
    impressions: d.impressions,
  }));

  const rangeText =
    range.from && range.to ? `${range.from} to ${range.to}` : `Last ${range.period}`;
  const combinedContent = [
    ...posts.map((p) => ({
      type: 'Post',
      preview: p.preview || p.postId,
      reachOrViews: p.reach,
      likes: p.likes,
      comments: p.comments,
      rate: `${p.engagementRate}%`,
    })),
    ...reels.map((r) => ({
      type: 'Reel',
      preview: r.preview || r.reelId,
      reachOrViews: r.views,
      likes: r.likes,
      comments: r.comments,
      rate: `${r.completionRate}%`,
    })),
  ].slice(0, 20);

  return (
    <div
      data-testid="analytics-print-root"
      className="min-h-screen bg-white text-slate-900 p-8 max-w-4xl mx-auto space-y-10"
    >
      <style>{`
        @media print {
          .print-page-break { break-after: page; page-break-after: always; }
          .no-print { display: none !important; }
          body { background: #fff !important; }
        }
      `}</style>

      <div className="no-print flex items-center justify-between border-b pb-4">
        <span className="text-xs text-slate-500">Print-ready 4-page creator report</span>
        <Button type="button" size="sm" onClick={() => window.print()}>
          Print / Save PDF
        </Button>
      </div>

      {/* Page 1: Summary */}
      <section className="print-page-break space-y-6">
        <div className="border-b pb-4">
          <p className="text-xs uppercase tracking-wider text-indigo-600 font-semibold">
            Nebron Analytics Report
          </p>
          <h1 className="text-2xl font-bold mt-1">@{user.username}</h1>
          <p className="text-sm text-slate-600">Period: {rangeText}</p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="rounded-lg border p-4">
            <p className="text-xs text-slate-500">Followers</p>
            <p className="text-xl font-bold mt-1">{overview.followers.total}</p>
            <p className="text-xs text-slate-600">+{overview.followers.gained} gained</p>
          </div>
          <div className="rounded-lg border p-4">
            <p className="text-xs text-slate-500">Impressions</p>
            <p className="text-xl font-bold mt-1">{overview.engagement.impressions}</p>
            <p className="text-xs text-slate-600">{overview.engagement.reach} reach</p>
          </div>
          <div className="rounded-lg border p-4">
            <p className="text-xs text-slate-500">Views</p>
            <p className="text-xl font-bold mt-1">{overview.engagement.views}</p>
            <p className="text-xs text-slate-600">{overview.profileVisits} profile visits</p>
          </div>
          <div className="rounded-lg border p-4">
            <p className="text-xs text-slate-500">Interactions</p>
            <p className="text-xl font-bold mt-1">
              {overview.engagement.likes +
                overview.engagement.comments +
                overview.engagement.shares +
                overview.engagement.saves}
            </p>
            <p className="text-xs text-slate-600">
              {overview.engagement.likes} likes · {overview.engagement.comments} comments
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <h2 className="text-base font-semibold">Top Content</h2>
          <div className="divide-y rounded-lg border">
            {overview.topContent.length === 0 ? (
              <p className="p-4 text-sm text-slate-500">No content activity in selected range.</p>
            ) : (
              overview.topContent.slice(0, 5).map((item) => (
                <div key={item.contentId} className="p-3 flex items-center justify-between text-sm">
                  <span className="font-medium truncate max-w-md">
                    [{item.contentType.toUpperCase()}] {item.preview}
                  </span>
                  <span className="text-xs text-slate-600">
                    {item.metrics.impressions} imps · {item.metrics.likes} likes · score{' '}
                    {item.metrics.engagementScore}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Page 2-3: Charts & Insights */}
      <section className="print-page-break space-y-6">
        <h2 className="text-lg font-bold border-b pb-2">Performance Charts</h2>
        <div className="rounded-lg border p-4 space-y-2">
          <h3 className="text-sm font-semibold">Daily Engagement & Views</h3>
          <AnalyticsLineChart
            data={chartData}
            xKey="label"
            height={220}
            series={[
              { dataKey: 'engagement', name: 'Engagements', color: '#4f46e5' },
              { dataKey: 'views', name: 'Views', color: '#0d9488' },
            ]}
          />
        </div>
        <div className="rounded-lg border p-4 space-y-2">
          <h3 className="text-sm font-semibold">Daily Impressions & Followers Gained</h3>
          <AnalyticsLineChart
            data={chartData}
            xKey="label"
            height={220}
            series={[
              { dataKey: 'impressions', name: 'Impressions', color: '#ec4899' },
              { dataKey: 'followersGained', name: 'Followers Gained', color: '#f59e0b' },
            ]}
          />
        </div>
        {hashtags.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">Top Hashtags</h3>
            <div className="flex flex-wrap gap-2">
              {hashtags.slice(0, 10).map((h) => (
                <span
                  key={h.tag}
                  className="px-2.5 py-1 rounded border text-xs bg-slate-50 font-medium"
                >
                  #{h.tag} ({h.posts} posts · {h.avgEngagementRate}% avg eng)
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Page 4: Per-content Table (Top 20) */}
      <section className="space-y-4">
        <h2 className="text-lg font-bold border-b pb-2">Per-Content Breakdown (Top 20)</h2>
        <table className="w-full text-xs border-collapse border">
          <thead className="bg-slate-100">
            <tr>
              <th className="border px-3 py-2 text-left">Type</th>
              <th className="border px-3 py-2 text-left">Caption / Preview</th>
              <th className="border px-3 py-2 text-right">Reach / Views</th>
              <th className="border px-3 py-2 text-right">Likes</th>
              <th className="border px-3 py-2 text-right">Comments</th>
              <th className="border px-3 py-2 text-right">Rate</th>
            </tr>
          </thead>
          <tbody>
            {combinedContent.length === 0 ? (
              <tr>
                <td colSpan={6} className="border px-3 py-4 text-center text-slate-500">
                  No posts or reels recorded in this period.
                </td>
              </tr>
            ) : (
              combinedContent.map((row, idx) => (
                <tr key={idx}>
                  <td className="border px-3 py-2 font-medium">{row.type}</td>
                  <td className="border px-3 py-2 max-w-xs truncate">{row.preview}</td>
                  <td className="border px-3 py-2 text-right">{row.reachOrViews}</td>
                  <td className="border px-3 py-2 text-right">{row.likes}</td>
                  <td className="border px-3 py-2 text-right">{row.comments}</td>
                  <td className="border px-3 py-2 text-right">{row.rate}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
