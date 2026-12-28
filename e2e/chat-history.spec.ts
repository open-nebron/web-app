import { expect, test, type WebSocketRoute } from '@playwright/test';

test.use({ serviceWorkers: 'block' });

test('a live message arriving before history stays visible after virtualization', async ({ page, baseURL }) => {
  const me = { userId: 'a'.repeat(24), name: 'Alice', username: 'alice', email: 'alice@example.org' };
  const peer = { userId: 'b'.repeat(24), name: 'Bob', username: 'bob' };
  const id = '11111111-1111-4111-8111-111111111111';
  const data = Array.from({ length: 190 }, (_, i) => ({
    id: 'msg' + i, conversationId: id, senderId: i % 2 ? me.userId : peer.userId,
    senderProfile: i % 2 ? me : peer, body: 'History row ' + i,
    createdAt: new Date(Date.now() - (i + 1) * 1000).toISOString(),
  }));
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  const sockets: WebSocketRoute[] = [];
  await page.context().addCookies([{ name: 'refresh_token', value: 'mock', url: baseURL! }]);
  await page.routeWebSocket('**/*', ws => { sockets.push(ws); });
  await page.route('**/*', async route => {
    const { pathname, origin } = new URL(route.request().url());
    if (!pathname.includes('/api/')) return origin === baseURL ? route.continue() : route.abort();
    if (pathname.endsWith('/messages')) {
      await held;
      return route.fulfill({ json: { data, hasMore: false } });
    }
    const json = pathname.endsWith('refresh/cookie') ? { accessToken: 'mock', expiresIn: 3600 }
      : pathname.endsWith('/me') ? me
      : pathname.endsWith('/users/' + peer.userId) ? peer
      : pathname.endsWith('/conversations') ? {
        data: [{ id, kind: 'direct', peerUserId: peer.userId, peerProfile: peer, unreadCount: 0 }],
      }
      : pathname.endsWith('/following') ? [] : { data: [], items: [], users: [], spaces: [], requests: [] };
    return route.fulfill({ json });
  });

  const fetching = page.waitForRequest(req => new URL(req.url()).pathname.endsWith('/messages'));
  await page.goto('/chat/' + id);
  await fetching;
  await expect.poll(() => sockets.length).toBeGreaterThan(0);
  const latest = page.locator('[data-chat-scroll]').getByText('Live arrival', { exact: true });
  try {
    for (const ws of sockets) ws.send(JSON.stringify({
      type: 'message.new',
      payload: { message: { ...data[0], id: 'fresh', body: 'Live arrival', createdAt: new Date().toISOString() } },
    }));
    await expect(latest).toBeInViewport();
  } finally {
    release();
  }
  await expect(page.getByText('History row 0', { exact: true })).toBeInViewport();
  await expect(latest).toBeInViewport();
});
