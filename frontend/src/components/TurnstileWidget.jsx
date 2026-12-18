import React, { useEffect, useRef, useState, useCallback, useImperativeHandle, forwardRef } from 'react';

/**
 * Cloudflare Turnstile Widget (Managed Mode)
 * -------------------------------------------
 * Lightweight, reusable, in-form widget — NOT a fullscreen overlay.
 * Loads the Turnstile script exactly once and renders an explicit widget.
 *
 * Features:
 *  - Guarantees public SITE_KEY fallback (safe to commit, never a secret).
 *  - Shows visible status: "loading", "blocked/failed", or "widget error".
 *  - retry: 'auto' so Cloudflare auto-retries transient failures.
 *  - Proper cleanup via window.turnstile.remove(widgetId) on unmount.
 *
 * Usage:
 *   <TurnstileWidget onVerify={(token) => setTurnstileToken(token)} />
 *
 * Imperative ref API (optional):
 *   const widgetRef = useRef();
 *   widgetRef.current?.reset();     // after a failed submit
 *   widgetRef.current?.getToken();  // current token (or null)
 *
 * Env:
 *   VITE_CLOUDFLARE_TURNSTILE_SITE_KEY — public site key (safe to commit).
 */

const SCRIPT_ID = 'cloudflare-turnstile-script';
const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

let scriptLoadPromise = null;

function loadTurnstileScript() {
  if (typeof window === 'undefined') return Promise.reject(new Error('no-window'));
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (scriptLoadPromise) return scriptLoadPromise;

  scriptLoadPromise = new Promise((resolve, reject) => {
    let script = document.getElementById(SCRIPT_ID);
    if (!script) {
      script = document.createElement('script');
      script.id = SCRIPT_ID;
      script.src = SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }

    const fail = (err) => {
      clearTimeout(timer);
      scriptLoadPromise = null;
      if (script && !window.turnstile) {
        script.remove();
      }
      reject(err);
    };

    const timer = setTimeout(() => fail(new Error('turnstile-load-timeout')), 12000);

    const handleLoad = () => {
      if (script) script.dataset.loaded = 'true';
      if (window.turnstile) {
        clearTimeout(timer);
        resolve(window.turnstile);
      } else {
        fail(new Error('turnstile-missing-after-load'));
      }
    };

    if (window.turnstile) {
      clearTimeout(timer);
      resolve(window.turnstile);
    } else if (script.dataset.loaded === 'true') {
      // Script finished loading before listener attached
      handleLoad();
    } else {
      script.addEventListener('load', handleLoad, { once: true });
      script.addEventListener('error', () => fail(new Error('turnstile-script-error')), { once: true });
    }
  });

  return scriptLoadPromise;
}

const TurnstileWidget = forwardRef(function TurnstileWidget(
  { onVerify, onExpire, onError, theme = 'auto', className = '', style = {} },
  ref
) {
  const containerRef = useRef(null);
  const widgetIdRef = useRef(null);
  const tokenRef = useRef(null);
  const callbacksRef = useRef({ onVerify, onExpire, onError });
  const [status, setStatus] = useState('loading'); // 'loading' | 'ready' | 'error' | 'failed'

  // Keep latest callbacks without re-rendering the widget
  useEffect(() => {
    callbacksRef.current = { onVerify, onExpire, onError };
  }, [onVerify, onExpire, onError]);

  // Public site key — always resolvable (never commit a secret here).
  const SITE_KEY =
    (typeof import.meta !== 'undefined' &&
      import.meta.env &&
      import.meta.env.VITE_CLOUDFLARE_TURNSTILE_SITE_KEY) ||
    '0x4AAAAAAG0ayYUwbc_3EdbY';

  const reset = useCallback(() => {
    tokenRef.current = null;
    if (window.turnstile && widgetIdRef.current !== null) {
      try {
        window.turnstile.reset(widgetIdRef.current);
      } catch (_) {}
    }
  }, []);

  const getToken = useCallback(() => tokenRef.current, []);

  useImperativeHandle(ref, () => ({ reset, getToken }), [reset, getToken]);

  useEffect(() => {
    let cancelled = false;
    const container = containerRef.current;
    if (!container) return undefined;

    // Clear any pre-existing placeholder content so Turnstile can mount
    container.innerHTML = '';

    loadTurnstileScript()
      .then((turnstile) => {
        if (cancelled) return;
        if (!turnstile || widgetIdRef.current !== null) return;

        widgetIdRef.current = turnstile.render(container, {
          sitekey: SITE_KEY,
          theme,
          retry: 'auto', // Cloudflare will auto-retry transient failures
          'retry-interval': 3000,
          callback: (token) => {
            tokenRef.current = token;
            setStatus('ready');
            if (callbacksRef.current.onVerify) callbacksRef.current.onVerify(token);
          },
          'expired-callback': () => {
            tokenRef.current = null;
            if (callbacksRef.current.onExpire) callbacksRef.current.onExpire();
          },
          'error-callback': (code) => {
            tokenRef.current = null;
            // Surface real error code from Turnstile (e.g., invalid sitekey, network issue)
            console.warn('[turnstile] error-callback fired:', code);
            setStatus('failed');
            if (callbacksRef.current.onError) callbacksRef.current.onError(code);
          },
        });

        // Successfully rendered — mark as interactive (even before token, Turnstile auto-verifies)
        setStatus((prev) => (prev === 'loading' ? 'ready' : prev));
      })
      .catch((err) => {
        if (cancelled) return;
        // Surface load errors (offline, CSP, AdBlock, DNS failure) visibly
        console.warn('[turnstile] script load failed:', err?.message || err);
        setStatus('error');
        if (callbacksRef.current.onError) callbacksRef.current.onError(err);
      });

    return () => {
      cancelled = true;
      if (window.turnstile && widgetIdRef.current !== null) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch (_) {}
        widgetIdRef.current = null;
      }
      tokenRef.current = null;
    };
  }, [SITE_KEY, theme]);

  return (
    <div
      className={`cf-turnstile-wrap ${className}`.trim()}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        margin: '12px 0 4px 0',
        minHeight: 65,
        ...style,
      }}
      aria-label="Cloudflare security verification"
    >
      {/* Actual Turnstile mount target */}
      <div
        ref={containerRef}
        className="cf-turnstile-host"
        style={{ minHeight: 65 }}
      />

      {/* Visible small status (never silent) */}
      {status === 'loading' && (
        <div style={{ fontSize: '0.72rem', color: 'var(--text-light, #94a3b8)', fontWeight: 600 }}>
          Loading security verification…
        </div>
      )}
      {status === 'error' && (
        <div style={{ fontSize: '0.72rem', color: '#ef4444', fontWeight: 700 }}>
          ⚠ Security verification could not load. Check your internet connection or disable AdBlocker, then refresh.
        </div>
      )}
      {status === 'failed' && (
        <div style={{ fontSize: '0.72rem', color: '#ef4444', fontWeight: 700 }}>
          ⚠ Security verification error — retrying automatically. If it persists, refresh the page.
        </div>
      )}
    </div>
  );
});

export default TurnstileWidget;
