import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { m } from 'framer-motion';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { cleanPharmaText, getEffectiveMrp, getEffectivePtr, getMarginPercent } from '../utils/pricing';
import { useLiveSync, SYNC_EVENTS } from '../utils/liveSync';
import {
  Building2,
  User,
  Phone,
  Mail,
  ShieldCheck,
  FileText,
  CreditCard,
  Package,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ArrowUpRight,
  TrendingUp,
  Percent,
  Search,
  Printer,
  Share2,
  RefreshCw,
  Zap,
  ShoppingBag,
  ExternalLink,
  ChevronRight,
  LogOut,
  Tag,
  Lock,
  MessageCircle,
  Truck,
  Store,
  BadgeCheck,
  FileSpreadsheet,
  XCircle
} from 'lucide-react';
import PaymentGatewayModal from '../components/PaymentGatewayModal';
import { getPaymentStatusMeta, getMethodLabel, isPaymentPending } from '../utils/paymentStatusBadge';
import SkeletonLoader from '../components/SkeletonLoader';
import RetailerAnalyticsPanel from '../components/RetailerAnalyticsPanel';
import ErrorBoundary from '../components/ErrorBoundary';
import { OrderTrackingModal } from '../components/AnimatedOrderTracker';
import { openWholesaleInvoiceWindow, downloadWholesaleInvoiceCsv, downloadWholesaleInvoicePdf } from '../utils/invoiceTemplate';
import {
  getDispatchDisplayFields,
  getDispatchModeLabel,
  getDispatchModeMeta
} from '../utils/dispatchUtils';
import { buildReorderWhatsAppMessage } from '../utils/whatsappTemplates';
import { toast } from 'sonner';
import usePageSeo from '../hooks/usePageSeo';

