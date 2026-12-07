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

// Optional explicit API host override via VITE_API_URL (defaults to same-origin /api on GoDaddy)
const EXPLICIT_API_HOST = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

if (EXPLICIT_API_HOST) {
  const originalFetch = window.fetch.bind(window);
  window.fetch = (...args) => {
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

    const targetUrl = `${EXPLICIT_API_HOST}${apiPath}`;
    if (typeof Request !== 'undefined' && resource instanceof Request) {
      return originalFetch(new Request(targetUrl, resource));
    }
    return originalFetch(targetUrl, config);
  };
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Keep PWA Service Worker fresh across deployments and auto-reload once when a new worker activates
if (typeof window !== 'undefined' && 'serviceWorker' in navigator && import.meta.env.PROD) {
  let swReloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (swReloaded) return;
    swReloaded = true;
    try {
      const lastReload = Number(sessionStorage.getItem('np_sw_reload_at') || 0);
      if (Date.now() - lastReload < 10000) return;
      sessionStorage.setItem('np_sw_reload_at', String(Date.now()));
    } catch (_) {}
    window.location.reload();
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none' })
      .then((reg) => {
        reg.update().catch(() => {});
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            reg.update().catch(() => {});
          }
        });
      })
      .catch(() => {});
  });
}
