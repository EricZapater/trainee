self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'TrainEE',
    body: 'Tens una nova notificació a TrainEE.',
    url: '/missatges',
    tag: 'trainee-notification'
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = { ...payload, ...parsed };
    } catch {
      payload.body = event.data.text();
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title || 'TrainEE', {
      body: payload.body || '',
      icon: '/logo.png',
      badge: '/logo.png',
      tag: payload.tag || 'trainee-notification',
      data: { url: payload.url || '/missatges' }
    })
  );
});

function resolveSameOriginUrl(rawUrl) {
  try {
    const resolved = new URL(rawUrl || '/missatges', self.location.origin);
    if (resolved.origin !== self.location.origin) {
      return '/missatges';
    }
    return resolved.href;
  } catch {
    return '/missatges';
  }
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = (event.notification && event.notification.data && event.notification.data.url) || '/missatges';
  const targetUrl = resolveSameOriginUrl(rawUrl);

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          if ('navigate' in client) {
            return client.navigate(targetUrl).then((navClient) => (navClient || client).focus());
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
