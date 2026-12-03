'use client';

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { exploreApi } from '@/lib/explore-api';
import { socialApi } from '@/lib/social-api';
import { chatApi } from '@/lib/chat-api';
import { spacesApi } from '@/lib/spaces-api';
import type { DiscoverSpaceItem } from '@/lib/spaces-api';
import type { Post, ReelItem, TrendingHashtag, UserFollowItem } from '@/lib/types';
import type { LiveStreamDTO } from '@/lib/live-api';
import type { SearchMessageResult } from '@/lib/chat-types';
import type { GlobalSearchTab } from '@/lib/search-utils';

interface UseGlobalSearchOptions {
  query: string;
  tab: GlobalSearchTab;
  enabled?: boolean;
  conversationId?: string | null;
  limit?: number;
}

export function useGlobalSearchData({
  query,
  tab,
  enabled = true,
  conversationId = null,
  limit = 10,
}: UseGlobalSearchOptions) {
  const trimmed = query.trim();
  const hasQuery = trimmed.length > 0;
  const cleanTag = trimmed.replace(/^#/, '').toLowerCase();

  const wantUsers = enabled && hasQuery && (tab === 'all' || tab === 'users');
  const wantPosts = enabled && hasQuery && (tab === 'all' || tab === 'posts');
  const wantReels = enabled && hasQuery && (tab === 'all' || tab === 'reels');
  const wantLive = enabled && hasQuery && (tab === 'all' || tab === 'live');
  const wantHashtags = enabled && (tab === 'hashtags' || (tab === 'all' && hasQuery));
  const wantSpaces = enabled && hasQuery && (tab === 'all' || tab === 'spaces');
  const wantMessages = enabled && hasQuery && tab === 'messages';

  const usersQuery = useQuery<UserFollowItem[]>({
    queryKey: ['global-search', 'users', trimmed, limit],
    queryFn: () => socialApi.searchUsers(trimmed, limit),
    enabled: wantUsers,
    staleTime: 15_000,
  });

  const postsQuery = useQuery({
    queryKey: ['global-search', 'posts', trimmed, limit],
    queryFn: () => exploreApi.searchSocial({ q: trimmed, type: 'posts', limit }),
    enabled: wantPosts,
    staleTime: 15_000,
  });

  const reelsQuery = useQuery({
    queryKey: ['global-search', 'reels', trimmed, limit],
    queryFn: () => exploreApi.searchSocial({ q: trimmed, type: 'reels', limit }),
    enabled: wantReels,
    staleTime: 15_000,
  });

  const liveQuery = useQuery({
    queryKey: ['global-search', 'live', trimmed, limit],
    queryFn: () => exploreApi.searchSocial({ q: trimmed, type: 'live', limit }),
    enabled: wantLive,
    staleTime: 10_000,
  });

  const hashtagsQuery = useQuery<TrendingHashtag[]>({
    queryKey: ['global-search', 'hashtags', 30],
    queryFn: () => socialApi.getTrendingHashtags(30),
    enabled: wantHashtags,
    staleTime: 30_000,
  });

  const spacesQuery = useQuery({
    queryKey: ['global-search', 'spaces', trimmed, limit],
    queryFn: () => spacesApi.discoverSpaces({ q: trimmed, limit }),
    enabled: wantSpaces,
    staleTime: 15_000,
  });

  const messagesQuery = useQuery<SearchMessageResult[]>({
    queryKey: ['global-search', 'messages', trimmed, conversationId],
    queryFn: () => chatApi.searchMessages(trimmed, conversationId || undefined),
    enabled: wantMessages,
    staleTime: 10_000,
  });

  const hashtags = useMemo<TrendingHashtag[]>(() => {
    const trending = hashtagsQuery.data ?? [];
    if (!cleanTag) return trending.slice(0, limit);
    const filtered = trending.filter((t) => t.tag.toLowerCase().includes(cleanTag));
    if (
      /^[a-z0-9_]{1,50}$/.test(cleanTag) &&
      !filtered.some((t) => t.tag.toLowerCase() === cleanTag)
    ) {
      return [{ tag: cleanTag, postCount: 0 }, ...filtered].slice(0, limit);
    }
    return filtered.slice(0, limit);
  }, [hashtagsQuery.data, cleanTag, limit]);

  const users = usersQuery.data ?? [];
  const posts = (postsQuery.data?.items ?? []) as Post[];
  const reels = (reelsQuery.data?.items ?? []) as ReelItem[];
  const liveStreams = (liveQuery.data?.items ?? []) as LiveStreamDTO[];
  const spaces = (spacesQuery.data?.data ?? []) as DiscoverSpaceItem[];
  const messages = messagesQuery.data ?? [];

  const isLoading =
    (wantUsers && usersQuery.isLoading) ||
    (wantPosts && postsQuery.isLoading) ||
    (wantReels && reelsQuery.isLoading) ||
    (wantLive && liveQuery.isLoading) ||
    (wantHashtags && hashtagsQuery.isLoading && hasQuery) ||
    (wantSpaces && spacesQuery.isLoading) ||
    (wantMessages && messagesQuery.isLoading);

  return {
    users,
    posts,
    reels,
    liveStreams,
    hashtags,
    spaces,
    messages,
    isLoading,
    loadingByTab: {
      users: wantUsers && (usersQuery.isLoading || usersQuery.isFetching),
      posts: wantPosts && (postsQuery.isLoading || postsQuery.isFetching),
      reels: wantReels && (reelsQuery.isLoading || reelsQuery.isFetching),
      live: wantLive && (liveQuery.isLoading || liveQuery.isFetching),
      hashtags: wantHashtags && (hashtagsQuery.isLoading || hashtagsQuery.isFetching),
      spaces: wantSpaces && (spacesQuery.isLoading || spacesQuery.isFetching),
      messages: wantMessages && (messagesQuery.isLoading || messagesQuery.isFetching),
    },
  };
}
