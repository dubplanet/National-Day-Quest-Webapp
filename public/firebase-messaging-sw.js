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

messaging.onBackgroundMessage((payload) => {
  console.log('[firebase-messaging-sw.js] Received background message ', payload);
  if (!payload.notification) return;
  const notificationTitle = payload.notification.title || 'National Day Quest';
  const notificationOptions = {
    body: payload.notification.body || '',
    icon: '/logo_transparent_mobile.webp',
    data: payload.data || {}
  };

  self.registration.showNotification(notificationTitle, notificationOptions);
});
