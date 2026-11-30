import { apiFetch } from './api';
import type { UserProfile } from './types';

export type VerificationCategory =
  | 'creator'
  | 'brand'
  | 'public_figure'
  | 'journalist'
  | 'government'
  | 'other';

export interface VerificationStatusResponse {
  verified: boolean;
  category: string | null;
  verifiedAt: string | null;
  pendingRequest: {
    id: string;
    category: VerificationCategory;
    createdAt: string;
  } | null;
  lastRejection: {
    reason: string;
    reviewedAt: string;
    canRetryAt: string;
  } | null;
}

export interface VerificationRequestListItem {
  id: string;
  userId: string;
  category: VerificationCategory;
  reason: string;
  documentUrl: string | null;
  status: 'pending' | 'approved' | 'rejected';
  reviewedBy: string | null;
  reviewedAt: string | null;
  rejectionReason: string | null;
  createdAt: string;
  user: {
    userId: string;
    username: string;
    name: string | null;
    avatarUrl: string | null;
    verified: boolean;
    followerCount: number;
    createdAt: string;
  } | null;
}

export interface VerificationRequestDetailResponse extends Omit<VerificationRequestListItem, 'user'> {
  user: UserProfile | null;
  recentPosts: Array<{
    id: string;
    body: string;
    imageUrl: string | null;
    likeCount: number;
    commentCount: number;
    createdAt: string;
  }>;
}

export const verificationApi = {
  async getStatus(): Promise<VerificationStatusResponse> {
    return apiFetch<VerificationStatusResponse>('/api/core/verification/status');
  },

  async requestVerification(payload: {
    category: VerificationCategory;
    reason: string;
    documentUrl?: string | null;
  }): Promise<{ id: string; status: 'pending'; createdAt: string }> {
    return apiFetch('/api/core/verification/request', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async cancelRequest(): Promise<void> {
    return apiFetch<void>('/api/core/verification/request', {
      method: 'DELETE',
    });
  },

  async adminListRequests(params: {
    status?: 'pending' | 'approved' | 'rejected' | 'all';
    category?: VerificationCategory;
    limit?: number;
    before?: string;
  } = {}): Promise<{ data: VerificationRequestListItem[]; hasMore: boolean }> {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    if (params.category) qs.set('category', params.category);
    if (params.limit) qs.set('limit', String(params.limit));
    if (params.before) qs.set('before', params.before);
    const query = qs.toString();
    return apiFetch(`/api/core/admin/verification-requests${query ? `?${query}` : ''}`);
  },

  async adminGetRequestDetail(id: string): Promise<VerificationRequestDetailResponse> {
    return apiFetch<VerificationRequestDetailResponse>(`/api/core/admin/verification-requests/${id}`);
  },

  async adminApproveRequest(id: string): Promise<UserProfile> {
    return apiFetch<UserProfile>(`/api/core/admin/verification-requests/${id}/approve`, {
      method: 'POST',
    });
  },

  async adminRejectRequest(id: string, reason: string): Promise<void> {
    return apiFetch<void>(`/api/core/admin/verification-requests/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },

  async adminUnverifyUser(userId: string): Promise<void> {
    return apiFetch<void>(`/api/core/admin/users/${userId}/verified`, {
      method: 'DELETE',
    });
  },
};
