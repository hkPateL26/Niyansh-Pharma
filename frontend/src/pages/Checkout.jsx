import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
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
  Edit2,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Gift,
  Lock,
  Building2,
  Zap,
  Navigation,
  Bookmark,
  ExternalLink
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import PaymentGatewayModal from '../components/PaymentGatewayModal';
import WatermarkedImage from '../components/WatermarkedImage';
import MapLocationPicker from '../components/MapLocationPicker';
import { computeCartSummary } from '../utils/cartPricing';

const DISPATCH_OPTIONS = [
  {
    id: 'Cold-Chain Wholesale Dispatch',
    adminMode: 'transport',
    title: 'Cold-Chain / Transport Route Dispatch',
    eta: '24–48 Hrs (Gujarat / Saurashtra Route Van & Transport)',
    badge: 'Recommended',
    baseCharge: 150,
    freeAbove: 10000,
    desc: 'Temperature-monitored 2°C–8°C & ambient pharma road transport across Gujarat.'
  },
  {
    id: 'Express Courier Dispatch',
    adminMode: 'courier',
    title: 'Express Courier / Same-Day Dispatch',
    eta: 'Same-Day (Rajkot) / 24–48 Hrs (Gujarat)',
    badge: 'Fastest',
    baseCharge: 120,
    freeAbove: 7500,
    desc: 'Priority courier / local van delivery via Shree Maruti, BlueDart, or DTDC.'
  },
  {
    id: 'Rajkot Hub Self-Pickup',
    adminMode: 'in_person',
    title: 'Rajkot Central Hub Self-Pickup',
    eta: 'Ready in ~2 Hours',
    badge: 'Zero Freight (₹0)',
    baseCharge: 0,
    freeAbove: 0,
    desc: 'Pick up directly from Panchayat Nagar-3, University Rd, Rajkot — ₹0 delivery charge.'
  }
];

