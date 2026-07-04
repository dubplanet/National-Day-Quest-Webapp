import { getMessaging, getToken, onMessage } from 'firebase/messaging';
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { doc, updateDoc, arrayUnion } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';

// Web Push VAPID key - Placeholder key. If the user generates a key in Firebase console, they can configure it.
// Default fallback allows local testing.
const VAPID_KEY = 'BDt4_nPx_ASZeq12MMb3wvxYXVOG9H2lykBGDyj6WHoZhMuLyDXh6taVW2FdQ4hOE9KYq0yOXN3bEo71gg4A32o';

export interface PushStatus {
  supported: boolean;
  permission: 'granted' | 'denied' | 'prompt' | 'default';
  token: string | null;
}

export async function checkPushNotificationSupport(): Promise<PushStatus> {
  if (Capacitor.isNativePlatform()) {
    try {
      const perm = await PushNotifications.checkPermissions();
      return {
        supported: true,
        permission: perm.receive === 'granted' ? 'granted' : perm.receive === 'denied' ? 'denied' : 'prompt',
        token: localStorage.getItem('fcm_token_mobile')
      };
    } catch (e) {
      return { supported: false, permission: 'denied', token: null };
    }
  }

  // Web Platform
  const supported = typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window;
  if (!supported) {
    return { supported: false, permission: 'denied', token: null };
  }

  const permission = Notification.permission;
  return {
    supported: true,
    permission: permission === 'default' ? 'prompt' : permission,
    token: localStorage.getItem('fcm_token_web')
  };
}

export async function requestPushPermissionAndRegister(userId: string): Promise<string | null> {
  if (Capacitor.isNativePlatform()) {
    return new Promise(async (resolve, reject) => {
      try {
        let permStatus = await PushNotifications.checkPermissions();
        
        if (permStatus.receive !== 'granted') {
          permStatus = await PushNotifications.requestPermissions();
        }

        if (permStatus.receive !== 'granted') {
          resolve(null);
          return;
        }

        // Register with Apple / Google to receive push tokens
        await PushNotifications.register();

        // Listen for token registration success
        PushNotifications.addListener('registration', async (token) => {
          const fcmToken = token.value;
          localStorage.setItem('fcm_token_mobile', fcmToken);
          
          // Save to Firestore
          await saveTokenToFirestore(userId, fcmToken);
          resolve(fcmToken);
        });

        PushNotifications.addListener('registrationError', (error) => {
          console.error('Error on mobile push registration: ', error);
          reject(error);
        });
      } catch (err) {
        console.error('Failed to register mobile push: ', err);
        reject(err);
      }
    });
  }

  // Web Platform
  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      throw new Error('Notification permission was denied by browser settings.');
    }

    // Register service worker explicitly and pass it to getToken
    let serviceWorkerRegistration;
    if ('serviceWorker' in navigator) {
      try {
        serviceWorkerRegistration = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
        // Force service worker update check to refresh cached scripts
        await serviceWorkerRegistration.update();
        // Wait until service worker is active and ready
        await navigator.serviceWorker.ready;
        console.log('Service Worker registered and ready:', serviceWorkerRegistration);
      } catch (swErr: any) {
        console.error('Service Worker registration failed:', swErr);
        throw new Error('Service Worker registration failed: ' + swErr.message);
      }
    }

    const messaging = getMessaging();
    const fcmToken = await getToken(messaging, {
      vapidKey: VAPID_KEY.includes('PLACEHOLDER') ? undefined : VAPID_KEY,
      serviceWorkerRegistration
    });

    if (fcmToken) {
      localStorage.setItem('fcm_token_web', fcmToken);
      await saveTokenToFirestore(userId, fcmToken);
      return fcmToken;
    }
    throw new Error('FCM returned an empty token.');
  } catch (err) {
    console.error('Failed to register web push: ', err);
    throw err;
  }
}

async function saveTokenToFirestore(userId: string, token: string) {
  try {
    const userRef = doc(db, 'users', userId);
    await updateDoc(userRef, {
      pushTokens: arrayUnion(token)
    });
    console.log('FCM Token successfully saved to Firestore user document.');
  } catch (err) {
    console.error('Error saving FCM Token to Firestore:', err);
  }
}

// Set up listener for foreground notifications
export function setupForegroundNotificationListener(onNotification: (title: string, body: string) => void) {
  if (Capacitor.isNativePlatform()) {
    PushNotifications.addListener('pushNotificationReceived', (notification) => {
      onNotification(notification.title || 'Notification', notification.body || '');
    });
    return () => {
      PushNotifications.removeAllListeners();
    };
  }

  // Web Platform — show a real native notification even when the tab is in the foreground
  try {
    const messaging = getMessaging();
    return onMessage(messaging, async (payload) => {
      const title = payload.notification?.title || 'National Day Quest';
      const body = payload.notification?.body || '';
      const url = (payload.data?.url as string) || 'https://nationaldayquest.com';

      // Trigger the in-app callback (toast)
      onNotification(title, body);

      // Also show a real native OS notification via the service worker
      if ('serviceWorker' in navigator && Notification.permission === 'granted') {
        try {
          const registration = await navigator.serviceWorker.ready;
          await registration.showNotification(title, {
            body,
            icon: '/notification-icon.png',
            badge: '/notification-icon.png',
            tag: 'ndq-foreground-notification',
            renotify: true,
            vibrate: [200, 100, 200],
            data: { url }
          } as any);
        } catch (notifErr) {
          console.warn('Could not show foreground notification via SW:', notifErr);
        }
      }
    });
  } catch (e) {
    console.warn('FCM Messaging not initialized in browser environment:', e);
    return () => {};
  }
}
