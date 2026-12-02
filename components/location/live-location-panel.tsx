'use client';

import React, { useEffect, useState } from 'react';
import { Clock, ExternalLink, MapPin, Navigation, Square, Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { MapView } from './map-view';
import {
  locationApi,
  type LocationShareData,
} from '@/lib/location-api';
import { toast } from '@/components/ui/use-toast';

interface LiveLocationPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  share: LocationShareData | null;
  isEnded: boolean;
  isOwner: boolean;
  senderLabel?: string;
  onStopped?: () => void;
}

export function formatRemainingDuration(ms: number): string {
  if (ms <= 0) return 'Ended';
  const totalSecs = Math.floor(ms / 1000);
  const hours = Math.floor(totalSecs / 3600);
  const mins = Math.floor((totalSecs % 3600) / 60);
  const secs = totalSecs % 60;
  if (hours > 0) return `${hours}h ${mins}m left`;
  if (mins > 0) return `${mins}m ${secs}s left`;
  return `${secs}s left`;
}

export function LiveLocationPanel({
  open,
  onOpenChange,
  share,
  isEnded,
  isOwner,
  senderLabel,
  onStopped,
}: LiveLocationPanelProps) {
  const [now, setNow] = useState(() => Date.now());
  const [stopping, setStopping] = useState(false);

  useEffect(() => {
    if (!open || !share?.isLive || isEnded) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [open, share?.isLive, isEnded]);

  const liveUntilMs = share?.liveUntil ? new Date(share.liveUntil).getTime() : 0;
  const remainingMs = share?.isLive && !share.revoked && !isEnded ? Math.max(0, liveUntilMs - now) : 0;
  const ended = isEnded || Boolean(share?.revoked) || (Boolean(share?.isLive) && remainingMs <= 0);

  const handleStopSharing = async () => {
    if (!share) return;
    setStopping(true);
    try {
      await locationApi.stopLiveLocation(share.shareId);
      onStopped?.();
      toast({ title: 'Live location sharing stopped' });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Failed to stop live location',
        description: err instanceof Error ? err.message : 'Please try again',
      });
    } finally {
      setStopping(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl" data-testid="live-location-panel">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {share?.isLive ? (
              <Navigation className="w-5 h-5 text-emerald-500" />
            ) : (
              <MapPin className="w-5 h-5 text-primary" />
            )}
            {share?.isLive
              ? senderLabel
                ? `${senderLabel}'s Live Location`
                : 'Live Location'
              : senderLabel
              ? `${senderLabel}'s Shared Location`
              : 'Shared Location'}
          </DialogTitle>
          <DialogDescription>
            {ended
              ? 'Location sharing ended'
              : share?.isLive
              ? 'Live coordinates update automatically while the sender keeps their browser tab open.'
              : 'Approximate static location pinned in conversation (~100m accuracy).'}
          </DialogDescription>
        </DialogHeader>

        {ended || !share ? (
          <div className="rounded-xl border border-dashed p-8 text-center space-y-2 bg-muted/30">
            <Clock className="w-8 h-8 text-muted-foreground mx-auto" />
            <p className="text-sm font-semibold">Location sharing ended</p>
            <p className="text-xs text-muted-foreground">
              This live location share has expired or was stopped by the sender.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <MapView
              lat={share.lat}
              lng={share.lng}
              accuracy={share.accuracy}
              isLive={share.isLive && !ended}
              heightClassName="h-[360px]"
              markerLabel={
                share.isLive
                  ? formatRemainingDuration(remainingMs)
                  : `${share.lat.toFixed(3)}, ${share.lng.toFixed(3)}`
              }
            />

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-muted/30 px-3.5 py-2.5 text-xs">
              <div className="space-y-0.5">
                <p className="font-mono font-medium text-foreground">
                  {share.lat.toFixed(3)}, {share.lng.toFixed(3)}
                </p>
                <p className="text-muted-foreground">
                  Updated {new Date(share.updatedAt).toLocaleTimeString()}
                  {share.isLive ? ` • ${formatRemainingDuration(remainingMs)}` : ''}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <Button asChild variant="outline" size="sm" className="gap-1.5">
                  <a
                    href={`https://www.openstreetmap.org/?mlat=${share.lat}&mlon=${share.lng}#map=14/${share.lat}/${share.lng}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open External Map
                  </a>
                </Button>

                {isOwner && share.isLive && !ended && (
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    onClick={handleStopSharing}
                    disabled={stopping}
                    className="gap-1.5"
                    data-testid="stop-live-share-btn"
                  >
                    {stopping ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Square className="w-3.5 h-3.5 fill-current" />
                    )}
                    Stop sharing
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
