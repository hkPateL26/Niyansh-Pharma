import React from 'react';
import { m } from 'framer-motion';
import clsx from 'clsx';

const ENTERPRISE_EASE = [0.22, 1, 0.36, 1];

export function EnterpriseReveal({
  children,
  className = '',
  delay = 0,
  y = 12,
  style = undefined,
}) {
  return (
    <m.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.14 }}
      transition={{ duration: 0.32, delay, ease: ENTERPRISE_EASE }}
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
      transition={{ duration: 0.18, ease: ENTERPRISE_EASE }}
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
  const safeDelay = Math.min(index * 0.04, 0.24);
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
