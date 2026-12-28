import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  apiFetch,
  authApi,
  ApiError,
  GET_NETWORK_RETRY_DELAYS_MS,
  isTransientAuthRefreshStatus,
  parseRetryAfterSeconds,
  shouldSkipInitialRefresh,
} from './api';
import { useAuthStore } from './auth-store';

describe('apiFetch token refresh error handling', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    useAuthStore.setState({
      accessToken: 'initial-token',
      user: { userId: 'user-1', email: 'alice@example.com' },
      status: 'authenticated',
      bannedState: null,
    });
  });

  afterEach(() => {
    GET_NETWORK_RETRY_DELAYS_MS.splice(0, GET_NETWORK_RETRY_DELAYS_MS.length, 300, 900);
    vi.restoreAllMocks();
    global.fetch = originalFetch;
  });

  it('preserves authenticated session when silent refresh is rate-limited (429)', async () => {
    global.fetch = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Expired' } }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      })
    ) as typeof fetch;

    vi.spyOn(authApi, 'refresh').mockRejectedValueOnce(new ApiError(429, 'Too many requests'));

    await expect(apiFetch('/api/core/me')).rejects.toMatchObject({ status: 429 });
    expect(useAuthStore.getState().status).toBe('authenticated');
    expect(useAuthStore.getState().accessToken).toBe('initial-token');
  });

  it('keeps a refreshed session when the retried resource is forbidden', async () => {
    global.fetch = vi.fn()
      .mockResolvedValueOnce(new Response('{}', { status: 401 }))
      .mockResolvedValueOnce(new Response('{}', { status: 403 }));
    vi.spyOn(authApi, 'refresh').mockResolvedValueOnce({ accessToken: 'new-token', expiresIn: 900 });
    await expect(apiFetch('/api/core/me')).rejects.toMatchObject({ status: 403 });
    expect(useAuthStore.getState().status).toBe('authenticated');
  });

  it('clears authenticated session when silent refresh returns 401', async () => {
    global.fetch = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'Expired' } }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      })
    ) as typeof fetch;

    vi.spyOn(authApi, 'refresh').mockRejectedValueOnce(new ApiError(401, 'Invalid refresh token'));

    await expect(apiFetch('/api/core/me')).rejects.toMatchObject({ status: 401 });
    expect(useAuthStore.getState().status).toBe('unauthenticated');
    expect(useAuthStore.getState().accessToken).toBeNull();
  });

  it('proactively refreshes expiring JWT access token before sending API requests', async () => {
    const expiredExp = Math.floor(Date.now() / 1000) - 5;
    const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ sub: 'user-1', exp: expiredExp })).toString('base64url');
    const expiringJwt = `${header}.${payload}.sig`;

    const freshExp = Math.floor(Date.now() / 1000) + 900;
    const freshPayload = Buffer.from(JSON.stringify({ sub: 'user-1', exp: freshExp })).toString('base64url');
    const freshJwt = `${header}.${freshPayload}.sig`;

    useAuthStore.setState({ accessToken: expiringJwt });

    const refreshSpy = vi.spyOn(authApi, 'refresh').mockImplementation(async () => {
      useAuthStore.getState().setAccessToken(freshJwt);
      return { accessToken: freshJwt, expiresIn: 900 };
    });

    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ data: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    );
    global.fetch = fetchMock as typeof fetch;

    await apiFetch('/api/chat/conversations/requests');
    expect(refreshSpy).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const reqHeaders = fetchMock.mock.calls[0]?.[1]?.headers as Headers;
    expect(reqHeaders.get('Authorization')).toBe(`Bearer ${freshJwt}`);
  });

  it('skips initial refresh probe only on auth pages and tokenized print views', () => {
    expect(shouldSkipInitialRefresh('/login')).toBe(true);
    expect(shouldSkipInitialRefresh('/register')).toBe(true);
    expect(shouldSkipInitialRefresh('/analytics/print', '?period=30d&token=abc')).toBe(true);
    expect(shouldSkipInitialRefresh('/analytics/print', '?period=30d')).toBe(false);
    expect(shouldSkipInitialRefresh('/analytics')).toBe(false);
    expect(shouldSkipInitialRefresh('/')).toBe(false);

    expect(isTransientAuthRefreshStatus(429)).toBe(true);
    expect(isTransientAuthRefreshStatus(503)).toBe(true);
    expect(isTransientAuthRefreshStatus(0)).toBe(true);
    expect(isTransientAuthRefreshStatus(401)).toBe(false);
    expect(isTransientAuthRefreshStatus(403)).toBe(false);
  });

  it('retries GET requests up to 3 attempts on network errors and does not retry POST', async () => {
    GET_NETWORK_RETRY_DELAYS_MS.splice(0, GET_NETWORK_RETRY_DELAYS_MS.length, 1, 1);

    const getFetch = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );
    global.fetch = getFetch as typeof fetch;

    const res = await apiFetch<{ ok: boolean }>('/api/core/posts');
    expect(res.ok).toBe(true);
    expect(getFetch).toHaveBeenCalledTimes(3);

    const postFetch = vi.fn().mockRejectedValueOnce(new TypeError('Network down'));
    global.fetch = postFetch as typeof fetch;
    await expect(
      apiFetch('/api/core/posts', { method: 'POST', body: JSON.stringify({ body: 'hi' }) })
    ).rejects.toMatchObject({ status: 0 });
    expect(postFetch).toHaveBeenCalledTimes(1);
  });

  it('parses 429 Retry-After headers and surfaces countdown seconds', async () => {
    expect(parseRetryAfterSeconds('45')).toBe(45);
    expect(parseRetryAfterSeconds(null)).toBeNull();

    global.fetch = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ message: 'Slow down' }), {
        status: 429,
        headers: {
          'Content-Type': 'application/json',
          'Retry-After': '12',
        },
      })
    ) as typeof fetch;

    await expect(apiFetch('/api/core/feed')).rejects.toMatchObject({
      status: 429,
      retryAfterSeconds: 12,
      message: expect.stringContaining('12s'),
    });
  });

  it('aborts requests after configured timeoutMs', async () => {
    GET_NETWORK_RETRY_DELAYS_MS.splice(0, GET_NETWORK_RETRY_DELAYS_MS.length);
    global.fetch = vi.fn((_url: string | URL | Request, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('The operation was aborted', 'AbortError'));
        });
      });
    }) as typeof fetch;

    await expect(apiFetch('/api/core/feed', { timeoutMs: 20 })).rejects.toMatchObject({
      status: 0,
      message: expect.stringMatching(/timed out/i),
    });
  });
});
