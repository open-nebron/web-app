import { test, expect, type APIRequestContext, type BrowserContext, type Page } from '@playwright/test';
import { execSync } from 'node:child_process';

test.describe.serial('Recommendations UI & Admin Smoke Tests (Stage B3-3)', () => {
  const password = 'SecurePassword123!';
  const adminEmail = 'e2e_rec_admin@nebron.com';

  let context: BrowserContext;
  let page: Page;
  let accessToken = '';
  let userId = '';
  let postId = '';

  async function signInOrRegister(
    targetPage: Page,
    request: APIRequestContext,
    email: string
  ) {
    await targetPage.goto('/login');
    await targetPage.locator('input[type="email"]').fill(email);
    await targetPage.locator('input[type="password"]').fill(password);

    const loginPromise = targetPage.waitForResponse(
      (res) =>
        res.url().includes('/api/auth-cookie/login/cookie') && res.request().method() === 'POST'
    );
    await targetPage.getByRole('button', { name: /sign in/i }).click();
    let loginRes = await loginPromise;

    if (!loginRes.ok() && loginRes.status() === 401) {
      const regRes = await request.post('http://localhost:4001/auth/register', {
        data: { email, password },
      });
      expect(regRes.ok()).toBeTruthy();
      const retryPromise = targetPage.waitForResponse(
        (res) =>
          res.url().includes('/api/auth-cookie/login/cookie') && res.request().method() === 'POST'
      );
      await targetPage.getByRole('button', { name: /sign in/i }).click();
      loginRes = await retryPromise;
    }

    expect(loginRes.ok()).toBeTruthy();
    const { accessToken: tok } = await loginRes.json();
    await targetPage.waitForURL('http://localhost:3000/', { waitUntil: 'domcontentloaded' });

    const meRes = await request.get('http://localhost:4002/me', {
      headers: { Authorization: `Bearer ${tok}` },
    });
    expect(meRes.ok()).toBeTruthy();
    const profile = await meRes.json();
    return { token: tok as string, profile };
  }

  test.beforeAll(async ({ browser, request }) => {
    context = await browser.newContext();
    page = await context.newPage();
    const auth = await signInOrRegister(page, request, adminEmail);
    accessToken = auth.token;
    userId = auth.profile.userId;

    // Promote user to admin for admin console smoke tests
    execSync(
      `docker exec mongo mongosh nebron_core --quiet --eval "db.profiles.updateOne({ userId: '${userId}' }, { \\$set: { isAdmin: true } })"`
    );

    const postRes = await request.post('http://localhost:4002/posts', {
      headers: { Authorization: `Bearer ${accessToken}` },
      data: { body: `B3 recommendation smoke post ${Date.now()} #ml` },
    });
    expect(postRes.status()).toBe(201);
    postId = (await postRes.json()).id;
  });

  test.afterAll(async () => {
    if (context) await context.close();
  });

  test('1. Home feed For you and Following tabs load and render cleanly', async () => {
    await page.goto('/');
    await expect(page.getByTestId('feed-tab-for-you')).toBeVisible();
    await expect(page.getByTestId('feed-tab-following')).toBeVisible();
    await expect(page.getByTestId('feed-tab-following-tags')).toBeVisible();
  });

  test('2. Post detail renders cleanly and handles More like this section gracefully', async () => {
    await page.goto(`/posts/${postId}`);
    await expect(page.getByText(/B3 recommendation smoke post/)).toBeVisible();
    // If similar items exist, section is visible; otherwise cleanly hidden without errors
    const sectionCount = await page.getByTestId('more-like-this-section').count();
    expect(sectionCount === 0 || sectionCount === 1).toBeTruthy();
  });

  test('3. Admin recommendation config page loads and saves', async () => {
    await page.goto('/admin/recommendations/config');
    await expect(page.getByTestId('admin-rec-config-page')).toBeVisible({ timeout: 15000 });
    await page.getByTestId('save-rec-config-btn').click();
    await expect(page.getByText(/Recommendation tuning configuration saved/i)).toBeVisible({
      timeout: 10000,
    });
  });

  test('4. Admin recommendation stats page loads with metrics and job controls', async () => {
    await page.goto('/admin/recommendations/stats');
    await expect(page.getByTestId('admin-rec-stats-page')).toBeVisible({ timeout: 15000 });
    await expect(page.getByText(/Total Embeddings/i)).toBeVisible();
    await expect(page.getByTestId('trigger-job-affinity')).toBeVisible();
  });
});
