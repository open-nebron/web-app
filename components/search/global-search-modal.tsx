'use client';

import React, { useEffect, useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import DOMPurify from 'dompurify';
import { formatDistanceToNow } from 'date-fns';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useSearchStore } from '@/lib/search-store';
import { useGlobalSearchData } from '@/hooks/use-global-search';
import {
  addRecentSearch,
  buildSearchPageUrl,
  clearRecentSearches,
  getRecentSearches,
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
} from './search-results';
import {
  ArrowRight,
  Clock,
  FileText,
  Film,
  Hash,
  Layers,
  MessageSquare,
  Radio,
  Search,
  Sparkles,
  User,
  X,
} from 'lucide-react';

function sanitizeHtml(html: string): string {
  if (typeof window === 'undefined') return html;
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: ['em', 'b', 'strong', 'i', 'span'],
  });
}

const MODAL_TABS: Array<{
  id: GlobalSearchTab;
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
  { id: 'messages', label: 'Messages', icon: MessageSquare },
];

export function GlobalSearchModal() {
  const router = useRouter();
  const { isOpen, conversationId, closeSearch, toggleSearch } = useSearchStore();

  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [scope, setScope] = useState<'conversation' | 'all'>('all');
  const [activeTab, setActiveTab] = useState<GlobalSearchTab>('all');
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [selectedIdx, setSelectedIdx] = useState(-1);
  const [, startTransition] = useTransition();

  useEffect(() => {
    const handleGlobalShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        toggleSearch(conversationId);
      }
    };
    window.addEventListener('keydown', handleGlobalShortcut);
    return () => window.removeEventListener('keydown', handleGlobalShortcut);
  }, [toggleSearch, conversationId]);

  useEffect(() => {
    if (isOpen) {
      setScope(conversationId ? 'conversation' : 'all');
      setActiveTab(conversationId ? 'messages' : 'all');
      setQuery('');
      setDebouncedQuery('');
      setSelectedIdx(-1);
      setRecentSearches(getRecentSearches());
    }
  }, [isOpen, conversationId]);

  useEffect(() => {
    const timer = setTimeout(() => {
      startTransition(() => {
        setDebouncedQuery(query);
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [query]);

  const commandMode = query.startsWith('>');
  const trimmedQuery = commandMode ? '' : debouncedQuery.trim();
  const [commandIndex, setCommandIndex] = useState(0);
  const commands = [
    ['Messages','/chat'], ['Spaces','/spaces'], ['Mentions','/chat/mentions'],
    ['Notifications','notifications'], ['Appearance','appearance'], ['Settings','/settings'],
    ['Profile','/profile'], ['Home','/'], ['Reels','/reels'], ['Live','/live'],
  ].filter(([name]) => name.toLowerCase().includes(query.slice(1).trim().toLowerCase()));
  const runCommand = (target:string) => {
    closeSearch();
    if (target.startsWith('/')) router.push(target);
    else requestAnimationFrame(() => window.dispatchEvent(new Event(target)));
  };
  useEffect(() => { setCommandIndex(0); }, [query]);
  useEffect(() => {
    if (commandMode) document.getElementById('command-'+commandIndex)?.scrollIntoView({block:'nearest'});
  }, [commandMode, commandIndex]);
  const effectiveTab: GlobalSearchTab = scope === 'conversation' ? 'messages' : activeTab;

  const {
    users,
    posts,
    reels,
    liveStreams,
    hashtags,
    spaces,
    messages,
    isLoading,
  } = useGlobalSearchData({
    query: trimmedQuery,
    tab: effectiveTab,
    enabled: isOpen && !commandMode,
    conversationId: scope === 'conversation' ? conversationId : null,
    limit: effectiveTab === 'all' ? 4 : 10,
  });

  // Flat list of navigable actions for Up/Down/Enter keyboard navigation
  const navActions = useMemo(() => {
    const actions: Array<{ key: string; run: () => void }> = [];

    const recordAndGo = (path: string) => {
      if (trimmedQuery) {
        setRecentSearches(addRecentSearch(trimmedQuery));
      }
      closeSearch();
      router.push(path);
    };

    if (effectiveTab === 'all') {
      for (const s of liveStreams.slice(0, 3)) {
        actions.push({ key: `live:${s.id}`, run: () => recordAndGo(`/live/${s.id}`) });
      }
      for (const u of users.slice(0, 3)) {
        actions.push({ key: `user:${u.userId}`, run: () => recordAndGo(`/${u.username}`) });
      }
      for (const p of posts.slice(0, 3)) {
        actions.push({ key: `post:${p.id}`, run: () => recordAndGo(`/posts/${p.id}`) });
      }
      for (const r of reels.slice(0, 2)) {
        actions.push({ key: `reel:${r.id}`, run: () => recordAndGo(`/reels/${r.id}`) });
      }
      for (const h of hashtags.slice(0, 3)) {
        actions.push({
          key: `tag:${h.tag}`,
          run: () => recordAndGo(`/hashtag/${encodeURIComponent(h.tag)}`),
        });
      }
      for (const s of spaces.slice(0, 3)) {
        actions.push({ key: `space:${s.id}`, run: () => recordAndGo(`/spaces/${s.id}`) });
      }
    } else if (effectiveTab === 'live') {
      for (const s of liveStreams) {
        actions.push({ key: `live:${s.id}`, run: () => recordAndGo(`/live/${s.id}`) });
      }
    } else if (effectiveTab === 'users') {
      for (const u of users) {
        actions.push({ key: `user:${u.userId}`, run: () => recordAndGo(`/${u.username}`) });
      }
    } else if (effectiveTab === 'posts') {
      for (const p of posts) {
        actions.push({ key: `post:${p.id}`, run: () => recordAndGo(`/posts/${p.id}`) });
      }
    } else if (effectiveTab === 'reels') {
      for (const r of reels) {
        actions.push({ key: `reel:${r.id}`, run: () => recordAndGo(`/reels/${r.id}`) });
      }
    } else if (effectiveTab === 'hashtags') {
      for (const h of hashtags) {
        actions.push({
          key: `tag:${h.tag}`,
          run: () => recordAndGo(`/hashtag/${encodeURIComponent(h.tag)}`),
        });
      }
    } else if (effectiveTab === 'spaces') {
      for (const s of spaces) {
        actions.push({ key: `space:${s.id}`, run: () => recordAndGo(`/spaces/${s.id}`) });
      }
    } else if (effectiveTab === 'messages') {
      for (const m of messages) {
        actions.push({
          key: `msg:${m.id}`,
          run: () => recordAndGo(`/chat/${m.conversationId}?messageId=${m.id}`),
        });
      }
    }
    return actions;
  }, [effectiveTab, liveStreams, users, posts, reels, hashtags, spaces, messages, trimmedQuery, closeSearch, router]);

  useEffect(() => {
    setSelectedIdx(-1);
  }, [trimmedQuery, effectiveTab]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (commandMode) {
      if (e.key === 'Escape') closeSearch();
      if (!commands.length) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        setCommandIndex((commandIndex + (e.key === 'ArrowDown' ? 1 : -1) + commands.length) % commands.length);
      } else if (e.key === 'Enter' && commands[commandIndex]) {
        e.preventDefault();
        runCommand(commands[commandIndex][1]);
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      if (navActions.length === 0) return;
      e.preventDefault();
      setSelectedIdx((prev) => (prev + 1) % navActions.length);
    } else if (e.key === 'ArrowUp') {
      if (navActions.length === 0) return;
      e.preventDefault();
      setSelectedIdx((prev) => (prev <= 0 ? navActions.length - 1 : prev - 1));
    } else if (e.key === 'Enter') {
      if (selectedIdx >= 0 && navActions[selectedIdx]) {
        e.preventDefault();
        navActions[selectedIdx].run();
      } else if (query.trim()) {
        e.preventDefault();
        const qClean = query.trim();
        setRecentSearches(addRecentSearch(qClean));
        closeSearch();
        router.push(
          buildSearchPageUrl(qClean, effectiveTab === 'messages' ? 'all' : effectiveTab)
        );
      }
    } else if (e.key === 'Escape') {
      closeSearch();
    }
  };

  const navIndexMap = useMemo(() => {
    const map = new Map<string, number>();
    navActions.forEach((a, idx) => map.set(a.key, idx));
    return map;
  }, [navActions]);

  const hasAnyResults =
    liveStreams.length > 0 ||
    users.length > 0 ||
    posts.length > 0 ||
    reels.length > 0 ||
    hashtags.length > 0 ||
    spaces.length > 0 ||
    messages.length > 0;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && closeSearch()}>
      <DialogContent className="sm:max-w-[640px] p-0 gap-0 overflow-hidden bg-background">
        <DialogHeader className="sr-only">
          <DialogTitle>Search Nebron</DialogTitle>
        </DialogHeader>

        {/* Search Input Header */}
        <div className="flex items-center px-4 py-3 border-b gap-2">
          <Search className="w-5 h-5 text-muted-foreground shrink-0" />
          <Input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={
              scope === 'conversation'
                ? 'Search messages in this conversation...'
                : 'Search users, posts, reels, #hashtags, or spaces...'
            }
            data-testid="global-search-input"
            className="border-0 focus-visible:ring-0 focus-visible:ring-offset-0 text-base h-9 px-1 bg-transparent"
          />
          {query && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground hover:text-foreground shrink-0"
              onClick={() => setQuery('')}
              aria-label="Clear search query"
            >
              <X className="w-4 h-4" />
            </Button>
          )}
        </div>

        {commandMode ? <div className="max-h-[50dvh] overflow-y-auto p-2">
          {!commands.length && <p className="p-3 text-sm">No matching commands</p>}
          {commands.map(([name, target], i) => <button key={name} id={'command-'+i}
            className="block w-full rounded-lg px-4 py-2 text-left text-sm hover:bg-muted aria-current:bg-muted"
            aria-current={i === commandIndex} onClick={()=>runCommand(target)}>{name}</button>)}
        </div> : <>
        {!query && <div className="flex flex-wrap gap-2 border-b p-3 text-xs">
          <button className="rounded-full bg-foreground text-background px-3 py-2" onClick={()=>{
            setQuery('>');
            document.querySelector<HTMLInputElement>('[data-testid="global-search-input"]')?.focus();
          }}> &gt; Commands</button>
          {commands.slice(0,5).map(([name,target]) =>
            <button key={name} className="rounded-full bg-muted px-3 py-2 hover:bg-foreground/15" onClick={() => runCommand(target)}>{name}</button>)}
        </div>}
        {/* Scope toggle if triggered inside a chat conversation */}
        {conversationId && (
          <div className="flex items-center gap-2 px-4 py-2 border-b bg-muted/40 text-xs">
            <span className="text-muted-foreground font-medium">Scope:</span>
            <button
              type="button"
              onClick={() => {
                setScope('conversation');
                setActiveTab('messages');
              }}
              className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${
                scope === 'conversation'
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'bg-background hover:bg-muted text-foreground border'
              }`}
            >
              In this conversation
            </button>
            <button
              type="button"
              onClick={() => {
                setScope('all');
                setActiveTab('all');
              }}
              className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${
                scope === 'all'
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'bg-background hover:bg-muted text-foreground border'
              }`}
            >
              All Nebron
            </button>
          </div>
        )}

        {/* Tabs */}
        {scope === 'all' && (
          <div className="flex items-center gap-1 px-4 py-2 border-b bg-muted/20 overflow-x-auto">
            {MODAL_TABS.map((t) => {
              const Icon = t.icon;
              const active = effectiveTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  data-testid={`search-tab-${t.id}`}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-colors shrink-0 ${
                    active
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Results Panel */}
        <div className="max-h-[430px] overflow-y-auto p-2 space-y-2" role="listbox">
          {/* Empty query: Recent searches or trending hashtags when Hashtags tab selected */}
          {!trimmedQuery && effectiveTab !== 'hashtags' && (
            <div className="p-2 space-y-2">
              {recentSearches.length > 0 ? (
                <>
                  <div className="flex items-center justify-between px-2">
                    <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      Recent searches
                    </span>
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
                  <div className="space-y-1" data-testid="recent-searches-list">
                    {recentSearches.map((recent) => (
                      <div
                        key={recent}
                        className="flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-accent/60 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setQuery(recent);
                            setDebouncedQuery(recent);
                          }}
                          className="flex items-center gap-2.5 flex-1 text-left text-sm text-foreground"
                        >
                          <Clock className="w-4 h-4 text-muted-foreground shrink-0" />
                          <span className="truncate">{recent}</span>
                        </button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6 text-muted-foreground hover:text-foreground"
                          onClick={() => setRecentSearches(removeRecentSearch(recent))}
                          aria-label={`Remove ${recent} from recent searches`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="py-10 text-center text-sm text-muted-foreground px-4">
                  Type a keyword to search across Nebron.
                </div>
              )}
            </div>
          )}

          {/* Skeleton loading */}
          {trimmedQuery && isLoading && <SearchResultsSkeleton count={4} />}

          {/* Empty results */}
          {trimmedQuery && !isLoading && effectiveTab === 'all' && !hasAnyResults && (
            <SearchEmptyState query={trimmedQuery} />
          )}

          {/* ALL tab grouped sections */}
          {trimmedQuery && !isLoading && effectiveTab === 'all' && hasAnyResults && (
            <div className="space-y-4 p-1" data-testid="search-all-results">
              {liveStreams.length > 0 && (
                <div className="space-y-1">
                  <div className="px-2 text-xs font-semibold text-red-500 uppercase tracking-wider">
                    Live Now
                  </div>
                  {liveStreams.slice(0, 3).map((ls) => {
                    const idx = navIndexMap.get(`live:${ls.id}`) ?? -1;
                    return (
                      <LiveSearchRow
                        key={ls.id}
                        stream={ls}
                        query={trimmedQuery}
                        active={idx === selectedIdx}
                        onSelect={() => idx >= 0 && navActions[idx]?.run()}
                      />
                    );
                  })}
                </div>
              )}

              {users.length > 0 && (
                <div className="space-y-1">
                  <div className="px-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Users
                  </div>
                  {users.slice(0, 3).map((u) => {
                    const idx = navIndexMap.get(`user:${u.userId}`) ?? -1;
                    return (
                      <UserSearchRow
                        key={u.userId}
                        user={u}
                        query={trimmedQuery}
                        active={idx === selectedIdx}
                        onSelect={() => idx >= 0 && navActions[idx]?.run()}
                      />
                    );
                  })}
                </div>
              )}

              {posts.length > 0 && (
                <div className="space-y-1">
                  <div className="px-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Posts
                  </div>
                  {posts.slice(0, 3).map((p) => {
                    const idx = navIndexMap.get(`post:${p.id}`) ?? -1;
                    return (
                      <PostSearchRow
                        key={p.id}
                        post={p}
                        query={trimmedQuery}
                        active={idx === selectedIdx}
                        onSelect={() => idx >= 0 && navActions[idx]?.run()}
                      />
                    );
                  })}
                </div>
              )}

              {reels.length > 0 && (
                <div className="space-y-1">
                  <div className="px-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Reels
                  </div>
                  {reels.slice(0, 2).map((r) => {
                    const idx = navIndexMap.get(`reel:${r.id}`) ?? -1;
                    return (
                      <ReelSearchRow
                        key={r.id}
                        reel={r}
                        query={trimmedQuery}
                        active={idx === selectedIdx}
                        onSelect={() => idx >= 0 && navActions[idx]?.run()}
                      />
                    );
                  })}
                </div>
              )}

              {hashtags.length > 0 && (
                <div className="space-y-1">
                  <div className="px-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Hashtags
                  </div>
                  {hashtags.slice(0, 3).map((h) => {
                    const idx = navIndexMap.get(`tag:${h.tag}`) ?? -1;
                    return (
                      <HashtagSearchRow
                        key={h.tag}
                        item={h}
                        query={trimmedQuery}
                        active={idx === selectedIdx}
                        onSelect={() => idx >= 0 && navActions[idx]?.run()}
                      />
                    );
                  })}
                </div>
              )}

              {spaces.length > 0 && (
                <div className="space-y-1">
                  <div className="px-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Spaces
                  </div>
                  {spaces.slice(0, 3).map((s) => {
                    const idx = navIndexMap.get(`space:${s.id}`) ?? -1;
                    return (
                      <SpaceSearchRow
                        key={s.id}
                        space={s}
                        query={trimmedQuery}
                        active={idx === selectedIdx}
                        onSelect={() => idx >= 0 && navActions[idx]?.run()}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* LIVE tab */}
          {trimmedQuery && !isLoading && effectiveTab === 'live' && (
            liveStreams.length > 0 ? (
              <div className="space-y-1" data-testid="search-live-results">
                {liveStreams.map((ls) => {
                  const idx = navIndexMap.get(`live:${ls.id}`) ?? -1;
                  return (
                    <LiveSearchRow
                      key={ls.id}
                      stream={ls}
                      query={trimmedQuery}
                      active={idx === selectedIdx}
                      onSelect={() => idx >= 0 && navActions[idx]?.run()}
                    />
                  );
                })}
              </div>
            ) : (
              <SearchEmptyState query={trimmedQuery} />
            )
          )}

          {/* USERS tab */}
          {trimmedQuery && !isLoading && effectiveTab === 'users' && (
            users.length > 0 ? (
              <div className="space-y-1" data-testid="search-users-results">
                {users.map((u) => {
                  const idx = navIndexMap.get(`user:${u.userId}`) ?? -1;
                  return (
                    <UserSearchRow
                      key={u.userId}
                      user={u}
                      query={trimmedQuery}
                      active={idx === selectedIdx}
                      onSelect={() => idx >= 0 && navActions[idx]?.run()}
                    />
                  );
                })}
              </div>
            ) : (
              <SearchEmptyState query={trimmedQuery} />
            )
          )}

          {/* POSTS tab */}
          {trimmedQuery && !isLoading && effectiveTab === 'posts' && (
            posts.length > 0 ? (
              <div className="space-y-1" data-testid="search-posts-results">
                {posts.map((p) => {
                  const idx = navIndexMap.get(`post:${p.id}`) ?? -1;
                  return (
                    <PostSearchRow
                      key={p.id}
                      post={p}
                      query={trimmedQuery}
                      active={idx === selectedIdx}
                      onSelect={() => idx >= 0 && navActions[idx]?.run()}
                    />
                  );
                })}
              </div>
            ) : (
              <SearchEmptyState query={trimmedQuery} />
            )
          )}

          {/* REELS tab */}
          {trimmedQuery && !isLoading && effectiveTab === 'reels' && (
            reels.length > 0 ? (
              <div className="space-y-1" data-testid="search-reels-results">
                {reels.map((r) => {
                  const idx = navIndexMap.get(`reel:${r.id}`) ?? -1;
                  return (
                    <ReelSearchRow
                      key={r.id}
                      reel={r}
                      query={trimmedQuery}
                      active={idx === selectedIdx}
                      onSelect={() => idx >= 0 && navActions[idx]?.run()}
                    />
                  );
                })}
              </div>
            ) : (
              <SearchEmptyState query={trimmedQuery} />
            )
          )}

          {/* HASHTAGS tab */}
          {!isLoading && effectiveTab === 'hashtags' && (
            hashtags.length > 0 ? (
              <div className="space-y-1" data-testid="search-hashtags-results">
                {hashtags.map((h) => {
                  const idx = navIndexMap.get(`tag:${h.tag}`) ?? -1;
                  return (
                    <HashtagSearchRow
                      key={h.tag}
                      item={h}
                      query={trimmedQuery}
                      active={idx === selectedIdx}
                      onSelect={() => idx >= 0 && navActions[idx]?.run()}
                    />
                  );
                })}
              </div>
            ) : (
              <SearchEmptyState query={trimmedQuery} />
            )
          )}

          {/* SPACES tab */}
          {trimmedQuery && !isLoading && effectiveTab === 'spaces' && (
            spaces.length > 0 ? (
              <div className="space-y-1" data-testid="search-spaces-results">
                {spaces.map((s) => {
                  const idx = navIndexMap.get(`space:${s.id}`) ?? -1;
                  return (
                    <SpaceSearchRow
                      key={s.id}
                      space={s}
                      query={trimmedQuery}
                      active={idx === selectedIdx}
                      onSelect={() => idx >= 0 && navActions[idx]?.run()}
                    />
                  );
                })}
              </div>
            ) : (
              <SearchEmptyState query={trimmedQuery} />
            )
          )}

          {/* MESSAGES tab */}
          {trimmedQuery && !isLoading && effectiveTab === 'messages' && (
            messages.length > 0 ? (
              <div className="divide-y divide-border/30" data-testid="search-messages-results">
                {messages.map((item) => {
                  const formattedHtml = sanitizeHtml(item.highlightedBody || item.body);
                  const idx = navIndexMap.get(`msg:${item.id}`) ?? -1;
                  let relativeTime = '';
                  try {
                    relativeTime = formatDistanceToNow(new Date(item.createdAt), { addSuffix: true });
                  } catch {
                    relativeTime = '';
                  }

                  return (
                    <div
                      key={item.id}
                      onClick={() => idx >= 0 && navActions[idx]?.run()}
                      className={`group flex flex-col gap-1 p-3 rounded-lg cursor-pointer transition-colors ${
                        idx === selectedIdx ? 'bg-accent' : 'hover:bg-accent/60'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span className="font-medium text-foreground">Message in conversation</span>
                        {relativeTime && <span>{relativeTime}</span>}
                      </div>
                      <p
                        className="text-sm text-foreground/90 line-clamp-2"
                        dangerouslySetInnerHTML={{ __html: formattedHtml }}
                      />
                    </div>
                  );
                })}
              </div>
            ) : (
              <SearchEmptyState query={trimmedQuery} />
            )
          )}
        </div>

        {/* Footer link to full /search page */}
        {scope === 'all' && (
          <div className="border-t px-4 py-2.5 bg-muted/20 flex items-center justify-between text-xs text-muted-foreground">
            <span className="hidden sm:inline">
              Use <kbd className="px-1 py-0.5 border rounded bg-background text-[10px]">↑↓</kbd> to navigate,{' '}
              <kbd className="px-1 py-0.5 border rounded bg-background text-[10px]">Enter</kbd> to open,{' '}
              <kbd className="px-1 py-0.5 border rounded bg-background text-[10px]">Esc</kbd> to close
            </span>
            <Link
              href={buildSearchPageUrl(trimmedQuery, effectiveTab === 'messages' ? 'all' : effectiveTab)}
              onClick={() => {
                if (trimmedQuery) {
                  setRecentSearches(addRecentSearch(trimmedQuery));
                }
                closeSearch();
              }}
              className="inline-flex items-center gap-1 text-primary font-medium hover:underline ml-auto"
              data-testid="search-modal-fullpage-link"
            >
              <span>Open full search page</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}
        </>}
      </DialogContent>
    </Dialog>
  );
}
