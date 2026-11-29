'use client';

import * as React from 'react';
import { Download, FileSpreadsheet, FileText, GitCompare } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { toast } from '@/components/ui/use-toast';
import { triggerBlobDownload } from '@/lib/api';
import { cn } from '@/lib/utils';
import type { AnalyticsDateRange, AnalyticsPeriod } from '@/lib/types';

export const ANALYTICS_PERIOD_OPTIONS: Array<{ value: AnalyticsPeriod; label: string }> = [
  { value: '7d', label: '7d' },
  { value: '30d', label: '30d' },
  { value: '90d', label: '90d' },
];

export function useAnalyticsDateRange(defaultPeriod: AnalyticsPeriod = '30d') {
  const [range, setRange] = React.useState<AnalyticsDateRange>({ period: defaultPeriod });

  const setPeriod = React.useCallback((period: AnalyticsPeriod) => {
    setRange({ period });
  }, []);

  const setCustomRange = React.useCallback((from: string, to: string, fallbackPeriod: AnalyticsPeriod = '30d') => {
    setRange({ period: fallbackPeriod, from, to });
  }, []);

  const rangeLabel = React.useMemo(() => {
    if (range.from && range.to) return `${range.from} to ${range.to}`;
    return range.period;
  }, [range]);

  return { range, setRange, setPeriod, setCustomRange, rangeLabel };
}

export function AnalyticsDateRangeControl({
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
  const todayStr = React.useMemo(() => new Date().toISOString().slice(0, 10), []);
  const defaultFrom = React.useMemo(
    () => new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10),
    []
  );

  const [open, setOpen] = React.useState(false);
  const [draftFrom, setDraftFrom] = React.useState(range?.from ?? defaultFrom);
  const [draftTo, setDraftTo] = React.useState(range?.to ?? todayStr);
  const [rangeError, setRangeError] = React.useState<string | null>(null);

  const isCustom = Boolean(range?.from && range?.to);
  const activePeriod = range?.period ?? period;

  const selectPreset = (p: AnalyticsPeriod) => {
    onChange(p);
    onRangeChange?.({ period: p });
    setOpen(false);
    setRangeError(null);
  };

  const applyCustom = () => {
    if (!draftFrom || !draftTo) {
      setRangeError('Select both start and end dates.');
      return;
    }
    const startMs = new Date(`${draftFrom}T00:00:00Z`).getTime();
    const endMs = new Date(`${draftTo}T00:00:00Z`).getTime();
    if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
      setRangeError('Invalid date selected.');
      return;
    }
    if (startMs > endMs) {
      setRangeError('Start date must be before end date.');
      return;
    }
    const days = Math.floor((endMs - startMs) / 86_400_000) + 1;
    if (days > 365) {
      setRangeError('Date range cannot exceed 365 days.');
      return;
    }
    setRangeError(null);
    onRangeChange?.({ period: activePeriod, from: draftFrom, to: draftTo });
    setOpen(false);
  };

  return (
    <div
      className="inline-flex items-center rounded-lg border bg-card p-1 shadow-sm gap-0.5 print:hidden"
      role="group"
      aria-label="Analytics period selector"
      data-testid="analytics-period-selector"
    >
      {ANALYTICS_PERIOD_OPTIONS.map((opt) => {
        const active = !isCustom && activePeriod === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => selectPreset(opt.value)}
            data-testid={`period-btn-${opt.value}`}
            aria-pressed={active}
            className={cn(
              'px-3 py-1 rounded-md text-xs font-medium transition-colors',
              active
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground hover:bg-accent/50'
            )}
          >
            {opt.label}
          </button>
        );
      })}

      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            data-testid="period-btn-custom"
            aria-pressed={isCustom}
            className={cn(
              'px-3 py-1 rounded-md text-xs font-medium transition-colors',
              isCustom
                ? 'bg-primary text-primary-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground hover:bg-accent/50'
            )}
          >
            {isCustom && range?.from && range?.to ? `${range.from.slice(5)} – ${range.to.slice(5)}` : 'Custom'}
          </button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-72 p-4 space-y-3">
          <div className="space-y-1">
            <h4 className="text-xs font-semibold">Custom Date Range</h4>
            <p className="text-[11px] text-muted-foreground">
              Inclusive UTC dates, max 365 days
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[11px] text-muted-foreground block">From</span>
              <Input
                type="date"
                value={draftFrom}
                max={todayStr}
                onChange={(e) => setDraftFrom(e.target.value)}
                className="h-8 text-xs"
                data-testid="custom-range-from"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-muted-foreground block">To</span>
              <Input
                type="date"
                value={draftTo}
                max={todayStr}
                onChange={(e) => setDraftTo(e.target.value)}
                className="h-8 text-xs"
                data-testid="custom-range-to"
              />
            </label>
          </div>
          {rangeError && (
            <p className="text-[11px] text-destructive font-medium">{rangeError}</p>
          )}
          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-7 text-xs"
              onClick={applyCustom}
              data-testid="custom-range-apply"
            >
              Apply
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}

