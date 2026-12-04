import { useEffect } from 'react';

let activeLockCount = 0;
let savedScrollY = 0;
let savedStyles = null;

/**
 * Acquires a reference-counted background body scroll lock and pauses Lenis smooth scroll.
 * Safe for stacked modals; returns a release callback.
 */
export function acquireBodyScrollLock() {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  let released = false;

  if (activeLockCount === 0) {
    savedScrollY = window.scrollY || window.pageYOffset || 0;
    const html = document.documentElement;
    const body = document.body;

    savedStyles = {
      htmlOverflow: html.style.overflow,
      htmlOverscroll: html.style.overscrollBehavior,
      htmlScrollBehavior: html.style.scrollBehavior,
      bodyOverflow: body.style.overflow,
      bodyOverscroll: body.style.overscrollBehavior,
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyLeft: body.style.left,
      bodyRight: body.style.right,
      bodyWidth: body.style.width,
    };

    try {
      window.__npLenis?.stop?.();
    } catch (_) {}

    html.classList.add('np-modal-open');
    body.classList.add('np-modal-open');
    html.style.overflow = 'hidden';
    html.style.overscrollBehavior = 'none';
    body.style.overflow = 'hidden';
    body.style.overscrollBehavior = 'none';
    body.style.position = 'fixed';
    body.style.top = `-${savedScrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';
  }

  activeLockCount += 1;

  return () => {
    if (released) return;
    released = true;
    activeLockCount = Math.max(0, activeLockCount - 1);

    if (activeLockCount === 0 && savedStyles) {
      const targetY = savedScrollY;
      const html = document.documentElement;
      const body = document.body;
      const prev = savedStyles;
      savedStyles = null;

      html.classList.remove('np-modal-open');
      body.classList.remove('np-modal-open');

      html.style.overflow = prev.htmlOverflow;
      html.style.overscrollBehavior = prev.htmlOverscroll;
      // Force instant restore so `scroll-behavior: smooth` on html never animates back from top
      html.style.scrollBehavior = 'auto';

      body.style.overflow = prev.bodyOverflow;
      body.style.overscrollBehavior = prev.bodyOverscroll;
      body.style.position = prev.bodyPosition;
      body.style.top = prev.bodyTop;
      body.style.left = prev.bodyLeft;
      body.style.right = prev.bodyRight;
      body.style.width = prev.bodyWidth;

      window.scrollTo({ top: targetY, left: 0, behavior: 'instant' });
      html.style.scrollBehavior = prev.htmlScrollBehavior;

      try {
        const lenis = window.__npLenis;
        if (lenis) {
          lenis.dimensions?.resize?.();
          lenis.resize?.();
          lenis.start?.();
          lenis.reset?.();
        }
      } catch (_) {}
    }
  };
}

/**
 * Locks background page scrolling while a modal or bottom-sheet is open.
 * Uses reference-counted fixed body positioning + Lenis pause so neither wheel
 * nor touch can scroll the underlying page behind overlays.
 */
export function useBodyScrollLock(isLocked) {
  useEffect(() => {
    if (!isLocked) return;
    return acquireBodyScrollLock();
  }, [isLocked]);
}
