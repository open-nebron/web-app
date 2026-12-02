'use client';

import React, { useEffect, useRef, useState } from 'react';
import { MapPin, Navigation } from 'lucide-react';
import { cn } from '@/lib/utils';
import { roundCoord } from '@/lib/location-api';

interface MapViewProps {
  lat: number;
  lng: number;
  accuracy?: number;
  interactive?: boolean;
  onChangeCoords?: (lat: number, lng: number) => void;
  markerLabel?: string;
  isLive?: boolean;
  heightClassName?: string;
  className?: string;
}

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN || '';

export function MapView({
  lat,
  lng,
  accuracy,
  interactive = false,
  onChangeCoords,
  markerLabel,
  isLive = false,
  heightClassName = 'h-[220px]',
  className,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<any>(null);
  const markerRef = useRef<any>(null);
  const [useFallback, setUseFallback] = useState(!MAPBOX_TOKEN);

  useEffect(() => {
    if (!MAPBOX_TOKEN || !containerRef.current || useFallback) return;

    let cancelled = false;
    let localMap: any = null;

    (async () => {
      try {
        const mapboxglMod = await import('mapbox-gl');
        const mapboxgl = mapboxglMod.default || mapboxglMod;
        if (cancelled || !containerRef.current) return;

        mapboxgl.accessToken = MAPBOX_TOKEN;
        localMap = new mapboxgl.Map({
          container: containerRef.current,
          style: 'mapbox://styles/mapbox/streets-v12',
          center: [lng, lat],
          zoom: 13,
          interactive,
        });

        localMap.on('error', () => {
          if (!cancelled) setUseFallback(true);
        });

        const marker = new mapboxgl.Marker({
          color: isLive ? '#22c55e' : '#3b82f6',
          draggable: Boolean(interactive && onChangeCoords),
        })
          .setLngLat([lng, lat])
          .addTo(localMap);

        if (interactive && onChangeCoords) {
          marker.on('dragend', () => {
            const pos = marker.getLngLat();
            onChangeCoords(roundCoord(pos.lat), roundCoord(pos.lng));
          });
          localMap.on('click', (e: { lngLat: { lat: number; lng: number } }) => {
            const nextLat = roundCoord(e.lngLat.lat);
            const nextLng = roundCoord(e.lngLat.lng);
            marker.setLngLat([nextLng, nextLat]);
            onChangeCoords(nextLat, nextLng);
          });
        }

        mapRef.current = localMap;
        markerRef.current = marker;
      } catch {
        if (!cancelled) setUseFallback(true);
      }
    })();

    return () => {
      cancelled = true;
      if (localMap) {
        try {
          localMap.remove();
        } catch {
          // Ignore cleanup errors
        }
      }
      mapRef.current = null;
      markerRef.current = null;
    };
  }, [interactive, isLive, useFallback]);

  useEffect(() => {
    if (markerRef.current) {
      markerRef.current.setLngLat([lng, lat]);
    }
    if (mapRef.current) {
      mapRef.current.easeTo({ center: [lng, lat], duration: 400 });
    }
  }, [lat, lng]);

  const handleFallbackClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!interactive || !onChangeCoords) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const dx = (e.clientX - rect.left) / rect.width - 0.5;
    const dy = (e.clientY - rect.top) / rect.height - 0.5;
    const nextLat = Math.max(-85, Math.min(85, roundCoord(lat - dy * 0.04)));
    const nextLng = Math.max(-180, Math.min(180, roundCoord(lng + dx * 0.06)));
    onChangeCoords(nextLat, nextLng);
  };

  if (!useFallback && MAPBOX_TOKEN) {
    return (
      <div
        className={cn(
          'relative w-full overflow-hidden rounded-xl border bg-muted',
          heightClassName,
          className
        )}
      >
        <div ref={containerRef} className="w-full h-full" />
        {markerLabel && (
          <div className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-background/90 px-2.5 py-1 text-xs font-medium shadow-sm border">
            {markerLabel}
          </div>
        )}
      </div>
    );
  }

  // Interactive crisp coordinate preview fallback when MAPBOX_ACCESS_TOKEN is not configured
  return (
    <div
      onClick={handleFallbackClick}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-label={markerLabel || `Map pinned at ${lat.toFixed(3)}, ${lng.toFixed(3)}`}
      className={cn(
        'relative w-full overflow-hidden rounded-xl border bg-gradient-to-br from-sky-500/10 via-emerald-500/5 to-indigo-500/10 select-none',
        interactive && 'cursor-crosshair',
        heightClassName,
        className
      )}
    >
      {/* Subtle coordinate grid */}
      <svg
        className="absolute inset-0 w-full h-full opacity-25 text-muted-foreground"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern id="nebron-map-grid" width="28" height="28" patternUnits="userSpaceOnUse">
            <path d="M 28 0 L 0 0 0 28" fill="none" stroke="currentColor" strokeWidth="0.6" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#nebron-map-grid)" />
      </svg>

      {/* Stylized roads / water accents */}
      <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-primary/15 -rotate-6" />
      <div className="pointer-events-none absolute inset-y-0 left-1/3 w-px bg-primary/15 rotate-12" />

      {/* Center pin & optional live pulse */}
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
        <div className="relative flex items-center justify-center">
          {isLive && (
            <span className="absolute inline-flex h-11 w-11 rounded-full bg-emerald-500/30 animate-ping" />
          )}
          <div
            className={cn(
              'relative z-10 flex h-9 w-9 items-center justify-center rounded-full shadow-md border-2 border-background',
              isLive ? 'bg-emerald-500 text-white' : 'bg-primary text-primary-foreground'
            )}
          >
            {isLive ? <Navigation className="w-4 h-4" /> : <MapPin className="w-4 h-4" />}
          </div>
        </div>
      </div>

      {/* Bottom coordinate overlay */}
      <div className="pointer-events-none absolute bottom-2 left-2 right-2 flex items-center justify-between gap-2">
        <div className="rounded-md bg-background/90 backdrop-blur px-2 py-1 text-[11px] font-mono text-foreground shadow-sm border truncate">
          {lat.toFixed(3)}, {lng.toFixed(3)}
          {accuracy ? ` (±${Math.round(accuracy)}m)` : ''}
        </div>
        {markerLabel && (
          <div className="rounded-md bg-background/90 backdrop-blur px-2 py-1 text-[11px] font-medium text-foreground shadow-sm border truncate max-w-[55%]">
            {markerLabel}
          </div>
        )}
      </div>

      {interactive && (
        <div className="pointer-events-none absolute top-2 right-2 rounded bg-background/85 px-2 py-0.5 text-[10px] text-muted-foreground border">
          Click map to adjust pin
        </div>
      )}
    </div>
  );
}
