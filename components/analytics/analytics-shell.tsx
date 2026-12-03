'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowDownRight,
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  Film,
  FileText,
  Hash,
  Radio,
  Users,
} from 'lucide-react';
import { AppHeader } from '@/components/layout/app-header';
import { Button } from '@/components/ui/button';
import { analyticsApi } from '@/lib/analytics-api';
import {
  ANALYTICS_PERIOD_OPTIONS,
  AnalyticsDateRangeControl,
  AnalyticsExportDropdown,
} from './analytics-controls';
import { cn } from '@/lib/utils';
import type { AnalyticsDateRange, AnalyticsPeriod } from '@/lib/types';

export { ANALYTICS_PERIOD_OPTIONS };

const NAV_ITEMS = [
  { href: '/analytics', label: 'Overview', icon: BarChart3, exact: true },
  { href: '/analytics/posts', label: 'Posts', icon: FileText },
  { href: '/analytics/reels', label: 'Reels', icon: Film },
  { href: '/analytics/stories', label: 'Stories', icon: Radio },
  { href: '/analytics/live', label: 'Live', icon: Radio },
  { href: '/analytics/hashtags', label: 'Hashtags', icon: Hash },
  { href: '/analytics/audience', label: 'Audience', icon: Users },
];

export function AnalyticsPeriodSelector({
  period,
  onChange,
  range,
  onRangeChange,
}: {
  period: AnalyticsPeriod;
  onChange: (p: AnalyticsPeriod) => void;
  range?: AnalyticsDateRange;
  onRangeChange?: (r: AnalyticsDateRange) => void;
}) {
  return (
    <AnalyticsDateRangeControl
      period={period}
      onChange={onChange}
      range={range}
      onRangeChange={onRangeChange}
    />
  );
}

export function AnalyticsHeader({
  title,
  subtitle,
  period,
  onPeriodChange,
  range,
  onRangeChange,
  backHref,
  backLabel,
  extraControls,
}: {
  title: string;
  subtitle?: string;
  period: AnalyticsPeriod;
  onPeriodChange: (p: AnalyticsPeriod) => void;
  range?: AnalyticsDateRange;
  onRangeChange?: (r: AnalyticsDateRange) => void;
  backHref?: string;
  backLabel?: string;
  extraControls?: React.ReactNode;
}) {
  const pathname = usePathname();
  const effectiveRange: AnalyticsDateRange = range ?? { period };

  return (
    <div className="space-y-4">
      <AppHeader title={title} />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-1">
            {backHref && (
              <Link
                href={backHref}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors mb-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{backLabel || 'Back'}</span>
              </Link>
            )}
            {subtitle ? (
              <p className="text-sm text-muted-foreground">{subtitle}</p>
            ) : (
              <span className="sr-only">{title}</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {extraControls}
            <AnalyticsDateRangeControl
              period={period}
              onChange={onPeriodChange}
              range={range}
              onRangeChange={onRangeChange}
            />
            <AnalyticsExportDropdown
              onExportCsv={() => analyticsApi.downloadCsv(effectiveRange)}
              onExportPdf={() => analyticsApi.downloadPdf(effectiveRange)}
              defaultCsvName={`nebron-analytics-${effectiveRange.period}.csv`}
              defaultPdfName={`nebron-analytics-${effectiveRange.period}.pdf`}
            />
          </div>
        </div>

        <nav
          aria-label="Creator Studio sections"
          className="flex items-center gap-1.5 overflow-x-auto pb-2 border-b print:hidden"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.exact
              ? pathname === item.href
              : pathname.startsWith(item.href);

            return (
              <Button
                key={item.href}
                asChild
                variant={active ? 'secondary' : 'ghost'}
                size="sm"
                className={cn(
                  'gap-1.5 shrink-0',
                  active && 'font-semibold text-foreground bg-accent'
                )}
              >
                <Link href={item.href}>
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </Link>
              </Button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}

export function AnalyticsStatCard({
  label,
  value,
  sublabel,
  deltaPct,
  icon: Icon,
  testId,
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  deltaPct?: number;
  icon: React.ComponentType<{ className?: string }>;
  testId?: string;
}) {
  const hasDelta = typeof deltaPct === 'number' && !Number.isNaN(deltaPct);
  const positive = (deltaPct ?? 0) >= 0;

  return (
    <div
      data-testid={testId}
      className="rounded-xl border bg-card p-4 shadow-sm space-y-2"
    >
      <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
        <span>{label}</span>
        <Icon className="w-4 h-4 text-primary/80" />
      </div>
      <div className="flex items-baseline justify-between gap-2">
        <div className="text-2xl font-bold tracking-tight text-foreground">{value}</div>
        {hasDelta && (
          <span
            data-testid={testId ? `${testId}-delta` : undefined}
            className={cn(
              'inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-semibold tabular-nums',
              positive
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
            )}
          >
            {positive ? (
              <ArrowUpRight className="w-3 h-3" />
            ) : (
              <ArrowDownRight className="w-3 h-3" />
            )}
            {Math.abs(deltaPct).toFixed(1)}%
          </span>
        )}
      </div>
      {sublabel && <p className="text-xs text-muted-foreground">{sublabel}</p>}
    </div>
  );
}

export function formatShortDate(dateKey: string): string {
  if (!dateKey || dateKey.length < 10) return dateKey;
  return dateKey.slice(5); // MM-DD
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0s';
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return `${m}m ${s}s`;
}
