export interface SignupAttribution {
  platform?: string;
  referrer?: string;
  inviteCode?: string;
  spaceId?: string;
  spaceName?: string;
}

const ATTR_KEY = 'nebron:signup_attribution';
const RETURN_COOKIE = 'nebron_oauth_return';

export function extractInviteCode(path?: string | null): string | undefined {
  if (!path) return undefined;
  const clean = path.split('?')[0].split('#')[0];
  const spaceMatch = clean.match(/^\/spaces\/join\/([^/]+)/i);
  if (spaceMatch?.[1]) return decodeURIComponent(spaceMatch[1]);
  const groupMatch = clean.match(/^\/join\/([^/]+)/i);
  if (groupMatch?.[1]) return decodeURIComponent(groupMatch[1]);
  return undefined;
}

export function normalizeReferrerPlatform(referrer?: string | null, utmSource?: string | null): string | undefined {
  const raw = (utmSource || '').trim().toLowerCase();
  if (raw) {
    if (raw.includes('insta')) return 'instagram';
    if (raw.includes('youtube') || raw === 'yt') return 'youtube';
    if (raw.includes('discord')) return 'discord';
    if (raw.includes('twitter') || raw === 'x') return 'x';
    if (raw.includes('whatsapp') || raw === 'wa') return 'whatsapp';
    if (raw.includes('telegram') || raw === 'tg') return 'telegram';
    if (raw.includes('reddit')) return 'reddit';
    if (raw.includes('tiktok')) return 'tiktok';
    return raw.slice(0, 40);
  }
  if (!referrer) return undefined;
  try {
    const host = new URL(referrer).hostname.toLowerCase();
    if (host.includes('nebron.live') || host.includes('zenuxs.in')) return undefined;
    if (host.includes('instagram.')) return 'instagram';
    if (host.includes('youtube.') || host.includes('youtu.be')) return 'youtube';
    if (host.includes('discord.')) return 'discord';
    if (host.includes('twitter.') || host === 'x.com' || host.endsWith('.x.com') || host === 't.co') return 'x';
    if (host.includes('whatsapp.')) return 'whatsapp';
    if (host.includes('telegram.') || host === 't.me') return 'telegram';
    if (host.includes('reddit.')) return 'reddit';
    if (host.includes('facebook.') || host.includes('fb.')) return 'facebook';
    if (host.includes('google.')) return 'google';
    return host.replace(/^www\./, '').slice(0, 60);
  } catch {
    return undefined;
  }
}

export function saveReturnTo(returnTo?: string | null) {
  if (!returnTo || !returnTo.startsWith('/') || returnTo.startsWith('//')) return;
  try {
    sessionStorage.setItem(RETURN_COOKIE, returnTo);
    localStorage.setItem(RETURN_COOKIE, returnTo);
    document.cookie = `${RETURN_COOKIE}=${encodeURIComponent(returnTo)}; Path=/; Max-Age=900; SameSite=Lax`;
  } catch {
    // ignore storage errors
  }
}

export function readReturnTo(): string {
  try {
    const fromStorage = sessionStorage.getItem(RETURN_COOKIE) || localStorage.getItem(RETURN_COOKIE);
    if (fromStorage && fromStorage.startsWith('/') && !fromStorage.startsWith('//')) {
      return fromStorage;
    }
    const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${RETURN_COOKIE}=([^;]+)`));
    if (match?.[1]) {
      const decoded = decodeURIComponent(match[1]);
      if (decoded.startsWith('/') && !decoded.startsWith('//')) return decoded;
    }
  } catch {
    // ignore
  }
  return '';
}

export function clearReturnTo() {
  try {
    sessionStorage.removeItem(RETURN_COOKIE);
    localStorage.removeItem(RETURN_COOKIE);
    document.cookie = `${RETURN_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
  } catch {
    // ignore
  }
}

export function captureAttribution(searchParams?: URLSearchParams, returnTo?: string | null): SignupAttribution {
  const existing = readAttribution() || {};
  const utmSource =
    searchParams?.get('utm_source') ||
    searchParams?.get('ref') ||
    searchParams?.get('from') ||
    searchParams?.get('platform') ||
    undefined;
  const inviteCode = extractInviteCode(returnTo) || extractInviteCode(typeof window !== 'undefined' ? window.location.pathname : '') || existing.inviteCode;
  const docReferrer = typeof document !== 'undefined' ? document.referrer : '';
  const platformFromRef = normalizeReferrerPlatform(docReferrer, utmSource);
  const referrerHost = (() => {
    if (!docReferrer) return undefined;
    try {
      const host = new URL(docReferrer).hostname.toLowerCase();
      if (host.includes('nebron.live') || host.includes('zenuxs.in')) return undefined;
      return host.slice(0, 120);
    } catch {
      return undefined;
    }
  })();

  const merged: SignupAttribution = {
    platform: existing.platform || platformFromRef || (inviteCode ? 'space_invite' : undefined),
    referrer: existing.referrer || referrerHost,
    inviteCode,
    spaceId: existing.spaceId,
    spaceName: existing.spaceName,
  };

  try {
    const json = JSON.stringify(merged);
    sessionStorage.setItem(ATTR_KEY, json);
    localStorage.setItem(ATTR_KEY, json);
  } catch {
    // ignore
  }
  return merged;
}

export function readAttribution(): SignupAttribution | null {
  try {
    const raw = sessionStorage.getItem(ATTR_KEY) || localStorage.getItem(ATTR_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SignupAttribution;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function clearAttribution() {
  try {
    sessionStorage.removeItem(ATTR_KEY);
    localStorage.removeItem(ATTR_KEY);
  } catch {
    // ignore
  }
}
