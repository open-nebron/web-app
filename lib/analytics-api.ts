import { apiFetch, apiFetchBlob } from './api';
import type {
  AnalyticsContentType,
  AnalyticsDateRange,
  AnalyticsOverviewResponse,
  AnalyticsPeriod,
  AnalyticsSource,
  AudienceActivityResponse,
  AudienceAnalyticsResponse,
  AudienceGrowthResponse,
  AudienceSourcesResponse,
  BestTimeResponse,
  CohortComparisonResponse,
  CompareAgainst,
  ContentAnalyticsDeepDiveResponse,
  ContentCurveResponse,
  ContentDecayResponse,
  ContentEngagementDepthResponse,
  ContentSpeedResponse,
  ContentTrafficResponse,
  CrossContentCompareResponse,
  HashtagPerformanceItem,
  PostAnalyticsRow,
  ReelAnalyticsRow,
  ReportScheduleDayOfWeek,
  ReportScheduleItem,
  StoryAnalyticsRow,
} from './types';

export interface ImpressionPayload {
  contentType: AnalyticsContentType;
  contentId: string;
  source: AnalyticsSource;
}

export interface ViewStartPayload {
  contentType: 'reel' | 'story';
  contentId: string;
  source?: string;
  sessionId?: string;
  totalSeconds?: number;
  replayed?: boolean;
}

export interface ViewHeartbeatPayload {
  viewId: string;
  watchedSeconds: number;
  currentPosition?: number;
  tapsForward?: number;
  tapsBack?: number;
}

export interface ViewEndPayload {
  viewId: string;
  watchedSeconds: number;
  completed: boolean;
  tapsForward?: number;
  tapsBack?: number;
  exited?: boolean;
  replayed?: boolean;
}

export type AnalyticsRangeOrPeriod = AnalyticsPeriod | AnalyticsDateRange;

export interface AnalyticsListParams {
  period?: AnalyticsPeriod;
  from?: string;
  to?: string;
  limit?: number;
  before?: string;
}

export interface CreateReportSchedulePayload {
  scheduleType: 'weekly' | 'monthly';
  dayOfWeek?: ReportScheduleDayOfWeek;
  dayOfMonth?: number;
  timeOfDay: string;
  timezone: string;
  email: string;
  active?: boolean;
}

export interface UpdateReportSchedulePayload {
  scheduleType?: 'weekly' | 'monthly';
  dayOfWeek?: ReportScheduleDayOfWeek;
  dayOfMonth?: number;
  timeOfDay?: string;
  timezone?: string;
  email?: string;
  active?: boolean;
}

export interface VerifyPrintTokenResponse {
  valid: boolean;
  user: { userId: string; username: string; name: string | null };
  range: { period: AnalyticsPeriod; from: string | null; to: string | null };
  overview: AnalyticsOverviewResponse;
  posts: PostAnalyticsRow[];
  reels: ReelAnalyticsRow[];
  stories: StoryAnalyticsRow[];
  hashtags: HashtagPerformanceItem[];
}

function buildRangeQuery(
  rangeOrPeriod: AnalyticsRangeOrPeriod = '30d',
  extras: Record<string, string | number | boolean | undefined> = {}
): string {
  const sp = new URLSearchParams();
  const r: AnalyticsDateRange =
    typeof rangeOrPeriod === 'string' ? { period: rangeOrPeriod } : rangeOrPeriod;

  sp.set('period', r.period ?? '30d');
  if (r.from && r.to) {
    sp.set('from', r.from);
    sp.set('to', r.to);
  }
  for (const [k, v] of Object.entries(extras)) {
    if (v !== undefined && v !== '' && v !== false) {
      sp.set(k, String(v));
    }
  }
  return sp.toString();
}

