import React from 'react';
import { m } from 'framer-motion';
import clsx from 'clsx';

const ENTERPRISE_EASE = [0.16, 1, 0.3, 1];

export function EnterpriseReveal({
  children,
  className = '',
  delay = 0,
  y = 8,
  style = undefined,
}) {
  return (
    <m.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.14 }}
      transition={{ duration: 0.22, delay, ease: ENTERPRISE_EASE }}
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
  const safeDelay = Math.min(index * 0.03, 0.16);
  return (
    <m.div
      initial={{ opacity: 0, y: 8 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.12 }}
      transition={{ duration: 0.2, delay: safeDelay, ease: ENTERPRISE_EASE }}
      className={clsx(className)}
      style={style}
    >
      {children}
    </m.div>
  );
}
