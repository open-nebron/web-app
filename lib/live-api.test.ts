import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  formatCompactViewerCount,
  liveApi,
  resolveLivekitPublicUrl,
  StreamEndedError,
  StreamFullError,
} from './live-api';
import * as apiModule from './api';
import { getFallbackShareUrl } from './share-utils';

describe('V6-6 Live Streaming API helpers', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('calls /live/streams endpoints and normalizes watch-token 429/410 errors', async () => {
    const spy = vi
      .spyOn(apiModule, 'apiFetch')
      .mockResolvedValueOnce({
        id: 'st_1',
        roomName: 'live_st_1',
        ingestType: 'rtmp',
        rtmpUrl: 'rtmp://localhost:1935/live',
        streamKey: 'sk_123',
      })
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new apiModule.ApiError(429, 'Stream full'))
      .mockRejectedValueOnce(new apiModule.ApiError(410, 'Ended'));

    const created = await liveApi.createStream({
      title: 'Test Stream',
      category: 'gaming',
      ingestType: 'rtmp',
      audience: 'followers',
      thumbnailUrl: 'https://cdn.example.com/thumb.jpg',
    });
    expect(created.id).toBe('st_1');
    expect(spy.mock.calls[0]?.[0]).toBe('/api/core/live/streams');
    expect(spy.mock.calls[0]?.[1]?.body).toContain('"audience":"followers"');

    await liveApi.goLive('st_1', { notifyFollowers: true, testNotification: false });
    expect(spy.mock.calls[1]?.[0]).toBe('/api/core/live/streams/st_1/go-live');

    await expect(liveApi.getWatchToken('st_1')).rejects.toBeInstanceOf(StreamFullError);
    await expect(liveApi.getWatchToken('st_2')).rejects.toBeInstanceOf(StreamEndedError);
  });

  it('resolves LiveKit server URL cleanly on localhost', () => {
    expect(resolveLivekitPublicUrl('ws://localhost:7880')).toBe('ws://localhost:7880');
  });

  it('formats compact viewer counts (1.2K, 15K, 150K)', () => {
    expect(formatCompactViewerCount(42)).toBe('42');
    expect(formatCompactViewerCount(1234)).toBe('1.2K');
    expect(formatCompactViewerCount(15000)).toBe('15K');
    expect(formatCompactViewerCount(150000)).toBe('150K');
  });

  it('builds /live share URL cleanly', () => {
    expect(getFallbackShareUrl('live', 'st_99', { origin: 'https://nebron.io' })).toBe(
      'https://nebron.io/live/st_99'
    );
  });
});
