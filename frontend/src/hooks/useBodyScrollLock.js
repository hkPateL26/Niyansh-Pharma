import { useEffect } from 'react';

let activeLockCount = 0;
let savedStyles = null;
let wheelGuardHandler = null;
let touchStartY = 0;
let touchStartHandler = null;
let touchMoveGuardHandler = null;

function canScrollInDirection(el, deltaY) {
  let node = el instanceof Element ? el : null;
  while (node && node !== document.body && node !== document.documentElement) {
    const dialogRoot = node.closest?.(
      '[role="dialog"], [aria-modal="true"], .modal-content-card, .admin-modal-card, .np-modal-shell, .sidebar-panel, .np-vaul-drawer, .ai-chat-window'
    );
    if (!dialogRoot) break;

    const style = window.getComputedStyle(node);
    const overflowY = style.overflowY;
    if ((overflowY === 'auto' || overflowY === 'scroll') && node.scrollHeight > node.clientHeight + 1) {
      if (deltaY < 0 && node.scrollTop > 0) return true;
      if (deltaY > 0 && node.scrollTop + node.clientHeight < node.scrollHeight - 1) return true;
    }
    node = node.parentElement;
  }
  return false;
}

/**
 * Acquires a reference-counted background body scroll lock and pauses Lenis smooth scroll
 * without translating document.body (which avoids viewport-bottom fixed backdrop gaps).
 */
export function acquireBodyScrollLock() {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {};
  }

  let released = false;

  if (activeLockCount === 0) {
    const html = document.documentElement;
    const body = document.body;
    const scrollbarWidth = Math.max(0, window.innerWidth - html.clientWidth);

    savedStyles = {
      htmlOverflow: html.style.overflow,
      htmlOverscroll: html.style.overscrollBehavior,
      bodyOverflow: body.style.overflow,
      bodyOverscroll: body.style.overscrollBehavior,
      bodyPaddingRight: body.style.paddingRight,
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
    if (scrollbarWidth > 0) {
      const currentPad = parseFloat(window.getComputedStyle(body).paddingRight) || 0;
      body.style.paddingRight = `${currentPad + scrollbarWidth}px`;
    }

    wheelGuardHandler = (e) => {
      if (!canScrollInDirection(e.target, e.deltaY)) {
        e.preventDefault();
      }
    };
    touchStartHandler = (e) => {
      if (e.touches && e.touches.length > 0) {
        touchStartY = e.touches[0].clientY;
      }
    };
    touchMoveGuardHandler = (e) => {
      if (!e.touches || e.touches.length !== 1) return;
      const deltaY = touchStartY - e.touches[0].clientY;
      if (!canScrollInDirection(e.target, deltaY)) {
        e.preventDefault();
      }
    };

    window.addEventListener('wheel', wheelGuardHandler, { passive: false, capture: true });
    window.addEventListener('touchstart', touchStartHandler, { passive: true, capture: true });
    window.addEventListener('touchmove', touchMoveGuardHandler, { passive: false, capture: true });
  }

  activeLockCount += 1;

  return () => {
    if (released) return;
    released = true;
    activeLockCount = Math.max(0, activeLockCount - 1);

    if (activeLockCount === 0 && savedStyles) {
      const html = document.documentElement;
      const body = document.body;
      const prev = savedStyles;
      savedStyles = null;

      if (wheelGuardHandler) {
        window.removeEventListener('wheel', wheelGuardHandler, { capture: true });
        wheelGuardHandler = null;
      }
      if (touchStartHandler) {
        window.removeEventListener('touchstart', touchStartHandler, { capture: true });
        touchStartHandler = null;
      }
      if (touchMoveGuardHandler) {
        window.removeEventListener('touchmove', touchMoveGuardHandler, { capture: true });
        touchMoveGuardHandler = null;
      }

      html.classList.remove('np-modal-open');
      body.classList.remove('np-modal-open');

      html.style.overflow = prev.htmlOverflow;
      html.style.overscrollBehavior = prev.htmlOverscroll;
      body.style.overflow = prev.bodyOverflow;
      body.style.overscrollBehavior = prev.bodyOverscroll;
      body.style.paddingRight = prev.bodyPaddingRight;

      try {
        const lenis = window.__npLenis;
        if (lenis) {
          lenis.dimensions?.resize?.();
          lenis.resize?.();
          lenis.start?.();
        }
      } catch (_) {}
    }
  };
}

/**
 * Locks background page scrolling while a modal or bottom-sheet is open.
 */
export function useBodyScrollLock(isLocked) {
  useEffect(() => {
    if (!isLocked) return;
    return acquireBodyScrollLock();
  }, [isLocked]);
}
