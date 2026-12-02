import { ApiError, apiFetch } from './api';

export type LiveDurationMinutes = 15 | 60 | 480;

export interface ProfileLocationData {
  lat: number;
  lng: number;
  city: string | null;
  country: string | null;
  updatedAt: string;
}

export interface LocationShareData {
  shareId: string;
  ownerId: string;
  scope: 'profile' | 'conversation';
  conversationId: string | null;
  lat: number;
  lng: number;
  accuracy: number;
  isLive: boolean;
  liveUntil: string | null;
  messageId: string | null;
  revoked: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WSLocationLiveUpdatePayload {
  shareId: string;
  conversationId?: string | null;
  ownerId?: string;
  lat?: number;
  lng?: number;
  accuracy?: number;
  updatedAt?: string;
  liveUntil?: string;
  revoked?: boolean;
  revokedAt?: string;
}

export class LocationShareEndedError extends Error {
  constructor(message: string = 'Location sharing ended') {
    super(message);
    this.name = 'LocationShareEndedError';
  }
}

export function roundCoord(value: number): number {
  return Math.round(value * 1000) / 1000;
}

export function parseLocationMessageBody(body: string): { shareId: string } | null {
  if (!body || !body.trim().startsWith('{')) return null;
  try {
    const parsed = JSON.parse(body) as { shareId?: unknown };
    if (typeof parsed.shareId === 'string' && parsed.shareId.trim().length > 0) {
      return { shareId: parsed.shareId.trim() };
    }
    return null;
  } catch {
    return null;
  }
}

export function getBrowserPosition(timeoutMs = 10000): Promise<{
  lat: number;
  lng: number;
  accuracy: number;
}> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('Geolocation is not supported by this browser.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: roundCoord(pos.coords.latitude),
          lng: roundCoord(pos.coords.longitude),
          accuracy: Math.round(pos.coords.accuracy || 50),
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(new Error('Location permission denied. You can still place a pin manually on the map.'));
        } else if (err.code === err.TIMEOUT) {
          reject(new Error('Location request timed out. Please try again or pick a location on the map.'));
        } else {
          reject(new Error('Unable to determine your location right now. You can pick one manually on the map.'));
        }
      },
      {
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge: 15000,
      }
    );
  });
}

export const locationApi = {
  async setProfileLocation(input: {
    lat: number;
    lng: number;
    city?: string | null;
    country?: string | null;
  }): Promise<ProfileLocationData & { userId: string; visible: boolean }> {
    const res = await apiFetch<{
      location: ProfileLocationData & { userId: string; visible: boolean };
    }>('/api/core/location/profile', {
      method: 'POST',
      body: JSON.stringify({
        lat: roundCoord(input.lat),
        lng: roundCoord(input.lng),
        city: input.city ?? undefined,
        country: input.country ?? undefined,
      }),
    });
    return res.location;
  },

  async removeProfileLocation(): Promise<void> {
    await apiFetch<void>('/api/core/location/profile', {
      method: 'DELETE',
    });
  },

  async getProfileLocation(userId: string): Promise<ProfileLocationData | null> {
    try {
      return await apiFetch<ProfileLocationData>(
        `/api/core/location/profile/${encodeURIComponent(userId)}`
      );
    } catch (err) {
      if (err instanceof ApiError && (err.status === 404 || err.status === 403)) {
        return null;
      }
      throw err;
    }
  },

  async shareStaticLocation(input: {
    conversationId: string;
    lat: number;
    lng: number;
    accuracy?: number;
  }): Promise<{
    shareId: string;
    messageId: string;
    lat: number;
    lng: number;
    accuracy: number;
  }> {
    return apiFetch('/api/core/location/share-static', {
      method: 'POST',
      body: JSON.stringify({
        conversationId: input.conversationId,
        lat: roundCoord(input.lat),
        lng: roundCoord(input.lng),
        accuracy: input.accuracy ?? 50,
      }),
    });
  },

  async shareLiveLocation(input: {
    conversationId: string;
    lat: number;
    lng: number;
    accuracy?: number;
    durationMinutes: LiveDurationMinutes;
  }): Promise<{
    shareId: string;
    messageId: string;
    liveUntil: string;
    lat: number;
    lng: number;
    accuracy: number;
  }> {
    return apiFetch('/api/core/location/share-live', {
      method: 'POST',
      body: JSON.stringify({
        conversationId: input.conversationId,
        lat: roundCoord(input.lat),
        lng: roundCoord(input.lng),
        accuracy: input.accuracy ?? 50,
        durationMinutes: input.durationMinutes,
      }),
    });
  },

  async updateLiveLocation(
    shareId: string,
    input: { lat: number; lng: number; accuracy?: number }
  ): Promise<{
    shareId: string;
    lat: number;
    lng: number;
    accuracy: number;
    updatedAt: string;
    liveUntil: string;
  }> {
    try {
      return await apiFetch(`/api/core/location/share-live/${encodeURIComponent(shareId)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          lat: roundCoord(input.lat),
          lng: roundCoord(input.lng),
          accuracy: input.accuracy ?? 50,
        }),
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 410) {
        throw new LocationShareEndedError();
      }
      throw err;
    }
  },

  async stopLiveLocation(shareId: string): Promise<void> {
    await apiFetch<void>(`/api/core/location/share-live/${encodeURIComponent(shareId)}`, {
      method: 'DELETE',
    });
  },

  async getShare(shareId: string): Promise<LocationShareData> {
    try {
      return await apiFetch<LocationShareData>(
        `/api/core/location/share/${encodeURIComponent(shareId)}`
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 410) {
        throw new LocationShareEndedError();
      }
      throw err;
    }
  },
};
