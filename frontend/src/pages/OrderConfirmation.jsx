import React, { useState, useEffect, useCallback } from 'react';
import { Link, useParams, useLocation } from 'react-router-dom';
import {
  CheckCircle2,
  Printer,
  MessageCircle,
  Package,
  Truck,
  Clock,
  MapPin,
  CreditCard,
  ArrowRight,
  FileSpreadsheet,
  XCircle,
  ShoppingBag,
  ShieldCheck,
  Gift,
  Copy,
  CheckCheck
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { openWholesaleInvoiceWindow } from '../utils/invoiceTemplate';
import { useLiveSync, SYNC_EVENTS } from '../utils/liveSync';
import {
  getDispatchDisplayFields,
  getDispatchModeLabel,
  getDispatchModeMeta
} from '../utils/dispatchUtils';
import SkeletonLoader from '../components/SkeletonLoader';

const ORDER_STEPS = ['Booked', 'Confirmed', 'Dispatched', 'Delivered'];

export default function OrderConfirmation() {
  const { orderNumber } = useParams();
  const location = useLocation();
  const { user, token } = useAuth();
  const { t } = useLanguage();

  const [order, setOrder] = useState(location.state?.order || null);
  const [whatsappUrl, setWhatsappUrl] = useState(location.state?.whatsappUrl || '');
  const [loading, setLoading] = useState(!location.state?.order);
  const [error, setError] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);
  const [copiedTrackId, setCopiedTrackId] = useState(false);

  const fetchLatestOrder = useCallback(async (isSilent = false) => {
    if (!orderNumber) return;
    if (!isSilent && !order) setLoading(true);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(orderNumber)}`, {
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(isSilent ? { 'x-silent-request': 'true' } : {})
        }
      });
      const data = res.ok ? await res.json() : null;
      if (data?.success && data?.order) {
        setOrder(data.order);
        if (data.whatsappUrl) setWhatsappUrl(data.whatsappUrl);
        setError('');
      } else if (!isSilent && !order) {
        setError('Order record could not be loaded.');
      }
    } catch (_) {
      if (!isSilent && !order) {
        setError('Network error while loading order details.');
      }
    } finally {
      if (!isSilent) setLoading(false);
    }
  }, [orderNumber, token]);

  useEffect(() => {
    fetchLatestOrder(false);
  }, [fetchLatestOrder]);

  useLiveSync((event) => {
    if (
      event.type === SYNC_EVENTS.ORDER_MUTATED ||
      event.type === 'TAB_FOCUSED_REVALIDATE'
    ) {
      fetchLatestOrder(true);
    }
  }, [fetchLatestOrder]);

  const formatINR = (val) => `₹${(Number(val) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const handlePrintGstBill = () => {
    if (!order) return;
    openWholesaleInvoiceWindow({
      invoiceNumber: order.orderNumber,
      invoiceDate: order.createdAt || new Date().toISOString(),
      shopName: order.shopName || user?.companyName || 'Chemist Store',
      retailerMobile: order.retailerMobile || user?.phone || 'N/A',
      retailerEmail: order.retailerEmail || user?.email || '',
      gstin: order.gstin || user?.gstin || '',
      drugLicense: order.drugLicense || user?.drugLicense1 || user?.drugLicense || '',
      items: (order.items || []).map((it) => ({
        ...it,
        lineSubtotal: it.itemTotal,
        lineGst: Math.round((((it.itemTotal || 0) * (it.gstRate ?? 12)) / 100) * 100) / 100
      })),
      taxableSubtotal: order.subTotal || 0,
      totalGstAmount: order.gstAmount || 0,
      grandTotal: order.grandTotal || 0,
      totalSchemeBonusUnits: (order.items || []).reduce((s, it) => s + (Number(it.bonusUnits) || 0), 0),
      paymentStatus: order.paymentStatus || 'Pending',
      trackingId: order.trackingId || '',
      dispatchDetails: order.dispatchDetails || null
    });
  };

  const handleDownloadCsv = () => {
    if (!order) return;
    const headers = ['Order No', 'Product Name', 'Company', 'Packing', 'Qty', 'Free Bonus', 'PTR (INR)', 'GST %', 'Taxable (INR)'];
    const rows = (order.items || []).map((it) => [
      `"${order.orderNumber}"`,
      `"${(it.productName || '').replace(/"/g, '""')}"`,
      `"${(it.company || '').replace(/"/g, '""')}"`,
      `"${(it.packing || '').replace(/"/g, '""')}"`,
      it.boxes || 1,
      it.bonusUnits || 0,
      (Number(it.unitPrice) || 0).toFixed(2),
      `${it.gstRate ?? 12}%`,
      (Number(it.itemTotal) || 0).toFixed(2)
    ]);
    const csv = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Niyansh_Order_${order.orderNumber}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleOpenWhatsApp = () => {
    if (whatsappUrl) {
      window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    if (!order) return;
    const msg = `*ORDER CONFIRMATION #${order.orderNumber}*\nStore: ${order.shopName}\nMobile: ${order.retailerMobile}\nGrand Total: ${formatINR(order.grandTotal)}\nStatus: ${order.orderStatus}`;
    window.open(`https://api.whatsapp.com/send?phone=919316566894&text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  const handleCancelOrder = async () => {
    if (!order || !token) return;
    setIsCancelling(true);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(order._id || order.orderNumber)}/cancel`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`
        }
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.order) {
        setOrder(data.order);
        setShowCancelConfirm(false);
      } else {
        setError(data.message || 'Could not cancel order.');
      }
    } catch (_) {
      setError('Network error cancelling order.');
    } finally {
      setIsCancelling(false);
    }
  };

  if (loading) {
    return (
      <div className="container" style={{ padding: '40px 16px' }}>
        <SkeletonLoader variant="table" rows={5} />
      </div>
    );
  }

  if (!order) {
    return (
      <div style={{ minHeight: '70vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '32px 16px', backgroundColor: 'var(--bg-main)' }}>
        <div style={{ maxWidth: '480px', width: '100%', backgroundColor: 'var(--bg-card)', borderRadius: '16px', padding: '32px', border: '1px solid var(--border-light)', textAlign: 'center' }}>
          <XCircle size={48} color="#dc2626" style={{ marginBottom: '12px' }} />
          <h2 style={{ margin: '0 0 8px' }}>Order Not Found</h2>
          <p style={{ color: 'var(--text-medium)', marginBottom: '20px' }}>{error || 'We could not find this wholesale order reference.'}</p>
          <Link to="/dashboard?tab=orders" className="btn btn-primary" style={{ textDecoration: 'none', borderRadius: '8px' }}>
            View My Wholesale Orders
          </Link>
        </div>
      </div>
    );
  }

  const isCancelled = order.orderStatus === 'Cancelled';
  const currentStepIdx = ORDER_STEPS.indexOf(order.orderStatus || 'Booked');
  const totalBonusUnits = (order.items || []).reduce((s, it) => s + (Number(it.bonusUnits) || 0), 0);

  return (
    <div style={{ backgroundColor: 'var(--bg-main)', minHeight: '100vh', padding: '24px 0 56px' }}>
      <div className="container" style={{ maxWidth: '980px' }}>
        {error && (
          <div role="alert" style={{ padding: '12px 16px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px', color: '#b91c1c', marginBottom: '16px', fontWeight: '600' }}>
            {error}
          </div>
        )}

        {/* Confirmation Hero Banner */}
        <div style={{
          background: isCancelled
            ? 'linear-gradient(135deg, #991b1b 0%, #dc2626 100%)'
            : 'linear-gradient(135deg, #065f46 0%, #059669 100%)',
          color: '#ffffff',
          borderRadius: '16px',
          padding: '26px 24px',
          marginBottom: '20px',
          boxShadow: '0 10px 28px rgba(5, 150, 105, 0.2)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div style={{ width: '54px', height: '54px', borderRadius: '14px', backgroundColor: 'rgba(255,255,255,0.18)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                {isCancelled ? <XCircle size={32} /> : <CheckCircle2 size={32} />}
              </div>
              <div>
                <div style={{ fontSize: '0.76rem', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.7px', color: '#d1fae5' }}>
                  {isCancelled ? 'Order Cancelled' : t('orderConfirm.badge', 'Wholesale Order Confirmed')}
                </div>
                <h1 style={{ margin: '2px 0', fontSize: '1.5rem', fontWeight: '900', color: '#ffffff' }}>
                  Order #{order.orderNumber}
                </h1>
                {order.trackingId && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', margin: '4px 0' }}>
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '2px 10px',
                      borderRadius: '999px',
                      backgroundColor: 'rgba(255,255,255,0.2)',
                      color: '#ffffff',
                      fontSize: '0.76rem',
                      fontWeight: '800',
                      fontFamily: 'monospace'
                    }}>
                      Track ID: {order.trackingId}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(order.trackingId).catch(() => {});
                        setCopiedTrackId(true);
                        setTimeout(() => setCopiedTrackId(false), 1800);
                      }}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '2px 8px',
                        borderRadius: '6px',
                        border: '1px solid rgba(255,255,255,0.35)',
                        backgroundColor: 'transparent',
                        color: '#ffffff',
                        fontSize: '0.72rem',
                        fontWeight: '700',
                        cursor: 'pointer'
                      }}
                    >
                      {copiedTrackId ? <CheckCheck size={12} /> : <Copy size={12} />}
                      {copiedTrackId ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                )}
                <div style={{ fontSize: '0.84rem', color: '#ecfdf5' }}>
                  Placed on {new Date(order.createdAt || Date.now()).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                </div>
              </div>
            </div>

            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '0.74rem', color: '#d1fae5', fontWeight: '700', textTransform: 'uppercase' }}>Grand Total</div>
              <div style={{ fontSize: '1.7rem', fontWeight: '900' }} className="tabular-nums">{formatINR(order.grandTotal)}</div>
              <span style={{
                display: 'inline-block',
                marginTop: '4px',
                padding: '3px 10px',
                borderRadius: '20px',
                fontSize: '0.72rem',
                fontWeight: '800',
                backgroundColor: order.paymentStatus === 'Paid' ? '#ffffff' : ['Pending Verification', 'In Clearing'].includes(order.paymentStatus) ? '#fef3c7' : order.paymentStatus === 'Bounced' ? '#fee2e2' : 'rgba(255,255,255,0.2)',
                color: order.paymentStatus === 'Paid' ? '#047857' : ['Pending Verification', 'In Clearing'].includes(order.paymentStatus) ? '#92400e' : order.paymentStatus === 'Bounced' ? '#b91c1c' : '#ffffff'
              }}>
                Payment: {order.paymentStatus || 'Pending'}
              </span>
            </div>
          </div>
        </div>

        {/* Live Fulfillment Stepper */}
        {!isCancelled && (
          <div style={{ backgroundColor: 'var(--bg-card)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px 20px', marginBottom: '20px' }}>
            <div style={{ fontSize: '0.82rem', fontWeight: '800', color: 'var(--text-medium)', textTransform: 'uppercase', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Truck size={15} color="var(--primary-blue)" /> Live Order Dispatch Status
            </div>
            <div className="np-order-steps-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '8px' }}>
              {ORDER_STEPS.map((step, idx) => {
                const completed = idx <= (currentStepIdx >= 0 ? currentStepIdx : 0);
                return (
                  <div key={step} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: '6px' }}>
                    <div style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '50%',
                      backgroundColor: completed ? '#059669' : 'var(--bg-surface-alt)',
                      color: completed ? '#ffffff' : 'var(--text-light)',
                      border: completed ? '2px solid #10b981' : '1px solid var(--border-light)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: '800',
                      fontSize: '0.82rem'
                    }}>
                      {completed ? '✓' : idx + 1}
                    </div>
                    <span style={{ fontSize: '0.78rem', fontWeight: completed ? '800' : '600', color: completed ? '#047857' : 'var(--text-light)' }}>
                      {step}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Quick Action Toolbar */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginBottom: '20px' }}>
          <button
            type="button"
            onClick={handlePrintGstBill}
            className="btn btn-primary"
            style={{ borderRadius: '10px', padding: '10px 18px', display: 'inline-flex', alignItems: 'center', gap: '7px', fontWeight: '800', cursor: 'pointer' }}
          >
            <Printer size={16} /> Print / Download GST Tax Invoice
          </button>

          <button
            type="button"
            onClick={handleOpenWhatsApp}
            style={{ backgroundColor: '#16a34a', color: '#ffffff', border: 'none', borderRadius: '10px', padding: '10px 18px', display: 'inline-flex', alignItems: 'center', gap: '7px', fontWeight: '800', cursor: 'pointer' }}
          >
            <MessageCircle size={16} /> Send Order on WhatsApp
          </button>

          <button
            type="button"
            onClick={handleDownloadCsv}
            style={{ backgroundColor: 'var(--bg-card)', color: 'var(--text-dark)', border: '1px solid var(--border-light)', borderRadius: '10px', padding: '10px 16px', display: 'inline-flex', alignItems: 'center', gap: '7px', fontWeight: '700', cursor: 'pointer' }}
          >
            <FileSpreadsheet size={16} /> Export CSV
          </button>

          <Link
            to="/dashboard?tab=orders"
            style={{ backgroundColor: '#eff6ff', color: '#0c3d6c', border: '1px solid #bfdbfe', borderRadius: '10px', padding: '10px 16px', display: 'inline-flex', alignItems: 'center', gap: '7px', fontWeight: '800', textDecoration: 'none' }}
          >
            <Package size={16} /> Track in My Orders <ArrowRight size={15} />
          </Link>

          <Link
            to="/products"
            style={{ backgroundColor: 'var(--bg-card)', color: 'var(--text-medium)', border: '1px solid var(--border-light)', borderRadius: '10px', padding: '10px 16px', display: 'inline-flex', alignItems: 'center', gap: '7px', fontWeight: '700', textDecoration: 'none' }}
          >
            <ShoppingBag size={16} /> Continue Shopping
          </Link>
        </div>

        {/* Store & Payment Metadata Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px', marginBottom: '20px' }}>
          <div style={{ backgroundColor: 'var(--bg-card)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
            <h3 style={{ margin: '0 0 10px', fontSize: '0.96rem', fontWeight: '800', color: 'var(--primary-blue)', display: 'flex', alignItems: 'center', gap: '7px' }}>
              <MapPin size={16} /> Store &amp; Dispatch Details
            </h3>
            <div style={{ fontSize: '0.84rem', color: 'var(--text-dark)', display: 'flex', flexDirection: 'column', gap: '5px', lineHeight: 1.5 }}>
              <div><strong>Pharmacy / Store:</strong> {order.shopName}</div>
              <div><strong>Mobile:</strong> +91 {order.retailerMobile}</div>
              {order.gstin && <div><strong>GSTIN:</strong> {order.gstin}</div>}
              {order.drugLicense && <div><strong>Drug License:</strong> {order.drugLicense}</div>}
              {(order.deliveryAddress || order.city || order.pincode) && (
                <div>
                  <strong>Delivery Address:</strong> {[order.deliveryAddress, order.city, order.pincode].filter(Boolean).join(', ')}
                </div>
              )}
              <div><strong>Dispatch Mode:</strong> {order.deliveryMethod || 'Cold-Chain Wholesale Dispatch'}</div>
              {order.trackingId && (
                <div>
                  <strong>Tracking ID:</strong>{' '}
                  <span style={{ fontFamily: 'monospace', fontWeight: '800', color: 'var(--primary-blue)' }}>{order.trackingId}</span>
                </div>
              )}
              {order.dispatchDetails?.mode && (
                <div style={{
                  marginTop: '8px',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  backgroundColor: getDispatchModeMeta(order.dispatchDetails.mode)?.bg || '#eff6ff',
                  border: `1px solid ${getDispatchModeMeta(order.dispatchDetails.mode)?.border || '#bfdbfe'}`,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4px'
                }}>
                  <div style={{
                    fontSize: '0.76rem',
                    fontWeight: '800',
                    textTransform: 'uppercase',
                    color: getDispatchModeMeta(order.dispatchDetails.mode)?.accent || '#0c3d6c',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px'
                  }}>
                    <Truck size={13} /> Dispatched via {getDispatchModeLabel(order.dispatchDetails.mode)}
                  </div>
                  {getDispatchDisplayFields(order.dispatchDetails).map((f) => (
                    <div key={f.label} style={{ fontSize: '0.82rem' }}>
                      <strong>{f.label}:</strong>{' '}
                      <span style={{ fontFamily: f.type === 'code' ? 'monospace' : 'inherit', fontWeight: f.type === 'code' ? '800' : '600' }}>
                        {f.value}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {order.orderNotes && <div><strong>Notes:</strong> {order.orderNotes}</div>}
            </div>
          </div>

          <div style={{ backgroundColor: 'var(--bg-card)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px' }}>
            <h3 style={{ margin: '0 0 10px', fontSize: '0.96rem', fontWeight: '800', color: 'var(--primary-blue)', display: 'flex', alignItems: 'center', gap: '7px' }}>
              <CreditCard size={16} /> Billing &amp; Settlement Summary
            </h3>
            <div style={{ fontSize: '0.84rem', color: 'var(--text-dark)', display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Payment Mode:</span>
                <strong>{order.paymentMethod || 'Credit Terms (21 Days)'}</strong>
              </div>
              {order.paymentRef && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>Transaction Ref:</span>
                  <strong>{order.paymentRef}</strong>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Taxable Subtotal (PTR):</span>
                <strong className="tabular-nums">{formatINR(order.subTotal)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>GST (CGST + SGST):</span>
                <strong className="tabular-nums">{formatINR(order.gstAmount)}</strong>
              </div>
              {totalBonusUnits > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#15803d', fontWeight: '700' }}>
                  <span>Free Scheme Units:</span>
                  <span>+{totalBonusUnits} Free Units</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '8px', borderTop: '1px dashed var(--border-light)', fontSize: '1.02rem', fontWeight: '900', color: 'var(--primary-blue)' }}>
                <span>Invoice Total:</span>
                <span className="tabular-nums">{formatINR(order.grandTotal)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Ordered Items Table */}
        <div style={{ backgroundColor: 'var(--bg-card)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '18px', marginBottom: '20px', overflowX: 'auto' }}>
          <h3 style={{ margin: '0 0 12px', fontSize: '0.98rem', fontWeight: '800', color: 'var(--text-dark)' }}>
            Ordered Formulations ({order.items?.length || 0})
          </h3>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem', minWidth: '600px' }}>
            <thead>
              <tr style={{ backgroundColor: 'var(--bg-surface-alt)', textAlign: 'left', color: 'var(--text-medium)', borderBottom: '1px solid var(--border-light)' }}>
                <th style={{ padding: '10px 8px' }}>#</th>
                <th style={{ padding: '10px 8px' }}>Medicine &amp; Company</th>
                <th style={{ padding: '10px 8px' }}>Packing</th>
                <th style={{ padding: '10px 8px', textAlign: 'right' }}>Qty</th>
                <th style={{ padding: '10px 8px', textAlign: 'right' }}>Free</th>
                <th style={{ padding: '10px 8px', textAlign: 'right' }}>PTR</th>
                <th style={{ padding: '10px 8px', textAlign: 'right' }}>GST</th>
                <th style={{ padding: '10px 8px', textAlign: 'right' }}>Taxable</th>
              </tr>
            </thead>
            <tbody>
              {(order.items || []).map((it, idx) => (
                <tr key={idx} style={{ borderBottom: '1px solid var(--border-light)' }}>
                  <td style={{ padding: '10px 8px' }}>{idx + 1}</td>
                  <td style={{ padding: '10px 8px' }}>
                    <div style={{ fontWeight: '700', color: 'var(--text-dark)' }}>{it.productName}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-light)' }}>{it.company || 'Niyansh Pharma'}</div>
                    {it.scheme && (
                      <span style={{ fontSize: '0.7rem', color: '#15803d', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                        <Gift size={10} /> {it.scheme}
                      </span>
                    )}
                  </td>
                  <td style={{ padding: '10px 8px', color: 'var(--text-medium)' }}>{it.packing || `${it.unitsPerBox || 1} Pack`}</td>
                  <td style={{ padding: '10px 8px', textAlign: 'right', fontWeight: '700' }}>{it.boxes}</td>
                  <td style={{ padding: '10px 8px', textAlign: 'right', color: '#15803d', fontWeight: '700' }}>{it.bonusUnits > 0 ? `+${it.bonusUnits}` : '-'}</td>
                  <td style={{ padding: '10px 8px', textAlign: 'right' }} className="tabular-nums">{formatINR(it.unitPrice)}</td>
                  <td style={{ padding: '10px 8px', textAlign: 'right' }}>{it.gstRate ?? 12}%</td>
                  <td style={{ padding: '10px 8px', textAlign: 'right', fontWeight: '800' }} className="tabular-nums">{formatINR(it.itemTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Cancel Option (Only when still in Booked status & authenticated) */}
        {order.orderStatus === 'Booked' && token && (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', padding: '14px 18px', backgroundColor: 'var(--bg-card)', borderRadius: '12px', border: '1px solid var(--border-light)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.82rem', color: 'var(--text-medium)' }}>
              <Clock size={16} color="var(--primary-blue)" />
              <span>Need to modify items before warehouse confirmation? You can cancel newly booked orders here.</span>
            </div>
            {!showCancelConfirm ? (
              <button
                type="button"
                onClick={() => setShowCancelConfirm(true)}
                style={{ padding: '8px 14px', borderRadius: '8px', backgroundColor: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', fontWeight: '700', fontSize: '0.82rem', cursor: 'pointer' }}
              >
                Cancel Order
              </button>
            ) : (
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <button
                  type="button"
                  disabled={isCancelling}
                  onClick={handleCancelOrder}
                  style={{ padding: '8px 14px', borderRadius: '8px', backgroundColor: '#dc2626', color: '#ffffff', border: 'none', fontWeight: '700', fontSize: '0.82rem', cursor: 'pointer' }}
                >
                  {isCancelling ? 'Cancelling...' : 'Confirm Cancel'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowCancelConfirm(false)}
                  style={{ padding: '8px 12px', borderRadius: '8px', backgroundColor: 'var(--bg-surface-alt)', color: 'var(--text-dark)', border: '1px solid var(--border-light)', fontWeight: '700', fontSize: '0.82rem', cursor: 'pointer' }}
                >
                  Keep Order
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
