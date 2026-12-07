import React, { useState, useEffect, useMemo } from 'react';
import { m, useReducedMotion } from 'framer-motion';

export const HERO_EASE_OUT = [0.23, 1, 0.32, 1];

/**
 * Character-by-character typewriter inline span (retained for auxiliary usage).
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
 * Enterprise-grade masked word-by-word reveal headline (Apple / Linear / Stripe style).
 * Normal document flow (0.000 CLS, zero overlap) with GPU-composited transform + opacity
 * and shrinking organic stagger wave.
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

  const words = useMemo(() => {
    const out = [];
    if (cleanLead) {
      cleanLead.split(/\s+/).forEach((w) => out.push({ text: w, isHighlight: false }));
    }
    if (cleanHighlight) {
      cleanHighlight.split(/\s+/).forEach((w) => out.push({ text: w, isHighlight: true }));
    }
    if (cleanTail) {
      cleanTail.split(/\s+/).forEach((w) => out.push({ text: w, isHighlight: false }));
    }
    return out;
  }, [cleanLead, cleanHighlight, cleanTail]);

  if (prefersReducedMotion) {
    return (
      <h1 style={style}>
        {cleanLead && <>{cleanLead} </>}
        {cleanHighlight && <span style={{ color: '#5eead4' }}>{cleanHighlight}</span>}
        {cleanTail && <> {cleanTail}</>}
      </h1>
    );
  }

  return (
    <h1
      style={style}
      aria-label={[cleanLead, cleanHighlight, cleanTail].filter(Boolean).join(' ')}
    >
      {words.map((item, idx) => {
        // Organic shrinking delay curve: fast wave, capped at ~240ms
        const wordDelay = idx === 0 ? 0 : Math.min(0.24, idx * 0.036 - idx * idx * 0.0011);
        return (
          <React.Fragment key={`${idx}-${item.text}`}>
            <span
              style={{
                display: 'inline-block',
                overflow: 'hidden',
                verticalAlign: 'bottom',
                paddingBottom: '0.08em',
                marginBottom: '-0.08em',
              }}
            >
              <m.span
                initial={{ y: '105%', opacity: 0 }}
                animate={{ y: '0%', opacity: 1 }}
                transition={{
                  duration: 0.38,
                  delay: wordDelay,
                  ease: HERO_EASE_OUT,
                }}
                style={{
                  display: 'inline-block',
                  color: item.isHighlight ? '#5eead4' : 'inherit',
                  willChange: 'transform, opacity',
                }}
              >
                {item.text}
              </m.span>
            </span>
            {idx < words.length - 1 ? ' ' : null}
          </React.Fragment>
        );
      })}
    </h1>
  );
}
