'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  analyticsApi,
  type AnalyticsRangeOrPeriod,
  type CreateReportSchedulePayload,
  type UpdateReportSchedulePayload,
} from '@/lib/analytics-api';
import { storiesApi } from '@/lib/stories-api';
import type { AnalyticsContentType, AnalyticsDateRange, CompareAgainst } from '@/lib/types';

function rangeKey(range: AnalyticsRangeOrPeriod): string {
  if (typeof range === 'string') return range;
  return range.from && range.to ? `${range.from}:${range.to}` : range.period;
}

function unwrapRange(range: AnalyticsRangeOrPeriod): AnalyticsDateRange {
  return typeof range === 'string' ? { period: range } : range;
}

export function useAnalyticsOverview(
  range: AnalyticsRangeOrPeriod = '30d',
  compare: boolean = false
) {
  return useQuery({
    queryKey: ['analytics', 'overview', rangeKey(range), compare],
    queryFn: () => analyticsApi.getOverview(range, { compare }),
    staleTime: 30_000,
  });
}

export function usePostAnalyticsList(
  range: AnalyticsRangeOrPeriod = '30d',
  limit: number = 50
) {
  const r = unwrapRange(range);
  return useQuery({
    queryKey: ['analytics', 'posts', rangeKey(range), limit],
    queryFn: () => analyticsApi.getPostsAnalytics({ ...r, limit }),
    staleTime: 30_000,
  });
}

export function useReelAnalyticsList(
  range: AnalyticsRangeOrPeriod = '30d',
  limit: number = 50
) {
  const r = unwrapRange(range);
  return useQuery({
    queryKey: ['analytics', 'reels', rangeKey(range), limit],
    queryFn: () => analyticsApi.getReelsAnalytics({ ...r, limit }),
    staleTime: 30_000,
  });
}

export function useStoryAnalyticsList(
  range: AnalyticsRangeOrPeriod = '30d',
  limit: number = 50
) {
  const r = unwrapRange(range);
  return useQuery({
    queryKey: ['analytics', 'stories', rangeKey(range), limit],
    queryFn: () => analyticsApi.getStoriesAnalytics({ ...r, limit }),
    staleTime: 30_000,
  });
}

export function useContentDeepDive(
  contentType: AnalyticsContentType,
  contentId: string,
  range: AnalyticsRangeOrPeriod = '30d'
) {
  return useQuery({
    queryKey: ['analytics', 'content', contentType, contentId, rangeKey(range)],
    queryFn: () => analyticsApi.getContentDeepDive(contentType, contentId, range),
    enabled: Boolean(contentId),
    staleTime: 30_000,
  });
}

export function useContentDepth(
  contentType: AnalyticsContentType,
  contentId: string,
  enabled: boolean = true
) {
  return useQuery({
    queryKey: ['analytics', 'content-depth', contentType, contentId],
    queryFn: () => analyticsApi.getContentDepth(contentType, contentId),
    enabled: enabled && Boolean(contentId),
    staleTime: 30_000,
  });
}

export function useAudienceAnalytics(range: AnalyticsRangeOrPeriod = '30d') {
  return useQuery({
    queryKey: ['analytics', 'audience', rangeKey(range)],
    queryFn: () => analyticsApi.getAudienceAnalytics(range),
    staleTime: 30_000,
  });
}

export function useStoryAnalyticsViewers(storyId: string, enabled: boolean = true) {
  return useQuery({
    queryKey: ['analytics', 'story-viewers', storyId],
    queryFn: () => storiesApi.getStoryViewers(storyId),
    enabled: enabled && Boolean(storyId),
    staleTime: 30_000,
  });
}

export function useAnalyticsCurve(
  contentType: AnalyticsContentType,
  contentId: string,
  enabled: boolean = true
) {
  return useQuery({
    queryKey: ['analytics', 'curve', contentType, contentId],
    queryFn: () => analyticsApi.getContentCurve(contentType, contentId),
    enabled: enabled && Boolean(contentId),
    staleTime: 30_000,
  });
}

export function useAnalyticsTraffic(
  contentType: AnalyticsContentType,
  contentId: string,
  enabled: boolean = true
) {
  return useQuery({
    queryKey: ['analytics', 'traffic', contentType, contentId],
    queryFn: () => analyticsApi.getContentTraffic(contentType, contentId),
    enabled: enabled && Boolean(contentId),
    staleTime: 30_000,
  });
}

