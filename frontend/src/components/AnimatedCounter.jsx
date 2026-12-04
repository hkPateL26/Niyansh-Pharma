import React, { useState, useEffect, useRef } from 'react';

/**
 * AnimatedCounter
 * Smoothly animates numbers up from 0 to the target value when scrolled into view.
 * Respects decimals, prefixes, suffixes, and Indian/international number formatting.
 */
export default function AnimatedCounter({
  end = 0,
  duration = 1200,
  prefix = '',
  suffix = '',
  decimals = 0,
  className = '',
  style = {}
}) {
  const targetNumber = typeof end === 'number' ? end : parseFloat(String(end).replace(/[^0-9.]/g, '')) || 0;
  const [displayValue, setDisplayValue] = useState(targetNumber);
  const containerRef = useRef(null);
  const hasAnimatedRef = useRef(false);

  useEffect(() => {
    const node = containerRef.current;
    if (!node) return;

    if (hasAnimatedRef.current) {
      setDisplayValue(targetNumber);
      return;
    }

    let rafId = null;
    const runAnimation = () => {
      if (hasAnimatedRef.current) return;
      hasAnimatedRef.current = true;
      let startTime = null;
      const easeOutExpo = (x) => (x === 1 ? 1 : 1 - Math.pow(2, -10 * x));

      const step = (timestamp) => {
        if (!startTime) startTime = timestamp;
        const elapsed = timestamp - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const current = easeOutExpo(progress) * targetNumber;

        if (progress < 1) {
          setDisplayValue(current);
          rafId = requestAnimationFrame(step);
        } else {
          setDisplayValue(targetNumber);
        }
      };

      setDisplayValue(0);
      rafId = requestAnimationFrame(step);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          runAnimation();
          observer.disconnect();
        }
      },
      { threshold: 0.01 }
    );

    observer.observe(node);

    return () => {
      observer.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [targetNumber, duration]);

  const formattedNumber = decimals > 0
    ? Number(displayValue).toFixed(decimals)
    : Math.round(displayValue).toLocaleString('en-IN');

  return (
    <span ref={containerRef} className={`animated-counter ${className}`} style={{ display: 'inline-block', fontVariantNumeric: 'tabular-nums', ...style }}>
      {prefix}{formattedNumber}{suffix}
    </span>
  );
}
