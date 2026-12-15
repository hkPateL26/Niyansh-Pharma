import React, { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import {
  ShoppingBag,
  Trash2,
  Plus,
  Minus,
  ArrowRight,
  Printer,
  MessageCircle,
  Zap,
  Gift,
  AlertTriangle,
  ShieldCheck,
  RotateCcw,
  ArrowLeft
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import WatermarkedImage from '../components/WatermarkedImage';
import { isOurNiyanshProduct } from '../utils/watermark';
import { openWholesaleInvoiceWindow } from '../utils/invoiceTemplate';
import { cleanPharmaText } from '../utils/pricing';
import { computeCartSummary, buildWhatsAppCartMessage } from '../utils/cartPricing';

export default function Cart({ cartItems = [], updateQuantity, removeFromCart, clearCart }) {
  const { user, openAuth } = useAuth();
  const { t, formatCurrency } = useLanguage();
  const navigate = useNavigate();
  const [cartItemsRef] = useAutoAnimate({ duration: 200, easing: 'ease-out' });

  const summary = useMemo(() => computeCartSummary(cartItems, user), [cartItems, user]);
  const formatINR = (val) => formatCurrency(val);

  const handlePrintCartBill = () => {
    openWholesaleInvoiceWindow({
      invoiceNumber: `NP-CART-${Date.now().toString().slice(-6)}`,
      invoiceDate: new Date().toISOString(),
      shopName: user?.companyName || user?.name || 'Retail Chemist Store',
      retailerMobile: user?.phone || user?.mobile || 'N/A',
      retailerEmail: user?.email || '',
      gstin: user?.gstin || '',
      drugLicense: user?.drugLicense1 || user?.drugLicense || '',
      items: summary.lineItems,
      taxableSubtotal: summary.taxableSubtotal,
      totalGstAmount: summary.totalGstAmount,
      grandTotal: summary.grandTotal,
      totalBoxes: summary.totalQty,
      totalUnits: summary.lineItems.reduce((s, it) => s + (it.totalUnits || it.boxes), 0),
      totalSchemeBonusUnits: summary.totalBonusUnits,
      totalSchemeSavings: summary.totalSchemeSavings,
      paymentStatus: 'Proforma / Cart Estimate'
    });
  };

  const handleWhatsAppCart = () => {
    const msg = buildWhatsAppCartMessage(summary, {
      storeName: user?.companyName || user?.name || 'Chemist Store',
      phone: user?.phone || user?.mobile || ''
    });
    window.open(`https://api.whatsapp.com/send?phone=919909923130&text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  const handleFixAllMoqs = () => {
    if (!updateQuantity) return;
    summary.moqWarnings.forEach((w) => updateQuantity(w.productId, w.required));
  };

  return (
    <div style={{ backgroundColor: 'var(--bg-main)', minHeight: '85vh', paddingBottom: '48px' }}>
      <div className="np-page-hero" style={{ padding: '24px 0' }}>
        <div className="container" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', position: 'relative', zIndex: 2 }}>
          <div>
            <Link to="/products" style={{ color: '#bae6fd', fontSize: '0.82rem', fontWeight: '700', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '5px', marginBottom: '6px' }}>
              <ArrowLeft size={14} /> {t('cart.continueShopping', 'Continue Shopping Medicines')}
            </Link>
            <h1 style={{ margin: 0, fontSize: '1.6rem', fontWeight: '900', color: '#ffffff' }}>
              {t('cart.title', 'Wholesale Cart')} ({summary.totalItems})
            </h1>
          </div>
          {cartItems.length > 0 && clearCart && (
            <button
              type="button"
              onClick={clearCart}
              style={{ backgroundColor: 'rgba(255,255,255,0.14)', color: '#ffffff', border: '1px solid rgba(255,255,255,0.28)', borderRadius: '8px', padding: '8px 14px', fontSize: '0.82rem', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <RotateCcw size={14} /> {t('cart.clearCart', 'Clear Cart')}
            </button>
          )}
        </div>
      </div>

      <div className="container" style={{ marginTop: '24px' }}>
        {cartItems.length === 0 ? (
          <div style={{ maxWidth: '540px', margin: '36px auto', backgroundColor: 'var(--bg-card)', borderRadius: '16px', border: '1px solid var(--border-light)', padding: '40px 24px', textAlign: 'center' }}>
            <ShoppingBag size={56} color="#94a3b8" style={{ marginBottom: '12px' }} />
            <h2 style={{ margin: '0 0 8px', color: 'var(--text-dark)' }}>{t('cart.empty', 'Your Wholesale Cart is Empty')}</h2>
            <p style={{ color: 'var(--text-medium)', marginBottom: '22px' }}>
              {t('cart.emptySub', 'Browse our product catalog and add medicines to proceed to wholesale checkout.')}
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <Link to="/products" className="btn btn-primary" style={{ textDecoration: 'none', borderRadius: '10px' }}>
                {t('cart.browseProducts', 'Browse Products')}
              </Link>
              <Link to="/quick-order" className="btn btn-outline" style={{ textDecoration: 'none', borderRadius: '10px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <Zap size={15} /> {t('cart.quickOrderMatrix', 'Quick Order Matrix')}
              </Link>
            </div>
          </div>
        ) : (
          <div className="checkout-grid" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.6fr) minmax(300px, 1fr)', gap: '22px', alignItems: 'start' }}>
            {/* Left: Cart Items */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Free Dispatch Progress */}
              <div style={{ backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '12px', padding: '14px 16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', gap: '8px' }}>
                  <span style={{ fontSize: '0.86rem', fontWeight: '800', color: '#15803d' }}>
                    {summary.freeDeliveryUnlocked
                      ? 'Free Cold-Chain Dispatch across Gujarat Unlocked'
                      : `Add ${formatINR(summary.remainingForFreeDelivery)} more for Free Cold-Chain Dispatch`}
                  </span>
                  <span style={{ fontSize: '0.78rem', fontWeight: '800', color: '#15803d' }}>{summary.freeDeliveryProgress}%</span>
                </div>
                <div style={{ height: '8px', backgroundColor: '#dcfce7', borderRadius: '4px', overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${summary.freeDeliveryProgress}%`, backgroundColor: '#10b981', borderRadius: '4px', transition: 'width 0.35s ease' }} />
                </div>
              </div>

              {/* MOQ Alert */}
              {summary.moqWarnings.length > 0 && (
                <div style={{ backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: '12px', padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.84rem', color: '#92400e', fontWeight: '700' }}>
                    <AlertTriangle size={18} color="#d97706" />
                    <span>{summary.moqWarnings.length} item(s) below Minimum Order Quantity (MOQ).</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleFixAllMoqs}
                    style={{ padding: '6px 12px', borderRadius: '8px', border: '1px solid rgba(245, 158, 11, 0.5)', backgroundColor: 'var(--bg-card)', color: 'var(--accent-amber, #b45309)', fontWeight: '800', fontSize: '0.78rem', cursor: 'pointer' }}
                  >
                    Auto-Set All MOQs
                  </button>
                </div>
              )}

              <div ref={cartItemsRef} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {summary.lineItems.map((line) => {
                const p = line.productObj || {};
                const belowMoq = line.boxes < line.minReorderQty;
                return (
                  <div
                    key={line.product || line.productName}
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderRadius: '12px',
                      border: belowMoq ? '1px solid #fcd34d' : '1px solid var(--border-light)',
                      padding: '16px',
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: '14px',
                      alignItems: 'center'
                    }}
                  >
                    {p.imageUrl && p.imageUrl !== '/pharma-products.jpg' && (
                      <WatermarkedImage
                        src={p.imageUrl}
                        alt={line.productName}
                        compact
                        disableWatermark={isOurNiyanshProduct(p)}
                        wrapperStyle={{ width: '64px', height: '64px', flexShrink: 0, borderRadius: '8px', backgroundColor: '#fff', border: '1px solid var(--border-light)', padding: '4px' }}
                        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                      />
                    )}
                    <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                      <h3 style={{ margin: '0 0 3px', fontSize: '1rem', fontWeight: '800', color: 'var(--text-dark)' }}>
                        {line.productName}
                      </h3>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-light)' }}>
                        {cleanPharmaText(p.company || p.brand, 'Niyansh Pharma')} • {line.packing} • GST {line.gstRate}%
                      </div>
                      <div style={{ fontSize: '0.86rem', fontWeight: '700', color: 'var(--primary-blue)', marginTop: '4px' }}>
                        {line.pricingMode === 'mrp'
                          ? `MRP ${formatINR(line.mrp)} (Incl. GST) × ${line.isBoxMode ? `${line.boxes} Box (${line.totalUnits} U)` : line.boxes} = ${formatINR(line.lineTotal)}`
                          : `PTR ${formatINR(line.unitPrice)} × ${line.isBoxMode ? `${line.boxes} Box (${line.totalUnits} U)` : line.boxes} = ${formatINR(line.lineSubtotal)}`}
                      </div>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '6px' }}>
                        {line.scheme && (
                          <span style={{ fontSize: '0.72rem', fontWeight: '700', padding: '2px 8px', borderRadius: '6px', backgroundColor: line.bonusUnits > 0 ? '#dcfce7' : '#fff7ed', color: line.bonusUnits > 0 ? '#15803d' : '#c2410c', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <Gift size={11} /> {line.scheme}{line.bonusUnits > 0 ? ` (+${line.bonusUnits} Free)` : ''}
                          </span>
                        )}
                        {belowMoq && (
                          <button
                            type="button"
                            onClick={() => updateQuantity && updateQuantity(line.product, line.minReorderQty)}
                            style={{ fontSize: '0.72rem', fontWeight: '700', padding: '2px 8px', borderRadius: '6px', backgroundColor: '#fef3c7', color: '#92400e', border: '1px solid #fcd34d', cursor: 'pointer' }}
                          >
                            Set MOQ ({line.minReorderQty})
                          </button>
                        )}
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', border: '1px solid var(--border-medium)', borderRadius: '8px', overflow: 'hidden', height: '36px', backgroundColor: 'var(--bg-input)' }}>
                        <button
                          type="button"
                          onClick={() => updateQuantity && updateQuantity(line.product, line.boxes - 1)}
                          style={{ width: '34px', height: '36px', border: 'none', backgroundColor: 'var(--bg-surface-alt)', color: 'var(--text-dark)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                          aria-label="Decrease quantity"
                        >
                          <Minus size={14} />
                        </button>
                        <input
                          type="number"
                          min="1"
                          value={line.boxes}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10);
                            if (!isNaN(val) && val > 0 && updateQuantity) updateQuantity(line.product, val);
                          }}
                          style={{ width: '48px', height: '36px', border: 'none', textAlign: 'center', fontWeight: '800', fontSize: '0.9rem', backgroundColor: 'transparent', color: 'var(--primary-blue)', outline: 'none' }}
                          aria-label="Quantity"
                        />
                        <button
                          type="button"
                          onClick={() => updateQuantity && updateQuantity(line.product, line.boxes + 1)}
                          style={{ width: '34px', height: '36px', border: 'none', backgroundColor: 'var(--primary-blue)', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                          aria-label="Increase quantity"
                        >
                          <Plus size={14} />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => removeFromCart && removeFromCart(line.product)}
                        style={{ padding: '8px', borderRadius: '8px', backgroundColor: '#fef2f2', color: '#ef4444', border: '1px solid #fecaca', cursor: 'pointer' }}
                        aria-label="Remove item"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                );
              })}
              </div>
            </div>

            {/* Right: Sticky Summary */}
            <div style={{ position: 'sticky', top: '86px', backgroundColor: 'var(--bg-card)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '20px', boxShadow: '0 8px 24px rgba(0,0,0,0.05)' }}>
              <h2 style={{ margin: '0 0 14px', fontSize: '1.1rem', fontWeight: '800', borderBottom: '1px solid var(--border-light)', paddingBottom: '10px' }}>
                Wholesale Order Summary
              </h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.88rem', marginBottom: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-medium)' }}>
                  <span>{summary.lineItems.some((l) => l.pricingMode === 'mrp') ? 'Taxable Subtotal' : 'Taxable PTR Subtotal'}</span>
                  <strong className="tabular-nums">{formatINR(summary.taxableSubtotal)}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-light)' }}>
                  <span>CGST ({formatINR(summary.cgstAmount)}) + SGST ({formatINR(summary.sgstAmount)})</span>
                  <span className="tabular-nums">+{formatINR(summary.totalGstAmount)}</span>
                </div>
                {summary.totalBonusUnits > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#0f766e', fontWeight: '700' }}>
                    <span>Trade Scheme Bonus</span>
                    <span>+{summary.totalBonusUnits} Free (~{formatINR(summary.totalSchemeSavings)})</span>
                  </div>
                )}
                {summary.savings > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#059669', fontWeight: '700' }}>
                    <span>Chemist Profit Margin vs MRP</span>
                    <span className="tabular-nums">{formatINR(summary.savings)}</span>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '10px', borderTop: '1px dashed var(--border-medium)', fontSize: '1.15rem', fontWeight: '900', color: 'var(--primary-blue)' }}>
                  <span>Grand Total</span>
                  <span className="tabular-nums">{formatINR(summary.grandTotal)}</span>
                </div>
              </div>

              {user ? (
                <button
                  type="button"
                  onClick={() => navigate('/checkout')}
                  style={{ width: '100%', padding: '14px', borderRadius: '10px', backgroundColor: '#ea580c', color: '#fff', border: 'none', fontWeight: '800', fontSize: '0.96rem', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', marginBottom: '10px', boxShadow: '0 6px 18px rgba(234, 88, 12, 0.3)' }}
                >
                  <ShieldCheck size={18} /> Proceed to Wholesale Checkout <ArrowRight size={17} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => openAuth && openAuth()}
                  className="btn btn-primary"
                  style={{ width: '100%', padding: '13px', borderRadius: '10px', fontWeight: '800', marginBottom: '10px', cursor: 'pointer' }}
                >
                  Sign In to Checkout
                </button>
              )}

              <div className="np-responsive-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <button
                  type="button"
                  onClick={handleWhatsAppCart}
                  style={{ padding: '10px', borderRadius: '8px', backgroundColor: '#16a34a', color: '#fff', border: 'none', fontWeight: '800', fontSize: '0.8rem', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}
                >
                  <MessageCircle size={15} /> WhatsApp
                </button>
                <button
                  type="button"
                  onClick={handlePrintCartBill}
                  style={{ padding: '10px', borderRadius: '8px', backgroundColor: 'var(--bg-surface-alt)', color: 'var(--primary-blue)', border: '1px solid var(--border-medium)', fontWeight: '800', fontSize: '0.8rem', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}
                >
                  <Printer size={15} /> Print Bill
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <style>{`
        @media (max-width: 900px) {
          .checkout-grid {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </div>
  );
}
