import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  getRecentStickers,
  MAX_STICKER_BYTES,
  parseStickerMessageBody,
  RECENT_STICKERS_STORAGE_KEY,
  recordRecentSticker,
  stickersApi,
  validateStickerFile,
  type StickerItem,
} from './stickers-api';
import { chatApi } from './chat-api';
import * as apiModule from './api';

describe('V6-3 Stickers API & helpers', () => {
  const storageMap = new Map<string, string>();

  beforeEach(() => {
    vi.restoreAllMocks();
    storageMap.clear();
    vi.stubGlobal('window', {
      location: { hostname: 'localhost' },
      localStorage: {
        getItem: (k: string) => storageMap.get(k) ?? null,
        setItem: (k: string, v: string) => {
          storageMap.set(k, v);
        },
        removeItem: (k: string) => {
          storageMap.delete(k);
        },
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('validates sticker formats (WebP/GIF/APNG/PNG) and 1MB size cap', () => {
    expect(validateStickerFile({ type: 'image/webp', size: 1024 } as File)).toBe('image/webp');
    expect(validateStickerFile({ type: 'image/gif', size: 512000 } as File)).toBe('image/gif');
    expect(validateStickerFile({ type: 'image/apng', size: 10000 } as File)).toBe('image/apng');
    expect(validateStickerFile({ type: 'image/png', size: MAX_STICKER_BYTES } as File)).toBe('image/png');

    expect(() => validateStickerFile({ type: 'image/jpeg', size: 1000 } as File)).toThrow();
    expect(() => validateStickerFile({ type: 'image/webp', size: MAX_STICKER_BYTES + 1 } as File)).toThrow();
    expect(() => validateStickerFile({ type: 'image/webp', size: 0 } as File)).toThrow();
  });

  it('parses sticker message JSON bodies safely', () => {
    const parsed = parseStickerMessageBody(
      JSON.stringify({
        stickerId: 's1',
        packId: 'p1',
        fileUrl: 'http://minio:9000/nebron-media/stickers/u1/s1.webp',
        name: 'cheer',
        format: 'webp',
        width: 256,
        height: 256,
      })
    );
    expect(parsed).toEqual({
      stickerId: 's1',
      packId: 'p1',
      fileUrl: 'http://localhost:9000/nebron-media/stickers/u1/s1.webp',
      name: 'cheer',
      format: 'webp',
      width: 256,
      height: 256,
    });
    expect(parseStickerMessageBody('not-json')).toBeNull();
  });

  it('stores recent stickers deduplicated in localStorage', () => {
    const sample: StickerItem = {
      id: 'st-1',
      packId: 'pk-1',
      name: 'hi',
      fileKey: 'stickers/u1/hi.webp',
      fileUrl: 'https://media.nebron.com/stickers/u1/hi.webp',
      format: 'webp',
      width: 256,
      height: 256,
      sizeBytes: 2000,
      createdAt: '2026-12-02T00:00:00.000Z',
    };
    recordRecentSticker(sample);
    expect(getRecentStickers()).toHaveLength(1);
    recordRecentSticker(sample);
    expect(getRecentStickers()).toHaveLength(1);
    expect(JSON.parse(storageMap.get(RECENT_STICKERS_STORAGE_KEY) || '[]')).toHaveLength(1);
  });

  it('calls sticker pack and chat sticker endpoints properly', async () => {
    const fetchSpy = vi.spyOn(apiModule, 'apiFetch').mockResolvedValue({ data: { id: 'msg-1', kind: 'sticker' } });

    await chatApi.sendStickerMessage('conv-1', 'stk-1');
    expect(fetchSpy).toHaveBeenCalledWith('/api/chat/conversations/conv-1/messages/sticker', {
      method: 'POST',
      body: JSON.stringify({ stickerId: 'stk-1' }),
    });

    await chatApi.addStickerReaction('conv-1', 'msg-1', 'stk-1');
    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/chat/conversations/conv-1/messages/msg-1/reactions/sticker/stk-1',
      { method: 'PUT' }
    );

    fetchSpy.mockResolvedValueOnce({ packs: [] });
    await stickersApi.listSpacePacks('space-9');
    expect(fetchSpy).toHaveBeenLastCalledWith('/api/core/sticker-packs?spaceId=space-9&includeStickers=1');

    fetchSpy.mockResolvedValueOnce({ packs: [] });
    await stickersApi.listSavedPacks();
    expect(fetchSpy).toHaveBeenLastCalledWith('/api/core/sticker-packs?scope=saved&includeStickers=1');

    fetchSpy.mockResolvedValueOnce({ shareCode: 'abc', sharePath: '/stickers/pack/abc', pack: { id: 'p1', isPublic: true, coverStickerUrl: '' } });
    await stickersApi.sharePack('p1');
    expect(fetchSpy).toHaveBeenLastCalledWith('/api/core/sticker-packs/p1/share', {
      method: 'POST',
      body: JSON.stringify({}),
    });

    fetchSpy.mockResolvedValueOnce({ favorites: [] });
    await stickersApi.listFavorites();
    expect(fetchSpy).toHaveBeenLastCalledWith('/api/core/stickers/favorites');
  });
});
