import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

let isRegistered = false;

export function ensureScrollTrigger() {
  if (typeof window === 'undefined') return ScrollTrigger;
  if (!isRegistered) {
    gsap.registerPlugin(ScrollTrigger);
    ScrollTrigger.config({ ignoreMobileResize: true });
    isRegistered = true;
  }
  return ScrollTrigger;
}

export function isReducedMotion() {
  if (typeof window === 'undefined') return true;
  return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

export function isDesktopMotionEligible() {
  if (typeof window === 'undefined') return false;
  return (
    !isReducedMotion() &&
    Boolean(window.matchMedia?.('(min-width: 1024px)').matches)
  );
}

export function refreshScrollEngine() {
  if (typeof window === 'undefined') return;
  ensureScrollTrigger();
  window.requestAnimationFrame(() => {
    ScrollTrigger.refresh();
  });
}

/**
 * Syncs Lenis smooth scrolling with GSAP ScrollTrigger and updates lightweight
 * CSS custom properties (--np-scroll-progress, --np-scroll-dir) with zero React rerenders.
 */
export function attachLenisScrollSync(lenis) {
  if (!lenis || typeof window === 'undefined') return () => {};
  ensureScrollTrigger();

  const rootStyle = document.documentElement.style;
  rootStyle.setProperty('--np-scroll-progress', '0');
  rootStyle.setProperty('--np-scroll-dir', '1');
  let lastScrolledState = false;
  document.documentElement.dataset.npScrolled = 'false';

  const onLenisScroll = ({ scroll = 0, progress = 0, direction = 1, velocity = 0 }) => {
    ScrollTrigger.update();
    const clampedProgress = Math.max(0, Math.min(1, Number(progress) || 0));
    rootStyle.setProperty('--np-scroll-progress', clampedProgress.toFixed(4));
    rootStyle.setProperty('--np-scroll-dir', String(direction >= 0 ? 1 : -1));
    rootStyle.setProperty('--np-scroll-velocity', Math.min(2, Math.abs(Number(velocity) || 0) / 25).toFixed(3));

    const isScrolled = Number(scroll) > 64;
    if (isScrolled !== lastScrolledState) {
      lastScrolledState = isScrolled;
      document.documentElement.dataset.npScrolled = isScrolled ? 'true' : 'false';
    }
  };

  const unsubscribeLenis = lenis.on('scroll', onLenisScroll);

  const tick = (time) => {
    lenis.raf(time * 1000);
  };
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);

  return () => {
    if (typeof unsubscribeLenis === 'function') {
      unsubscribeLenis();
    }
    gsap.ticker.remove(tick);
    rootStyle.removeProperty('--np-scroll-progress');
    rootStyle.removeProperty('--np-scroll-dir');
    rootStyle.removeProperty('--np-scroll-velocity');
    delete document.documentElement.dataset.npScrolled;
  };
}

export { gsap, ScrollTrigger };
