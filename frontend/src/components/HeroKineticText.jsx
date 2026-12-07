import React, { useState, useEffect } from 'react';
import { m, useReducedMotion } from 'framer-motion';

export const HERO_EASE_OUT = [0.23, 1, 0.32, 1];

/**
 * Character-by-character typewriter inline span for slide highlights & titles.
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
 * Clean normal-flow kinetic hero headline (no absolute positioning, never overlaps subtitle).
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
    <m.h1
      style={style}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: HERO_EASE_OUT }}
    >
      {cleanLead && <>{cleanLead} </>}
      {cleanHighlight && <span style={{ color: '#5eead4' }}>{cleanHighlight}</span>}
      {cleanTail && <> {cleanTail}</>}
    </m.h1>
  );
}
