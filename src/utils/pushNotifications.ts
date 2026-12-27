import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { apiClient } from '../api/client';

const FCM_TOKEN_STORAGE_KEY = 'niyansh_fcm_token';
let lastHandledNotificationId: string | null = null;
let channelsReady = false;
let tokenRegistered = false;
let retryInFlight = false;

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
      priority: Notifications.AndroidNotificationPriority.MAX,
    }),
  });
}

/**
 * Create max-importance Android notification channels matching backend channelId values.
 */
export async function ensureNotificationChannels(): Promise<void> {
  if (Platform.OS !== 'android' || channelsReady) return;
  try {
    await Promise.all([
      Notifications.setNotificationChannelAsync('orders', {
        name: 'Order & Dispatch',
        description: 'Wholesale order confirmations, dispatch LR/bilty, and delivery updates',
        importance: Notifications.AndroidImportance.MAX,
        enableVibrate: true,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#07223B',
        sound: 'default',
      }),
      Notifications.setNotificationChannelAsync('payments', {
        name: 'Payments & Ledger',
        description: 'Payment clearances, rejections, and billing hold updates',
        importance: Notifications.AndroidImportance.MAX,
        enableVibrate: true,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#0D9488',
        sound: 'default',
      }),
      Notifications.setNotificationChannelAsync('kyc', {
        name: 'Account & KYC',
        description: 'Chemist KYC verification and account approval notices',
        importance: Notifications.AndroidImportance.MAX,
        enableVibrate: true,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#07223B',
        sound: 'default',
      }),
    ]);
    channelsReady = true;
  } catch {
    // Non-fatal on unsupported environments
  }
}

/**
 * Request notification permission, fetch the native Android FCM registration token,
 * and register it with the backend. Safe no-op if denied or running on an emulator/web.
 */
export async function registerForPushNotificationsAsync(authToken?: string): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  try {
    await ensureNotificationChannels();

    if (!Device.isDevice) {
      return null;
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const requested = await Notifications.requestPermissionsAsync();
      finalStatus = requested.status;
    }

    if (finalStatus !== 'granted') {
      return null;
    }

    const tokenRes = await Notifications.getDevicePushTokenAsync();
    const nativeToken = typeof tokenRes?.data === 'string' ? tokenRes.data.trim() : '';
    if (!nativeToken || nativeToken.length < 20) {
      return null;
    }

    await AsyncStorage.setItem(FCM_TOKEN_STORAGE_KEY, nativeToken).catch(() => {});

    const headers = authToken ? { Authorization: `Bearer ${authToken}` } : undefined;
    await apiClient.post(
      '/users/push-token',
      { token: nativeToken, platform: Platform.OS },
      { headers }
    );
    tokenRegistered = true;
    return nativeToken;
  } catch {
    tokenRegistered = false;
    // Never block login or app startup if push registration fails; retried on foreground resume
    return null;
  }
}

/**
 * Retry token registration once when the app returns to foreground if still unregistered.
 */
export async function retryPushRegistrationIfNeeded(authToken?: string): Promise<void> {
  if (Platform.OS === 'web' || !authToken || tokenRegistered || retryInFlight) return;
  retryInFlight = true;
  try {
    await registerForPushNotificationsAsync(authToken);
  } finally {
    retryInFlight = false;
  }
}

/**
 * Remove the registered FCM token on logout. Pass skipServer=true on 401 expiry to avoid recursion.
 */
export async function unregisterPushTokenAsync(
  authToken?: string,
  options?: { skipServer?: boolean }
): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const savedToken = (await AsyncStorage.getItem(FCM_TOKEN_STORAGE_KEY).catch(() => null)) || '';
    await AsyncStorage.removeItem(FCM_TOKEN_STORAGE_KEY).catch(() => {});
    tokenRegistered = false;
    if (!options?.skipServer && savedToken && authToken) {
      void apiClient
        .delete('/users/push-token', {
          data: { token: savedToken },
          headers: { Authorization: `Bearer ${authToken}` },
          timeout: 3000,
        })
        .catch(() => {});
    }
  } catch {
    // Non-blocking cleanup
  }
}

/**
 * Route the user to the relevant screen when tapping a push notification.
 */
export function handleNotificationResponse(response: Notifications.NotificationResponse | null | undefined): void {
  if (!response) return;
  try {
    const notifId = response.notification?.request?.identifier || null;
    if (notifId && lastHandledNotificationId === notifId) return;
    if (notifId) lastHandledNotificationId = notifId;

    const data = (response.notification?.request?.content?.data || {}) as Record<string, unknown>;
    const screen = String(data.screen || '').trim().toLowerCase();

    if (screen === 'order') {
      const targetId = String(data.orderId || data.orderNumber || '').trim();
      if (targetId) {
        router.push(`/order/${encodeURIComponent(targetId)}` as never);
      } else {
        router.push('/(tabs)/ledger');
      }
      return;
    }

    if (screen === 'ledger') {
      router.push('/(tabs)/ledger');
      return;
    }

    if (screen === 'profile') {
      router.push('/(tabs)/profile');
    }
  } catch {
    // Ignore malformed payloads
  }
}
