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
      // Only trigger global offline banner on genuine network loss (never single-request timeouts or cancels)
      if (!isCanceledOrTimeout && (errCode === 'ERR_NETWORK' || errCode === '')) {
        setNetworkOffline(true);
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
