import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import '@fontsource/plus-jakarta-sans/800.css';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-sans/700.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/700.css';
import App from './App.jsx';
import './index.css';
import './styles/ui-upgrades.css';
import { initGlobalHaptics } from './utils/hapticEngine';
import './hooks/usePwaInstall';

// Initialize Global Haptic Touch Engine for PWA & Mobile Web
initGlobalHaptics();

// Same-origin GoDaddy MySQL API first in production, with automatic failover to cloud API host if Apache returns non-JSON
const FALLBACK_CLOUD_API_HOST = 'https://pharma-bay-two.vercel.app';
const EXPLICIT_API_HOST = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

const originalFetch = window.fetch.bind(window);

const buildApiTarget = (host, apiPath) => (host ? `${host}${apiPath}` : apiPath);

const shouldFailoverResponse = (res) => {
  if (!res) return true;
  if (res.status === 502 || res.status === 503 || res.status === 504) return true;
  if (!res.ok) {
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    // Apache/cPanel/static-host 403/404 pages return HTML instead of JSON API responses
    if (!contentType.includes('application/json')) return true;
  }
  return false;
};

window.fetch = async (...args) => {
  const [resource, config] = args;
  const isLocal =
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

  let apiPath = null;
  if (typeof resource === 'string' && resource.startsWith('/api') && !resource.includes('.php')) {
    apiPath = resource;
  } else if (
    typeof Request !== 'undefined' &&
    resource instanceof Request &&
    typeof window !== 'undefined' &&
    resource.url.startsWith(window.location.origin + '/api') &&
    !resource.url.includes('.php')
  ) {
    apiPath = resource.url.replace(window.location.origin, '');
  }

  if (isLocal || !apiPath) {
    return originalFetch(resource, config);
  }

  const candidateHosts = [];
  if (EXPLICIT_API_HOST) {
    candidateHosts.push(EXPLICIT_API_HOST);
    if (!candidateHosts.includes('')) candidateHosts.push('');
    if (!candidateHosts.includes(FALLBACK_CLOUD_API_HOST)) candidateHosts.push(FALLBACK_CLOUD_API_HOST);
  } else {
    // Prefer same-origin (/api -> GoDaddy MySQL Node.js App) first, fail over to cloud backup if needed
    candidateHosts.push('');
    if (FALLBACK_CLOUD_API_HOST) candidateHosts.push(FALLBACK_CLOUD_API_HOST);
  }

  const callHost = (host, reqResource, reqConfig) => {
    const targetUrl = buildApiTarget(host, apiPath);
    if (typeof Request !== 'undefined' && reqResource instanceof Request) {
      return originalFetch(new Request(targetUrl, reqResource));
    }
    return originalFetch(targetUrl, reqConfig);
  };

  let lastResponse = null;
  let lastError = null;

  for (let i = 0; i < candidateHosts.length; i++) {
    const host = candidateHosts[i];
    const hasBackup = i < candidateHosts.length - 1;
    const clonedReq =
      hasBackup && typeof Request !== 'undefined' && resource instanceof Request
        ? resource.clone()
        : resource;

    try {
      const res = await callHost(host, clonedReq, config);
      if (!shouldFailoverResponse(res) || !hasBackup) {
        return res;
      }
      lastResponse = res;
    } catch (err) {
      lastError = err;
      if (!hasBackup) {
        throw err;
      }
    }
  }

  if (lastResponse) return lastResponse;
  throw lastError || new Error('API request failed');
};

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
