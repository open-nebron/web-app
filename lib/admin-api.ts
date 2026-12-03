import { apiFetch, apiFetchBlob } from './api';

export interface CreateReportRequest {
  targetType: 'user' | 'post' | 'comment' | 'message';
  targetId: string;
  reason:
    | 'spam'
    | 'harassment'
    | 'hate'
    | 'sexual'
    | 'violence'
    | 'self_harm'
    | 'impersonation'
    | 'other';
  details?: string;
}

export interface AdminStatsResponse {
  users: {
    total: number;
    activeToday: number;
    banned: number;
  };
  posts: {
    total: number;
    today: number;
  };
  reports: {
    pending: number;
    resolvedToday: number;
  };
  messages: {
    today: number;
  };
  calls: {
    today: number;
  };
}

export interface AdminReportItem {
  id: string;
  reporterId: string;
  targetType: 'user' | 'post' | 'comment' | 'message';
  targetId: string;
  targetOwnerId: string;
  reason: string;
  details: string | null;
  status: 'pending' | 'resolved' | 'dismissed';
  resolvedBy: string | null;
  resolvedAt: string | null;
  resolutionNote: string | null;
  createdAt: string;
  reporter: {
    userId: string;
    username: string;
    name: string | null;
    avatarUrl: string | null;
  };
  targetOwner: {
    userId: string;
    username: string;
    name: string | null;
    avatarUrl: string | null;
  };
  target: any;
}

export interface AdminReportsListResponse {
  reports: AdminReportItem[];
  nextCursor: string | null;
}

export interface AdminUserItem {
  userId: string;
  username: string;
  name: string | null;
  email: string;
  avatarUrl: string | null;
  isAdmin: boolean;
  isBanned: boolean;
  bannedAt: string | null;
  bannedReason: string | null;
  createdAt: string;
  reportCount: number;
}

export interface AdminUsersListResponse {
  users: AdminUserItem[];
  nextCursor: string | null;
}

export interface AdminUserDetailResponse {
  profile: {
    userId: string;
    username: string;
    name: string | null;
    email: string;
    bio: string | null;
    about: string | null;
    avatarUrl: string | null;
    bannerUrl: string | null;
    isAdmin: boolean;
    isBanned: boolean;
    bannedAt: string | null;
    bannedReason: string | null;
    followerCount: number;
    followingCount: number;
    postCount: number;
    createdAt: string;
  };
  reports: Array<{
    id: string;
    reporterId: string;
    targetType: string;
    targetId: string;
    reason: string;
    details?: string;
    status: string;
    createdAt: string;
  }>;
  actions: Array<{
    id: string;
    adminId: string;
    action: string;
    targetType: string;
    targetId: string;
    details?: Record<string, any>;
    createdAt: string;
  }>;
  recentPosts: Array<{
    id: string;
    body: string;
    imageUrl?: string | null;
    likeCount: number;
    commentCount: number;
    createdAt: string;
  }>;
}

export type AdminAnalyticsPeriod = '7d' | '30d' | '90d';

export interface AdminAnalyticsRangeInput {
  period: AdminAnalyticsPeriod;
  from?: string;
  to?: string;
}

export type AdminAnalyticsRangeOrPeriod = AdminAnalyticsPeriod | AdminAnalyticsRangeInput;

function buildAdminRangeQuery(
  range: AdminAnalyticsRangeOrPeriod = '30d',
  extras: Record<string, string | undefined> = {}
): string {
  const sp = new URLSearchParams();
  const r: AdminAnalyticsRangeInput =
    typeof range === 'string' ? { period: range } : range;
  sp.set('period', r.period ?? '30d');
  if (r.from && r.to) {
    sp.set('from', r.from);
    sp.set('to', r.to);
  }
  for (const [k, v] of Object.entries(extras)) {
    if (v) sp.set(k, v);
  }
  return sp.toString();
}

