import {
  getMessaging,
  getToken,
  isSupported,
  onMessage,
  type Messaging,
} from 'firebase/messaging';
import { app } from './firebase.ts';

export interface WebFcmPayload {
  title: string;
  body: string;
  url?: string;
}

export type BrowserPushPermission = NotificationPermission | 'unsupported';

export function getBrowserNotificationPermission(): BrowserPushPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export function detectWebDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Shfletues Web';
  const ua = navigator.userAgent;
  if (/Edg\//.test(ua)) return 'Edge · Web';
  if (/Chrome\//.test(ua) && !/Edg\//.test(ua)) return 'Chrome · Web';
  if (/Firefox\//.test(ua)) return 'Firefox · Web';
  if (/Safari\//.test(ua) && !/Chrome\//.test(ua)) return 'Safari · Web';
  return 'Shfletues Web';
}

export async function isWebFcmSupported(): Promise<boolean> {
  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    !('serviceWorker' in navigator)
  ) {
    return false;
  }
  try {
    return await isSupported();
  } catch {
    return false;
  }
}

export function showBrowserNotification(payload: WebFcmPayload): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    const n = new Notification(payload.title, {
      body: payload.body,
      tag: 'kuvend-alert',
    });
    n.onclick = () => {
      window.focus();
      n.close();
    };
  } catch {
    // Some embedded iframe environments block direct Notification constructor
  }
}

let cachedMessaging: Messaging | null = null;

async function getMessagingInstance(): Promise<Messaging | null> {
  const supported = await isWebFcmSupported();
  if (!supported) return null;
  if (!cachedMessaging) {
    cachedMessaging = getMessaging(app);
  }
  return cachedMessaging;
}

export interface EnableWebFcmResult {
  permission: BrowserPushPermission;
  token: string | null;
  vapidMissing: boolean;
  message: string;
}

export async function enableWebFcmNotifications(): Promise<EnableWebFcmResult> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      permission: 'unsupported',
      token: null,
      vapidMissing: false,
      message: 'Ky shfletues nuk i mbështet njoftimet push.',
    };
  }

  let permission: NotificationPermission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }

  if (permission !== 'granted') {
    return {
      permission,
      token: null,
      vapidMissing: false,
      message:
        permission === 'denied'
          ? 'Njoftimet janë bllokuar në cilësimet e shfletuesit.'
          : 'Leja për njoftime nuk u pranua.',
    };
  }

  let swReg: ServiceWorkerRegistration | undefined;
  if ('serviceWorker' in navigator) {
    try {
      swReg = await navigator.serviceWorker.register('/firebase-messaging-sw.js', {
        scope: '/',
      });
    } catch {
      swReg = undefined;
    }
  }

  const vapidKey = (import.meta.env.VITE_FIREBASE_VAPID_KEY || '').trim();
  if (!vapidKey) {
    return {
      permission,
      token: null,
      vapidMissing: true,
      message:
        'Njoftimet në shfletues u aktivizuan. Për token FCM në sfond, shtoni VITE_FIREBASE_VAPID_KEY në .env.',
    };
  }

  try {
    const messaging = await getMessagingInstance();
    if (!messaging) {
      return {
        permission,
        token: null,
        vapidMissing: false,
        message: 'Njoftimet u aktivizuan lokalisht në shfletues.',
      };
    }

    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: swReg,
    });

    if (!token) {
      return {
        permission,
        token: null,
        vapidMissing: false,
        message: 'Leja u pranua, por token-i FCM nuk u gjenerua ende.',
      };
    }

    return {
      permission,
      token,
      vapidMissing: false,
      message: 'Njoftimet FCM në Web u aktivizuan dhe pajisja u regjistrua.',
    };
  } catch {
    return {
      permission,
      token: null,
      vapidMissing: false,
      message: 'Njoftimet në shfletues janë aktive; regjistrimi i token-it FCM kërkon HTTPS/VAPID të vlefshëm.',
    };
  }
}

export async function subscribeForegroundFcm(
  onPayload: (payload: WebFcmPayload) => void,
): Promise<() => void> {
  const messaging = await getMessagingInstance();
  if (!messaging) return () => {};
  try {
    return onMessage(messaging, (msg) => {
      const title = msg.notification?.title || msg.data?.title || 'Kuvend';
      const body = msg.notification?.body || msg.data?.body || 'Keni një njoftim të ri.';
      onPayload({ title, body, url: msg.data?.url });
    });
  } catch {
    return () => {};
  }
}
