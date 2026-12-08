import React, { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ShieldCheck,
  Truck,
  MapPin,
  CreditCard,
  Landmark,
  Wallet,
  ShoppingBag,
  Plus,
  Minus,
  Trash2,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Gift,
  Lock,
  Building2,
  Zap
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import PaymentGatewayModal from '../components/PaymentGatewayModal';
import WatermarkedImage from '../components/WatermarkedImage';
import { computeCartSummary } from '../utils/cartPricing';

const DISPATCH_OPTIONS = [
  {
    id: 'Cold-Chain Wholesale Dispatch',
    title: 'Cold-Chain Wholesale Dispatch',
    eta: '24–48 Hrs (Saurashtra & Gujarat Route Van)',
    badge: 'Recommended',
    desc: 'Temperature-monitored 2°C–8°C & ambient pharma transport across Gujarat.'
  },
  {
    id: 'Express Same-Day (Rajkot City)',
    title: 'Express Same-Day Dispatch (Rajkot)',
    eta: 'Same-Day (Within 4–6 Hours)',
    badge: 'Fastest',
    desc: 'Priority local van delivery for Rajkot city & surrounding medical stores.'
  },
  {
    id: 'Rajkot Hub Self-Pickup',
    title: 'Rajkot Central Hub Self-Pickup',
    eta: 'Ready in ~2 Hours',
    badge: 'Zero Freight',
    desc: 'Pick up directly from Panchayat Nagar-3, University Rd, Rajkot.'
  }
];

export default function Checkout({ cartItems = [], updateQuantity, removeFromCart, clearCart }) {
  const { user, token, isLoggedIn, openAuth } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  // Form states
  const [shopName, setShopName] = useState('');
  const [contactName, setContactName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [gstin, setGstin] = useState('');
  const [drugLicense, setDrugLicense] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [city, setCity] = useState('Rajkot');
  const [pincode, setPincode] = useState('');
  const [orderNotes, setOrderNotes] = useState('');

  // Dispatch & Payment states
  const [deliveryMethod, setDeliveryMethod] = useState('Cold-Chain Wholesale Dispatch');
  const [paymentOption, setPaymentOption] = useState('credit'); // 'credit' | 'online' | 'cod'

  // Live Ledger / Credit Line state
  const [ledgerInfo, setLedgerInfo] = useState(null);
  const [loadingLedger, setLoadingLedger] = useState(false);

  // Submission & Gateway Modal state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);

  // Hydrate chemist & saved delivery address
  useEffect(() => {
    let savedAddr = {};
    try {
      savedAddr = JSON.parse(localStorage.getItem('niyansh_checkout_address') || '{}') || {};
    } catch (_) {
      savedAddr = {};
    }

    if (user) {
      setShopName(savedAddr.shopName || user.companyName || user.name || '');
      setContactName(savedAddr.contactName || user.name || '');
      setMobile((savedAddr.mobile || user.phone || user.mobile || '').replace(/\D/g, '').slice(-10));
      setEmail(savedAddr.email || user.email || '');
      setGstin((savedAddr.gstin || user.gstin || '').toUpperCase());
      setDrugLicense((savedAddr.drugLicense || user.drugLicense1 || user.drugLicense || '').toUpperCase());
      setDeliveryAddress(savedAddr.deliveryAddress || '');
      setCity(savedAddr.city || 'Rajkot');
      setPincode(savedAddr.pincode || '');
    }
  }, [user]);

  // Fetch live credit line for this retailer
  useEffect(() => {
    const cleanMob = (mobile || user?.phone || '').replace(/\D/g, '').slice(-10);
    if (cleanMob.length !== 10) return;

    let active = true;
    setLoadingLedger(true);
    fetch(`/api/ledger/${cleanMob}?shopName=${encodeURIComponent(shopName || user?.companyName || 'Chemist Store')}`, {
      headers: {
        'x-silent-request': 'true',
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      }
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.success && data?.ledger) {
          setLedgerInfo(data.ledger);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingLedger(false);
      });

    return () => {
      active = false;
    };
  }, [mobile, user, token]);

  const summary = useMemo(() => computeCartSummary(cartItems, user), [cartItems, user]);

  const creditLimit = ledgerInfo?.creditLimit || 100000;
  const outstandingBalance = ledgerInfo?.outstandingBalance || 0;
  const availableCredit = Math.max(0, creditLimit - outstandingBalance);
  const exceedsCredit = summary.grandTotal > availableCredit;
  const isBillingHold = Boolean(ledgerInfo?.isBillingHold);

  const formatINR = (val) => `₹${(Number(val) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const validateCheckoutForm = () => {
    setErrorMsg('');
    if (!isLoggedIn && !user) {
      if (openAuth) openAuth();
      return false;
    }
    if (cartItems.length === 0) {
      setErrorMsg('Your wholesale cart is empty.');
      return false;
    }
    if (!shopName.trim()) {
      setErrorMsg('Please enter your Medical Store / Pharmacy Name.');
      return false;
    }
    const cleanMob = mobile.replace(/\D/g, '');
    if (cleanMob.length !== 10) {
      setErrorMsg('Please enter a valid 10-digit mobile number.');
      return false;
    }
    if (!deliveryAddress.trim()) {
      setErrorMsg('Please enter your complete shop / hospital delivery address.');
      return false;
    }
    if (!city.trim()) {
      setErrorMsg('Please enter your city or town.');
      return false;
    }
    const cleanPin = pincode.replace(/\D/g, '');
    if (cleanPin.length !== 6) {
      setErrorMsg('Please enter a valid 6-digit delivery pincode.');
      return false;
    }
    return true;
  };

  const persistCheckoutAddress = () => {
    try {
      localStorage.setItem(
        'niyansh_checkout_address',
        JSON.stringify({
          shopName: shopName.trim(),
          contactName: contactName.trim(),
          mobile: mobile.replace(/\D/g, '').slice(-10),
          email: email.trim().toLowerCase(),
          gstin: gstin.trim().toUpperCase(),
          drugLicense: drugLicense.trim().toUpperCase(),
          deliveryAddress: deliveryAddress.trim(),
          city: city.trim(),
          pincode: pincode.replace(/\D/g, '').slice(0, 6)
        })
      );
    } catch (_) {}
  };

  const submitOrderToServer = async ({ paymentStatus, paymentMethod, paymentRef = '', paidAmount = 0, paymentProof = null }) => {
    setIsSubmitting(true);
    setErrorMsg('');
    persistCheckoutAddress();

    const cleanMob = mobile.replace(/\D/g, '').slice(-10);
    const payload = {
      shopName: shopName.trim(),
      retailerMobile: cleanMob,
      retailerEmail: email.trim().toLowerCase(),
      gstin: gstin.trim().toUpperCase(),
      drugLicense: drugLicense.trim().toUpperCase(),
      deliveryAddress: deliveryAddress.trim(),
      city: city.trim(),
      pincode: pincode.replace(/\D/g, '').slice(0, 6),
      deliveryMethod,
      paymentMethod,
      paymentRef,
      paidAmount,
      ...(paymentProof ? { paymentProof } : {}),
      orderNotes: orderNotes.trim(),
      paymentStatus,
      orderStatus: 'Booked',
      discountAmount: 0,
      items: summary.lineItems.map((it) => ({
        product: it.product,
        productName: it.productName,
        company: it.company,
        form: it.form,
        packing: it.packing,
        composition: it.composition,
        hsnCode: it.hsnCode,
        scheme: it.scheme,
        bonusUnits: it.bonusUnits,
        boxes: it.boxes,
        unitsPerBox: it.unitsPerBox || 1,
        totalUnits: it.totalUnits || it.boxes,
        unitPrice: it.unitPrice,
        gstRate: it.gstRate,
        itemTotal: it.lineSubtotal
      }))
    };

    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(payload)
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data?.order) {
        setErrorMsg(data.message || 'Unable to place wholesale order. Please try again.');
        setIsSubmitting(false);
        return;
      }

      if (clearCart) clearCart();

      navigate(`/order-confirmation/${encodeURIComponent(data.order.orderNumber || data.order._id)}`, {
        replace: true,
        state: {
          order: data.order,
          whatsappUrl: data.whatsappUrl,
          whatsappMessage: data.whatsappMessage
        }
      });
    } catch (err) {
      console.error('Checkout order placement error:', err);
      setErrorMsg('Network connection error while placing order. Please retry.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePlaceOrderClick = (e) => {
    e.preventDefault();
    if (!validateCheckoutForm()) return;

    if (paymentOption === 'online') {
      setIsPaymentModalOpen(true);
      return;
    }

    const methodLabel =
      paymentOption === 'cod' ? 'Cash on Delivery' : 'Credit Terms (21 Days)';
    submitOrderToServer({
      paymentStatus: 'Pending',
      paymentMethod: methodLabel,
      paymentRef: '',
      paidAmount: 0
    });
  };

  const handleGatewaySuccess = (receipt) => {
    setIsPaymentModalOpen(false);
    const isActuallyCleared = receipt?.status === 'Cleared';
    const nextPayStatus = isActuallyCleared
      ? 'Paid'
      : receipt?.status || (receipt?.method === 'Cheque' ? 'In Clearing' : 'Pending Verification');

    submitOrderToServer({
      paymentStatus: nextPayStatus,
      paymentMethod: receipt?.method || 'UPI',
      paymentRef: receipt?.transactionRef || receipt?.paymentId || '',
      paidAmount: isActuallyCleared ? (receipt?.amount || summary.grandTotal) : 0,
      paymentProof: {
        paymentId: receipt?.paymentId || '',
        bankName: receipt?.bankName || '',
        ifscCode: receipt?.ifscCode || '',
        chequeDate: receipt?.chequeDate || null,
        isPdc: Boolean(receipt?.isPdc),
        proofUrl: receipt?.proofUrl || '',
        submittedAmount: receipt?.amount || summary.grandTotal
      }
    });
  };

  const handleFixAllMoqs = () => {
    if (!updateQuantity) return;
    summary.moqWarnings.forEach((w) => {
      updateQuantity(w.productId, w.required);
    });
  };

  if (!cartItems || cartItems.length === 0) {
    return (
      <div style={{ minHeight: '72vh', backgroundColor: 'var(--bg-main)', padding: '48px 16px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ maxWidth: '520px', width: '100%', backgroundColor: 'var(--bg-card)', borderRadius: '16px', border: '1px solid var(--border-light)', padding: '36px 24px', textAlign: 'center', boxShadow: '0 10px 30px rgba(0,0,0,0.04)' }}>
          <div style={{ width: '68px', height: '68px', borderRadius: '50%', backgroundColor: '#eff6ff', color: 'var(--primary-blue)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: '16px' }}>
            <ShoppingBag size={32} />
          </div>
          <h2 style={{ margin: '0 0 8px', color: 'var(--text-dark)', fontSize: '1.4rem', fontWeight: '800' }}>
            {t('checkout.emptyTitle', 'Your Wholesale Cart is Empty')}
          </h2>
          <p style={{ margin: '0 0 24px', color: 'var(--text-medium)', fontSize: '0.92rem', lineHeight: 1.55 }}>
            {t('checkout.emptyDesc', 'Add medicines, surgical supplies, or trade scheme packs from the catalog before proceeding to checkout.')}
          </p>
          <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link to="/products" className="btn btn-primary" style={{ borderRadius: '10px', padding: '10px 20px', textDecoration: 'none' }}>
              Browse Medicine Catalog
            </Link>
            <Link to="/quick-order" className="btn btn-outline" style={{ borderRadius: '10px', padding: '10px 18px', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Zap size={15} /> Quick Order Matrix
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ backgroundColor: 'var(--bg-main)', minHeight: '100vh', paddingBottom: '48px' }}>
      {/* Top Checkout Progress Banner */}
      <div className="np-page-hero" style={{ padding: '22px 0' }}>
        <div className="container" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', position: 'relative', zIndex: 2 }}>
          <div>
            <Link to="/products" style={{ color: '#bae6fd', fontSize: '0.82rem', fontWeight: '700', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '5px', marginBottom: '6px' }}>
              <ArrowLeft size={14} /> Continue Adding Medicines
            </Link>
            <h1 style={{ margin: 0, fontSize: '1.55rem', fontWeight: '900', color: '#ffffff' }}>
              {t('checkout.title', 'B2B Wholesale Checkout')}
            </h1>
            <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: '#e0f2fe' }}>
              {summary.totalItems} Medicine Line(s) • {summary.totalQty} Pack(s) • GST Tax Invoice & Cold-Chain Dispatch
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {['1. Cart', '2. Delivery & Payment', '3. Order Confirmed'].map((stepLabel, idx) => (
              <span
                key={stepLabel}
                style={{
                  padding: '6px 12px',
                  borderRadius: '6px',
                  fontSize: '0.76rem',
                  fontWeight: '700',
                  backgroundColor: idx === 1 ? '#ea580c' : idx === 0 ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.08)',
                  color: '#ffffff',
                  border: idx === 1 ? '1px solid #fdba74' : '1px solid rgba(255,255,255,0.2)'
                }}
              >
                {idx === 0 ? '✓ ' : ''}{stepLabel}
              </span>
            ))}
          </div>
        </div>
      </div>

      <form onSubmit={handlePlaceOrderClick} className="container" style={{ marginTop: '24px' }}>
        {errorMsg && (
          <div role="alert" style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '12px 16px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px', color: '#b91c1c', fontSize: '0.9rem', fontWeight: '600', marginBottom: '18px' }}>
            <AlertCircle size={18} style={{ flexShrink: 0 }} />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="checkout-grid" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.55fr) minmax(300px, 1fr)', gap: '22px', alignItems: 'start' }}>
          {/* LEFT COLUMN: Store Info, Delivery Address, Dispatch Method, Payment Mode */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px', minWidth: 0 }}>
            {/* Section 1: Chemist Store & Delivery Address */}
            <div style={{ backgroundColor: 'var(--bg-card)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '20px', boxShadow: '0 2px 10px rgba(0,0,0,0.03)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '16px', paddingBottom: '10px', borderBottom: '1px solid var(--border-light)' }}>
                <div style={{ width: '34px', height: '34px', borderRadius: '9px', backgroundColor: '#eff6ff', color: 'var(--primary-blue)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <MapPin size={18} />
                </div>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '800', color: 'var(--text-dark)' }}>
                    1. Chemist Store &amp; Delivery Address
                  </h2>
                  <p style={{ margin: 0, fontSize: '0.76rem', color: 'var(--text-light)' }}>
                    Details printed on your GST Tax Invoice &amp; dispatch manifest
                  </p>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-medium)', marginBottom: '4px' }}>
                    Medical Store / Pharmacy Name <span className="required-star">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    placeholder="e.g. Shanti Medical Store"
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-light)', fontSize: '0.9rem', backgroundColor: 'var(--bg-surface)' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-medium)', marginBottom: '4px' }}>
                    Contact Person Name
                  </label>
                  <input
                    type="text"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Proprietor / Pharmacist name"
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-light)', fontSize: '0.9rem', backgroundColor: 'var(--bg-surface)' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-medium)', marginBottom: '4px' }}>
                    10-Digit Mobile Number <span className="required-star">*</span>
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    required
                    maxLength={10}
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="10-digit mobile"
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-light)', fontSize: '0.9rem', backgroundColor: 'var(--bg-surface)' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-medium)', marginBottom: '4px' }}>
                    Email ID (For Invoice Copy)
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value.toLowerCase())}
                    placeholder="store@example.com"
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-light)', fontSize: '0.9rem', backgroundColor: 'var(--bg-surface)' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-medium)', marginBottom: '4px' }}>
                    GSTIN Number (Optional)
                  </label>
                  <input
                    type="text"
                    data-uppercase="true"
                    value={gstin}
                    onChange={(e) => setGstin(e.target.value.toUpperCase())}
                    placeholder="e.g. 24AAACS1234F1Z5"
                    maxLength={15}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-light)', fontSize: '0.9rem', textTransform: 'uppercase', backgroundColor: 'var(--bg-surface)' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-medium)', marginBottom: '4px' }}>
                    Drug License No. (20B / 21B)
                  </label>
                  <input
                    type="text"
                    data-uppercase="true"
                    value={drugLicense}
                    onChange={(e) => setDrugLicense(e.target.value.toUpperCase())}
                    placeholder="e.g. GJ-RJT-123456"
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-light)', fontSize: '0.9rem', textTransform: 'uppercase', backgroundColor: 'var(--bg-surface)' }}
                  />
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-medium)', marginBottom: '4px' }}>
                    Complete Shop / Hospital Delivery Address <span className="required-star">*</span>
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="Shop No, Complex, Main Road, Landmark..."
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-light)', fontSize: '0.9rem', resize: 'vertical', backgroundColor: 'var(--bg-surface)' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-medium)', marginBottom: '4px' }}>
                    City / District <span className="required-star">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Rajkot"
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-light)', fontSize: '0.9rem', backgroundColor: 'var(--bg-surface)' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-medium)', marginBottom: '4px' }}>
                    Pincode <span className="required-star">*</span>
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    required
                    maxLength={6}
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="e.g. 360005"
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-light)', fontSize: '0.9rem', backgroundColor: 'var(--bg-surface)' }}
                  />
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-medium)', marginBottom: '4px' }}>
                    Dispatch Instructions / Transport Preference (Optional)
                  </label>
                  <input
                    type="text"
                    value={orderNotes}
                    onChange={(e) => setOrderNotes(e.target.value)}
                    placeholder="e.g. Send via Patel Travels / Deliver before 6 PM / Urgent cold-chain ice pack"
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-light)', fontSize: '0.9rem', backgroundColor: 'var(--bg-surface)' }}
                  />
                </div>
              </div>
            </div>

            {/* Section 2: Dispatch & Cold-Chain Mode */}
            <div style={{ backgroundColor: 'var(--bg-card)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '20px', boxShadow: '0 2px 10px rgba(0,0,0,0.03)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '14px', paddingBottom: '10px', borderBottom: '1px solid var(--border-light)' }}>
                <div style={{ width: '34px', height: '34px', borderRadius: '9px', backgroundColor: '#f0fdf4', color: '#16a34a', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Truck size={18} />
                </div>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '800', color: 'var(--text-dark)' }}>
                    2. Dispatch &amp; Cold-Chain Delivery
                  </h2>
                  <p style={{ margin: 0, fontSize: '0.76rem', color: 'var(--text-light)' }}>
                    Select your preferred warehouse dispatch method
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {DISPATCH_OPTIONS.map((opt) => {
                  const selected = deliveryMethod === opt.id;
                  return (
                    <label
                      key={opt.id}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: '12px',
                        padding: '12px 14px',
                        borderRadius: '10px',
                        border: selected ? '2px solid var(--primary-blue)' : '1px solid var(--border-light)',
                        backgroundColor: selected ? '#eff6ff' : 'var(--bg-surface)',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <input
                        type="radio"
                        name="deliveryMethod"
                        checked={selected}
                        onChange={() => setDeliveryMethod(opt.id)}
                        style={{ marginTop: '4px', accentColor: 'var(--primary-blue)' }}
                      />
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                          <span style={{ fontWeight: '800', fontSize: '0.9rem', color: 'var(--text-dark)' }}>{opt.title}</span>
                          <span style={{ fontSize: '0.7rem', fontWeight: '800', padding: '2px 8px', borderRadius: '12px', backgroundColor: selected ? 'var(--primary-blue)' : 'var(--bg-surface-alt)', color: selected ? '#ffffff' : 'var(--text-medium)' }}>
                            {opt.badge}
                          </span>
                        </div>
                        <div style={{ fontSize: '0.78rem', fontWeight: '700', color: '#059669', marginTop: '2px' }}>{opt.eta}</div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-medium)', marginTop: '2px' }}>{opt.desc}</div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Section 3: Payment Mode */}
            <div style={{ backgroundColor: 'var(--bg-card)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '20px', boxShadow: '0 2px 10px rgba(0,0,0,0.03)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '14px', paddingBottom: '10px', borderBottom: '1px solid var(--border-light)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{ width: '34px', height: '34px', borderRadius: '9px', backgroundColor: '#fff7ed', color: '#ea580c', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <CreditCard size={18} />
                  </div>
                  <div>
                    <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '800', color: 'var(--text-dark)' }}>
                      3. Wholesale Payment Method
                    </h2>
                    <p style={{ margin: 0, fontSize: '0.76rem', color: 'var(--text-light)' }}>
                      Book on your 21-day credit line or settle immediately via UPI / Card / Bank
                    </p>
                  </div>
                </div>
                {!loadingLedger && (
                  <div style={{ fontSize: '0.75rem', fontWeight: '700', padding: '5px 10px', borderRadius: '8px', backgroundColor: exceedsCredit ? '#fef2f2' : '#ecfdf5', color: exceedsCredit ? '#b91c1c' : '#047857', border: `1px solid ${exceedsCredit ? '#fecaca' : '#a7f3d0'}` }}>
                    Available Credit: {formatINR(availableCredit)}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {/* Option 1: 21-Day Credit Line */}
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '12px',
                    padding: '13px 14px',
                    borderRadius: '10px',
                    border: paymentOption === 'credit' ? '2px solid var(--primary-blue)' : '1px solid var(--border-light)',
                    backgroundColor: paymentOption === 'credit' ? 'rgba(15, 118, 110, 0.08)' : 'var(--bg-surface)',
                    cursor: 'pointer'
                  }}
                >
                  <input
                    type="radio"
                    name="paymentOption"
                    checked={paymentOption === 'credit'}
                    onChange={() => setPaymentOption('credit')}
                    style={{ marginTop: '4px', accentColor: 'var(--primary-blue)' }}
                  />
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: '800', fontSize: '0.92rem', color: 'var(--text-dark)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <Building2 size={15} color="var(--primary-blue)" /> 21-Day Wholesale Credit Line (Ledger)
                      </span>
                      <span style={{ fontSize: '0.72rem', fontWeight: '800', padding: '2px 8px', borderRadius: '10px', backgroundColor: '#dbeafe', color: '#1d4ed8' }}>
                        Standard B2B Terms
                      </span>
                    </div>
                    <p style={{ margin: '4px 0 0', fontSize: '0.78rem', color: 'var(--text-medium)' }}>
                      Invoice automatically added to your Chemist Ledger with 21-day settlement window.
                    </p>
                    {isBillingHold && (
                      <div style={{ marginTop: '6px', fontSize: '0.75rem', color: '#dc2626', fontWeight: '800', backgroundColor: '#fef2f2', padding: '6px 8px', borderRadius: '6px', border: '1px solid #fecaca' }}>
                        Billing Hold Active: {ledgerInfo?.holdReason || 'Clear overdue/bounced balance or choose Pay via UPI/NEFT.'}
                      </div>
                    )}
                    {exceedsCredit && (
                      <div style={{ marginTop: '6px', fontSize: '0.75rem', color: '#b91c1c', fontWeight: '700' }}>
                        Order exceeds available credit ({formatINR(availableCredit)}). Accounts desk may request partial settlement before dispatch, or pay online now.
                      </div>
                    )}
                  </div>
                </label>

                {/* Option 2: Pay Now Online */}
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '12px',
                    padding: '13px 14px',
                    borderRadius: '10px',
                    border: paymentOption === 'online' ? '2px solid #16a34a' : '1px solid var(--border-light)',
                    backgroundColor: paymentOption === 'online' ? '#f0fdf4' : 'var(--bg-surface)',
                    cursor: 'pointer'
                  }}
                >
                  <input
                    type="radio"
                    name="paymentOption"
                    checked={paymentOption === 'online'}
                    onChange={() => setPaymentOption('online')}
                    style={{ marginTop: '4px', accentColor: '#16a34a' }}
                  />
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: '800', fontSize: '0.92rem', color: 'var(--text-dark)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <Landmark size={15} color="#16a34a" /> Pay via UPI QR / NEFT / RTGS
                      </span>
                      <span style={{ fontSize: '0.72rem', fontWeight: '800', padding: '2px 8px', borderRadius: '10px', backgroundColor: '#dcfce7', color: '#15803d' }}>
                        Zero-Fee Priority Dispatch
                      </span>
                    </div>
                    <p style={{ margin: '4px 0 0', fontSize: '0.78rem', color: 'var(--text-medium)' }}>
                      Scan Kotak UPI QR &amp; submit 12-digit UTR, or transfer via NEFT/RTGS/IMPS with payment proof for verification.
                    </p>
                  </div>
                </label>

                {/* Option 3: Pay on Delivery (Cash / UPI) */}
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '12px',
                    padding: '13px 14px',
                    borderRadius: '10px',
                    border: paymentOption === 'cod' ? '2px solid var(--primary-blue)' : '1px solid var(--border-light)',
                    backgroundColor: paymentOption === 'cod' ? '#eff6ff' : 'var(--bg-surface)',
                    cursor: 'pointer'
                  }}
                >
                  <input
                    type="radio"
                    name="paymentOption"
                    checked={paymentOption === 'cod'}
                    onChange={() => setPaymentOption('cod')}
                    style={{ marginTop: '4px', accentColor: 'var(--primary-blue)' }}
                  />
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: '800', fontSize: '0.92rem', color: 'var(--text-dark)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <Wallet size={15} color="#475569" /> Pay on Delivery (Cash / UPI to Route Driver)
                      </span>
                    </div>
                    <p style={{ margin: '4px 0 0', fontSize: '0.78rem', color: 'var(--text-medium)' }}>
                      Hand over cash or pay via route driver UPI QR upon physical verification of sealed medicine boxes.
                    </p>
                  </div>
                </label>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Sticky Order Review & Totals */}
          <div style={{ position: 'sticky', top: '86px', backgroundColor: 'var(--bg-card)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '20px', boxShadow: '0 8px 24px rgba(0,0,0,0.05)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', paddingBottom: '10px', borderBottom: '1px solid var(--border-light)' }}>
              <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: '800', color: 'var(--text-dark)' }}>
                Order Review ({summary.totalItems})
              </h2>
              <span style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--primary-blue)' }}>
                {summary.totalQty} Box/Pack(s)
              </span>
            </div>

            {/* MOQ Warning with 1-Click Fix */}
            {summary.moqWarnings.length > 0 && (
              <div style={{ backgroundColor: '#fffbeb', border: '1px solid #fde68a', borderRadius: '8px', padding: '10px 12px', marginBottom: '12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', fontWeight: '800', color: '#92400e' }}>
                  <AlertTriangle size={15} color="#d97706" /> {summary.moqWarnings.length} Item(s) Below MOQ
                </div>
                <button
                  type="button"
                  onClick={handleFixAllMoqs}
                  style={{ alignSelf: 'flex-start', fontSize: '0.74rem', fontWeight: '800', padding: '4px 10px', borderRadius: '6px', border: '1px solid rgba(245, 158, 11, 0.5)', backgroundColor: 'var(--bg-card)', color: 'var(--accent-amber, #b45309)', cursor: 'pointer' }}
                >
                  Auto-Adjust All to MOQ
                </button>
              </div>
            )}

            {/* Item List */}
            <div style={{ maxHeight: '290px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '14px', paddingRight: '4px' }}>
              {summary.lineItems.map((line) => (
                <div
                  key={line.product || line.productName}
                  style={{ display: 'flex', gap: '10px', alignItems: 'center', paddingBottom: '10px', borderBottom: '1px dashed var(--border-light)' }}
                >
                  {line.imageUrl && line.imageUrl !== '/pharma-products.jpg' && (
                    <WatermarkedImage
                      src={line.imageUrl}
                      alt={line.productName}
                      compact
                      wrapperStyle={{ width: '40px', height: '40px', flexShrink: 0, borderRadius: '6px', backgroundColor: '#fff', border: '1px solid var(--border-light)', padding: '2px' }}
                      style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    />
                  )}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '0.84rem', fontWeight: '700', color: 'var(--text-dark)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {line.productName}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-light)' }}>
                      PTR {formatINR(line.unitPrice)} × {line.isBoxMode ? `${line.boxes} Box (${line.totalUnits} U)` : line.boxes} • GST {line.gstRate}%
                    </div>
                    {line.scheme && (
                      <div style={{ fontSize: '0.7rem', color: line.bonusUnits > 0 ? '#15803d' : '#c2410c', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '3px', marginTop: '2px' }}>
                        <Gift size={10} /> {line.scheme}{line.bonusUnits > 0 ? ` (+${line.bonusUnits} Free)` : ''}
                      </div>
                    )}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '5px' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', border: '1px solid var(--border-medium)', borderRadius: '6px', overflow: 'hidden', height: '26px', backgroundColor: 'var(--bg-input)' }}>
                        <button
                          type="button"
                          onClick={() => updateQuantity && updateQuantity(line.product, line.boxes - 1)}
                          style={{ width: '24px', height: '26px', padding: 0, border: 'none', backgroundColor: 'var(--bg-surface-alt)', color: 'var(--text-dark)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                          aria-label="Decrease quantity"
                        >
                          <Minus size={11} />
                        </button>
                        <span style={{ padding: '0 8px', fontSize: '0.78rem', fontWeight: '800', color: 'var(--primary-blue)' }}>{line.boxes}</span>
                        <button
                          type="button"
                          onClick={() => updateQuantity && updateQuantity(line.product, line.boxes + 1)}
                          style={{ width: '24px', height: '26px', padding: 0, border: 'none', backgroundColor: 'var(--primary-blue)', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                          aria-label="Increase quantity"
                        >
                          <Plus size={11} />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFromCart && removeFromCart(line.product)}
                        style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '2px' }}
                        aria-label="Remove item"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', fontWeight: '800', fontSize: '0.86rem', color: 'var(--text-dark)' }} className="tabular-nums">
                    {formatINR(line.lineSubtotal)}
                  </div>
                </div>
              ))}
            </div>

            {/* Financial Totals */}
            <div style={{ backgroundColor: 'var(--bg-surface-alt)', borderRadius: '10px', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '14px', border: '1px solid var(--border-light)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', color: 'var(--text-medium)' }}>
                <span>Taxable PTR Subtotal</span>
                <strong className="tabular-nums">{formatINR(summary.taxableSubtotal)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--text-light)' }}>
                <span>CGST + SGST</span>
                <span className="tabular-nums">+{formatINR(summary.totalGstAmount)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: summary.freeDeliveryUnlocked || deliveryMethod === 'Rajkot Hub Self-Pickup' ? '#15803d' : 'var(--text-light)', fontWeight: '700' }}>
                <span>Cold-Chain Dispatch</span>
                <span>{summary.freeDeliveryUnlocked || deliveryMethod === 'Rajkot Hub Self-Pickup' ? 'FREE' : 'Standard Freight'}</span>
              </div>
              {summary.totalBonusUnits > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: '#0f766e', fontWeight: '700' }}>
                  <span>Free Scheme Bonus</span>
                  <span>+{summary.totalBonusUnits} Units (~{formatINR(summary.totalSchemeSavings)})</span>
                </div>
              )}
              {summary.savings > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: '#059669', fontWeight: '700' }}>
                  <span>Chemist Margin vs MRP</span>
                  <span className="tabular-nums">{formatINR(summary.savings)}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '8px', borderTop: '1px dashed var(--border-medium)', fontSize: '1.1rem', fontWeight: '900', color: 'var(--primary-blue)' }}>
                <span>Grand Total</span>
                <span className="tabular-nums">{formatINR(summary.grandTotal)}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              style={{
                width: '100%',
                padding: '14px 16px',
                borderRadius: '10px',
                backgroundColor: paymentOption === 'online' ? '#16a34a' : '#ea580c',
                color: '#ffffff',
                border: 'none',
                fontWeight: '800',
                fontSize: '0.96rem',
                cursor: isSubmitting ? 'wait' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                boxShadow: '0 6px 18px rgba(234, 88, 12, 0.3)'
              }}
            >
              {isSubmitting ? (
                'Placing Wholesale Order...'
              ) : paymentOption === 'online' ? (
                <>
                  <Lock size={17} /> Pay {formatINR(summary.grandTotal)} &amp; Place Order
                </>
              ) : (
                <>
                  <CheckCircle2 size={18} /> Confirm &amp; Place Wholesale Order
                </>
              )}
            </button>

            <div style={{ marginTop: '12px', fontSize: '0.73rem', color: 'var(--text-light)', display: 'flex', alignItems: 'center', gap: '6px', lineHeight: 1.4 }}>
              <ShieldCheck size={15} color="#16a34a" style={{ flexShrink: 0 }} />
              <span>WHO-GMP certified batches with GST Tax Invoice &amp; 24/7 dispatch tracking.</span>
            </div>
          </div>
        </div>
      </form>

      {/* Online Payment Gateway Modal in Checkout Mode */}
      <PaymentGatewayModal
        isOpen={isPaymentModalOpen}
        onClose={() => setIsPaymentModalOpen(false)}
        retailerInfo={{
          shopName: shopName.trim() || user?.companyName || 'Chemist Store',
          retailerMobile: mobile.replace(/\D/g, '').slice(-10) || user?.phone || '',
          gstin: gstin.trim()
        }}
        dueAmount={summary.grandTotal}
        checkoutMode={true}
        onPaymentSuccess={handleGatewaySuccess}
      />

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
