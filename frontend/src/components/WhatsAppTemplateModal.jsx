import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCheck,
  Copy,
  Edit3,
  MessageCircle,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import {
  WHATSAPP_TEMPLATE_PRESETS,
  buildOrderWhatsAppMessage,
  buildWhatsAppSendUrl,
  cleanWhatsAppPhone,
} from '../utils/whatsappTemplates';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

export default function WhatsAppTemplateModal({
  order,
  isOpen,
  onClose,
  onSentToast,
}) {
  const [preset, setPreset] = useState('auto');
  const [includeItems, setIncludeItems] = useState(true);
  const [includeGstBreakup, setIncludeGstBreakup] = useState(true);
  const [includeTrackLink, setIncludeTrackLink] = useState(true);
  const [customNote, setCustomNote] = useState('');
  const [targetMobile, setTargetMobile] = useState('');
  const [isEditingRaw, setIsEditingRaw] = useState(false);
  const [editedText, setEditedText] = useState('');
  const [copied, setCopied] = useState(false);
  const [sendingCloud, setSendingCloud] = useState(false);

  useBodyScrollLock(Boolean(isOpen && order));

  useEffect(() => {
    if (!isOpen || !order) return;
    setPreset('auto');
    setIncludeItems(true);
    setIncludeGstBreakup(true);
    setIncludeTrackLink(true);
    setCustomNote('');
    setTargetMobile(cleanWhatsAppPhone(order.retailerMobile, '9316566894').slice(-10));
    setIsEditingRaw(false);
    setCopied(false);
  }, [isOpen, order?._id, order?.orderNumber]);

  const generatedMessage = useMemo(() => {
    if (!order) return '';
    return buildOrderWhatsAppMessage(order, {
      preset,
      includeItems,
      includeGstBreakup,
      includeTrackLink,
      customNote,
    });
  }, [order, preset, includeItems, includeGstBreakup, includeTrackLink, customNote]);

  useEffect(() => {
    if (!isEditingRaw) {
      setEditedText(generatedMessage);
    }
  }, [generatedMessage, isEditingRaw]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !order) return null;

  const finalMessage = isEditingRaw ? editedText : generatedMessage;
  const waUrl = buildWhatsAppSendUrl(targetMobile || order.retailerMobile, finalMessage);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(finalMessage);
      setCopied(true);
      onSentToast?.('Formatted WhatsApp message copied!');
      setTimeout(() => setCopied(false), 1800);
    } catch (_) {}
  };

  const handleDirectSend = async () => {
    const cleanPhone = cleanWhatsAppPhone(targetMobile || order.retailerMobile, '9316566894').slice(-10);

    // Try backend Cloud API push first if configured on server; otherwise open pre-filled WhatsApp cleanly
    const adminToken = typeof window !== 'undefined' ? localStorage.getItem('niyansh_admin_token') : '';
    if (order._id && adminToken) {
      setSendingCloud(true);
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(order._id)}/send-whatsapp`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${adminToken}`,
          },
          body: JSON.stringify({
            phone: cleanPhone,
            message: finalMessage,
          }),
        });
        const data = await res.json().catch(() => null);
        if (res.ok && data?.cloudSent) {
          onSentToast?.(`WhatsApp sent automatically to +91 ${cleanPhone} via Cloud API!`);
          onClose?.();
          setSendingCloud(false);
          return;
        }
      } catch (_) {
        // Silently fall back to WhatsApp Web/App pre-filled send
      } finally {
        setSendingCloud(false);
      }
    }

    window.open(waUrl, '_blank', 'noopener,noreferrer');
    onSentToast?.(`Opening WhatsApp chat with +91 ${cleanPhone} (${order.shopName || 'Chemist'})`);
    onClose?.();
  };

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
        aria-labelledby="wa-template-modal-title"
        data-lenis-prevent
        className="card np-modal-shell"
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: '720px',
          width: '100%',
          margin: 'auto',
          maxHeight: 'min(90dvh, calc(100dvh - 32px))',
          overflowY: 'auto',
          WebkitOverflowScrolling: 'touch',
          overscrollBehavior: 'contain',
          borderRadius: '14px',
          padding: '20px 22px',
          backgroundColor: 'var(--bg-card, #ffffff)',
          color: 'var(--text-dark, #0f172a)',
          boxShadow: '0 24px 60px rgba(4, 15, 28, 0.42)',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '12px',
            paddingBottom: '12px',
            marginBottom: '14px',
            borderBottom: '1px solid var(--border-light, #e2e8f0)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                backgroundColor: 'rgba(37, 211, 102, 0.16)',
                color: '#16a34a',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <MessageCircle size={20} />
            </div>
            <div>
              <div
                style={{
                  fontSize: '0.72rem',
                  fontWeight: '800',
                  color: '#16a34a',
                  textTransform: 'uppercase',
                  letterSpacing: '0.06em',
                }}
              >
                WhatsApp Business Template Studio
              </div>
              <h3
                id="wa-template-modal-title"
                style={{ margin: 0, fontSize: '1.08rem', fontWeight: '800', color: 'var(--text-dark)' }}
              >
                Send Order #{order.orderNumber}
              </h3>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-light)' }}>
                {order.shopName} • Status: {order.orderStatus || 'Confirmed'} • {order.paymentStatus || 'Pending'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close WhatsApp template dialog"
            style={{
              background: 'var(--bg-surface-alt, #f1f5f9)',
              border: '1px solid var(--border-light, #e2e8f0)',
              borderRadius: '8px',
              width: '34px',
              height: '34px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-medium)',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Preset Template Pills */}
        <div style={{ marginBottom: '12px' }}>
          <div
            style={{
              fontSize: '0.72rem',
              fontWeight: '800',
              color: 'var(--text-light)',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              marginBottom: '6px',
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
            }}
          >
            <Sparkles size={13} color="#16a34a" /> 1. Choose Formatted Template
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
            {WHATSAPP_TEMPLATE_PRESETS.map((tpl) => {
              const active = preset === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    setPreset(tpl.id);
                    setIsEditingRaw(false);
                  }}
                  style={{
                    padding: '6px 11px',
                    borderRadius: '8px',
                    fontSize: '0.78rem',
                    fontWeight: '700',
                    cursor: 'pointer',
                    border: active ? '1.5px solid #16a34a' : '1px solid var(--border-medium, #cbd5e1)',
                    backgroundColor: active ? 'rgba(22, 163, 74, 0.14)' : 'var(--bg-surface-alt, #f8fafc)',
                    color: active ? '#16a34a' : 'var(--text-dark, #0f172a)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                  }}
                >
                  <span>{tpl.icon}</span>
                  <span>{tpl.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Options + Phone Bar */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '10px',
            marginBottom: '12px',
            padding: '10px 12px',
            borderRadius: '10px',
            backgroundColor: 'var(--bg-surface-alt, #f8fafc)',
            border: '1px solid var(--border-light, #e2e8f0)',
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <label style={{ fontSize: '0.72rem', fontWeight: '700', color: 'var(--text-light)' }}>
              Chemist WhatsApp Mobile (+91)
            </label>
            <input
              type="tel"
              value={targetMobile}
              onChange={(e) => setTargetMobile(e.target.value)}
              placeholder="10-digit WhatsApp number"
              style={{
                padding: '7px 10px',
                borderRadius: '8px',
                border: '1px solid var(--border-medium, #cbd5e1)',
                backgroundColor: 'var(--bg-input, #ffffff)',
                color: 'var(--text-dark)',
                fontSize: '0.84rem',
                fontWeight: '700',
              }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <label style={{ fontSize: '0.72rem', fontWeight: '700', color: 'var(--text-light)' }}>
              Quick Custom Note (Optional)
            </label>
            <input
              type="text"
              data-no-uppercase="true"
              className="no-uppercase"
              value={customNote}
              onChange={(e) => {
                setCustomNote(e.target.value);
                setIsEditingRaw(false);
              }}
              placeholder="e.g. Same-day evening van dispatch"
              style={{
                padding: '7px 10px',
                borderRadius: '8px',
                border: '1px solid var(--border-medium, #cbd5e1)',
                backgroundColor: 'var(--bg-input, #ffffff)',
                color: 'var(--text-dark)',
                fontSize: '0.84rem',
                textTransform: 'none',
              }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px', marginBottom: '12px', alignItems: 'center' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', fontWeight: '600', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={includeItems}
              onChange={(e) => {
                setIncludeItems(e.target.checked);
                setIsEditingRaw(false);
              }}
            />
            Include Item List ({(order.items || []).length})
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', fontWeight: '600', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={includeGstBreakup}
              onChange={(e) => {
                setIncludeGstBreakup(e.target.checked);
                setIsEditingRaw(false);
              }}
            />
            Include GST Breakup
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', fontWeight: '600', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={includeTrackLink}
              onChange={(e) => {
                setIncludeTrackLink(e.target.checked);
                setIsEditingRaw(false);
              }}
            />
            Include Track &amp; Bill Link
          </label>
          <button
            type="button"
            onClick={() => setIsEditingRaw((prev) => !prev)}
            style={{
              marginLeft: 'auto',
              padding: '4px 10px',
              borderRadius: '6px',
              border: '1px solid var(--border-medium, #cbd5e1)',
              backgroundColor: isEditingRaw ? 'rgba(56, 189, 248, 0.14)' : 'var(--bg-surface-alt)',
              color: isEditingRaw ? 'var(--primary-blue)' : 'var(--text-medium)',
              fontSize: '0.75rem',
              fontWeight: '700',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            <Edit3 size={12} /> {isEditingRaw ? 'Using Custom Edit' : 'Edit Message'}
          </button>
        </div>

        {/* WhatsApp Message Bubble Preview */}
        <div
          style={{
            borderRadius: '12px',
            border: '1px solid rgba(22, 163, 74, 0.35)',
            backgroundColor: 'rgba(37, 211, 102, 0.08)',
            padding: '12px',
            marginBottom: '14px',
          }}
        >
          {isEditingRaw ? (
            <textarea
              value={editedText}
              onChange={(e) => setEditedText(e.target.value)}
              rows={11}
              style={{
                width: '100%',
                borderRadius: '8px',
                border: '1px solid var(--border-medium)',
                backgroundColor: 'var(--bg-input)',
                color: 'var(--text-dark)',
                padding: '10px',
                fontSize: '0.82rem',
                fontFamily: 'var(--font-family-mono, monospace)',
                lineHeight: 1.5,
                resize: 'vertical',
              }}
            />
          ) : (
            <pre
              style={{
                margin: 0,
                maxHeight: '260px',
                overflowY: 'auto',
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
                fontFamily: 'var(--font-family-body, sans-serif)',
                fontSize: '0.82rem',
                lineHeight: 1.52,
                color: 'var(--text-dark, #0f172a)',
              }}
            >
              {finalMessage}
            </pre>
          )}
        </div>

        {/* Footer Actions */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <button
            type="button"
            onClick={handleCopy}
            className="btn btn-outline btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', fontWeight: '700' }}
          >
            {copied ? <CheckCheck size={15} color="#16a34a" /> : <Copy size={15} />}
            {copied ? 'Copied Template' : 'Copy Formatted Text'}
          </button>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button type="button" onClick={onClose} className="btn btn-outline btn-sm" style={{ padding: '8px 14px' }}>
              Cancel
            </button>
            <button
              type="button"
              disabled={sendingCloud}
              onClick={handleDirectSend}
              className="btn btn-sm"
              style={{
                backgroundColor: '#16a34a',
                border: '1px solid #16a34a',
                color: '#ffffff',
                padding: '9px 18px',
                fontSize: '0.86rem',
                fontWeight: '800',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <Send size={14} /> {sendingCloud ? 'Sending...' : 'Send Directly on WhatsApp'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
}
