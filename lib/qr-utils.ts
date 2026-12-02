const RESERVED_TOP_SEGMENTS = new Set([
  'login',
  'register',
  'chat',
  'explore',
  'spaces',
  'reels',
  'posts',
  'settings',
  'calls',
  'starred',
  'analytics',
  'admin',
  'scan',
  'find-friends',
  'live',
  'api',
  'join',
  'hashtag',
  'profile',
  'saved',
]);

export function getUserQrImageUrl(userId: string, size: 256 | 512 = 256): string {
  return `/api/core/users/${encodeURIComponent(userId)}/qr?size=${size}`;
}

export function getProfileShareUrl(
  profile: { userId: string; username: string; isPrivate?: boolean },
  origin?: string
): string {
  const base = (
    origin ||
    (typeof window !== 'undefined' ? window.location.origin : 'https://nebron.com')
  ).replace(/\/+$/, '');
  if (profile.isPrivate) {
    return `${base}/u/${encodeURIComponent(profile.userId)}`;
  }
  return `${base}/${encodeURIComponent(profile.username)}`;
}

function isAllowedQrHostname(hostname: string, currentOrigin?: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'nebron.com' ||
    lower === 'www.nebron.com' ||
    lower.endsWith('.nebron.com') ||
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower.endsWith('.trycloudflare.com')
  ) {
    return true;
  }
  if (currentOrigin) {
    try {
      const originHost = new URL(currentOrigin).hostname.toLowerCase();
      if (originHost === lower) return true;
    } catch {
      // Ignore malformed currentOrigin
    }
  }
  return false;
}

/**
 * Parses a scanned QR payload and returns the internal Nebron profile route
 * (`/[username]`, `/u/[userId]`, or `/users/[userId]`), or `null` if invalid.
 */
export function parseNebronProfileQrUrl(rawText: string, currentOrigin?: string): string | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  let pathname: string;
  if (trimmed.startsWith('/')) {
    pathname = trimmed.split('?')[0].split('#')[0];
  } else {
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      return null;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (!isAllowedQrHostname(parsed.hostname, currentOrigin)) {
      return null;
    }
    pathname = parsed.pathname;
  }

  const normalizedPath = pathname.replace(/\/+$/, '');
  const segments = normalizedPath.split('/').filter(Boolean);

  if (segments.length === 2 && (segments[0] === 'u' || segments[0] === 'users')) {
    const idSegment = segments[1];
    if (/^[a-zA-Z0-9_-]{3,128}$/.test(idSegment)) {
      return `/${segments[0]}/${idSegment}`;
    }
    return null;
  }

  if (segments.length === 1) {
    const handle = segments[0];
    if (
      !RESERVED_TOP_SEGMENTS.has(handle.toLowerCase()) &&
      /^[a-zA-Z0-9._-]{2,64}$/.test(handle)
    ) {
      return `/${handle}`;
    }
  }

  return null;
}