export interface AdminAnalyticsOverviewResponse {
  period: AdminAnalyticsPeriod;
  from?: string;
  to?: string;
  users: {
    total: number;
    new: number;
    active24h: number;
    active7d: number;
    active30d: number;
    banned: number;
    verified: number;
    growthRate: number;
  };
  content: {
    postsCreated: number;
    reelsCreated: number;
    storiesCreated: number;
    totalLikes: number;
    totalComments: number;
    totalShares: number;
    totalSaves: number;
    growthRate: { posts: number; reels: number; stories: number };
  };
  chat: {
    messagesSent: number;
    conversationsActive: number;
    callsMade: number;
    callMinutes: number;
    growthRate: { messages: number; calls: number };
  };
  moderation: {
    reportsCreated: number;
    reportsResolved: number;
    usersBanned: number;
    avgResolutionTimeHours: number;
    pendingBacklog: number;
  };
  timeline: Array<{
    date: string;
    users: { active: number; new: number };
    content: { posts: number; reels: number; stories: number };
    chat: { messages: number };
  }>;
  trend: { users: number; content: number; chat: number };
  comparison?: AdminAnalyticsOverviewResponse;
  deltas?: Record<string, number>;
}

export interface AdminAnalyticsUsersResponse {
  period: AdminAnalyticsPeriod;
  total: number;
  new: number;
  active: { d1: number; d7: number; d30: number };
  retention: { d1: number; d7: number; d30: number };
  cohorts: Array<{ signupWeek: string; totalUsers: number; retainedAfter30d: number }>;
  demographics: {
    ageDistribution: Array<{ bucket: string; count: number }>;
    verifiedCount: number;
    privateCount: number;
  };
  growth: Array<{ date: string; total: number; new: number }>;
}

export interface AdminAnalyticsContentResponse {
  period: AdminAnalyticsPeriod;
  posts: {
    created: number;
    impressions: number;
    reach: number;
    likes: number;
    comments: number;
    shares: number;
    avgEngagementRate: number;
  };
  reels: {
    created: number;
    views: number;
    uniqueViews: number;
    avgWatchSeconds: number;
    completionRate: number;
    likes: number;
    comments: number;
    shares: number;
  };
  stories: {
    created: number;
    views: number;
    uniqueViewers: number;
    completionRate: number;
    replies: number;
  };
  topContent: Array<{
    contentType: 'post' | 'reel' | 'story';
    contentId: string;
    authorId: string;
    preview: string;
    metrics: {
      impressions: number;
      reach: number;
      views: number;
      likes: number;
      comments: number;
      shares: number;
      saves: number;
      engagementScore: number;
    };
  }>;
  engagement: {
    totalEngagements: number;
    byType: {
      like: number;
      comment: number;
      reaction: number;
      share: number;
      save: number;
      viewLong: number;
    };
  };
}

export interface AdminAnalyticsChatResponse {
  period: AdminAnalyticsPeriod;
  totalMessages: number;
  totalConversations: number;
  avgMessagesPerConversation: number;
  daily: Array<{ date: string; messages: number; activeConversations: number }>;
  groups: { totalGroups: number; activeGroups: number };
  calls: {
    total: number;
    avgDurationSeconds: number;
    totalMinutes: number;
    byType: { audio: number; video: number };
    durationHistogram: Array<{ bucket: string; count: number }>;
  };
}

export interface AdminAnalyticsModerationResponse {
  period: AdminAnalyticsPeriod;
  reports: {
    created: number;
    resolved: number;
    dismissed: number;
    pending: number;
    avgResolutionTimeHours: number;
  };
  byType: Record<'user' | 'post' | 'comment' | 'message', number>;
  byReason: Record<string, number>;
  actions: {
    deleted_posts: number;
    deleted_comments: number;
    deleted_messages: number;
    users_banned: number;
    users_warned: number;
  };
  topAdmins: Array<{ adminId: string; username: string; actionsTaken: number }>;
  resolutionTimeHistogram: Array<{ bucket: string; count: number }>;
}

export interface AdminAnalyticsFeaturesResponse {
  period: AdminAnalyticsPeriod;
  totalUsers: number;
  stories: { users: number; adoptionRate: number; totalCreated: number };
  reels: { users: number; adoptionRate: number; totalCreated: number };
  spaces: { spaces: number; activeSpaces: number; members: number; adoptionRate: number };
  calls: { users: number; adoptionRate: number };
  comments: { users: number; adoptionRate: number };
  reactions: { users: number; adoptionRate: number };
  adoptionSeries: Array<{
    date: string;
    stories: number;
    reels: number;
    comments: number;
    reactions: number;
  }>;
}