export const analyticsApi = {
  async recordImpression(payload: ImpressionPayload): Promise<void> {
    return apiFetch<void>('/api/core/analytics/impression', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async startView(payload: ViewStartPayload): Promise<{ viewId: string }> {
    return apiFetch<{ viewId: string }>('/api/core/analytics/view-start', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async heartbeatView(payload: ViewHeartbeatPayload): Promise<void> {
    return apiFetch<void>('/api/core/analytics/view-heartbeat', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async endView(payload: ViewEndPayload): Promise<void> {
    return apiFetch<void>('/api/core/analytics/view-end', {
      method: 'POST',
      body: JSON.stringify(payload),
      keepalive: true,
    });
  },

  async recordProfileVisit(visitedUserId: string): Promise<void> {
    return apiFetch<void>('/api/core/analytics/profile-visit', {
      method: 'POST',
      body: JSON.stringify({ visitedUserId }),
    });
  },

  async getOverview(
    range: AnalyticsRangeOrPeriod = '30d',
    options: { compare?: boolean } = {}
  ): Promise<AnalyticsOverviewResponse> {
    const q = buildRangeQuery(range, { compare: options.compare ? 'true' : undefined });
    return apiFetch<AnalyticsOverviewResponse>(`/api/core/analytics/me/overview?${q}`);
  },

  async getPostsAnalytics(params: AnalyticsListParams = {}): Promise<PostAnalyticsRow[]> {
    const q = buildRangeQuery(
      { period: params.period ?? '30d', from: params.from, to: params.to },
      { limit: params.limit, before: params.before }
    );
    return apiFetch<PostAnalyticsRow[]>(`/api/core/analytics/me/posts?${q}`);
  },

  async getReelsAnalytics(params: AnalyticsListParams = {}): Promise<ReelAnalyticsRow[]> {
    const q = buildRangeQuery(
      { period: params.period ?? '30d', from: params.from, to: params.to },
      { limit: params.limit, before: params.before }
    );
    return apiFetch<ReelAnalyticsRow[]>(`/api/core/analytics/me/reels?${q}`);
  },

  async getStoriesAnalytics(params: AnalyticsListParams = {}): Promise<StoryAnalyticsRow[]> {
    const q = buildRangeQuery(
      { period: params.period ?? '30d', from: params.from, to: params.to },
      { limit: params.limit, before: params.before }
    );
    return apiFetch<StoryAnalyticsRow[]>(`/api/core/analytics/me/stories?${q}`);
  },

  async getContentDeepDive(
    contentType: AnalyticsContentType,
    contentId: string,
    range: AnalyticsRangeOrPeriod = '30d'
  ): Promise<ContentAnalyticsDeepDiveResponse> {
    const q = buildRangeQuery(range);
    return apiFetch<ContentAnalyticsDeepDiveResponse>(
      `/api/core/analytics/me/content/${contentType}/${contentId}?${q}`
    );
  },

  async getContentDepth(
    contentType: AnalyticsContentType,
    contentId: string
  ): Promise<ContentEngagementDepthResponse> {
    return apiFetch<ContentEngagementDepthResponse>(
      `/api/core/analytics/me/content/${contentType}/${contentId}/depth`
    );
  },

  async getAudienceAnalytics(range: AnalyticsRangeOrPeriod = '30d'): Promise<AudienceAnalyticsResponse> {
    const q = buildRangeQuery(range);
    return apiFetch<AudienceAnalyticsResponse>(`/api/core/analytics/me/audience?${q}`);
  },

  async getContentCurve(
    contentType: AnalyticsContentType,
    contentId: string
  ): Promise<ContentCurveResponse> {
    return apiFetch<ContentCurveResponse>(
      `/api/core/analytics/me/content/${contentType}/${contentId}/curve`
    );
  },

  async getContentTraffic(
    contentType: AnalyticsContentType,
    contentId: string
  ): Promise<ContentTrafficResponse> {
    return apiFetch<ContentTrafficResponse>(
      `/api/core/analytics/me/content/${contentType}/${contentId}/traffic`
    );
  },

  async getCohortComparison(
    contentType: AnalyticsContentType,
    contentId: string,
    against: CompareAgainst = 'previous_post'
  ): Promise<CohortComparisonResponse> {
    return apiFetch<CohortComparisonResponse>(
      `/api/core/analytics/me/content/${contentType}/${contentId}/compare?against=${against}`
    );
  },

  async getContentSpeed(
    contentType: AnalyticsContentType,
    contentId: string
  ): Promise<ContentSpeedResponse> {
    return apiFetch<ContentSpeedResponse>(
      `/api/core/analytics/me/content/${contentType}/${contentId}/speed`
    );
  },

  async getContentDecay(
    contentType: AnalyticsContentType,
    contentId: string
  ): Promise<ContentDecayResponse> {
    return apiFetch<ContentDecayResponse>(
      `/api/core/analytics/me/content/${contentType}/${contentId}/decay`
    );
  },

  async getHashtagsAnalytics(
    range: AnalyticsRangeOrPeriod = '30d',
    limit: number = 20
  ): Promise<{ hashtags: HashtagPerformanceItem[] }> {
    const q = buildRangeQuery(range, { limit });
    return apiFetch<{ hashtags: HashtagPerformanceItem[] }>(
      `/api/core/analytics/me/hashtags?${q}`
    );
  },

  async getBestTime(
    contentType?: AnalyticsContentType,
    range: AnalyticsRangeOrPeriod = '30d'
  ): Promise<BestTimeResponse> {
    const q = buildRangeQuery(range, { contentType });
    return apiFetch<BestTimeResponse>(`/api/core/analytics/me/best-time?${q}`);
  },

  async getAudienceActivity(range: AnalyticsRangeOrPeriod = '30d'): Promise<AudienceActivityResponse> {
    const q = buildRangeQuery(range);
    return apiFetch<AudienceActivityResponse>(`/api/core/analytics/me/audience/activity?${q}`);
  },

  async getAudienceGrowth(range: AnalyticsRangeOrPeriod = '30d'): Promise<AudienceGrowthResponse> {
    const q = buildRangeQuery(range);
    return apiFetch<AudienceGrowthResponse>(`/api/core/analytics/me/audience/growth?${q}`);
  },

  async getAudienceSources(range: AnalyticsRangeOrPeriod = '30d'): Promise<AudienceSourcesResponse> {
    const q = buildRangeQuery(range);
    return apiFetch<AudienceSourcesResponse>(`/api/core/analytics/me/audience/sources?${q}`);
  },

  async getCrossContentCompare(
    contentType: AnalyticsContentType,
    contentIds: string[]
  ): Promise<CrossContentCompareResponse> {
    const sp = new URLSearchParams({
      contentType,
      contentIds: contentIds.join(','),
    });
    return apiFetch<CrossContentCompareResponse>(`/api/core/analytics/me/compare?${sp.toString()}`);
  },

  async downloadCsv(
    range: AnalyticsRangeOrPeriod = '30d',
    types?: Array<'posts' | 'reels' | 'stories'>
  ): Promise<{ blob: Blob; filename: string | null }> {
    const q = buildRangeQuery(range, {
      types: types && types.length > 0 ? types.join(',') : undefined,
    });
    return apiFetchBlob(`/api/core/analytics/me/export/csv?${q}`);
  },

  async downloadPdf(
    range: AnalyticsRangeOrPeriod = '30d'
  ): Promise<{ blob: Blob; filename: string | null }> {
    const q = buildRangeQuery(range);
    return apiFetchBlob(`/api/core/analytics/me/export/pdf?${q}`);
  },

  async createPrintToken(
    range: AnalyticsRangeOrPeriod = '30d'
  ): Promise<{ token: string; expiresInSeconds: number; printPath: string }> {
    const r: AnalyticsDateRange = typeof range === 'string' ? { period: range } : range;
    return apiFetch<{ token: string; expiresInSeconds: number; printPath: string }>(
      '/api/core/analytics/me/export/print-token',
      {
        method: 'POST',
        body: JSON.stringify({
          period: r.period ?? '30d',
          ...(r.from && r.to ? { from: r.from, to: r.to } : {}),
        }),
      }
    );
  },

  async verifyPrintToken(token: string): Promise<VerifyPrintTokenResponse> {
    return apiFetch<VerifyPrintTokenResponse>(
      `/api/core/analytics/verify-token?token=${encodeURIComponent(token)}`
    );
  },

  async getReportSchedules(): Promise<{ schedules: ReportScheduleItem[] }> {
    return apiFetch<{ schedules: ReportScheduleItem[] }>(
      '/api/core/analytics/me/reports/schedules'
    );
  },

  async createReportSchedule(
    payload: CreateReportSchedulePayload
  ): Promise<{ schedule: ReportScheduleItem }> {
    return apiFetch<{ schedule: ReportScheduleItem }>(
      '/api/core/analytics/me/reports/schedules',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  async updateReportSchedule(
    id: string,
    payload: UpdateReportSchedulePayload
  ): Promise<{ schedule: ReportScheduleItem }> {
    return apiFetch<{ schedule: ReportScheduleItem }>(
      `/api/core/analytics/me/reports/schedules/${id}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    );
  },

  async deleteReportSchedule(id: string): Promise<{ deleted: boolean }> {
    return apiFetch<{ deleted: boolean }>(
      `/api/core/analytics/me/reports/schedules/${id}`,
      {
        method: 'DELETE',
      }
    );
  },

  async downloadSchedulePreview(
    id: string
  ): Promise<{ blob: Blob; filename: string | null }> {
    return apiFetchBlob(`/api/core/analytics/me/reports/schedules/${id}/preview`);
  },

  async getLiveAnalytics(range: AnalyticsRangeOrPeriod = '30d'): Promise<CreatorLiveAnalyticsResponse> {
    const q = buildRangeQuery(range);
    return apiFetch<CreatorLiveAnalyticsResponse>(`/api/core/analytics/me/live?${q}`);
  },
};

export interface CreatorLiveStreamAnalyticsItem {
  id: string;
  title: string;
  category: string;
  status: string;
  startedAt: string | null;
  endedAt: string | null;
  durationSeconds: number;
  peakViewerCount: number;
  avgViewerCount: number;
  uniqueViewersCount: number;
  totalWatchSeconds: number;
  chatMessagesCount: number;
  heartsCount: number;
  newFollowersCount: number;
}

export interface CreatorLiveAnalyticsResponse {
  period: string;
  streams: CreatorLiveStreamAnalyticsItem[];
  summary: {
    totalStreams: number;
    totalWatchSeconds: number;
    peakViewersAllTime: number;
    totalHearts: number;
    totalChatMessages: number;
    bestStreamThisMonth: { id: string; title: string; peakViewerCount: number } | null;
  };
  timeline: Array<{
    streamId: string;
    dateLabel: string;
    peakViewers: number;
    avgViewers: number;
    watchMinutes: number;
  }>;
}
