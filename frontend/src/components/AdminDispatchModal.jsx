import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import {
  XCircle,
  UserCheck,
  Package,
  Truck,
  RefreshCw,
  Copy,
  CheckCheck,
  Calendar,
  Phone,
  User,
  FileText,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import {
  DISPATCH_MODES,
  getCourierOptions,
  upsertCourierOption,
  generateTrackingId,
  getTodayDateInput,
} from '../utils/dispatchUtils';
import {
  buildOrderWhatsAppMessage,
  buildWhatsAppSendUrl,
} from '../utils/whatsappTemplates';
import { useLanguage } from '../context/LanguageContext';

const MODE_ICONS = {
  in_person: UserCheck,
  courier: Package,
  transport: Truck,
};

/**
 * Admin 3-Option Dispatch Modal
 * Opens whenever an order is marked as Dispatched (or edited while Dispatched).
 * Supports:
 *  1. In Person -> Person Name, Contact, Date
 *  2. Courier   -> Courier Name, Tracking ID (auto-generated or custom), Date
 *  3. Transport -> Transport Name, Bilty No, Date
 */
export default function AdminDispatchModal({
  order,
  isOpen,
  onClose,
  onSubmitDispatch,
  onGenerateTrackingId,
}) {
  const { t } = useLanguage();
  const [mode, setMode] = useState('courier');
  const [dispatchDate, setDispatchDate] = useState(getTodayDateInput());

  // Option 1: In Person
  const [personName, setPersonName] = useState('');
  const [contact, setContact] = useState('');

  // Option 2: Courier
  const [courierName, setCourierName] = useState('');
  const [courierTrackingId, setCourierTrackingId] = useState('');
  const [courierOptions, setCourierOptions] = useState(() => getCourierOptions());

  // Option 3: Transport
  const [transportName, setTransportName] = useState('');
  const [biltyNo, setBiltyNo] = useState('');

  const [orderTrackingId, setOrderTrackingId] = useState('');
  const [sendWhatsAppOnSave, setSendWhatsAppOnSave] = useState(true);
  const [copiedId, setCopiedId] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useBodyScrollLock(isOpen);

  // Hydrate modal fields when order opens
  useEffect(() => {
    if (!isOpen || !order) return;
    const dd = order.dispatchDetails || {};
    const existingOrderTrk = order.trackingId || '';
    const initialOrderTrk = existingOrderTrk || generateTrackingId();

    setMode(dd.mode && ['in_person', 'courier', 'transport'].includes(dd.mode) ? dd.mode : 'in_person');
    setDispatchDate(dd.dispatchDate || getTodayDateInput());
    setPersonName(dd.personName || '');
    setContact(dd.contact || '');
    setCourierName(dd.courierName || '');
    setCourierOptions(getCourierOptions());
    setCourierTrackingId(dd.trackingId || initialOrderTrk);
    setTransportName(dd.transportName || '');
    setBiltyNo(dd.biltyNo || '');
    setOrderTrackingId(initialOrderTrk);
    setSendWhatsAppOnSave(true);
    setErrorMsg('');
    setCopiedId(false);
    setIsSubmitting(false);
  }, [isOpen, order]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !isSubmitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen || !order) return null;

  const handleCopyTracking = (val) => {
    const text = val || orderTrackingId;
    if (!text) return;
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(true);
    setTimeout(() => setCopiedId(false), 1800);
  };

  const handleGenerateCourierTrackId = () => {
    const fresh = generateTrackingId();
    setCourierTrackingId(fresh);
    if (!order.trackingId) {
      setOrderTrackingId(fresh);
    }
    setErrorMsg('');
  };

  const handleGenerateOrderTrackId = async () => {
    if (onGenerateTrackingId && !String(order._id || '').startsWith('ord-')) {
      const updated = await onGenerateTrackingId(order, true);
      if (updated?.trackingId) {
        setOrderTrackingId(updated.trackingId);
        if (!courierTrackingId) setCourierTrackingId(updated.trackingId);
        return;
      }
    }
    const fresh = generateTrackingId();
    setOrderTrackingId(fresh);
    if (!courierTrackingId) setCourierTrackingId(fresh);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!dispatchDate) {
      setErrorMsg(t('admin.dispatchModal.errDispatchDate', 'Please select a Dispatch Date.'));
      return;
    }

    let dispatchDetails = {
      mode,
      dispatchDate,
    };

    if (mode === 'in_person') {
      const trimmedName = personName.trim();
      const cleanContact = contact.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
      if (!trimmedName) {
        setErrorMsg(t('admin.dispatchModal.errPersonName', 'Please enter the Person Name for In Person dispatch.'));
        return;
      }
      if (cleanContact.length !== 10) {
        setErrorMsg(t('admin.dispatchModal.errContact10', 'Please enter a valid 10-digit Contact number.'));
        return;
      }
      dispatchDetails.personName = trimmedName;
      dispatchDetails.contact = cleanContact;
    } else if (mode === 'courier') {
      const trimmedCourier = courierName.trim();
      const finalTrackId = courierTrackingId.trim() || orderTrackingId || generateTrackingId();
      if (!trimmedCourier) {
        setErrorMsg(t('admin.dispatchModal.errCourierName', 'Please enter the Courier Name.'));
        return;
      }
      if (!finalTrackId) {
        setErrorMsg(t('admin.dispatchModal.errCourierTrackId', 'Please enter or generate a Courier Tracking ID.'));
        return;
      }
      dispatchDetails.courierName = trimmedCourier;
      dispatchDetails.trackingId = finalTrackId;
      setCourierOptions(upsertCourierOption(trimmedCourier));
    } else if (mode === 'transport') {
      const trimmedTransport = transportName.trim();
      const trimmedBilty = biltyNo.trim();
      if (!trimmedTransport) {
        setErrorMsg(t('admin.dispatchModal.errTransportName', 'Please enter the Transport Name.'));
        return;
      }
      if (!trimmedBilty) {
        setErrorMsg(t('admin.dispatchModal.errBiltyNo', 'Please enter the Bilty No / LR Number.'));
        return;
      }
      dispatchDetails.transportName = trimmedTransport;
      dispatchDetails.biltyNo = trimmedBilty;
    }

    setIsSubmitting(true);
    try {
      const ok = await onSubmitDispatch(order, dispatchDetails, orderTrackingId);
      if (ok) {
        if (sendWhatsAppOnSave) {
          const updatedOrderPayload = {
            ...order,
            orderStatus: 'Dispatched',
            trackingId: orderTrackingId || dispatchDetails.trackingId || order.trackingId,
            dispatchDetails,
          };
          const waMsg = buildOrderWhatsAppMessage(updatedOrderPayload, {
            preset: 'dispatched',
          });
          const waUrl = buildWhatsAppSendUrl(order.retailerMobile, waMsg);
          window.open(waUrl, '_blank', 'noopener,noreferrer');
        }
        onClose();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const activeModeMeta = DISPATCH_MODES.find((m) => m.key === mode) || DISPATCH_MODES[0];

  const modalNode = (
    <div
      data-lenis-prevent
      data-modal-lock="true"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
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
        justifyContent: 'center',
        alignItems: 'center',
        padding: '16px',
        overflowY: 'auto',
        overflowX: 'hidden',
        overscrollBehavior: 'contain',
        boxSizing: 'border-box',
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="dispatch-modal-title"
        data-lenis-prevent
        className="card admin-modal-card np-modal-shell"
        style={{
          maxWidth: '620px',
          width: '100%',
          margin: 'auto',
          maxHeight: 'min(90dvh, calc(100dvh - 32px))',
          overflowY: 'auto',
          WebkitOverflowScrolling: 'touch',
          overscrollBehavior: 'contain',
          borderRadius: '14px',
          padding: '22px',
          boxShadow: '0 24px 60px rgba(15, 23, 42, 0.34)',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            borderBottom: '1px solid var(--border-light, #e2e8f0)',
            paddingBottom: '14px',
            marginBottom: '16px',
            gap: '12px',
          }}
        >
          <div>
            <span
              style={{
                fontSize: '0.72rem',
                fontWeight: '800',
                color: 'var(--primary-blue, #0c3d6c)',
                textTransform: 'uppercase',
                letterSpacing: '0.6px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
              }}
            >
              <Truck size={14} /> {t('admin.dispatchModal.eyebrow', 'Order Dispatch & Tracking')}
            </span>
            <h2
              id="dispatch-modal-title"
              style={{ fontSize: '1.25rem', fontWeight: '800', color: 'var(--text-dark, #0f172a)', margin: '3px 0 2px' }}
            >
              {t('admin.dispatchModal.title', 'Dispatch #{{orderNumber}}', { orderNumber: order.orderNumber })}
            </h2>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-medium, #475569)' }}>
              {order.shopName} • {t('admin.dispatchModal.phPrefix', 'Ph:')} {order.retailerMobile}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            aria-label={t('admin.dispatchModal.closeAria', 'Close dispatch modal')}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-medium, #64748b)',
              cursor: 'pointer',
              padding: '4px',
            }}
          >
            <XCircle size={22} />
          </button>
        </div>

        {/* Order Tracking ID Strip */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '10px',
            padding: '10px 14px',
            borderRadius: '10px',
            backgroundColor: 'rgba(12, 61, 108, 0.05)',
            border: '1px solid rgba(12, 61, 108, 0.16)',
            marginBottom: '18px',
          }}
        >
          <div>
            <div style={{ fontSize: '0.7rem', fontWeight: '700', color: 'var(--text-light, #64748b)', textTransform: 'uppercase' }}>
              {t('admin.dispatchModal.orderTrackingId', 'Order Tracking ID')}
            </div>
            <div style={{ fontSize: '0.95rem', fontWeight: '800', color: 'var(--primary-blue, #0c3d6c)', fontFamily: 'monospace' }}>
              {orderTrackingId}
            </div>
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button
              type="button"
              onClick={() => handleCopyTracking(orderTrackingId)}
              className="btn btn-outline btn-sm"
              style={{ padding: '5px 10px', fontSize: '0.76rem', gap: '5px', display: 'inline-flex', alignItems: 'center' }}
            >
              {copiedId ? <CheckCheck size={13} color="#16a34a" /> : <Copy size={13} />}
              {copiedId ? t('admin.dispatchModal.copied', 'Copied') : t('admin.dispatchModal.copyId', 'Copy ID')}
            </button>
            <button
              type="button"
              onClick={handleGenerateOrderTrackId}
              className="btn btn-outline btn-sm"
              style={{ padding: '5px 10px', fontSize: '0.76rem', gap: '5px', display: 'inline-flex', alignItems: 'center' }}
              title={t('admin.dispatchModal.generateFreshTitle', 'Generate a fresh Tracking ID')}
            >
              <RefreshCw size={13} /> {t('admin.dispatchModal.regenerate', 'Regenerate')}
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          {/* Step 1: 3 Dispatch Options */}
          <div style={{ marginBottom: '18px' }}>
            <label
              style={{
                display: 'block',
                fontSize: '0.8rem',
                fontWeight: '800',
                color: 'var(--text-dark, #0f172a)',
                textTransform: 'uppercase',
                letterSpacing: '0.4px',
                marginBottom: '10px',
              }}
            >
              {t('admin.dispatchModal.step1Title', '1. Select Dispatch Option')}
            </label>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                gap: '10px',
              }}
              className="np-dispatch-mode-grid"
            >
              {DISPATCH_MODES.map((item) => {
                const Icon = MODE_ICONS[item.key];
                const isSelected = mode === item.key;
                const modeLabel = t(`admin.dispatchModal.mode_${item.key}_label`, item.label);
                const modeDesc = t(`admin.dispatchModal.mode_${item.key}_desc`, item.shortDesc);
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setMode(item.key);
                      setErrorMsg('');
                    }}
                    style={{
                      textAlign: 'left',
                      padding: '12px',
                      borderRadius: '12px',
                      border: `2px solid ${isSelected ? item.accent : 'var(--border-light, #e2e8f0)'}`,
                      backgroundColor: isSelected ? item.bg : 'var(--bg-card, #ffffff)',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                      transition: 'all 0.16s ease',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div
                        style={{
                          width: '32px',
                          height: '32px',
                          borderRadius: '8px',
                          backgroundColor: isSelected ? item.accent : 'rgba(148, 163, 184, 0.15)',
                          color: isSelected ? '#ffffff' : 'var(--text-medium, #475569)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Icon size={17} />
                      </div>
                      {isSelected && <CheckCircle2 size={16} color={item.accent} />}
                    </div>
                    <div style={{ fontWeight: '800', fontSize: '0.9rem', color: 'var(--text-dark, #0f172a)' }}>
                      {modeLabel}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-light, #64748b)', lineHeight: 1.3 }}>
                      {modeDesc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: 3 Mode-Specific Fields */}
          <div
            style={{
              padding: '16px',
              borderRadius: '12px',
              border: `1px solid ${activeModeMeta.border}`,
              backgroundColor: 'var(--bg-surface-alt, #f8fafc)',
              marginBottom: '16px',
            }}
          >
            <div
              style={{
                fontSize: '0.82rem',
                fontWeight: '800',
                color: activeModeMeta.accent,
                marginBottom: '14px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              {React.createElement(MODE_ICONS[mode], { size: 15 })}
              {t('admin.dispatchModal.step2Title', '2. {{mode}} Dispatch Details', {
                mode: t(`admin.dispatchModal.mode_${activeModeMeta.key}_label`, activeModeMeta.label),
              })}
            </div>

            {mode === 'in_person' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '5px', color: 'var(--text-dark, #1e293b)' }}>
                    {t('admin.dispatchModal.personNameLabel', 'Person Name')} <span style={{ color: '#dc2626' }}>*</span>
                  </label>
                  <div style={{ position: 'relative' }}>
                    <User size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                      <input
                        type="text"
                        value={personName}
                        onChange={(e) => setPersonName(e.target.value)}
                        placeholder={t('admin.dispatchModal.personNamePlaceholder', 'Enter delivery person or receiver name')}
                        required
                        style={{
                          width: '100%',
                          padding: '10px 12px 10px 36px',
                          borderRadius: '8px',
                          border: '1px solid var(--border-light, #cbd5e1)',
                          fontSize: '0.9rem',
                          backgroundColor: 'var(--bg-input, #ffffff)',
                          color: 'var(--text-dark, #0f172a)',
                        }}
                      />
                  </div>
                </div>

                <div className="admin-form-grid-2" style={{ gap: '12px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '5px', color: 'var(--text-dark, #1e293b)' }}>
                      {t('admin.dispatchModal.contactNumberLabel', 'Contact Number')} <span style={{ color: '#dc2626' }}>*</span>
                    </label>
                    <div style={{ position: 'relative' }}>
                      <Phone size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                      <input
                        type="tel"
                        inputMode="numeric"
                        maxLength={14}
                        value={contact}
                        onChange={(e) => setContact(e.target.value)}
                        placeholder={t('admin.dispatchModal.phonePlaceholder', '10-digit mobile number')}
                        required
                        style={{
                          width: '100%',
                          padding: '10px 12px 10px 36px',
                          borderRadius: '8px',
                          border: '1px solid var(--border-light, #cbd5e1)',
                          fontSize: '0.9rem',
                          backgroundColor: 'var(--bg-input, #ffffff)',
                          color: 'var(--text-dark, #0f172a)',
                        }}
                      />
                    </div>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '5px', color: 'var(--text-dark, #1e293b)' }}>
                      {t('admin.dispatchModal.dispatchDateLabel', 'Dispatch Date')} <span style={{ color: '#dc2626' }}>*</span>
                    </label>
                    <div style={{ position: 'relative' }}>
                      <Calendar size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                      <input
                        type="date"
                        value={dispatchDate}
                        onChange={(e) => setDispatchDate(e.target.value)}
                        required
                        style={{
                          width: '100%',
                          padding: '10px 12px 10px 36px',
                          borderRadius: '8px',
                          border: '1px solid var(--border-light, #cbd5e1)',
                          fontSize: '0.9rem',
                          backgroundColor: 'var(--bg-input, #ffffff)',
                          color: 'var(--text-dark, #0f172a)',
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {mode === 'courier' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: '12px' }}>
                <div style={{ minWidth: 0 }}>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '5px', color: 'var(--text-dark, #1e293b)' }}>
                    {t('admin.dispatchModal.courierNameLabel', 'Courier Name')} <span style={{ color: '#dc2626' }}>*</span>
                  </label>
                  <div style={{ position: 'relative' }}>
                    <Package size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                    <input
                      type="text"
                      value={courierName}
                      onChange={(e) => setCourierName(e.target.value)}
                      placeholder={t('admin.dispatchModal.courierPlaceholder', 'e.g. Shree Maruti Courier, Delhivery, or custom courier')}
                      required
                      style={{
                        width: '100%',
                        padding: '10px 12px 10px 36px',
                        borderRadius: '8px',
                        border: '1px solid var(--border-light, #cbd5e1)',
                        fontSize: '0.9rem',
                        backgroundColor: 'var(--bg-input, #ffffff)',
                        color: 'var(--text-dark, #0f172a)',
                      }}
                    />
                  </div>
                  {(() => {
                    const q = courierName.trim().toLowerCase();
                    const orderedCouriers = q
                      ? [
                          ...courierOptions.filter((c) => c.toLowerCase().includes(q)),
                          ...courierOptions.filter((c) => !c.toLowerCase().includes(q)),
                        ]
                      : courierOptions;
                    const exactExists = q && courierOptions.some((c) => c.toLowerCase() === q);
                    return (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '8px' }}>
                        {q && !exactExists && (
                          <button
                            type="button"
                            onClick={() => {
                              const trimmed = courierName.trim();
                              setCourierOptions(upsertCourierOption(trimmed));
                              setCourierName(trimmed);
                            }}
                            style={{
                              padding: '4px 9px',
                              borderRadius: '6px',
                              fontSize: '0.72rem',
                              fontWeight: '700',
                              border: '1px dashed #0f766e',
                              backgroundColor: 'rgba(15, 118, 110, 0.1)',
                              color: '#0f766e',
                              cursor: 'pointer',
                            }}
                          >
                            {t('admin.dispatchModal.addCourierPrefix', '+ Add "{{name}}"', { name: courierName.trim() })}
                          </button>
                        )}
                        {orderedCouriers.map((cName) => {
                          const isSelected = courierName.trim().toLowerCase() === cName.toLowerCase();
                          return (
                            <button
                              key={cName}
                              type="button"
                              onClick={() => {
                                setCourierName(cName);
                                setCourierOptions(upsertCourierOption(cName));
                              }}
                              style={{
                                padding: '4px 9px',
                                borderRadius: '6px',
                                fontSize: '0.72rem',
                                fontWeight: '600',
                                border: `1px solid ${isSelected ? '#0f766e' : 'var(--border-light, #cbd5e1)'}`,
                                backgroundColor: isSelected ? 'rgba(15, 118, 110, 0.14)' : 'var(--bg-card, #ffffff)',
                                color: isSelected ? 'var(--secondary-green, #0f766e)' : 'var(--text-medium, #475569)',
                                cursor: 'pointer',
                              }}
                            >
                              {cName}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>

                <div className="admin-form-grid-2" style={{ gap: '12px', minWidth: 0 }}>
                  <div style={{ minWidth: 0 }}>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '5px', color: 'var(--text-dark, #1e293b)' }}>
                      {t('admin.dispatchModal.trackingAwbLabel', 'Tracking ID / AWB No')} <span style={{ color: '#dc2626' }}>*</span>
                    </label>
                    <div style={{ display: 'flex', gap: '6px', maxWidth: '100%', minWidth: 0 }}>
                      <input
                        type="text"
                        value={courierTrackingId}
                        onChange={(e) => setCourierTrackingId(e.target.value)}
                        placeholder={t('admin.dispatchModal.trackingIdPlaceholder', 'Courier Tracking ID')}
                        required
                        style={{
                          flex: 1,
                          minWidth: 0,
                          width: '100%',
                          boxSizing: 'border-box',
                          padding: '10px 12px',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          fontSize: '0.88rem',
                          fontFamily: 'monospace',
                          backgroundColor: 'var(--bg-card, #ffffff)',
                        }}
                      />
                      <button
                        type="button"
                        onClick={handleGenerateCourierTrackId}
                        className="btn btn-outline btn-sm"
                        style={{ padding: '0 10px', fontSize: '0.74rem', whiteSpace: 'nowrap', flexShrink: 0, gap: '4px', display: 'inline-flex', alignItems: 'center' }}
                        title={t('admin.dispatchModal.autoGenTitle', 'Auto-generate Tracking ID')}
                      >
                        <RefreshCw size={13} /> {t('admin.dispatchModal.autoBtn', 'Auto')}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '5px', color: 'var(--text-dark, #1e293b)' }}>
                      {t('admin.dispatchModal.dispatchDateLabel', 'Dispatch Date')} <span style={{ color: '#dc2626' }}>*</span>
                    </label>
                    <div style={{ position: 'relative' }}>
                      <Calendar size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                      <input
                        type="date"
                        value={dispatchDate}
                        onChange={(e) => setDispatchDate(e.target.value)}
                        required
                        style={{
                          width: '100%',
                          padding: '10px 12px 10px 36px',
                          borderRadius: '8px',
                          border: '1px solid var(--border-light, #cbd5e1)',
                          fontSize: '0.9rem',
                          backgroundColor: 'var(--bg-input, #ffffff)',
                          color: 'var(--text-dark, #0f172a)',
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {mode === 'transport' && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '5px', color: 'var(--text-dark, #1e293b)' }}>
                    {t('admin.dispatchModal.transportNameLabel', 'Transport Name')} <span style={{ color: '#dc2626' }}>*</span>
                  </label>
                  <div style={{ position: 'relative' }}>
                    <Truck size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                    <input
                      type="text"
                      value={transportName}
                      onChange={(e) => setTransportName(e.target.value)}
                      placeholder={t('admin.dispatchModal.transportPlaceholder', 'e.g. Mahasagar Transport, Patel Travels, VRL')}
                      required
                      style={{
                        width: '100%',
                        padding: '10px 12px 10px 36px',
                        borderRadius: '8px',
                        border: '1px solid var(--border-light, #cbd5e1)',
                        fontSize: '0.9rem',
                        backgroundColor: 'var(--bg-input, #ffffff)',
                        color: 'var(--text-dark, #0f172a)',
                      }}
                    />
                  </div>
                </div>

                <div className="admin-form-grid-2" style={{ gap: '12px' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '5px', color: 'var(--text-dark, #1e293b)' }}>
                      {t('admin.dispatchModal.biltyNoLabel', 'Bilty No / LR No')} <span style={{ color: '#dc2626' }}>*</span>
                    </label>
                    <div style={{ position: 'relative' }}>
                      <FileText size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                      <input
                        type="text"
                        value={biltyNo}
                        onChange={(e) => setBiltyNo(e.target.value)}
                        placeholder={t('admin.dispatchModal.biltyPlaceholder', 'Enter Bilty / LR Number')}
                        required
                        style={{
                          width: '100%',
                          padding: '10px 12px 10px 36px',
                          borderRadius: '8px',
                          border: '1px solid var(--border-light, #cbd5e1)',
                          fontSize: '0.9rem',
                          fontFamily: 'monospace',
                          backgroundColor: 'var(--bg-input, #ffffff)',
                          color: 'var(--text-dark, #0f172a)',
                        }}
                      />
                    </div>
                  </div>

                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: '700', marginBottom: '5px', color: 'var(--text-dark, #1e293b)' }}>
                      {t('admin.dispatchModal.dispatchDateLabel', 'Dispatch Date')} <span style={{ color: '#dc2626' }}>*</span>
                    </label>
                    <div style={{ position: 'relative' }}>
                      <Calendar size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                      <input
                        type="date"
                        value={dispatchDate}
                        onChange={(e) => setDispatchDate(e.target.value)}
                        required
                        style={{
                          width: '100%',
                          padding: '10px 12px 10px 36px',
                          borderRadius: '8px',
                          border: '1px solid var(--border-light, #cbd5e1)',
                          fontSize: '0.9rem',
                          backgroundColor: 'var(--bg-input, #ffffff)',
                          color: 'var(--text-dark, #0f172a)',
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {errorMsg && (
            <div
              role="alert"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 12px',
                borderRadius: '8px',
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#b91c1c',
                fontSize: '0.84rem',
                fontWeight: '600',
                marginBottom: '14px',
              }}
            >
              <AlertCircle size={16} style={{ flexShrink: 0 }} />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Direct WhatsApp Auto-Send Option */}
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '9px',
              padding: '10px 12px',
              borderRadius: '10px',
              backgroundColor: 'rgba(22, 163, 74, 0.08)',
              border: '1px solid rgba(22, 163, 74, 0.28)',
              marginBottom: '14px',
              cursor: 'pointer',
              fontSize: '0.82rem',
              fontWeight: '700',
              color: 'var(--text-dark)',
            }}
          >
            <input
              type="checkbox"
              checked={sendWhatsAppOnSave}
              onChange={(e) => setSendWhatsAppOnSave(e.target.checked)}
              style={{ accentColor: '#16a34a', width: '16px', height: '16px', cursor: 'pointer' }}
            />
            <span>
              {t('admin.dispatchModal.whatsappAutoSend', 'Send formatted Dispatch & Tracking update to chemist on WhatsApp automatically (+91 {{mobile}})', { mobile: order.retailerMobile })}
            </span>
          </label>

          {/* Footer Buttons */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="btn btn-outline btn-sm"
              style={{ padding: '9px 16px', fontSize: '0.86rem' }}
            >
              {t('admin.dispatchModal.cancelBtn', 'Cancel')}
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="btn btn-primary btn-sm"
              style={{
                padding: '9px 20px',
                fontSize: '0.88rem',
                fontWeight: '700',
                gap: '6px',
                display: 'inline-flex',
                alignItems: 'center',
              }}
            >
              <Truck size={15} />
              {isSubmitting
                ? t('admin.dispatchModal.savingBtn', 'Saving Dispatch...')
                : order.orderStatus === 'Dispatched'
                ? t('admin.dispatchModal.updateBtn', 'Update Dispatch Details')
                : t('admin.dispatchModal.confirmBtn', 'Confirm & Mark Dispatched')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
}
