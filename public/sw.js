self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = { title: 'Nebron', body: event.data.text() };
    }
  }

  const title = payload.title || 'Nebron';
  const body = payload.body || 'You have a new notification';
  const data = payload.data && typeof payload.data === 'object' ? payload.data : {};

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag: payload.tag || data.type || 'nebron-notification',
      data: {
        ...data,
        url: typeof data.url === 'string' && data.url ? data.url : '/',
      },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  const rawUrl =
    event.notification.data && typeof event.notification.data.url === 'string'
      ? event.notification.data.url
      : '/';
  const targetUrl = new URL(rawUrl, self.location.origin).href;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (!client.url.startsWith(self.location.origin)) {
          continue;
        }
        if ('focus' in client) {
          return client.focus().then((focused) => {
            if (focused && focused.url !== targetUrl) {
              // Use SPA navigation via postMessage so active calls/VCs are NEVER dropped by a full reload
              focused.postMessage({ type: 'NEBRON_NAVIGATE', url: rawUrl });
            }
            return focused;
          });
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
