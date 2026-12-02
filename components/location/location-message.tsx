'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, MapPin, Navigation, Square } from 'lucide-react';
import { MapView } from './map-view';
import { LiveLocationPanel, formatRemainingDuration } from './live-location-panel';
import {
  getBrowserPosition,
  locationApi,
  LocationShareEndedError,
  parseLocationMessageBody,
  type LocationShareData,
  type WSLocationLiveUpdatePayload,
} from '@/lib/location-api';
import { useWsEvent } from '@/hooks/use-ws';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { toast } from '@/components/ui/use-toast';

interface LocationMessageProps {
  body: string;
  isLiveHint?: boolean;
  isSelf: boolean;
  senderLabel?: string;
}

interface QueryShareState {
  share: LocationShareData | null;
  ended: boolean;
}

export function LocationMessage({
  body,
  isLiveHint = false,
  isSelf,
  senderLabel,
}: LocationMessageProps) {
  const queryClient = useQueryClient();
  const parsed = useMemo(() => parseLocationMessageBody(body), [body]);
  const shareId = parsed?.shareId || null;
  const [panelOpen, setPanelOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [stopping, setStopping] = useState(false);

  const queryKey = useMemo(() => ['location-share', shareId], [shareId]);

  const { data, isLoading } = useQuery<QueryShareState>({
    queryKey,
    enabled: Boolean(shareId),
    retry: false,
    staleTime: 15_000,
    queryFn: async () => {
      if (!shareId) return { share: null, ended: true };
      try {
        const share = await locationApi.getShare(shareId);
        return { share, ended: Boolean(share.revoked) };
      } catch (err) {
        if (err instanceof LocationShareEndedError) {
          return { share: null, ended: true };
        }
        throw err;
      }
    },
  });

  useWsEvent('location.live_update', (raw: unknown) => {
    if (!shareId) return;
    const payload: WSLocationLiveUpdatePayload =
      (raw as { payload?: WSLocationLiveUpdatePayload })?.payload ??
      (raw as WSLocationLiveUpdatePayload);
    if (!payload || payload.shareId !== shareId) return;

    queryClient.setQueryData<QueryShareState>(queryKey, (prev) => {
      if (payload.revoked) {
        return {
          share: prev?.share ? { ...prev.share, revoked: true } : null,
          ended: true,
        };
      }
      if (!prev?.share) return prev;
      return {
        share: {
          ...prev.share,
          lat: typeof payload.lat === 'number' ? payload.lat : prev.share.lat,
          lng: typeof payload.lng === 'number' ? payload.lng : prev.share.lng,
          accuracy: typeof payload.accuracy === 'number' ? payload.accuracy : prev.share.accuracy,
          updatedAt: payload.updatedAt || prev.share.updatedAt,
          liveUntil: payload.liveUntil || prev.share.liveUntil,
          revoked: false,
        },
        ended: false,
      };
    });
  });

  const share = data?.share ?? null;
  const liveUntilMs = share?.liveUntil ? new Date(share.liveUntil).getTime() : 0;
  const isLive = Boolean(share?.isLive ?? isLiveHint);
  const timeExpired = Boolean(share?.isLive && liveUntilMs > 0 && now >= liveUntilMs);
  const ended = Boolean(data?.ended) || Boolean(share?.revoked) || timeExpired;
  const remainingMs = share?.isLive && !ended ? Math.max(0, liveUntilMs - now) : 0;

  useEffect(() => {
    if (!isLive || ended || !share) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isLive, ended, share]);

  // If this user owns an active live share, stream updated coordinates every 15s while tab is open
  useEffect(() => {
    if (!isSelf || !isLive || ended || !shareId || !share) return;

    let cancelled = false;
    const pushUpdate = async () => {
      if (cancelled) return;
      try {
        const pos = await getBrowserPosition(6000);
        if (cancelled) return;
        const res = await locationApi.updateLiveLocation(shareId, pos);
        if (cancelled) return;
        queryClient.setQueryData<QueryShareState>(queryKey, (prev) => {
          if (!prev?.share) return prev;
          return {
            share: {
              ...prev.share,
              lat: res.lat,
              lng: res.lng,
              accuracy: res.accuracy,
              updatedAt: res.updatedAt,
              liveUntil: res.liveUntil,
            },
            ended: false,
          };
        });
      } catch (err) {
        if (err instanceof LocationShareEndedError) {
          queryClient.setQueryData<QueryShareState>(queryKey, {
            share: null,
            ended: true,
          });
        }
      }
    };

    const interval = setInterval(pushUpdate, 15_000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [isSelf, isLive, ended, shareId, share, queryClient, queryKey]);

  const handleStopInline = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!shareId) return;
    setStopping(true);
    try {
      await locationApi.stopLiveLocation(shareId);
      queryClient.setQueryData<QueryShareState>(queryKey, (prev) => ({
        share: prev?.share ? { ...prev.share, revoked: true } : null,
        ended: true,
      }));
      toast({ title: 'Live location sharing stopped' });
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Could not stop sharing',
        description: err instanceof Error ? err.message : 'Please try again',
      });
    } finally {
      setStopping(false);
    }
  };

  if (!shareId) {
    return (
      <div className="rounded-xl border px-3 py-2 text-xs text-muted-foreground">
        Unavailable location attachment
      </div>
    );
  }

  return (
    <>
      <div
        onClick={() => setPanelOpen(true)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setPanelOpen(true);
          }
        }}
        data-testid={isLive ? 'location-message-live' : 'location-message-static'}
        className={cn(
          'w-[260px] sm:w-[290px] overflow-hidden rounded-2xl border bg-background text-foreground shadow-sm cursor-pointer transition hover:border-primary/50'
        )}
      >
        {ended || !share ? (
          <div className="flex items-center gap-3 p-3.5 bg-muted/40">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <Clock className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground">
                {isLoading ? 'Loading location...' : 'Location sharing ended'}
              </p>
              <p className="text-[11px] text-muted-foreground truncate">
                {isLoading
                  ? 'Fetching shared pin'
                  : 'Live share has expired or stopped'}
              </p>
            </div>
          </div>
        ) : (
          <div>
            <MapView
              lat={share.lat}
              lng={share.lng}
              accuracy={share.accuracy}
              isLive={isLive && !ended}
              heightClassName="h-[140px]"
              className="rounded-none border-0 border-b"
            />
            <div className="flex items-center justify-between gap-2 px-3 py-2.5">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  {isLive ? (
                    <Navigation className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  ) : (
                    <MapPin className="w-3.5 h-3.5 text-primary shrink-0" />
                  )}
                  <span className="text-xs font-semibold truncate">
                    {isLive ? 'Live location' : 'Shared location'}
                  </span>
                </div>
                <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                  {isLive
                    ? formatRemainingDuration(remainingMs)
                    : `${share.lat.toFixed(3)}, ${share.lng.toFixed(3)}`}
                </p>
              </div>

              {isSelf && isLive && !ended ? (
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  className="h-7 px-2 text-[11px] shrink-0 gap-1"
                  onClick={handleStopInline}
                  disabled={stopping}
                >
                  <Square className="w-2.5 h-2.5 fill-current" />
                  Stop
                </Button>
              ) : (
                <span className="text-[11px] font-medium text-primary shrink-0">View</span>
              )}
            </div>
          </div>
        )}
      </div>

      <LiveLocationPanel
        open={panelOpen}
        onOpenChange={setPanelOpen}
        share={share}
        isEnded={ended}
        isOwner={isSelf}
        senderLabel={senderLabel}
        onStopped={() => {
          queryClient.setQueryData<QueryShareState>(queryKey, {
            share: share ? { ...share, revoked: true } : null,
            ended: true,
          });
        }}
      />
    </>
  );
}
