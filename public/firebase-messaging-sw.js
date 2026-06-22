importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "AIzaSyABBtNooQh68wT6leJHqwbxE4WR_kVkYwc",
  authDomain: "nationaldayquest.com",
  projectId: "my-project-1491456266657",
  storageBucket: "my-project-1491456266657.firebasestorage.app",
  messagingSenderId: "646909029309",
  appId: "1:646909029309:web:63849d2f334bc0b57b00d4"
});

const messaging = firebase.messaging();

// Notification icon — solid background PNG required for Android status bar
const NOTIFICATION_ICON = '/notification-icon.png';
const NOTIFICATION_BADGE = '/notification-icon.png';
const APP_URL = 'https://nationaldayquest.com';

// Background messages (app is closed or in background)
messaging.onBackgroundMessage((payload) => {
  console.log('[firebase-messaging-sw.js] Received background message:', payload);

  const title = (payload.notification && payload.notification.title) || 'National Day Quest';
  const body = (payload.notification && payload.notification.body) || '';
  const clickUrl = (payload.data && payload.data.url) || APP_URL;

  const options = {
    body: body,
    icon: NOTIFICATION_ICON,
    badge: NOTIFICATION_BADGE,
    tag: 'ndq-notification',
    renotify: true,
    requireInteraction: false,
    vibrate: [200, 100, 200],
    data: { url: clickUrl }
  };

  return self.registration.showNotification(title, options);
});

// Handle notification click — open/focus the app
self.addEventListener('notificationclick', (event) => {
  console.log('[firebase-messaging-sw.js] Notification clicked:', event.notification);
  event.notification.close();

  const targetUrl = (event.notification.data && event.notification.data.url) || APP_URL;

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // If a tab is already open, focus it
      for (const client of clientList) {
        if (client.url.startsWith(APP_URL) && 'focus' in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      // Otherwise open a new tab
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});

// Push event listener — catches raw push events even when FCM SDK doesn't handle them
self.addEventListener('push', (event) => {
  console.log('[firebase-messaging-sw.js] Raw push event received:', event);
  // FCM SDK handles the payload via onBackgroundMessage above.
  // This listener ensures the SW stays alive to process it.
});
