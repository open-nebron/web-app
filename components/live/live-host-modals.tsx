'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  Globe,
  Heart,
  Loader2,
  MessageSquare,
  Radio,
  RefreshCw,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import type {
  LiveStreamAudience,
  LiveStreamCategory,
  LiveStreamIngestType,
  LiveStreamSummaryStats,
} from '@/lib/live-api';

interface PreflightConfirmModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  category: LiveStreamCategory;
  audience: LiveStreamAudience;
  ingestType: LiveStreamIngestType;
  testNotification: boolean;
  onTestNotificationChange: (checked: boolean) => void;
  onConfirm: () => void;
  submitting: boolean;
}

export function PreflightConfirmModal({
  open,
  onOpenChange,
  title,
  category,
  audience,
  ingestType,
  testNotification,
  onTestNotificationChange,
  onConfirm,
  submitting,
}: PreflightConfirmModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" data-testid="live-preflight-modal">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Radio className="w-5 h-5 text-red-500" />
            You are about to go live
          </DialogTitle>
          <DialogDescription>
            Review your broadcast details before going live. Your title, camera/video feed, and live
            chat will become visible immediately.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-xl border bg-muted/40 p-3.5 space-y-2.5 text-sm">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
              Stream Title
            </p>
            <p className="font-semibold break-words">{title.trim()}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary" className="capitalize">
              {category}
            </Badge>
            <Badge variant="outline" className="gap-1">
              {audience === 'followers' ? (
                <>
                  <Users className="w-3 h-3" />
                  Followers only
                </>
              ) : (
                <>
                  <Globe className="w-3 h-3" />
                  Everyone
                </>
              )}
            </Badge>
            <Badge variant="outline" className="uppercase text-[10px]">
              {ingestType === 'whip' ? 'Browser Camera' : 'OBS RTMP'}
            </Badge>
          </div>
        </div>

        <label className="flex items-start gap-2.5 rounded-lg border p-3 text-xs cursor-pointer hover:bg-muted/30 transition-colors">
          <input
            type="checkbox"
            checked={testNotification}
            onChange={(e) => onTestNotificationChange(e.target.checked)}
            className="mt-0.5 rounded border-input"
            data-testid="live-test-notification-toggle"
          />
          <div>
            <p className="font-medium text-foreground">Send test notification to followers</p>
            <p className="text-muted-foreground">
              Off by default during rehearsal to avoid alerting followers unnecessarily.
            </p>
          </div>
        </label>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={onConfirm}
            disabled={submitting}
            className="bg-red-600 hover:bg-red-700 text-white gap-2"
            data-testid="live-preflight-start-btn"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            Start streaming
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface GoLiveCountdownOverlayProps {
  secondsLeft: number | null;
}

export function GoLiveCountdownOverlay({ secondsLeft }: GoLiveCountdownOverlayProps) {
  if (secondsLeft === null || secondsLeft <= 0) return null;

  return (
    <div
      className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-black/55 backdrop-blur-xs text-white select-none"
      data-testid="live-countdown-overlay"
      aria-live="assertive"
    >
      <span className="text-xs uppercase tracking-widest font-semibold text-white/80 mb-2">
        Going Live In
      </span>
      <span
        key={secondsLeft}
        className="text-7xl font-black tabular-nums drop-shadow-lg motion-safe:animate-in motion-safe:zoom-in-75 motion-safe:duration-300"
      >
        {secondsLeft}
      </span>
    </div>
  );
}

interface GoLiveErrorModalProps {
  errorMessage: string | null;
  onDismiss: () => void;
  onRetry: () => void;
  retrying: boolean;
}

export function GoLiveErrorModal({
  errorMessage,
  onDismiss,
  onRetry,
  retrying,
}: GoLiveErrorModalProps) {
  return (
    <Dialog open={Boolean(errorMessage)} onOpenChange={(o) => !o && onDismiss()}>
      <DialogContent className="sm:max-w-md" data-testid="live-error-modal">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="w-5 h-5" />
            Could not start stream
          </DialogTitle>
          <DialogDescription>
            Your stream settings have been preserved so you can retry immediately.
          </DialogDescription>
        </DialogHeader>
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
          {errorMessage || 'Unexpected connection error while starting your broadcast.'}
        </div>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button type="button" variant="outline" onClick={onDismiss} disabled={retrying}>
            Back to setup
          </Button>
          <Button
            type="button"
            onClick={onRetry}
            disabled={retrying}
            className="gap-1.5"
            data-testid="live-error-retry-btn"
          >
            {retrying ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            Retry
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface EndStreamConfirmModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  viewerCount: number;
  ending: boolean;
  onConfirmEnd: () => void;
}

export function EndStreamConfirmModal({
  open,
  onOpenChange,
  viewerCount,
  ending,
  onConfirmEnd,
}: EndStreamConfirmModalProps) {
  const highViewership = viewerCount > 100;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" data-testid="live-end-confirm-modal">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {highViewership && <AlertTriangle className="w-5 h-5 text-amber-500" />}
            End stream?
          </DialogTitle>
          <DialogDescription>
            {highViewership
              ? `${viewerCount.toLocaleString()} people are watching — end anyway?`
              : `Currently ${viewerCount.toLocaleString()} ${
                  viewerCount === 1 ? 'person is' : 'people are'
                } watching this live broadcast.`}
          </DialogDescription>
        </DialogHeader>

        {highViewership && (
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-600 dark:text-amber-300">
            Viewers will immediately be disconnected and see the post-stream ended state.
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={ending}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={onConfirmEnd}
            disabled={ending}
            className="gap-1.5"
            data-testid="confirm-end-stream-btn"
          >
            {ending && <Loader2 className="w-4 h-4 animate-spin" />}
            End
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function formatSummaryDuration(secs: number): string {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}h ${pad(m)}m ${pad(s)}s` : `${m}m ${pad(s)}s`;
}

interface PostStreamSummaryModalProps {
  open: boolean;
  title: string;
  username?: string | null;
  summary: LiveStreamSummaryStats | null;
  onDone: () => void;
}

export function PostStreamSummaryModal({
  open,
  title,
  username,
  summary,
  onDone,
}: PostStreamSummaryModalProps) {
  const [autoCloseSeconds, setAutoCloseSeconds] = useState(60);

  useEffect(() => {
    if (!open) return;
    setAutoCloseSeconds(60);
    const id = setInterval(() => {
      setAutoCloseSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(id);
          onDone();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [open, onDone]);

  const handleDownloadScreenshot = () => {
    if (!summary) return;
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 540;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 960, 540);
    grad.addColorStop(0, '#09090b');
    grad.addColorStop(1, '#18181b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 960, 540);

    ctx.fillStyle = '#dc2626';
    ctx.fillRect(48, 48, 128, 34);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('NEBRON LIVE', 62, 70);

    ctx.font = 'bold 34px sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(title.slice(0, 44), 48, 134);

    if (username) {
      ctx.font = '20px sans-serif';
      ctx.fillStyle = '#a1a1aa';
      ctx.fillText(`@${username}`, 48, 168);
    }

    const metrics = [
      ['Duration', formatSummaryDuration(summary.durationSeconds)],
      ['Peak Viewers', summary.peakViewerCount.toLocaleString()],
      ['Chat Messages', summary.chatMessagesCount.toLocaleString()],
      ['New Followers', summary.newFollowersCount.toLocaleString()],
      ['Hearts Received', summary.heartsCount.toLocaleString()],
    ];

    metrics.forEach(([label, val], idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const x = 48 + col * 296;
      const y = 216 + row * 124;
      ctx.fillStyle = '#27272a';
      ctx.fillRect(x, y, 276, 104);
      ctx.fillStyle = '#a1a1aa';
      ctx.font = '16px sans-serif';
      ctx.fillText(label, x + 20, y + 36);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 28px sans-serif';
      ctx.fillText(val, x + 20, y + 78);
    });

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `nebron-live-summary-${Date.now()}.png`;
    a.click();
  };

  if (!summary) return null;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onDone()}>
      <DialogContent className="sm:max-w-lg" data-testid="live-post-summary-modal">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-500" />
            Stream Summary
          </DialogTitle>
          <DialogDescription>
            {title} — Closing automatically in {autoCloseSeconds}s
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="rounded-xl border bg-muted/40 p-3 space-y-1">
            <p className="text-[11px] text-muted-foreground flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" /> Duration
            </p>
            <p className="text-base font-bold tabular-nums">
              {formatSummaryDuration(summary.durationSeconds)}
            </p>
          </div>
          <div className="rounded-xl border bg-muted/40 p-3 space-y-1">
            <p className="text-[11px] text-muted-foreground flex items-center gap-1">
              <Eye className="w-3.5 h-3.5" /> Peak viewers
            </p>
            <p className="text-base font-bold tabular-nums">
              {summary.peakViewerCount.toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl border bg-muted/40 p-3 space-y-1">
            <p className="text-[11px] text-muted-foreground flex items-center gap-1">
              <MessageSquare className="w-3.5 h-3.5" /> Chat messages
            </p>
            <p className="text-base font-bold tabular-nums">
              {summary.chatMessagesCount.toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl border bg-muted/40 p-3 space-y-1">
            <p className="text-[11px] text-muted-foreground flex items-center gap-1">
              <UserPlus className="w-3.5 h-3.5" /> New followers
            </p>
            <p className="text-base font-bold tabular-nums">
              {summary.newFollowersCount.toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl border bg-muted/40 p-3 space-y-1 col-span-2 sm:col-span-2">
            <p className="text-[11px] text-muted-foreground flex items-center gap-1">
              <Heart className="w-3.5 h-3.5 text-rose-500" /> Hearts received
            </p>
            <div className="flex items-center justify-between gap-2">
              <p className="text-base font-bold tabular-nums">
                {summary.heartsCount.toLocaleString()}
              </p>
              {summary.topSupporter && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-300 px-2 py-0.5 text-[11px] font-semibold">
                  <Award className="w-3 h-3" />
                  @{summary.topSupporter.username}
                </span>
              )}
            </div>
          </div>
        </div>

        <DialogFooter className="flex-col sm:flex-row gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={handleDownloadScreenshot}
            className="gap-1.5"
            data-testid="live-summary-download-btn"
          >
            <Download className="w-4 h-4" />
            Download stream summary
          </Button>
          <div className="flex items-center gap-2 sm:ml-auto">
            {username && (
              <Button asChild variant="secondary">
                <Link href={`/profile/${encodeURIComponent(username)}`}>Go to profile</Link>
              </Button>
            )}
            <Button type="button" onClick={onDone} data-testid="live-summary-done-btn">
              Done
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

interface StreamReconnectModalProps {
  open: boolean;
  onRestart: () => void;
  onClose: () => void;
  restarting: boolean;
}

export function StreamReconnectModal({
  open,
  onRestart,
  onClose,
  restarting,
}: StreamReconnectModalProps) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md" data-testid="live-reconnect-modal">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-amber-500">
            <AlertTriangle className="w-5 h-5" />
            Your stream ended unexpectedly
          </DialogTitle>
          <DialogDescription>
            Connection to the media room dropped for more than 60 seconds. You can restart a new
            stream with the same title and settings right away.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button type="button" variant="outline" onClick={onClose} disabled={restarting}>
            Back to Live
          </Button>
          <Button
            type="button"
            onClick={onRestart}
            disabled={restarting}
            className="bg-red-600 hover:bg-red-700 text-white gap-1.5"
            data-testid="live-restart-stream-btn"
          >
            {restarting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <RefreshCw className="w-4 h-4" />
            )}
            Restart stream
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
