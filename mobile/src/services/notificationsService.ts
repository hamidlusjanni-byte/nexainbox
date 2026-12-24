import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import type { PushPlatform, PushProvider } from '../types';

export const NOTIFICATION_CHANNEL_ID = 'kuvend-orders';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export interface RegisterMobilePushResult {
  granted: boolean;
  token: string | null;
  provider: PushProvider;
  platform: PushPlatform;
  deviceLabel: string;
  message: string;
}

export async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(NOTIFICATION_CHANNEL_ID, {
    name: 'Porosi & Mesazhe',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#0F6A4A',
    sound: 'default',
  });
}

export async function registerForMobilePushNotifications(): Promise<RegisterMobilePushResult> {
  const platform: PushPlatform =
    Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web';
  const deviceLabel = [Device.brand, Device.modelName].filter(Boolean).join(' ') || `${platform} pajisje`;

  if (!Device.isDevice && Platform.OS !== 'web') {
    return {
      granted: false,
      token: null,
      provider: 'expo',
      platform,
      deviceLabel,
      message: 'Njoftimet push kërkojnë pajisje fizike (në simulator mund të testoni vetëm njoftime lokale).',
    };
  }

  await ensureAndroidChannel();

  const existing = await Notifications.getPermissionsAsync();
  let finalStatus = existing.status;
  if (finalStatus !== 'granted') {
    const requested = await Notifications.requestPermissionsAsync();
    finalStatus = requested.status;
  }

  if (finalStatus !== 'granted') {
    return {
      granted: false,
      token: null,
      provider: 'expo',
      platform,
      deviceLabel,
      message: 'Leja për njoftime u refuzua në cilësimet e telefonit.',
    };
  }

  // Prefer native FCM device token in standalone EAS/Firebase builds, fall back to Expo Push Token in Expo Go
  if (Platform.OS === 'android' || Platform.OS === 'ios') {
    try {
      const native = await Notifications.getDevicePushTokenAsync();
      if (native?.data && typeof native.data === 'string' && native.data.length >= 10) {
        return {
          granted: true,
          token: native.data,
          provider: 'fcm',
          platform,
          deviceLabel,
          message: 'Njoftimet FCM në telefon u aktivizuan me sukses.',
        };
      }
    } catch {
      // In Expo Go without google-services.json, fall through to Expo Push Token
    }
  }

  try {
    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId || Constants.easConfig?.projectId || undefined;
    const expoToken = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined,
    );
    return {
      granted: true,
      token: expoToken.data,
      provider: 'expo',
      platform,
      deviceLabel,
      message: 'Njoftimet Push (Expo/FCM) u aktivizuan për këtë pajisje.',
    };
  } catch {
    return {
      granted: true,
      token: null,
      provider: 'expo',
      platform,
      deviceLabel,
      message: 'Leja u aktivizua për njoftime lokale. Për token në sfond, konfiguroni EAS Project ID ose google-services.json.',
    };
  }
}

export async function showLocalMobileNotification(params: {
  title: string;
  body: string;
  conversationId?: string;
}): Promise<void> {
  await ensureAndroidChannel();
  await Notifications.scheduleNotificationAsync({
    content: {
      title: params.title,
      body: params.body,
      sound: 'default',
      data: params.conversationId ? { conversationId: params.conversationId } : {},
    },
    trigger: null,
  });
}

export function subscribeNotificationTap(
  onOpenConversation: (conversationId: string) => void,
): () => void {
  const sub = Notifications.addNotificationResponseReceivedListener((response) => {
    const convId = response.notification.request.content.data?.conversationId;
    if (typeof convId === 'string' && convId.length > 0) {
      onOpenConversation(convId);
    }
  });
  return () => sub.remove();
}
