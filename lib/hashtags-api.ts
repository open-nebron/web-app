import { apiFetch } from './api';
import type { Post } from './types';

export interface HashtagSummaryResponse {
  tag: string;
  postCount: number;
  followerCount: number;
  followedByViewer: boolean;
  banned: boolean;
  reason?: string;
  message?: string;
}

export interface FollowedHashtagItem {
  tag: string;
  followerCount: number;
  followedAt: string;
  banned: boolean;
}

export interface BannedHashtagItem {
  tag: string;
  reason: string;
  bannedBy: string;
  bannedAt: string;
  affectedContentCount: number;
}

export interface ModerationQueueItem {
  id: string;
  type: 'post' | 'comment' | 'reel';
  contentId: string;
  authorId: string;
  reason: string;
  metadata: {
    tag: string;
    contentPreview: string;
  };
  status: 'pending' | 'approved' | 'removed';
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
  author: {
    userId: string;
    username: string;
    name: string | null;
    avatarUrl: string | null;
    verified: boolean;
  } | null;
}

export const hashtagsApi = {
  async getSummary(tag: string): Promise<HashtagSummaryResponse> {
    const clean = tag.replace(/^#/, '').trim().toLowerCase();
    return apiFetch<HashtagSummaryResponse>(`/api/core/hashtags/${encodeURIComponent(clean)}`);
  },

  async follow(tag: string): Promise<void> {
    const clean = tag.replace(/^#/, '').trim().toLowerCase();
    return apiFetch<void>(`/api/core/hashtags/${encodeURIComponent(clean)}/follow`, {
      method: 'POST',
    });
  },

  async unfollow(tag: string): Promise<void> {
    const clean = tag.replace(/^#/, '').trim().toLowerCase();
    return apiFetch<void>(`/api/core/hashtags/${encodeURIComponent(clean)}/follow`, {
      method: 'DELETE',
    });
  },

  async listFollowed(params: { limit?: number; before?: string } = {}): Promise<{
    data: FollowedHashtagItem[];
    hasMore: boolean;
  }> {
    const qs = new URLSearchParams();
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.before) qs.set('before', params.before);
    const q = qs.toString();
    return apiFetch(`/api/core/users/me/followed-hashtags${q ? `?${q}` : ''}`);
  },

  async getFollowedFeed(params: { limit?: number; before?: string } = {}): Promise<{
    data: Post[];
    hasMore: boolean;
  }> {
    const qs = new URLSearchParams();
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.before) qs.set('before', params.before);
    const q = qs.toString();
    return apiFetch(`/api/core/feed/followed-hashtags${q ? `?${q}` : ''}`);
  },

  async adminListBanned(params: { limit?: number; before?: string } = {}): Promise<{
    data: BannedHashtagItem[];
    hasMore: boolean;
  }> {
    const qs = new URLSearchParams();
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.before) qs.set('before', params.before);
    const q = qs.toString();
    return apiFetch(`/api/core/admin/hashtags/banned${q ? `?${q}` : ''}`);
  },

  async adminBan(tag: string, reason: string): Promise<void> {
    const clean = tag.replace(/^#/, '').trim().toLowerCase();
    return apiFetch<void>(`/api/core/admin/hashtags/${encodeURIComponent(clean)}/ban`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  async adminUnban(tag: string): Promise<void> {
    const clean = tag.replace(/^#/, '').trim().toLowerCase();
    return apiFetch<void>(`/api/core/admin/hashtags/${encodeURIComponent(clean)}/ban`, {
      method: 'DELETE',
    });
  },

  async adminListModerationQueue(params: {
    status?: 'pending' | 'approved' | 'removed' | 'all';
    type?: 'post' | 'comment' | 'reel';
    limit?: number;
  } = {}): Promise<{ data: ModerationQueueItem[]; hasMore: boolean }> {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    if (params.type) qs.set('type', params.type);
    if (params.limit) qs.set('limit', String(params.limit));
    const q = qs.toString();
    return apiFetch(`/api/core/admin/moderation/queue${q ? `?${q}` : ''}`);
  },

  async adminApproveQueueItem(id: string): Promise<void> {
    return apiFetch<void>(`/api/core/admin/moderation/queue/${id}/approve`, {
      method: 'POST',
    });
  },

  async adminRemoveQueueItem(id: string): Promise<void> {
    return apiFetch<void>(`/api/core/admin/moderation/queue/${id}/remove`, {
      method: 'POST',
    });
  },
};
