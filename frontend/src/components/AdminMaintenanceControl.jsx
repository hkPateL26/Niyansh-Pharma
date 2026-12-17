import React, { useState, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Power, History, X, AlertTriangle, CheckCircle2, Mail, Clock, ShieldCheck, Loader2 } from 'lucide-react';

export default function AdminMaintenanceControl({ isDark }) {
  const [enabled, setEnabled] = useState(false);
  const [history, setHistory] = useState([]);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [noteInput, setNoteInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const getAdminToken = () => {
    try {
      return localStorage.getItem('niyansh_admin_token') || '';
    } catch {
      return '';
    }
  };

  const fetchMaintenanceAdmin = useCallback(async () => {
    const token = getAdminToken();
    if (!token) return;
    try {
      const res = await fetch('/api/settings/maintenance-admin', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data?.success) {
        setEnabled(Boolean(data.enabled));
        setHistory(Array.isArray(data.history) ? data.history : []);
      }
    } catch (_) {
      // Ignore transient errors
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    fetchMaintenanceAdmin();
  }, [fetchMaintenanceAdmin]);

  const handleConfirmToggle = async () => {
    const token = getAdminToken();
    if (!token || submitting) return;
    const targetEnabled = !enabled;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/settings/maintenance-toggle', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          enabled: targetEnabled,
          note: noteInput.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setFeedback({ type: 'error', text: data.message || 'Failed to update maintenance mode.' });
        return;
      }
      const nextState = data.state || {};
      setEnabled(Boolean(nextState.enabled));
      setHistory(Array.isArray(nextState.history) ? nextState.history : []);
      setNoteInput('');
      setShowConfirmModal(false);
      window.dispatchEvent(new CustomEvent('maintenance:updated', { detail: nextState }));

      const es = data.emailSummary || {};
      const emailMsg = es.pending
        ? 'Emails are dispatching in background.'
        : `Notified ${es.emailsSent || 0}/${es.emailsTotal || 0} chemists & admins.`;
      setFeedback({
        type: 'success',
        text: `${targetEnabled ? 'Maintenance Mode ON' : 'Site is Back Online'} • ${emailMsg}`,
      });
      setTimeout(() => setFeedback(null), 6500);
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Network error updating maintenance mode.' });
    } finally {
      setSubmitting(false);
    }
  };

  const formatTs = (iso) => {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      });
    } catch {
      return iso;
    }
  };

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', position: 'relative' }}>
        {/* Main Maintenance Toggle Pill (SuperAdmin Only) */}
        <button
          type="button"
          onClick={() => {
            setFeedback(null);
            setShowConfirmModal(true);
          }}
          disabled={loadingStatus}
          title={enabled ? 'Website is UNDER MAINTENANCE — Click to bring site online' : 'Website is LIVE — Click to enable Maintenance Mode'}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '7px',
            height: '36px',
            padding: '0 12px',
            borderRadius: '8px',
            border: `1.5px solid ${enabled ? '#ef4444' : isDark ? 'rgba(16, 185, 129, 0.45)' : '#a7f3d0'}`,
            backgroundColor: enabled
              ? (isDark ? 'rgba(239, 68, 68, 0.18)' : '#fef2f2')
              : (isDark ? 'rgba(16, 185, 129, 0.14)' : '#ecfdf5'),
            color: enabled
              ? (isDark ? '#fca5a5' : '#b91c1c')
              : (isDark ? '#6ee7b7' : '#047857'),
            fontSize: '0.76rem',
            fontWeight: '800',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            transition: 'all 0.16s ease',
          }}
        >
          <span
            style={{
              width: '7px',
              height: '7px',
              borderRadius: '50%',
              backgroundColor: enabled ? '#ef4444' : '#10b981',
              boxShadow: enabled ? '0 0 0 3px rgba(239,68,68,0.22)' : '0 0 0 3px rgba(16,185,129,0.2)',
            }}
          />
          <Power size={13} />
          <span className="admin-header-profile-text">
            {enabled ? 'Maintenance ON' : 'Site Live'}
          </span>
        </button>

        {/* History Button */}
        <button
          type="button"
          onClick={() => {
            fetchMaintenanceAdmin();
            setShowHistoryModal(true);
          }}
          title="Maintenance ON/OFF History"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '36px',
            height: '36px',
            borderRadius: '8px',
            border: `1.5px solid ${isDark ? 'rgba(148, 163, 184, 0.28)' : '#e2e8f0'}`,
            backgroundColor: isDark ? 'rgba(30, 41, 59, 0.85)' : '#ffffff',
            color: isDark ? '#cbd5e1' : '#475569',
            cursor: 'pointer',
          }}
        >
          <History size={15} />
        </button>

        {feedback && (
          <div
            style={{
              position: 'fixed',
              top: '70px',
              right: '16px',
              zIndex: 10060,
              padding: '10px 14px',
              borderRadius: '10px',
              backgroundColor: feedback.type === 'error' ? '#fef2f2' : '#ecfdf5',
              border: `1px solid ${feedback.type === 'error' ? '#fca5a5' : '#6ee7b7'}`,
              color: feedback.type === 'error' ? '#991b1b' : '#065f46',
              fontSize: '0.8rem',
              fontWeight: '700',
              boxShadow: '0 10px 25px rgba(0,0,0,0.12)',
              maxWidth: '340px',
            }}
          >
            {feedback.text}
          </div>
        )}
      </div>

      {/* Confirmation Modal */}
      {showConfirmModal && typeof document !== 'undefined' && createPortal(
        <div
          onClick={() => !submitting && setShowConfirmModal(false)}
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10080,
            backgroundColor: 'rgba(15, 23, 42, 0.72)',
            backdropFilter: 'blur(5px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '460px',
              backgroundColor: '#ffffff',
              color: '#0f172a',
              borderRadius: '16px',
              padding: '24px',
              boxShadow: '0 25px 50px rgba(0,0,0,0.28)',
              border: '1px solid #e2e8f0',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px', marginBottom: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div
                  style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: '10px',
                    backgroundColor: enabled ? '#ecfdf5' : '#fef2f2',
                    color: enabled ? '#059669' : '#dc2626',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {enabled ? <CheckCircle2 size={20} /> : <AlertTriangle size={20} />}
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.08rem', fontWeight: '800', color: '#0f172a' }}>
                    {enabled ? 'Bring Website Back Online?' : 'Enable Maintenance Mode?'}
                  </h3>
                  <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '2px' }}>
                    <ShieldCheck size={12} /> Super Admin Control
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowConfirmModal(false)}
                style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', padding: '4px' }}
              >
                <X size={18} />
              </button>
            </div>

            <p style={{ margin: '0 0 14px', fontSize: '0.86rem', color: '#475569', lineHeight: 1.55 }}>
              {enabled
                ? 'Confirming this will unlock the Public Website and Chemist Portal immediately, and send a "Website Back Online" email to all active chemists and admins.'
                : 'Confirming this will immediately show the Maintenance Page on both the Public Website and Chemist Portal, pause all non-admin backend APIs (HTTP 503), and email all active chemists and admins. Admin Console stays 100% active.'}
            </p>

            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                Note / Reason (optional — included in email &amp; history):
              </label>
              <input
                type="text"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                disabled={submitting}
                placeholder={enabled ? 'e.g. Upgrade completed successfully' : 'e.g. ERP stock sync & server maintenance'}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.85rem',
                  color: '#0f172a',
                  backgroundColor: '#f8fafc',
                }}
              />
            </div>

            {feedback?.type === 'error' && (
              <div style={{ marginBottom: '12px', padding: '8px 10px', borderRadius: '8px', backgroundColor: '#fef2f2', color: '#b91c1c', fontSize: '0.8rem', fontWeight: '600' }}>
                {feedback.text}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setShowConfirmModal(false)}
                style={{
                  padding: '9px 16px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  color: '#334155',
                  fontSize: '0.84rem',
                  fontWeight: '700',
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmToggle}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '7px',
                  padding: '9px 18px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: enabled ? '#059669' : '#dc2626',
                  color: '#ffffff',
                  fontSize: '0.84rem',
                  fontWeight: '800',
                  cursor: submitting ? 'not-allowed' : 'pointer',
                  opacity: submitting ? 0.75 : 1,
                }}
              >
                {submitting && <Loader2 size={15} className="animate-spin" />}
                {submitting
                  ? 'Applying & Emailing...'
                  : enabled
                  ? 'Yes, Bring Site Live'
                  : 'Yes, Enable Maintenance'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* History Modal */}
      {showHistoryModal && typeof document !== 'undefined' && createPortal(
        <div
          onClick={() => setShowHistoryModal(false)}
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10080,
            backgroundColor: 'rgba(15, 23, 42, 0.72)',
            backdropFilter: 'blur(5px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '620px',
              maxHeight: '85dvh',
              display: 'flex',
              flexDirection: 'column',
              backgroundColor: '#ffffff',
              color: '#0f172a',
              borderRadius: '16px',
              boxShadow: '0 25px 50px rgba(0,0,0,0.28)',
              border: '1px solid #e2e8f0',
              overflow: 'hidden',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '16px 20px', borderBottom: '1px solid #e2e8f0', backgroundColor: '#f8fafc' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <History size={18} color="#0c3d6c" />
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '800', color: '#0c3d6c' }}>
                  Maintenance Mode History
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowHistoryModal(false)}
                style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', padding: '4px' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '16px 20px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {history.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '28px 12px', color: '#64748b', fontSize: '0.88rem' }}>
                  No maintenance toggle history recorded yet.
                </div>
              ) : (
                history.map((item) => {
                  const isOn = item.action === 'ON';
                  return (
                    <div
                      key={item.id}
                      style={{
                        padding: '12px 14px',
                        borderRadius: '10px',
                        border: '1px solid #e2e8f0',
                        backgroundColor: '#f8fafc',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '6px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: '800',
                            padding: '3px 9px',
                            borderRadius: '999px',
                            backgroundColor: isOn ? '#fee2e2' : '#dcfce7',
                            color: isOn ? '#b91c1c' : '#15803d',
                          }}
                        >
                          {isOn ? 'MAINTENANCE ON' : 'SITE BACK ONLINE'}
                        </span>
                        <span style={{ fontSize: '0.76rem', color: '#64748b', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <Clock size={12} /> {formatTs(item.timestamp)}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.82rem', color: '#1e293b', fontWeight: '600' }}>
                        By: {item.byName} ({item.byEmail})
                      </div>
                      {item.note ? (
                        <div style={{ fontSize: '0.8rem', color: '#475569' }}>
                          Note: {item.note}
                        </div>
                      ) : null}
                      <div style={{ fontSize: '0.75rem', color: '#0c3d6c', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                        <Mail size={12} />
                        Emails sent: {item.emailsSent ?? 0} / {item.emailsTotal ?? 0}
                        {item.emailsFailed > 0 ? ` (${item.emailsFailed} failed)` : ''}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
