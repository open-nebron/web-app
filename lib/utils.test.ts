import { describe, it, expect, afterEach } from 'vitest';
import { normalizeMediaUrlsDeep, normalizeStorageUrl } from './utils';

describe('normalizeStorageUrl & normalizeMediaUrlsDeep', () => {
  const originalWindow = globalThis.window;

  afterEach(() => {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      Object.defineProperty(globalThis, 'window', {
        value: originalWindow,
        configurable: true,
        writable: true,
      });
    }
  });

  it('rewrites dead trycloudflare media URLs and minio URLs to current tunnel origin', () => {
    Object.defineProperty(globalThis, 'window', {
      value: {
        location: {
          hostname: 'active-tunnel-123.trycloudflare.com',
          origin: 'https://active-tunnel-123.trycloudflare.com',
        },
      },
      configurable: true,
      writable: true,
    });

    expect(
      normalizeStorageUrl(
        'https://polymer-defined-championship-conceptual.trycloudflare.com/nebron-media/users/u1/avatar/a.png?v=1'
      )
    ).toBe(
      'https://active-tunnel-123.trycloudflare.com/nebron-media/users/u1/avatar/a.png?v=1'
    );

    expect(
      normalizeStorageUrl('http://minio:9000/nebron-media/posts/u1/pic.jpg')
    ).toBe('https://active-tunnel-123.trycloudflare.com/nebron-media/posts/u1/pic.jpg');

    expect(
      normalizeStorageUrl('http://localhost:9000/nebron-media/posts/u1/pic.jpg')
    ).toBe('https://active-tunnel-123.trycloudflare.com/nebron-media/posts/u1/pic.jpg');

    expect(
      normalizeStorageUrl('https://dead-tunnel.trycloudflare.com/nebron-media')
    ).toBe('');
  });

  it('deep-normalizes nested API JSON payloads without mutating unrelated fields', () => {
    Object.defineProperty(globalThis, 'window', {
      value: {
        location: {
          hostname: 'active-tunnel-123.trycloudflare.com',
          origin: 'https://active-tunnel-123.trycloudflare.com',
        },
      },
      configurable: true,
      writable: true,
    });

    const payload = {
      user: {
        avatarUrl:
          'https://old-dead-tunnel.trycloudflare.com/nebron-media/users/u1/avatar/x.png',
        bio: 'Keep text untouched',
      },
      posts: [
        {
          id: 'p1',
          imageUrl: 'http://localhost:9000/nebron-media/posts/u1/p1.jpg',
        },
      ],
    };

    const normalized = normalizeMediaUrlsDeep(payload);
    expect(normalized.user.avatarUrl).toBe(
      'https://active-tunnel-123.trycloudflare.com/nebron-media/users/u1/avatar/x.png'
    );
    expect(normalized.user.bio).toBe('Keep text untouched');
    expect(normalized.posts[0].imageUrl).toBe(
      'https://active-tunnel-123.trycloudflare.com/nebron-media/posts/u1/p1.jpg'
    );
  });
});
