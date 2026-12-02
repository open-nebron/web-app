'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { MapPin } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { MapView } from './map-view';
import { locationApi, type ProfileLocationData } from '@/lib/location-api';

interface ProfileMapProps {
  userId: string;
}

export function ProfileMap({ userId }: ProfileMapProps) {
  const { data: loc } = useQuery<ProfileLocationData | null>({
    queryKey: ['profile-location', userId],
    enabled: Boolean(userId),
    retry: false,
    staleTime: 60_000,
    queryFn: () => locationApi.getProfileLocation(userId),
  });

  if (!loc) return null;

  const placeLabel = [loc.city, loc.country].filter(Boolean).join(', ');

  return (
    <Card data-testid="profile-location-card">
      <CardHeader className="pb-3 flex flex-row items-center justify-between space-y-0">
        <CardTitle className="text-base flex items-center gap-2">
          <MapPin className="w-4 h-4 text-primary" />
          Location
        </CardTitle>
        {placeLabel && (
          <span className="text-xs text-muted-foreground font-medium">{placeLabel}</span>
        )}
      </CardHeader>
      <CardContent>
        <MapView
          lat={loc.lat}
          lng={loc.lng}
          heightClassName="h-[250px]"
          markerLabel={placeLabel || `${loc.lat.toFixed(3)}, ${loc.lng.toFixed(3)}`}
        />
      </CardContent>
    </Card>
  );
}
