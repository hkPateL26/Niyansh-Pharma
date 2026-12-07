import React, { useState, useEffect } from 'react';
import { m, useReducedMotion } from 'framer-motion';

export const HERO_EASE_OUT = [0.23, 1, 0.32, 1];

/**
 * Character-by-character typewriter inline span for slide highlights & titles.
 * Uses adaptive speed capped under ~620ms so copy stays readable without feeling slow.
 */
export function TypewriterSpan({
  text = '',
  delayMs = 80,
  speedMs = 24,
  className = '',
  style = {},
  showCursor = true,
}) {
  const prefersReducedMotion = useReducedMotion();
  const safeText = String(text || '');
  const [visibleCount, setVisibleCount] = useState(prefersReducedMotion ? safeText.length : 0);
  const [done, setDone] = useState(Boolean(prefersReducedMotion));

  useEffect(() => {
    if (!safeText) {
      setVisibleCount(0);
      setDone(true);
      return undefined;
    }
    if (prefersReducedMotion) {
      setVisibleCount(safeText.length);
      setDone(true);
      return undefined;
    }

    setVisibleCount(0);
    setDone(false);

    // Cap total typing duration so long product names finish briskly before next slide
    const adaptiveStepMs = Math.max(12, Math.min(speedMs, Math.floor(620 / Math.max(1, safeText.length))));
    let intervalId = null;
    let fadeDoneTimer = null;

    const startTimer = setTimeout(() => {
      let idx = 0;
      intervalId = setInterval(() => {
        idx += 1;
        setVisibleCount(idx);
        if (idx >= safeText.length) {
          clearInterval(intervalId);
          fadeDoneTimer = setTimeout(() => setDone(true), 450);
        }
      }, adaptiveStepMs);
    }, delayMs);

    return () => {
      clearTimeout(startTimer);
      if (intervalId) clearInterval(intervalId);
      if (fadeDoneTimer) clearTimeout(fadeDoneTimer);
    };
  }, [safeText, delayMs, speedMs, prefersReducedMotion]);

  return (
    <span className={className} style={style}>
      {safeText.slice(0, visibleCount)}
      {showCursor && !done && !prefersReducedMotion && (
        <span className="np-hero-type-caret" aria-hidden="true" />
      )}
    </span>
  );
}

/**
 * Zero-CLS kinetic hero headline: renders a hidden static clone to lock exact multi-line footprint
 * while lead text and teal highlight phrase reveal via clean upward masked glide (no jittery cursor).
 */
export function HeroAnimatedHeadline({
  lead = '',
  highlight = '',
  tail = '',
  style = {},
}) {
  const prefersReducedMotion = useReducedMotion();
  const cleanLead = String(lead || '').trim();
  const cleanHighlight = String(highlight || '').trim();
  const cleanTail = String(tail || '').trim();

  if (prefersReducedMotion) {
    return (
      <h1 style={style}>
        {cleanLead && <>{cleanLead} </>}
        <span style={{ color: '#5eead4' }}>{cleanHighlight}</span>
        {cleanTail && <> {cleanTail}</>}
      </h1>
    );
  }

  return (
    <div style={{ position: 'relative' }}>
      {/* Invisible footprint locks exact line-height before animation starts (0.000 CLS) */}
      <h1
        style={{
          ...style,
          visibility: 'hidden',
          pointerEvents: 'none',
          userSelect: 'none',
        }}
        aria-hidden="true"
      >
        {cleanLead && <>{cleanLead} </>}
        <span>{cleanHighlight}</span>
        {cleanTail && <> {cleanTail}</>}
      </h1>

      <h1
        style={{
          ...style,
          position: 'absolute',
          inset: 0,
          margin: 0,
        }}
        aria-label={[cleanLead, cleanHighlight, cleanTail].filter(Boolean).join(' ')}
      >
        {cleanLead && (
          <m.span
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.34, ease: HERO_EASE_OUT }}
            style={{ display: 'inline-block' }}
          >
            {cleanLead}{' '}
          </m.span>
        )}
        {cleanHighlight && (
          <m.span
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.38, delay: cleanLead ? 0.06 : 0, ease: HERO_EASE_OUT }}
            style={{ color: '#5eead4', display: 'inline-block' }}
          >
            {cleanHighlight}
          </m.span>
        )}
        {cleanTail && (
          <m.span
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.34, delay: 0.12, ease: HERO_EASE_OUT }}
            style={{ display: 'inline-block' }}
          >
            {' '}{cleanTail}
          </m.span>
        )}
      </h1>
    </div>
  );
}
