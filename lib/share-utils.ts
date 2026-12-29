import type { ShareContentType } from './types';

export interface NebronShareLinkTarget {
  spaceId?: string;
  kind: 'channel' | 'reel' | 'post' | 'space_invite' | 'profile' | 'live';
  id: string;
  route: string;
  label: string;
  cta: string;
  url: string;
}

const LOCAL_DEV_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?(\/|$)/i;

function getDefaultOrigin(origin?: string): string {
  const raw =
    origin ??
    (typeof window !== 'undefined' && window.location?.origin ? window.location.origin : '');
  return raw.replace(/\/+$/, '');
}

/**
 * Rewrites local dev origins (e.g., core-api default http://localhost:3000) to the
 * active browser origin when sharing over a public tunnel or domain.
 */
export function normalizeShareUrl(
  rawUrl: string | null | undefined,
  fallbackUrl: string,
  origin?: string
): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return fallbackUrl;

  const base = getDefaultOrigin(origin);
  if (LOCAL_DEV_ORIGIN_RE.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (base && !LOCAL_DEV_ORIGIN_RE.test(base)) {
        return `${base}${parsed.pathname}${parsed.search}${parsed.hash}`;
      }
      return trimmed;
    } catch {
      return fallbackUrl;
    }
  }

  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }

  if (trimmed.startsWith('/')) {
    return base ? `${base}${trimmed}` : trimmed;
  }

  return fallbackUrl;
}

/**
 * Computes a local fallback deep link prior to API response.
 */
export function getFallbackShareUrl(
  contentType: ShareContentType,
  contentId: string,
  options?: {
    parentId?: string;
    parentType?: 'post' | 'reel';
    origin?: string;
    username?: string;
    isPrivate?: boolean;
    customUrl?: string;
  }
): string {
  const base = getDefaultOrigin(options?.origin);

  if (options?.customUrl) {
    return normalizeShareUrl(options.customUrl, options.customUrl, base);
  }

  if (contentType === 'channel') {
    return options?.parentId
      ? `${base}/spaces/${encodeURIComponent(options.parentId)}/channels/${encodeURIComponent(contentId)}`
      : '';
  }
  if (contentType === 'post') {
    return `${base}/posts/${contentId}`;
  }
  if (contentType === 'reel') {
    return `${base}/reels/${contentId}`;
  }
  if (contentType === 'live') {
    return `${base}/live/${contentId}`;
  }
  if (contentType === 'space_invite') {
    return `${base}/spaces/join/${encodeURIComponent(contentId)}`;
  }
  if (contentType === 'group_invite') {
    return `${base}/chat?invite=${encodeURIComponent(contentId)}`;
  }
  if (contentType === 'profile') {
    if (options?.isPrivate || !options?.username) {
      return `${base}/u/${encodeURIComponent(contentId)}`;
    }
    return `${base}/${encodeURIComponent(options.username)}`;
  }
  if (contentType === 'story') {
    if (options?.username) {
      return `${base}/${encodeURIComponent(options.username)}`;
    }
    return `${base}/u/${encodeURIComponent(contentId)}`;
  }
  if (contentType === 'message') {
    return '';
  }

  const targetPrefix = options?.parentType === 'reel' ? 'reels' : 'posts';
  if (options?.parentId) {
    return `${base}/${targetPrefix}/${options.parentId}#comment-${contentId}`;
  }
  return `${base}/posts/${contentId}`;
}

function cleanSnippet(text?: string | null, maxLen = 120): string {
  const single = (text || '').replace(/\s+/g, ' ').trim();
  if (!single) return '';
  return single.length > maxLen ? `${single.slice(0, maxLen - 1)}…` : single;
}

/**
 * Builds a clean in-app chat/channel message with optional user note and canonical URL.
 */
export function buildShareChatMessage(params: {
  contentType: ShareContentType;
  canonicalUrl: string;
  title?: string;
  previewText?: string;
  username?: string;
  note?: string;
}): string {
  const { contentType, canonicalUrl, title, previewText, username, note } = params;
  const noteTrimmed = (note || '').trim();
  const snippet = cleanSnippet(previewText);
  let body = '';

  switch (contentType) {
    case 'channel':
      body = canonicalUrl;
      break;
    case 'reel':
      body = snippet
        ? `Watch ${username ? `@${username}'s ` : 'this '}Reel: "${snippet}"\n${canonicalUrl}`
        : `Check out this reel: ${canonicalUrl}`;
      break;
    case 'post':
      body = snippet
        ? `Check out ${username ? `@${username}'s ` : 'this '}post: "${snippet}"\n${canonicalUrl}`
        : `Check out this post: ${canonicalUrl}`;
      break;
    case 'space_invite':
      body = `Join "${title || 'this Server'}" on Nebron\n${canonicalUrl}`;
      break;
    case 'group_invite':
      body = `Join "${title || 'our Group'}" on Nebron\n${canonicalUrl}`;
      break;
    case 'profile':
      body = `Check out @${username || title || 'creator'} on Nebron\n${canonicalUrl}`;
      break;
    case 'story':
      body = snippet
        ? `Check out @${username || 'creator'}'s story: "${snippet}"\n${canonicalUrl}`
        : `Check out @${username || 'creator'}'s story on Nebron\n${canonicalUrl}`;
      break;
    case 'live':
      body = previewText || title
        ? `Watch live: ${cleanSnippet(title || previewText, 90)} — ${canonicalUrl}`
        : `Watch live stream: ${canonicalUrl}`;
      break;
    case 'comment':
      body = snippet
        ? `Comment: "${snippet}"\n${canonicalUrl}`
        : `Check out this comment: ${canonicalUrl}`;
      break;
    case 'message':
      body = previewText || canonicalUrl;
      break;
  }

  return noteTrimmed ? `${noteTrimmed}\n\n${body}` : body;
}

