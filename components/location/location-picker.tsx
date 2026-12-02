'use client';

import React, { useEffect, useState } from 'react';
import { Loader2, LocateFixed, MapPin, Navigation, ShieldCheck, Trash2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { MapView } from './map-view';
import {
  getBrowserPosition,
  locationApi,
  roundCoord,
  type LiveDurationMinutes,
  type ProfileLocationData,
} from '@/lib/location-api';
import { toast } from '@/components/ui/use-toast';
import { cn } from '@/lib/utils';

type ChatShareResult = {
  shareId: string;
  messageId: string;
  lat: number;
  lng: number;
  accuracy: number;
  isLive: boolean;
  liveUntil?: string;
};

interface LocationPickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: 'chat' | 'profile';
  conversationId?: string;
  initialShareType?: 'static' | 'live';
  initialProfileLocation?: ProfileLocationData | null;
  onChatShared?: (result: ChatShareResult) => void;
  onProfileUpdated?: (location: ProfileLocationData | null) => void;
}

const DEFAULT_COORDS = { lat: 37.775, lng: -122.419, accuracy: 50 };

export function LocationPicker({
  open,
  onOpenChange,
  mode,
  conversationId,
  initialShareType = 'static',
  initialProfileLocation,
  onChatShared,
  onProfileUpdated,
}: LocationPickerProps) {
  const [lat, setLat] = useState<number>(initialProfileLocation?.lat ?? DEFAULT_COORDS.lat);
  const [lng, setLng] = useState<number>(initialProfileLocation?.lng ?? DEFAULT_COORDS.lng);
  const [accuracy, setAccuracy] = useState<number>(50);
  const [city, setCity] = useState<string>(initialProfileLocation?.city ?? '');
  const [country, setCountry] = useState<string>(initialProfileLocation?.country ?? '');
  const [shareType, setShareType] = useState<'static' | 'live'>(initialShareType);
  const [durationMinutes, setDurationMinutes] = useState<LiveDurationMinutes>(15);
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setShareType(initialShareType);
    setGeoError(null);
    if (mode === 'profile' && initialProfileLocation) {
      setLat(initialProfileLocation.lat);
      setLng(initialProfileLocation.lng);
      setCity(initialProfileLocation.city ?? '');
      setCountry(initialProfileLocation.country ?? '');
      return;
    }

    // Attempt browser geolocation automatically on open when permitted
    let cancelled = false;
    setLocating(true);
    getBrowserPosition(6000)
      .then((pos) => {
        if (cancelled) return;
        setLat(pos.lat);
        setLng(pos.lng);
        setAccuracy(pos.accuracy);
        setGeoError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setGeoError(err instanceof Error ? err.message : 'Unable to fetch current location.');
      })
      .finally(() => {
        if (!cancelled) setLocating(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, mode, initialShareType, initialProfileLocation]);

  const handleUseMyLocation = async () => {
    setLocating(true);
    setGeoError(null);
    try {
      const pos = await getBrowserPosition(10000);
      setLat(pos.lat);
      setLng(pos.lng);
      setAccuracy(pos.accuracy);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to detect location.';
      setGeoError(msg);
    } finally {
      setLocating(false);
    }
  };

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      const roundedLat = roundCoord(lat);
      const roundedLng = roundCoord(lng);

      if (mode === 'profile') {
        const saved = await locationApi.setProfileLocation({
          lat: roundedLat,
          lng: roundedLng,
          city: city.trim() || null,
          country: country.trim() || null,
        });
        toast({ title: 'Profile location updated' });
        onProfileUpdated?.({
          lat: saved.lat,
          lng: saved.lng,
          city: saved.city,
          country: saved.country,
          updatedAt: saved.updatedAt,
        });
        onOpenChange(false);
        return;
      }

      if (!conversationId) {
        throw new Error('Conversation ID is missing.');
      }

      if (shareType === 'live') {
        const res = await locationApi.shareLiveLocation({
          conversationId,
          lat: roundedLat,
          lng: roundedLng,
          accuracy,
          durationMinutes,
        });
        onChatShared?.({
          ...res,
          isLive: true,
        });
        toast({ title: 'Live location sharing started' });
      } else {
        const res = await locationApi.shareStaticLocation({
          conversationId,
          lat: roundedLat,
          lng: roundedLng,
          accuracy,
        });
        onChatShared?.({
          ...res,
          isLive: false,
        });
      }
      onOpenChange(false);
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Location action failed',
        description: err instanceof Error ? err.message : 'Please try again',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemoveProfileLocation = async () => {
    setSubmitting(true);
    try {
      await locationApi.removeProfileLocation();
      toast({ title: 'Profile location removed' });
      onProfileUpdated?.(null);
      onOpenChange(false);
    } catch (err) {
      toast({
        variant: 'destructive',
        title: 'Failed to remove profile location',
        description: err instanceof Error ? err.message : 'Please try again',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg" data-testid="location-picker-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {mode === 'profile' ? (
              <>
                <MapPin className="w-5 h-5 text-primary" />
                Profile Location
              </>
            ) : shareType === 'live' ? (
              <>
                <Navigation className="w-5 h-5 text-emerald-500" />
                Share Live Location
              </>
            ) : (
              <>
                <MapPin className="w-5 h-5 text-primary" />
                Send Current Location
              </>
            )}
          </DialogTitle>
          <DialogDescription>
            {mode === 'profile'
              ? 'Opt-in location shown on your profile (~100m rounded precision for privacy).'
              : 'Share your pin in this conversation (~100m rounded precision).'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {mode === 'chat' && (
            <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-muted">
              <button
                type="button"
                onClick={() => setShareType('static')}
                className={cn(
                  'py-1.5 text-xs font-medium rounded-md transition-colors',
                  shareType === 'static'
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                Current Location
              </button>
              <button
                type="button"
                onClick={() => setShareType('live')}
                className={cn(
                  'py-1.5 text-xs font-medium rounded-md transition-colors',
                  shareType === 'live'
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                Live Location
              </button>
            </div>
          )}

          <MapView
            lat={lat}
            lng={lng}
            accuracy={accuracy}
            interactive
            isLive={mode === 'chat' && shareType === 'live'}
            onChangeCoords={(nextLat, nextLng) => {
              setLat(nextLat);
              setLng(nextLng);
            }}
            heightClassName="h-[220px]"
          />

          {geoError && (
            <div
              className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300"
              data-testid="location-geo-error"
            >
              {geoError}
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleUseMyLocation}
              disabled={locating}
              className="gap-1.5"
              data-testid="use-current-location-btn"
            >
              {locating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <LocateFixed className="w-3.5 h-3.5" />
              )}
              Use current position
            </Button>
            <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
              Rounded to 3 decimals (~100m)
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="loc-lat" className="text-xs">
                Latitude
              </Label>
              <Input
                id="loc-lat"
                type="number"
                step="0.001"
                value={lat}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  if (!Number.isNaN(val)) setLat(Math.max(-90, Math.min(90, val)));
                }}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="loc-lng" className="text-xs">
                Longitude
              </Label>
              <Input
                id="loc-lng"
                type="number"
                step="0.001"
                value={lng}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  if (!Number.isNaN(val)) setLng(Math.max(-180, Math.min(180, val)));
                }}
              />
            </div>
          </div>

          {mode === 'profile' && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="loc-city" className="text-xs">
                  City (optional)
                </Label>
                <Input
                  id="loc-city"
                  placeholder="e.g. San Francisco"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="loc-country" className="text-xs">
                  Country (optional)
                </Label>
                <Input
                  id="loc-country"
                  placeholder="e.g. United States"
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                />
              </div>
            </div>
          )}

          {mode === 'chat' && shareType === 'live' && (
            <div className="space-y-2">
              <Label className="text-xs">Share live for</Label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { mins: 15, label: '15 min' },
                    { mins: 60, label: '1 hour' },
                    { mins: 480, label: '8 hours' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.mins}
                    type="button"
                    onClick={() => setDurationMinutes(opt.mins)}
                    className={cn(
                      'rounded-lg border py-2 text-xs font-medium transition-colors',
                      durationMinutes === opt.mins
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'hover:bg-muted text-muted-foreground'
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-muted-foreground">
                Live location updates automatically every 15s while this browser tab stays open.
              </p>
            </div>
          )}
        </div>

        <DialogFooter className="flex-col sm:flex-row gap-2 sm:justify-between">
          {mode === 'profile' && initialProfileLocation ? (
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={handleRemoveProfileLocation}
              disabled={submitting}
              className="gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Remove location
            </Button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2 justify-end">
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
              onClick={handleConfirm}
              disabled={submitting}
              data-testid="location-confirm-btn"
            >
              {submitting && <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />}
              {mode === 'profile'
                ? 'Save location'
                : shareType === 'live'
                ? 'Start Live Share'
                : 'Send Location'}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