export default function RetailerDashboard({ reorderToCart }) {
  usePageSeo({ title: 'Chemist Portal | Niyansh Pharma', path: '/dashboard', noindex: true });
  const { t, formatCurrency, formatDate, formatDateTime, translateStatus, translatePaymentStatus } = useLanguage();
  const { user, token, logout, openAuth, isLoggedIn } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [ordersListRef] = useAutoAnimate({ duration: 200, easing: 'ease-out' });

  // Active Tab: 'orders' | 'invoices' | 'schemes' (synced with URL)
  const initialTab = searchParams.get('tab') || 'orders';
  const [activeTab, setActiveTab] = useState(initialTab);

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam && ['orders', 'invoices', 'schemes'].includes(tabParam)) {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  const handleTabChange = (newTab) => {
    setActiveTab(newTab);
    setSearchParams({ tab: newTab });
  };

  // Dynamic States with instant initial fallbacks to prevent infinite "..." loading
  const [orders, setOrders] = useState([]);
  const [ledger, setLedger] = useState({
    outstandingBalance: 0,
    creditLimit: 100000,
    invoices: [],
    payments: []
  });
  const [schemes, setSchemes] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [loadingLedger, setLoadingLedger] = useState(false);
  const [loadingSchemes, setLoadingSchemes] = useState(false);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('All');

  // Payment & Live Tracking Modal States
  const [isPaymentOpen, setIsPaymentOpen] = useState(false);
  const [payAmount, setPayAmount] = useState(0);
  const [payInvoiceNumber, setPayInvoiceNumber] = useState('');
  const [trackingOrder, setTrackingOrder] = useState(null);
  const [cancelOrderTarget, setCancelOrderTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancellingOrder, setCancellingOrder] = useState(false);
  const [cancelError, setCancelError] = useState('');
  const ordersSectionRef = useRef(null);

  // Toast / notification via Sonner
  const showToast = (msg) => {
    toast.success(msg);
  };

  const handleConfirmClientCancel = async () => {
    if (!cancelOrderTarget) return;
    const reason = cancelReason.trim();
    if (!reason) {
      setCancelError('Please enter a cancellation reason before cancelling.');
      return;
    }
    setCancellingOrder(true);
    setCancelError('');
    try {
      const res = await fetch(`/api/orders/${cancelOrderTarget._id}/cancel`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ cancellationReason: reason })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.order) {
        setOrders((prev) => prev.map((o) => (o._id === cancelOrderTarget._id ? data.order : o)));
        toast.success(`Order #${data.order.orderNumber} cancelled.`);
        setCancelOrderTarget(null);
        setCancelReason('');
      } else {
        setCancelError(data.message || 'Unable to cancel order.');
      }
    } catch (err) {
      setCancelError(err.message || 'Network error while cancelling order.');
    } finally {
      setCancellingOrder(false);
    }
  };

  const userMobile = user?.phone || user?.mobile || '9974442291';
  const cleanMobile = userMobile.toString().replace(/\D/g, '').replace(/^91/, '').slice(-10);
  const rawShopName = (user?.companyName && user.companyName.trim()) || 
                      (user?.company && user.company.trim()) || 
                      (user?.name && user.name.trim()) || 
                      'Haritas Pharma';
  const shopName = rawShopName.toLowerCase() === 'retail pharmacy' ? 'Haritas Pharma' : rawShopName;

  // 1. Fetch Orders for this retailer with safety timeout
  const fetchOrders = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoadingOrders(true);
    try {
      const queryParams = new URLSearchParams();
      if (cleanMobile) queryParams.append('retailerMobile', cleanMobile);
      queryParams.append('limit', '50');

      const res = await fetch(`/api/orders?${queryParams.toString()}`, {
        headers: {
          'x-silent-request': 'true',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        }
      });
      if (res.ok) {
        const data = await res.json();
        setOrders(data.orders || []);
      }
    } catch (err) {
      console.error('Error fetching retailer orders:', err);
    } finally {
      if (!isSilent) setLoadingOrders(false);
    }
  }, [cleanMobile, token]);

  useEffect(() => {
    let isMounted = true;
    fetchOrders(false);

    // Guard: Loading never hangs beyond 1.5 seconds
    const timer = setTimeout(() => {
      if (isMounted) setLoadingOrders(false);
    }, 1500);

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [fetchOrders]);

  // 2. Fetch Ledger & Outstanding Balance with safety timeout
  const fetchLedger = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoadingLedger(true);
    try {
      const target = cleanMobile || '9974442291';
      const res = await fetch(`/api/ledger/${target}?shopName=${encodeURIComponent(shopName)}`, {
        headers: {
          'x-silent-request': 'true',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        }
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.ledger) {
          setLedger(data.ledger);
        }
      }
    } catch (err) {
      console.error('Error fetching retailer ledger:', err);
    } finally {
      if (!isSilent) setLoadingLedger(false);
    }
  }, [cleanMobile, shopName, token]);

  useEffect(() => {
    let isMounted = true;
    fetchLedger(false);

    const timer = setTimeout(() => {
      if (isMounted) setLoadingLedger(false);
    }, 1500);

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [fetchLedger]);

  // Automatic Real-Time Sync: Poll orders & ledger silently every 10s + on focus/visibility
  useEffect(() => {
    const syncAll = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        fetchOrders(true);
        fetchLedger(true);
      }
    };
    const pollId = setInterval(syncAll, 10000);
    const onFocus = () => {
      fetchOrders(true);
      fetchLedger(true);
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', syncAll);
    return () => {
      clearInterval(pollId);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', syncAll);
    };
  }, [fetchOrders, fetchLedger]);

  // 3. Fetch Featured High-Margin Schemes & Products
  const fetchSchemes = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoadingSchemes(true);
    try {
      const res = await fetch('/api/products?limit=12&sort=featured', {
        headers: { 'x-silent-request': 'true' }
      });
      if (res.ok) {
        const data = await res.json();
        setSchemes(data.products || []);
      }
    } catch (err) {
      console.error('Error fetching schemes:', err);
    } finally {
      if (!isSilent) setLoadingSchemes(false);
    }
  }, []);

  useEffect(() => {
    fetchSchemes();
  }, [fetchSchemes]);

  // Live multi-tab sync for Retailer Dashboard
  useLiveSync((event) => {
    if (event.type === SYNC_EVENTS.PRODUCT_DELETED) {
      const deletedId = event.payload?.id;
      if (deletedId) {
        setSchemes((prev) => prev.filter((p) => p._id !== deletedId && p.id !== deletedId));
      }
      fetchSchemes(true);
    } else if (
      event.type === SYNC_EVENTS.PRODUCT_UPDATED ||
      event.type === SYNC_EVENTS.PRODUCT_CREATED
    ) {
      fetchSchemes(true);
    } else if (event.type === SYNC_EVENTS.ORDER_MUTATED) {
      fetchOrders(true);
    } else if (event.type === 'TAB_FOCUSED_REVALIDATE') {
      fetchSchemes(true);
      fetchOrders(true);
    }
  }, [fetchSchemes, fetchOrders]);

  // Format currency helper in Indian Rupee
  const formatINR = (val) => formatCurrency(val);

  // Open Payment Modal for custom amount or specific invoice
  const handleOpenPayment = (amount, invNum = '') => {
    setPayAmount(amount || ledger?.outstandingBalance || 0);
    setPayInvoiceNumber(invNum);
    setIsPaymentOpen(true);
  };

  // Payment Success / Submission Handler
  const handlePaymentSuccess = (receipt, updatedLedger) => {
    if (updatedLedger) setLedger(updatedLedger);
    const isCleared = receipt?.status === 'Cleared';
    showToast(
      isCleared
        ? `Payment of ₹${receipt.amount} cleared successfully! Receipt: ${receipt.paymentId}`
        : `${receipt.method === 'Cheque' ? 'Cheque' : 'Payment UTR'} (₹${receipt.amount}) submitted for bank verification!`
    );
  };

  // Share Statement via WhatsApp
  const handleShareStatement = async () => {
    try {
      const res = await fetch('/api/ledger/send-statement', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ retailerMobile: cleanMobile, channel: 'whatsapp' }),
      });
      const data = await res.json();
      if (data.success && data.whatsappUrl) {
        window.open(data.whatsappUrl, '_blank', 'noopener,noreferrer');
      } else {
        const text = `*NIYANSH PHARMA - STATEMENT REQUEST*\nStore: ${shopName}\nMobile: ${cleanMobile}\nBalance: ${formatINR(ledger?.outstandingBalance || 0)}`;
        window.open(`https://api.whatsapp.com/send?phone=919909923130&text=${encodeURIComponent(text)}`, '_blank');
      }
    } catch {
      window.open(`https://api.whatsapp.com/send?phone=919909923130&text=Requesting%20Statement%20for%20${encodeURIComponent(shopName)}`, '_blank');
    }
  };

  // WhatsApp 1-Click Reorder
  const handleWhatsAppReorder = (order) => {
    const msg = buildReorderWhatsAppMessage(order, shopName, cleanMobile);
    window.open(`https://api.whatsapp.com/send?phone=919909923130&text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
  };

  // Filtered Orders
  const filteredOrders = orders.filter((o) => {
    const q = orderSearch.trim().toLowerCase();
    const dd = o.dispatchDetails || {};
    const matchesSearch =
      !q ||
      o.orderNumber?.toLowerCase().includes(q) ||
      o.trackingId?.toLowerCase().includes(q) ||
      dd.trackingId?.toLowerCase().includes(q) ||
      dd.biltyNo?.toLowerCase().includes(q) ||
      dd.courierName?.toLowerCase().includes(q) ||
      dd.transportName?.toLowerCase().includes(q) ||
      dd.personName?.toLowerCase().includes(q) ||
      o.items?.some((it) => it.productName?.toLowerCase().includes(q));
    const matchesStatus = orderStatusFilter === 'All' || o.orderStatus === orderStatusFilter;
    return matchesSearch && matchesStatus;
  });

  // KPI Calculations
  const outstandingBal = ledger?.outstandingBalance || 0;
  const creditLimit = ledger?.creditLimit || 100000;
  const availableCredit = Math.max(0, creditLimit - outstandingBal);
  const creditUsedPercent = creditLimit > 0 ? Math.min(100, Math.round((outstandingBal / creditLimit) * 100)) : 0;

  // Overdue count
  const now = new Date();
  const overdueInvoices = (ledger?.invoices || []).filter(
    (inv) => inv.balance > 0 && (inv.status === 'Overdue' || (inv.dueDate && new Date(inv.dueDate) < now))
  );
  const overdueTotal = overdueInvoices.reduce((acc, curr) => acc + (curr.balance || 0), 0);

  // If not logged in, show verified chemist access barrier
  if (!isLoggedIn && !user) {
    return (
      <div style={{ minHeight: 'calc(100dvh - 80px)', backgroundColor: 'var(--bg-main)', padding: '20px 12px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ maxWidth: '520px', width: '100%', backgroundColor: 'var(--bg-card)', borderRadius: '16px', border: '1px solid var(--border-light, #e2e8f0)', boxShadow: '0 20px 40px -15px rgba(0,0,0,0.07)', padding: 'clamp(20px, 4vw, 36px) clamp(16px, 4vw, 24px)', textAlign: 'center', boxSizing: 'border-box' }}>
          <div style={{ width: '64px', height: '64px', borderRadius: '50%', backgroundColor: '#eff6ff', color: 'var(--primary-blue)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: '16px' }}>
            <Lock size={32} />
          </div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: '800', color: 'var(--text-dark)', marginBottom: '8px' }}>
            B2B Workstation Access
          </h2>
          <p style={{ fontSize: '0.92rem', color: 'var(--text-medium)', lineHeight: '1.6', marginBottom: '24px' }}>
            To view confidential <strong>Wholesale PTR Pricing</strong>, book bulk stock orders, and access your <strong>Pharmacy Ledger & GST Invoices</strong>, please sign in with your credentials.
          </p>

          <div style={{ backgroundColor: 'var(--bg-surface-alt)', borderRadius: '10px', padding: '14px', marginBottom: '24px', textAlign: 'left', fontSize: '0.85rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', color: '#047857', fontWeight: '700' }}>
              <ShieldCheck size={16} /> Verified Pharmacy Perks:
            </div>
            <ul style={{ margin: 0, paddingLeft: '20px', color: 'var(--text-medium)', lineHeight: '1.6' }}>
              <li>Direct WHO-GMP PTR Wholesale Rates (Up to 40% margin)</li>
              <li>Live Stock Availability & 10+1 / 15+2 Bonus Schemes</li>
              <li>Instant Outstanding Balance & UPI Settlement</li>
              <li>Same-Day Dispatch & Delivery in Gujarat</li>
            </ul>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <button
              onClick={openAuth}
              style={{
                backgroundColor: 'var(--primary-blue)',
                color: '#ffffff',
                border: 'none',
                padding: '13px 20px',
                borderRadius: '10px',
                fontWeight: '700',
                fontSize: '0.95rem',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                boxShadow: '0 4px 14px rgba(12, 61, 108, 0.25)'
              }}
            >
              <Zap size={18} /> Sign In to Chemist Account
            </button>
            <Link
              to="/products"
              style={{
                color: 'var(--text-medium)',
                fontSize: '0.85rem',
                textDecoration: 'none',
                padding: '8px',
                fontWeight: '600'
              }}
            >
              Browse Public Medicine Catalog (MRP Only)
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ backgroundColor: 'var(--bg-main)', minHeight: '90vh', paddingBottom: '90px' }}>

      {/* Chemist Identity Banner - Clinical Navy Enterprise Header */}
      <section className="retailer-hero-banner np-page-hero" style={{ 
        padding: '24px 0', 
        borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
        position: 'relative',
        overflow: 'hidden'
      }}>
        {/* Subtle Brand Watermark */}
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            right: 'clamp(16px, 6vw, 80px)',
            top: '50%',
            transform: 'translateY(-50%) rotate(-8deg)',
            pointerEvents: 'none',
            userSelect: 'none',
            zIndex: 1,
            textAlign: 'right',
            opacity: 0.065
          }}
        >
          <div style={{ fontSize: 'clamp(2rem, 4.2vw, 3.6rem)', fontWeight: 900, letterSpacing: '0.14em', color: '#ffffff', lineHeight: 1 }}>
            NIYANSH
          </div>
          <div style={{ fontSize: 'clamp(0.85rem, 1.4vw, 1.15rem)', fontWeight: 800, letterSpacing: '0.45em', color: '#5eead4', marginTop: '4px' }}>
            PHARMA
          </div>
        </div>

        <div className="container" style={{ position: 'relative', zIndex: 2 }}>
          <div className="retailer-hero-inner" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
            
            {/* Store & Chemist Details */}
            <div style={{ flex: '1 1 260px', minWidth: 0 }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', backgroundColor: 'rgba(15, 118, 110, 0.2)', border: '1px solid rgba(45, 212, 191, 0.35)', padding: '3px 10px', borderRadius: '6px', fontSize: '0.70rem', fontWeight: '700', letterSpacing: '0.05em', marginBottom: '8px', color: '#5eead4', maxWidth: '100%' }}>
                <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#2dd4bf', display: 'inline-block', flexShrink: 0 }}></span>
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {t('retailerDashboard.verifiedPharmacyBadge', 'WHO-GMP VERIFIED B2B RETAIL PHARMACY')}
                </span>
              </div>
              
              <h1 style={{ 
                color: '#ffffff', 
                fontSize: 'clamp(1.25rem, 2.5vw, 1.9rem)', 
                fontWeight: '900', 
                margin: '0 0 10px 0', 
                display: 'flex', 
                alignItems: 'center', 
                gap: '10px',
                letterSpacing: '-0.02em',
                lineHeight: 1.2,
                wordBreak: 'break-word'
              }}>
                <div style={{ width: '38px', height: '38px', borderRadius: '10px', backgroundColor: 'rgba(56, 189, 248, 0.15)', border: '1px solid rgba(56, 189, 248, 0.3)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Building2 size={20} color="#38bdf8" />
                </div>
                <span style={{ color: '#ffffff', minWidth: 0 }}>{shopName}</span>
              </h1>
              
              <div className="retailer-hero-chips" style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', color: '#cbd5e1', fontSize: '0.76rem' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', backgroundColor: 'rgba(255, 255, 255, 0.08)', padding: '4px 8px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.1)', maxWidth: '100%' }}>
                  <User size={12} color="#93c5fd" /> <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user?.name || 'Authorized Partner'}</span>
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', backgroundColor: 'rgba(255, 255, 255, 0.08)', padding: '4px 8px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.1)' }}>
                  <Phone size={12} color="#93c5fd" /> +91 {cleanMobile}
                </span>
                {user?.gstin ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', backgroundColor: 'rgba(56, 189, 248, 0.15)', color: '#bae6fd', padding: '4px 8px', borderRadius: '8px', fontWeight: '700', fontSize: '0.74rem', border: '1px solid rgba(56, 189, 248, 0.25)', maxWidth: '100%', wordBreak: 'break-all' }}>
                    GST: {user.gstin}
                  </span>
                ) : (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', backgroundColor: 'rgba(56, 189, 248, 0.15)', color: '#bae6fd', padding: '4px 8px', borderRadius: '8px', fontWeight: '700', fontSize: '0.74rem', border: '1px solid rgba(56, 189, 248, 0.25)' }}>
                    {t('retailerDashboard.gstExempted', 'GST: Exempted')}
                  </span>
                )}
                {(user?.pan || user?.panNumber) && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', backgroundColor: 'rgba(245, 158, 11, 0.16)', color: '#fde68a', padding: '4px 8px', borderRadius: '8px', fontWeight: '700', fontSize: '0.74rem', border: '1px solid rgba(245, 158, 11, 0.3)', maxWidth: '100%', wordBreak: 'break-all' }}>
                    PAN: {user.pan || user.panNumber}
                  </span>
                )}
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', backgroundColor: 'rgba(16, 185, 129, 0.15)', color: '#a7f3d0', padding: '4px 8px', borderRadius: '8px', fontWeight: '700', fontSize: '0.74rem', border: '1px solid rgba(16, 185, 129, 0.25)', maxWidth: '100%', wordBreak: 'break-all' }}>
                  DL 20B: {user?.drugLicense1 || user?.drugLicense || t('retailerDashboard.verified', 'Verified')}
                </span>
                {user?.drugLicense2 && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', backgroundColor: 'rgba(16, 185, 129, 0.15)', color: '#a7f3d0', padding: '4px 8px', borderRadius: '8px', fontWeight: '700', fontSize: '0.74rem', border: '1px solid rgba(16, 185, 129, 0.25)', maxWidth: '100%', wordBreak: 'break-all' }}>
                    DL 21B: {user.drugLicense2}
                  </span>
                )}
              </div>
            </div>

            {/* Quick Actions (Desktop & Mobile) */}
            <div className="retailer-hero-actions" style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
              <Link
                to="/quick-order"
                style={{
                  background: 'linear-gradient(135deg, #ea580c 0%, #f97316 100%)',
                  color: '#ffffff',
                  padding: '10px 18px',
                  borderRadius: '10px',
                  textDecoration: 'none',
                  fontWeight: '800',
                  fontSize: '0.84rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '7px',
                  border: '1px solid rgba(255, 255, 255, 0.18)',
                  boxShadow: '0 6px 18px rgba(234, 88, 12, 0.35)',
                  transition: 'transform 0.16s ease, box-shadow 0.16s ease',
                  whiteSpace: 'nowrap'
                }}
              >
                <Zap size={15} /> {t('retailerDashboard.quickOrderPad', 'Quick Order Pad')}
              </Link>

              <button
                onClick={handleShareStatement}
                style={{
                  backgroundColor: 'rgba(16, 185, 129, 0.14)',
                  color: '#ecfdf5',
                  border: '1px solid rgba(52, 211, 153, 0.35)',
                  padding: '10px 16px',
                  borderRadius: '10px',
                  cursor: 'pointer',
                  fontWeight: '700',
                  fontSize: '0.82rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '7px',
                  transition: 'transform 0.16s ease, background-color 0.16s ease',
                  whiteSpace: 'nowrap',
                  backdropFilter: 'blur(6px)'
                }}
                title={t('retailerDashboard.whatsAppStatementTitle', 'Send ledger statement to WhatsApp')}
              >
                <MessageCircle size={15} color="#34d399" /> {t('retailerDashboard.whatsAppStatement', 'WhatsApp Statement')}
              </button>
            </div>

          </div>
        </div>
      </section>

      {/* Main Workstation Workspace */}
      <main className="retailer-dashboard-main container" style={{ paddingTop: '20px', paddingBottom: '24px' }}>

        {/* 4 Financial & Operational Metric Cards */}
        {(loadingOrders || loadingLedger) && orders.length === 0 && (!ledger?.invoices || ledger.invoices.length === 0) ? (
          <SkeletonLoader variant="metrics" />
        ) : (
        <div className="dashboard-metrics-grid" style={{ marginBottom: '20px' }}>
          
          {/* Card 1: Outstanding Due Balance */}
          <div className="dashboard-kpi-card" style={{
            backgroundColor: 'var(--bg-card)',
            borderRadius: '16px',
            padding: '20px',
            border: '1px solid var(--border-light)',
            boxShadow: '0 4px 16px -2px rgba(0,0,0,0.04)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            transition: 'transform 0.2s ease, box-shadow 0.2s ease'
          }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    backgroundColor: outstandingBal > 0 ? '#fef2f2' : '#ecfdf5',
                    color: outstandingBal > 0 ? '#dc2626' : '#059669',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}>
                    <CreditCard size={18} />
                  </div>
                  <div>
                    <span style={{ fontSize: '0.74rem', fontWeight: '800', color: 'var(--text-light)', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block' }}>
                      {t('retailerDashboard.outstandingDues', 'Outstanding Dues')}
                    </span>
                    <span style={{
                      fontSize: '0.7rem',
                      fontWeight: '800',
                      padding: '2px 7px',
                      borderRadius: '10px',
                      backgroundColor: outstandingBal > 0 ? '#fef2f2' : '#ecfdf5',
                      color: outstandingBal > 0 ? '#dc2626' : '#059669',
                      display: 'inline-block',
                      marginTop: '2px'
                    }}>
                      {outstandingBal > 0 ? (overdueInvoices.length > 0 ? t('retailerDashboard.overdueCount', '{{count}} Overdue', { count: overdueInvoices.length }) : t('retailerDashboard.pendingStatus', 'Pending')) : t('retailerDashboard.cleanNoDues', 'Clean - No Dues')}
                    </span>
                  </div>
                </div>
              </div>

              <div style={{ fontSize: '1.75rem', fontWeight: '900', color: 'var(--text-dark)', marginBottom: '4px', letterSpacing: '-0.02em' }} className="tabular-nums">
                {formatINR(outstandingBal)}
              </div>
              <div style={{ fontSize: '0.74rem', color: overdueTotal > 0 ? '#b91c1c' : 'var(--text-medium)', fontWeight: '600' }}>
                {overdueTotal > 0 ? t('retailerDashboard.overdueAmount', 'Overdue > 21 days: {{amount}}', { amount: formatINR(overdueTotal) }) : t('retailerDashboard.creditTerms', 'Standard 21-day credit terms apply')}
              </div>
            </div>

            <div className="np-btn-group" style={{ marginTop: '12px', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              <button
                onClick={() => handleOpenPayment(outstandingBal)}
                disabled={outstandingBal <= 0}
                style={{
                  flex: '1 1 auto',
                  backgroundColor: outstandingBal > 0 ? '#0c3d6c' : 'var(--bg-surface-alt)',
                  color: outstandingBal > 0 ? '#ffffff' : 'var(--text-light)',
                  border: 'none',
                  padding: '8px 10px',
                  borderRadius: '8px',
                  fontSize: '0.78rem',
                  fontWeight: '700',
                  cursor: outstandingBal > 0 ? 'pointer' : 'default',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '5px',
                  whiteSpace: 'nowrap'
                }}
              >
                <CreditCard size={14} /> {t('retailerDashboard.payDues', 'Pay Dues')}
              </button>
              <Link
                to="/outstanding"
                style={{
                  flex: '0 1 auto',
                  padding: '8px 10px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-light)',
                  color: 'var(--text-medium)',
                  textDecoration: 'none',
                  fontSize: '0.78rem',
                  fontWeight: '700',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  whiteSpace: 'nowrap'
                }}
                title={t('retailerDashboard.viewFullLedger', 'View Full Ledger')}
              >
                {t('retailerDashboard.ledgerShort', 'Ledger')}
              </Link>
            </div>
          </div>

          {/* Card 2: Wholesale Credit Limit */}
          <div className="dashboard-kpi-card" style={{
            backgroundColor: 'var(--bg-card)',
            borderRadius: '16px',
            padding: '20px',
            border: '1px solid var(--border-light)',
            boxShadow: '0 4px 16px -2px rgba(0,0,0,0.04)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            transition: 'transform 0.2s ease, box-shadow 0.2s ease'
          }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '8px',
                    backgroundColor: 'var(--bg-surface-alt)',
                    border: '1px solid var(--border-light)',
                    color: 'var(--primary-blue)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}>
                    <ShieldCheck size={20} />
                  </div>
                  <div>
                    <span style={{ fontSize: '0.74rem', fontWeight: '800', color: 'var(--text-light)', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block' }}>
                      {t('retailerDashboard.availableCreditLine', 'Available Credit Line')}
                    </span>
                    <span style={{ fontSize: '0.7rem', fontWeight: '700', padding: '2px 7px', borderRadius: '6px', backgroundColor: 'var(--bg-surface-alt)', color: 'var(--primary-blue)', display: 'inline-block', marginTop: '2px', fontFamily: 'var(--font-family-mono)' }}>
                      {t('retailerDashboard.percentAvail', '{{pct}}% Avail', { pct: 100 - creditUsedPercent })}
                    </span>
                  </div>
                </div>
              </div>

              <div style={{ fontSize: '1.7rem', fontWeight: '800', color: 'var(--primary-blue)', marginBottom: '4px', letterSpacing: '-0.02em', fontFamily: 'var(--font-family-mono)' }} className="tabular-nums">
                {formatINR(availableCredit)}
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-light)' }}>
                {t('retailerDashboard.totalAllocatedLimit', 'Total Allocated Limit:')} {formatINR(creditLimit)}
              </div>
            </div>

            <div style={{ marginTop: '16px' }}>
              <div style={{ height: '7px', backgroundColor: 'var(--bg-surface-alt)', borderRadius: '4px', overflow: 'hidden' }}>
                <div style={{
                  height: '100%',
                  width: `${creditUsedPercent}%`,
                  backgroundColor: creditUsedPercent > 85 ? '#ef4444' : creditUsedPercent > 60 ? '#f59e0b' : '#10b981',
                  borderRadius: '4px',
                  transition: 'width 0.4s ease'
                }}></div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--text-light)', marginTop: '4px' }}>
                <span>{t('retailerDashboard.usedLabel', 'Used:')} {creditUsedPercent}%</span>
                <span>{t('retailerDashboard.maxLabel', 'Max:')} {formatINR(creditLimit)}</span>
              </div>
            </div>
          </div>

          {/* Card 3: Wholesale Orders Placed */}
          <div className="dashboard-kpi-card" style={{
            backgroundColor: 'var(--bg-card)',
            borderRadius: '16px',
            padding: '20px',
            border: '1px solid var(--border-light)',
            boxShadow: '0 4px 16px -2px rgba(0,0,0,0.04)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            transition: 'transform 0.2s ease, box-shadow 0.2s ease'
          }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    backgroundColor: '#f0fdfa',
                    color: '#0f766e',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}>
                    <Package size={20} />
                  </div>
                  <div>
                    <span style={{ fontSize: '0.74rem', fontWeight: '800', color: 'var(--text-light)', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block' }}>
                      {t('retailerDashboard.ordersPlaced', 'Orders Placed')}
                    </span>
                    <span style={{ fontSize: '0.7rem', fontWeight: '800', padding: '2px 7px', borderRadius: '6px', backgroundColor: '#f0fdfa', color: '#0f766e', display: 'inline-block', marginTop: '2px' }}>
                      {t('retailerDashboard.wholesaleBadge', 'Wholesale')}
                    </span>
                  </div>
                </div>
              </div>

              <div style={{ fontSize: '1.75rem', fontWeight: '900', color: 'var(--text-dark)', marginBottom: '4px', letterSpacing: '-0.02em' }} className="tabular-nums">
                {orders.length}
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-medium)' }}>
                {orders[0] ? `${t('retailerDashboard.latestLabel', 'Latest:')} ${orders[0].orderNumber}` : t('retailerDashboard.zeroActiveBalance', 'Zero active balance pending')}
              </div>
            </div>

            <div style={{ marginTop: '16px' }}>
              <button
                type="button"
                onClick={() => {
                  handleTabChange('orders');
                  setTimeout(() => {
                    ordersSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }, 60);
                }}
                style={{
                  width: '100%',
                  backgroundColor: 'var(--bg-surface-alt)',
                  border: '1px solid var(--border-light)',
                  padding: '8px 12px',
                  borderRadius: '8px',
                  fontSize: '0.8rem',
                  fontWeight: '700',
                  color: 'var(--primary-blue)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px'
                }}
              >
                <Package size={14} /> {t('retailerDashboard.viewOrderHistory', 'View Order History')}
              </button>
            </div>
          </div>

          {/* Card 4: Chemist Margins & Live Schemes */}
          <div className="dashboard-kpi-card" style={{
            backgroundColor: 'var(--bg-card)',
            borderRadius: '16px',
            padding: '20px',
            border: '1px solid var(--border-light)',
            boxShadow: '0 4px 16px -2px rgba(0,0,0,0.04)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            transition: 'transform 0.2s ease, box-shadow 0.2s ease'
          }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    backgroundColor: 'rgba(234, 88, 12, 0.14)',
                    color: '#ea580c',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}>
                    <Tag size={20} />
                  </div>
                  <div>
                    <span style={{ fontSize: '0.74rem', fontWeight: '800', color: 'var(--text-light)', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block' }}>
                      {t('retailerDashboard.bonusSchemes', 'Bonus Schemes')}
                    </span>
                    <span style={{ fontSize: '0.7rem', fontWeight: '800', padding: '2px 7px', borderRadius: '10px', backgroundColor: 'rgba(234, 88, 12, 0.14)', color: '#ea580c', display: 'inline-block', marginTop: '2px' }}>
                      {t('retailerDashboard.activeDeals', 'Active Deals')}
                    </span>
                  </div>
                </div>
              </div>

              <div style={{ fontSize: '1.75rem', fontWeight: '900', color: '#ea580c', marginBottom: '4px', letterSpacing: '-0.02em' }} className="tabular-nums">
                {schemes.length > 0 ? t('retailerDashboard.activeCount', '{{count}} Active', { count: schemes.length }) : t('retailerDashboard.livePtr', 'Live PTR')}
              </div>
              <div style={{ fontSize: '0.74rem', color: '#059669', fontWeight: '800' }}>
                {schemes.length > 0 ? t('retailerDashboard.liveSchemesDesc', 'Live Wholesale Schemes & Bonus Packs') : t('retailerDashboard.directPtrRates', 'Direct Manufacturer Wholesale Rates')}
              </div>
            </div>

            <div style={{ marginTop: '16px' }}>
              <button
                onClick={() => handleTabChange('schemes')}
                style={{
                  width: '100%',
                  backgroundColor: 'rgba(234, 88, 12, 0.12)',
                  border: '1px solid rgba(234, 88, 12, 0.35)',
                  padding: '8px 12px',
                  borderRadius: '8px',
                  fontSize: '0.8rem',
                  fontWeight: '700',
                  color: '#ea580c',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px'
                }}
              >
                <Tag size={14} /> {t('retailerDashboard.viewMarginSchemes', 'View Margin Schemes')}
              </button>
            </div>
          </div>

        </div>
        )}

        {/* Interactive 6-Month Order & Credit Analytics (Recharts) */}
        {(loadingOrders || loadingLedger) && orders.length === 0 && (!ledger?.invoices || ledger.invoices.length === 0) ? (
          <SkeletonLoader variant="analytics-panel" />
        ) : (
        <ErrorBoundary fallback={null}>
          <RetailerAnalyticsPanel orders={orders} ledger={ledger} />
        </ErrorBoundary>
        )}

        {/* Floating Segmented Pill Tab Switcher */}
        <div
          ref={ordersSectionRef}
          className="retailer-tabs-bar touch-scroll-row no-scrollbar"
          style={{
            display: 'flex',
            gap: '6px',
            backgroundColor: 'var(--bg-surface-alt, #f1f5f9)',
            padding: '5px',
            borderRadius: '14px',
            border: '1px solid var(--border-light, #e2e8f0)',
            marginBottom: '18px',
            overflowX: 'auto',
            WebkitOverflowScrolling: 'touch',
            width: 'fit-content',
            maxWidth: '100%'
          }}
        >
          <button
            onClick={() => handleTabChange('orders')}
            style={{
              position: 'relative',
              padding: '8px 14px',
              borderRadius: '10px',
              border: 'none',
              background: 'transparent',
              color: activeTab === 'orders' ? '#ffffff' : 'var(--text-medium, #64748b)',
              fontSize: '0.82rem',
              fontWeight: '700',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              whiteSpace: 'nowrap',
              flexShrink: 0,
              transition: 'color 0.18s ease'
            }}
          >
            {activeTab === 'orders' && (
              <m.span
                layoutId="retailer-active-tab-pill"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                style={{
                  position: 'absolute',
                  inset: 0,
                  borderRadius: '10px',
                  background: 'var(--primary-blue, #0c3d6c)',
                  boxShadow: '0 2px 8px rgba(12, 61, 108, 0.25)',
                  zIndex: 0
                }}
              />
            )}
            <Package size={15} style={{ position: 'relative', zIndex: 1 }} />
            <span style={{ position: 'relative', zIndex: 1 }}>{t('retailerDashboard.tabMyOrders', 'My Wholesale Orders')} ({orders.length})</span>
          </button>

          <button
            onClick={() => handleTabChange('invoices')}
            style={{
              position: 'relative',
              padding: '8px 14px',
              borderRadius: '10px',
              border: 'none',
              background: 'transparent',
              color: activeTab === 'invoices' ? '#ffffff' : 'var(--text-medium, #64748b)',
              fontSize: '0.82rem',
              fontWeight: '700',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              whiteSpace: 'nowrap',
              flexShrink: 0,
              transition: 'color 0.18s ease'
            }}
          >
            {activeTab === 'invoices' && (
              <m.span
                layoutId="retailer-active-tab-pill"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                style={{
                  position: 'absolute',
                  inset: 0,
                  borderRadius: '10px',
                  background: 'var(--primary-blue, #0c3d6c)',
                  boxShadow: '0 2px 8px rgba(12, 61, 108, 0.25)',
                  zIndex: 0
                }}
              />
            )}
            <FileText size={15} style={{ position: 'relative', zIndex: 1 }} />
            <span style={{ position: 'relative', zIndex: 1 }}>{t('retailerDashboard.tabInvoicesStatements', 'Invoices & Statements')} ({ledger?.invoices?.length || 0})</span>
          </button>

          <button
            onClick={() => handleTabChange('schemes')}
            style={{
              position: 'relative',
              padding: '8px 14px',
              borderRadius: '10px',
              border: 'none',
              background: 'transparent',
              color: activeTab === 'schemes' ? '#ffffff' : 'var(--text-medium, #64748b)',
              fontSize: '0.82rem',
              fontWeight: '700',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              whiteSpace: 'nowrap',
              flexShrink: 0,
              transition: 'color 0.18s ease'
            }}
          >
            {activeTab === 'schemes' && (
              <m.span
                layoutId="retailer-active-tab-pill"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                style={{
                  position: 'absolute',
                  inset: 0,
                  borderRadius: '10px',
                  background: '#ea580c',
                  boxShadow: '0 2px 8px rgba(234, 88, 12, 0.3)',
                  zIndex: 0
                }}
              />
            )}
            <Tag size={15} style={{ position: 'relative', zIndex: 1 }} />
            <span style={{ position: 'relative', zIndex: 1 }}>{t('retailerDashboard.tabHighMarginSchemes', 'High-Margin Schemes & PTR Rates')}</span>
          </button>
        </div>

        {/* TAB 1: Wholesale Orders & Live Tracking */}
        {activeTab === 'orders' && (
          <div>
            {/* Filter & Search Bar */}
            <div className="retailer-order-filter-bar" style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '10px',
              marginBottom: '14px',
              backgroundColor: 'var(--bg-card)',
              padding: '10px 12px',
              borderRadius: '12px',
              border: '1px solid var(--border-light)'
            }}>
              <div className="retailer-order-search-box" style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                flex: '1 1 220px',
                minWidth: 0,
                maxWidth: '420px',
                backgroundColor: 'var(--bg-surface-alt)',
                padding: '4px 12px',
                borderRadius: '10px',
                border: '1px solid var(--border-light)',
                height: '40px',
                boxSizing: 'border-box'
              }}>
                <Search size={15} color="#94a3b8" style={{ flexShrink: 0 }} />
                <input
                  type="text"
                  className="no-uppercase retailer-order-search-input"
                  data-no-uppercase="true"
                  placeholder={t('retailerDashboard.searchOrdersPlaceholder', 'Search order #, track ID, bilty, or medicine...')}
                  value={orderSearch}
                  onChange={(e) => setOrderSearch(e.target.value)}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    width: '100%',
                    minWidth: 0,
                    height: '100%',
                    minHeight: 0,
                    padding: 0,
                    outline: 'none',
                    fontSize: '0.86rem',
                    color: 'var(--text-dark)',
                    textTransform: 'none'
                  }}
                />
              </div>

              <div className="retailer-status-pills touch-scroll-row no-scrollbar" style={{ display: 'flex', alignItems: 'center', gap: '6px', maxWidth: '100%', overflowX: 'auto', paddingBottom: '2px' }}>
                <span style={{ fontSize: '0.76rem', color: 'var(--text-medium)', fontWeight: '700', flexShrink: 0 }}>{t('retailerDashboard.statusLabel', 'Status:')}</span>
                {['All', 'Booked', 'Confirmed', 'Dispatched', 'Delivered'].map((st) => (
                  <button
                    key={st}
                    onClick={() => setOrderStatusFilter(st)}
                    style={{
                      padding: '5px 11px',
                      borderRadius: '8px',
                      fontSize: '0.76rem',
                      fontWeight: '700',
                      border: '1px solid',
                      borderColor: orderStatusFilter === st ? 'var(--primary-blue)' : 'var(--border-light)',
                      backgroundColor: orderStatusFilter === st ? '#eff6ff' : 'var(--bg-card)',
                      color: orderStatusFilter === st ? 'var(--primary-blue)' : 'var(--text-medium)',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                      flexShrink: 0
                    }}
                  >
                    {t(`statuses.order.${st.toLowerCase()}`, st)}
                  </button>
                ))}
              </div>
            </div>

            {/* Orders List / Table */}
            {loadingOrders ? (
              <SkeletonLoader variant="table" rows={4} />
            ) : filteredOrders.length === 0 ? (
              <div className="retailer-empty-orders-card" style={{ 
                textAlign: 'center', 
                padding: '36px 18px', 
                backgroundColor: 'var(--bg-card)', 
                borderRadius: '16px', 
                border: '1px solid var(--border-light)',
                boxShadow: '0 4px 16px rgba(0,0,0,0.02)'
              }}>
                <div style={{ width: '70px', height: '70px', borderRadius: '50%', backgroundColor: 'var(--bg-surface-alt)', color: 'var(--primary-blue)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: '16px' }}>
                  <Package size={36} />
                </div>
                <h3 style={{ fontSize: '1.25rem', fontWeight: '800', color: 'var(--text-dark)', marginBottom: '8px' }}>
                  {orderSearch ? t('retailerDashboard.noMatchingOrders', 'No matching wholesale orders found') : t('retailerDashboard.welcomeShop', 'Welcome, {{shopName}}!', { shopName })}
                </h3>
                <p style={{ color: 'var(--text-medium)', fontSize: '0.9rem', maxWidth: '480px', margin: '0 auto 24px auto', lineHeight: '1.6' }}>
                  {orderSearch 
                    ? t('retailerDashboard.noOrdersMatchQuery', 'No orders match "{{query}}". Try clearing the search or checking other status filters.', { query: orderSearch })
                    : t('retailerDashboard.noOrdersYetDesc', 'You haven’t booked any wholesale orders yet. Your account is pre-approved for an allocated credit limit of ₹1,00,000. Book your first stock order now at direct PTR rates!')}
                </p>
                <div style={{ display: 'inline-flex', gap: '12px', flexWrap: 'wrap', justifyContent: 'center' }}>
                  <Link
                    to="/quick-order"
                    style={{
                      backgroundColor: '#ea580c',
                      color: '#ffffff',
                      padding: '11px 22px',
                      borderRadius: '10px',
                      textDecoration: 'none',
                      fontWeight: '800',
                      fontSize: '0.9rem',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px',
                      boxShadow: '0 4px 14px rgba(234, 88, 12, 0.3)'
                    }}
                  >
                    <Zap size={18} /> {t('retailerDashboard.bookFirstOrder', 'Book First Wholesale Order')}
                  </Link>
                  <button
                    onClick={() => handleTabChange('schemes')}
                    style={{
                      backgroundColor: 'var(--bg-surface-alt)',
                      color: 'var(--primary-blue)',
                      border: '1.5px solid var(--border-medium)',
                      padding: '11px 18px',
                      borderRadius: '10px',
                      cursor: 'pointer',
                      fontWeight: '700',
                      fontSize: '0.9rem',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px'
                    }}
                  >
                    <Tag size={18} color="#ea580c" /> {t('retailerDashboard.viewBonusSchemes', 'View 10+1 Schemes')}
                  </button>
                </div>
              </div>
            ) : (
              <div ref={ordersListRef} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {filteredOrders.map((order) => {
                  const statusColors = {
                    Booked: { bg: '#eff6ff', text: '#1d4ed8', border: '#bfdbfe' },
                    Confirmed: { bg: '#fef3c7', text: '#b45309', border: '#fde68a' },
                    Dispatched: { bg: '#f0fdf4', text: '#15803d', border: '#bbf7d0' },
                    Delivered: { bg: '#ecfdf5', text: '#047857', border: '#a7f3d0' },
                    Cancelled: { bg: '#fef2f2', text: '#b91c1c', border: '#fecaca' }
                  };
                  const st = statusColors[order.orderStatus] || statusColors.Booked;

                  return (
                    <div
                      key={order._id || order.orderNumber}
                      style={{
                        backgroundColor: 'var(--bg-card)',
                        borderRadius: '12px',
                        border: '1px solid var(--border-light)',
                        padding: '18px 20px',
                        boxShadow: '0 1px 4px rgba(0,0,0,0.02)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '12px'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <span style={{ fontSize: '1rem', fontWeight: '800', color: 'var(--primary-blue)' }}>
                              {order.orderNumber}
                            </span>
                            <span style={{
                              backgroundColor: st.bg,
                              color: st.text,
                              border: `1px solid ${st.border}`,
                              padding: '2px 8px',
                              borderRadius: '6px',
                              fontSize: '0.72rem',
                              fontWeight: '700'
                            }}>
                              {translateStatus(order.orderStatus || 'Booked')}
                            </span>
                            <span style={{
                              backgroundColor: order.paymentStatus === 'Paid' ? '#ecfdf5' : ['Pending Verification', 'In Clearing'].includes(order.paymentStatus) ? '#fef3c7' : '#fef2f2',
                              color: order.paymentStatus === 'Paid' ? '#0f766e' : ['Pending Verification', 'In Clearing'].includes(order.paymentStatus) ? '#b45309' : '#b91c1c',
                              padding: '2px 8px',
                              borderRadius: '6px',
                              fontSize: '0.72rem',
                              fontWeight: '700'
                            }}>
                              {t('retailerDashboard.paymentColon', 'Payment:')} {translatePaymentStatus(order.paymentStatus || 'Pending')}
                            </span>
                            {order.trackingId && (
                              <span style={{
                                backgroundColor: 'var(--bg-surface-alt)',
                                color: 'var(--primary-blue)',
                                border: '1px solid var(--border-light)',
                                padding: '2px 8px',
                                borderRadius: '6px',
                                fontSize: '0.71rem',
                                fontWeight: '700',
                                fontFamily: 'var(--font-family-mono)'
                              }}>
                                {t('retailerDashboard.trackIdLabel', 'Track ID:')} {order.trackingId}
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--text-light)', marginTop: '2px' }}>
                            {t('retailerDashboard.placedOn', 'Placed on')} {formatDateTime(order.createdAt)}
                          </div>
                          {order.dispatchDetails?.mode && (
                            <div style={{
                              marginTop: '6px',
                              display: 'inline-flex',
                              flexWrap: 'wrap',
                              alignItems: 'center',
                              gap: '8px',
                              padding: '5px 10px',
                              borderRadius: '8px',
                              backgroundColor: getDispatchModeMeta(order.dispatchDetails.mode)?.bg || '#eff6ff',
                              border: `1px solid ${getDispatchModeMeta(order.dispatchDetails.mode)?.border || '#bfdbfe'}`,
                              fontSize: '0.74rem',
                              color: 'var(--text-dark)'
                            }}>
                              <span style={{ fontWeight: '800', color: getDispatchModeMeta(order.dispatchDetails.mode)?.accent || '#0c3d6c', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                <Truck size={12} /> {getDispatchModeLabel(order.dispatchDetails.mode)}
                              </span>
                              {getDispatchDisplayFields(order.dispatchDetails).map((f) => (
                                <span key={f.label}>
                                  <span style={{ color: 'var(--text-medium)' }}>{f.label}:</span>{' '}
                                  <strong style={{ fontFamily: f.type === 'code' ? 'monospace' : 'inherit' }}>{f.value}</strong>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
                          <div style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: '0.75rem', color: 'var(--text-light)', fontWeight: '600' }}>{t('retailerDashboard.billAmountLabel', 'Bill Amount:')}</div>
                            <div style={{ fontSize: '1.3rem', fontWeight: '900', color: 'var(--text-dark)' }}>
                              {formatINR(order.grandTotal)}
                            </div>
                          </div>

                          <div className="np-btn-group" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              onClick={() => setTrackingOrder(order)}
                              style={{
                                backgroundColor: 'var(--bg-surface-alt)',
                                color: 'var(--primary-blue)',
                                border: '1px solid var(--border-medium)',
                                padding: '8px 12px',
                                borderRadius: '8px',
                                fontSize: '0.8rem',
                                fontWeight: '800',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px'
                              }}
                              title={t('retailerDashboard.trackLiveTitle', 'Open Animated Live Dispatch Tracker')}
                            >
                              <Truck size={14} /> {t('retailerDashboard.trackLiveBtn', 'Track Live')}
                            </button>

                            {reorderToCart && (
                              <button
                                onClick={() => {
                                  reorderToCart(order.items || []);
                                  navigate('/checkout');
                                }}
                                style={{
                                  backgroundColor: 'rgba(234, 88, 12, 0.12)',
                                  color: '#ea580c',
                                  border: '1px solid rgba(234, 88, 12, 0.35)',
                                  padding: '8px 12px',
                                  borderRadius: '8px',
                                  fontSize: '0.8rem',
                                  fontWeight: '800',
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px'
                                }}
                                title={t('retailerDashboard.reorderCartTitle', 'Load all items into Wholesale Cart & Checkout')}
                              >
                                <ShoppingBag size={14} /> {t('retailerDashboard.reorderCartBtn', 'Re-Order to Cart')}
                              </button>
                            )}

                            <button
                              onClick={() => openWholesaleInvoiceWindow({
                                invoiceNumber: order.orderNumber,
                                invoiceDate: order.createdAt,
                                shopName: order.shopName || shopName,
                                retailerMobile: order.retailerMobile || cleanMobile,
                                retailerEmail: order.retailerEmail || user?.email || '',
                                address: [order.deliveryAddress, order.city, order.pincode].filter(Boolean).join(', '),
                                gstin: order.gstin || user?.gstin || '',
                                drugLicense: user?.drugLicense1 || user?.drugLicense || '',
                                items: order.items || [],
                                taxableSubtotal: order.subTotal || 0,
                                totalGstAmount: order.gstAmount || 0,
                                grandTotal: order.grandTotal || 0,
                                paymentStatus: order.paymentStatus || 'Pending',
                                orderStatus: order.orderStatus || '',
                                cancelledBy: order.cancelledBy || '',
                                cancelledByName: order.cancelledByName || '',
                                cancelledAt: order.cancelledAt || '',
                                cancellationReason: order.cancellationReason || '',
                                trackingId: order.trackingId || '',
                                dispatchDetails: order.dispatchDetails || null
                              })}
                              style={{
                                backgroundColor: 'var(--bg-surface-alt)',
                                color: 'var(--primary-blue)',
                                border: '1px solid var(--border-medium)',
                                padding: '8px 12px',
                                borderRadius: '8px',
                                fontSize: '0.8rem',
                                fontWeight: '700',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px'
                              }}
                              title={t('retailerDashboard.billTitle', 'View / Download GST Tax Invoice (PDF)')}
                            >
                              <Printer size={14} /> {order.invoiceGenerated ? 'View Bill' : t('retailerDashboard.billBtn', 'Bill')}
                            </button>

                            <button
                              type="button"
                              onClick={() => downloadWholesaleInvoicePdf({
                                invoiceNumber: order.orderNumber,
                                invoiceDate: order.createdAt,
                                shopName: order.shopName || shopName,
                                retailerMobile: order.retailerMobile || cleanMobile,
                                retailerEmail: order.retailerEmail || user?.email || '',
                                address: [order.deliveryAddress, order.city, order.pincode].filter(Boolean).join(', '),
                                gstin: order.gstin || user?.gstin || '',
                                drugLicense: user?.drugLicense1 || user?.drugLicense || '',
                                items: order.items || [],
                                taxableSubtotal: order.subTotal || 0,
                                totalGstAmount: order.gstAmount || 0,
                                grandTotal: order.grandTotal || 0,
                                paymentStatus: order.paymentStatus || 'Pending',
                                orderStatus: order.orderStatus || '',
                                cancelledBy: order.cancelledBy || '',
                                cancelledByName: order.cancelledByName || '',
                                cancelledAt: order.cancelledAt || '',
                                cancellationReason: order.cancellationReason || ''
                              })}
                              style={{
                                backgroundColor: '#eff6ff',
                                color: '#1d4ed8',
                                border: '1px solid #bfdbfe',
                                padding: '8px 12px',
                                borderRadius: '8px',
                                fontSize: '0.8rem',
                                fontWeight: '700',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px'
                              }}
                              title="Download GST Tax Invoice as PDF"
                            >
                              <FileText size={14} /> PDF
                            </button>

                            <button
                              type="button"
                              onClick={() => downloadWholesaleInvoiceCsv({
                                ...order,
                                shopName: order.shopName || shopName,
                                retailerMobile: order.retailerMobile || cleanMobile,
                                gstin: order.gstin || user?.gstin || ''
                              })}
                              style={{
                                backgroundColor: '#f0f9ff',
                                color: '#0369a1',
                                border: '1px solid #bae6fd',
                                padding: '8px 12px',
                                borderRadius: '8px',
                                fontSize: '0.8rem',
                                fontWeight: '700',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px'
                              }}
                              title="Download Invoice as CSV / Excel"
                            >
                              <FileSpreadsheet size={14} /> CSV
                            </button>

                            {order.orderStatus === 'Booked' && (
                              <button
                                type="button"
                                onClick={() => {
                                  setCancelOrderTarget(order);
                                  setCancelReason('');
                                  setCancelError('');
                                }}
                                style={{
                                  backgroundColor: '#fef2f2',
                                  color: '#dc2626',
                                  border: '1px solid #fecaca',
                                  padding: '8px 12px',
                                  borderRadius: '8px',
                                  fontSize: '0.8rem',
                                  fontWeight: '700',
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px'
                                }}
                                title="Cancel this Booked order"
                              >
                                <XCircle size={14} /> Cancel
                              </button>
                            )}

                            <button
                              onClick={() => handleWhatsAppReorder(order)}
                              style={{
                                backgroundColor: 'rgba(16, 185, 129, 0.14)',
                                color: 'var(--accent-teal, #0f766e)',
                                border: '1px solid rgba(16, 185, 129, 0.35)',
                                padding: '8px 14px',
                                borderRadius: '8px',
                                fontSize: '0.82rem',
                                fontWeight: '700',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px'
                              }}
                              title={t('retailerDashboard.reorderWhatsAppTitle', 'Re-order these exact items via WhatsApp')}
                            >
                              <RepeatIcon size={14} /> {t('retailerDashboard.reorderBtn', 'Re-Order')}
                            </button>
                          </div>
                        </div>
                      </div>

                      {order.invoiceGenerated && (
                        <div style={{ marginTop: '8px', display: 'inline-flex', alignItems: 'center', gap: '6px', backgroundColor: '#f0fdf4', color: '#15803d', border: '1px solid #bbf7d0', borderRadius: '6px', padding: '4px 10px', fontSize: '0.75rem', fontWeight: '700' }}>
                          <BadgeCheck size={14} /> GST Invoice Generated — View / Download as PDF or CSV above
                        </div>
                      )}

                      {order.orderStatus === 'Cancelled' && (
                        <div style={{ marginTop: '8px', backgroundColor: '#fef2f2', color: '#b91c1c', border: '1px solid #fecaca', borderRadius: '8px', padding: '8px 12px', fontSize: '0.8rem' }}>
                          <strong>Cancelled by {order.cancelledBy || 'Admin'}</strong>
                          {order.cancellationReason ? (
                            <div style={{ marginTop: '2px', color: '#991b1b' }}>
                              <strong>Reason / Remark:</strong> {order.cancellationReason}
                            </div>
                          ) : null}
                        </div>
                      )}

                      <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '10px', marginTop: '8px' }}>
                        <div style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-medium)', marginBottom: '6px' }}>
                          {t('retailerDashboard.orderedItemsCount', 'Ordered Items ({{count}}):', { count: order.items?.length || 0 })}
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                          {(order.items || []).map((item, idx) => (
                            <div
                              key={idx}
                              style={{
                                backgroundColor: '#f8fafc',
                                border: '1px solid #e2e8f0',
                                padding: '4px 8px',
                                borderRadius: '6px',
                                fontSize: '0.75rem',
                                color: 'var(--text-dark)'
                              }}
                            >
                              <strong>{item.productName}</strong>
                              <span style={{ color: 'var(--text-light)', marginLeft: '4px' }}>
                                × {item.boxes} {t('retailerDashboard.boxUnit', { count: Number(item.boxes) || 1 }, item.boxes > 1 ? 'Boxes' : 'Box')} ({formatINR(item.itemTotal)})
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: Outstanding Invoices & Ledger Breakdown */}
        {activeTab === 'invoices' && (
          <div>
            {/* Action Bar */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
              marginBottom: '16px',
              backgroundColor: '#ffffff',
              padding: '16px',
              borderRadius: '12px',
              border: '1px solid #e2e8f0'
            }}>
              <div>
                <h3 style={{ fontSize: '1.05rem', fontWeight: '800', color: 'var(--text-dark)', margin: 0 }}>
                  Store Invoices & Settlement Ledger
                </h3>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-medium)', margin: '2px 0 0 0' }}>
                  Payments settle oldest unpaid bills in first-in-first-out (FIFO) accounting order.
                </p>
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  onClick={() => handleOpenPayment(outstandingBal)}
                  disabled={outstandingBal <= 0}
                  style={{
                    backgroundColor: 'var(--primary-blue)',
                    color: '#ffffff',
                    border: 'none',
                    padding: '8px 16px',
                    borderRadius: '8px',
                    fontWeight: '700',
                    fontSize: '0.85rem',
                    cursor: outstandingBal > 0 ? 'pointer' : 'default',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <CreditCard size={15} /> Settle Total Dues
                </button>
                <button
                  onClick={handleShareStatement}
                  style={{
                    backgroundColor: '#f1f5f9',
                    color: 'var(--text-dark)',
                    border: '1px solid #cbd5e1',
                    padding: '8px 14px',
                    borderRadius: '8px',
                    fontWeight: '600',
                    fontSize: '0.85rem',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <Share2 size={15} /> WhatsApp Statement
                </button>
              </div>
            </div>

            {/* Invoices List */}
            {loadingLedger ? (
              <SkeletonLoader variant="table" rows={4} />
            ) : !ledger?.invoices || ledger.invoices.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '50px 20px', backgroundColor: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0' }}>
                <FileText size={44} color="#94a3b8" style={{ marginBottom: '10px' }} />
                <h4 style={{ fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-dark)', margin: 0 }}>No Outstanding Invoices</h4>
                <p style={{ marginTop: '6px', color: 'var(--text-medium)', fontSize: '0.86rem' }}>
                  Your pharmacy account has zero pending bills. Your full credit line of {formatINR(creditLimit)} is 100% available.
                </p>
              </div>
            ) : (
              <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: 'var(--text-medium)', fontWeight: '700' }}>
                        <th style={{ padding: '12px 16px' }}>Invoice #</th>
                        <th style={{ padding: '12px 16px' }}>Date</th>
                        <th style={{ padding: '12px 16px' }}>Due Date</th>
                        <th style={{ padding: '12px 16px', textAlign: 'right' }}>Bill Total</th>
                        <th style={{ padding: '12px 16px', textAlign: 'right' }}>Paid Amount</th>
                        <th style={{ padding: '12px 16px', textAlign: 'right' }}>Balance Due</th>
                        <th style={{ padding: '12px 16px', textAlign: 'center' }}>Status</th>
                        <th style={{ padding: '12px 16px', textAlign: 'center' }}>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ledger.invoices.map((inv, idx) => {
                        const isOverdue = inv.balance > 0 && (inv.status === 'Overdue' || (inv.dueDate && new Date(inv.dueDate) < now));
                        const statusBadge = inv.balance === 0
                          ? { bg: '#ecfdf5', text: '#059669', label: 'Paid' }
                          : isOverdue
                          ? { bg: '#fef2f2', text: '#dc2626', label: 'Overdue' }
                          : { bg: '#f0fdfa', text: '#0f766e', label: inv.paidAmount > 0 ? 'Partial' : 'Pending' };

                        return (
                          <tr key={inv.invoiceNumber || idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '12px 16px', fontWeight: '700', color: 'var(--primary-blue)' }}>
                              {inv.invoiceNumber}
                            </td>
                            <td style={{ padding: '12px 16px', color: 'var(--text-medium)' }}>
                              {formatDate(inv.date)}
                            </td>
                            <td style={{ padding: '12px 16px', color: isOverdue ? '#dc2626' : 'var(--text-medium)', fontWeight: isOverdue ? '700' : '400' }}>
                              {inv.dueDate ? new Date(inv.dueDate).toLocaleDateString('en-IN') : '-'}
                            </td>
                            <td style={{ padding: '12px 16px', textAlign: 'right', fontWeight: '700' }}>
                              {formatINR(inv.amount)}
                            </td>
                            <td style={{ padding: '12px 16px', textAlign: 'right', color: '#059669', fontWeight: '600' }}>
                              {formatINR(inv.paidAmount || 0)}
                            </td>
                            <td style={{ padding: '12px 16px', textAlign: 'right', color: inv.balance > 0 ? '#b91c1c' : '#059669', fontWeight: '800' }}>
                              {formatINR(inv.balance)}
                            </td>
                            <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                              <span style={{
                                backgroundColor: statusBadge.bg,
                                color: statusBadge.text,
                                padding: '3px 8px',
                                borderRadius: '12px',
                                fontSize: '0.72rem',
                                fontWeight: '700'
                              }}>
                                {statusBadge.label}
                              </span>
                            </td>
                            <td style={{ padding: '12px 16px', textAlign: 'center' }}>
                              {inv.balance > 0 ? (
                                <button
                                  onClick={() => handleOpenPayment(inv.balance, inv.invoiceNumber)}
                                  style={{
                                    backgroundColor: '#eff6ff',
                                    color: 'var(--primary-blue)',
                                    border: '1px solid #bfdbfe',
                                    padding: '4px 10px',
                                    borderRadius: '6px',
                                    fontSize: '0.75rem',
                                    fontWeight: '700',
                                    cursor: 'pointer'
                                  }}
                                >
                                  Pay Bill
                                </button>
                              ) : (
                                <span style={{ color: '#10b981', fontSize: '0.75rem', fontWeight: '600' }}>
                                  ✓ Cleared
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Submitted Payments, UTR Verification & Cheque Clearing Status */}
            {Array.isArray(ledger?.payments) && ledger.payments.length > 0 && (
              <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '16px', marginTop: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
                  <div>
                    <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: '800', color: 'var(--primary-blue)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Clock size={16} /> Submitted Payments &amp; Cheque Clearing History
                    </h4>
                    <p style={{ margin: '2px 0 0', fontSize: '0.76rem', color: 'var(--text-medium)' }}>
                      Track UPI UTR verification, NEFT/RTGS receipts, and Cheque / PDC realization status.
                    </p>
                  </div>
                  {ledger.payments.some(isPaymentPending) && (
                    <span style={{ backgroundColor: '#fef3c7', color: '#b45309', border: '1px solid #fde68a', padding: '4px 10px', borderRadius: '14px', fontSize: '0.74rem', fontWeight: '800' }}>
                      {formatINR(ledger.payments.filter(isPaymentPending).reduce((s, p) => s + (p.amount || 0), 0))} Awaiting Bank Clearance
                    </span>
                  )}
                </div>

                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem', textAlign: 'left' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: 'var(--text-medium)' }}>
                        <th style={{ padding: '10px 12px' }}>Ref / Cheque #</th>
                        <th style={{ padding: '10px 12px' }}>Date</th>
                        <th style={{ padding: '10px 12px' }}>Mode</th>
                        <th style={{ padding: '10px 12px', textAlign: 'right' }}>Amount</th>
                        <th style={{ padding: '10px 12px', textAlign: 'center' }}>Status</th>
                        <th style={{ padding: '10px 12px' }}>Remarks / Proof</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ledger.payments.slice(0, 10).map((pmt, idx) => {
                        const stMeta = getPaymentStatusMeta(pmt.status);
                        return (
                          <tr key={pmt.paymentId || idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '10px 12px', fontFamily: 'monospace', fontWeight: '700', color: 'var(--primary-blue)' }}>
                              {pmt.transactionRef || pmt.paymentId}
                            </td>
                            <td style={{ padding: '10px 12px', color: 'var(--text-medium)' }}>
                              {formatDate(pmt.date)}
                            </td>
                            <td style={{ padding: '10px 12px', fontWeight: '600' }}>
                              {getMethodLabel(pmt.method)}{pmt.isPdc ? ' (PDC)' : ''}
                            </td>
                            <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: '800', color: pmt.status === 'Bounced' ? '#dc2626' : '#0f172a' }}>
                              {formatINR(pmt.amount)}
                            </td>
                            <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                              <span style={{ padding: '3px 8px', borderRadius: '12px', fontSize: '0.72rem', fontWeight: '800', backgroundColor: stMeta.bg, color: stMeta.color, border: `1px solid ${stMeta.border}`, whiteSpace: 'nowrap' }}>
                                {stMeta.label}
                              </span>
                            </td>
                            <td style={{ padding: '10px 12px', fontSize: '0.76rem', color: 'var(--text-medium)' }}>
                              <div>{pmt.rejectionReason ? `Rejected: ${pmt.rejectionReason}` : pmt.notes || '—'}</div>
                              {pmt.proofUrl && (
                                <a href={pmt.proofUrl} target="_blank" rel="noopener noreferrer" style={{ fontWeight: '700', color: '#2563eb', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                                  Proof <ExternalLink size={11} />
                                </a>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: High-Margin Schemes & Recommended Stocks */}
        {activeTab === 'schemes' && (
          <div>
            <div style={{ marginBottom: '16px' }}>
              <h3 style={{ fontSize: '1.05rem', fontWeight: '800', color: 'var(--text-dark)', margin: 0 }}>
                High-Margin Formulations & Active Bonus Schemes
              </h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-medium)', margin: '2px 0 0 0' }}>
                Exclusive chemist purchase rates (PTR) with guaranteed WHO-GMP manufacturing certificates.
              </p>
            </div>

            {loadingSchemes ? (
              <SkeletonLoader variant="product-grid" count={6} />
            ) : schemes.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '50px 20px', backgroundColor: '#ffffff', borderRadius: '14px', border: '1px solid #e2e8f0' }}>
                <Tag size={36} color="#94a3b8" style={{ marginBottom: '10px' }} />
                <h4 style={{ fontSize: '1.05rem', fontWeight: '800', color: 'var(--text-dark)', margin: 0 }}>No Active Schemes</h4>
                <p style={{ marginTop: '6px', color: 'var(--text-medium)', fontSize: '0.86rem' }}>
                  New batch schemes and bonus offers will be listed here as soon as published by wholesale desk.
                </p>
              </div>
            ) : (
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 240px), 1fr))',
                gap: '16px'
              }}>
                {schemes.map((p) => {
                const ptr = getEffectivePtr(p);
                const mrp = getEffectiveMrp(p);
                const marginPct = getMarginPercent(p);

                return (
                  <div
                    key={p._id}
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderRadius: '12px',
                      border: '1px solid var(--border-light)',
                      padding: '16px',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      boxShadow: '0 2px 8px rgba(0,0,0,0.02)'
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', gap: '6px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '0.72rem', color: 'var(--primary-blue)', fontWeight: '800', textTransform: 'uppercase' }}>
                          {cleanPharmaText(p.company || p.brand, 'DAXIA')}
                        </span>
                        {marginPct > 0 && (
                          <span style={{ backgroundColor: '#ecfdf5', color: '#047857', padding: '2px 6px', borderRadius: '4px', fontSize: '0.7rem', fontWeight: '800' }}>
                            {marginPct}% MARGIN
                          </span>
                        )}
                      </div>

                      <h4 style={{ fontSize: '0.94rem', fontWeight: '800', color: 'var(--text-dark)', margin: '0 0 4px 0', lineHeight: '1.3' }}>
                        {p.name}
                      </h4>
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-medium)', marginBottom: '8px' }}>
                        {cleanPharmaText(p.composition) || cleanPharmaText(p.form, 'Pharmaceutical formulation')}
                      </div>

                      {p.scheme && (
                        <div style={{ backgroundColor: 'rgba(234, 88, 12, 0.12)', color: '#ea580c', padding: '3px 8px', borderRadius: '4px', fontSize: '0.74rem', fontWeight: '800', display: 'inline-block', marginBottom: '8px' }}>
                          Scheme: {p.scheme}
                        </div>
                      )}
                    </div>

                    <div style={{ borderTop: '1px solid var(--border-light)', paddingTop: '10px', marginTop: '10px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '10px' }}>
                        <div>
                          <span style={{ fontSize: '0.7rem', color: 'var(--text-light)', display: 'block' }}>Wholesale PTR:</span>
                          <span style={{ fontSize: '1.25rem', fontWeight: '900', color: 'var(--primary-blue)' }}>
                            {formatINR(ptr)}
                          </span>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <span style={{ fontSize: '0.7rem', color: 'var(--text-light)', display: 'block' }}>Retail MRP:</span>
                          <span style={{ fontSize: '0.88rem', color: 'var(--text-medium)', textDecoration: 'line-through' }}>
                            {formatINR(mrp)}
                          </span>
                        </div>
                      </div>

                      <Link
                        to={`/quick-order?search=${encodeURIComponent(p.name)}`}
                        style={{
                          width: '100%',
                          backgroundColor: 'var(--primary-blue)',
                          color: '#ffffff',
                          textDecoration: 'none',
                          padding: '9px 12px',
                          borderRadius: '8px',
                          fontSize: '0.82rem',
                          fontWeight: '800',
                          textAlign: 'center',
                          display: 'block',
                          boxSizing: 'border-box'
                        }}
                      >
                        Book into Quick Order Pad
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
            )}
          </div>
        )}

      </main>

      {/* Payment Gateway Modal */}
      {isPaymentOpen && (
        <PaymentGatewayModal
          isOpen={isPaymentOpen}
          onClose={() => setIsPaymentOpen(false)}
          dueAmount={payAmount}
          invoiceNumber={payInvoiceNumber}
          retailerInfo={{
            shopName,
            retailerMobile: cleanMobile,
            gstin: user?.gstin || '',
          }}
          onPaymentSuccess={handlePaymentSuccess}
        />
      )}

      {/* Animated Live Order Tracking Modal */}
      {trackingOrder && (
        <OrderTrackingModal
          order={trackingOrder}
          isOpen={Boolean(trackingOrder)}
          onClose={() => setTrackingOrder(null)}
          fullDetailsUrl={`/order-confirmation/${encodeURIComponent(trackingOrder.orderNumber || trackingOrder._id)}`}
        />
      )}

      {/* Client Order Cancellation Reason Modal */}
      {cancelOrderTarget && (
        <div
          role="dialog"
          aria-modal="true"
          style={{
            position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(4px)', zIndex: 10090, display: 'flex',
            alignItems: 'center', justifyContent: 'center', padding: '16px'
          }}
        >
          <div className="card" style={{ maxWidth: '450px', width: '100%', padding: '22px', borderRadius: '14px' }}>
            <h3 style={{ margin: '0 0 6px', fontSize: '1.08rem', fontWeight: '800', color: '#b91c1c' }}>
              Cancel Order #{cancelOrderTarget.orderNumber}
            </h3>
            <p style={{ margin: '0 0 12px', fontSize: '0.84rem', color: 'var(--text-medium)' }}>
              Please specify your cancellation reason before cancelling. A confirmation email with this remark will be sent.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
              {['Ordered by mistake', 'Need to change items / qty', 'Delivery time too long', 'Duplicate order'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => { setCancelReason(preset); setCancelError(''); }}
                  style={{
                    fontSize: '0.74rem', padding: '4px 9px', borderRadius: '999px',
                    border: '1px solid #fecaca', backgroundColor: cancelReason === preset ? '#fee2e2' : '#fff',
                    color: '#991b1b', fontWeight: '700', cursor: 'pointer'
                  }}
                >
                  {preset}
                </button>
              ))}
            </div>
            <textarea
              rows={3}
              value={cancelReason}
              onChange={(e) => { setCancelReason(e.target.value); setCancelError(''); }}
              placeholder="Enter cancellation reason (required)..."
              style={{
                width: '100%', padding: '10px 12px', borderRadius: '8px',
                border: '1px solid #cbd5e1', fontSize: '0.88rem', boxSizing: 'border-box', marginBottom: '10px'
              }}
            />
            {cancelError && (
              <div style={{ fontSize: '0.8rem', color: '#dc2626', fontWeight: '700', marginBottom: '10px' }}>
                {cancelError}
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={cancellingOrder}
                onClick={() => { setCancelOrderTarget(null); setCancelReason(''); setCancelError(''); }}
              >
                Keep Order
              </button>
              <button
                type="button"
                className="btn btn-sm"
                disabled={cancellingOrder || !cancelReason.trim()}
                style={{ backgroundColor: '#dc2626', color: '#fff', fontWeight: '700', opacity: !cancelReason.trim() ? 0.6 : 1 }}
                onClick={handleConfirmClientCancel}
              >
                {cancellingOrder ? 'Cancelling...' : 'Confirm Cancel'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function RepeatIcon({ size = 16 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="17 1 21 5 17 9"></polyline>
      <path d="M3 11V9a4 4 0 0 1 4-4h14"></path>
      <polyline points="7 23 3 19 7 15"></polyline>
      <path d="M21 13v2a4 4 0 0 1-4 4H3"></path>
    </svg>
  );
}
