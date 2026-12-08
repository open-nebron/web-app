import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  urlBase64ToUint8Array,
  registerServiceWorker,
  subscribeToPush,
  initWebPushOnLogin,
  resolveWebNotificationUrl,
  notificationsApi,
} from './notifications';

describe('Web Push notifications client (NOTIF-2)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('decodes base64url VAPID public keys into Uint8Array', () => {
    const sample =
      'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';
    const bytes = urlBase64ToUint8Array(sample);
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes.length).toBeGreaterThan(60);
  });

  it('registers /sw.js and subscribes to Web Push when pushEnabled is true', async () => {
    const fakeSub = {
      endpoint: 'https://push.example.com/sub-abc',
      toJSON: () => ({
        endpoint: 'https://push.example.com/sub-abc',
        keys: { p256dh: 'p256dh-val', auth: 'auth-val' },
      }),
    } as unknown as PushSubscription;

    const pushManager = {
      getSubscription: vi.fn().mockResolvedValue(null),
      subscribe: vi.fn().mockResolvedValue(fakeSub),
    };
    const registration = { pushManager } as unknown as ServiceWorkerRegistration;
    const registerMock = vi.fn().mockResolvedValue(registration);

    vi.stubGlobal('window', {
      atob: (s: string) => Buffer.from(s, 'base64').toString('binary'),
      PushManager: function PushManager() {},
    });
    vi.stubGlobal('navigator', {
      serviceWorker: {
        register: registerMock,
        ready: Promise.resolve(registration),
      },
    });
    vi.stubGlobal('Notification', {
      permission: 'granted',
      requestPermission: vi.fn().mockResolvedValue('granted'),
    });

    vi.spyOn(notificationsApi, 'getPreferences').mockResolvedValue({
      userId: 'u1',
      emailDigest: false,
      pushEnabled: true,
      mutedTypes: [],
    });
    vi.spyOn(notificationsApi, 'getVapidPublicKey').mockResolvedValue(
      'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U'
    );
    const subApiSpy = vi.spyOn(notificationsApi, 'subscribeWebPush').mockResolvedValue();

    const reg = await registerServiceWorker();
    expect(reg).toBe(registration);
    expect(registerMock).toHaveBeenCalledWith('/sw.js', { scope: '/' });

    const sub = await initWebPushOnLogin();
    expect(sub).toBe(fakeSub);
    expect(pushManager.subscribe).toHaveBeenCalledTimes(1);
    expect(subApiSpy).toHaveBeenCalledWith(fakeSub);
  });

  it('skips push subscription on login if user disabled push in settings', async () => {
    vi.spyOn(notificationsApi, 'getPreferences').mockResolvedValue({
      userId: 'u1',
      emailDigest: false,
      pushEnabled: false,
      mutedTypes: [],
    });
    const vapidSpy = vi.spyOn(notificationsApi, 'getVapidPublicKey');
    const result = await initWebPushOnLogin();
    expect(result).toBeNull();
    expect(vapidSpy).not.toHaveBeenCalled();
  });

  it('returns null safely when notification permission is denied', async () => {
    vi.stubGlobal('window', { PushManager: function PushManager() {} });
    vi.stubGlobal('navigator', { serviceWorker: {} });
    vi.stubGlobal('Notification', {
      permission: 'denied',
      requestPermission: vi.fn().mockResolvedValue('denied'),
    });
    const sub = await subscribeToPush();
    expect(sub).toBeNull();
  });

  it('resolves notification navigation URLs for panel clicks on Web', () => {
    expect(
      resolveWebNotificationUrl({
        type: 'chat.message.created',
        data: { url: '/chat/c-1', conversationId: 'c-1' },
      })
    ).toBe('/chat/c-1');
    expect(
      resolveWebNotificationUrl({
        type: 'voice.call.ringing',
        data: { url: '/incoming-call/call-9', callId: 'call-9' },
      })
    ).toBe('/calls');
    expect(
      resolveWebNotificationUrl({
        type: 'core.post.liked',
        data: { postId: 'p-42' },
      })
    ).toBe('/posts/p-42');
    expect(
      resolveWebNotificationUrl({
        type: 'core.live.started',
        data: { streamId: 'live-7' },
      })
    ).toBe('/live/live-7');
  });
});
