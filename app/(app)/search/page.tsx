'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AppHeader } from '@/components/layout/app-header';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useGlobalSearchData } from '@/hooks/use-global-search';
import {
  addRecentSearch,
  buildSearchPageUrl,
  clearRecentSearches,
  getRecentSearches,
  parseSearchTab,
  removeRecentSearch,
  type GlobalSearchTab,
} from '@/lib/search-utils';
import {
  HashtagSearchRow,
  LiveSearchRow,
  PostSearchRow,
  ReelSearchRow,
  SearchEmptyState,
  SearchResultsSkeleton,
  SpaceSearchRow,
  UserSearchRow,
} from '@/components/search/search-results';
import {
  ChevronRight,
  Clock,
  FileText,
  Film,
  Hash,
  Layers,
  Radio,
  Search,
  Sparkles,
  User,
  X,
} from 'lucide-react';

const PAGE_TABS: Array<{
  id: Exclude<GlobalSearchTab, 'messages'>;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'all', label: 'All', icon: Sparkles },
  { id: 'live', label: 'Live', icon: Radio },
  { id: 'users', label: 'Users', icon: User },
  { id: 'posts', label: 'Posts', icon: FileText },
  { id: 'reels', label: 'Reels', icon: Film },
  { id: 'hashtags', label: 'Hashtags', icon: Hash },
  { id: 'spaces', label: 'Spaces', icon: Layers },
];

function SearchPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlQuery = searchParams?.get('q') || '';
  const urlTab = parseSearchTab(searchParams?.get('tab'));
  const normalizedTab: Exclude<GlobalSearchTab, 'messages'> =
    urlTab === 'messages' ? 'all' : urlTab;

  const [inputVal, setInputVal] = useState(urlQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(urlQuery);
  const [activeTab, setActiveTab] = useState<Exclude<GlobalSearchTab, 'messages'>>(normalizedTab);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);

  useEffect(() => {
    setRecentSearches(getRecentSearches());
  }, []);

  useEffect(() => {
    setInputVal(urlQuery);
    setDebouncedQuery(urlQuery);
  }, [urlQuery]);

  useEffect(() => {
    setActiveTab(normalizedTab);
  }, [normalizedTab]);

  useEffect(() => {
    const timer = setTimeout(() => {
      const clean = inputVal.trim();
      setDebouncedQuery(clean);
      const nextUrl = buildSearchPageUrl(clean, activeTab);
      router.replace(nextUrl, { scroll: false });
      if (clean) {
        setRecentSearches(addRecentSearch(clean));
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [inputVal, activeTab, router]);

  const handleTabChange = (next: Exclude<GlobalSearchTab, 'messages'>) => {
    setActiveTab(next);
    router.replace(buildSearchPageUrl(debouncedQuery, next), { scroll: false });
  };

  const { users, posts, reels, liveStreams, hashtags, spaces, isLoading } = useGlobalSearchData({
    query: debouncedQuery,
    tab: activeTab,
    enabled: true,
    limit: activeTab === 'all' ? 6 : 20,
  });

  const activeTabLabel = PAGE_TABS.find((t) => t.id === activeTab)?.label || 'All';
  const hasAnyResults =
    liveStreams.length > 0 ||
    users.length > 0 ||
    posts.length > 0 ||
    reels.length > 0 ||
    hashtags.length > 0 ||
    spaces.length > 0;

  return (
    <div>
      <AppHeader title="Search" />

      <div className="max-w-3xl mx-auto px-4 md:px-6 py-6 space-y-6">
        {/* Context Breadcrumbs */}
        <nav
          aria-label="Search breadcrumb"
          className="flex items-center gap-1.5 text-xs text-muted-foreground"
        >
          <Link href="/explore" className="hover:text-foreground transition-colors">
            Explore
          </Link>
          <ChevronRight className="w-3.5 h-3.5" />
          <span className="text-foreground font-medium">Search</span>
          <span className="mx-1">·</span>
          <span>
            Searching in: <strong className="text-foreground">{activeTabLabel}</strong>
          </span>
        </nav>

        {/* Search Input */}
        <div className="relative">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-3.5" />
          <Input
            autoFocus
            value={inputVal}
            onChange={(e) => setInputVal(e.target.value)}
            placeholder="Search users, posts, reels, #hashtags, or spaces..."
            data-testid="search-page-input"
            className="pl-10 pr-9 h-11 rounded-xl bg-card text-sm"
          />
          {inputVal && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setInputVal('')}
              aria-label="Clear search"
              className="h-8 w-8 absolute right-1.5 top-1.5 rounded-full text-muted-foreground hover:text-foreground"
            >
              <X className="w-4 h-4" />
            </Button>
          )}
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {PAGE_TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => handleTabChange(t.id)}
                data-testid={`search-page-tab-${t.id}`}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors shrink-0 ${
                  active
                    ? 'bg-primary text-primary-foreground border-primary shadow-sm'
                    : 'bg-card text-muted-foreground border-border hover:text-foreground hover:bg-muted'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Recent searches or initial prompt */}
        {!debouncedQuery && activeTab !== 'hashtags' && (
          <div className="border rounded-xl bg-card p-4 space-y-3">
            {recentSearches.length > 0 ? (
              <>
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Recent searches
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      clearRecentSearches();
                      setRecentSearches([]);
                    }}
                    className="text-xs text-muted-foreground hover:text-foreground"
                  >
                    Clear all
                  </button>
                </div>
                <div className="divide-y divide-border/40">
                  {recentSearches.map((recent) => (
                    <div
                      key={recent}
                      className="flex items-center justify-between py-2"
                    >
                      <button
                        type="button"
                        onClick={() => setInputVal(recent)}
                        className="flex items-center gap-2.5 text-sm text-foreground hover:text-primary text-left flex-1"
                      >
                        <Clock className="w-4 h-4 text-muted-foreground shrink-0" />
                        <span>{recent}</span>
                      </button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-muted-foreground"
                        onClick={() => setRecentSearches(removeRecentSearch(recent))}
                        aria-label={`Remove ${recent}`}
                      >
                        <X className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="min-h-[240px] flex flex-col items-center justify-center text-center space-y-2">
                <Search className="w-12 h-12 text-muted-foreground" />
                <p className="text-lg font-medium text-foreground">Search Nebron</p>
                <p className="text-sm text-muted-foreground max-w-sm">
                  Find people, posts, reels, hashtags, and public spaces.
                </p>
              </div>
            )}
          </div>
        )}

        {/* Loading skeleton */}
        {debouncedQuery && isLoading && (
          <div className="border rounded-xl bg-card">
            <SearchResultsSkeleton count={5} />
          </div>
        )}

        {/* Results */}
        {debouncedQuery && !isLoading && activeTab === 'all' && (
          hasAnyResults ? (
            <div className="space-y-6" data-testid="search-page-all-results">
              {liveStreams.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-xs font-semibold text-red-500 uppercase tracking-wider">
                    Live Now
                  </h3>
                  <div className="border rounded-xl bg-card divide-y divide-border/50 p-1">
                    {liveStreams.map((ls) => (
                      <LiveSearchRow
                        key={ls.id}
                        stream={ls}
                        query={debouncedQuery}
                        onSelect={() => router.push(`/live/${ls.id}`)}
                      />
                    ))}
                  </div>
                </section>
              )}

              {users.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Users
                  </h3>
                  <div className="border rounded-xl bg-card divide-y divide-border/50 p-1">
                    {users.map((u) => (
                      <UserSearchRow
                        key={u.userId}
                        user={u}
                        query={debouncedQuery}
                        onSelect={() => router.push(`/${u.username}`)}
                      />
                    ))}
                  </div>
                </section>
              )}

              {posts.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Posts
                  </h3>
                  <div className="border rounded-xl bg-card divide-y divide-border/50 p-1">
                    {posts.map((p) => (
                      <PostSearchRow
                        key={p.id}
                        post={p}
                        query={debouncedQuery}
                        onSelect={() => router.push(`/posts/${p.id}`)}
                      />
                    ))}
                  </div>
                </section>
              )}

              {reels.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Reels
                  </h3>
                  <div className="border rounded-xl bg-card divide-y divide-border/50 p-1">
                    {reels.map((r) => (
                      <ReelSearchRow
                        key={r.id}
                        reel={r}
                        query={debouncedQuery}
                        onSelect={() => router.push(`/reels/${r.id}`)}
                      />
                    ))}
                  </div>
                </section>
              )}

              {hashtags.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Hashtags
                  </h3>
                  <div className="border rounded-xl bg-card divide-y divide-border/50 p-1">
                    {hashtags.map((h) => (
                      <HashtagSearchRow
                        key={h.tag}
                        item={h}
                        query={debouncedQuery}
                        onSelect={() => router.push(`/hashtag/${encodeURIComponent(h.tag)}`)}
                      />
                    ))}
                  </div>
                </section>
              )}

              {spaces.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Spaces
                  </h3>
                  <div className="border rounded-xl bg-card divide-y divide-border/50 p-1">
                    {spaces.map((s) => (
                      <SpaceSearchRow
                        key={s.id}
                        space={s}
                        query={debouncedQuery}
                        onSelect={() => router.push(`/spaces/${s.id}`)}
                      />
                    ))}
                  </div>
                </section>
              )}
            </div>
          ) : (
            <div className="border rounded-xl bg-card">
              <SearchEmptyState query={debouncedQuery} />
            </div>
          )
        )}

        {debouncedQuery && !isLoading && activeTab === 'live' && (
          <div className="border rounded-xl bg-card divide-y divide-border/50 p-1" data-testid="search-page-live-results">
            {liveStreams.length > 0 ? (
              liveStreams.map((ls) => (
                <LiveSearchRow
                  key={ls.id}
                  stream={ls}
                  query={debouncedQuery}
                  onSelect={() => router.push(`/live/${ls.id}`)}
                />
              ))
            ) : (
              <SearchEmptyState query={debouncedQuery} />
            )}
          </div>
        )}

        {debouncedQuery && !isLoading && activeTab === 'users' && (
          <div className="border rounded-xl bg-card divide-y divide-border/50 p-1">
            {users.length > 0 ? (
              users.map((u) => (
                <UserSearchRow
                  key={u.userId}
                  user={u}
                  query={debouncedQuery}
                  onSelect={() => router.push(`/${u.username}`)}
                />
              ))
            ) : (
              <SearchEmptyState query={debouncedQuery} />
            )}
          </div>
        )}

        {debouncedQuery && !isLoading && activeTab === 'posts' && (
          <div className="border rounded-xl bg-card divide-y divide-border/50 p-1">
            {posts.length > 0 ? (
              posts.map((p) => (
                <PostSearchRow
                  key={p.id}
                  post={p}
                  query={debouncedQuery}
                  onSelect={() => router.push(`/posts/${p.id}`)}
                />
              ))
            ) : (
              <SearchEmptyState query={debouncedQuery} />
            )}
          </div>
        )}

        {debouncedQuery && !isLoading && activeTab === 'reels' && (
          <div className="border rounded-xl bg-card divide-y divide-border/50 p-1">
            {reels.length > 0 ? (
              reels.map((r) => (
                <ReelSearchRow
                  key={r.id}
                  reel={r}
                  query={debouncedQuery}
                  onSelect={() => router.push(`/reels/${r.id}`)}
                />
              ))
            ) : (
              <SearchEmptyState query={debouncedQuery} />
            )}
          </div>
        )}

        {!isLoading && activeTab === 'hashtags' && (
          <div className="border rounded-xl bg-card divide-y divide-border/50 p-1">
            {hashtags.length > 0 ? (
              hashtags.map((h) => (
                <HashtagSearchRow
                  key={h.tag}
                  item={h}
                  query={debouncedQuery}
                  onSelect={() => router.push(`/hashtag/${encodeURIComponent(h.tag)}`)}
                />
              ))
            ) : (
              <SearchEmptyState query={debouncedQuery} />
            )}
          </div>
        )}

        {debouncedQuery && !isLoading && activeTab === 'spaces' && (
          <div className="border rounded-xl bg-card divide-y divide-border/50 p-1">
            {spaces.length > 0 ? (
              spaces.map((s) => (
                <SpaceSearchRow
                  key={s.id}
                  space={s}
                  query={debouncedQuery}
                  onSelect={() => router.push(`/spaces/${s.id}`)}
                />
              ))
            ) : (
              <SearchEmptyState query={debouncedQuery} />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-3xl mx-auto px-4 md:px-6 py-6 space-y-4">
          <Skeleton className="h-11 w-full rounded-xl" />
          <Skeleton className="h-48 w-full rounded-xl" />
        </div>
      }
    >
      <SearchPageInner />
    </Suspense>
  );
}
