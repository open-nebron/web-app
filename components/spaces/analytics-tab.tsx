'use client';

import React, { useState } from 'react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { BarChart3, Loader2 } from 'lucide-react';
import { useSpaceAnalytics } from '@/hooks/useSpaces';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function AnalyticsTab({
  spaceId,
  canManageSpace,
}: {
  spaceId: string;
  canManageSpace: boolean;
}) {
  const [period, setPeriod] = useState<'7d' | '30d' | '90d'>('30d');
  const { data, isLoading } = useSpaceAnalytics(spaceId, period, canManageSpace);

  if (!canManageSpace) {
    return (
      <p className="text-sm text-muted-foreground">
        Requires Manage Space permission to view owner analytics.
      </p>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold text-base flex items-center gap-1.5">
            <BarChart3 className="w-4 h-4 text-primary" /> Space Analytics
          </h3>
          <p className="text-xs text-muted-foreground">
            Daily member growth, message volume, voice usage, and retention cohorts.
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {(['7d', '30d', '90d'] as const).map((p) => (
            <Button
              key={p}
              type="button"
              size="sm"
              variant={period === p ? 'default' : 'outline'}
              className="h-8 text-xs"
              onClick={() => setPeriod(p)}
              data-testid={`analytics-period-${p}`}
            >
              {p}
            </Button>
          ))}
        </div>
      </div>

      {isLoading || !data ? (
        <div className="flex items-center gap-2 text-sm text-muted-foreground py-8">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading analytics...
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Member Growth</CardTitle>
              <CardDescription>Total members across {period}</CardDescription>
            </CardHeader>
            <CardContent className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.memberGrowth}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} tickFormatter={(v) => String(v).slice(5)} />
                  <YAxis tick={{ fontSize: 10 }} allowDecimals={false} />
                  <Tooltip />
                  <Area type="monotone" dataKey="total" stroke="#6366f1" fill="#6366f1" fillOpacity={0.2} />
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Message Activity</CardTitle>
              <CardDescription>Messages per day across {period}</CardDescription>
            </CardHeader>
            <CardContent className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.messageActivity}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} tickFormatter={(v) => String(v).slice(5)} />
                  <YAxis tick={{ fontSize: 10 }} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Voice Minutes</CardTitle>
              <CardDescription>Daily voice activity minutes</CardDescription>
            </CardHeader>
            <CardContent className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.voiceMinutes}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} tickFormatter={(v) => String(v).slice(5)} />
                  <YAxis tick={{ fontSize: 10 }} allowDecimals={false} />
                  <Tooltip />
                  <Area type="monotone" dataKey="minutes" stroke="#0ea5e9" fill="#0ea5e9" fillOpacity={0.2} />
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Peak Hours (UTC)</CardTitle>
              <CardDescription>Average active message volume by hour</CardDescription>
            </CardHeader>
            <CardContent className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.peakHours}>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                  <XAxis dataKey="hour" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="avgActive" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Channel Breakdown</CardTitle>
            </CardHeader>
            <CardContent>
              {data.channelBreakdown.length === 0 ? (
                <p className="text-xs text-muted-foreground">No channel message activity recorded yet.</p>
              ) : (
                <div className="space-y-2 text-sm">
                  {data.channelBreakdown.map((ch) => (
                    <div key={ch.channelId} className="flex items-center justify-between py-1 border-b last:border-b-0">
                      <span className="font-medium">#{ch.name}</span>
                      <span className="text-xs text-muted-foreground">
                        {ch.messageCount} msgs &middot; {ch.uniqueAuthors} authors
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Retention Cohorts</CardTitle>
            </CardHeader>
            <CardContent>
              {data.retentionCohorts.length === 0 ? (
                <p className="text-xs text-muted-foreground">No cohort data in this period.</p>
              ) : (
                <div className="space-y-1.5 text-xs">
                  {data.retentionCohorts.map((c) => (
                    <div key={c.week} className="flex items-center justify-between py-1 border-b last:border-b-0">
                      <span className="font-mono">{c.week}</span>
                      <span>
                        Size: {c.cohortSize} &middot; 7d: {c.retained7d} &middot; 30d: {c.retained30d}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
