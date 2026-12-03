'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Download,
  FileText,
  Layers,
  MessageSquare,
  ShieldAlert,
  TrendingUp,
  UserCheck,
  Radio,
} from 'lucide-react';
import {
  AnalyticsDateRangeControl,
  AnalyticsExportDropdown,
} from '@/components/analytics/analytics-controls';
import { formatShortDate } from '@/components/analytics/analytics-shell';
import { adminApi, type AdminAnalyticsPeriod, type AdminAnalyticsRangeInput } from '@/lib/admin-api';
import { cn } from '@/lib/utils';

export { formatShortDate };

export function formatCompactNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  if (Math.abs(value) < 1000) return String(value);
  return new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value);
}

const ADMIN_ANALYTICS_TABS = [
  { href: '/admin/analytics', label: 'Overview', icon: BarChart3, exact: true },
  { href: '/admin/analytics/live', label: 'Live', icon: Radio },
  { href: '/admin/analytics/users', label: 'Users', icon: UserCheck },
  { href: '/admin/analytics/content', label: 'Content', icon: FileText },
  { href: '/admin/analytics/chat', label: 'Chat', icon: MessageSquare },
  { href: '/admin/analytics/moderation', label: 'Moderation', icon: ShieldAlert },
  { href: '/admin/analytics/features', label: 'Features', icon: Layers },
  { href: '/admin/analytics/growth', label: 'Growth', icon: TrendingUp },
  { href: '/admin/analytics/export', label: 'Bulk export', icon: Download },
];

export function formatPct(ratio: number): string {
  return `${(ratio * 100).toFixed(1)}%`;
}

export function AdminAnalyticsHeader({
  title,
  subtitle,
  period,
  onPeriodChange,
  range,
  onRangeChange,
  extraControls,
  hidePeriodControls = false,
}: {
  title: string;
  subtitle: string;
  period: AdminAnalyticsPeriod;
  onPeriodChange: (p: AdminAnalyticsPeriod) => void;
  range?: AdminAnalyticsRangeInput;
  onRangeChange?: (r: AdminAnalyticsRangeInput) => void;
  extraControls?: React.ReactNode;
  hidePeriodControls?: boolean;
}) {
  const pathname = usePathname();
  const effectiveRange: AdminAnalyticsRangeInput = range ?? { period };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
          {extraControls}
          {!hidePeriodControls && (
            <>
              <AnalyticsDateRangeControl
                period={period}
                onChange={onPeriodChange}
                range={range}
                onRangeChange={onRangeChange}
              />
              <AnalyticsExportDropdown
                onExportCsv={() => adminApi.downloadPlatformCsv(effectiveRange)}
                defaultCsvName={`nebron-admin-platform-${effectiveRange.period}.csv`}
              />
            </>
          )}
        </div>
      </div>

      <nav
        className="flex items-center gap-1.5 overflow-x-auto border-b pb-3 print:hidden"
        aria-label="Admin analytics sections"
        data-testid="admin-analytics-tabs"
      >
        {ADMIN_ANALYTICS_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = tab.exact
            ? pathname === tab.href
            : pathname.startsWith(tab.href);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={cn(
                'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors',
                active
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted'
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

export function AdminStatCard({
  label,
  value,
  subvalue,
  trendPct,
  icon: Icon,
  testId,
}: {
  label: string;
  value: string | number;
  subvalue?: string;
  trendPct?: number;
  icon: React.ComponentType<{ className?: string }>;
  testId?: string;
}) {
  const hasTrend = typeof trendPct === 'number' && !Number.isNaN(trendPct);
  const positive = (trendPct ?? 0) >= 0;

  return (
    <div
      data-testid={testId}
      className="rounded-xl border bg-card p-5 shadow-sm flex flex-col justify-between gap-2"
    >
      <div className="flex items-center justify-between text-muted-foreground">
        <span className="text-xs font-medium uppercase tracking-wider">{label}</span>
        <span className="p-1.5 rounded-md bg-muted/60">
          <Icon className="h-4 w-4 text-primary" />
        </span>
      </div>

      <div className="flex items-baseline justify-between gap-2">
        <span className="text-2xl font-bold tracking-tight tabular-nums">{value}</span>
        {hasTrend && (
          <span
            className={cn(
              'inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-xs font-semibold tabular-nums',
              positive
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
            )}
          >
            {positive ? (
              <ArrowUpRight className="h-3 w-3" />
            ) : (
              <ArrowDownRight className="h-3 w-3" />
            )}
            {Math.abs(trendPct).toFixed(1)}%
          </span>
        )}
      </div>

      {subvalue && <p className="text-xs text-muted-foreground">{subvalue}</p>}
    </div>
  );
}
