import { apiFetch } from './api';

export interface NotificationItem {
  id: string;
  userId: string;
  type: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  read: boolean;
  createdAt: string;
}

export interface NotificationListResponse {
  notifications: NotificationItem[];
  hasMore: boolean;
  nextCursor: string | null;
  unreadCount: number;
}

export interface NotificationPreferences {
  userId: string;
  emailDigest: boolean;
  pushEnabled: boolean;
  mutedTypes: string[];
}

export const notificationsApi = {
  async list(limit: number = 20, before?: string): Promise<NotificationListResponse> {
    const params = new URLSearchParams({ limit: String(limit) });
    if (before) params.set('before', before);
    return apiFetch<NotificationListResponse>(`/api/notifications/notifications?${params.toString()}`);
  },

  async unreadCount(): Promise<{ unreadCount: number }> {
    return apiFetch<{ unreadCount: number }>('/api/notifications/notifications/unread-count');
  },

  async markRead(id: string): Promise<{ notification: NotificationItem; unreadCount: number }> {
    return apiFetch<{ notification: NotificationItem; unreadCount: number }>(
      `/api/notifications/notifications/${encodeURIComponent(id)}/read`,
      { method: 'PATCH' }
    );
  },

  async markAllRead(): Promise<{ updatedCount: number; unreadCount: number }> {
    return apiFetch<{ updatedCount: number; unreadCount: number }>(
      '/api/notifications/notifications/read-all',
      { method: 'PATCH' }
    );
  },

  async getPreferences(): Promise<NotificationPreferences> {
    return apiFetch<NotificationPreferences>('/api/notifications/preferences');
  },

  async updatePreferences(
    patch: Partial<Pick<NotificationPreferences, 'emailDigest' | 'pushEnabled' | 'mutedTypes'>>
  ): Promise<NotificationPreferences> {
    return apiFetch<NotificationPreferences>('/api/notifications/preferences', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  },

  async getVapidPublicKey(): Promise<string> {
    const data = await apiFetch<{ publicKey: string }>('/api/notifications/push/vapid-public-key');
    return data.publicKey;
  },

  async subscribeWebPush(subscription: PushSubscription | PushSubscriptionJSON): Promise<void> {
    const json =
      typeof (subscription as PushSubscription).toJSON === 'function'
        ? (subscription as PushSubscription).toJSON()
        : (subscription as PushSubscriptionJSON);

    if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
      throw new Error('Invalid Web Push subscription keys');
    }

    await apiFetch('/api/notifications/push/subscribe', {
      method: 'POST',
      body: JSON.stringify({
        endpoint: json.endpoint,
        keys: {
          p256dh: json.keys.p256dh,
          auth: json.keys.auth,
        },
      }),
    });
  },

  async unsubscribeWebPush(endpoint: string): Promise<void> {
    await apiFetch('/api/notifications/push/subscribe', {
      method: 'DELETE',
      body: JSON.stringify({ endpoint }),
    });
  },
};

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData =
    typeof window !== 'undefined'
      ? window.atob(base64)
      : Buffer.from(base64, 'base64').toString('binary');
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
    return await navigator.serviceWorker.ready.catch(() => registration);
  } catch {
    return null;
  }
}

export async function subscribeToPush(): Promise<PushSubscription | null> {
  if (
    typeof window === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window) ||
    typeof Notification === 'undefined'
  ) {
    return null;
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission().catch(() => 'denied' as NotificationPermission);
  }
  if (permission !== 'granted') {
    return null;
  }

  const registration = await registerServiceWorker();
  if (!registration || !registration.pushManager) {
    return null;
  }

  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    const publicKey = await notificationsApi.getVapidPublicKey();
    if (!publicKey) return null;
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
  }

  await notificationsApi.subscribeWebPush(subscription);
  return subscription;
}

export async function initWebPushOnLogin(): Promise<PushSubscription | null> {
  try {
    const prefs = await notificationsApi.getPreferences();
    if (!prefs.pushEnabled) {
      return null;
    }
    return await subscribeToPush();
  } catch {
    return null;
  }
}

export function resolveWebNotificationUrl(item: Pick<NotificationItem, 'type' | 'data'>): string {
  const data = item.data ?? {};
  const rawUrl = typeof data.url === 'string' && data.url.trim() ? data.url.trim() : '';

  if (rawUrl) {
    if (rawUrl.startsWith('/incoming-call/')) {
      return '/calls';
    }
    return rawUrl;
  }

  if (typeof data.conversationId === 'string' && data.conversationId) {
    return `/chat/${encodeURIComponent(data.conversationId)}`;
  }
  if (typeof data.reelId === 'string' && data.reelId) {
    return `/reels/${encodeURIComponent(data.reelId)}`;
  }
  if (typeof data.postId === 'string' && data.postId) {
    return `/posts/${encodeURIComponent(data.postId)}`;
  }
  if (typeof data.streamId === 'string' && data.streamId) {
    return `/live/${encodeURIComponent(data.streamId)}`;
  }
  if (typeof data.followerId === 'string' && data.followerId) {
    return `/users/${encodeURIComponent(data.followerId)}`;
  }
  if (item.type === 'voice.call.ringing') {
    return '/calls';
  }
  return '/';
}
