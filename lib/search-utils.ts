export type GlobalSearchTab =
  | 'all'
  | 'users'
  | 'posts'
  | 'reels'
  | 'live'
  | 'hashtags'
  | 'spaces'
  | 'messages';

export const GLOBAL_SEARCH_TABS: readonly GlobalSearchTab[] = [
  'all',
  'users',
  'posts',
  'reels',
  'live',
  'hashtags',
  'spaces',
] as const;

export const RECENT_SEARCHES_KEY = 'nebron:recent_searches';
export const MAX_RECENT_SEARCHES = 8;

export function parseSearchTab(raw?: string | null): GlobalSearchTab {
  const normalized = (raw || '').trim().toLowerCase();
  if (
    normalized === 'all' ||
    normalized === 'users' ||
    normalized === 'posts' ||
    normalized === 'reels' ||
    normalized === 'live' ||
    normalized === 'hashtags' ||
    normalized === 'spaces' ||
    normalized === 'messages'
  ) {
    return normalized;
  }
  return 'all';
}

export function buildSearchPageUrl(query: string, tab: GlobalSearchTab = 'all'): string {
  const sp = new URLSearchParams();
  const q = query.trim();
  if (q) sp.set('q', q);
  if (tab && tab !== 'all') sp.set('tab', tab);
  const qs = sp.toString();
  return qs ? `/search?${qs}` : '/search';
}

export function getRecentSearches(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, MAX_RECENT_SEARCHES)
      : [];
  } catch {
    return [];
  }
}

export function addRecentSearch(query: string): string[] {
  const clean = query.trim();
  if (!clean) return getRecentSearches();
  const existing = getRecentSearches();
  const next = [
    clean,
    ...existing.filter((item) => item.toLowerCase() !== clean.toLowerCase()),
  ].slice(0, MAX_RECENT_SEARCHES);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }
  return next;
}

export function removeRecentSearch(query: string): string[] {
  const existing = getRecentSearches();
  const next = existing.filter((item) => item !== query);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }
  return next;
}

export function clearRecentSearches(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(RECENT_SEARCHES_KEY);
  } catch {
    // Ignore storage errors
  }
}

export interface HighlightSegment {
  text: string;
  highlight: boolean;
}

/**
 * Splits text into non-empty segments marking case-insensitive query matches for bold rendering.
 */
export function splitBoldHighlight(text: string, query: string): HighlightSegment[] {
  if (!text) return [];
  const q = query.trim();
  if (!q) return [{ text, highlight: false }];

  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(${escaped})`, 'gi');
  const parts = text.split(re);
  const lowerQ = q.toLowerCase();

  return parts
    .filter((p) => p.length > 0)
    .map((part) => ({
      text: part,
      highlight: part.toLowerCase() === lowerQ,
    }));
}
