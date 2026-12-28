import { apiFetch, PrivateAccountError } from './api';
export { PrivateAccountError };
import { normalizeStorageUrl } from './utils';
import type {
  Comment,
  CommentReactionSummary,
  FollowActionResponse,
  FollowSourceType,
  FollowStatusResponse,
  HashtagPostsResponse,
  IncomingFollowRequestItem,
  OutgoingFollowRequestItem,
  Post,
  PostImageConfirmResponse,
  PostImageUploadUrlResponse,
  ShareContentResponse,
  ShareContentType,
  TrendingHashtag,
  UserFollowItem,
  UserSuggestionItem,
  RecommendedFeedResponse,
  RecommendationFeedbackItem,
  RecommendationFeedbackTargetType,
  RecommendedUserItem,
  SimilarContentItem,
  RecommendationAdminConfig,
  RecommendationAdminStats,
  RecommendationExperiment,
  ExperimentVariant,
  ExperimentMetricsResponse,
} from './types';

export const socialApi = {
  async follow(userId: string, source?: FollowSourceType): Promise<FollowActionResponse> {
    const res = await apiFetch<FollowActionResponse | void>(`/api/core/users/${userId}/follow`, {
      method: 'POST',
      headers: source ? { 'X-Follow-Source': source } : undefined,
    });
    if (res && typeof res === 'object' && 'status' in res) {
      return res;
    }
    return { status: 'following' };
  },

  async unfollow(userId: string): Promise<void> {
    return apiFetch<void>(`/api/core/users/${userId}/follow`, {
      method: 'DELETE',
    });
  },

  async getFollowStatus(userId: string): Promise<FollowStatusResponse> {
    return apiFetch<FollowStatusResponse>(`/api/core/users/${userId}/follow-status`);
  },

  async listIncomingRequests(
    params: { limit?: number; before?: string } = {}
  ): Promise<{ data: IncomingFollowRequestItem[]; hasMore: boolean }> {
    const sp = new URLSearchParams();
    if (params.limit) sp.set('limit', String(params.limit));
    if (params.before) sp.set('before', params.before);
    const q = sp.toString() ? `?${sp.toString()}` : '';
    return apiFetch<{ data: IncomingFollowRequestItem[]; hasMore: boolean }>(
      `/api/core/users/me/follow-requests${q}`
    );
  },

  async listOutgoingRequests(
    params: { limit?: number; before?: string } = {}
  ): Promise<{ data: OutgoingFollowRequestItem[]; hasMore: boolean }> {
    const sp = new URLSearchParams();
    if (params.limit) sp.set('limit', String(params.limit));
    if (params.before) sp.set('before', params.before);
    const q = sp.toString() ? `?${sp.toString()}` : '';
    return apiFetch<{ data: OutgoingFollowRequestItem[]; hasMore: boolean }>(
      `/api/core/users/me/follow-requests/sent${q}`
    );
  },

  async approveFollowRequest(requestId: string): Promise<void> {
    return apiFetch<void>(`/api/core/users/me/follow-requests/${requestId}/approve`, {
      method: 'POST',
    });
  },

  async cancelFollowRequest(requestId: string): Promise<void> {
    return apiFetch<void>(`/api/core/users/me/follow-requests/${requestId}/cancel`, {
      method: 'POST',
    });
  },

  async withdrawFollowRequest(requestId: string): Promise<void> {
    return apiFetch<void>(`/api/core/users/me/follow-requests/${requestId}`, {
      method: 'DELETE',
    });
  },

  async getFollowers(
    userId: string,
    params: { limit?: number; before?: string } = {}
  ): Promise<UserFollowItem[]> {
    const sp = new URLSearchParams();
    if (params.limit) sp.set('limit', String(params.limit));
    if (params.before) sp.set('before', params.before);
    const query = sp.toString() ? `?${sp.toString()}` : '';
    return apiFetch<UserFollowItem[]>(`/api/core/users/${userId}/followers${query}`);
  },

  async getFollowing(
    userId: string,
    params: { limit?: number; before?: string } = {}
  ): Promise<UserFollowItem[]> {
    const sp = new URLSearchParams();
    if (params.limit) sp.set('limit', String(params.limit));
    if (params.before) sp.set('before', params.before);
    const query = sp.toString() ? `?${sp.toString()}` : '';
    return apiFetch<UserFollowItem[]>(`/api/core/users/${userId}/following${query}`);
  },

  async getSuggestions(limit: number = 10): Promise<UserSuggestionItem[]> {
    return apiFetch<UserSuggestionItem[]>(`/api/core/users/me/suggestions?limit=${limit}`);
  },

  async createPost(
    bodyOrPayload: string | { body: string; imageKey?: string | null },
    imageKey?: string | null
  ): Promise<Post> {
    const payload =
      typeof bodyOrPayload === 'string'
        ? { body: bodyOrPayload, ...(imageKey ? { imageKey } : {}) }
        : bodyOrPayload;
    return apiFetch<Post>('/api/core/posts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getPostImageUploadUrl(
    contentType: string,
    contentLength: number
  ): Promise<PostImageUploadUrlResponse> {
    return apiFetch<PostImageUploadUrlResponse>('/api/core/posts/image/upload-url', {
      method: 'POST',
      body: JSON.stringify({ contentType, contentLength }),
    });
  },

  async confirmPostImage(objectKey: string): Promise<PostImageConfirmResponse> {
    return apiFetch<PostImageConfirmResponse>('/api/core/posts/image/confirm', {
      method: 'POST',
      body: JSON.stringify({ objectKey }),
    });
  },

  async deletePostImage(objectKey: string): Promise<void> {
    return apiFetch<void>(`/api/core/posts/image/${encodeURIComponent(objectKey)}`, {
      method: 'DELETE',
    });
  },

  async uploadPostImageFile(
    file: File,
    onProgress?: (percent: number) => void
  ): Promise<{ objectKey: string; url: string }> {
    const slot = await this.getPostImageUploadUrl(file.type, file.size);
    const uploadUrl = normalizeStorageUrl(slot.uploadUrl);
    const isPresignedPost = Boolean(slot.fields);

    let payload: FormData | File = file;
    let method = slot.method || 'PUT';
    const headers: Record<string, string> = {};

    if (isPresignedPost && slot.fields) {
      method = 'POST';
      const formData = new FormData();
      Object.entries(slot.fields).forEach(([k, v]) => {
        formData.append(k, v);
      });
      formData.append('file', file);
      payload = formData;
    } else {
      headers['Content-Type'] = file.type;
      if (slot.headers) {
        Object.entries(slot.headers).forEach(([k, v]) => {
          if (k.toLowerCase() !== 'content-type') {
            headers[k] = v;
          }
        });
      }
    }

    if (onProgress && typeof XMLHttpRequest !== 'undefined') {
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open(method, uploadUrl);
        Object.entries(headers).forEach(([k, v]) => {
          xhr.setRequestHeader(k, v);
        });
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const percent = Math.round((event.loaded / event.total) * 100);
            onProgress(percent);
          }
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve();
          } else {
            reject(new Error(`Storage upload failed with status ${xhr.status}`));
          }
        };
        xhr.onerror = () => reject(new Error('Storage upload network error'));
        xhr.send(payload);
      });
    } else {
      const res = await fetch(uploadUrl, {
        method,
        ...(Object.keys(headers).length > 0 ? { headers } : {}),
        body: payload,
      });
      if (!res.ok) {
        throw new Error(`Storage upload failed with status ${res.status}`);
      }
    }

    const confirmRes = await this.confirmPostImage(slot.objectKey);
    return { objectKey: slot.objectKey, url: confirmRes.url };
  },

  async getComments(
    postId: string,
    params: { limit?: number; before?: string; sort?: 'top' | 'new' } = {}
  ): Promise<Comment[]> {
    const sp = new URLSearchParams();
    if (params.limit) sp.set('limit', String(params.limit));
    if (params.before) sp.set('before', params.before);
    if (params.sort) sp.set('sort', params.sort);
    const query = sp.toString() ? `?${sp.toString()}` : '';
    return apiFetch<Comment[]>(`/api/core/posts/${postId}/comments${query}`);
  },

  async createComment(
    postId: string,
    body: string,
    parentCommentId?: string | null
  ): Promise<Comment> {
    const payload =
      parentCommentId !== undefined && parentCommentId !== null
        ? { body, parentCommentId }
        : { body };
    return apiFetch<Comment>(`/api/core/posts/${postId}/comments`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async getCommentReplies(
    commentId: string,
    params: { limit?: number; before?: string } = {}
  ): Promise<Comment[]> {
    const sp = new URLSearchParams();
    if (params.limit) sp.set('limit', String(params.limit));
    if (params.before) sp.set('before', params.before);
    const query = sp.toString() ? `?${sp.toString()}` : '';
    return apiFetch<Comment[]>(
      `/api/core/comments/${encodeURIComponent(commentId)}/replies${query}`
    );
  },

  async likeComment(commentId: string): Promise<void> {
    return apiFetch<void>(`/api/core/comments/${encodeURIComponent(commentId)}/like`, {
      method: 'POST',
    });
  },

  async unlikeComment(commentId: string): Promise<void> {
    return apiFetch<void>(`/api/core/comments/${encodeURIComponent(commentId)}/like`, {
      method: 'DELETE',
    });
  },

  async deleteComment(commentId: string): Promise<void> {
    return apiFetch<void>(`/api/core/comments/${commentId}`, {
      method: 'DELETE',
    });
  },

  async editComment(commentId: string, body: string): Promise<Comment> {
    return apiFetch<Comment>(`/api/core/comments/${encodeURIComponent(commentId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ body }),
    });
  },

  async pinComment(postId: string, commentId: string): Promise<void> {
    return apiFetch<void>(
      `/api/core/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/pin`,
      { method: 'POST' }
    );
  },

  async unpinComment(postId: string, commentId: string): Promise<void> {
    return apiFetch<void>(
      `/api/core/posts/${encodeURIComponent(postId)}/comments/${encodeURIComponent(commentId)}/pin`,
      { method: 'DELETE' }
    );
  },

  async searchUsers(q: string, limit: number = 8): Promise<UserFollowItem[]> {
    const trimmed = q.trim();
    if (!trimmed) return [];
    const res = await apiFetch<{ users?: UserFollowItem[] } | UserFollowItem[]>(
      `/api/core/users/search?q=${encodeURIComponent(trimmed)}&limit=${limit}`
    );
    return Array.isArray(res) ? res : res?.users || [];
  },

  async getHashtagPosts(
    tag: string,
    params: { limit?: number; before?: string; tab?: 'top' | 'recent' | 'media' } = {}
  ): Promise<HashtagPostsResponse> {
    const normalized = tag.replace(/^#/, '').trim().toLowerCase();
    const sp = new URLSearchParams();
    if (params.limit) sp.set('limit', String(params.limit));
    if (params.before) sp.set('before', params.before);
    if (params.tab) sp.set('tab', params.tab);
    const query = sp.toString() ? `?${sp.toString()}` : '';
    return apiFetch<HashtagPostsResponse>(
      `/api/core/hashtags/${encodeURIComponent(normalized)}/posts${query}`
    );
  },

  async getTrendingHashtags(limit: number = 10): Promise<TrendingHashtag[]> {
    return apiFetch<TrendingHashtag[]>(`/api/core/hashtags/trending?limit=${limit}`);
  },

  async getUserPosts(
    userId: string,
    params: { limit?: number; before?: string } = {}
  ): Promise<Post[]> {
    const sp = new URLSearchParams();
    if (params.limit) sp.set('limit', String(params.limit));
    if (params.before) sp.set('before', params.before);
    const query = sp.toString() ? `?${sp.toString()}` : '';
    return apiFetch<Post[]>(`/api/core/users/${userId}/posts${query}`);
  },

  async getPost(id: string): Promise<Post> {
    return apiFetch<Post>(`/api/core/posts/${id}`);
  },

  async deletePost(id: string): Promise<void> {
    return apiFetch<void>(`/api/core/posts/${id}`, {
      method: 'DELETE',
    });
  },

  async likePost(id: string): Promise<void> {
    return apiFetch<void>(`/api/core/posts/${id}/like`, {
      method: 'POST',
    });
  },

  async unlikePost(id: string): Promise<void> {
    return apiFetch<void>(`/api/core/posts/${id}/like`, {
      method: 'DELETE',
    });
  },

  async getPostLikes(
    id: string,
    params: { limit?: number; before?: string } = {}
  ): Promise<UserFollowItem[]> {
    const sp = new URLSearchParams();
    if (params.limit) sp.set('limit', String(params.limit));
    if (params.before) sp.set('before', params.before);
    const query = sp.toString() ? `?${sp.toString()}` : '';
    return apiFetch<UserFollowItem[]>(`/api/core/posts/${id}/likes${query}`);
  },

  async getFeed(
    params: { limit?: number; before?: string; includeFollowedTags?: boolean } = {}
  ): Promise<{ data: Post[]; hasMore: boolean }> {
    const sp = new URLSearchParams();
    if (params.limit) sp.set('limit', String(params.limit));
    if (params.before) sp.set('before', params.before);
    if (params.includeFollowedTags) sp.set('includeFollowedTags', 'true');
    const query = sp.toString() ? `?${sp.toString()}` : '';
    return apiFetch<{ data: Post[]; hasMore: boolean }>(`/api/core/feed${query}`);
  },

  async editPost(
    id: string,
    update: { body?: string; removeImage?: boolean }
  ): Promise<Post> {
    return apiFetch<Post>(`/api/core/posts/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(update),
    });
  },

  async getPopularPosts(limit: number = 20): Promise<Post[]> {
    return apiFetch<Post[]>(`/api/core/posts/popular?limit=${limit}`);
  },

  async getMyLikedPosts(
    params: { limit?: number; before?: string } = {}
  ): Promise<Post[]> {
    const sp = new URLSearchParams();
    if (params.limit) sp.set('limit', String(params.limit));
    if (params.before) sp.set('before', params.before);
    const query = sp.toString() ? `?${sp.toString()}` : '';
    return apiFetch<Post[]>(`/api/core/users/me/likes${query}`);
  },

  async savePost(id: string): Promise<void> {
    return apiFetch<void>(`/api/core/posts/${encodeURIComponent(id)}/save`, {
      method: 'POST',
    });
  },

  async unsavePost(id: string): Promise<void> {
    return apiFetch<void>(`/api/core/posts/${encodeURIComponent(id)}/save`, {
      method: 'DELETE',
    });
  },

  async getSavedPosts(
    params: { limit?: number; before?: string } = {}
  ): Promise<Post[]> {
    const sp = new URLSearchParams();
    if (params.limit) sp.set('limit', String(params.limit));
    if (params.before) sp.set('before', params.before);
    const query = sp.toString() ? `?${sp.toString()}` : '';
    return apiFetch<Post[]>(`/api/core/users/me/saved/posts${query}`);
  },

  async saveComment(id: string): Promise<void> {
    return apiFetch<void>(`/api/core/comments/${encodeURIComponent(id)}/save`, {
      method: 'POST',
    });
  },

  async unsaveComment(id: string): Promise<void> {
    return apiFetch<void>(`/api/core/comments/${encodeURIComponent(id)}/save`, {
      method: 'DELETE',
    });
  },

  async getSavedComments(
    params: { limit?: number; before?: string } = {}
  ): Promise<Comment[]> {
    const sp = new URLSearchParams();
    if (params.limit) sp.set('limit', String(params.limit));
    if (params.before) sp.set('before', params.before);
    const query = sp.toString() ? `?${sp.toString()}` : '';
    return apiFetch<Comment[]>(`/api/core/users/me/saved/comments${query}`);
  },

  async shareContent(
    contentType: ShareContentType,
    contentId: string
  ): Promise<ShareContentResponse> {
    return apiFetch<ShareContentResponse>('/api/core/share', {
      method: 'POST',
      body: JSON.stringify({ contentType, contentId }),
    });
  },

  async addCommentReaction(
    commentId: string,
    emoji: string
  ): Promise<{ reactions: CommentReactionSummary[] }> {
    return apiFetch<{ reactions: CommentReactionSummary[] }>(
      `/api/core/comments/${encodeURIComponent(commentId)}/reactions/${encodeURIComponent(emoji)}`,
      { method: 'PUT' }
    );
  },

  async removeCommentReaction(
    commentId: string,
    emoji: string
  ): Promise<{ reactions: CommentReactionSummary[] }> {
    return apiFetch<{ reactions: CommentReactionSummary[] }>(
      `/api/core/comments/${encodeURIComponent(commentId)}/reactions/${encodeURIComponent(emoji)}`,
      { method: 'DELETE' }
    );
  },

  async getCommentReactions(
    commentId: string
  ): Promise<{ reactions: CommentReactionSummary[] }> {
    return apiFetch<{ reactions: CommentReactionSummary[] }>(
      `/api/core/comments/${encodeURIComponent(commentId)}/reactions`
    );
  },

  async getRecommendedFeed(cursor?: string, limit: number = 20): Promise<RecommendedFeedResponse> {
    const sp = new URLSearchParams();
    sp.set('limit', String(limit));
    if (cursor) sp.set('before', cursor);
    return apiFetch<RecommendedFeedResponse>(
      `/api/recommendation/recommendations/feed?${sp.toString()}`
    );
  },

  async getRecommendedReels(cursor?: string, limit: number = 20): Promise<{
    data: Array<{
      contentType: 'reel';
      content: import('./types').ReelItem;
      score: number;
      reason: string;
      reasonLabel: string | null;
    }>;
    hasMore: boolean;
    cursor: string | null;
    modelVersion: string;
    isColdStart: boolean;
  }> {
    const sp = new URLSearchParams();
    sp.set('limit', String(limit));
    if (cursor) sp.set('cursor', cursor);
    return apiFetch(`/api/recommendation/recommendations/reels?${sp.toString()}`);
  },

  async recordReelEvent(payload: {
    reelId: string;
    authorId?: string;
    hashtags?: string[];
    eventType?: 'watch' | 'skip_fast' | 'rewatch' | 'not_interested';
    watchTimeSec: number;
    durationSec: number;
    loops?: number;
    source?: string;
  }): Promise<void> {
    try {
      await apiFetch<void>('/api/recommendation/recommendations/reels/events', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    } catch {
      // Non-blocking telemetry
    }
  },

  async getRecommendedUsers(limit: number = 10): Promise<{ users: RecommendedUserItem[] }> {
    return apiFetch<{ users: RecommendedUserItem[] }>(
      `/api/recommendation/recommendations/users?limit=${limit}`
    );
  },

  async getSimilarContent(
    contentType: 'post' | 'reel',
    contentId: string,
    limit: number = 6
  ): Promise<{ data: SimilarContentItem[] }> {
    const sp = new URLSearchParams({
      contentType,
      contentId,
      limit: String(limit),
    });
    return apiFetch<{ data: SimilarContentItem[] }>(
      `/api/recommendation/recommendations/similar-content?${sp.toString()}`
    );
  },

  async submitFeedFeedback(payload: {
    targetType: RecommendationFeedbackTargetType;
    targetId: string;
    reason: 'not_interested' | 'show_fewer_like_this' | 'mute_author';
  }): Promise<void> {
    return apiFetch<void>('/api/recommendation/recommendations/feedback', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async deleteFeedFeedback(
    targetType: RecommendationFeedbackTargetType,
    targetId: string
  ): Promise<void> {
    return apiFetch<void>(
      `/api/recommendation/recommendations/feedback/${targetType}/${encodeURIComponent(targetId)}`,
      { method: 'DELETE' }
    );
  },

  async resetFeedFeedback(): Promise<void> {
    return apiFetch<void>('/api/recommendation/recommendations/feedback', {
      method: 'DELETE',
    });
  },

  async listFeedFeedback(): Promise<{ data: RecommendationFeedbackItem[] }> {
    return apiFetch<{ data: RecommendationFeedbackItem[] }>(
      '/api/recommendation/recommendations/feedback'
    );
  },
};

export const recommendationAdminApi = {
  async getConfig(): Promise<RecommendationAdminConfig> {
    return apiFetch<RecommendationAdminConfig>('/api/admin/recommendations/config');
  },

  async updateConfig(body: {
    feedBlend?: RecommendationAdminConfig['feedBlend'];
    coldStartThreshold?: number;
    cacheTtlSeconds?: number;
  }): Promise<Pick<RecommendationAdminConfig, 'feedBlend' | 'coldStartThreshold' | 'cacheTtlSeconds'>> {
    return apiFetch('/api/admin/recommendations/config', {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  },

  async invalidateCache(scope: 'feed' | 'users' | 'similar' | 'all', userId?: string) {
    return apiFetch<{ ok: boolean; scope: string; deletedKeys: number }>(
      '/api/admin/recommendations/cache/invalidate',
      {
        method: 'POST',
        body: JSON.stringify({ scope, userId: userId || undefined }),
      }
    );
  },

  async runJob(
    job: 'affinity' | 'affinity_flush' | 'similarity' | 'embeddings' | 'experiment_rollup'
  ) {
    return apiFetch<{ started: boolean; job: string }>('/api/admin/recommendations/jobs/run', {
      method: 'POST',
      body: JSON.stringify({ job }),
    });
  },

  async getStats(): Promise<RecommendationAdminStats> {
    return apiFetch<RecommendationAdminStats>('/api/admin/recommendations/stats');
  },

  async previewFeed(userId: string, limit: number = 20): Promise<RecommendedFeedResponse> {
    return apiFetch<RecommendedFeedResponse>(
      `/api/admin/recommendations/recommendations/preview?userId=${encodeURIComponent(userId)}&limit=${limit}`
    );
  },

  async listExperiments(): Promise<{ data: RecommendationExperiment[] }> {
    return apiFetch<{ data: RecommendationExperiment[] }>('/api/admin/recommendations/experiments');
  },

  async createExperiment(body: {
    key: string;
    name: string;
    description?: string;
    variants: ExperimentVariant[];
    status?: 'draft' | 'running';
  }): Promise<RecommendationExperiment> {
    return apiFetch<RecommendationExperiment>('/api/admin/recommendations/experiments', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },

  async getExperiment(key: string): Promise<RecommendationExperiment> {
    return apiFetch<RecommendationExperiment>(
      `/api/admin/recommendations/experiments/${encodeURIComponent(key)}`
    );
  },

  async updateExperimentStatus(
    key: string,
    status: 'running' | 'stopped'
  ): Promise<RecommendationExperiment> {
    return apiFetch<RecommendationExperiment>(
      `/api/admin/recommendations/experiments/${encodeURIComponent(key)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }
    );
  },

  async getExperimentMetrics(
    key: string,
    period: '7d' | '30d' = '7d'
  ): Promise<ExperimentMetricsResponse> {
    return apiFetch<ExperimentMetricsResponse>(
      `/api/admin/recommendations/experiments/${encodeURIComponent(key)}/metrics?period=${period}`
    );
  },
};
