import React, { useEffect, useRef, useCallback, useImperativeHandle, forwardRef } from 'react';

/**
 * Cloudflare Turnstile Widget (Managed Mode)
 * -------------------------------------------
 * Lightweight, reusable, in-form widget — NOT a fullscreen overlay.
 * Loads the Turnstile script exactly once and renders an explicit widget.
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

    const timer = setTimeout(() => reject(new Error('turnstile-load-timeout')), 10000);

    const handleLoad = () => {
      if (window.turnstile) {
        clearTimeout(timer);
        resolve(window.turnstile);
      } else {
        clearTimeout(timer);
        reject(new Error('turnstile-missing-after-load'));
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
      script.addEventListener('error', () => {
        clearTimeout(timer);
        reject(new Error('turnstile-script-error'));
      }, { once: true });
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

  // Keep latest callbacks without re-rendering the widget
  useEffect(() => {
    callbacksRef.current = { onVerify, onExpire, onError };
  }, [onVerify, onExpire, onError]);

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
          callback: (token) => {
            tokenRef.current = token;
            if (callbacksRef.current.onVerify) callbacksRef.current.onVerify(token);
          },
          'expired-callback': () => {
            tokenRef.current = null;
            if (callbacksRef.current.onExpire) callbacksRef.current.onExpire();
          },
          'error-callback': () => {
            tokenRef.current = null;
            if (callbacksRef.current.onError) callbacksRef.current.onError();
          },
        });
      })
      .catch((err) => {
        if (cancelled) return;
        // Surface load errors (offline, CSP, blocked) to the host form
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
      ref={containerRef}
      className={`cf-turnstile-host ${className}`.trim()}
      style={{ minHeight: 65, ...style }}
      aria-label="Cloudflare security verification"
    />
  );
});

export default TurnstileWidget;