export function useAnalyticsCompare(
  contentType: AnalyticsContentType,
  contentId: string,
  against: CompareAgainst = 'previous_post',
  enabled: boolean = true
) {
  return useQuery({
    queryKey: ['analytics', 'compare', contentType, contentId, against],
    queryFn: () => analyticsApi.getCohortComparison(contentType, contentId, against),
    enabled: enabled && Boolean(contentId),
    staleTime: 30_000,
  });
}

export function useAnalyticsSpeed(
  contentType: AnalyticsContentType,
  contentId: string,
  enabled: boolean = true
) {
  return useQuery({
    queryKey: ['analytics', 'speed', contentType, contentId],
    queryFn: () => analyticsApi.getContentSpeed(contentType, contentId),
    enabled: enabled && Boolean(contentId),
    staleTime: 30_000,
  });
}

export function useAnalyticsDecay(
  contentType: AnalyticsContentType,
  contentId: string,
  enabled: boolean = true
) {
  return useQuery({
    queryKey: ['analytics', 'decay', contentType, contentId],
    queryFn: () => analyticsApi.getContentDecay(contentType, contentId),
    enabled: enabled && Boolean(contentId),
    staleTime: 30_000,
  });
}

export function useAnalyticsHashtags(
  range: AnalyticsRangeOrPeriod = '30d',
  limit: number = 20
) {
  return useQuery({
    queryKey: ['analytics', 'hashtags', rangeKey(range), limit],
    queryFn: () => analyticsApi.getHashtagsAnalytics(range, limit),
    staleTime: 30_000,
  });
}

export function useAnalyticsBestTime(
  contentType?: AnalyticsContentType,
  range: AnalyticsRangeOrPeriod = '30d'
) {
  return useQuery({
    queryKey: ['analytics', 'best-time', contentType ?? 'all', rangeKey(range)],
    queryFn: () => analyticsApi.getBestTime(contentType, range),
    staleTime: 30_000,
  });
}

export function useAnalyticsAudienceGrowth(
  range: AnalyticsRangeOrPeriod = '30d',
  enabled: boolean = true
) {
  return useQuery({
    queryKey: ['analytics', 'audience-growth', rangeKey(range)],
    queryFn: () => analyticsApi.getAudienceGrowth(range),
    enabled,
    staleTime: 30_000,
  });
}

export function useAnalyticsAudienceActivity(
  range: AnalyticsRangeOrPeriod = '30d',
  enabled: boolean = true
) {
  return useQuery({
    queryKey: ['analytics', 'audience-activity', rangeKey(range)],
    queryFn: () => analyticsApi.getAudienceActivity(range),
    enabled,
    staleTime: 30_000,
  });
}

export function useAnalyticsAudienceSources(
  range: AnalyticsRangeOrPeriod = '30d',
  enabled: boolean = true
) {
  return useQuery({
    queryKey: ['analytics', 'audience-sources', rangeKey(range)],
    queryFn: () => analyticsApi.getAudienceSources(range),
    enabled,
    staleTime: 30_000,
  });
}

export function useCrossContentCompare(
  contentType: AnalyticsContentType,
  contentIds: string[],
  enabled: boolean = true
) {
  const joined = contentIds.join(',');
  return useQuery({
    queryKey: ['analytics', 'cross-compare', contentType, joined],
    queryFn: () => analyticsApi.getCrossContentCompare(contentType, contentIds),
    enabled: enabled && contentIds.length >= 1,
    staleTime: 30_000,
  });
}

export function useReportSchedules(enabled: boolean = true) {
  return useQuery({
    queryKey: ['analytics', 'report-schedules'],
    queryFn: () => analyticsApi.getReportSchedules(),
    enabled,
    staleTime: 30_000,
  });
}

export function useCreateReportSchedule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateReportSchedulePayload) => analyticsApi.createReportSchedule(payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['analytics', 'report-schedules'] });
    },
  });
}

export function useUpdateReportSchedule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateReportSchedulePayload }) =>
      analyticsApi.updateReportSchedule(id, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['analytics', 'report-schedules'] });
    },
  });
}

export function useDeleteReportSchedule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => analyticsApi.deleteReportSchedule(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['analytics', 'report-schedules'] });
    },
  });
}
