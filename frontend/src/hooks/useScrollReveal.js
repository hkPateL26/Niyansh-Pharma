import { useEffect } from 'react';

/**
 * useScrollReveal
 * High-performance, zero-dependency scroll reveal animation hook.
 * Adds .is-revealed class to elements with .pharma-reveal as they scroll into view.
 * Automatically reveals all elements immediately under prefers-reduced-motion.
 */
export default function useScrollReveal(dependency) {
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const revealAll = () => {
      document.querySelectorAll('.pharma-reveal:not(.is-revealed)').forEach((el) => {
        el.classList.add('is-revealed');
      });
    };

    const reducedMotion = Boolean(
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    );

    if (reducedMotion || !('IntersectionObserver' in window)) {
      revealAll();
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-revealed');
            observer.unobserve(entry.target);
          }
        });
      },
      {
        rootMargin: '0px 0px -36px 0px',
        threshold: 0.08,
      }
    );

    const observePending = () => {
      document.querySelectorAll('.pharma-reveal:not(.is-revealed)').forEach((el) => {
        observer.observe(el);
      });
    };

    observePending();

    // Watch for async-rendered cards/sections added after initial mount
    const mutationObserver =
      typeof MutationObserver !== 'undefined'
        ? new MutationObserver(() => observePending())
        : null;

    if (mutationObserver && document.body) {
      mutationObserver.observe(document.body, { childList: true, subtree: true });
    }

    return () => {
      observer.disconnect();
      mutationObserver?.disconnect();
    };
  }, [dependency]);
}
