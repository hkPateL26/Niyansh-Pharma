import React, { useEffect, useRef } from 'react';
import { m, useInView, useReducedMotion } from 'framer-motion';
import clsx from 'clsx';
import { gsap, ensureScrollTrigger, isReducedMotion } from '../utils/scrollEngine';

const ENTERPRISE_EASE = [0.16, 1, 0.3, 1];

export function EnterpriseReveal({
  children,
  className = '',
  delay = 0,
  y = 10,
  style = undefined,
}) {
  return (
    <m.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.14 }}
      transition={{ duration: 0.28, delay, ease: ENTERPRISE_EASE }}
      className={clsx(className)}
      style={style}
    >
      {children}
    </m.div>
  );
}

export function EnterpriseSurface({
  children,
  className = '',
  style = undefined,
  onClick = undefined,
}) {
  return (
    <m.div
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.985 }}
      transition={{ duration: 0.16, ease: ENTERPRISE_EASE }}
      className={clsx('card', className)}
      style={style}
      onClick={onClick}
    >
      {children}
    </m.div>
  );
}

export function EnterpriseStaggerItem({
  children,
  index = 0,
  className = '',
  style = undefined,
}) {
  // GSK-inspired crisp 50ms stagger rhythm capped so deep grids stay responsive
  const safeDelay = Math.min(index * 0.05, 0.25);
  return (
    <m.div
      initial={{ opacity: 0, y: 10 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.26, delay: safeDelay, ease: ENTERPRISE_EASE }}
      className={clsx(className)}
      style={style}
    >
      {children}
    </m.div>
  );
}

/**
 * J&J-inspired word-by-word masked headline reveal.
 * Renders cleanly at 0ms when prefers-reduced-motion is enabled.
 */
export function SplitWordReveal({
  text = '',
  as: Tag = 'h2',
  className = '',
  style = undefined,
  wordDelay = 0.035,
}) {
  const prefersReduced = useReducedMotion();
  const headingRef = useRef(null);
  const isInView = useInView(headingRef, { once: true, amount: 0.05 });
  const safeText = String(text || '').trim();
  const words = safeText ? safeText.split(/\s+/) : [];

  if (prefersReduced || words.length === 0) {
    return (
      <Tag className={className} style={style}>
        {safeText}
      </Tag>
    );
  }

  return (
    <Tag ref={headingRef} className={clsx('np-split-headline', className)} style={style}>
      {words.map((word, idx) => (
        <React.Fragment key={`${word}-${idx}`}>
          <span className="np-word-mask">
            <m.span
              className="np-word-inner"
              initial={{ y: '100%', opacity: 0 }}
              animate={isInView ? { y: '0%', opacity: 1 } : { y: '100%', opacity: 0 }}
              transition={{
                duration: 0.36,
                delay: Math.min(idx * wordDelay, 0.28),
                ease: ENTERPRISE_EASE,
              }}
            >
              {word}
            </m.span>
          </span>
          {idx < words.length - 1 ? ' ' : null}
        </React.Fragment>
      ))}
    </Tag>
  );
}

/**
 * BioNTech / J&J desktop-only GSAP ScrollTrigger scrub wrapper.
 * Supports subtle parallax Y translation and image zoom-settle without touching mobile scroll.
 */
export function ScrollScrubParallax({
  children,
  className = '',
  style = undefined,
  yFrom = -18,
  yTo = 18,
  scaleFrom = 1,
  scaleTo = 1,
  scrub = true,
  once = false,
}) {
  const containerRef = useRef(null);
  const targetRef = useRef(null);

  useEffect(() => {
    if (typeof window === 'undefined' || isReducedMotion()) return undefined;
    if (!containerRef.current || !targetRef.current) return undefined;

    ensureScrollTrigger();
    const mm = gsap.matchMedia();

    mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
      const ctx = gsap.context(() => {
        gsap.fromTo(
          targetRef.current,
          { yPercent: yFrom, scale: scaleFrom },
          {
            yPercent: yTo,
            scale: scaleTo,
            ease: 'none',
            scrollTrigger: {
              trigger: containerRef.current,
              start: 'top bottom',
              end: once ? 'top 38%' : 'bottom top',
              scrub: once ? 1.2 : scrub,
              once,
            },
          }
        );
      }, containerRef);

      return () => ctx.revert();
    });

    return () => mm.revert();
  }, [yFrom, yTo, scaleFrom, scaleTo, scrub, once]);

  return (
    <div ref={containerRef} className={clsx('np-parallax-frame', className)} style={style}>
      <div ref={targetRef} className="np-parallax-inner">
        {children}
      </div>
    </div>
  );
}

/**
 * Top reading/story scroll progress bar driven by --np-scroll-progress CSS variable.
 */
export function ScrollProgressBar({ className = '', style = undefined }) {
  return (
    <div
      className={clsx('np-scroll-progress-track', className)}
      style={style}
      aria-hidden="true"
    >
      <div className="np-scroll-progress-fill" />
    </div>
  );
}

/**
 * Sticky split column wrapper for pharma storytelling sections.
 */
export function ScrollStickyRail({ children, className = '', style = undefined }) {
  return (
    <div className={clsx('np-sticky-rail', className)} style={style}>
      {children}
    </div>
  );
}
