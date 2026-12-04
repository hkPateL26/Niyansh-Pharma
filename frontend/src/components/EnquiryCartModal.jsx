import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, m } from 'framer-motion';
import { Drawer } from 'vaul';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import {
  X,
  Trash2,
  Plus,
  Minus,
  Send,
  CheckCircle,
  ShoppingBag,
  AlertCircle,
  AlertTriangle,
  Printer,
  MessageCircle,
  Zap,
  RotateCcw,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Gift,
  ShieldCheck
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import WatermarkedImage from './WatermarkedImage';
import { openWholesaleInvoiceWindow } from '../utils/invoiceTemplate';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { cleanPharmaText, getEffectiveMrp, getEffectivePtr } from '../utils/pricing';
import { computeCartSummary, buildWhatsAppCartMessage } from '../utils/cartPricing';

function EnquiryCartModal({ isOpen, onClose, cartItems, updateQuantity, removeFromCart, clearCart, user, token, onOpenAuth }) {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [message, setMessage] = useState('');
  const [showEnquiryForm, setShowEnquiryForm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const [isMobileSheet, setIsMobileSheet] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 768px)').matches : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 768px)');
    const onChange = (e) => setIsMobileSheet(e.matches);
    try {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    } catch (_) {
      mq.addListener(onChange);
      return () => mq.removeListener(onChange);
    }
  }, []);

  // Lock background page scroll on desktop drawer (Vaul manages scroll lock on mobile)
  useBodyScrollLock(isOpen && !isMobileSheet);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  // Sync form fields with user profile details
  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setPhone(user.phone || '');
      setEmail(user.email || '');
      setAddress(user.companyName || '');
    } else {
      setName('');
      setPhone('');
      setEmail('');
      setAddress('');
    }
  }, [user]);

  const cartSummary = useMemo(() => computeCartSummary(cartItems, user), [cartItems, user]);
  const [cartListRef] = useAutoAnimate({ duration: 200, easing: 'ease-out' });

  const totalValuation = cartSummary.taxableSubtotal;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    if (cartItems.length === 0) {
      setErrorMessage('Your cart is empty.');
      return;
    }

    const cleanPhone = phone.replace(/\D/g, '');
    if (cleanPhone.length !== 10) {
      setErrorMessage('Phone number must contain exactly 10 numeric digits.');
      return;
    }

    setIsSubmitting(true);

    try {
      const itemsPayload = cartItems.map((item) => ({
        product: item.product._id,
        quantity: item.quantity,
      }));

      const headers = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const response = await fetch('/api/enquiries', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          type: 'Cart Quote',
          name: name.trim().toUpperCase(),
          phone: cleanPhone,
          email: email.trim().toLowerCase(),
          address: address.trim().toUpperCase(),
          message: message.trim().toUpperCase(),
          items: itemsPayload,
        }),
      });

      const data = await response.json();

      if (response.ok) {
        setIsSuccess(true);
        setTimeout(() => {
          setIsSuccess(false);
          setShowEnquiryForm(false);
          clearCart();
          onClose();
        }, 2500);
      } else {
        setErrorMessage(data.message || 'Failed to submit enquiry. Please try again.');
      }
    } catch (error) {
      console.error('Error submitting enquiry:', error);
      setErrorMessage('Network connection error. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleProceedToCheckout = () => {
    if (!user) {
      onClose();
      if (onOpenAuth) onOpenAuth();
      return;
    }
    onClose();
    navigate('/checkout');
  };

  const handleWhatsAppCartOrder = () => {
    const store = address.trim() || user?.companyName || user?.name || 'Chemist Store';
    const mob = phone.trim() || user?.phone || user?.mobile || '';
    const msg = buildWhatsAppCartMessage(cartSummary, { storeName: store, phone: mob });
    window.open(`https://api.whatsapp.com/send?phone=919909923130&text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  const handlePrintCartBill = () => {
    openWholesaleInvoiceWindow({
      invoiceNumber: `NP-CART-${Date.now().toString().slice(-6)}`,
      invoiceDate: new Date().toISOString(),
      shopName: address.trim() || user?.companyName || user?.name || 'Retail Chemist Store',
      retailerMobile: phone.trim() || user?.phone || user?.mobile || 'N/A',
      retailerEmail: email.trim() || user?.email || '',
      gstin: user?.gstin || '',
      drugLicense: user?.drugLicense1 || user?.drugLicense || '',
      items: cartSummary.lineItems,
      taxableSubtotal: cartSummary.taxableSubtotal,
      totalGstAmount: cartSummary.totalGstAmount,
      grandTotal: cartSummary.grandTotal,
      totalBoxes: cartSummary.totalQty,
      totalUnits: cartSummary.lineItems.reduce((s, it) => s + (it.totalUnits || it.boxes), 0),
      totalSchemeBonusUnits: cartSummary.totalBonusUnits,
      totalSchemeSavings: cartSummary.totalSchemeSavings,
      paymentStatus: 'Proforma / Cart Estimate'
    });
  };

  const handleSyncToQuickOrder = () => {
    try {
      const existing = JSON.parse(localStorage.getItem('niyansh_quickorder_cart') || '{}');
      const merged = (existing && typeof existing === 'object' && !Array.isArray(existing)) ? { ...existing } : {};
      cartItems.forEach((it) => {
        if (it?.product?._id) {
          merged[it.product._id] = Math.max(merged[it.product._id] || 0, Number(it.quantity) || 1);
        }
      });
      localStorage.setItem('niyansh_quickorder_cart', JSON.stringify(merged));
    } catch (_) {}
    onClose();
    navigate('/quick-order');
  };

  const drawerContent = (
    <>
        {/* Header */}
        <div className="sidebar-header" style={{ gap: '8px' }}>
          <h2 style={{ fontSize: '1.15rem', display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, margin: 0 }}>
            {t('cart.title', 'Wholesale Cart')}
            <span style={{ fontSize: '0.78rem', padding: '2px 8px', borderRadius: '10px', backgroundColor: 'var(--primary-blue)', color: '#fff', whiteSpace: 'nowrap' }}>
              {cartItems.length} {t('products.productsCount', 'items')}
            </span>
          </h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {cartItems.length > 0 && (
              <button
                type="button"
                onClick={clearCart}
                style={{ fontSize: '0.74rem', fontWeight: '700', color: '#dc2626', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '6px', padding: '4px 8px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                title="Clear all items from cart"
              >
                <RotateCcw size={12} /> Clear
              </button>
            )}
            <button onClick={onClose} style={{ color: 'var(--text-medium)', background: 'none', border: 'none', cursor: 'pointer', padding: '4px' }} aria-label={t('common.close', 'Close')}>
              <X size={22} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="sidebar-body" data-lenis-prevent>
          {isSuccess ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: '15px', textAlign: 'center' }}>
              <CheckCircle size={60} color="var(--secondary-green)" />
              <h3 style={{ color: 'var(--secondary-green)' }}>{t('cart.successTitle', 'Enquiry Sent Successfully!')}</h3>
              <p style={{ color: 'var(--text-medium)', fontSize: '0.95rem' }}>
                {t('cart.successDesc', `Thank you for reaching out to Niyansh Pharma. Our representative will contact you shortly on ${phone} with wholesale quotes.`)}
              </p>
            </div>
          ) : cartItems.length === 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: '15px', color: 'var(--text-light)', textAlign: 'center' }}>
              <ShoppingBag size={64} strokeWidth={1.5} />
              <p style={{ margin: 0 }}>{t('cart.empty', 'Your cart is empty.')}</p>
              <button
                onClick={() => {
                  onClose();
                  navigate('/products');
                }}
                className="btn btn-primary btn-sm"
                style={{ padding: '10px 18px', borderRadius: '8px', cursor: 'pointer' }}
              >
                {t('cart.browseCatalog', 'Browse Products')}
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Free Cold-Chain Delivery Progress Bar */}
              {totalValuation > 0 && (
                <div style={{ backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '10px', padding: '12px 14px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px', gap: '6px' }}>
                    <span style={{ fontSize: '0.8rem', fontWeight: '800', color: cartSummary.freeDeliveryUnlocked ? '#15803d' : '#166534' }}>
                      {cartSummary.freeDeliveryUnlocked
                        ? t('cart.freeDeliveryUnlocked', 'Free Cold-Chain Dispatch across Gujarat Unlocked')
                        : t('cart.addMoreForFree', `Add ₹${cartSummary.remainingForFreeDelivery.toFixed(2)} more for Free Dispatch`)}
                    </span>
                    <span style={{ fontSize: '0.74rem', fontWeight: '800', color: '#15803d', flexShrink: 0 }}>
                      {cartSummary.freeDeliveryProgress}%
                    </span>
                  </div>
                  <div style={{ height: '7px', backgroundColor: '#dcfce7', borderRadius: '4px', overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${cartSummary.freeDeliveryProgress}%`, backgroundColor: '#10b981', borderRadius: '4px', transition: 'width 0.4s ease' }} />
                  </div>
                </div>
              )}

              {/* MOQ Alert Banner */}
              {cartSummary.moqWarnings.length > 0 && (
                <div style={{ backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: '10px', padding: '10px 12px', display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                  <AlertTriangle size={16} color="#d97706" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div style={{ fontSize: '0.76rem', color: '#92400e', lineHeight: 1.4 }}>
                    <strong>{cartSummary.moqWarnings.length} item(s) below Minimum Order Qty (MOQ).</strong> Tap &quot;Set MOQ&quot; on highlighted items for fastest dispatch.
                  </div>
                </div>
              )}

              {/* Cart Items list */}
              <div ref={cartListRef} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {cartSummary.lineItems.map((line) => {
                  const p = line.productObj || {};
                  const belowMoq = line.boxes < line.minReorderQty;
                  return (
                    <div
                      key={line.product || line.productName}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                        padding: '10px',
                        border: belowMoq ? '1px solid #fcd34d' : '1px solid var(--border-light)',
                        borderRadius: '10px',
                        position: 'relative',
                        backgroundColor: 'var(--bg-card)'
                      }}
                    >
                      <div style={{ display: 'flex', gap: '10px', alignItems: 'center', minWidth: 0 }}>
                        {p.imageUrl && p.imageUrl !== '/pharma-products.jpg' ? (
                          <WatermarkedImage
                            src={p.imageUrl}
                            alt={line.productName}
                            compact
                            wrapperStyle={{ width: '46px', height: '46px', flexShrink: 0, aspectRatio: '1 / 1', borderRadius: '6px', backgroundColor: '#ffffff', padding: '4px', border: '1px solid var(--border-light)' }}
                            style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                          />
                        ) : null}

                        <div style={{ flex: 1, minWidth: 0 }}>
                          <h4 style={{ fontSize: '0.88rem', color: 'var(--text-dark)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', margin: 0 }}>
                            {line.productName}
                          </h4>
                          <p style={{ fontSize: '0.75rem', color: 'var(--text-light)', margin: '2px 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {cleanPharmaText(p.company || p.brand, 'Niyansh Pharma')} • {cleanPharmaText(p.packing, 'Standard')}
                          </p>
                          <p style={{ fontSize: '0.8rem', color: 'var(--primary-blue)', fontWeight: '700', margin: 0 }}>
                            {user
                              ? `PTR: ₹${getEffectivePtr(p).toFixed(2)} × ${line.isBoxMode ? `${line.boxes} Box (${line.totalUnits} U)` : line.boxes} = ₹${line.lineSubtotal.toFixed(2)}`
                              : `MRP: ₹${getEffectiveMrp(p).toFixed(2)} × ${line.totalUnits}`}
                          </p>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '4px' }}>
                            {line.scheme && (
                              <span style={{ fontSize: '0.68rem', fontWeight: '700', padding: '1px 6px', borderRadius: '4px', backgroundColor: line.bonusUnits > 0 ? '#dcfce7' : '#fff7ed', color: line.bonusUnits > 0 ? '#15803d' : '#c2410c', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                <Gift size={10} /> {line.scheme}{line.bonusUnits > 0 ? ` (+${line.bonusUnits} Free)` : ''}
                              </span>
                            )}
                            {belowMoq && (
                              <button
                                type="button"
                                onClick={() => updateQuantity(line.product, line.minReorderQty)}
                                style={{ fontSize: '0.68rem', fontWeight: '700', padding: '1px 6px', borderRadius: '4px', backgroundColor: '#fef3c7', color: '#92400e', border: '1px solid #fcd34d', cursor: 'pointer' }}
                              >
                                Set MOQ ({line.minReorderQty})
                              </button>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => removeFromCart(line.product)}
                          style={{ color: '#ef4444', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '6px', cursor: 'pointer', padding: '5px', flexShrink: 0 }}
                          aria-label="Remove item"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>

                      {/* Smart Stepper + Quick Bulk Chips */}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', borderTop: '1px dashed var(--border-light)', paddingTop: '8px' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', border: '1px solid #cbd5e1', borderRadius: '6px', overflow: 'hidden', backgroundColor: '#ffffff', height: '32px' }}>
                          <button
                            type="button"
                            onClick={() => updateQuantity(line.product, line.boxes - 1)}
                            style={{ width: '30px', height: '32px', minHeight: '32px', padding: 0, backgroundColor: '#f1f5f9', color: '#0f172a', display: 'flex', alignItems: 'center', justifyContent: 'center', border: 'none', cursor: 'pointer' }}
                            aria-label="Decrease quantity"
                          >
                            <Minus size={13} />
                          </button>
                          <input
                            type="number"
                            inputMode="numeric"
                            min="1"
                            className="stepper-qty-input"
                            value={line.boxes}
                            onChange={(e) => {
                              const val = parseInt(e.target.value, 10);
                              if (!isNaN(val) && val > 0) updateQuantity(line.product, val);
                            }}
                            style={{ width: '44px', height: '32px', minHeight: '32px', padding: 0, textAlign: 'center', fontSize: '0.86rem', fontWeight: '800', border: 'none', outline: 'none', color: '#0c3d6c', backgroundColor: '#ffffff' }}
                            aria-label="Item quantity"
                          />
                          <button
                            type="button"
                            onClick={() => updateQuantity(line.product, line.boxes + 1)}
                            style={{ width: '30px', height: '32px', minHeight: '32px', padding: 0, backgroundColor: '#0c3d6c', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', border: 'none', cursor: 'pointer' }}
                            aria-label="Increase quantity"
                          >
                            <Plus size={13} />
                          </button>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                          {[5, 10].map((inc) => (
                            <button
                              key={inc}
                              type="button"
                              onClick={() => updateQuantity(line.product, line.boxes + inc)}
                              style={{ height: '30px', minHeight: '30px', padding: '0 8px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', color: '#0c3d6c', fontSize: '0.74rem', fontWeight: '700', cursor: 'pointer' }}
                            >
                              +{inc}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Smart Estimate Breakdown */}
              <div style={{
                padding: '12px 14px',
                backgroundColor: 'var(--bg-surface-alt)',
                borderRadius: '10px',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
                border: '1px solid var(--border-light)'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', color: 'var(--text-medium)' }}>
                  <span>{user ? 'Taxable PTR Subtotal' : 'Retail Value (MRP)'}</span>
                  <strong className="tabular-nums">₹{cartSummary.taxableSubtotal.toFixed(2)}</strong>
                </div>
                {user && (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--text-light)' }}>
                      <span>Est. GST (CGST + SGST)</span>
                      <span className="tabular-nums">+₹{cartSummary.totalGstAmount.toFixed(2)}</span>
                    </div>
                    {cartSummary.totalBonusUnits > 0 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', color: '#0f766e', fontWeight: '700' }}>
                        <span>Trade Scheme Bonus</span>
                        <span className="tabular-nums">+{cartSummary.totalBonusUnits} Free (~₹{cartSummary.totalSchemeSavings.toFixed(2)})</span>
                      </div>
                    )}
                    {cartSummary.savings > 0 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', color: '#059669', fontWeight: '700' }}>
                        <span>Chemist Profit Margin vs MRP</span>
                        <span className="tabular-nums">₹{cartSummary.savings.toFixed(2)}</span>
                      </div>
                    )}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '6px', borderTop: '1px dashed var(--border-medium)', fontSize: '1rem', fontWeight: '800', color: 'var(--primary-blue)' }}>
                      <span>Grand Total (inc. GST)</span>
                      <span className="tabular-nums">₹{cartSummary.grandTotal.toFixed(2)}</span>
                    </div>
                  </>
                )}
              </div>

              {/* Primary Checkout CTA + Quick Actions */}
              {user ? (
                <>
                  <button
                    type="button"
                    onClick={handleProceedToCheckout}
                    style={{
                      width: '100%',
                      padding: '13px 16px',
                      borderRadius: '10px',
                      backgroundColor: '#ea580c',
                      color: '#ffffff',
                      border: 'none',
                      fontWeight: '800',
                      fontSize: '0.96rem',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      boxShadow: '0 6px 18px rgba(234, 88, 12, 0.35)'
                    }}
                  >
                    <ShieldCheck size={18} />
                    {t('cart.proceedToCheckout', 'Proceed to Wholesale Checkout')}
                    <ArrowRight size={17} />
                  </button>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={handleWhatsAppCartOrder}
                      style={{
                        padding: '10px 8px',
                        borderRadius: '8px',
                        backgroundColor: '#16a34a',
                        color: '#ffffff',
                        border: 'none',
                        fontWeight: '800',
                        fontSize: '0.8rem',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '5px'
                      }}
                    >
                      <MessageCircle size={15} /> WhatsApp Order
                    </button>
                    <button
                      type="button"
                      onClick={handlePrintCartBill}
                      style={{
                        padding: '10px 8px',
                        borderRadius: '8px',
                        backgroundColor: '#eff6ff',
                        color: '#0c3d6c',
                        border: '1px solid #bfdbfe',
                        fontWeight: '800',
                        fontSize: '0.8rem',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '5px'
                      }}
                    >
                      <Printer size={15} /> Print GST Bill
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        navigate('/cart');
                      }}
                      style={{
                        gridColumn: '1 / -1',
                        padding: '9px 10px',
                        borderRadius: '8px',
                        backgroundColor: '#f8fafc',
                        color: 'var(--primary-blue)',
                        border: '1px solid var(--border-light)',
                        fontWeight: '800',
                        fontSize: '0.8rem',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px'
                      }}
                    >
                      <ShoppingBag size={15} /> {t('cart.viewFullCart', 'View Full Cart & GST Breakdown')}
                    </button>

                    <button
                      type="button"
                      onClick={handleSyncToQuickOrder}
                      style={{
                        gridColumn: '1 / -1',
                        padding: '9px 10px',
                        borderRadius: '8px',
                        backgroundColor: '#fff7ed',
                        color: '#ea580c',
                        border: '1px solid #fed7aa',
                        fontWeight: '800',
                        fontSize: '0.8rem',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px'
                      }}
                    >
                      <Zap size={15} /> Open in Quick Order Matrix
                    </button>
                  </div>

                  {/* Collapsible Custom Quote Enquiry Form */}
                  <div style={{ border: '1px solid var(--border-light)', borderRadius: '10px', overflow: 'hidden' }}>
                    <button
                      type="button"
                      onClick={() => setShowEnquiryForm((prev) => !prev)}
                      style={{
                        width: '100%',
                        padding: '10px 12px',
                        backgroundColor: 'var(--bg-surface-alt)',
                        border: 'none',
                        color: 'var(--text-dark)',
                        fontSize: '0.82rem',
                        fontWeight: '700',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between'
                      }}
                    >
                      <span>{t('cart.requestCustomQuote', 'Or Submit Custom Quote Enquiry Only')}</span>
                      {showEnquiryForm ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                    </button>

                    {showEnquiryForm && (
                      <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: '12px' }}>
                        {errorMessage && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 14px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '6px', color: '#b91c1c', fontSize: '0.85rem' }} role="alert">
                            <AlertCircle size={16} style={{ flexShrink: 0 }} aria-hidden="true" />
                            <span>{errorMessage}</span>
                          </div>
                        )}

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          <label htmlFor="name-input" style={{ fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-medium)' }}>
                            {t('auth.nameLabel', 'Full Name')} <span className="required-star">*</span>
                          </label>
                          <input
                            id="name-input"
                            type="text"
                            required
                            placeholder={t('auth.namePlaceholder', 'Enter name')}
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            style={{ padding: '9px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.88rem' }}
                          />
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          <label htmlFor="phone-input" style={{ fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-medium)' }}>
                            {t('auth.phoneLabel', 'Phone Number')} <span className="required-star">*</span>
                          </label>
                          <input
                            id="phone-input"
                            type="tel"
                            required
                            maxLength={10}
                            placeholder={t('auth.phonePlaceholder', '10-digit mobile number')}
                            value={phone}
                            onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                            style={{ padding: '9px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.88rem' }}
                          />
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          <label htmlFor="email-input" style={{ fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-medium)' }}>{t('cart.emailOptional', 'Email ID (Optional)')}</label>
                          <input
                            id="email-input"
                            type="email"
                            placeholder={t('auth.emailPlaceholder', 'Enter email address')}
                            value={email}
                            onChange={(e) => setEmail(e.target.value.toLowerCase())}
                            style={{ padding: '9px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.88rem' }}
                          />
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          <label htmlFor="address-input" style={{ fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-medium)' }}>{t('auth.companyLabel', 'Company / Store Name')}</label>
                          <input
                            id="address-input"
                            type="text"
                            placeholder={t('cart.storePlaceholder', 'Store name, address, city')}
                            value={address}
                            onChange={(e) => setAddress(e.target.value)}
                            style={{ padding: '9px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.88rem' }}
                          />
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          <label htmlFor="msg-input" style={{ fontSize: '0.78rem', fontWeight: '600', color: 'var(--text-medium)' }}>{t('contact.messageLabel', 'Message / Instruction')}</label>
                          <textarea
                            id="msg-input"
                            rows="2"
                            placeholder={t('cart.msgPlaceholder', 'Enter special instructions or wholesale discount query...')}
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                            style={{ padding: '9px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.88rem', resize: 'vertical' }}
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={isSubmitting}
                          className="btn btn-primary"
                          style={{ width: '100%', marginTop: '4px', gap: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                        >
                          <Send size={15} />
                          {isSubmitting ? t('cart.submitting', 'Submitting Enquiry...') : t('cart.submitEnquiry', 'Submit Order Enquiry')}
                        </button>
                      </form>
                    )}
                  </div>
                </>
              ) : (
                <div style={{
                  padding: '22px 18px',
                  backgroundColor: '#f8fafc',
                  borderRadius: '10px',
                  border: '1px dashed #cbd5e1',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '12px',
                  textAlign: 'center',
                  marginTop: '6px'
                }}>
                  <p style={{ fontSize: '0.9rem', color: 'var(--text-medium)', fontWeight: '600', lineHeight: '1.5', margin: 0 }}>
                    {t('cart.loginRequiredNotice', 'Please log in to your account to complete your B2B wholesale order checkout.')}
                  </p>
                  <button
                    type="button"
                    onClick={() => { onClose(); onOpenAuth(); }}
                    className="btn btn-primary"
                    style={{ width: '100%', padding: '12px', borderRadius: '8px', fontWeight: '700', cursor: 'pointer' }}
                  >
                    {t('cart.loginBtn', 'Sign In / Register Store')}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
    </>
  );

  if (isMobileSheet) {
    return (
      <Drawer.Root
        open={isOpen}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
      >
        <Drawer.Portal>
          <Drawer.Overlay className="np-vaul-overlay" />
          <Drawer.Content
            className="np-vaul-drawer"
            aria-label="Wholesale Cart Drawer"
            data-lenis-prevent
          >
            <div className="np-vaul-handle-wrap">
              <div className="np-vaul-handle" />
            </div>
            <Drawer.Title className="np-sr-only">
              {t('cart.title', 'Wholesale Cart')}
            </Drawer.Title>
            <Drawer.Description className="np-sr-only">
              Review your B2B pharmaceutical enquiry and wholesale cart items.
            </Drawer.Description>
            {drawerContent}
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    );
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <m.div
          className="sidebar-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: 'easeOut' }}
          onClick={onClose}
        >
          <m.div
            role="dialog"
            aria-modal="true"
            aria-label="Wholesale Cart Drawer"
            className="sidebar-panel"
            style={{ animation: 'none' }}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 36, mass: 0.9 }}
            onClick={(e) => e.stopPropagation()}
            data-lenis-prevent
          >
            {drawerContent}
          </m.div>
        </m.div>
      )}
    </AnimatePresence>
  );
}

export default EnquiryCartModal;