export default function Checkout({ cartItems = [], updateQuantity, removeFromCart, clearCart }) {
  const { user, token, isLoggedIn, openAuth } = useAuth();
  const { t, formatCurrency } = useLanguage();
  const navigate = useNavigate();

  // Form states
  const [shopName, setShopName] = useState('');
  const [contactName, setContactName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [gstin, setGstin] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [drugLicense, setDrugLicense] = useState('');
  const [drugLicense2, setDrugLicense2] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [city, setCity] = useState('Rajkot');
  const [pincode, setPincode] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [locationPin, setLocationPin] = useState(null); // { lat, lng, mapUrl }
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [editingAddressId, setEditingAddressId] = useState(null);
  const [dispatchTermsError, setDispatchTermsError] = useState('');

  const dispatchTermsRef = useRef(null);
  const addressSectionRef = useRef(null);

  // Dispatch & Payment states
  const [deliveryMethod, setDeliveryMethod] = useState('Cold-Chain Wholesale Dispatch');
  const [dispatchTermsAccepted, setDispatchTermsAccepted] = useState(true);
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
      const mob = (savedAddr.mobile || user.phone || user.mobile || '').replace(/\D/g, '').slice(-10);
      setShopName(savedAddr.shopName || user.companyName || user.name || '');
      setContactName(savedAddr.contactName || user.name || '');
      setMobile(mob);
      setEmail(savedAddr.email || user.email || '');
      setGstin((savedAddr.gstin || user.gstin || '').toUpperCase());
      setPanNumber((savedAddr.panNumber || user.panNumber || user.pan || '').toUpperCase());
      setDrugLicense((savedAddr.drugLicense || user.drugLicense1 || user.drugLicense || '').toUpperCase());
      setDrugLicense2((savedAddr.drugLicense2 || user.drugLicense2 || '').toUpperCase());
      setDeliveryAddress(savedAddr.deliveryAddress || user.address || '');
      setCity(savedAddr.city || user.city || 'Rajkot');
      setPincode(savedAddr.pincode || user.pincode || '');
      if (savedAddr.locationPin?.lat && savedAddr.locationPin?.lng) {
        setLocationPin(savedAddr.locationPin);
      }
      try {
        const list = JSON.parse(localStorage.getItem(`niyansh_saved_addresses_${mob || 'guest'}`) || '[]');
        if (Array.isArray(list)) setSavedAddresses(list);
      } catch (_) {}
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

  // Real-time freight / delivery charge calculation (Self-Pickup = ₹0)
  const selectedDispatchOption = useMemo(
    () => DISPATCH_OPTIONS.find((d) => d.id === deliveryMethod) || DISPATCH_OPTIONS[0],
    [deliveryMethod]
  );

  const deliveryCharge = useMemo(() => {
    if (!selectedDispatchOption || selectedDispatchOption.baseCharge === 0) return 0;
    if (selectedDispatchOption.freeAbove > 0 && summary.grandTotal >= selectedDispatchOption.freeAbove) {
      return 0;
    }
    return selectedDispatchOption.baseCharge;
  }, [selectedDispatchOption, summary.grandTotal]);

  const finalOrderTotal = useMemo(
    () => Math.round((summary.grandTotal + deliveryCharge) * 100) / 100,
    [summary.grandTotal, deliveryCharge]
  );

  const creditLimit = ledgerInfo?.creditLimit || 100000;
  const outstandingBalance = ledgerInfo?.outstandingBalance || 0;
  const availableCredit = Math.max(0, creditLimit - outstandingBalance);
  const exceedsCredit = finalOrderTotal > availableCredit;
  const isBillingHold = Boolean(ledgerInfo?.isBillingHold);

  const handleMapLocationSelected = ({ lat, lng, mapUrl, formattedAddress, city: revCity, pincode: revPin }) => {
    setLocationPin({ lat, lng, mapUrl });
    if (formattedAddress) setDeliveryAddress(formattedAddress);
    if (revCity) setCity(revCity);
    if (revPin) setPincode(revPin);
  };

  const handleSaveAddressForReuse = () => {
    if (!deliveryAddress.trim() || !city.trim()) {
      toast.error(t('b2b.checkout.toastEnterAddrCity', 'Please enter delivery address and city before saving.'));
      addressSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const cleanMob = mobile.replace(/\D/g, '').slice(-10) || 'guest';
    const key = `niyansh_saved_addresses_${cleanMob}`;
    const entry = {
      id: editingAddressId || `addr_${Date.now()}`,
      shopName: shopName.trim(),
      deliveryAddress: deliveryAddress.trim(),
      city: city.trim(),
      pincode: pincode.replace(/\D/g, '').slice(0, 6),
      locationPin: locationPin || null,
      savedAt: new Date().toISOString()
    };
    const next = editingAddressId
      ? savedAddresses.map((a) => (a.id === editingAddressId ? entry : a))
      : [
          entry,
          ...savedAddresses.filter(
            (a) => !(a.deliveryAddress === entry.deliveryAddress && a.pincode === entry.pincode)
          )
        ].slice(0, 6);
    setSavedAddresses(next);
    setEditingAddressId(null);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch (_) {}
    persistCheckoutAddress();
    toast.success(
      editingAddressId
        ? t('b2b.checkout.toastAddrUpdated', 'Saved address updated!')
        : t('b2b.checkout.toastAddrSaved', 'Delivery address & map pin saved!')
    );
  };

  const handleEditSavedAddress = (addr) => {
    setEditingAddressId(addr.id);
    if (addr.shopName) setShopName(addr.shopName);
    if (addr.deliveryAddress) setDeliveryAddress(addr.deliveryAddress);
    if (addr.city) setCity(addr.city);
    if (addr.pincode) setPincode(addr.pincode);
    setLocationPin(addr.locationPin || null);
    setShowMapPicker(true);
    toast.info(t('b2b.checkout.toastEditingAddr', 'Editing saved address — update details or map pin and click Save.'));
  };

  const handleDeleteSavedAddress = (addrId) => {
    const cleanMob = mobile.replace(/\D/g, '').slice(-10) || 'guest';
    const key = `niyansh_saved_addresses_${cleanMob}`;
    const next = savedAddresses.filter((a) => a.id !== addrId);
    setSavedAddresses(next);
    if (editingAddressId === addrId) setEditingAddressId(null);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch (_) {}
    toast.success(t('b2b.checkout.toastAddrRemoved', 'Saved address removed.'));
  };

  const handleApplySavedAddress = (addr) => {
    setEditingAddressId(null);
    if (addr.shopName) setShopName(addr.shopName);
    if (addr.deliveryAddress) setDeliveryAddress(addr.deliveryAddress);
    if (addr.city) setCity(addr.city);
    if (addr.pincode) setPincode(addr.pincode);
    setLocationPin(addr.locationPin || null);
    toast.success(
      t('b2b.checkout.toastSelectedAddr', 'Selected address: {{city}}{{pin}}', {
        city: addr.city,
        pin: addr.pincode ? ` - ${addr.pincode}` : '',
      })
    );
  };

  const formatINR = (val) => formatCurrency(val);

  const validateCheckoutForm = () => {
    setErrorMsg('');
    setDispatchTermsError('');
    if (!isLoggedIn && !user) {
      if (openAuth) openAuth();
      return false;
    }
    if (cartItems.length === 0) {
      toast.error(t('b2b.checkout.toastCartEmpty', 'Your wholesale cart is empty.'));
      return false;
    }
    if (!shopName.trim()) {
      toast.error(t('b2b.checkout.toastShopRequired', 'Please enter your Medical Store / Pharmacy Name.'));
      addressSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return false;
    }
    const cleanMob = mobile.replace(/\D/g, '');
    if (cleanMob.length !== 10) {
      toast.error(t('b2b.checkout.toastMobile10', 'Please enter a valid 10-digit mobile number.'));
      addressSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return false;
    }
    if (!deliveryAddress.trim()) {
      toast.error(t('b2b.checkout.toastAddrRequired', 'Please enter or pin your complete delivery address.'));
      addressSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return false;
    }
    if (!city.trim()) {
      toast.error(t('b2b.checkout.toastCityRequired', 'Please enter your city or town.'));
      addressSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return false;
    }
    const cleanPin = pincode.replace(/\D/g, '');
    if (cleanPin.length !== 6) {
      toast.error(t('b2b.checkout.toastPin6', 'Please enter a valid 6-digit delivery pincode.'));
      addressSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return false;
    }
    if (!dispatchTermsAccepted) {
      const msg = t('b2b.checkout.toastDispatchTerms', 'Please accept the dispatch terms confirming that dispatch mode cannot be changed once confirmed.');
      setDispatchTermsError(msg);
      toast.error(msg);
      dispatchTermsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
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
          panNumber: panNumber.trim().toUpperCase(),
          drugLicense: drugLicense.trim().toUpperCase(),
          drugLicense2: drugLicense2.trim().toUpperCase(),
          deliveryAddress: deliveryAddress.trim(),
          city: city.trim(),
          pincode: pincode.replace(/\D/g, '').slice(0, 6),
          locationPin: locationPin || null
        })
      );
    } catch (_) {}
  };

  const submitOrderToServer = async ({ paymentStatus, paymentMethod, paymentRef = '', paidAmount = 0, paymentProof = null }) => {
    setIsSubmitting(true);
    setErrorMsg('');
    persistCheckoutAddress();

    const cleanMob = mobile.replace(/\D/g, '').slice(-10);
    const combinedDl = [drugLicense.trim().toUpperCase(), drugLicense2.trim().toUpperCase()].filter(Boolean).join(' / ');
    const pinNote = locationPin?.mapUrl ? ` | Map Pin: ${locationPin.mapUrl}` : '';
    const panNote = panNumber.trim() ? ` | PAN: ${panNumber.trim().toUpperCase()}` : '';
    const payload = {
      shopName: shopName.trim(),
      retailerMobile: cleanMob,
      retailerEmail: email.trim().toLowerCase(),
      gstin: gstin.trim().toUpperCase(),
      drugLicense: combinedDl,
      deliveryAddress: deliveryAddress.trim(),
      city: city.trim(),
      pincode: pincode.replace(/\D/g, '').slice(0, 6),
      deliveryMethod,
      deliveryCharge,
      paymentMethod,
      paymentRef,
      paidAmount,
      ...(paymentProof ? { paymentProof } : {}),
      orderNotes: `${orderNotes.trim()}${panNote}${pinNote}`.trim(),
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
        const errMsg = data.error ? `${data.message || 'Unable to place order'}: ${data.error}` : (data.message || 'Unable to place wholesale order. Please try again.');
        setErrorMsg(errMsg);
        toast.error(errMsg);
        setIsSubmitting(false);
        return;
      }

      if (clearCart) clearCart();
      toast.success(t('b2b.checkout.toastOrderConfirmed', 'Order {{orderNumber}} confirmed!', { orderNumber: data.order.orderNumber || '' }).trim());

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
      const netMsg = 'Network connection error while placing order. Please retry.';
      setErrorMsg(netMsg);
      toast.error(netMsg);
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
      paidAmount: isActuallyCleared ? (receipt?.amount || finalOrderTotal) : 0,
      paymentProof: {
        paymentId: receipt?.paymentId || '',
        bankName: receipt?.bankName || '',
        ifscCode: receipt?.ifscCode || '',
        proofUrl: receipt?.proofUrl || '',
        submittedAmount: receipt?.amount || finalOrderTotal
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
              {t('checkout.browseCatalog', 'Browse Medicine Catalog')}
            </Link>
            <Link to="/quick-order" className="btn btn-outline" style={{ borderRadius: '10px', padding: '10px 18px', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Zap size={15} /> {t('cart.quickOrderMatrix', 'Quick Order Matrix')}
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
            <Link to={isLoggedIn ? '/quick-order' : '/products'} style={{ color: '#bae6fd', fontSize: '0.82rem', fontWeight: '700', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '5px', marginBottom: '6px' }}>
              <ArrowLeft size={14} /> {isLoggedIn ? 'Back to Quick Order Pad' : 'Continue Adding Medicines'}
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
            <div ref={addressSectionRef} style={{ backgroundColor: 'var(--bg-card)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: 'clamp(14px, 3vw, 20px)', boxShadow: '0 2px 10px rgba(0,0,0,0.03)' }}>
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
                    GSTIN Number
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
                    PAN Number
                  </label>
                  <input
                    type="text"
                    data-uppercase="true"
                    value={panNumber}
                    onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
                    placeholder="e.g. ABCDE1234F"
                    maxLength={10}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-light)', fontSize: '0.9rem', textTransform: 'uppercase', backgroundColor: 'var(--bg-surface)' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-medium)', marginBottom: '4px' }}>
                    Drug License 1 (Form 20B)
                  </label>
                  <input
                    type="text"
                    data-uppercase="true"
                    value={drugLicense}
                    onChange={(e) => setDrugLicense(e.target.value.toUpperCase())}
                    placeholder="e.g. GJ-RJT-264618"
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-light)', fontSize: '0.9rem', textTransform: 'uppercase', backgroundColor: 'var(--bg-surface)' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-medium)', marginBottom: '4px' }}>
                    Drug License 2 (Form 21B)
                  </label>
                  <input
                    type="text"
                    data-uppercase="true"
                    value={drugLicense2}
                    onChange={(e) => setDrugLicense2(e.target.value.toUpperCase())}
                    placeholder="e.g. GJ-RJT-264619"
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-light)', fontSize: '0.9rem', textTransform: 'uppercase', backgroundColor: 'var(--bg-surface)' }}
                  />
                </div>

                {savedAddresses.length > 0 && (
                  <div style={{ gridColumn: '1 / -1', backgroundColor: 'var(--bg-surface-alt)', border: '1px solid var(--border-light)', borderRadius: '10px', padding: '10px 12px' }}>
                    <div style={{ fontSize: '0.75rem', fontWeight: '800', color: 'var(--primary-blue)', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                      <Bookmark size={13} /> Saved Delivery Addresses &amp; Pinned Locations ({savedAddresses.length})
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: '8px' }}>
                      {savedAddresses.map((addr) => (
                        <div
                          key={addr.id}
                          style={{
                            padding: '8px 10px',
                            borderRadius: '8px',
                            border: editingAddressId === addr.id ? '1.5px solid #ea580c' : '1px solid var(--border-medium)',
                            backgroundColor: 'var(--bg-card)',
                            fontSize: '0.76rem',
                            color: 'var(--text-dark)',
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'space-between',
                            gap: '6px'
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => handleApplySavedAddress(addr)}
                            style={{ textAlign: 'left', background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'inherit', width: '100%' }}
                          >
                            <strong>{addr.city}{addr.pincode ? ` - ${addr.pincode}` : ''}</strong>
                            <span style={{ display: 'block', color: 'var(--text-medium)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: '2px' }}>
                              {addr.deliveryAddress}
                            </span>
                            {addr.locationPin?.lat && (
                              <span style={{ fontSize: '0.7rem', color: '#0f766e', fontWeight: '700' }}>📍 Map Pinned</span>
                            )}
                          </button>
                          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '6px', borderTop: '1px dashed var(--border-light)', paddingTop: '5px' }}>
                            <button
                              type="button"
                              onClick={() => handleEditSavedAddress(addr)}
                              style={{ padding: '2px 7px', borderRadius: '5px', border: '1px solid var(--border-light)', backgroundColor: '#eff6ff', color: '#0c3d6c', fontSize: '0.7rem', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                            >
                              <Edit2 size={10} /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSavedAddress(addr.id)}
                              style={{ padding: '2px 7px', borderRadius: '5px', border: '1px solid #fecaca', backgroundColor: '#fef2f2', color: '#dc2626', fontSize: '0.7rem', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                            >
                              <Trash2 size={10} /> Delete
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div style={{ gridColumn: '1 / -1' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '6px' }}>
                    <label style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-medium)', margin: 0 }}>
                      Complete Shop / Hospital Delivery Address <span className="required-star">*</span>
                    </label>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => setShowMapPicker((p) => !p)}
                        style={{ padding: '4px 10px', borderRadius: '6px', border: '1px solid #0f766e', backgroundColor: showMapPicker ? '#0f766e' : '#f0fdfa', color: showMapPicker ? '#ffffff' : '#0f766e', fontSize: '0.74rem', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                      >
                        <MapPin size={12} /> {showMapPicker ? 'Hide Map Picker' : 'Pick on Map (GPS Pin)'}
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveAddressForReuse}
                        style={{ padding: '4px 10px', borderRadius: '6px', border: '1px solid var(--primary-blue)', backgroundColor: '#eff6ff', color: 'var(--primary-blue)', fontSize: '0.74rem', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                      >
                        <Bookmark size={12} /> {editingAddressId ? 'Update Saved Address' : 'Save Address & Pin'}
                      </button>
                    </div>
                  </div>
                  <textarea
                    rows={2}
                    required
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="Shop No, Complex, Main Road, Landmark (or click Pick on Map)..."
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-light)', fontSize: '0.9rem', resize: 'vertical', backgroundColor: 'var(--bg-surface)' }}
                  />
                  {showMapPicker && (
                    <MapLocationPicker
                      value={locationPin}
                      onSelectLocation={handleMapLocationSelected}
                      onNotify={(kind, msg) => (kind === 'error' ? toast.error(msg) : toast.success(msg))}
                    />
                  )}
                  {locationPin?.lat && (
                    <div style={{ marginTop: '6px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', fontSize: '0.75rem', color: '#0f766e', fontWeight: '700' }}>
                      <span>📍 Pinned Coordinates: {locationPin.lat}, {locationPin.lng}</span>
                      <a href={locationPin.mapUrl} target="_blank" rel="noopener noreferrer" style={{ color: '#0c3d6c', textDecoration: 'underline', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                        View on Map <ExternalLink size={11} />
                      </a>
                    </div>
                  )}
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
            <div ref={addressSectionRef} style={{ backgroundColor: 'var(--bg-card)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '20px', boxShadow: '0 2px 10px rgba(0,0,0,0.03)' }}>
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
                  const optCharge = opt.baseCharge === 0 ? 0 : (opt.freeAbove > 0 && summary.grandTotal >= opt.freeAbove ? 0 : opt.baseCharge);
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
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            <span style={{ fontSize: '0.72rem', fontWeight: '800', color: optCharge === 0 ? '#059669' : '#0c3d6c' }}>
                              {optCharge === 0 ? 'FREE (₹0)' : `+${formatINR(optCharge)}`}
                            </span>
                            <span style={{ fontSize: '0.7rem', fontWeight: '800', padding: '2px 8px', borderRadius: '12px', backgroundColor: selected ? 'var(--primary-blue)' : 'var(--bg-surface-alt)', color: selected ? '#ffffff' : 'var(--text-medium)' }}>
                              {opt.badge}
                            </span>
                          </div>
                        </div>
                        <div style={{ fontSize: '0.78rem', fontWeight: '700', color: '#059669', marginTop: '2px' }}>{opt.eta}</div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-medium)', marginTop: '2px' }}>{opt.desc}</div>
                        {opt.freeAbove > 0 && optCharge > 0 && (
                          <div style={{ fontSize: '0.71rem', color: '#0369a1', fontWeight: '700', marginTop: '3px' }}>
                            Free freight on orders above {formatINR(opt.freeAbove)}
                          </div>
                        )}
                      </div>
                    </label>
                  );
                })}
              </div>

              {/* Dispatch Terms & Conditions Lock Notice */}
              <div
                ref={dispatchTermsRef}
                style={{
                  marginTop: '12px',
                  padding: '11px 13px',
                  borderRadius: '9px',
                  backgroundColor: dispatchTermsError ? '#fef2f2' : '#fffbeb',
                  border: dispatchTermsError ? '1.5px solid #ef4444' : '1px solid #fde68a',
                  fontSize: '0.77rem',
                  color: dispatchTermsError ? '#991b1b' : '#92400e',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px'
                }}
              >
                <div style={{ fontWeight: '800', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <AlertTriangle size={14} color={dispatchTermsError ? '#dc2626' : '#d97706'} /> Dispatch Terms &amp; Conditions
                </div>
                <div>
                  Once a dispatch mode is selected and your order is confirmed, the dispatch mode cannot be changed or switched later. Self-Pickup orders carry zero (₹0) freight charge.
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '7px', fontWeight: '700', cursor: 'pointer', color: dispatchTermsError ? '#b91c1c' : '#78350f' }}>
                  <input
                    type="checkbox"
                    checked={dispatchTermsAccepted}
                    onChange={(e) => {
                      setDispatchTermsAccepted(e.target.checked);
                      if (e.target.checked) setDispatchTermsError('');
                    }}
                    style={{ accentColor: '#0c3d6c' }}
                  />
                  <span>I understand &amp; accept that the selected dispatch option cannot be changed after order confirmation.</span>
                </label>
                {dispatchTermsError && (
                  <div style={{ fontSize: '0.75rem', fontWeight: '800', color: '#dc2626', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <AlertCircle size={13} /> {dispatchTermsError}
                  </div>
                )}
              </div>
            </div>

            {/* Section 3: Payment Mode */}
            <div ref={addressSectionRef} style={{ backgroundColor: 'var(--bg-card)', borderRadius: '14px', border: '1px solid var(--border-light)', padding: '20px', boxShadow: '0 2px 10px rgba(0,0,0,0.03)' }}>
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
                      Book on your 21-day credit line or settle immediately via UPI / NEFT / RTGS
                    </p>
                  </div>
                </div>
                {loadingLedger ? (
                  <div className="skeleton-shimmer" style={{ width: '165px', height: '28px', borderRadius: '8px' }} />
                ) : (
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
              <Link
                to={isLoggedIn ? '/quick-order' : '/products'}
                style={{ fontSize: '0.76rem', fontWeight: '800', color: '#ea580c', textDecoration: 'none' }}
              >
                + Add / Edit Items
              </Link>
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
                      disableWatermark={Boolean(line.isOurProduct)}
                      wrapperStyle={{ width: '40px', height: '40px', flexShrink: 0, borderRadius: '6px', backgroundColor: '#fff', border: '1px solid var(--border-light)', padding: '2px' }}
                      style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    />
                  )}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '0.84rem', fontWeight: '700', color: 'var(--text-dark)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {line.productName}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-light)' }}>
                      {line.pricingMode === 'mrp'
                        ? `MRP ${formatINR(line.mrp)} (Incl. GST)`
                        : `PTR ${formatINR(line.unitPrice)}`} × {line.isBoxMode ? `${line.boxes} Box (${line.totalUnits} U)` : line.boxes} • GST {line.gstRate}%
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
                    {formatINR(line.pricingMode === 'mrp' ? line.lineTotal : line.lineSubtotal)}
                  </div>
                </div>
              ))}
            </div>

            {/* Financial Totals */}
            <div style={{ backgroundColor: 'var(--bg-surface-alt)', borderRadius: '10px', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '14px', border: '1px solid var(--border-light)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', color: 'var(--text-medium)' }}>
                <span>{summary.lineItems.some((l) => l.pricingMode === 'mrp') ? 'Taxable Subtotal' : 'Taxable PTR Subtotal'}</span>
                <strong className="tabular-nums">{formatINR(summary.taxableSubtotal)}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--text-light)' }}>
                <span>CGST + SGST</span>
                <span className="tabular-nums">+{formatINR(summary.totalGstAmount)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: deliveryCharge === 0 ? '#15803d' : 'var(--text-dark)', fontWeight: '700' }}>
                <span>{deliveryMethod === 'Rajkot Hub Self-Pickup' ? 'Self-Pickup Charge' : 'Delivery / Freight Charge'}</span>
                <span className="tabular-nums">{deliveryCharge === 0 ? 'FREE (₹0)' : `+${formatINR(deliveryCharge)}`}</span>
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
                <span className="tabular-nums">{formatINR(finalOrderTotal)}</span>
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
                  <Lock size={17} /> Pay {formatINR(finalOrderTotal)} &amp; Place Order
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
        dueAmount={finalOrderTotal}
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
