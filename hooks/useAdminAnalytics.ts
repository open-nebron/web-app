'use client';

import { useQuery } from '@tanstack/react-query';
import { adminApi, type AdminAnalyticsPeriod } from '@/lib/admin-api';

export function useAdminAnalyticsOverview(period: AdminAnalyticsPeriod = '30d') {
  return useQuery({
    queryKey: ['admin-analytics', 'overview', period],
    queryFn: () => adminApi.getAnalyticsOverview(period),
    staleTime: 30_000,
  });
}

export function useAdminAnalyticsUsers(period: AdminAnalyticsPeriod = '30d') {
  return useQuery({
    queryKey: ['admin-analytics', 'users', period],
    queryFn: () => adminApi.getAnalyticsUsers(period),
    staleTime: 30_000,
  });
}

export function useAdminAnalyticsContent(period: AdminAnalyticsPeriod = '30d') {
  return useQuery({
    queryKey: ['admin-analytics', 'content', period],
    queryFn: () => adminApi.getAnalyticsContent(period),
    staleTime: 30_000,
  });
}

export function useAdminAnalyticsChat(period: AdminAnalyticsPeriod = '30d') {
  return useQuery({
    queryKey: ['admin-analytics', 'chat', period],
    queryFn: () => adminApi.getAnalyticsChat(period),
    staleTime: 30_000,
  });
}

export function useAdminAnalyticsModeration(period: AdminAnalyticsPeriod = '30d') {
  return useQuery({
    queryKey: ['admin-analytics', 'moderation', period],
    queryFn: () => adminApi.getAnalyticsModeration(period),
    staleTime: 30_000,
  });
}

export function useAdminAnalyticsFeatures(period: AdminAnalyticsPeriod = '30d') {
  return useQuery({
    queryKey: ['admin-analytics', 'features', period],
    queryFn: () => adminApi.getAnalyticsFeatures(period),
    staleTime: 30_000,
  });
}

export function useAdminAnalyticsGrowth(period: AdminAnalyticsPeriod = '90d') {
  return useQuery({
    queryKey: ['admin-analytics', 'growth', period],
    queryFn: () => adminApi.getAnalyticsGrowth(period),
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