export function AnalyticsExportDropdown({
  onExportCsv,
  onExportPdf,
  defaultCsvName = 'nebron-analytics.csv',
  defaultPdfName = 'nebron-analytics.pdf',
}: {
  onExportCsv: () => Promise<{ blob: Blob; filename: string | null }>;
  onExportPdf?: () => Promise<{ blob: Blob; filename: string | null } | void>;
  defaultCsvName?: string;
  defaultPdfName?: string;
}) {
  const [busy, setBusy] = React.useState(false);

  const handleCsv = async () => {
    if (busy) return;
    setBusy(true);
    toast({ title: 'Generating...', description: 'Preparing CSV export...' });
    try {
      const { blob, filename } = await onExportCsv();
      triggerBlobDownload(blob, filename || defaultCsvName);
      toast({ title: 'Export ready', description: filename || defaultCsvName });
    } catch (err: any) {
      toast({
        title: 'Export failed',
        description: err?.message || 'Could not generate CSV export.',
        variant: 'destructive',
      });
    } finally {
      setBusy(false);
    }
  };

  const handlePdf = async () => {
    if (busy) return;
    setBusy(true);
    toast({
      title: 'Rendering PDF (this may take 20s)...',
      description: 'Preparing your analytics report.',
    });
    try {
      if (onExportPdf) {
        const res = await onExportPdf();
        if (res && res.blob) {
          triggerBlobDownload(res.blob, res.filename || defaultPdfName);
          toast({ title: 'PDF ready', description: res.filename || defaultPdfName });
        }
      } else if (typeof window !== 'undefined') {
        window.print();
      }
    } catch (err: any) {
      toast({
        title: 'PDF export failed',
        description: err?.message || 'Could not generate PDF export.',
        variant: 'destructive',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy}
          data-testid="analytics-export-btn"
          className="h-8 gap-1.5 text-xs print:hidden"
        >
          <Download className="h-3.5 w-3.5" />
          <span>{busy ? 'Generating...' : 'Export'}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem onClick={handleCsv} data-testid="export-csv-option">
          <FileSpreadsheet className="h-3.5 w-3.5 mr-2 text-emerald-500" />
          <span>CSV</span>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handlePdf} data-testid="export-pdf-option">
          <FileText className="h-3.5 w-3.5 mr-2 text-rose-500" />
          <span>PDF</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function ComparisonToggleSwitch({
  checked,
  onCheckedChange,
  label = 'Compare to previous period',
}: {
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onCheckedChange(!checked)}
      data-testid="compare-period-toggle"
      className={cn(
        'inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors print:hidden',
        checked
          ? 'bg-primary/10 border-primary text-primary'
          : 'bg-card border-border text-muted-foreground hover:text-foreground'
      )}
    >
      <GitCompare className="h-3.5 w-3.5" />
      <span>{label}</span>
      <span
        className={cn(
          'inline-flex h-4 w-7 items-center rounded-full p-0.5 transition-colors',
          checked ? 'bg-primary' : 'bg-muted'
        )}
      >
        <span
          className={cn(
            'h-3 w-3 rounded-full bg-white shadow transition-transform',
            checked ? 'translate-x-3' : 'translate-x-0'
          )}
        />
      </span>
    </button>
  );
}
