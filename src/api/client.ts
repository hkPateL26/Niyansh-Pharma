import axios from 'axios';
import * as SecureStore from 'expo-secure-store';

const LIVE_BACKEND_ORIGIN = 'https://niyanshpharma.com';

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
let verifyInFlight: Promise<boolean> | null = null;
const APP_BOOT_AT = Date.now();

export function setNetworkOffline(offline: boolean) {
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

/**
 * Actively probes the live backend health endpoint before showing/clearing the offline banner.
 * Returns true if the server is reachable (any HTTP response status < 600).
 */
export async function checkServerReachability(timeoutMs = 6000): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(
      `${getApiBaseUrl()}/settings/maintenance-status?t=${Date.now()}`,
      {
        method: 'GET',
        headers: { 'Cache-Control': 'no-cache' },
        signal: controller.signal,
      }
    );
    const reachable = typeof res.status === 'number' && res.status > 0 && res.status < 600;
    if (reachable) {
      setNetworkOffline(false);
    }
    return reachable;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

function scheduleOfflineVerification() {
  if (verifyInFlight) return;
  verifyInFlight = (async () => {
    try {
      // Allow cold-start Wi-Fi/DNS/TLS handshake to settle before marking offline
      if (Date.now() - APP_BOOT_AT < 3000) {
        await new Promise((r) => setTimeout(r, 1500));
      }
      const firstTry = await checkServerReachability(5500);
      if (firstTry) {
        setNetworkOffline(false);
        return true;
      }
      // Second confirmation check after brief delay to prevent false positives on transient DNS/socket resets
      await new Promise((r) => setTimeout(r, 1200));
      const secondTry = await checkServerReachability(5500);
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
