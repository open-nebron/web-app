'use client';

import * as React from 'react';
import { Download, FileSpreadsheet, ShieldAlert, Users } from 'lucide-react';
import { AdminAnalyticsHeader } from '@/components/admin/admin-analytics-shell';
import {
  AnalyticsDateRangeControl,
  useAnalyticsDateRange,
} from '@/components/analytics/analytics-controls';
import { Button } from '@/components/ui/button';
import { toast } from '@/components/ui/use-toast';
import { adminApi, type AdminAnalyticsRangeInput } from '@/lib/admin-api';
import { triggerBlobDownload } from '@/lib/api';

type BulkType = 'users' | 'content' | 'moderation';

interface BulkCardConfig {
  type: BulkType;
  title: string;
  description: string;
  columns: string;
  icon: React.ComponentType<{ className?: string }>;
}

const BULK_CARDS: BulkCardConfig[] = [
  {
    type: 'users',
    title: 'Users Bulk Export',
    description:
      'One row per account signed up in the selected range with last active timestamp, content counts, followers, verification, and ban state.',
    columns: 'User ID, Username, Name, Signup Date, Last Active, Content Count, Followers, Verified, Banned',
    icon: Users,
  },
  {
    type: 'content',
    title: 'Content Bulk Export',
    description:
      'One row per post, reel, or story in range (no block filters) with author username, impressions, reach, views, likes, comments, shares, and saves.',
    columns: 'Content Type, Content ID, Author, Created At, Preview, Impressions, Reach, Views, Likes, Score',
    icon: FileSpreadsheet,
  },
  {
    type: 'moderation',
    title: 'Moderation & Compliance Export',
    description:
      'Full report audit log with reporter ID, target type/ID, reason, status, resolution notes, timestamps, and moderator username.',
    columns: 'Report ID, Created At, Reporter, Target Type/ID, Reason, Status, Resolution Note, Admin',
    icon: ShieldAlert,
  },
];

function BulkExportCard({ config }: { config: BulkCardConfig }) {
  const Icon = config.icon;
  const [range, setRange] = React.useState<AdminAnalyticsRangeInput>({ period: '30d' });
  const [downloading, setDownloading] = React.useState(false);
  const [lastSizeKb, setLastSizeKb] = React.useState<string | null>(null);

  const handleDownload = async () => {
    if (downloading) return;
    setDownloading(true);
    toast({ title: 'Generating bulk CSV...', description: `Exporting ${config.type} dataset...` });
    try {
      const { blob, filename } = await adminApi.downloadBulkExport({
        type: config.type,
        period: range.period,
        from: range.from,
        to: range.to,
        format: 'csv',
      });
      const kb = (blob.size / 1024).toFixed(1);
      setLastSizeKb(`${kb} KB`);
      triggerBlobDownload(blob, filename || `nebron-bulk-${config.type}.csv`);
      toast({
        title: 'Bulk export downloaded',
        description: `${filename || config.type} (${kb} KB)`,
      });
    } catch (err: any) {
      toast({
        title: 'Bulk export failed',
        description: err?.message || 'Rate limit (2/day) or request failed.',
        variant: 'destructive',
      });
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      data-testid={`bulk-export-card-${config.type}`}
      className="rounded-xl border bg-card p-6 shadow-sm flex flex-col justify-between gap-5"
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="p-2.5 rounded-lg bg-primary/10 text-primary">
            <Icon className="h-5 w-5" />
          </div>
          {lastSizeKb && (
            <span className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              Last file: {lastSizeKb}
            </span>
          )}
        </div>
        <div>
          <h2 className="text-base font-semibold">{config.title}</h2>
          <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
            {config.description}
          </p>
        </div>
        <div className="rounded-lg bg-muted/40 p-3 text-[11px] text-muted-foreground">
          <span className="font-semibold text-foreground block mb-0.5">Included columns:</span>
          {config.columns}
        </div>
      </div>

      <div className="space-y-3 pt-2 border-t">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground">Date window</span>
          <AnalyticsDateRangeControl
            period={range.period}
            onChange={(p) => setRange({ period: p })}
            range={range}
            onRangeChange={setRange}
          />
        </div>

        <Button
          type="button"
          className="w-full gap-2"
          onClick={handleDownload}
          disabled={downloading}
          data-testid={`bulk-download-${config.type}`}
        >
          <Download className="h-4 w-4" />
          <span>{downloading ? 'Generating CSV...' : 'Download CSV'}</span>
        </Button>
      </div>
    </div>
  );
}

export default function AdminBulkExportPage() {
  const { range, setPeriod, setRange } = useAnalyticsDateRange('30d');

  return (
    <div className="p-8 space-y-6 max-w-7xl mx-auto">
      <AdminAnalyticsHeader
        title="Bulk Compliance Exports"
        subtitle="Generate detailed CSV dumps for users, content, or moderation audit logs (admin rate limit: 2 bulk exports/day)."
        period={range.period}
        onPeriodChange={setPeriod}
        range={range}
        onRangeChange={setRange}
        hidePeriodControls
      />

      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {BULK_CARDS.map((card) => (
          <BulkExportCard key={card.type} config={card} />
        ))}
      </section>
    </div>
  );
}
