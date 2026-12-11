// Firebase Cloud Messaging (FCM) Integration
// Reads VITE_FIREBASE_* and VITE_FIREBASE_VAPID_KEY from environment.
// Falls back cleanly to local browser Notification API when FCM credentials are not set.

import { initializeApp, getApps } from 'firebase/app';
import { getMessaging, getToken, onMessage, isSupported } from 'firebase/messaging';

export function isFcmConfigured() {
  return Boolean(
    import.meta.env.VITE_FIREBASE_API_KEY &&
      import.meta.env.VITE_FIREBASE_PROJECT_ID &&
      import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID &&
      import.meta.env.VITE_FIREBASE_APP_ID &&
      import.meta.env.VITE_FIREBASE_VAPID_KEY
  );
}

function getFirebaseConfig() {
  return {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
  };
}

export async function requestPushNotifications() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    throw new Error('Browser notifications are not supported on this device.');
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('Notification permission was denied.');
  }

  if (!isFcmConfigured()) {
    return {
      mode: 'local-only',
      token: null,
      message: 'Browser notifications enabled locally. Add VITE_FIREBASE_* keys in .env for remote FCM push.',
    };
  }

  const supported = await isSupported();
  if (!supported) {
    throw new Error('FCM is not supported in this browser context (HTTPS or localhost required).');
  }

  const app = getApps().length ? getApps()[0] : initializeApp(getFirebaseConfig());
  const messaging = getMessaging(app);
  const swReg = 'serviceWorker' in navigator
    ? await navigator.serviceWorker.register('./firebase-messaging-sw.js')
    : undefined;

  const token = await getToken(messaging, {
    vapidKey: import.meta.env.VITE_FIREBASE_VAPID_KEY,
    serviceWorkerRegistration: swReg,
  });

  onMessage(messaging, (payload) => {
    if (Notification.permission === 'granted' && payload?.notification?.title) {
      new Notification(payload.notification.title, {
        body: payload.notification.body || '',
      });
    }
  });

  return {
    mode: 'fcm-active',
    token,
    message: 'Firebase Cloud Messaging enabled.',
  };
}

export function showLocalReminderNotification(title, body) {
  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    new Notification(title, { body });
    return true;
  }
  return false;
}
