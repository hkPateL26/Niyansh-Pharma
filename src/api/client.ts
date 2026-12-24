import axios from 'axios';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const LIVE_BACKEND_ORIGIN = 'https://niyanshpharma.com';

export function getClientIdentityHeaders(): Record<string, string> {
  const appVersion = String(Constants.expoConfig?.version || '1.0.31').trim();
  const deviceModel = String(Device.modelName || Device.deviceName || '').trim().slice(0, 48);
  const headers: Record<string, string> = {
    'X-Client-Platform': Platform.OS,
    'X-App-Version': appVersion,
  };
  if (deviceModel) {
    headers['X-Device-Name'] = deviceModel;
  }
  return headers;
}

export function getBackendOrigin(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL;
  if (envUrl && envUrl.trim().length > 0) {
    return envUrl.replace(/\/api\/?$/, '').replace(/\/+$/, '');
  }
  return LIVE_BACKEND_ORIGIN;
}

export function getApiBaseUrl(): string {
  return `${getBackendOrigin()}/api`;
}

export function resolveMediaUrl(url?: string | null): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const normalized = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${getBackendOrigin()}${normalized}`;
}

// Global 401 & Offline pub/sub hooks
let authExpiredHandler: ((message: string) => void) | null = null;
let last401At = 0;

export function registerAuthExpiredHandler(handler: (message: string) => void) {
  authExpiredHandler = handler;
}

type NetworkListener = (isOffline: boolean) => void;
const networkListeners = new Set<NetworkListener>();
let currentOffline = false;
let lastOfflineError: string | null = null;
let verifyInFlight: Promise<boolean> | null = null;
let appHydrated = false;
const APP_BOOT_AT = Date.now();

function formatShortError(err: unknown): string {
  if (!err) return 'Unknown network error';
  const e = err as { name?: string; message?: string; code?: string };
  const name = (e.code || e.name || 'Error').toString().trim();
  const msg = (e.message || '').toString().replace(/\s+/g, ' ').trim();
  const combined = msg && !msg.startsWith(name) ? `${name}: ${msg}` : msg || name;
  return combined.slice(0, 96);
}

export function getLastOfflineError(): string | null {
  return lastOfflineError;
}

export function setAppHydrated(ready: boolean) {
  appHydrated = ready;
}

export function setNetworkOffline(offline: boolean) {
  if (!offline) {
    lastOfflineError = null;
  }
  if (currentOffline === offline) return;
  currentOffline = offline;
  networkListeners.forEach((fn) => fn(offline));
}

export function subscribeNetworkState(listener: NetworkListener): () => void {
  networkListeners.add(listener);
  listener(currentOffline);
  return () => {
    networkListeners.delete(listener);
  };
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      const timeoutErr = new Error(`Timed out after ${timeoutMs}ms (${label})`);
      timeoutErr.name = 'TimeoutError';
      reject(timeoutErr);
    }, timeoutMs);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

/**
 * Actively probes the live backend without AbortController/signal or extra Cache-Control headers.
 * Falls back to plain axios (XMLHttpRequest on RN) if fetch() throws on Hermes/Android.
 */
export async function checkServerReachability(timeoutMs = 8000): Promise<boolean> {
  const url = `${getApiBaseUrl()}/settings/maintenance-status?t=${Date.now()}`;
  let fetchErrStr = '';

  // Primary probe: minimal clean fetch with Promise.race timeout (no AbortController quirks)
  try {
    const res = await withTimeout(fetch(url, { method: 'GET' }), timeoutMs, 'fetch');
    if (typeof res.status === 'number' && res.status > 0 && res.status < 600) {
      setNetworkOffline(false);
      return true;
    }
    fetchErrStr = `Unexpected status ${String(res.status)}`;
  } catch (err) {
    fetchErrStr = formatShortError(err);
  }

  // Fallback probe: bare axios (uses XMLHttpRequest on React Native, zero interceptor recursion)
  try {
    const axRes = await axios.get(url, { timeout: timeoutMs });
    if (typeof axRes.status === 'number' && axRes.status > 0 && axRes.status < 600) {
      setNetworkOffline(false);
      return true;
    }
    lastOfflineError = `${fetchErrStr} | XHR status ${String(axRes.status)}`;
    return false;
  } catch (axErr: unknown) {
    const respStatus = (axErr as { response?: { status?: number } })?.response?.status;
    if (typeof respStatus === 'number' && respStatus > 0 && respStatus < 600) {
      // Server responded (e.g. 403/429/503) — internet & server ARE reachable
      setNetworkOffline(false);
      return true;
    }
    const axErrStr = formatShortError(axErr);
    lastOfflineError = fetchErrStr ? `${fetchErrStr} | ${axErrStr}` : axErrStr;
    return false;
  }
}

function scheduleOfflineVerification() {
  // Ignore errors while the app is still hydrating / redirecting unauthenticated users
  if (!appHydrated || Date.now() - APP_BOOT_AT < 2500) return;
  if (verifyInFlight) return;
  verifyInFlight = (async () => {
    try {
      const waitMs = Math.max(0, 2500 - (Date.now() - APP_BOOT_AT));
      if (waitMs > 0) {
        await new Promise((r) => setTimeout(r, waitMs));
      }
      const firstTry = await checkServerReachability(8000);
      if (firstTry) {
        setNetworkOffline(false);
        return true;
      }
      // Second confirmation check after brief delay to avoid false positives on transient resets
      await new Promise((r) => setTimeout(r, 1200));
      const secondTry = await checkServerReachability(8000);
      setNetworkOffline(!secondTry);
      return secondTry;
    } finally {
      verifyInFlight = null;
    }
  })();
}

export const apiClient = axios.create({
  baseURL: getApiBaseUrl(),
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use(async (config) => {
  const identityHeaders = getClientIdentityHeaders();
  Object.entries(identityHeaders).forEach(([key, value]) => {
    config.headers[key] = value;
  });
  try {
    const token = await SecureStore.getItemAsync('niyansh_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    // SecureStore unavailable before initialization
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => {
    setNetworkOffline(false);
    return response;
  },
  async (error) => {
    const status = error?.response?.status;
    const hadAuthHeader = Boolean(error?.config?.headers?.Authorization);

    const errCode = String(error?.code || '');
    const isCanceledOrTimeout =
      errCode === 'ECONNABORTED' ||
      errCode === 'ERR_CANCELED' ||
      axios.isCancel(error) ||
      /timeout/i.test(String(error?.message || ''));

    if (!error?.response) {
      // Never flash offline banner blindly on boot, DNS hiccup, timeout, or single socket reset;
      // actively probe maintenance-status twice before surfacing the banner.
      if (!isCanceledOrTimeout && (errCode === 'ERR_NETWORK' || errCode === '')) {
        scheduleOfflineVerification();
      }
    } else if (status === 401 && hadAuthHeader) {
      try {
        await SecureStore.deleteItemAsync('niyansh_token');
      } catch {
        // ignore
      }
      const now = Date.now();
      if (authExpiredHandler && now - last401At > 3000) {
        last401At = now;
        authExpiredHandler('Session expired, please sign in again.');
      }
    }

    return Promise.reject(error);
  }
);
