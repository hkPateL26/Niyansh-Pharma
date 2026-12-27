import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import confetti from 'canvas-confetti';
import { m } from 'framer-motion';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  CheckCheck,
  MapPin,
  Package,
  ShieldCheck,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import {
  getDispatchDisplayFields,
  getDispatchModeLabel,
  getDispatchModeMeta,
} from '../utils/dispatchUtils';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { useLanguage } from '../context/LanguageContext';

const TRACK_STAGES = [
  {
    key: 'Booked',
    label: 'Order Booked',
    sub: 'Received at desk',
    Icon: ClipboardCheck,
  },
  {
    key: 'Confirmed',
    label: 'Packed & Billed',
    sub: 'Batch QA & GST invoice',
    Icon: Package,
  },
  {
    key: 'Dispatched',
    label: 'In Transit',
    sub: 'Dispatched from Rajkot hub',
    Icon: Truck,
  },
  {
    key: 'Delivered',
    label: 'Delivered',
    sub: 'Received at pharmacy',
    Icon: CheckCircle2,
  },
];

function resolveStageIndex(status) {
  if (!status || status === 'Booked') return 0;
  const idx = TRACK_STAGES.findIndex(
    (s) => s.key.toLowerCase() === String(status).trim().toLowerCase()
  );
  return idx >= 0 ? idx : 0;
}

/**
 * Animated B2B Order Journey & Logistics Timeline powered by GSAP + Framer Motion + canvas-confetti.
 */
