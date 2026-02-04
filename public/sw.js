// Service Worker for Push Notifications

const CACHE_NAME = 'disciplineme-v1';

self.addEventListener('install', (event) => {
  console.log('Service Worker installing...');
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  console.log('Service Worker activating...');
  event.waitUntil(clients.claim());
});

// Handle push events (for future server-sent push notifications)
self.addEventListener('push', (event) => {
  if (!event.data) return;

  let data;
  try {
    data = event.data.json();
  } catch (e) {
    data = {
      title: 'Reminder',
      body: event.data.text(),
      tag: 'push-notification',
      type: 'task'
    };
  }

  // No snooze for routines
  const actions = data.type === 'routine' 
    ? [{ action: 'dismiss', title: '✓ Done' }]
    : [
        { action: 'snooze', title: '⏰ Snooze 5 min' },
        { action: 'dismiss', title: '✓ Dismiss' }
      ];

  const options = {
    body: data.body,
    icon: '/favicon.ico',
    badge: '/favicon.ico',
    tag: data.tag || 'push-notification',
    requireInteraction: true,
    vibrate: [200, 100, 200, 100, 200],
    actions,
    data: data
  };

  event.waitUntil(
    self.registration.showNotification(data.title, options)
  );
});

// Handle notification clicks
self.addEventListener('notificationclick', (event) => {
  const notification = event.notification;
  const action = event.action;
  const data = notification.data || {};
  const notificationId = data.notificationId || notification.tag;

  notification.close();

  if (action === 'snooze') {
    // Send snooze message to all clients
    event.waitUntil(
      clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
        for (const client of clientList) {
          client.postMessage({
            type: 'SNOOZE_NOTIFICATION',
            notificationId: notificationId,
            minutes: 5
          });
        }
        
        // If no clients open, show a confirmation notification
        if (clientList.length === 0) {
          return self.registration.showNotification('Snoozed ⏰', {
            body: 'Reminder snoozed for 5 minutes',
            icon: '/favicon.ico',
            tag: 'snooze-confirm',
            requireInteraction: false
          });
        }
      })
    );
  } else if (action === 'dismiss') {
    // Send dismiss message to all clients
    event.waitUntil(
      clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
        for (const client of clientList) {
          client.postMessage({
            type: 'DISMISS_NOTIFICATION',
            notificationId: notificationId
          });
        }
      })
    );
  } else {
    // Click on notification body - open or focus the app
    event.waitUntil(
      clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
        // Try to focus an existing window
        for (const client of clientList) {
          if ('focus' in client) {
            return client.focus();
          }
        }
        // Open new window if none exists
        if (clients.openWindow) {
          return clients.openWindow('/');
        }
      })
    );
  }
});

// Handle notification close
self.addEventListener('notificationclose', (event) => {
  console.log('Notification closed:', event.notification.tag);
});
