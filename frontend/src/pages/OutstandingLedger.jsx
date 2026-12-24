import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams, Link } from 'react-router-dom';
import SkeletonLoader from '../components/SkeletonLoader';
import { useLanguage } from '../context/LanguageContext';
import usePageSeo from '../hooks/usePageSeo';
import { useAuth } from '../context/AuthContext';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import {
  FileText,
  CreditCard,
  Download,
  Printer,
  Share2,
  Mail,
  Search,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Building2,
  Phone,
  Calendar,
  IndianRupee,
  RefreshCw,
  ArrowUpRight,
  TrendingUp,
  ShieldCheck,
  Percent,
  Check,
  ChevronDown,
  ChevronRight,
  Filter,
  User,
  Zap,
  Receipt,
  X,
  ExternalLink
} from 'lucide-react';
import PaymentGatewayModal from '../components/PaymentGatewayModal';
import { getPaymentStatusMeta, getMethodLabel, isPaymentCleared, isPaymentPending } from '../utils/paymentStatusBadge';

export default function OutstandingLedger({ user }) {
  usePageSeo({ title: 'Outstanding Ledger | Niyansh Pharma', path: '/ledger', noindex: true });
  const { t, formatCurrency, formatDate: intlFormatDate, formatDateTime } = useLanguage();
  const { token, user: authUser } = useAuth();
  const effectiveUser = user || authUser;
  const [searchParams, setSearchParams] = useSearchParams();

  // Mobile number query parameter or active logged in user
  const initialMobile =
    searchParams.get('mobile') ||
    effectiveUser?.phone ||
    effectiveUser?.mobile ||
    localStorage.getItem('niyansh_retailer_mobile') ||
    '';

  const [activeMobile, setActiveMobile] = useState(initialMobile);
  const [searchInput, setSearchInput] = useState(initialMobile);
  const [isSwitchAccountOpen, setIsSwitchAccountOpen] = useState(false);

  // Ledger state (real database records only)
  const [ledgerData, setLedgerData] = useState({
    retailerMobile: initialMobile,
    shopName: effectiveUser?.companyName || effectiveUser?.name || '',
    email: effectiveUser?.email || '',
    gstin: effectiveUser?.gstin || '',
    totalBilled: 0,
    totalPaid: 0,
    outstandingBalance: 0,
    creditLimit: 100000,
    invoices: [],
    payments: [],
  });
  const [isLoading, setIsLoading] = useState(Boolean(initialMobile));
  const [lastSyncTime, setLastSyncTime] = useState(new Date());

  // Filter & Search states
  const [invoiceFilter, setInvoiceFilter] = useState('All'); // 'All' | 'Pending' | 'Overdue' | 'Paid'
  const [invoiceSearchQuery, setInvoiceSearchQuery] = useState('');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState('All'); // 'All' | 'UPI' | 'Card' | 'NetBanking' | 'Cheque'

  // Payment Gateway Modal State
  const [isPayModalOpen, setIsPayModalOpen] = useState(false);
  const [payModalDueAmount, setPayModalDueAmount] = useState(0);
  const [payModalInvoiceNumber, setPayModalInvoiceNumber] = useState('');

  // View Receipt Modal State
  const [selectedReceipt, setSelectedReceipt] = useState(null);
  useBodyScrollLock(Boolean(selectedReceipt));

  // Notification Toast
  const [toastMessage, setToastMessage] = useState('');

  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(''), 3500);
  };

  // Helper to format INR currency
  const formatINR = (val) => formatCurrency(val);

  // Helper to format dates
  const formatDate = (dStr) => {
    if (!dStr) return '-';
    return intlFormatDate(dStr);
  };

  // Fetch ledger data from backend API
  const fetchLedger = async (mobile, silent = false) => {
    const cleanMobile = mobile.trim();
    if (!cleanMobile) return;

    if (!silent) setIsLoading(true);
    try {
      const response = await fetch(`/api/ledger/${cleanMobile}`, {
        headers: {
          'x-silent-request': 'true',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        }
      });
      const data = await response.json();

      if (response.ok && data.success && data.ledger) {
        setLedgerData(data.ledger);
        setLastSyncTime(new Date());
      } else {
        setLedgerData({
          retailerMobile: cleanMobile,
          shopName: effectiveUser?.companyName || effectiveUser?.name || `Retailer ${cleanMobile}`,
          email: effectiveUser?.email || '',
          gstin: effectiveUser?.gstin || '',
          totalBilled: 0,
          totalPaid: 0,
          outstandingBalance: 0,
          creditLimit: 100000,
          invoices: [],
          payments: [],
        });
        setLastSyncTime(new Date());
      }
    } catch (err) {
      console.error('Error loading live ledger:', err);
      if (!silent) {
        showToast(t('b2b.ledger.toastFetchError', 'Unable to fetch latest ledger from server. Please check connection.'));
      }
      setLastSyncTime(new Date());
    } finally {
      if (!silent) setIsLoading(false);
    }
  };

  // Load ledger on active mobile change + silent live auto-sync (every 12s & on focus)
  useEffect(() => {
    fetchLedger(activeMobile, false);
    localStorage.setItem('niyansh_retailer_mobile', activeMobile);

    const pollId = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        fetchLedger(activeMobile, true);
      }
    }, 12000);

    const handleVisibleSync = () => {
      if (document.visibilityState === 'visible') {
        fetchLedger(activeMobile, true);
      }
    };
    const handleFocusSync = () => fetchLedger(activeMobile, true);

    window.addEventListener('focus', handleFocusSync);
    document.addEventListener('visibilitychange', handleVisibleSync);
    return () => {
      clearInterval(pollId);
      window.removeEventListener('focus', handleFocusSync);
      document.removeEventListener('visibilitychange', handleVisibleSync);
    };
  }, [activeMobile]);

  // Handle Account Switching
  const handleSwitchAccount = (mobile) => {
    setActiveMobile(mobile);
    setSearchInput(mobile);
    setSearchParams({ mobile });
    setIsSwitchAccountOpen(false);
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchInput.trim().length >= 10) {
      handleSwitchAccount(searchInput.trim());
    } else {
      showToast(t('b2b.ledger.toastValidMobile', 'Please enter a valid 10-digit mobile number'));
    }
  };

  // Calculate Overdue Invoices
  const now = new Date();
  const overdueInvoices = useMemo(() => {
    return (ledgerData.invoices || []).filter((inv) => {
      if (inv.balance <= 0) return false;
      if (inv.status === 'Overdue') return true;
      if (inv.dueDate && new Date(inv.dueDate) < now) return true;
      return false;
    });
  }, [ledgerData.invoices]);

  const totalOverdueAmount = useMemo(() => {
    return overdueInvoices.reduce((sum, inv) => sum + (inv.balance || 0), 0);
  }, [overdueInvoices]);

  // Filtered Invoices
  const filteredInvoices = useMemo(() => {
    return (ledgerData.invoices || []).filter((inv) => {
      // Status Filter
      if (invoiceFilter === 'Pending' && (inv.status !== 'Pending' && inv.status !== 'Partial')) return false;
      if (invoiceFilter === 'Overdue') {
        const isInvOverdue = inv.status === 'Overdue' || (inv.dueDate && new Date(inv.dueDate) < now && inv.balance > 0);
        if (!isInvOverdue) return false;
      }
      if (invoiceFilter === 'Paid' && inv.status !== 'Paid') return false;

      // Search Filter
      if (invoiceSearchQuery) {
        const q = invoiceSearchQuery.toLowerCase();
        const numMatch = inv.invoiceNumber?.toLowerCase().includes(q);
        const amtMatch = inv.amount?.toString().includes(q);
        if (!numMatch && !amtMatch) return false;
      }

      return true;
    });
  }, [ledgerData.invoices, invoiceFilter, invoiceSearchQuery]);

  // Filtered Payments
  const filteredPayments = useMemo(() => {
    return (ledgerData.payments || []).filter((pmt) => {
      if (paymentMethodFilter === 'All') return true;
      if (paymentMethodFilter === 'NetBanking') {
        return ['netbanking', 'neft', 'rtgs', 'bank transfer'].includes((pmt.method || '').toLowerCase());
      }
      return pmt.method?.toLowerCase() === paymentMethodFilter.toLowerCase();
    });
  }, [ledgerData.payments, paymentMethodFilter]);

  // Pending / in-clearing amount banner summary
  const pendingClearanceTotal = useMemo(() => {
    return (ledgerData.payments || [])
      .filter(isPaymentPending)
      .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
  }, [ledgerData.payments]);

  // Open Payment Gateway for full balance or specific invoice
  const openPaymentModal = (amount, invNumber = '') => {
    setPayModalDueAmount(amount !== undefined ? amount : ledgerData.outstandingBalance);
    setPayModalInvoiceNumber(invNumber);
    setIsPayModalOpen(true);
  };

  // On payment completed / submitted callback
  const handlePaymentSuccess = (receipt, updatedLedger) => {
    const isCleared = receipt?.status === 'Cleared';
    if (updatedLedger) {
      setLedgerData(updatedLedger);
    } else {
      const payAmount = Number(receipt.amount) || 0;
      setLedgerData((prev) => {
        let newInvoices = prev.invoices || [];
        let newTotalPaid = prev.totalPaid || 0;
        let newOutstanding = prev.outstandingBalance || 0;

        if (isCleared) {
          let remaining = payAmount;
          newInvoices = newInvoices.map((inv) => {
            if (inv.balance > 0 && remaining > 0) {
              const unpaid = inv.balance;
              if (remaining >= unpaid) {
                remaining -= unpaid;
                return { ...inv, paidAmount: (inv.paidAmount || 0) + unpaid, balance: 0, status: 'Paid' };
              } else {
                const newBalance = inv.balance - remaining;
                const newPaid = (inv.paidAmount || 0) + remaining;
                remaining = 0;
                return { ...inv, paidAmount: newPaid, balance: newBalance, status: 'Partial' };
              }
            }
            return inv;
          });
          newTotalPaid += payAmount;
          newOutstanding = Math.max(0, newOutstanding - payAmount);
        }

        const newPayments = [
          {
            paymentId: receipt.paymentId,
            date: receipt.date || new Date().toISOString(),
            amount: payAmount,
            method: receipt.method,
            status: receipt.status || 'Pending Verification',
            transactionRef: receipt.transactionRef,
            bankName: receipt.bankName || '',
            chequeDate: receipt.chequeDate || null,
            isPdc: Boolean(receipt.isPdc),
            proofUrl: receipt.proofUrl || '',
            notes: receipt.invoiceNumber ? `Against ${receipt.invoiceNumber}` : 'Ledger submission',
          },
          ...(prev.payments || []),
        ];

        return {
          ...prev,
          totalPaid: newTotalPaid,
          outstandingBalance: newOutstanding,
          invoices: newInvoices,
          payments: newPayments,
        };
      });
    }

    showToast(
      isCleared
        ? `Payment of ${formatINR(receipt.amount)} cleared and reconciled!`
        : `${receipt.method === 'Cheque' ? 'Cheque' : 'Payment UTR'} (${formatINR(receipt.amount)}) submitted! Pending bank clearance.`
    );
    setLastSyncTime(new Date());
  };

  // WhatsApp Statement Dispatch
  const handleSendStatementWhatsApp = async () => {
    try {
      const res = await fetch('/api/ledger/send-statement', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ retailerMobile: ledgerData.retailerMobile }),
      });
      const data = await res.json();
      if (res.ok && data.whatsappUrl) {
        window.open(data.whatsappUrl, '_blank');
        showToast(t('b2b.ledger.toastWaFormatted', 'Statement formatted for WhatsApp dispatch'));
      } else {
        // Fallback WhatsApp message generator
        const statementText = `*STATEMENT OF ACCOUNT - NIYANSH PHARMA*
━━━━━━━━━━━━━━━━━━━━
*Retailer:* ${ledgerData.shopName}
*Mobile:* ${ledgerData.retailerMobile}${ledgerData.gstin ? `\n*GSTIN:* ${ledgerData.gstin}` : ''}
*Statement Date:* ${new Date().toLocaleDateString('en-IN')}

*ACCOUNT SUMMARY:*
• Total Invoiced: ${formatINR(ledgerData.totalBilled)}
• Total Paid: ${formatINR(ledgerData.totalPaid)}
• *Outstanding Balance: ${formatINR(ledgerData.outstandingBalance)}*
• Credit Limit: ${formatINR(ledgerData.creditLimit)}
• Available Credit: ${formatINR(Math.max(0, (ledgerData.creditLimit || 100000) - (ledgerData.outstandingBalance || 0)))}

*Pay Instantly via UPI:* 9909923130@kotak (NIYANSH PHARMA)
━━━━━━━━━━━━━━━━━━━━
_Niyansh Pharma Wholesale & Distribution • Rajkot_`;

        const waUrl = `https://api.whatsapp.com/send?phone=91${ledgerData.retailerMobile.replace(/\D/g, '')}&text=${encodeURIComponent(statementText)}`;
        window.open(waUrl, '_blank');
        showToast(t('b2b.ledger.toastWaOpened', 'Statement opened in WhatsApp'));
      }
    } catch (e) {
      console.error('WhatsApp send error:', e);
      showToast(t('b2b.ledger.toastWaOpening', 'Opening WhatsApp statement...'));
    }
  };

  // Email statement dispatch (via live responsive MJML backend mailer)
  const handleSendStatementEmail = async () => {
    try {
      const res = await fetch('/api/ledger/send-statement', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          retailerMobile: ledgerData.retailerMobile,
          email: ledgerData.email || '',
          channel: 'email',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.emailSent) {
        showToast(t('b2b.ledger.toastEmailSent', 'Statement email sent to {{email}}!', { email: data.recipientEmail || ledgerData.email }));
        return;
      }
      if (data?.emailError) {
        showToast(t('b2b.ledger.toastEmailError', 'Could not send email ({{err}})', { err: data.emailError }));
      }
    } catch (e) {
      console.warn('API email statement error:', e);
    }

    const subject = encodeURIComponent(`Statement of Account - ${ledgerData.shopName} [Niyansh Pharma]`);
    const body = encodeURIComponent(`Dear ${ledgerData.shopName},

Please find below your Statement of Account with Niyansh Pharma Wholesale Distribution as of ${new Date().toLocaleDateString('en-IN')}:

• Total Invoiced Purchases: ${formatINR(ledgerData.totalBilled)}
• Total Paid Amount: ${formatINR(ledgerData.totalPaid)}
• Outstanding Balance Due: ${formatINR(ledgerData.outstandingBalance)}
• Credit Limit: ${formatINR(ledgerData.creditLimit)}
• Available Credit Balance: ${formatINR(Math.max(0, (ledgerData.creditLimit || 100000) - (ledgerData.outstandingBalance || 0)))}

Wholesale Bank Details:
UPI ID: 9909923130@kotak (NIYANSH PHARMA - Kotak Mahindra Bank)

For billing queries, call +91 9316566894 or reply to this email.

Niyansh Pharma Wholesale & Distribution
Rajkot, Gujarat`);

    const mailto = `mailto:${ledgerData.email || 'info@niyanshpharma.com'}?subject=${subject}&body=${body}`;
    window.open(mailto, '_blank');
    showToast(t('b2b.ledger.toastEmailClientOpened', 'Email client opened with statement'));
  };

  // Download Statement CSV
  const handleDownloadCSV = () => {
    let csvContent = 'data:text/csv;charset=utf-8,';
    csvContent += 'NIYANSH PHARMA - RETAILER STATEMENT OF ACCOUNT\n';
    csvContent += `Retailer,${ledgerData.shopName}\n`;
    csvContent += `Mobile,${ledgerData.retailerMobile}\n`;
    csvContent += `GSTIN,${ledgerData.gstin || 'N/A'}\n`;
    csvContent += `Date,${new Date().toLocaleDateString('en-IN')}\n\n`;

    csvContent += 'FINANCIAL SUMMARY\n';
    csvContent += `Total Invoiced,${ledgerData.totalBilled}\n`;
    csvContent += `Total Paid,${ledgerData.totalPaid}\n`;
    csvContent += `Outstanding Balance,${ledgerData.outstandingBalance}\n`;
    csvContent += `Credit Limit,${ledgerData.creditLimit}\n\n`;

    csvContent += 'INVOICES BREAKDOWN\n';
    csvContent += 'Invoice No,Date,Due Date,Amount,Paid Amount,Balance,Status\n';
    (ledgerData.invoices || []).forEach((inv) => {
      csvContent += `${inv.invoiceNumber},${formatDate(inv.date)},${formatDate(inv.dueDate)},${inv.amount},${inv.paidAmount || 0},${inv.balance},${inv.status}\n`;
    });

    csvContent += '\nPAYMENT TRANSACTIONS HISTORY\n';
    csvContent += 'Payment ID,Date,Amount,Method,Reference / UTR,Notes\n';
    (ledgerData.payments || []).forEach((pmt) => {
      csvContent += `${pmt.paymentId},${formatDate(pmt.date)},${pmt.amount},${pmt.method},${pmt.transactionRef || '-'},"${pmt.notes || ''}"\n`;
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Statement_${ledgerData.shopName.replace(/\s+/g, '_')}_${ledgerData.retailerMobile}_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(t('b2b.ledger.toastCsvDownloaded', 'Statement CSV downloaded successfully'));
  };

  // Print Statement A4
  const handlePrintStatement = () => {
    window.print();
  };

  // Credit Utilization Percentage
  const creditLimitVal = ledgerData.creditLimit || 100000;
  const availableCredit = Math.max(0, creditLimitVal - (ledgerData.outstandingBalance || 0));
  const creditUtilizationPercent = Math.min(100, Math.round(((ledgerData.outstandingBalance || 0) / creditLimitVal) * 100));

  return (
    <div style={{ backgroundColor: 'var(--bg-main)', minHeight: '100vh', padding: '16px 0 60px' }}>
      {/* Print Specific CSS */}
      <style>{`
        @media print {
          body { background-color: #ffffff !important; }
          header, footer, .no-print, nav, .news-ticker { display: none !important; }
          .printable-ledger { box-shadow: none !important; border: none !important; padding: 0 !important; width: 100% !important; max-width: 100% !important; }
          .page-break { page-break-before: always; }
        }
      `}</style>

      {/* Toast Notification Popup */}
      {toastMessage && (
        <div
          style={{
            position: 'fixed',
            bottom: '24px',
            right: '24px',
            zIndex: 1300,
            backgroundColor: '#0c3d6c',
            color: '#ffffff',
            padding: '14px 20px',
            borderRadius: '10px',
            boxShadow: '0 10px 25px rgba(0,0,0,0.2)',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            fontSize: '0.9rem',
            fontWeight: 600,
            animation: 'fadeIn 0.3s ease'
          }}
        >
          <Check size={16} color="#2dd4bf" />
          <span>{toastMessage}</span>
        </div>
      )}

      <div className="container printable-ledger">
        {/* Page Top Breadcrumb & Actions */}
        <div
          className="no-print"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            marginBottom: '24px'
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', color: '#64748b', marginBottom: '4px' }}>
              <Link to="/" style={{ color: '#0c3d6c', fontWeight: 600 }}>{t('nav.home', 'Home')}</Link>
              <span>/</span>
              <span style={{ color: '#0f172a', fontWeight: 700 }}>{t('ledger.title', 'Retailer Ledger & Statement of Account')}</span>
            </div>
            <h1 className="np-title-inline-badges" style={{ margin: 0, fontSize: '1.8rem', color: '#0c3d6c', display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span>{t('ledger.title', 'Retailer Outstanding Ledger')}</span>
              <span style={{ fontSize: '0.78rem', backgroundColor: '#f0fdfa', color: '#0f766e', border: '1px solid #99f6e4', padding: '3px 10px', borderRadius: '6px', fontWeight: 700 }}>
                {t('ledger.liveChemistPortal', 'Live Chemist Portal')}
              </span>
            </h1>
          </div>

          {/* Live Auto-Sync Status Pill */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 12px',
                backgroundColor: '#f0fdf4',
                border: '1px solid #bbf7d0',
                borderRadius: '999px',
                fontWeight: 700,
                fontSize: '0.78rem',
                color: '#15803d',
              }}
            >
              <span style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: '#16a34a' }} />
              {t('ledger.liveAutoSync', 'Live Auto-Sync')}
            </span>
          </div>
        </div>

        {/* Account Switcher Drawer / Search Box */}
        {isSwitchAccountOpen && (
          <div
            className="no-print animate-fade-in card"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderRadius: '14px',
              padding: '20px',
              marginBottom: '24px',
              border: '1px solid #cbd5e1',
              boxShadow: '0 10px 25px -5px rgba(0,0,0,0.08)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
              <div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#0c3d6c' }}>
                {t('ledger.lookupTitle', 'Lookup Retailer Account or Select Demo Wholesale Account')}
              </div>
              <button
                onClick={() => setIsSwitchAccountOpen(false)}
                style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#64748b' }}
              >
                <X size={18} />
              </button>
            </div>

            {/* 10-Digit Mobile Search Form */}
            <form onSubmit={handleSearchSubmit} style={{ display: 'flex', gap: '10px', marginBottom: '4px', flexWrap: 'wrap' }}>
              <div style={{ position: 'relative', flex: '1 1 240px' }}>
                <Search size={18} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  type="tel"
                  maxLength={10}
                  placeholder={t('ledger.enterMobilePlaceholder', 'Enter your 10-digit Registered Chemist Mobile Number')}
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  style={{
                    width: '100%',
                    padding: '10px 12px 10px 38px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-medium, #cbd5e1)',
                    backgroundColor: 'var(--bg-input, #ffffff)',
                    color: 'var(--text-dark)',
                    fontSize: '0.92rem',
                    fontWeight: 600
                  }}
                />
              </div>
              <button
                type="submit"
                style={{
                  padding: '10px 20px',
                  backgroundColor: '#0c3d6c',
                  color: '#ffffff',
                  fontWeight: 700,
                  borderRadius: '8px',
                  border: 'none',
                  cursor: 'pointer'
                }}
              >
                {t('ledger.fetchStatement', 'Fetch Statement')}
              </button>
            </form>
          </div>
        )}

        {/* Retailer Profile Header Card */}
        <div
          className="card"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderRadius: '16px',
            padding: '24px',
            marginBottom: '24px',
            border: '1px solid #e2e8f0',
            boxShadow: '0 4px 20px rgba(0,0,0,0.03)',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '20px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div
              style={{
                width: '60px',
                height: '60px',
                borderRadius: '14px',
                backgroundColor: '#eff6ff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#0c3d6c'
              }}
            >
              <Building2 size={32} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h2 style={{ margin: 0, fontSize: '1.4rem', color: '#0c3d6c', fontWeight: 800 }}>
                  {ledgerData.shopName}
                </h2>
                <span
                  style={{
                    backgroundColor: '#dcfce7',
                    color: '#15803d',
                    padding: '2px 8px',
                    borderRadius: '12px',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    border: '1px solid #bbf7d0'
                  }}
                >
                  {t('ledger.verifiedWholesaleAccount', 'Verified Wholesale Account')}
                </span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', marginTop: '6px', fontSize: '0.85rem', color: '#64748b' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <Phone size={14} color="#0c3d6c" /> {ledgerData.retailerMobile}
                </span>
                {ledgerData.email && (
                  <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Mail size={14} color="#0c3d6c" /> {ledgerData.email}
                  </span>
                )}
                {ledgerData.gstin && (
                  <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <ShieldCheck size={14} color="#0c3d6c" /> GSTIN: <strong style={{ color: '#334155' }}>{ledgerData.gstin}</strong>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{ textAlign: 'right', fontSize: '0.78rem', color: '#64748b' }}>
              <div>{t('ledger.statementAsOf', 'Statement as of:')}</div>
              <strong style={{ color: '#0f172a' }}>{formatDateTime(lastSyncTime)}</strong>
            </div>
          </div>
        </div>

        {/* Overdue Alert Banner (If Any Overdue Dues Exist) */}
        {overdueInvoices.length > 0 && (
          <div
            className="animate-fade-in"
            style={{
              backgroundColor: '#fef2f2',
              border: '1px solid #fca5a5',
              borderRadius: '14px',
              padding: '18px 24px',
              marginBottom: '24px',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '16px',
              boxShadow: '0 4px 12px rgba(239, 68, 68, 0.08)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div
                style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '50%',
                  backgroundColor: '#fee2e2',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}
              >
                <AlertTriangle size={24} color="#dc2626" />
              </div>
              <div>
                <div style={{ fontWeight: 800, color: '#991b1b', fontSize: '1rem' }}>
                  {t('ledger.overdueAlertTitle', 'OVERDUE INVOICE ALERT:')} {overdueInvoices.length} Invoice(s) Overdue ({formatINR(totalOverdueAmount)})
                </div>
                <p style={{ margin: '2px 0 0', fontSize: '0.84rem', color: '#b91c1c' }}>
                  {t('ledger.overdueAlertDesc', 'Overdue invoices may lead to dispatch hold on new wholesale orders. Kindly clear dues immediately.')}
                </p>
              </div>
            </div>

            <button
              onClick={() => openPaymentModal(totalOverdueAmount, overdueInvoices[0]?.invoiceNumber || '')}
              style={{
                padding: '10px 20px',
                borderRadius: '8px',
                backgroundColor: '#dc2626',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '0.88rem',
                border: 'none',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: '0 4px 10px rgba(220, 38, 38, 0.3)'
              }}
            >
              <Zap size={16} /> {t('ledger.payOverdueBalance', 'Pay Overdue Balance')} ({formatINR(totalOverdueAmount)})
            </button>
          </div>
        )}

        {/* 4 Key Financial Metrics Cards */}
        {isLoading && (!ledgerData?.invoices || ledgerData.invoices.length === 0) ? (
          <SkeletonLoader variant="metrics" />
        ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))',
            gap: '16px',
            marginBottom: '24px'
          }}
        >
          {/* CARD 1: Outstanding Balance */}
          <div
            className="card"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderRadius: '14px',
              padding: '20px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 4px 15px rgba(0,0,0,0.02)',
              position: 'relative',
              overflow: 'hidden'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase', color: '#64748b' }}>
                {t('ledger.outstandingBalance', 'Outstanding Balance')}
              </span>
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: '12px',
                  backgroundColor: ledgerData.outstandingBalance > 0 ? (overdueInvoices.length > 0 ? '#fee2e2' : '#fef3c7') : '#dcfce7',
                  color: ledgerData.outstandingBalance > 0 ? (overdueInvoices.length > 0 ? '#dc2626' : '#d97706') : '#15803d'
                }}
              >
                {ledgerData.outstandingBalance > 0 ? (overdueInvoices.length > 0 ? t('ledger.actionRequired', 'Action Required') : t('ledger.paymentDue', 'Payment Due')) : t('ledger.allClear', 'All Clear')}
              </span>
            </div>
            <div style={{ fontSize: '1.8rem', fontWeight: 800, color: ledgerData.outstandingBalance > 0 ? '#0c3d6c' : '#16a34a', margin: '4px 0' }}>
              {formatINR(ledgerData.outstandingBalance)}
            </div>
            <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
              {t('ledger.netUnpaidDesc', 'Net unpaid balance across all wholesale orders')}
            </div>
          </div>

          {/* CARD 2: Total Invoiced / Billed */}
          <div
            className="card"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderRadius: '14px',
              padding: '20px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 4px 15px rgba(0,0,0,0.02)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase', color: '#64748b' }}>
                {t('ledger.totalInvoicedBilled', 'Total Invoiced / Billed')}
              </span>
              <FileText size={18} color="#0c3d6c" />
            </div>
            <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#0c3d6c', margin: '4px 0' }}>
              {formatINR(ledgerData.totalBilled)}
            </div>
            <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
              {t('ledger.cumulativePurchases', 'Cumulative wholesale purchases ({{count}} Invoices)', { count: (ledgerData.invoices || []).length })}
            </div>
          </div>

          {/* CARD 3: Total Paid */}
          <div
            className="card"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderRadius: '14px',
              padding: '20px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 4px 15px rgba(0,0,0,0.02)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase', color: '#64748b' }}>
                {t('ledger.totalPaidAmount', 'Total Paid Amount')}
              </span>
              <CheckCircle2 size={18} color="#16a34a" />
            </div>
            <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#16a34a', margin: '4px 0' }}>
              {formatINR(ledgerData.totalPaid)}
            </div>
            <div style={{ fontSize: '0.78rem', color: '#64748b' }}>
              {t('ledger.totalReconciledPayments', 'Total reconciled payments ({{count}} Transactions)', { count: (ledgerData.payments || []).length })}
            </div>
          </div>

          {/* CARD 4: Credit Limit & Utilization */}
          <div
            className="card"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderRadius: '14px',
              padding: '20px',
              border: '1px solid #e2e8f0',
              boxShadow: '0 4px 15px rgba(0,0,0,0.02)'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase', color: '#64748b' }}>
                {t('ledger.creditLimit', 'Credit Limit')}
              </span>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0c3d6c' }}>
                {formatINR(creditLimitVal)}
              </span>
            </div>
            <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0c3d6c', margin: '2px 0' }}>
              {formatINR(availableCredit)}
            </div>
            <div style={{ fontSize: '0.75rem', color: '#64748b', marginBottom: '8px' }}>
              {t('ledger.availableCreditRemaining', 'Available Credit Remaining ({{pct}}%)', { pct: 100 - creditUtilizationPercent })}
            </div>

            {/* Credit Utilization Bar */}
            <div style={{ width: '100%', height: '6px', backgroundColor: '#e2e8f0', borderRadius: '3px', overflow: 'hidden' }}>
              <div
                style={{
                  width: `${creditUtilizationPercent}%`,
                  height: '100%',
                  backgroundColor: creditUtilizationPercent > 80 ? '#ef4444' : creditUtilizationPercent > 50 ? '#f59e0b' : '#10b981',
                  borderRadius: '3px',
                  transition: 'width 0.5s ease'
                }}
              />
            </div>
          </div>
        </div>
        )}

        {/* Quick Action Bar */}
        <div
          className="no-print card"
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '14px',
            padding: '16px 20px',
            marginBottom: '28px',
            border: '1px solid #cbd5e1',
            boxShadow: '0 4px 14px rgba(0,0,0,0.03)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontWeight: 700, fontSize: '0.9rem', color: '#0c3d6c' }}>{t('ledger.quickActionsLabel', 'Quick Ledger Actions:')}</span>
          </div>

          <div className="np-btn-group" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px' }}>
            {/* Pay Outstanding Button */}
            <button
              onClick={() => openPaymentModal(ledgerData.outstandingBalance, '')}
              disabled={ledgerData.outstandingBalance <= 0}
              style={{
                padding: '10px 18px',
                borderRadius: '8px',
                backgroundColor: ledgerData.outstandingBalance > 0 ? '#0c3d6c' : '#94a3b8',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '0.88rem',
                border: 'none',
                cursor: ledgerData.outstandingBalance > 0 ? 'pointer' : 'not-allowed',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: ledgerData.outstandingBalance > 0 ? '0 4px 12px rgba(12, 61, 108, 0.25)' : 'none'
              }}
            >
              <CreditCard size={16} /> {t('ledger.payOutstandingBtn', 'Pay Outstanding ({{amount}})', { amount: formatINR(ledgerData.outstandingBalance) })}
            </button>

            {/* WhatsApp Statement */}
            <button
              onClick={handleSendStatementWhatsApp}
              style={{
                padding: '10px 14px',
                borderRadius: '8px',
                backgroundColor: '#25D366',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '0.85rem',
                border: 'none',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                boxShadow: '0 4px 10px rgba(37, 211, 102, 0.2)'
              }}
            >
              <Share2 size={15} /> {t('ledger.sendWhatsAppStatement', 'Send WhatsApp Statement')}
            </button>

            {/* Email Statement */}
            <button
              onClick={handleSendStatementEmail}
              style={{
                padding: '10px 14px',
                borderRadius: '8px',
                backgroundColor: '#ffffff',
                border: '1px solid #cbd5e1',
                color: '#334155',
                fontWeight: 600,
                fontSize: '0.85rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <Mail size={15} /> {t('ledger.emailBtn', 'Email')}
            </button>

            {/* Download CSV */}
            <button
              onClick={handleDownloadCSV}
              style={{
                padding: '10px 14px',
                borderRadius: '8px',
                backgroundColor: '#ffffff',
                border: '1px solid #cbd5e1',
                color: '#334155',
                fontWeight: 600,
                fontSize: '0.85rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <Download size={15} /> {t('ledger.downloadCsvBtn', 'Download CSV')}
            </button>

            {/* Print Statement */}
            <button
              onClick={handlePrintStatement}
              style={{
                padding: '10px 14px',
                borderRadius: '8px',
                backgroundColor: '#ffffff',
                border: '1px solid #cbd5e1',
                color: '#334155',
                fontWeight: 600,
                fontSize: '0.85rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <Printer size={15} /> {t('ledger.printA4Btn', 'Print A4')}
            </button>
          </div>
        </div>

        {/* SECTION 1: INVOICES BREAKDOWN TABLE */}
        <div
          className="card"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderRadius: '16px',
            padding: '24px',
            marginBottom: '32px',
            border: '1px solid #e2e8f0',
            boxShadow: '0 4px 20px rgba(0,0,0,0.03)'
          }}
        >
          {/* Table Header Controls */}
          <div
            className="no-print"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '16px',
              marginBottom: '20px'
            }}
          >
            <div>
              <h3 style={{ margin: 0, fontSize: '1.25rem', color: '#0c3d6c', fontWeight: 800 }}>
                {t('ledger.wholesaleInvoicesTitle', 'Wholesale Invoices Breakdown')}
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: '0.82rem', color: '#64748b' }}>
                {t('ledger.wholesaleInvoicesSubtitle', 'Itemized invoice records, due dates, paid balances, and settlement actions.')}
              </p>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px' }}>
              {/* Filter Tabs */}
              <div style={{ display: 'flex', backgroundColor: '#f1f5f9', padding: '4px', borderRadius: '8px' }}>
                {['All', 'Pending', 'Overdue', 'Paid'].map((tab) => {
                  const isSelected = invoiceFilter === tab;
                  return (
                    <button
                      key={tab}
                      onClick={() => setInvoiceFilter(tab)}
                      style={{
                        padding: '6px 12px',
                        borderRadius: '6px',
                        border: 'none',
                        fontSize: '0.8rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        backgroundColor: isSelected ? '#ffffff' : 'transparent',
                        color: isSelected ? '#0c3d6c' : '#64748b',
                        boxShadow: isSelected ? '0 2px 6px rgba(0,0,0,0.06)' : 'none'
                      }}
                    >
                      {t(`statuses.payment.${tab.toLowerCase()}`, tab)}
                    </button>
                  );
                })}
              </div>

              {/* Search Box */}
              <div style={{ position: 'relative' }}>
                <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  type="text"
                  placeholder={t('ledger.searchInvoicePlaceholder', 'Search Invoice No...')}
                  value={invoiceSearchQuery}
                  onChange={(e) => setInvoiceSearchQuery(e.target.value)}
                  style={{
                    padding: '7px 10px 7px 30px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.82rem'
                  }}
                />
              </div>
            </div>
          </div>

          {/* Invoices Data Table */}
          <div className="table-responsive ledger-desktop-table" style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
              <thead>
                <tr style={{ backgroundColor: 'var(--bg-surface-elevated)', borderBottom: '2px solid var(--border-light)', color: '#475569' }}>
                  <th style={{ padding: '12px 14px', fontWeight: 700, verticalAlign: 'middle' }}>{t('ledger.colInvoiceNo', 'Invoice No')}</th>
                  <th style={{ padding: '12px 14px', fontWeight: 700, verticalAlign: 'middle' }}>{t('ledger.colInvoiceDate', 'Invoice Date')}</th>
                  <th style={{ padding: '12px 14px', fontWeight: 700, verticalAlign: 'middle' }}>{t('ledger.colDueDate', 'Due Date')}</th>
                  <th style={{ padding: '12px 14px', fontWeight: 700, textAlign: 'right', verticalAlign: 'middle' }}>{t('ledger.colTotalAmount', 'Total Amount')}</th>
                  <th style={{ padding: '12px 14px', fontWeight: 700, textAlign: 'right', verticalAlign: 'middle' }}>{t('ledger.colPaidAmount', 'Paid Amount')}</th>
                  <th style={{ padding: '12px 14px', fontWeight: 700, textAlign: 'right', verticalAlign: 'middle' }}>{t('ledger.colBalanceDue', 'Balance Due')}</th>
                  <th style={{ padding: '12px 14px', fontWeight: 700, textAlign: 'center', verticalAlign: 'middle' }}>{t('ledger.colStatus', 'Status')}</th>
                  <th className="no-print" style={{ padding: '12px 14px', fontWeight: 700, textAlign: 'center', verticalAlign: 'middle' }}>{t('ledger.colAction', 'Action')}</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr>
                    <td colSpan="8" style={{ padding: '16px' }}>
                      <SkeletonLoader variant="table" rows={4} />
                    </td>
                  </tr>
                ) : filteredInvoices.length > 0 ? (
                  filteredInvoices.map((inv, idx) => {
                    const isOverdue = inv.status === 'Overdue' || (inv.dueDate && new Date(inv.dueDate) < now && inv.balance > 0);
                    return (
                      <tr
                        key={inv.invoiceNumber || idx}
                        style={{
                          borderBottom: '1px solid #f1f5f9',
                          backgroundColor: idx % 2 === 0 ? '#ffffff' : '#fafafa'
                        }}
                      >
                        <td style={{ padding: '12px 14px', fontWeight: 700, color: '#0c3d6c', fontFamily: 'monospace', verticalAlign: 'middle' }}>
                          {inv.invoiceNumber}
                        </td>
                        <td style={{ padding: '12px 14px', color: '#64748b', verticalAlign: 'middle' }}>
                          {formatDate(inv.date)}
                        </td>
                        <td style={{ padding: '12px 14px', color: isOverdue ? '#dc2626' : '#64748b', fontWeight: isOverdue ? 700 : 500, verticalAlign: 'middle' }}>
                          {formatDate(inv.dueDate)}
                          {isOverdue && (
                            <span style={{ display: 'block', fontSize: '0.72rem', color: '#dc2626' }}>
                              Overdue
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 700, color: '#1e293b', verticalAlign: 'middle' }}>
                          {formatINR(inv.amount)}
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'right', color: '#16a34a', fontWeight: 600, verticalAlign: 'middle' }}>
                          {formatINR(inv.paidAmount || 0)}
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 800, color: inv.balance > 0 ? '#0c3d6c' : '#16a34a', verticalAlign: 'middle' }}>
                          {formatINR(inv.balance)}
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'center', verticalAlign: 'middle' }}>
                          <span
                            style={{
                              padding: '3px 9px',
                              borderRadius: '6px',
                              fontSize: '0.74rem',
                              fontWeight: 700,
                              backgroundColor:
                                inv.status === 'Paid'
                                  ? '#dcfce7'
                                  : isOverdue
                                  ? '#fee2e2'
                                  : inv.status === 'Partial'
                                  ? '#fef3c7'
                                  : '#eff6ff',
                              color:
                                inv.status === 'Paid'
                                  ? '#15803d'
                                  : isOverdue
                                  ? '#dc2626'
                                  : inv.status === 'Partial'
                                  ? '#b45309'
                                  : '#1d4ed8'
                            }}
                          >
                            {inv.status === 'Paid' ? 'Paid' : isOverdue ? 'Overdue' : inv.status || 'Pending'}
                          </span>
                        </td>
                        <td className="no-print" style={{ padding: '12px 14px', textAlign: 'center', verticalAlign: 'middle' }}>
                          {inv.balance > 0 ? (
                            <button
                              onClick={() => openPaymentModal(inv.balance, inv.invoiceNumber)}
                              style={{
                                padding: '6px 14px',
                                borderRadius: '6px',
                                backgroundColor: isOverdue ? '#dc2626' : '#0c3d6c',
                                color: '#ffffff',
                                fontSize: '0.8rem',
                                fontWeight: 700,
                                border: 'none',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px'
                              }}
                            >
                              <CreditCard size={13} /> Pay This
                            </button>
                          ) : (
                            <span style={{ fontSize: '0.8rem', color: '#16a34a', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                              <CheckCircle2 size={14} /> Settled
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={8} style={{ padding: '30px', textAlign: 'center', color: '#94a3b8', verticalAlign: 'middle' }}>
                      {t('ledger.noInvoicesMatching', 'No invoices found matching your filter criteria.')}
                    </td>
                  </tr>
                )}
              </tbody>
              {filteredInvoices.length > 0 && (
                <tfoot>
                  <tr style={{ backgroundColor: '#f1f5f9', borderTop: '2px solid #cbd5e1', fontWeight: 800, color: '#0f172a' }}>
                    <td colSpan={3} style={{ padding: '12px 14px', verticalAlign: 'middle' }}>
                      Totals ({filteredInvoices.length} {filteredInvoices.length === 1 ? 'Invoice' : 'Invoices'})
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'right', verticalAlign: 'middle' }} className="tabular-nums">
                      {formatINR(filteredInvoices.reduce((sum, inv) => sum + (inv.amount || 0), 0))}
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'right', color: '#16a34a', verticalAlign: 'middle' }} className="tabular-nums">
                      {formatINR(filteredInvoices.reduce((sum, inv) => sum + (inv.paidAmount || 0), 0))}
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'right', color: '#0c3d6c', verticalAlign: 'middle' }} className="tabular-nums">
                      {formatINR(filteredInvoices.reduce((sum, inv) => sum + (inv.balance || 0), 0))}
                    </td>
                    <td colSpan={2} style={{ padding: '12px 14px', textAlign: 'center', color: '#64748b', fontSize: '0.8rem' }}>
                      Reconciled Live
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          {/* Mobile Invoices Smart Cards (Screens <= 768px - Touch-Friendly, No Cramped Tables) */}
          <div className="ledger-mobile-cards">
            {isLoading ? (
              <SkeletonLoader variant="cards" count={3} />
            ) : filteredInvoices.length > 0 ? (
              filteredInvoices.map((inv, idx) => {
                const isOverdue = inv.status === 'Overdue' || (inv.dueDate && new Date(inv.dueDate) < now && inv.balance > 0);
                return (
                  <div
                    key={inv.invoiceNumber || idx}
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderRadius: '12px',
                      padding: '14px',
                      border: isOverdue ? '1.5px solid #fecaca' : '1px solid var(--border-light)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                      boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <span style={{ fontWeight: 800, color: 'var(--primary-blue)', fontSize: '0.94rem' }}>{inv.invoiceNumber}</span>
                        <div style={{ fontSize: '0.76rem', color: '#64748b', marginTop: '2px' }}>
                          Date: {formatDate(inv.invoiceDate)} · Due: <span style={{ color: isOverdue ? '#dc2626' : '#475569', fontWeight: 600 }}>{formatDate(inv.dueDate)}</span>
                        </div>
                      </div>
                      <span style={{
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        padding: '3px 8px',
                        borderRadius: '6px',
                        backgroundColor: inv.status === 'Paid' ? '#ecfdf5' : isOverdue ? '#fee2e2' : '#fef3c7',
                        color: inv.status === 'Paid' ? '#0f766e' : isOverdue ? '#991b1b' : '#b45309'
                      }}>
                        {inv.status}
                      </span>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'var(--bg-surface-alt)', padding: '8px 12px', borderRadius: '8px', fontSize: '0.82rem' }}>
                      <div>
                        <div style={{ color: '#64748b', fontSize: '0.72rem' }}>Total Amount</div>
                        <div style={{ fontWeight: 700, color: '#0f172a' }}>{formatINR(inv.amount)}</div>
                      </div>
                      <div>
                        <div style={{ color: '#64748b', fontSize: '0.72rem' }}>Paid</div>
                        <div style={{ fontWeight: 700, color: '#16a34a' }}>{formatINR(inv.paidAmount || 0)}</div>
                      </div>
                      <div>
                        <div style={{ color: '#64748b', fontSize: '0.72rem' }}>Balance Due</div>
                        <div style={{ fontWeight: 800, color: inv.balance > 0 ? '#dc2626' : '#16a34a' }}>{formatINR(inv.balance)}</div>
                      </div>
                    </div>

                    {inv.balance > 0 ? (
                      <button
                        onClick={() => openPaymentModal(inv.balance, inv.invoiceNumber)}
                        style={{
                          width: '100%',
                          padding: '9px',
                          borderRadius: '8px',
                          backgroundColor: isOverdue ? '#dc2626' : '#0c3d6c',
                          color: '#ffffff',
                          fontSize: '0.86rem',
                          fontWeight: 700,
                          border: 'none',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px'
                        }}
                      >
                        <CreditCard size={15} /> Pay {formatINR(inv.balance)} Now
                      </button>
                    ) : (
                      <div style={{ textAlign: 'center', fontSize: '0.8rem', color: '#16a34a', fontWeight: 700 }}>
                        ✓ Paid & Settled
                      </div>
                    )}
                  </div>
                );
              })
            ) : (
              <div style={{ padding: '24px', textAlign: 'center', color: '#94a3b8' }}>
                {t('ledger.noInvoicesFound', 'No invoices found.')}
              </div>
            )}
          </div>
        </div>

        {/* SECTION 2: PAYMENT TRANSACTIONS HISTORY TABLE */}
        <div
          className="card"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderRadius: '16px',
            padding: '24px',
            border: '1px solid #e2e8f0',
            boxShadow: '0 4px 20px rgba(0,0,0,0.03)'
          }}
        >
          {/* Payment Table Header */}
          <div
            className="no-print"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '16px',
              marginBottom: '20px'
            }}
          >
            <div>
              <h3 style={{ margin: 0, fontSize: '1.25rem', color: '#0c3d6c', fontWeight: 800 }}>
                {t('ledger.paymentSubmissionsTitle', 'Payment Submissions & Clearing Ledger')}
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: '0.82rem', color: '#64748b' }}>
                {t('ledger.paymentSubmissionsSubtitle', 'Live status across UPI UTR and RTGS / NEFT bank transfers.')}
                {pendingClearanceTotal > 0 && (
                  <strong style={{ color: '#b45309', marginLeft: '6px' }}>
                    • {t('ledger.awaitingBankClearance', '{{amount}} awaiting bank clearance', { amount: formatINR(pendingClearanceTotal) })}
                  </strong>
                )}
              </p>
            </div>

            {/* Method Filter */}
            <div style={{ display: 'flex', backgroundColor: '#f1f5f9', padding: '4px', borderRadius: '8px', flexWrap: 'wrap', gap: '2px' }}>
              {[
                { key: 'All', label: t('statuses.payment.all', 'All') },
                { key: 'UPI', label: 'UPI' },
                { key: 'NEFT', label: 'RTGS / NEFT' },
                { key: 'NetBanking', label: t('ledger.methodNeftBank', 'NEFT / Bank') },
                { key: 'Cash', label: t('ledger.methodCash', 'Cash') }
              ].map((item) => {
                const isSelected = paymentMethodFilter === item.key;
                return (
                  <button
                    key={item.key}
                    onClick={() => setPaymentMethodFilter(item.key)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '6px',
                      border: 'none',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      backgroundColor: isSelected ? '#ffffff' : 'transparent',
                      color: isSelected ? '#0c3d6c' : '#64748b',
                      boxShadow: isSelected ? '0 2px 6px rgba(0,0,0,0.06)' : 'none'
                    }}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Payment History Table */}
          <div className="table-responsive ledger-desktop-table" style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
              <thead>
                <tr style={{ backgroundColor: 'var(--bg-surface-elevated)', borderBottom: '2px solid var(--border-light)', color: '#475569' }}>
                  <th style={{ padding: '12px 14px', fontWeight: 700, verticalAlign: 'middle' }}>{t('ledger.colReceiptId', 'Receipt / Submission ID')}</th>
                  <th style={{ padding: '12px 14px', fontWeight: 700, verticalAlign: 'middle' }}>{t('ledger.colDate', 'Date')}</th>
                  <th style={{ padding: '12px 14px', fontWeight: 700, textAlign: 'right', verticalAlign: 'middle' }}>{t('ledger.colAmount', 'Amount')}</th>
                  <th style={{ padding: '12px 14px', fontWeight: 700, textAlign: 'center', verticalAlign: 'middle' }}>{t('ledger.colMethod', 'Method')}</th>
                  <th style={{ padding: '12px 14px', fontWeight: 700, textAlign: 'center', verticalAlign: 'middle' }}>{t('ledger.colStatus', 'Status')}</th>
                  <th style={{ padding: '12px 14px', fontWeight: 700, verticalAlign: 'middle' }}>{t('ledger.colReferenceUtr', 'Reference / UTR / Cheque No')}</th>
                  <th style={{ padding: '12px 14px', fontWeight: 700, verticalAlign: 'middle' }}>{t('ledger.colNotesBank', 'Notes & Bank')}</th>
                  <th className="no-print" style={{ padding: '12px 14px', fontWeight: 700, textAlign: 'center', verticalAlign: 'middle' }}>{t('ledger.colReceipt', 'Receipt')}</th>
                </tr>
              </thead>
              <tbody>
                {filteredPayments.length > 0 ? (
                  filteredPayments.map((pmt, idx) => {
                    const stMeta = getPaymentStatusMeta(pmt.status);
                    const cleared = isPaymentCleared(pmt);
                    return (
                    <tr
                      key={pmt.paymentId || idx}
                      style={{
                        borderBottom: '1px solid #f1f5f9',
                        backgroundColor: pmt.status === 'Bounced' ? '#fff5f5' : idx % 2 === 0 ? '#ffffff' : '#fafafa'
                      }}
                    >
                      <td style={{ padding: '12px 14px', fontWeight: 700, color: '#0c3d6c', fontFamily: 'monospace', verticalAlign: 'middle' }}>
                        {pmt.paymentId}
                      </td>
                      <td style={{ padding: '12px 14px', color: '#64748b', verticalAlign: 'middle' }}>
                        {formatDate(pmt.date)}
                      </td>
                      <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: 800, color: cleared ? '#16a34a' : pmt.status === 'Bounced' ? '#dc2626' : '#0c3d6c', verticalAlign: 'middle' }}>
                        {formatINR(pmt.amount)}
                      </td>
                      <td style={{ padding: '12px 14px', textAlign: 'center', verticalAlign: 'middle' }}>
                        <span style={{ padding: '4px 10px', borderRadius: '16px', fontSize: '0.75rem', fontWeight: 700, backgroundColor: '#f1f5f9', color: '#334155', whiteSpace: 'nowrap' }}>
                          {getMethodLabel(pmt.method)}{pmt.isPdc ? ' (PDC)' : ''}
                        </span>
                      </td>
                      <td style={{ padding: '12px 14px', textAlign: 'center', verticalAlign: 'middle' }}>
                        <span style={{
                          padding: '3px 9px', borderRadius: '14px', fontSize: '0.72rem', fontWeight: 800,
                          backgroundColor: stMeta.bg, color: stMeta.color, border: `1px solid ${stMeta.border}`, whiteSpace: 'nowrap'
                        }}>
                          {stMeta.label}
                        </span>
                      </td>
                      <td style={{ padding: '12px 14px', fontFamily: 'monospace', fontSize: '0.82rem', color: '#475569', verticalAlign: 'middle' }}>
                        <div>{pmt.transactionRef || '-'}</div>
                        {pmt.proofUrl && (
                          <a href={pmt.proofUrl} target="_blank" rel="noopener noreferrer" style={{ fontSize: '0.72rem', fontFamily: 'sans-serif', fontWeight: 700, color: '#2563eb' }}>
                            View Proof ↗
                          </a>
                        )}
                      </td>
                      <td style={{ padding: '12px 14px', fontSize: '0.82rem', color: '#64748b', verticalAlign: 'middle' }}>
                        <div>{pmt.notes || 'FIFO settlement'}</div>
                        {pmt.bankName && <div style={{ fontSize: '0.72rem', color: '#475569' }}>Bank: {pmt.bankName}</div>}
                        {pmt.rejectionReason && <div style={{ fontSize: '0.72rem', color: '#dc2626', fontWeight: 700 }}>Reason: {pmt.rejectionReason}</div>}
                      </td>
                      <td className="no-print" style={{ padding: '12px 14px', textAlign: 'center', verticalAlign: 'middle' }}>
                        <button
                          onClick={() => setSelectedReceipt(pmt)}
                          style={{
                            padding: '5px 12px',
                            borderRadius: '6px',
                            backgroundColor: '#f1f5f9',
                            color: '#0c3d6c',
                            fontSize: '0.78rem',
                            fontWeight: 700,
                            border: '1px solid #cbd5e1',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px'
                          }}
                        >
                          <Receipt size={13} /> View
                        </button>
                      </td>
                    </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={8} style={{ padding: '30px', textAlign: 'center', color: '#94a3b8', verticalAlign: 'middle' }}>
                      {t('ledger.noPaymentRecords', 'No payment records found.')}
                    </td>
                  </tr>
                )}
              </tbody>
              {filteredPayments.length > 0 && (
                <tfoot>
                  <tr style={{ backgroundColor: '#f1f5f9', borderTop: '2px solid #cbd5e1', fontWeight: 800, color: '#0f172a' }}>
                    <td colSpan={2} style={{ padding: '12px 14px', verticalAlign: 'middle' }}>
                      Cleared Total ({filteredPayments.filter(isPaymentCleared).length} / {filteredPayments.length} Entries)
                    </td>
                    <td style={{ padding: '12px 14px', textAlign: 'right', color: '#16a34a', verticalAlign: 'middle' }} className="tabular-nums">
                      {formatINR(filteredPayments.filter(isPaymentCleared).reduce((sum, pmt) => sum + (pmt.amount || 0), 0))}
                    </td>
                    <td colSpan={5} style={{ padding: '12px 14px', textAlign: 'left', color: '#64748b', fontSize: '0.8rem' }}>
                      {pendingClearanceTotal > 0 ? `+ ${formatINR(pendingClearanceTotal)} pending bank realization` : 'Reconciled FIFO Payments'}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>

          {/* Mobile Payment History Smart Cards (Screens <= 768px) */}
          <div className="ledger-mobile-cards">
            {filteredPayments.length > 0 ? (
              filteredPayments.map((pmt, idx) => {
                const stMeta = getPaymentStatusMeta(pmt.status);
                const cleared = isPaymentCleared(pmt);
                return (
                <div
                  key={pmt.paymentId || idx}
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderRadius: '12px',
                    padding: '14px',
                    border: `1px solid ${pmt.status === 'Bounced' ? '#fecaca' : 'var(--border-light)'}`,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontWeight: 800, color: '#0c3d6c', fontFamily: 'monospace', fontSize: '0.86rem' }}>
                      {pmt.paymentId}
                    </span>
                    <span style={{ fontSize: '0.94rem', fontWeight: 800, color: cleared ? '#16a34a' : pmt.status === 'Bounced' ? '#dc2626' : '#0c3d6c' }}>
                      {formatINR(pmt.amount)}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.76rem', color: '#64748b', flexWrap: 'wrap', gap: '4px' }}>
                    <span>{formatDate(pmt.date)} • {getMethodLabel(pmt.method)}</span>
                    <span style={{ backgroundColor: stMeta.bg, color: stMeta.color, border: `1px solid ${stMeta.border}`, padding: '2px 8px', borderRadius: '12px', fontWeight: 800 }}>
                      {stMeta.label}
                    </span>
                  </div>
                  {pmt.transactionRef && (
                    <div style={{ fontSize: '0.74rem', color: '#475569', backgroundColor: 'var(--bg-surface-alt)', padding: '4px 8px', borderRadius: '4px', fontFamily: 'monospace', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span>Ref: {pmt.transactionRef}</span>
                      {pmt.proofUrl && <a href={pmt.proofUrl} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 700, color: '#2563eb' }}>Proof ↗</a>}
                    </div>
                  )}
                  {pmt.rejectionReason && (
                    <div style={{ fontSize: '0.74rem', color: '#dc2626', fontWeight: 700 }}>
                      Reason: {pmt.rejectionReason}
                    </div>
                  )}
                  {pmt.notes && (
                    <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                      {pmt.notes}
                    </div>
                  )}
                </div>
                );
              })
            ) : (
              <div style={{ padding: '24px', textAlign: 'center', color: '#94a3b8' }}>
                {t('ledger.noPaymentTransactions', 'No payment transactions recorded.')}
              </div>
            )}
          </div>
        </div>

        {/* Printable Footer / Verification Seal */}
        <div
          style={{
            marginTop: '30px',
            paddingTop: '20px',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '0.8rem',
            color: '#64748b'
          }}
        >
          <div>
            <strong>{t('ledger.footerDistributorName', 'NIYANSH PHARMA WHOLESALE DISTRIBUTORS')}</strong>
            <div>{t('ledger.footerHubContact', 'Rajkot Main Distribution Centre, Gujarat • Contact: +91 9316566894')}</div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div>{t('ledger.footerGeneratedStatement', 'Computer Generated Statement • Authorized Signatory')}</div>
            <div style={{ fontWeight: 700, color: '#16a34a' }}>{t('ledger.footerActiveTier', '● Status: Active Tier 1 B2B Account')}</div>
          </div>
        </div>
      </div>

      {/* Payment Gateway Dialog Modal */}
      <PaymentGatewayModal
        isOpen={isPayModalOpen}
        onClose={() => setIsPayModalOpen(false)}
        retailerInfo={{
          shopName: ledgerData.shopName,
          retailerMobile: ledgerData.retailerMobile,
          email: ledgerData.email,
          gstin: ledgerData.gstin
        }}
        dueAmount={payModalDueAmount}
        invoiceNumber={payModalInvoiceNumber}
        onPaymentSuccess={handlePaymentSuccess}
      />

      {/* View Historical Receipt Modal */}
      {selectedReceipt && typeof document !== 'undefined' && createPortal(
        <div
          data-lenis-prevent
          data-modal-lock="true"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedReceipt(null);
          }}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            width: '100%',
            height: '100%',
            backgroundColor: 'rgba(15, 23, 42, 0.72)',
            backdropFilter: 'blur(4px)',
            zIndex: 10050,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            overflow: 'hidden',
            overscrollBehavior: 'contain'
          }}
        >
          <div
            data-lenis-prevent
            className="card animate-fade-in np-modal-shell"
            style={{
              width: '100%',
              maxWidth: '500px',
              maxHeight: 'min(92dvh, calc(100% - 16px))',
              overflowY: 'auto',
              WebkitOverflowScrolling: 'touch',
              overscrollBehavior: 'contain',
              backgroundColor: 'var(--bg-card, #ffffff)',
              borderRadius: '16px',
              padding: '0',
              boxShadow: '0 24px 48px rgba(15, 23, 42, 0.28)',
              position: 'relative',
              overflowX: 'hidden',
              border: '1px solid rgba(12, 61, 108, 0.14)'
            }}
          >
            {/* Branded Top Header */}
            <div style={{
              background: 'linear-gradient(135deg, #0c3d6c 0%, #0f766e 100%)',
              color: '#ffffff',
              padding: '18px 20px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              gap: '12px'
            }}>
              <div>
                <div style={{ fontSize: '0.68rem', fontWeight: 800, letterSpacing: '1.1px', textTransform: 'uppercase', opacity: 0.85 }}>
                  Niyansh Pharma • Official Wholesale Receipt
                </div>
                <h3 style={{ margin: '4px 0 0', color: '#ffffff', fontSize: '1.18rem', fontWeight: 800 }}>
                  Payment Receipt
                </h3>
                <div style={{ fontSize: '0.76rem', opacity: 0.88, marginTop: '2px', fontFamily: 'monospace' }}>
                  {selectedReceipt.paymentId}
                </div>
              </div>
              <button
                onClick={() => setSelectedReceipt(null)}
                aria-label="Close Receipt"
                style={{
                  border: '1px solid rgba(255,255,255,0.28)',
                  background: 'rgba(255,255,255,0.14)',
                  borderRadius: '8px',
                  width: '32px',
                  height: '32px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  color: '#ffffff',
                  flexShrink: 0
                }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '18px 20px 20px', position: 'relative' }}>
              {/* Subtle Diagonal Watermark */}
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  pointerEvents: 'none',
                  overflow: 'hidden',
                  zIndex: 0
                }}
              >
                <span style={{
                  fontSize: '2.1rem',
                  fontWeight: 900,
                  letterSpacing: '4px',
                  color: 'rgba(12, 61, 108, 0.045)',
                  transform: 'rotate(-24deg)',
                  whiteSpace: 'nowrap',
                  userSelect: 'none'
                }}>
                  NIYANSH PHARMA
                </span>
              </div>

              {/* Amount Highlight Strip */}
              <div style={{
                position: 'relative',
                zIndex: 1,
                background: isPaymentCleared(selectedReceipt) ? 'rgba(22, 163, 74, 0.08)' : 'rgba(12, 61, 108, 0.06)',
                border: `1px solid ${isPaymentCleared(selectedReceipt) ? 'rgba(22, 163, 74, 0.22)' : 'rgba(12, 61, 108, 0.15)'}`,
                borderRadius: '12px',
                padding: '14px 16px',
                marginBottom: '14px',
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '10px'
              }}>
                <div>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    Amount Received
                  </div>
                  <div style={{
                    fontSize: '1.45rem',
                    fontWeight: 900,
                    fontVariantNumeric: 'tabular-nums',
                    color: isPaymentCleared(selectedReceipt) ? '#15803d' : '#0c3d6c',
                    lineHeight: 1.2
                  }}>
                    {formatINR(selectedReceipt.amount)}
                  </div>
                </div>
                <span style={{
                  padding: '5px 12px',
                  borderRadius: '999px',
                  fontSize: '0.76rem',
                  fontWeight: 800,
                  backgroundColor: getPaymentStatusMeta(selectedReceipt.status).bg,
                  color: getPaymentStatusMeta(selectedReceipt.status).color
                }}>
                  {getPaymentStatusMeta(selectedReceipt.status).label}
                </span>
              </div>

              <div style={{
                position: 'relative',
                zIndex: 1,
                backgroundColor: '#f8fafc',
                padding: '14px 16px',
                borderRadius: '12px',
                border: '1px solid #e2e8f0',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
                fontSize: '0.84rem'
              }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '4px 12px', borderBottom: '1px dashed #e2e8f0', paddingBottom: '8px' }}>
                  <span style={{ color: '#64748b', fontWeight: 600 }}>Retailer / Chemist</span>
                  <strong style={{ color: '#0f172a', textAlign: 'right', wordBreak: 'break-word' }}>{ledgerData.shopName} ({ledgerData.retailerMobile})</strong>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '4px 12px', borderBottom: '1px dashed #e2e8f0', paddingBottom: '8px' }}>
                  <span style={{ color: '#64748b', fontWeight: 600 }}>Payment Mode</span>
                  <strong style={{ color: '#0f172a' }}>{getMethodLabel(selectedReceipt.method)}</strong>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '4px 12px', borderBottom: '1px dashed #e2e8f0', paddingBottom: '8px' }}>
                  <span style={{ color: '#64748b', fontWeight: 600 }}>Reference / UTR</span>
                  <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#0c3d6c', wordBreak: 'break-all', textAlign: 'right' }}>
                    {selectedReceipt.transactionRef || '-'}
                  </span>
                </div>
                {selectedReceipt.bankName && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '4px 12px', borderBottom: '1px dashed #e2e8f0', paddingBottom: '8px' }}>
                    <span style={{ color: '#64748b', fontWeight: 600 }}>Bank</span>
                    <span style={{ color: '#0f172a', wordBreak: 'break-word', textAlign: 'right' }}>{selectedReceipt.bankName}</span>
                  </div>
                )}
                {selectedReceipt.proofUrl && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '4px 12px', borderBottom: '1px dashed #e2e8f0', paddingBottom: '8px' }}>
                    <span style={{ color: '#64748b', fontWeight: 600 }}>Attached Proof</span>
                    <a href={selectedReceipt.proofUrl} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 700, color: '#2563eb' }}>Open Proof Photo ↗</a>
                  </div>
                )}
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '4px 12px', borderBottom: '1px dashed #e2e8f0', paddingBottom: '8px' }}>
                  <span style={{ color: '#64748b', fontWeight: 600 }}>Date & Time</span>
                  <span style={{ color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>{new Date(selectedReceipt.date).toLocaleString('en-IN')}</span>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '4px 12px' }}>
                  <span style={{ color: '#64748b', fontWeight: 600 }}>Notes / Allocation</span>
                  <span style={{ color: '#334155', wordBreak: 'break-word', textAlign: 'right' }}>{selectedReceipt.notes || 'FIFO Wholesale Allocation'}</span>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '10px', marginTop: '16px', position: 'relative', zIndex: 1 }}>
                <button
                  onClick={() => {
                    const msg = `*NIYANSH PHARMA - PAYMENT RECEIPT*\nReceipt: ${selectedReceipt.paymentId}\nAmount: ${formatINR(selectedReceipt.amount)}\nMethod: ${selectedReceipt.method}\nRef: ${selectedReceipt.transactionRef}\nShop: ${ledgerData.shopName}`;
                    window.open(`https://api.whatsapp.com/send?phone=91${ledgerData.retailerMobile.replace(/\D/g, '')}&text=${encodeURIComponent(msg)}`, '_blank');
                  }}
                  style={{
                    padding: '11px 12px',
                    borderRadius: '10px',
                    backgroundColor: '#25D366',
                    color: '#ffffff',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    border: 'none',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px'
                  }}
                >
                  <Share2 size={15} /> WhatsApp
                </button>

                <button
                  onClick={() => window.print()}
                  style={{
                    padding: '11px 12px',
                    borderRadius: '10px',
                    backgroundColor: '#0c3d6c',
                    color: '#ffffff',
                  fontWeight: 700,
                  fontSize: '0.85rem',
                  border: 'none',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px'
                }}
              >
                <Printer size={15} /> Print Receipt
              </button>
            </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
