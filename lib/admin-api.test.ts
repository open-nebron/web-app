import { describe, it, expect, vi, beforeEach } from 'vitest';
import { adminApi } from './admin-api';
import * as apiModule from './api';

describe('Admin API Client', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('createReport calls POST /api/core/reports with body', async () => {
    const spy = vi.spyOn(apiModule, 'apiFetch').mockResolvedValueOnce({
      reportId: 'rep-1',
      status: 'pending',
    });

    const res = await adminApi.createReport({
      targetType: 'post',
      targetId: 'p-1',
      reason: 'spam',
      details: 'Spam description',
    });

    expect(spy).toHaveBeenCalledWith('/api/core/reports', {
      method: 'POST',
      body: JSON.stringify({
        targetType: 'post',
        targetId: 'p-1',
        reason: 'spam',
        details: 'Spam description',
      }),
    });
    expect(res).toEqual({ reportId: 'rep-1', status: 'pending' });
  });

  it('getStats calls GET /api/core/admin/stats', async () => {
    const mockStats = {
      users: { total: 100, activeToday: 20, banned: 2 },
      posts: { total: 50, today: 5 },
      reports: { pending: 3, resolvedToday: 1 },
      messages: { today: 400 },
      calls: { today: 12 },
    };
    const spy = vi.spyOn(apiModule, 'apiFetch').mockResolvedValueOnce(mockStats);

    const res = await adminApi.getStats();
    expect(spy).toHaveBeenCalledWith('/api/core/admin/stats');
    expect(res).toEqual(mockStats);
  });

  it('getReports formats query params correctly', async () => {
    const mockReports = { reports: [], nextCursor: null };
    const spy = vi.spyOn(apiModule, 'apiFetch').mockResolvedValueOnce(mockReports);

    await adminApi.getReports({ status: 'pending', targetType: 'post', limit: 25 });
    expect(spy).toHaveBeenCalledWith(
      '/api/core/admin/reports?status=pending&targetType=post&limit=25'
    );
  });

  it('resolveReport calls POST /api/core/admin/reports/:id/resolve', async () => {
    const spy = vi.spyOn(apiModule, 'apiFetch').mockResolvedValueOnce({ report: { id: 'rep-1' } });

    await adminApi.resolveReport('rep-1', 'delete_post', 'Policy violation');
    expect(spy).toHaveBeenCalledWith('/api/core/admin/reports/rep-1/resolve', {
      method: 'POST',
      body: JSON.stringify({ action: 'delete_post', note: 'Policy violation' }),
    });
  });

  it('banUser calls POST /api/core/admin/users/:userId/ban', async () => {
    const spy = vi.spyOn(apiModule, 'apiFetch').mockResolvedValueOnce({ success: true });

    await adminApi.banUser('usr-99', 'Repeated offenses');
    expect(spy).toHaveBeenCalledWith('/api/core/admin/users/usr-99/ban', {
      method: 'POST',
      body: JSON.stringify({ reason: 'Repeated offenses' }),
    });
  });

  it('unbanUser calls POST /api/core/admin/users/:userId/unban', async () => {
    const spy = vi.spyOn(apiModule, 'apiFetch').mockResolvedValueOnce({ success: true });

    await adminApi.unbanUser('usr-99');
    expect(spy).toHaveBeenCalledWith('/api/core/admin/users/usr-99/unban', {
      method: 'POST',
    });
  });

  it('promoteUser calls POST /api/core/admin/users/:userId/promote', async () => {
    const spy = vi.spyOn(apiModule, 'apiFetch').mockResolvedValueOnce({ success: true });

    await adminApi.promoteUser('usr-99');
    expect(spy).toHaveBeenCalledWith('/api/core/admin/users/usr-99/promote', {
      method: 'POST',
    });
  });

  it('demoteUser calls POST /api/core/admin/users/:userId/demote', async () => {
    const spy = vi.spyOn(apiModule, 'apiFetch').mockResolvedValueOnce({ success: true });

    await adminApi.demoteUser('usr-99');
    expect(spy).toHaveBeenCalledWith('/api/core/admin/users/usr-99/demote', {
      method: 'POST',
    });
  });

  it('deletePost calls DELETE /api/core/admin/posts/:postId', async () => {
    const spy = vi.spyOn(apiModule, 'apiFetch').mockResolvedValueOnce({ success: true });

    await adminApi.deletePost('post-88');
    expect(spy).toHaveBeenCalledWith('/api/core/admin/posts/post-88', {
      method: 'DELETE',
    });
  });

  it('deleteMessage calls DELETE /api/core/admin/messages/:convId/:msgId', async () => {
    const spy = vi.spyOn(apiModule, 'apiFetch').mockResolvedValueOnce({ success: true });

    await adminApi.deleteMessage('conv-1', 'msg-2');
    expect(spy).toHaveBeenCalledWith('/api/core/admin/messages/conv-1/msg-2', {
      method: 'DELETE',
    });
  });

  it('getAnalyticsOverview calls GET /api/core/admin/analytics/overview with period', async () => {
    const mock = { period: '7d', users: { total: 10 } };
    const spy = vi.spyOn(apiModule, 'apiFetch').mockResolvedValueOnce(mock);

    const res = await adminApi.getAnalyticsOverview('7d');
    expect(spy).toHaveBeenCalledWith('/api/core/admin/analytics/overview?period=7d');
    expect(res).toEqual(mock);
  });

  it('getAnalyticsUsers calls GET /api/core/admin/analytics/users', async () => {
    const spy = vi.spyOn(apiModule, 'apiFetch').mockResolvedValueOnce({ total: 5 });

    await adminApi.getAnalyticsUsers('30d');
    expect(spy).toHaveBeenCalledWith('/api/core/admin/analytics/users?period=30d');
  });

  it('getAnalyticsContent calls GET /api/core/admin/analytics/content', async () => {
    const spy = vi.spyOn(apiModule, 'apiFetch').mockResolvedValueOnce({ posts: { created: 1 } });

    await adminApi.getAnalyticsContent('90d');
    expect(spy).toHaveBeenCalledWith('/api/core/admin/analytics/content?period=90d');
  });

  it('getAnalyticsChat calls GET /api/core/admin/analytics/chat', async () => {
    const spy = vi.spyOn(apiModule, 'apiFetch').mockResolvedValueOnce({ totalMessages: 42 });

    await adminApi.getAnalyticsChat('30d');
    expect(spy).toHaveBeenCalledWith('/api/core/admin/analytics/chat?period=30d');
  });

  it('getAnalyticsModeration calls GET /api/core/admin/analytics/moderation', async () => {
    const spy = vi.spyOn(apiModule, 'apiFetch').mockResolvedValueOnce({ reports: { pending: 2 } });

    await adminApi.getAnalyticsModeration('7d');
    expect(spy).toHaveBeenCalledWith('/api/core/admin/analytics/moderation?period=7d');
  });

  it('getAnalyticsFeatures calls GET /api/core/admin/analytics/features', async () => {
    const spy = vi.spyOn(apiModule, 'apiFetch').mockResolvedValueOnce({ totalUsers: 10 });

    await adminApi.getAnalyticsFeatures('30d');
    expect(spy).toHaveBeenCalledWith('/api/core/admin/analytics/features?period=30d');
  });

  it('getAnalyticsGrowth calls GET /api/core/admin/analytics/growth', async () => {
    const spy = vi.spyOn(apiModule, 'apiFetch').mockResolvedValueOnce({ viralCoefficient: 0.5 });

    await adminApi.getAnalyticsGrowth('90d');
    expect(spy).toHaveBeenCalledWith('/api/core/admin/analytics/growth?period=90d');
  });

  it('getAnalyticsLive calls GET /api/core/admin/analytics/live', async () => {
    const spy = vi.spyOn(apiModule, 'apiFetch').mockResolvedValueOnce({ onlineUsers: 3 });

    await adminApi.getAnalyticsLive();
    expect(spy).toHaveBeenCalledWith('/api/core/admin/analytics/live');
  });

  it('supports custom date ranges, compare toggle, platform CSV export, and bulk export', async () => {
    const fetchSpy = vi.spyOn(apiModule, 'apiFetch').mockResolvedValueOnce({ period: '7d' });
    const blobSpy = vi
      .spyOn(apiModule, 'apiFetchBlob')
      .mockResolvedValue({ blob: new Blob(['csv']), filename: 'admin.csv' });

    await adminApi.getAnalyticsOverview(
      { period: '7d', from: '2026-11-01', to: '2026-11-07' },
      { compare: true }
    );
    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/core/admin/analytics/overview?period=7d&from=2026-11-01&to=2026-11-07&compare=true'
    );

    await adminApi.downloadPlatformCsv({ period: '30d', from: '2026-11-01', to: '2026-11-28' });
    expect(blobSpy).toHaveBeenCalledWith(
      '/api/core/admin/analytics/export/csv?period=30d&from=2026-11-01&to=2026-11-28'
    );

    await adminApi.downloadBulkExport({
      type: 'moderation',
      period: '30d',
      from: '2026-11-01',
      to: '2026-11-28',
      format: 'csv',
    });
    expect(blobSpy).toHaveBeenCalledWith('/api/core/admin/analytics/export/bulk', {
      method: 'POST',
      body: JSON.stringify({
        type: 'moderation',
        period: '30d',
        from: '2026-11-01',
        to: '2026-11-28',
        format: 'csv',
      }),
    });
  });
});
