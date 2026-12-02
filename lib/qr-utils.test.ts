import { describe, expect, it } from 'vitest';
import {
  getProfileShareUrl,
  getUserQrImageUrl,
  parseNebronProfileQrUrl,
} from './qr-utils';

describe('V6-1 QR utilities', () => {
  it('builds profile QR image URLs with allowed sizes', () => {
    expect(getUserQrImageUrl('usr_123')).toBe('/api/core/users/usr_123/qr?size=256');
    expect(getUserQrImageUrl('usr_123', 512)).toBe('/api/core/users/usr_123/qr?size=512');
  });

  it('builds /username for public users and /u/:userId for private users', () => {
    expect(
      getProfileShareUrl({ userId: 'u1', username: 'alice', isPrivate: false }, 'https://nebron.com')
    ).toBe('https://nebron.com/alice');

    expect(
      getProfileShareUrl({ userId: 'u2', username: 'bob', isPrivate: true }, 'https://nebron.com/')
    ).toBe('https://nebron.com/u/u2');
  });

  it('parses valid Nebron QR URLs and rejects external or reserved links', () => {
    expect(parseNebronProfileQrUrl('https://nebron.com/alice')).toBe('/alice');
    expect(parseNebronProfileQrUrl('https://www.nebron.com/u/6b090f87bca533307fc28f8b')).toBe(
      '/u/6b090f87bca533307fc28f8b'
    );
    expect(parseNebronProfileQrUrl('http://localhost:3000/users/usr_99')).toBe('/users/usr_99');
    expect(
      parseNebronProfileQrUrl(
        'https://demo-tunnel.trycloudflare.com/charlie',
        'https://demo-tunnel.trycloudflare.com'
      )
    ).toBe('/charlie');

    expect(parseNebronProfileQrUrl('https://evil.com/alice')).toBeNull();
    expect(parseNebronProfileQrUrl('https://nebron.com/settings')).toBeNull();
    expect(parseNebronProfileQrUrl('javascript:alert(1)')).toBeNull();
    expect(parseNebronProfileQrUrl('not-a-url')).toBeNull();
  });
});
