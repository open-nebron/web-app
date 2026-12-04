'use client';

import * as React from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { socialApi } from '@/lib/social-api';
import { toast } from '@/components/ui/use-toast';
import type {
  Post,
  RecommendationFeedItem,
  RecommendedUserItem,
  SimilarContentItem,
  UserSuggestionItem,
} from '@/lib/types';

export function mapRecommendationItemToPost(item: RecommendationFeedItem): Post {
  const content = item.content;
  return {
    id: content.id,
    contentType: item.contentType,
    body: content.body ?? content.caption ?? '',
    imageKey: content.imageKey ?? null,
    imageUrl: content.imageUrl ?? content.thumbnailUrl ?? null,
    blurhash: content.blurhash ?? null,
    videoUrl: content.videoUrl ?? null,
    duration: content.duration,
    mentions: content.mentions ?? [],
    hashtags: content.hashtags ?? [],
    likeCount: content.likeCount ?? 0,
    commentCount: content.commentCount ?? 0,
    saveCount: content.saveCount ?? 0,
    shareCount: content.shareCount ?? 0,
    likedByViewer: Boolean(content.likedByViewer ?? content.likedByMe),
    savedByViewer: Boolean(content.savedByViewer),
    createdAt: content.createdAt,
    updatedAt: content.updatedAt ?? null,
    author: content.author,
    recommendationReason: item.reason,
    reasonLabel: item.reasonLabel ?? null,
    scoreBreakdown: item.scoreBreakdown,
  };
}

interface FeedPageResult {
  data: Post[];
  hasMore: boolean;
  cursor: string | null;
  isColdStart: boolean;
  isFallback: boolean;
}

const FIVE_MIN_MS = 5 * 60 * 1000;

export function formatSuggestionReasonLabel(user: Partial<UserSuggestionItem> & Partial<RecommendedUserItem>): string | null {
  if (user.contextLabel) return user.contextLabel;
  if (user.reason === 'followed_by_friends') {
    if (typeof user.mutualFollowers === 'number' && user.mutualFollowers > 0) {
      return `Followed by ${user.mutualFollowers} mutual ${user.mutualFollowers === 1 ? 'follow' : 'follows'}`;
    }
    return 'Followed by friends';
  }
  if (user.reason === 'similar_interests') return 'Similar interests';
  if (user.reason === 'popular') return 'Popular now';
  return null;
}

export function useRecommendedFeed(limit: number = 20) {
  const fallbackToastShownRef = React.useRef(false);

  const query = useInfiniteQuery<FeedPageResult>({
    queryKey: ['recommendations', 'feed', limit],
    queryFn: async ({ pageParam }) => {
      try {
        const res = await socialApi.getRecommendedFeed(pageParam as string | undefined, limit);
        fallbackToastShownRef.current = false;
        const mappedPosts: Post[] = (res.data ?? []).map(mapRecommendationItemToPost);

        return {
          data: mappedPosts,
          hasMore: res.hasMore,
          cursor: res.cursor,
          isColdStart: Boolean(res.isColdStart),
          isFallback: false,
        };
      } catch {
        if (!fallbackToastShownRef.current) {
          fallbackToastShownRef.current = true;
          toast({
            title: 'Personalized feed temporarily unavailable, showing recent content',
          });
        }
        const fallback = await socialApi.getFeed({
          limit,
          before: pageParam as string | undefined,
        });
        return {
          data: fallback.data,
          hasMore: fallback.hasMore,
          cursor:
            fallback.hasMore && fallback.data.length > 0
              ? fallback.data[fallback.data.length - 1].createdAt
              : null,
          isColdStart: false,
          isFallback: true,
        };
      }
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => {
      if (!lastPage || !lastPage.hasMore || !lastPage.cursor) return undefined;
      return lastPage.cursor;
    },
    staleTime: FIVE_MIN_MS,
  });

  const posts = React.useMemo(() => {
    return query.data?.pages.flatMap((page) => page.data) ?? [];
  }, [query.data]);

  const isColdStart = Boolean(query.data?.pages[0]?.isColdStart);
  const isFallback = Boolean(query.data?.pages.some((p) => p.isFallback));

  return {
    ...query,
    posts,
    isColdStart,
    isFallback,
  };
}

export function useRecommendedUsers(limit: number = 10) {
  const query = useQuery<{ users: UserSuggestionItem[]; isFallback: boolean }>({
    queryKey: ['recommendations', 'users', limit],
    queryFn: async () => {
      try {
        const res = await socialApi.getRecommendedUsers(limit);
        return {
          users: (res.users ?? []).map((u) => ({
            userId: u.userId,
            username: u.username,
            name: u.name,
            avatarUrl: u.avatarUrl,
            verified: u.verified,
            followerCount: u.followerCount,
            reason: u.reason,
            mutualFollowers: u.mutualFollowers,
          })),
          isFallback: false,
        };
      } catch {
        const fallback = await socialApi.getSuggestions(limit);
        return { users: fallback, isFallback: true };
      }
    },
    staleTime: FIVE_MIN_MS,
  });

  return {
    ...query,
    data: query.data?.users,
    isFallback: Boolean(query.data?.isFallback),
  };
}

export function useSimilarContent(
  contentType: 'post' | 'reel',
  contentId: string,
  limit: number = 6
) {
  const query = useQuery<{ items: SimilarContentItem[]; isFallback: boolean }>({
    queryKey: ['recommendations', 'similar', contentType, contentId, limit],
    queryFn: async () => {
      if (!contentId) return { items: [], isFallback: false };
      try {
        const res = await socialApi.getSimilarContent(contentType, contentId, limit);
        return { items: res.data ?? [], isFallback: false };
      } catch {
        return { items: [], isFallback: true };
      }
    },
    enabled: Boolean(contentId),
    staleTime: FIVE_MIN_MS,
  });

  return {
    ...query,
    items: query.data?.items ?? [],
    isFallback: Boolean(query.data?.isFallback),
  };
}
