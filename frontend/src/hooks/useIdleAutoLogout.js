import { useEffect, useRef } from 'react';

/**
 * Multi-tab synchronized idle auto-logout hook.
 * Tracks mouse, keyboard, touch, scroll, and visibility wakeups.
 */
export function useIdleAutoLogout({
  enabled,
  timeoutMs,
  warningBeforeMs = 60 * 1000,
  storageKey,
  onWarn,
  onTimeout,
}) {
  const onWarnRef = useRef(onWarn);
  const onTimeoutRef = useRef(onTimeout);
  onWarnRef.current = onWarn;
  onTimeoutRef.current = onTimeout;

  useEffect(() => {
    if (!enabled || !timeoutMs || !storageKey) return;

    const nowInit = Date.now();
    // Seed/refresh on activation so a stale timestamp from an old session never logs out immediately
    try {
      const existing = Number(localStorage.getItem(storageKey) || 0);
      if (!existing || nowInit - existing >= timeoutMs) {
        localStorage.setItem(storageKey, String(nowInit));
      }
    } catch (_) {}

    let lastWriteAt = nowInit;
    let lastActivityAt = nowInit;
    let warned = false;
    let loggedOut = false;

    const getLastActivity = () => {
      try {
        const stored = Number(localStorage.getItem(storageKey) || 0);
        if (stored > lastActivityAt) {
          lastActivityAt = stored;
          warned = false;
        }
      } catch (_) {}
      return lastActivityAt;
    };

    const triggerLogout = () => {
      if (loggedOut) return;
      loggedOut = true;
      try {
        localStorage.removeItem(storageKey);
      } catch (_) {}
      onTimeoutRef.current?.();
    };

    const recordActivity = () => {
      if (loggedOut) return;
      const now = Date.now();
      const latest = getLastActivity();
      if (now - latest >= timeoutMs) {
        triggerLogout();
        return;
      }
      lastActivityAt = now;
      warned = false;
      if (now - lastWriteAt >= 10000) {
        lastWriteAt = now;
        try {
          localStorage.setItem(storageKey, String(now));
        } catch (_) {}
      }
    };

    const checkIdle = () => {
      if (loggedOut) return;
      const now = Date.now();
      const latest = getLastActivity();
      const elapsed = now - latest;

      if (elapsed >= timeoutMs) {
        triggerLogout();
      } else if (warningBeforeMs > 0 && elapsed >= timeoutMs - warningBeforeMs && !warned) {
        warned = true;
        onWarnRef.current?.();
      }
    };

    const handleStorage = (e) => {
      if (e.key !== storageKey) return;
      if (e.newValue === null) {
        triggerLogout();
      } else {
        const ts = Number(e.newValue || 0);
        if (ts > lastActivityAt) {
          lastActivityAt = ts;
          warned = false;
        }
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkIdle();
      }
    };

    const events = ['mousedown', 'keydown', 'touchstart', 'scroll', 'click', 'mousemove'];
    events.forEach((evt) => window.addEventListener(evt, recordActivity, { passive: true }));
    window.addEventListener('storage', handleStorage);
    document.addEventListener('visibilitychange', handleVisibility);

    const intervalId = window.setInterval(checkIdle, 15000);

    return () => {
      window.clearInterval(intervalId);
      events.forEach((evt) => window.removeEventListener(evt, recordActivity));
      window.removeEventListener('storage', handleStorage);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [enabled, timeoutMs, warningBeforeMs, storageKey]);
}
