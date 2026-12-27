type Analytics = typeof import('posthog-js').default;

let pending: Promise<Analytics> | undefined;

function withAnalytics(action?: (sdk: Analytics) => void): void {
  const apiKey = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  if (typeof window === 'undefined' || !apiKey) return;

  // Share one import and run calls in registration order, including early identity changes.
  pending ??= import('posthog-js').then(({ default: sdk }) => {
    sdk.init(apiKey, {
      api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST || 'https://app.posthog.com',
      person_profiles: 'always',
      capture_pageview: true,
    });
    return sdk;
  }).catch((error) => {
    pending = undefined;
    throw error;
  });

  void pending.then(action).catch(() => {
    // Analytics must never block the app.
  });
}

export function initAnalytics(): void {
  withAnalytics();
}

export function identifyUser(userId: string, email?: string): void {
  withAnalytics((sdk) => sdk.identify(userId, email ? { email } : undefined));
}

export function resetUser(): void {
  withAnalytics((sdk) => sdk.reset());
}

export function captureAnalytics(event: string, properties?: Record<string, unknown>): void {
  withAnalytics((sdk) => sdk.capture(event, properties));
}