export function AnimatedOrderTracker({ order, compact = false }) {
  const { t, formatDate } = useLanguage();
  const rootRef = useRef(null);
  const progressBarRef = useRef(null);
  const truckRef = useRef(null);
  const confettiFiredRef = useRef(false);
  const [copiedId, setCopiedId] = useState(false);

  const status = order?.orderStatus || 'Booked';
  const isCancelled = String(status).trim().toLowerCase() === 'cancelled';
  const cancelledByLabel = order?.cancelledByName || order?.cancelledBy || '';
  const cancelledAtLabel = order?.cancelledAt ? formatDate(order.cancelledAt) : '';
  const cancellationReason = String(order?.cancellationReason || '').trim();
  const activeIdx = resolveStageIndex(status);
  const progressRatio = activeIdx / (TRACK_STAGES.length - 1);
  const progressPct = Math.round(progressRatio * 100);

  useEffect(() => {
    confettiFiredRef.current = false;
  }, [order?.orderNumber, status]);

  useEffect(() => {
    if (isCancelled) return;
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const ctx = gsap.context(() => {
      if (reducedMotion) {
        if (progressBarRef.current) {
          gsap.set(progressBarRef.current, { scaleX: progressRatio });
        }
        if (truckRef.current) {
          gsap.set(truckRef.current, { left: `${progressPct}%` });
        }
        return;
      }

      const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });

      if (progressBarRef.current) {
        tl.fromTo(
          progressBarRef.current,
          { scaleX: 0 },
          { scaleX: progressRatio, duration: 0.65, transformOrigin: 'left center' }
        );
      }

      if (truckRef.current) {
        tl.fromTo(
          truckRef.current,
          { left: '0%', opacity: 0.7 },
          { left: `${progressPct}%`, opacity: 1, duration: 0.72, ease: 'power3.out' },
          '<'
        );
      }

      tl.fromTo(
        '.np-track-node',
        { y: 6, opacity: 0.45, scale: 0.94 },
        {
          y: 0,
          opacity: 1,
          scale: 1,
          duration: 0.28,
          stagger: 0.06,
          clearProps: 'transform',
        },
        '-=0.45'
      );

      if (status === 'Delivered' && !confettiFiredRef.current) {
        confettiFiredRef.current = true;
        tl.call(() => {
          try {
            confetti({
              particleCount: 42,
              spread: 56,
              origin: { y: 0.55 },
              colors: ['#07223B', '#0F766E', '#10b981', '#2dd4bf'],
              disableForReducedMotion: true,
            });
          } catch (_) {}
        });
      }
    }, rootRef);

    return () => ctx.revert();
  }, [order?.orderNumber, status, progressRatio, progressPct, isCancelled]);

  const handleCopyTrackingId = async () => {
    const value = order?.trackingId || order?.dispatchDetails?.trackingId;
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
    } catch (_) {}
  };

  if (!order) return null;

  const dispatchMode = order.dispatchDetails?.mode;
  const dispatchMeta = dispatchMode ? getDispatchModeMeta(dispatchMode) : null;
  const dispatchFields = dispatchMode ? getDispatchDisplayFields(order.dispatchDetails) : [];
  const trackingCode = order.trackingId || order.dispatchDetails?.trackingId || '';

  return (
    <div
      ref={rootRef}
      className="np-track-shell"
      style={{
        backgroundColor: 'var(--bg-card, #ffffff)',
        borderRadius: '14px',
        border: '1px solid var(--border-light, #dce3ec)',
        padding: compact ? '16px' : '20px 22px',
        marginBottom: compact ? 0 : '20px',
      }}
    >
      {/* Top Status & Tracking Code Strip */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '10px',
          marginBottom: '18px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              backgroundColor: isCancelled
                ? 'rgba(239, 68, 68, 0.14)'
                : 'rgba(15, 118, 110, 0.14)',
              color: isCancelled ? '#ef4444' : 'var(--accent-teal, #0f766e)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            {isCancelled ? <XCircle size={18} /> : <Truck size={18} />}
          </div>
          <div>
            <div
              style={{
                fontSize: '0.72rem',
                fontWeight: '800',
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                color: 'var(--text-light, #64748b)',
              }}
            >
              Live Cold-Chain Fulfillment Track
            </div>
            <div
              style={{
                fontSize: '1.02rem',
                fontWeight: '800',
                color: 'var(--text-dark, #0f172a)',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                flexWrap: 'wrap',
              }}
            >
              <span>Order #{order.orderNumber}</span>
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: '800',
                  padding: '2px 8px',
                  borderRadius: '6px',
                  backgroundColor: isCancelled
                    ? 'rgba(239, 68, 68, 0.14)'
                    : status === 'Delivered'
                    ? 'rgba(16, 185, 129, 0.16)'
                    : 'rgba(15, 118, 110, 0.14)',
                  color: isCancelled
                    ? '#ef4444'
                    : status === 'Delivered'
                    ? '#10b981'
                    : 'var(--accent-teal, #0f766e)',
                }}
              >
                {status}
              </span>
            </div>
          </div>
        </div>

        {trackingCode && (
          <button
            type="button"
            onClick={handleCopyTrackingId}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 11px',
              borderRadius: '8px',
              border: '1px solid var(--border-medium, #cbd5e1)',
              backgroundColor: 'var(--bg-surface-alt, #f8fafc)',
              color: 'var(--primary-blue, #0a365c)',
              fontFamily: 'var(--font-family-mono, monospace)',
              fontSize: '0.78rem',
              fontWeight: '800',
              cursor: 'pointer',
            }}
            title={t('tracker.copyTrackingId', 'Copy Tracking ID')}
          >
            <span>ID: {trackingCode}</span>
            {copiedId ? <CheckCheck size={14} color="#10b981" /> : <Copy size={13} />}
          </button>
        )}
      </div>

      {isCancelled ? (
        <div
          style={{
            padding: '14px 16px',
            borderRadius: '10px',
            backgroundColor: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            color: '#ef4444',
            fontSize: '0.86rem',
            fontWeight: '700',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <XCircle size={18} style={{ flexShrink: 0 }} />
            <span>This wholesale order was cancelled before dispatch.</span>
          </div>
          {(cancellationReason || cancelledByLabel || cancelledAtLabel) && (
            <div
              style={{
                paddingLeft: '26px',
                fontSize: '0.78rem',
                fontWeight: '600',
                color: '#b91c1c',
                display: 'flex',
                flexDirection: 'column',
                gap: '2px',
              }}
            >
              {cancellationReason && <span>Reason: {cancellationReason}</span>}
              {(cancelledByLabel || cancelledAtLabel) && (
                <span>
                  {[cancelledByLabel ? `Cancelled by: ${cancelledByLabel}` : '', cancelledAtLabel ? `On: ${cancelledAtLabel}` : '']
                    .filter(Boolean)
                    .join(' • ')}
                </span>
              )}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Animated Route Highway Rail + Gliding Vehicle Indicator */}
          <div style={{ position: 'relative', padding: '18px 20px 6px' }}>
            <div
              style={{
                position: 'relative',
                height: '6px',
                borderRadius: '999px',
                backgroundColor: 'var(--border-light, #e2e8f0)',
                overflow: 'visible',
              }}
            >
              <div
                ref={progressBarRef}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  height: '100%',
                  width: '100%',
                  borderRadius: '999px',
                  background: 'linear-gradient(90deg, #0a365c 0%, #0f766e 55%, #10b981 100%)',
                  transformOrigin: 'left center',
                  overflow: 'hidden',
                }}
              >
                {status !== 'Delivered' && (
                  <m.div
                    animate={{ x: ['-100%', '200%'] }}
                    transition={{ duration: 2.1, repeat: Infinity, ease: 'easeInOut' }}
                    style={{
                      width: '45%',
                      height: '100%',
                      background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.55), transparent)',
                    }}
                  />
                )}
              </div>

              {/* Animated Moving Delivery Beacon */}
              <div
                ref={truckRef}
                style={{
                  position: 'absolute',
                  top: '50%',
                  transform: 'translate(-50%, -50%)',
                  zIndex: 4,
                  width: '30px',
                  height: '30px',
                  borderRadius: '50%',
                  backgroundColor: '#0f766e',
                  border: '2px solid #ffffff',
                  boxShadow: '0 4px 14px rgba(15, 118, 110, 0.45)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#ffffff',
                }}
              >
                <m.div
                  animate={status !== 'Delivered' ? { scale: [1, 1.35, 1], opacity: [0.55, 0, 0.55] } : {}}
                  transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }}
                  style={{
                    position: 'absolute',
                    inset: -5,
                    borderRadius: '50%',
                    border: '2px solid #2dd4bf',
                    pointerEvents: 'none',
                  }}
                />
                {status === 'Delivered' ? <ShieldCheck size={15} /> : <Truck size={14} />}
              </div>
            </div>
          </div>

          {/* 4-Stage Choreography Grid */}
          <div
            className="np-order-steps-grid"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
              gap: '10px',
              marginTop: '14px',
            }}
          >
            {TRACK_STAGES.map((stage, idx) => {
              const Icon = stage.Icon;
              const isCompleted = idx <= activeIdx;
              const isCurrent = idx === activeIdx;

              return (
                <m.div
                  key={stage.key}
                  className="np-track-node"
                  whileHover={{ y: -2 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 24 }}
                  style={{
                    padding: '12px 10px',
                    borderRadius: '10px',
                    backgroundColor: isCurrent
                      ? 'rgba(15, 118, 110, 0.1)'
                      : isCompleted
                      ? 'var(--bg-surface-alt, #f8fafc)'
                      : 'transparent',
                    border: isCurrent
                      ? '1px solid rgba(15, 118, 110, 0.4)'
                      : '1px solid var(--border-light, #e2e8f0)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'flex-start',
                    gap: '6px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                    <div
                      style={{
                        width: '28px',
                        height: '28px',
                        borderRadius: '8px',
                        backgroundColor: isCompleted ? '#0f766e' : 'var(--bg-surface-alt, #f1f5f9)',
                        color: isCompleted ? '#ffffff' : 'var(--text-light, #64748b)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Icon size={15} />
                    </div>
                    <span
                      className="tabular-nums"
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: '800',
                        color: isCompleted ? 'var(--accent-teal, #0f766e)' : 'var(--text-light, #94a3b8)',
                      }}
                    >
                      0{idx + 1}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.82rem', fontWeight: '800', color: 'var(--text-dark, #0f172a)', lineHeight: 1.25 }}>
                    {stage.label}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-light, #64748b)', lineHeight: 1.3 }}>
                    {stage.sub}
                  </div>
                </m.div>
              );
            })}
          </div>
          <style>{`
            @media (max-width: 640px) {
              .np-order-steps-grid {
                grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
              }
            }
          `}</style>
        </>
      )}

      {/* Dispatch Mode Telemetry Card */}
      {dispatchMode && (
        <div
          style={{
            marginTop: '14px',
            padding: '12px 14px',
            borderRadius: '10px',
            backgroundColor: dispatchMeta?.bg || 'rgba(15, 118, 110, 0.08)',
            border: `1px solid ${dispatchMeta?.border || 'rgba(15, 118, 110, 0.28)'}`,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span
              style={{
                fontWeight: '800',
                fontSize: '0.78rem',
                color: dispatchMeta?.accent || 'var(--accent-teal, #0f766e)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
              }}
            >
              <MapPin size={14} /> Dispatch Mode: {getDispatchModeLabel(dispatchMode)}
            </span>
            {dispatchFields.map((f) => (
              <span
                key={f.label}
                style={{
                  fontSize: '0.78rem',
                  color: 'var(--text-dark, #0f172a)',
                  backgroundColor: 'var(--bg-card, #ffffff)',
                  padding: '3px 8px',
                  borderRadius: '6px',
                  border: '1px solid var(--border-light, #e2e8f0)',
                }}
              >
                <span style={{ color: 'var(--text-light, #64748b)' }}>{f.label}:</span>{' '}
                <strong style={{ fontFamily: f.type === 'code' ? 'var(--font-family-mono, monospace)' : 'inherit' }}>
                  {f.value}
                </strong>
              </span>
            ))}
          </div>

          <span style={{ fontSize: '0.72rem', color: 'var(--text-light, #64748b)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Clock size={12} /> {order.updatedAt ? formatDate(order.updatedAt) : ''}
          </span>
        </div>
      )}
    </div>
  );
}

/**
 * Full-Viewport Portaled Live Order Tracking Dialog for Chemist & Admin portals.
 */
export function OrderTrackingModal({ order, isOpen, onClose, fullDetailsUrl }) {
  const { t } = useLanguage();
  useBodyScrollLock(Boolean(isOpen && order));

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen || !order) return null;

  const modalNode = (
    <div
      data-lenis-prevent
      data-modal-lock="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: '100%',
        height: '100%',
        backgroundColor: 'rgba(7, 15, 29, 0.80)',
        backdropFilter: 'blur(8px)',
        zIndex: 10050,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        overflowY: 'auto',
        overflowX: 'hidden',
        overscrollBehavior: 'contain',
        boxSizing: 'border-box',
      }}
    >
      <m.div
        role="dialog"
        aria-modal="true"
        aria-label={`${t('tracker.progressLabel', 'Order Progress')}: ${order.orderNumber}`}
        data-lenis-prevent
        className="card np-modal-shell"
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: '780px',
          width: '100%',
          margin: 'auto',
          maxHeight: 'min(90dvh, calc(100dvh - 32px))',
          overflowY: 'auto',
          WebkitOverflowScrolling: 'touch',
          overscrollBehavior: 'contain',
          borderRadius: '14px',
          padding: '20px',
          backgroundColor: 'var(--bg-card, #ffffff)',
          color: 'var(--text-dark, #0f172a)',
          boxShadow: '0 24px 60px rgba(4, 15, 28, 0.42)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '14px',
            paddingBottom: '12px',
            borderBottom: '1px solid var(--border-light, #e2e8f0)',
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-dark, #0f172a)' }}>
              Order Dispatch &amp; Route Status
            </h3>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-light, #64748b)' }}>
              {order.shopName || 'Wholesale Partner'} • {(order.items || []).length} product line(s)
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('auth.closeDialog', 'Close tracking dialog')}
            style={{
              background: 'var(--bg-surface-alt, #f1f5f9)',
              border: '1px solid var(--border-light, #e2e8f0)',
              borderRadius: '8px',
              width: '34px',
              height: '34px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-medium, #475569)',
              cursor: 'pointer',
            }}
          >
            <X size={18} />
          </button>
        </div>

        <AnimatedOrderTracker order={order} compact />

        {fullDetailsUrl && (
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '14px' }}>
            <button type="button" onClick={onClose} className="btn btn-outline btn-sm">
              Close
            </button>
            <Link
              to={fullDetailsUrl}
              state={{ order }}
              onClick={onClose}
              className="btn btn-primary btn-sm"
              style={{ textDecoration: 'none' }}
            >
              Open Full Order Receipt
            </Link>
          </div>
        )}
      </m.div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
}
