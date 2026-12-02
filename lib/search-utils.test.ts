import { describe, it, expect, beforeEach } from 'vitest';
import {
  addRecentSearch,
  buildSearchPageUrl,
  clearRecentSearches,
  getRecentSearches,
  MAX_RECENT_SEARCHES,
  parseSearchTab,
  removeRecentSearch,
  splitBoldHighlight,
} from './search-utils';

describe('search-utils', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, 'window', {
      value: globalThis,
      configurable: true,
    });
    Object.defineProperty(globalThis, 'localStorage', {
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
      },
      configurable: true,
    });
    clearRecentSearches();
  });

  it('parses URL tab params safely', () => {
    expect(parseSearchTab('posts')).toBe('posts');
    expect(parseSearchTab('Spaces')).toBe('spaces');
    expect(parseSearchTab('unknown')).toBe('all');
    expect(parseSearchTab(null)).toBe('all');
  });

  it('builds shareable /search URLs with encoded query and optional tab', () => {
    expect(buildSearchPageUrl('hello world', 'all')).toBe('/search?q=hello+world');
    expect(buildSearchPageUrl('nebron', 'reels')).toBe('/search?q=nebron&tab=reels');
    expect(buildSearchPageUrl('   ')).toBe('/search');
  });

  it('splits query matches for case-insensitive bold highlighting', () => {
    const segs = splitBoldHighlight('Welcome to Nebron platform', 'nebron');
    expect(segs).toEqual([
      { text: 'Welcome to ', highlight: false },
      { text: 'Nebron', highlight: true },
      { text: ' platform', highlight: false },
    ]);
    expect(splitBoldHighlight('Plain text', '')).toEqual([
      { text: 'Plain text', highlight: false },
    ]);
  });

  it('stores recent searches deduplicated and capped at MAX_RECENT_SEARCHES', () => {
    for (let i = 1; i <= 10; i++) {
      addRecentSearch(`query-${i}`);
    }
    const list = getRecentSearches();
    expect(list.length).toBe(MAX_RECENT_SEARCHES);
    expect(list[0]).toBe('query-10');

    // Re-adding an earlier term moves it to top without duplicate
    addRecentSearch('QUERY-8');
    expect(getRecentSearches()[0]).toBe('QUERY-8');
    expect(getRecentSearches().length).toBe(MAX_RECENT_SEARCHES);

    removeRecentSearch('QUERY-8');
    expect(getRecentSearches().includes('QUERY-8')).toBe(false);

    clearRecentSearches();
    expect(getRecentSearches()).toEqual([]);
  });
});
