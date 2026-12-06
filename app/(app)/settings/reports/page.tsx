'use client';

import * as React from 'react';
import Link from 'next/link';
import { CalendarClock, Download, Mail, Plus, Trash2 } from 'lucide-react';
import {
  useCreateReportSchedule,
  useDeleteReportSchedule,
  useReportSchedules,
  useUpdateReportSchedule,
} from '@/hooks/useAnalytics';
import { useProfile } from '@/hooks/use-profile';
import { analyticsApi } from '@/lib/analytics-api';
import { canAccessCreatorStudio, getCreatorStudioGateReason } from '@/lib/creator-studio';
import { triggerBlobDownload } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from '@/components/ui/use-toast';
import type { ReportScheduleDayOfWeek } from '@/lib/types';

const WEEKDAYS: Array<{ value: ReportScheduleDayOfWeek; label: string }> = [
  { value: 'mon', label: 'Monday' },
  { value: 'tue', label: 'Tuesday' },
  { value: 'wed', label: 'Wednesday' },
  { value: 'thu', label: 'Thursday' },
  { value: 'fri', label: 'Friday' },
  { value: 'sat', label: 'Saturday' },
  { value: 'sun', label: 'Sunday' },
];

const HOURS = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}:00`);

const COMMON_TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Singapore',
  'Asia/Tokyo',
];

export default function SettingsReportsPage() {
  const { data: profile, isLoading: isProfileLoading } = useProfile();
  const studioEnabled = canAccessCreatorStudio(profile);
  const gateReason = getCreatorStudioGateReason(profile);
  const { data, isLoading } = useReportSchedules(studioEnabled);
  const createMut = useCreateReportSchedule();
  const updateMut = useUpdateReportSchedule();
  const deleteMut = useDeleteReportSchedule();

  const [open, setOpen] = React.useState(false);
  const [scheduleType, setScheduleType] = React.useState<'weekly' | 'monthly'>('weekly');
  const [dayOfWeek, setDayOfWeek] = React.useState<ReportScheduleDayOfWeek>('mon');
  const [dayOfMonth, setDayOfMonth] = React.useState<number>(1);
  const [timeOfDay, setTimeOfDay] = React.useState('09:00');
  const [timezone, setTimezone] = React.useState('Asia/Kolkata');
  const [email, setEmail] = React.useState('');
  const [previewingId, setPreviewingId] = React.useState<string | null>(null);

  const schedules = data?.schedules ?? [];
  const activeCount = schedules.filter((s) => s.active).length;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createMut.mutateAsync({
        scheduleType,
        ...(scheduleType === 'weekly' ? { dayOfWeek } : { dayOfMonth }),
        timeOfDay,
        timezone,
        email,
      });
      toast({ title: 'Schedule created', description: `Reports will send to ${email}` });
      setOpen(false);
      setEmail('');
    } catch (err: any) {
      toast({
        title: 'Could not create schedule',
        description: err?.message || 'Check inputs or max 3 active limit.',
        variant: 'destructive',
      });
    }
  };

  const handleToggleActive = async (id: string, active: boolean) => {
    try {
      await updateMut.mutateAsync({ id, payload: { active: !active } });
      toast({ title: active ? 'Schedule paused' : 'Schedule resumed' });
    } catch (err: any) {
      toast({
        title: 'Failed to update schedule',
        description: err?.message || 'Could not update schedule state.',
        variant: 'destructive',
      });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteMut.mutateAsync(id);
      toast({ title: 'Schedule removed' });
    } catch (err: any) {
      toast({
        title: 'Failed to remove schedule',
        description: err?.message || 'Error deleting schedule.',
        variant: 'destructive',
      });
    }
  };

  const handlePreview = async (id: string) => {
    setPreviewingId(id);
    toast({ title: 'Rendering PDF preview...', description: 'Generating report buffer...' });
    try {
      const { blob, filename } = await analyticsApi.downloadSchedulePreview(id);
      triggerBlobDownload(blob, filename || `nebron-report-preview-${id}.pdf`);
      toast({ title: 'Preview downloaded' });
    } catch (err: any) {
      toast({
        title: 'Preview failed',
        description: err?.message || 'Unable to generate PDF preview.',
        variant: 'destructive',
      });
    } finally {
      setPreviewingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b pb-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Scheduled Analytics Reports</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Receive automated weekly or monthly PDF analytics digests in your inbox ({activeCount}/3 active).
          </p>
        </div>

        <Button
          type="button"
          onClick={() => setOpen(true)}
          disabled={!studioEnabled || activeCount >= 3}
          data-testid="add-schedule-btn"
          className="gap-1.5"
        >
          <Plus className="h-4 w-4" />
          <span>+ Add schedule</span>
        </Button>
      </div>

      {isProfileLoading || (studioEnabled && isLoading) ? (
        <div className="space-y-3">
          {[1, 2].map((i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
      ) : !studioEnabled ? (
        <div className="rounded-xl border border-dashed bg-card p-8 text-center space-y-3" data-testid="reports-studio-gated">
          <CalendarClock className="h-8 w-8 mx-auto text-muted-foreground/60" />
          <h2 className="text-sm font-semibold">
            {gateReason === 'private'
              ? 'Creator Studio requires a public profile'
              : 'Creator Studio is not enabled'}
          </h2>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">
            {gateReason === 'private'
              ? 'Switch your account to public in Privacy settings, then enable Creator Studio to schedule analytics reports.'
              : 'Enable Creator Studio in settings to configure and receive scheduled PDF analytics reports.'}
          </p>
          <Button asChild size="sm" variant="outline">
            <Link href={gateReason === 'private' ? '/settings/privacy' : '/settings/creator-studio'}>
              {gateReason === 'private' ? 'Go to Privacy settings' : 'Go to Creator Studio settings'}
            </Link>
          </Button>
        </div>
      ) : schedules.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-card p-10 text-center space-y-2">
          <CalendarClock className="h-8 w-8 mx-auto text-muted-foreground/60" />
          <h2 className="text-sm font-semibold">No report schedules configured</h2>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">
            Create up to 3 recurring weekly or monthly schedules to get your Nebron analytics PDF delivered automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-3" data-testid="report-schedules-list">
          {schedules.map((s) => (
            <div
              key={s.id}
              data-testid={`schedule-item-${s.id}`}
              className="rounded-xl border bg-card p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-sm capitalize">
                    {s.scheduleType === 'weekly'
                      ? `Weekly (${s.dayOfWeek?.toUpperCase()})`
                      : `Monthly (Day ${s.dayOfMonth})`}
                  </span>
                  <Badge variant={s.active ? 'default' : 'secondary'}>
                    {s.active ? 'Active' : 'Paused'}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    {s.timeOfDay} ({s.timezone})
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Mail className="h-3.5 w-3.5" />
                  <span>{s.email}</span>
                </div>
                {s.lastSentAt && (
                  <p className="text-[11px] text-muted-foreground">
                    Last sent: {new Date(s.lastSentAt).toLocaleString()}
                    {s.lastReportSummary ? ` — ${s.lastReportSummary}` : ''}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handlePreview(s.id)}
                  disabled={previewingId === s.id}
                  data-testid={`preview-schedule-${s.id}`}
                  className="h-8 text-xs gap-1.5"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{previewingId === s.id ? 'Generating...' : 'Preview PDF'}</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleToggleActive(s.id, s.active)}
                  className="h-8 text-xs"
                >
                  {s.active ? 'Pause' : 'Resume'}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleDelete(s.id)}
                  data-testid={`delete-schedule-${s.id}`}
                  className="h-8 text-xs text-destructive hover:text-destructive gap-1"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New Report Schedule</DialogTitle>
            <DialogDescription>
              Choose delivery cadence, local hour, timezone, and recipient email.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreate} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="sched-type">Cadence</Label>
              <select
                id="sched-type"
                value={scheduleType}
                onChange={(e) => setScheduleType(e.target.value as 'weekly' | 'monthly')}
                className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
              </select>
            </div>

            {scheduleType === 'weekly' ? (
              <div className="space-y-1.5">
                <Label htmlFor="sched-dow">Day of Week</Label>
                <select
                  id="sched-dow"
                  value={dayOfWeek}
                  onChange={(e) => setDayOfWeek(e.target.value as ReportScheduleDayOfWeek)}
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                  {WEEKDAYS.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="sched-dom">Day of Month (1–28)</Label>
                <Input
                  id="sched-dom"
                  type="number"
                  min={1}
                  max={28}
                  value={dayOfMonth}
                  onChange={(e) => setDayOfMonth(Number(e.target.value))}
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sched-time">Time of Day</Label>
                <select
                  id="sched-time"
                  value={timeOfDay}
                  onChange={(e) => setTimeOfDay(e.target.value)}
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                  {HOURS.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sched-tz">Timezone</Label>
                <select
                  id="sched-tz"
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className="w-full h-9 rounded-md border border-input bg-background px-3 text-sm"
                >
                  {COMMON_TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sched-email">Recipient Email</Label>
              <Input
                id="sched-email"
                type="email"
                required
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createMut.isPending}>
                {createMut.isPending ? 'Saving...' : 'Save Schedule'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
