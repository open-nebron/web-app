'use client';

import { useQuery } from '@tanstack/react-query';
import {
  adminApi,
  type AdminAnalyticsRangeOrPeriod,
} from '@/lib/admin-api';

function adminRangeKey(range: AdminAnalyticsRangeOrPeriod): string {
  if (typeof range === 'string') return range;
  return range.from && range.to ? `${range.from}:${range.to}` : range.period;
}

export function useAdminAnalyticsOverview(
  range: AdminAnalyticsRangeOrPeriod = '30d',
  compare: boolean = false
) {
  return useQuery({
    queryKey: ['admin-analytics', 'overview', adminRangeKey(range), compare],
    queryFn: () => adminApi.getAnalyticsOverview(range, { compare }),
    staleTime: 30_000,
  });
}

export function useAdminAnalyticsUsers(range: AdminAnalyticsRangeOrPeriod = '30d') {
  return useQuery({
    queryKey: ['admin-analytics', 'users', adminRangeKey(range)],
    queryFn: () => adminApi.getAnalyticsUsers(range),
    staleTime: 30_000,
  });
}

export function useAdminAnalyticsContent(range: AdminAnalyticsRangeOrPeriod = '30d') {
  return useQuery({
    queryKey: ['admin-analytics', 'content', adminRangeKey(range)],
    queryFn: () => adminApi.getAnalyticsContent(range),
    staleTime: 30_000,
  });
}

export function useAdminAnalyticsChat(range: AdminAnalyticsRangeOrPeriod = '30d') {
  return useQuery({
    queryKey: ['admin-analytics', 'chat', adminRangeKey(range)],
    queryFn: () => adminApi.getAnalyticsChat(range),
    staleTime: 30_000,
  });
}

export function useAdminAnalyticsModeration(range: AdminAnalyticsRangeOrPeriod = '30d') {
  return useQuery({
    queryKey: ['admin-analytics', 'moderation', adminRangeKey(range)],
    queryFn: () => adminApi.getAnalyticsModeration(range),
    staleTime: 30_000,
  });
}

export function useAdminAnalyticsFeatures(range: AdminAnalyticsRangeOrPeriod = '30d') {
  return useQuery({
    queryKey: ['admin-analytics', 'features', adminRangeKey(range)],
    queryFn: () => adminApi.getAnalyticsFeatures(range),
    staleTime: 30_000,
  });
}

export function useAdminAnalyticsGrowth(range: AdminAnalyticsRangeOrPeriod = '90d') {
  return useQuery({
    queryKey: ['admin-analytics', 'growth', adminRangeKey(range)],
    queryFn: () => adminApi.getAnalyticsGrowth(range),
    staleTime: 30_000,
  });
}

export function useAdminAnalyticsLive() {
  return useQuery({
    queryKey: ['admin-analytics', 'live'],
    queryFn: () => adminApi.getAnalyticsLive(),
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    staleTime: 10_000,
  });
}
