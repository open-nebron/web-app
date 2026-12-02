import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  locationApi,
  LocationShareEndedError,
  parseLocationMessageBody,
  roundCoord,
} from './location-api';
import * as apiModule from './api';

describe('V6-5 Location API helpers & privacy rounding', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('rounds coordinates to 3 decimals (~100m) and parses shareId bodies safely', () => {
    expect(roundCoord(37.774929)).toBe(37.775);
    expect(roundCoord(-122.419418)).toBe(-122.419);

    expect(parseLocationMessageBody('{"shareId":"abc123"}')).toEqual({ shareId: 'abc123' });
    expect(parseLocationMessageBody('not-json')).toBeNull();
    expect(parseLocationMessageBody('{"other":1}')).toBeNull();
  });

  it('calls location endpoints with rounded coordinates and handles 404/410 cleanly', async () => {
    const spy = vi
      .spyOn(apiModule, 'apiFetch')
      .mockResolvedValueOnce({
        location: {
          userId: 'u1',
          lat: 37.775,
          lng: -122.419,
          city: 'San Francisco',
          country: 'US',
          visible: true,
          updatedAt: '2026-12-02T15:00:00.000Z',
        },
      })
      .mockRejectedValueOnce(new apiModule.ApiError(404, 'Not found'))
      .mockResolvedValueOnce({
        shareId: 's1',
        messageId: 'm1',
        liveUntil: '2026-12-02T15:15:00.000Z',
        lat: 37.775,
        lng: -122.419,
        accuracy: 25,
      })
      .mockRejectedValueOnce(new apiModule.ApiError(410, 'Ended'));

    await locationApi.setProfileLocation({
      lat: 37.774929,
      lng: -122.419418,
      city: 'San Francisco',
      country: 'US',
    });

    expect(spy.mock.calls[0]?.[0]).toBe('/api/core/location/profile');
    expect(JSON.parse(String(spy.mock.calls[0]?.[1]?.body))).toEqual({
      lat: 37.775,
      lng: -122.419,
      city: 'San Francisco',
      country: 'US',
    });

    const hidden = await locationApi.getProfileLocation('u2');
    expect(hidden).toBeNull();

    const live = await locationApi.shareLiveLocation({
      conversationId: 'c1',
      lat: 37.774929,
      lng: -122.419418,
      durationMinutes: 15,
    });
    expect(live.shareId).toBe('s1');

    await expect(locationApi.getShare('s-ended')).rejects.toBeInstanceOf(LocationShareEndedError);
  });
});