/**
 * Builds outbound share URLs for WhatsApp, Telegram, and Twitter/X.
 */
export function buildSocialShareUrls(
  canonicalUrl: string,
  previewText?: string
): { whatsapp: string; telegram: string; twitter: string } {
  const snippet = (previewText ?? '').trim().slice(0, 140);
  const waText = canonicalUrl
    ? snippet
      ? `${snippet}\n${canonicalUrl}`
      : canonicalUrl
    : snippet;

  return {
    whatsapp: `https://wa.me/?text=${encodeURIComponent(waText)}`,
    telegram: `https://t.me/share/url?url=${encodeURIComponent(canonicalUrl)}${
      snippet ? `&text=${encodeURIComponent(snippet)}` : ''
    }`,
    twitter: `https://twitter.com/intent/tweet?url=${encodeURIComponent(canonicalUrl)}${
      snippet ? `&text=${encodeURIComponent(snippet)}` : ''
    }`,
  };
}

/**
 * Recognizes Nebron share URLs in chat messages so web chat can navigate in-app
 * and render compact preview cards.
 */
export function parseNebronShareLink(rawUrl: string, origin = getDefaultOrigin()): NebronShareLinkTarget | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.username || parsed.password || !['http:', 'https:'].includes(parsed.protocol)) return null;
    if (parsed.origin !== origin && !['https://app.nebron.live', 'https://nebron.live', 'https://www.nebron.live'].includes(parsed.origin)) return null;
    const path = parsed.pathname.replace(/\/+$/, '');

    const channelMatch = path.match(/^\/spaces\/([a-f0-9]{24})\/channels\/([a-f0-9]{24})$/i);
    if (channelMatch) {
      const [, spaceId, id] = channelMatch;
      return {
        kind: 'channel', spaceId, id, route: path + parsed.search + parsed.hash,
        label: 'Nebron channel', cta: 'Open channel', url: rawUrl,
      };
    }

    const reelMatch = path.match(/^\/reels\/([^/]+)$/);
    if (reelMatch) {
      const id = decodeURIComponent(reelMatch[1]);
      return {
        kind: 'reel',
        id,
        route: `/reels/${encodeURIComponent(id)}`,
        label: 'Nebron Reel',
        cta: 'Watch Reel',
        url: rawUrl,
      };
    }

    const postMatch = path.match(/^\/posts\/([^/]+)$/);
    if (postMatch) {
      const id = decodeURIComponent(postMatch[1]);
      return {
        kind: 'post',
        id,
        route: `/posts/${encodeURIComponent(id)}`,
        label: 'Nebron Post',
        cta: 'View Post',
        url: rawUrl,
      };
    }

    const joinMatch = path.match(/^\/(?:spaces\/)?join\/([^/]+)$/);
    if (joinMatch) {
      const code = decodeURIComponent(joinMatch[1]);
      return {
        kind: 'space_invite',
        id: code,
        route: `/spaces/join/${encodeURIComponent(code)}`,
        label: 'Server Invite',
        cta: 'Join Server',
        url: rawUrl,
      };
    }

    const userMatch = path.match(/^\/u\/([^/]+)$/);
    if (userMatch) {
      const uid = decodeURIComponent(userMatch[1]);
      return {
        kind: 'profile',
        id: uid,
        route: `/u/${encodeURIComponent(uid)}`,
        label: 'Nebron Profile',
        cta: 'View Profile',
        url: rawUrl,
      };
    }

    const liveMatch = path.match(/^\/live(?:\/([^/]+))?$/);
    if (liveMatch) {
      const streamId = liveMatch[1] ? decodeURIComponent(liveMatch[1]) : '';
      return {
        kind: 'live',
        id: streamId,
        route: streamId ? `/live/${encodeURIComponent(streamId)}` : '/live',
        label: 'Live Stream',
        cta: 'Watch Live',
        url: rawUrl,
      };
    }

    return null;
  } catch {
    return null;
  }
}
