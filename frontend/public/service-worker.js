self.addEventListener('push', event => {
  let message = {};
  try {
    message = event.data?.json() || {};
  } catch {
    message = { body: event.data?.text() || '' };
  }
  event.waitUntil(
    self.registration.showNotification(message.title || 'Self Fit', {
      body: message.body || '',
      icon: '/brand/self-fit-original.png',
      badge: '/brand/self-fit-original.png',
      data: {
        url:
          typeof message.url === 'string' && /^\/(mobile|web)\//.test(message.url)
            ? message.url
            : '/mobile/notifications',
      },
      tag: message.id || undefined,
    }),
  );
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async clients => {
      const url = event.notification.data?.url || '/mobile/notifications';
      const existing = clients.find(client => client.url.startsWith(self.location.origin));
      if (existing) {
        await existing.navigate(url);
        return existing.focus();
      }
      return self.clients.openWindow(url);
    }),
  );
});
