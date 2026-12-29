import { expect, test } from '@playwright/test';

test.use({ serviceWorkers: 'block' });

for (const callback of ['?error=spotify_connection_failed&reason=access', '?error=spotify_connection_failed&reason=expired', '?error=spotify_connection_failed', '?error=access_denied', '#activityProof=sample', '?proof=sample']) {
  test('consumes a connection callback once ' + callback, async ({ page, baseURL }) => {
    const failures: string[] = [];
    page.on('pageerror', error => failures.push(error.message));
    page.on('console', msg => {
      if (/React error #185|Maximum update depth/.test(msg.text())) failures.push(msg.text());
    });
    const proofs: string[] = [];
    const account = { provider: 'spotify', username: 'tester', externalId: '123', verified: true };
    await page.context().addCookies([{ name: 'refresh_token', value: 'mock', url: baseURL! }]);
    await page.routeWebSocket('**/*', () => {});
    await page.route('**/*', async route => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.origin !== baseURL) return route.abort();
      const path = url.pathname;
      if (!path.startsWith('/api/')) return route.continue();
      if (path.endsWith('/refresh/cookie')) return route.fulfill({ json: { accessToken: 'mock', expiresIn: 3600 } });
      if (path.endsWith('/me')) return route.fulfill({ json: {
        userId: 'a'.repeat(24), username: 'tester', name: 'Tester', email: 'test@example.org',
      } });
      if (path.endsWith('/connections/verify')) {
        proofs.push(request.postDataJSON().proof);
        return route.fulfill({ json: { connection: account, connections: [account] } });
      }
      if (path.endsWith('/activity/privacy')) {
        const policy = { audience: 'mutuals', allow: [], exclude: [] };
        return route.fulfill({ json: {
          settings: { paused: false, showNewGames: true, games: policy, music: policy, rules: [] },
          desktopGames: [], people: [],
        } });
      }
      return route.fulfill({ json: {
        providers: ['spotify'], connections: [], items: [], posts: [], users: [], notifications: [], spaces: [],
        stories: [], messages: [], requests: [], results: [], groups: [], data: [],
      } });
    });
    await page.goto('/settings/connections' + callback);
    await expect(page).toHaveURL('/settings/connections');
    const failed = callback.startsWith('?error');
    const title = failed ? (callback.includes('spotify') ? 'Couldn’t connect Spotify' : 'Connection canceled') : 'Spotify connected';
    await expect(page.getByText(title, { exact: true }).first()).toBeVisible();
    // Force another render after the toast and the URL update.
    await page.getByRole('button', { name: 'Music', exact: true }).click();
    await expect(page.getByText('Who can see my music?', { exact: false }).first()).toBeVisible();
    if (callback.includes('reason=access')) await expect(page.getByText(/User Management/)).toBeVisible();
    if (callback.includes('reason=expired')) await expect(page.getByText(/expired or was already used/)).toBeVisible();
    expect(proofs).toEqual(failed ? [] : ['sample']);
    expect(failures).toEqual([]);
  });
}