export interface AdminAnalyticsGrowthResponse {
  period: AdminAnalyticsPeriod;
  daily: Array<{ date: string; new: number; total: number; churn: number }>;
  signupSources: Array<{ source: string; count: number }>;
  retentionCohorts: Array<{
    week: string;
    cohortSize: number;
    d1: number;
    d7: number;
    d30: number;
  }>;
  viralCoefficient: number;
  projectedGrowth: { '30d': number; '60d': number; '90d': number };
}

export interface AdminAnalyticsLiveResponse {
  onlineUsers: number;
  activeConversations: number;
  activeCalls: number;
  messagesLastMinute: number;
  signupsLastHour: number;
  liveStreams?: {
    streamsToday: number;
    streamsThisWeek: number;
    activeStreamsNow: number;
    avgDurationSeconds: number;
    totalWatchHours: number;
    topCategories: Array<{ category: string; count: number }>;
  };
  timestamp: string;
}

export const adminApi = {
  async createReport(data: CreateReportRequest): Promise<{ reportId: string; status: string }> {
    return apiFetch<{ reportId: string; status: string }>('/api/core/reports', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },

  async getStats(): Promise<AdminStatsResponse> {
    return apiFetch<AdminStatsResponse>('/api/core/admin/stats');
  },

  async getReports(params: {
    status?: string;
    targetType?: string;
    limit?: number;
    before?: string;
  } = {}): Promise<AdminReportsListResponse> {
    const sp = new URLSearchParams();
    if (params.status && params.status !== 'all') sp.set('status', params.status);
    if (params.targetType && params.targetType !== 'all') sp.set('targetType', params.targetType);
    if (params.limit) sp.set('limit', String(params.limit));
    if (params.before) sp.set('before', params.before);

    const query = sp.toString() ? `?${sp.toString()}` : '';
    return apiFetch<AdminReportsListResponse>(`/api/core/admin/reports${query}`);
  },

  async getReportById(id: string): Promise<{ report: AdminReportItem }> {
    return apiFetch<{ report: AdminReportItem }>(`/api/core/admin/reports/${id}`);
  },

  async resolveReport(
    id: string,
    action: string,
    note?: string
  ): Promise<{ report: AdminReportItem }> {
    return apiFetch<{ report: AdminReportItem }>(`/api/core/admin/reports/${id}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ action, note }),
    });
  },

  async getUsers(params: {
    q?: string;
    limit?: number;
    before?: string;
  } = {}): Promise<AdminUsersListResponse> {
    const sp = new URLSearchParams();
    if (params.q) sp.set('q', params.q);
    if (params.limit) sp.set('limit', String(params.limit));
    if (params.before) sp.set('before', params.before);

    const query = sp.toString() ? `?${sp.toString()}` : '';
    return apiFetch<AdminUsersListResponse>(`/api/core/admin/users${query}`);
  },

  async getUserDetail(userId: string): Promise<AdminUserDetailResponse> {
    return apiFetch<AdminUserDetailResponse>(`/api/core/admin/users/${userId}`);
  },

  async banUser(userId: string, reason: string): Promise<{ success: boolean }> {
    return apiFetch<{ success: boolean }>(`/api/core/admin/users/${userId}/ban`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  async unbanUser(userId: string): Promise<{ success: boolean }> {
    return apiFetch<{ success: boolean }>(`/api/core/admin/users/${userId}/unban`, {
      method: 'POST',
    });
  },

  async promoteUser(userId: string): Promise<{ success: boolean }> {
    return apiFetch<{ success: boolean }>(`/api/core/admin/users/${userId}/promote`, {
      method: 'POST',
    });
  },

  async demoteUser(userId: string): Promise<{ success: boolean }> {
    return apiFetch<{ success: boolean }>(`/api/core/admin/users/${userId}/demote`, {
      method: 'POST',
    });
  },

  async deletePost(postId: string): Promise<{ success: boolean }> {
    return apiFetch<{ success: boolean }>(`/api/core/admin/posts/${postId}`, {
      method: 'DELETE',
    });
  },

  async deleteMessage(conversationId: string, messageId: string): Promise<{ success: boolean }> {
    return apiFetch<{ success: boolean }>(
      `/api/core/admin/messages/${conversationId}/${messageId}`,
      {
        method: 'DELETE',
      }
    );
  },

  async getAnalyticsOverview(
    range: AdminAnalyticsRangeOrPeriod = '30d',
    options: { compare?: boolean } = {}
  ): Promise<AdminAnalyticsOverviewResponse> {
    const q = buildAdminRangeQuery(range, { compare: options.compare ? 'true' : undefined });
    return apiFetch<AdminAnalyticsOverviewResponse>(
      `/api/core/admin/analytics/overview?${q}`
    );
  },

  async getAnalyticsUsers(
    range: AdminAnalyticsRangeOrPeriod = '30d'
  ): Promise<AdminAnalyticsUsersResponse> {
    const q = buildAdminRangeQuery(range);
    return apiFetch<AdminAnalyticsUsersResponse>(
      `/api/core/admin/analytics/users?${q}`
    );
  },

  async getAnalyticsContent(
    range: AdminAnalyticsRangeOrPeriod = '30d'
  ): Promise<AdminAnalyticsContentResponse> {
    const q = buildAdminRangeQuery(range);
    return apiFetch<AdminAnalyticsContentResponse>(
      `/api/core/admin/analytics/content?${q}`
    );
  },

  async getAnalyticsChat(
    range: AdminAnalyticsRangeOrPeriod = '30d'
  ): Promise<AdminAnalyticsChatResponse> {
    const q = buildAdminRangeQuery(range);
    return apiFetch<AdminAnalyticsChatResponse>(
      `/api/core/admin/analytics/chat?${q}`
    );
  },

  async getAnalyticsModeration(
    range: AdminAnalyticsRangeOrPeriod = '30d'
  ): Promise<AdminAnalyticsModerationResponse> {
    const q = buildAdminRangeQuery(range);
    return apiFetch<AdminAnalyticsModerationResponse>(
      `/api/core/admin/analytics/moderation?${q}`
    );
  },

  async getAnalyticsFeatures(
    range: AdminAnalyticsRangeOrPeriod = '30d'
  ): Promise<AdminAnalyticsFeaturesResponse> {
    const q = buildAdminRangeQuery(range);
    return apiFetch<AdminAnalyticsFeaturesResponse>(
      `/api/core/admin/analytics/features?${q}`
    );
  },

  async getAnalyticsGrowth(
    range: AdminAnalyticsRangeOrPeriod = '90d'
  ): Promise<AdminAnalyticsGrowthResponse> {
    const q = buildAdminRangeQuery(range);
    return apiFetch<AdminAnalyticsGrowthResponse>(
      `/api/core/admin/analytics/growth?${q}`
    );
  },

  async getAnalyticsLive(): Promise<AdminAnalyticsLiveResponse> {
    return apiFetch<AdminAnalyticsLiveResponse>('/api/core/admin/analytics/live');
  },

  async downloadPlatformCsv(
    range: AdminAnalyticsRangeOrPeriod = '30d'
  ): Promise<{ blob: Blob; filename: string | null }> {
    const q = buildAdminRangeQuery(range);
    return apiFetchBlob(`/api/core/admin/analytics/export/csv?${q}`);
  },

  async downloadBulkExport(input: {
    type: 'users' | 'content' | 'moderation';
    period?: AdminAnalyticsPeriod;
    from?: string;
    to?: string;
    format?: 'csv';
  }): Promise<{ blob: Blob; filename: string | null }> {
    return apiFetchBlob('/api/core/admin/analytics/export/bulk', {
      method: 'POST',
      body: JSON.stringify({
        type: input.type,
        period: input.period ?? '30d',
        ...(input.from && input.to ? { from: input.from, to: input.to } : {}),
        format: input.format ?? 'csv',
      }),
    });
  },
};
