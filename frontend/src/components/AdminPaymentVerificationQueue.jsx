import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  Eye,
  RefreshCw,
  Phone,
  Ban,
  Check,
  X,
  Calendar,
  Landmark
} from 'lucide-react';
import { getPaymentStatusMeta, getMethodLabel } from '../utils/paymentStatusBadge';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

export default function AdminPaymentVerificationQueue({
  items = [],
  summary = {},
  scopeFilter = 'pending',
  onScopeChange,
  onVerifyAction,
  onRefresh,
  verifyingId = '',
  formatCurrency,
  formatDate
}) {
  const [proofModalItem, setProofModalItem] = useState(null);
  const [actionModal, setActionModal] = useState(null); // { item, mode: 'bounce' | 'reject' }
  const [reasonInput, setReasonInput] = useState('');
  const [bounceFeeInput, setBounceFeeInput] = useState('500');
  const [holdAccountInput, setHoldAccountInput] = useState(true);
  useBodyScrollLock(Boolean(proofModalItem || actionModal));

  const openActionDialog = (item, mode) => {
    setActionModal({ item, mode });
    setReasonInput(
      mode === 'bounce'
        ? 'Insufficient Funds / Dishonoured in Clearing'
        : 'Transaction UTR not matched in Kotak/Axis Bank statement'
    );
    setBounceFeeInput(mode === 'bounce' ? '500' : '0');
    setHoldAccountInput(mode === 'bounce');
  };

  const handleConfirmActionDialog = (e) => {
    e.preventDefault();
    if (!actionModal) return;
    onVerifyAction(actionModal.item, actionModal.mode, {
      rejectionReason: reasonInput.trim(),
      bounceFee: actionModal.mode === 'bounce' ? parseFloat(bounceFeeInput) || 0 : 0,
      billingHold: actionModal.mode === 'bounce' ? holdAccountInput : false
    });
    setActionModal(null);
  };

  const pendingCount = summary?.totalPendingCount || 0;
  const totalPendingAmt = summary?.totalPendingAmount || 0;

  return (
    <div
      className="card"
      style={{
        padding: '20px',
        border: pendingCount > 0 ? '1.5px solid #fcd34d' : '1px solid var(--border-light)',
        backgroundColor: pendingCount > 0 ? 'rgba(254, 243, 199, 0.16)' : 'var(--bg-card)'
      }}
    >
      {/* Header Row */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: '800', color: 'var(--primary-blue)', display: 'flex', alignItems: 'center', gap: '7px' }}>
              <Clock size={18} color="#d97706" /> Cheque Clearing &amp; Payment Verification Desk
            </h3>
            {pendingCount > 0 && (
              <span style={{ backgroundColor: '#fef3c7', color: '#92400e', border: '1px solid #fde68a', padding: '2px 10px', borderRadius: '14px', fontSize: '0.74rem', fontWeight: '800' }}>
                {pendingCount} Pending ({formatCurrency(totalPendingAmt)})
              </span>
            )}
          </div>
          <p style={{ margin: '3px 0 0', fontSize: '0.82rem', color: 'var(--text-medium)' }}>
            Verify Kotak UPI UTRs, NEFT transfers &amp; CTS Cheques/PDCs before crediting retailer ledgers.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <div style={{ display: 'inline-flex', backgroundColor: '#f1f5f9', padding: '3px', borderRadius: '8px', gap: '2px' }}>
            {[
              { key: 'pending', label: `Queue (${pendingCount})` },
              { key: 'bounced', label: `Bounced / Rejected (${summary?.bouncedCount || 0})` },
              { key: 'all', label: 'All History' }
            ].map((tab) => {
              const active = scopeFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => onScopeChange(tab.key)}
                  style={{
                    padding: '5px 10px',
                    borderRadius: '6px',
                    border: 'none',
                    fontSize: '0.76rem',
                    fontWeight: '700',
                    cursor: 'pointer',
                    backgroundColor: active ? '#ffffff' : 'transparent',
                    color: active ? '#0c3d6c' : '#64748b',
                    boxShadow: active ? '0 1px 4px rgba(0,0,0,0.08)' : 'none'
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <button type="button" onClick={onRefresh} className="btn btn-outline btn-sm" style={{ gap: '5px', fontSize: '0.78rem' }}>
            <RefreshCw size={13} /> Sync Queue
          </button>
        </div>
      </div>

      {/* Empty Queue State */}
      {items.length === 0 ? (
        <div style={{ padding: '24px 16px', textAlign: 'center', backgroundColor: '#ffffff', borderRadius: '10px', border: '1px dashed #cbd5e1', color: 'var(--text-medium)', fontSize: '0.86rem' }}>
          <CheckCircle2 size={26} color="#16a34a" style={{ marginBottom: '6px' }} />
          <div style={{ fontWeight: '700', color: '#0f172a' }}>
            {scopeFilter === 'pending' ? 'All caught up! Zero pending UTRs or uncleared cheques.' : 'No matching verification records found.'}
          </div>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="admin-table-container admin-ledgers-desktop-table">
            <table className="admin-table" style={{ width: '100%', minWidth: '1040px' }}>
              <thead>
                <tr>
                  <th>Retailer &amp; Store</th>
                  <th>Mode &amp; Status</th>
                  <th>Ref / Cheque No &amp; Bank</th>
                  <th>Submission / Cheque Date</th>
                  <th style={{ textAlign: 'right' }}>Amount</th>
                  <th>Proof</th>
                  <th style={{ textAlign: 'center', minWidth: '240px' }}>Verification Action</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const stMeta = getPaymentStatusMeta(item.status);
                  const rowKey = `${item.retailerMobile}:${item.paymentId}`;
                  const isBusy = verifyingId === rowKey;
                  const canVerify = item.status === 'Pending Verification' || item.status === 'In Clearing';
                  const isCheque = item.method === 'Cheque';

                  return (
                    <tr key={rowKey} style={{ borderBottom: '1px solid var(--border-light)' }}>
                      <td style={{ padding: '10px 12px', verticalAlign: 'middle' }}>
                        <div style={{ fontWeight: '700', color: 'var(--text-dark)' }}>{item.shopName}</div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-medium)' }}>Mob: {item.retailerMobile}</div>
                        {item.invoiceNumber && (
                          <div style={{ fontSize: '0.72rem', color: '#2563eb', fontWeight: '700' }}>Inv: {item.invoiceNumber}</div>
                        )}
                      </td>

                      <td style={{ padding: '10px 12px', verticalAlign: 'middle' }}>
                        <div style={{ fontWeight: '700', fontSize: '0.82rem', marginBottom: '4px' }}>
                          {getMethodLabel(item.method)}{item.isPdc ? ' (PDC)' : ''}
                        </div>
                        <span style={{ padding: '2px 8px', borderRadius: '10px', fontSize: '0.72rem', fontWeight: '800', backgroundColor: stMeta.bg, color: stMeta.color, border: `1px solid ${stMeta.border}` }}>
                          {stMeta.label}
                        </span>
                      </td>

                      <td style={{ padding: '10px 12px', verticalAlign: 'middle' }}>
                        <div style={{ fontFamily: 'monospace', fontWeight: '800', color: '#0c3d6c', fontSize: '0.84rem' }}>
                          {item.transactionRef || item.paymentId}
                        </div>
                        {item.bankName && (
                          <div style={{ fontSize: '0.76rem', color: '#475569', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '2px' }}>
                            <Landmark size={11} /> {item.bankName} {item.ifscCode ? `(${item.ifscCode})` : ''}
                          </div>
                        )}
                        {item.rejectionReason && (
                          <div style={{ fontSize: '0.72rem', color: '#dc2626', fontWeight: '700', marginTop: '2px' }}>
                            {item.rejectionReason}
                          </div>
                        )}
                      </td>

                      <td style={{ padding: '10px 12px', verticalAlign: 'middle', fontSize: '0.8rem', color: 'var(--text-medium)' }}>
                        <div>Sub: {formatDate(item.date)}</div>
                        {item.chequeDate && (
                          <div style={{ fontWeight: '700', color: item.isPdc ? '#1d4ed8' : '#334155', display: 'flex', alignItems: 'center', gap: '3px', marginTop: '2px' }}>
                            <Calendar size={11} /> {isCheque ? 'Chq' : 'Txn'}: {formatDate(item.chequeDate)}
                          </div>
                        )}
                      </td>

                      <td style={{ padding: '10px 12px', textAlign: 'right', verticalAlign: 'middle', fontWeight: '900', fontSize: '0.95rem', color: '#0c3d6c' }}>
                        {formatCurrency(item.amount)}
                      </td>

                      <td style={{ padding: '10px 12px', verticalAlign: 'middle' }}>
                        {item.proofUrl ? (
                          <button
                            type="button"
                            onClick={() => setProofModalItem(item)}
                            className="btn btn-outline btn-sm"
                            style={{ padding: '4px 8px', fontSize: '0.74rem', gap: '4px', display: 'inline-flex', alignItems: 'center' }}
                          >
                            <Eye size={12} /> Photo
                          </button>
                        ) : (
                          <span style={{ fontSize: '0.74rem', color: '#94a3b8' }}>No photo</span>
                        )}
                      </td>

                      <td style={{ padding: '10px 12px', textAlign: 'center', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                        {canVerify ? (
                          <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => onVerifyAction(item, 'clear', {})}
                              style={{
                                padding: '5px 10px', borderRadius: '6px', border: 'none',
                                backgroundColor: '#16a34a', color: '#ffffff', fontWeight: '800',
                                fontSize: '0.74rem', cursor: isBusy ? 'wait' : 'pointer',
                                display: 'inline-flex', alignItems: 'center', gap: '4px'
                              }}
                              title="Confirm money realized in bank & deduct FIFO"
                            >
                              <Check size={13} /> Clear
                            </button>

                            {isCheque ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => openActionDialog(item, 'bounce')}
                                style={{
                                  padding: '5px 10px', borderRadius: '6px', border: '1px solid #fecaca',
                                  backgroundColor: '#fee2e2', color: '#dc2626', fontWeight: '800',
                                  fontSize: '0.74rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px'
                                }}
                                title="Mark cheque bounced / dishonoured"
                              >
                                <Ban size={12} /> Bounce
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => openActionDialog(item, 'reject')}
                                style={{
                                  padding: '5px 10px', borderRadius: '6px', border: '1px solid #fecaca',
                                  backgroundColor: '#fef2f2', color: '#b91c1c', fontWeight: '800',
                                  fontSize: '0.74rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px'
                                }}
                                title="Reject unmatched / fake UTR"
                              >
                                <XCircle size={12} /> Reject
                              </button>
                            )}
                          </div>
                        ) : (
                          <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                            {item.status === 'Bounced' && (
                              <a
                                href={`https://api.whatsapp.com/send?phone=91${item.retailerMobile}&text=${encodeURIComponent(
                                  [
                                    '⚠️ *NIYANSH PHARMA • CHEQUE RETURN NOTICE*',
                                    `> B2B Accounts & Settlement Alert for *${item.shopName}*`,
                                    '',
                                    `📄 *Cheque / Ref:* \`${item.transactionRef || 'N/A'}\``,
                                    `💰 *Amount:* *${formatCurrency(item.amount)}*`,
                                    `❗ *Reason:* ${item.rejectionReason || 'Clearing return'}`,
                                    '',
                                    'Kindly arrange immediate settlement via UPI (`9909923130@kotak`) or NEFT/RTGS to restore uninterrupted wholesale billing.',
                                    '',
                                    '📞 *Accounts Helpline:* +91 93165 66894',
                                    '_Niyansh Pharma Accounts Desk_'
                                  ].join('\n')
                                )}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                style={{ padding: '4px 9px', borderRadius: '6px', backgroundColor: '#25D366', color: '#fff', fontSize: '0.72rem', fontWeight: '700', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                              >
                                <Phone size={11} /> Notify Bounce
                              </a>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="admin-ledgers-mobile-cards">
            {items.map((item) => {
              const stMeta = getPaymentStatusMeta(item.status);
              const rowKey = `${item.retailerMobile}:${item.paymentId}`;
              const isBusy = verifyingId === rowKey;
              const canVerify = item.status === 'Pending Verification' || item.status === 'In Clearing';
              const isCheque = item.method === 'Cheque';

              return (
                <div
                  key={rowKey}
                  style={{
                    backgroundColor: '#ffffff',
                    borderRadius: '12px',
                    padding: '14px',
                    border: '1px solid #e2e8f0',
                    marginBottom: '10px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px' }}>
                    <div>
                      <div style={{ fontWeight: '800', color: '#0f172a', fontSize: '0.92rem' }}>{item.shopName}</div>
                      <div style={{ fontSize: '0.76rem', color: '#64748b' }}>Mob: {item.retailerMobile}</div>
                    </div>
                    <span style={{ padding: '2px 8px', borderRadius: '12px', fontSize: '0.7rem', fontWeight: '800', backgroundColor: stMeta.bg, color: stMeta.color, border: `1px solid ${stMeta.border}` }}>
                      {stMeta.label}
                    </span>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#f8fafc', padding: '8px 10px', borderRadius: '8px' }}>
                    <div>
                      <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{getMethodLabel(item.method)}{item.isPdc ? ' (PDC)' : ''}</div>
                      <div style={{ fontFamily: 'monospace', fontWeight: '800', color: '#0c3d6c', fontSize: '0.84rem' }}>{item.transactionRef}</div>
                    </div>
                    <div style={{ fontWeight: '900', fontSize: '1.08rem', color: '#0c3d6c' }}>{formatCurrency(item.amount)}</div>
                  </div>

                  {item.bankName && (
                    <div style={{ fontSize: '0.75rem', color: '#475569' }}>Bank: {item.bankName} {item.chequeDate ? `• Date: ${formatDate(item.chequeDate)}` : ''}</div>
                  )}

                  {canVerify && (
                    <div style={{ display: 'grid', gridTemplateColumns: item.proofUrl ? '1fr 1fr 1fr' : '1fr 1fr', gap: '6px', paddingTop: '6px', borderTop: '1px solid #f1f5f9' }}>
                      {item.proofUrl && (
                        <button type="button" onClick={() => setProofModalItem(item)} className="btn btn-outline btn-sm" style={{ fontSize: '0.74rem' }}>
                          <Eye size={12} /> Proof
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onVerifyAction(item, 'clear', {})}
                        style={{ padding: '7px 6px', borderRadius: '6px', border: 'none', backgroundColor: '#16a34a', color: '#fff', fontWeight: '800', fontSize: '0.75rem', cursor: 'pointer' }}
                      >
                        ✓ Clear
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => openActionDialog(item, isCheque ? 'bounce' : 'reject')}
                        style={{ padding: '7px 6px', borderRadius: '6px', border: '1px solid #fecaca', backgroundColor: '#fee2e2', color: '#dc2626', fontWeight: '800', fontSize: '0.75rem', cursor: 'pointer' }}
                      >
                        {isCheque ? '✕ Bounce' : '✕ Reject'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Proof Image Lightbox */}
      {proofModalItem && typeof document !== 'undefined' && createPortal(
        <div
          data-lenis-prevent
          data-modal-lock="true"
          role="dialog"
          aria-modal="true"
          onClick={(e) => { if (e.target === e.currentTarget) setProofModalItem(null); }}
          style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', backgroundColor: 'rgba(15, 23, 42, 0.8)', zIndex: 10050, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', overflow: 'hidden', overscrollBehavior: 'contain' }}
        >
          <div data-lenis-prevent className="card np-modal-shell" style={{ maxWidth: '640px', width: '100%', maxHeight: 'min(90dvh, calc(100% - 16px))', display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: '16px', backgroundColor: 'var(--bg-card, #ffffff)', borderRadius: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexShrink: 0 }}>
              <div>
                <h4 style={{ margin: 0, color: '#0c3d6c', fontWeight: '800' }}>{proofModalItem.shopName} — Payment Proof</h4>
                <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  {proofModalItem.method} • {proofModalItem.transactionRef} • {formatCurrency(proofModalItem.amount)}
                </div>
              </div>
              <button type="button" onClick={() => setProofModalItem(null)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>
            <div data-lenis-prevent style={{ backgroundColor: '#f1f5f9', borderRadius: '10px', padding: '10px', textAlign: 'center', flex: 1, minHeight: 0, overflow: 'auto', WebkitOverflowScrolling: 'touch', overscrollBehavior: 'contain' }}>
              <img src={proofModalItem.proofUrl} alt="Payment Proof" style={{ maxWidth: '100%', maxHeight: '58vh', objectFit: 'contain', borderRadius: '6px' }} />
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Bounce / Reject Reason Dialog */}
      {actionModal && typeof document !== 'undefined' && createPortal(
        <div
          data-lenis-prevent
          data-modal-lock="true"
          role="dialog"
          aria-modal="true"
          onClick={(e) => { if (e.target === e.currentTarget) setActionModal(null); }}
          style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', backgroundColor: 'rgba(15, 23, 42, 0.7)', zIndex: 10050, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', overflow: 'hidden', overscrollBehavior: 'contain' }}
        >
          <form data-lenis-prevent onSubmit={handleConfirmActionDialog} className="card np-modal-shell" style={{ maxWidth: '460px', width: '100%', maxHeight: 'min(90dvh, calc(100% - 16px))', overflowY: 'auto', WebkitOverflowScrolling: 'touch', overscrollBehavior: 'contain', padding: '20px', backgroundColor: 'var(--bg-card, #ffffff)', borderRadius: '14px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h4 style={{ margin: 0, color: '#dc2626', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <AlertTriangle size={18} />
                {actionModal.mode === 'bounce' ? 'Mark Cheque as Bounced' : 'Reject Unverified Payment'}
              </h4>
              <button type="button" onClick={() => setActionModal(null)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <div style={{ fontSize: '0.82rem', backgroundColor: '#fef2f2', padding: '10px', borderRadius: '8px', border: '1px solid #fecaca', color: '#7f1d1d' }}>
              Retailer: <strong>{actionModal.item.shopName}</strong><br />
              Ref: <strong>{actionModal.item.transactionRef}</strong> • Amount: <strong>{formatCurrency(actionModal.item.amount)}</strong>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label style={{ fontSize: '0.78rem', fontWeight: '700', color: '#334155' }}>Reason *</label>
              <input
                type="text"
                required
                value={reasonInput}
                onChange={(e) => setReasonInput(e.target.value)}
                style={{ padding: '9px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
              />
            </div>

            {actionModal.mode === 'bounce' && (
              <>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <label style={{ fontSize: '0.78rem', fontWeight: '700', color: '#334155' }}>
                    Optional Bounce / Return Handling Fee (₹)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={bounceFeeInput}
                    onChange={(e) => setBounceFeeInput(e.target.value)}
                    style={{ padding: '9px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                  />
                </div>

                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.82rem', fontWeight: '700', color: '#991b1b', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={holdAccountInput}
                    onChange={(e) => setHoldAccountInput(e.target.checked)}
                  />
                  Place retailer credit billing on hold until resolved
                </label>
              </>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
              <button type="button" onClick={() => setActionModal(null)} className="btn btn-outline btn-sm">Cancel</button>
              <button type="submit" style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', backgroundColor: '#dc2626', color: '#ffffff', fontWeight: '800', cursor: 'pointer', fontSize: '0.82rem' }}>
                {actionModal.mode === 'bounce' ? 'Confirm Cheque Bounce' : 'Confirm Rejection'}
              </button>
            </div>
          </form>
        </div>,
        document.body
      )}
    </div>
  );
}
