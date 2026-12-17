import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import SkeletonLoader from './SkeletonLoader';
import { 
  Building2, 
  User, 
  Phone, 
  Mail, 
  FileText, 
  CheckCircle2, 
  XCircle, 
  Clock, 
  Search, 
  RefreshCw, 
  Eye, 
  Send, 
  Trash2, 
  ExternalLink, 
  ShieldCheck, 
  AlertCircle,
  Download,
  X,
  MessageSquare,
  Lock,
  ChevronDown,
  Key,
  Copy,
  Check
} from 'lucide-react';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { useLanguage } from '../context/LanguageContext';

export default function AdminChemistApprovals({ token, showNotification, onChemistsLoaded }) {
  const { t, formatDateTime } = useLanguage();
  const [chemists, setChemists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All'); // 'All' | 'pending' | 'approved' | 'rejected'
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [rosterAnimRef] = useAutoAnimate({ duration: 220, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });

  // Safe notification helper
  const notify = (msg, type = 'info') => {
    if (typeof showNotification === 'function') {
      showNotification(msg, type);
    } else {
      console.log(`[${type}] ${msg}`);
    }
  };

  // Document Preview Modal State
  const [viewingDoc, setViewingDoc] = useState(null); // { title, url, type }

  // Reject Modal State
  const [rejectingChemist, setRejectingChemist] = useState(null);
  const [rejectReason, setRejectReason] = useState('Drug License (Form 20/21) or PAN document scan is blurred or unreadable. Please re-upload a clear copy.');
  const [actionLoading, setActionLoading] = useState(false);

  // In-place confirmation states (replaces disruptive browser window.confirm alerts)
  const [confirmApproveId, setConfirmApproveId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  // PTR & Company-wise Restriction Modal (shown before Approve & editable for Approved chemists)
  const [allCompanies, setAllCompanies] = useState([]);
  const [ptrModal, setPtrModal] = useState(null); // { chemist, mode: 'approve' | 'edit', hidePtr: boolean, hiddenPtrCompanies: string[], companySearch: string }

  // Email Gateway Config & Diagnostics State
  const [showEmailGateway, setShowEmailGateway] = useState(false);
  const [emailConfig, setEmailConfig] = useState({
    provider: 'auto',
    fromEmail: '"Niyansh Pharma Wholesale" <info@niyanshpharma.com>',
    superAdminEmail: 'info@niyanshpharma.com',
    brevoApiKey: '',
    resendApiKey: '',
    relayUrl: '',
    smtpHost: 'smtpout.secureserver.net',
    smtpPort: 465,
    smtpUser: 'info@niyanshpharma.com',
    smtpPass: '',
    hasBrevoKey: false,
    hasResendKey: false,
    hasRelayUrl: false,
    hasSmtpPass: false,
    brevoKeyMasked: '',
    resendKeyMasked: '',
    diagnostics: null,
  });
  const [savingEmailConfig, setSavingEmailConfig] = useState(false);
  const [testingEmail, setTestingEmail] = useState(false);
  const [testEmailTo, setTestEmailTo] = useState('');
  const [emailWarningBanner, setEmailWarningBanner] = useState('');

  // Credentials Management Modal State
  const [credentialsModalChemist, setCredentialsModalChemist] = useState(null);
  const [editingPassword, setEditingPassword] = useState('');
  const [dispatchingEmail, setDispatchingEmail] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);

  const getActiveToken = () => token || localStorage.getItem('niyansh_admin_token') || '';
  const getAuthHeaders = (includeJson = false) => {
    const activeToken = getActiveToken();
    return {
      ...(includeJson ? { 'Content-Type': 'application/json' } : {}),
      ...(activeToken ? { Authorization: `Bearer ${activeToken}` } : {}),
    };
  };

  const updateChemistList = (updater) => {
    setChemists((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      if (typeof onChemistsLoaded === 'function' && Array.isArray(next)) {
        onChemistsLoaded(next);
      }
      return next;
    });
  };

  useBodyScrollLock(Boolean(viewingDoc || rejectingChemist || credentialsModalChemist || ptrModal));

  // Helper to resolve optional admin-set password (never fabricates a fake default password)
  const getChemistDefaultPassword = (chemist) => {
    return chemist?.plainPassword || '';
  };

  // Helper to generate WhatsApp credentials deep link
  const buildWhatsAppUrl = (chemist, customPassword) => {
    const cleanPhone = (chemist.phone || '').replace(/\D/g, '').replace(/^(?:91|0)(?=\d{10}$)/, '').slice(-10);
    const pwd = (customPassword !== undefined ? customPassword : getChemistDefaultPassword(chemist)).trim();
    const pwdLine = pwd || 'Password set by you during registration';
    const msg = [
      '🎉 *NIYANSH PHARMA • ACCOUNT APPROVED & ACTIVE*',
      `> Official Wholesale Verification — *${chemist.companyName || 'Retail Pharmacy'}*`,
      '',
      `Dear *${chemist.name || 'Valued Chemist'}*,`,
      `Your retail pharmacy registration for *${chemist.companyName || 'Retail Pharmacy'}* has been verified & activated.`,
      '',
      '*B2B PORTAL CREDENTIALS*',
      '• Portal: https://niyanshpharma.com',
      `• Login Email: \`${chemist.email}\``,
      `• Password: \`${pwdLine}\``,
      '• Status: ✅ *Active & Verified (Form 20 / 21)*',
      '',
      '*UNLOCKED PRIVILEGES*',
      '▸ Confidential Wholesale PTR Rates',
      '▸ Trade Schemes (10+1 / 15+2 Bonus)',
      '▸ Express Cold-Chain Dispatch',
      '▸ GST Tax Invoice & 21-Day Ledger',
      '',
      '🔗 *Direct Login:* https://niyanshpharma.com/?action=login',
      '📞 *Wholesale Support:* +91 99099 23130',
      '_Niyansh Pharma • Rajkot, Gujarat_'
    ].join('\n');
    return `https://api.whatsapp.com/send?phone=91${cleanPhone}&text=${encodeURIComponent(msg)}`;
  };

  // Resend / send credentials email via backend Email Gateway
  const triggerSendEmail = async (chemist, customPassword) => {
    setDispatchingEmail(true);
    const pwdToSend = (customPassword !== undefined ? customPassword : getChemistDefaultPassword(chemist)).trim();
    const payload = {
      email: chemist.email,
      to: chemist.email,
      name: chemist.name,
      companyName: chemist.companyName,
      plainPassword: pwdToSend,
      drugLicense: chemist.drugLicense1 || chemist.drugLicense || '',
    };

    try {
      const endpoint = chemist._id
        ? `/api/users/chemists/${chemist._id}/resend-credentials`
        : '/api/users/send-approval-email';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.success || data.emailSent === false) {
        const errMsg = data?.message || data?.emailError || `Email failed (HTTP ${res.status})`;
        setEmailWarningBanner(errMsg);
        notify(`Email not sent: ${errMsg}`, 'error');
        return false;
      }

      setEmailWarningBanner('');
      updateChemistList((prev) =>
        prev.map((c) =>
          c._id === chemist._id
            ? {
                ...c,
                ...(pwdToSend ? { plainPassword: pwdToSend } : {}),
                isApproved: true,
                status: 'approved',
                isActive: true,
              }
            : c
        )
      );

      notify(
        pwdToSend
          ? `Credentials email sent to ${chemist.email} (Password updated)`
          : `Approval email sent to ${chemist.email}`,
        'success'
      );
      return true;
    } catch (err) {
      notify(`Network error sending email: ${err.message}`, 'error');
      return false;
    } finally {
      setDispatchingEmail(false);
    }
  };

  const fetchEmailConfig = async () => {
    const activeToken = getActiveToken();
    if (!activeToken) return;
    try {
      const res = await fetch('/api/settings/email-config', { headers: getAuthHeaders() });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success && data.data) {
        setEmailConfig((prev) => ({
          ...prev,
          ...data.data,
          brevoApiKey: '',
          resendApiKey: '',
          smtpPass: '',
        }));
        if (data.data.diagnostics?.lastError) {
          setEmailWarningBanner(data.data.diagnostics.lastError);
        } else {
          setEmailWarningBanner('');
        }
      }
    } catch (_) {}
  };

  const handleSaveEmailConfig = async (e) => {
    e?.preventDefault?.();
    setSavingEmailConfig(true);
    try {
      const res = await fetch('/api/settings/email-config', {
        method: 'PUT',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          provider: emailConfig.provider,
          fromEmail: emailConfig.fromEmail,
          superAdminEmail: emailConfig.superAdminEmail,
          brevoApiKey: emailConfig.brevoApiKey,
          resendApiKey: emailConfig.resendApiKey,
          relayUrl: emailConfig.relayUrl,
          smtpHost: emailConfig.smtpHost,
          smtpPort: Number(emailConfig.smtpPort) || 465,
          smtpUser: emailConfig.smtpUser,
          smtpPass: emailConfig.smtpPass,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        notify(data.message || 'Failed to save email settings', 'error');
        return;
      }
      notify('Email gateway settings saved! Now click "Send Test Email" to verify.', 'success');
      await fetchEmailConfig();
    } catch (err) {
      notify('Error saving email settings: ' + err.message, 'error');
    } finally {
      setSavingEmailConfig(false);
    }
  };

  const handleTestEmail = async () => {
    setTestingEmail(true);
    try {
      const res = await fetch('/api/settings/email-test', {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({ to: testEmailTo || emailConfig.superAdminEmail || undefined }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        setEmailWarningBanner(data.message || 'Test email failed');
        notify(data.message || 'Test email failed', 'error');
      } else {
        setEmailWarningBanner('');
        notify(data.message || 'Test email delivered!', 'success');
      }
      await fetchEmailConfig();
    } catch (err) {
      notify('Test email error: ' + err.message, 'error');
    } finally {
      setTestingEmail(false);
    }
  };

  // Fetch all real registered chemists from live database
  const fetchChemists = async () => {
    const activeToken = getActiveToken();
    if (!activeToken) {
      setLoading(false);
      setFetchError('Admin authentication token is initializing. Click "Refresh List" to reload verified chemist registrations.');
      return;
    }

    setLoading(true);
    setFetchError(null);
    try {
      const res = await fetch('/api/users/chemists', { headers: getAuthHeaders() });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && Array.isArray(data.chemists)) {
        updateChemistList(data.chemists);
        setFetchError(null);
      } else {
        const msg = data?.message || t('admin.chemists.unableToFetch', 'Unable to fetch chemist registrations (HTTP {{status}}).', { status: res.status });
        setFetchError(msg);
        if (res.status === 401 || res.status === 403) {
          updateChemistList([]);
        }
      }
    } catch (err) {
      console.error('Error fetching registered chemists:', err);
      setFetchError('Network error while connecting to live chemist registry. Click Refresh List to retry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchChemists();
    fetchEmailConfig();
    // Fetch company list for per-chemist company-wise PTR restriction
    (async () => {
      try {
        const [compRes, filterRes] = await Promise.all([
          fetch('/api/companies?admin=true&limit=500').then((r) => r.json()).catch(() => ({})),
          fetch('/api/products/meta/filters').then((r) => r.json()).catch(() => ({})),
        ]);
        const companyMap = new Map();
        const addUniqueCompany = (rawName) => {
          const clean = String(rawName || '').replace(/\s+/g, ' ').trim();
          if (!clean) return;
          const key = clean.toLowerCase();
          const existing = companyMap.get(key);
          // Prefer mixed/title-case over ALL CAPS or all-lowercase
          if (!existing || (existing === existing.toUpperCase() && clean !== clean.toUpperCase())) {
            companyMap.set(key, clean);
          }
        };
        if (Array.isArray(compRes?.companies)) {
          compRes.companies.forEach((co) => addUniqueCompany(co?.name));
        }
        if (Array.isArray(filterRes?.companies)) {
          filterRes.companies.forEach((name) => addUniqueCompany(name));
        }
        setAllCompanies(Array.from(companyMap.values()).sort((a, b) => a.localeCompare(b)));
      } catch (_) {}
    })();
  }, [token]);

  const openPtrModal = (chemist, mode = 'approve') => {
    const rawHidden = Array.isArray(chemist?.hiddenPtrCompanies) ? chemist.hiddenPtrCompanies : [];
    const hiddenMap = new Map();
    rawHidden.forEach((s) => {
      const clean = String(s || '').replace(/\s+/g, ' ').trim();
      if (clean && !hiddenMap.has(clean.toLowerCase())) {
        hiddenMap.set(clean.toLowerCase(), clean);
      }
    });
    const existingHidden = Array.from(hiddenMap.values());
    setPtrModal({
      chemist,
      mode,
      hidePtr: Boolean(chemist?.hidePtr),
      hiddenPtrCompanies: existingHidden,
      companySearch: '',
    });
  };

  // Execute Approve Chemist (Saves approval + PTR settings in MySQL + dispatches official email)
  const executeApprove = async (chemist, ptrSettings = {}) => {
    setPtrModal(null);
    setActionLoading(true);
    try {
      const res = await fetch(`/api/users/chemists/${chemist._id}/approve`, {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          hidePtr: Boolean(ptrSettings.hidePtr),
          hiddenPtrCompanies: Array.isArray(ptrSettings.hiddenPtrCompanies) ? ptrSettings.hiddenPtrCompanies : [],
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.success) {
        notify(data.message || `Failed to approve chemist (HTTP ${res.status})`, 'error');
        return;
      }

      updateChemistList((prev) =>
        prev.map((c) =>
          c._id === chemist._id
            ? {
                ...c,
                ...(data.chemist || {}),
                isApproved: true,
                status: 'approved',
                isActive: true,
                rejectionReason: '',
              }
            : c
        )
      );

      if (data.emailSent) {
        setEmailWarningBanner('');
        notify(data.message || `Chemist "${chemist.companyName}" approved & activation email sent!`, 'success');
      } else {
        const errMsg = data.emailError || 'SMTP blocked on live host';
        setEmailWarningBanner(errMsg);
        setShowEmailGateway(true);
        notify(
          `Chemist approved in database, but email failed (${errMsg}). Configure Email Gateway or share via WhatsApp.`,
          'warning'
        );
      }
    } catch (err) {
      notify('Network error approving chemist: ' + err.message, 'error');
    } finally {
      setActionLoading(false);
      setConfirmApproveId(null);
    }
  };

  // Update PTR settings for an already approved chemist
  const executeUpdatePtrSettings = async () => {
    if (!ptrModal?.chemist) return;
    const { chemist, hidePtr, hiddenPtrCompanies } = ptrModal;
    setActionLoading(true);
    try {
      const res = await fetch(`/api/users/chemists/${chemist._id}/ptr-settings`, {
        method: 'PATCH',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          hidePtr: Boolean(hidePtr),
          hiddenPtrCompanies: Array.isArray(hiddenPtrCompanies) ? hiddenPtrCompanies : [],
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        notify(data.message || `Failed to update PTR settings (HTTP ${res.status})`, 'error');
        return;
      }
      updateChemistList((prev) =>
        prev.map((c) =>
          c._id === chemist._id
            ? {
                ...c,
                ...(data.chemist || {}),
                hidePtr: Boolean(hidePtr),
                hiddenPtrCompanies: Array.isArray(hiddenPtrCompanies) ? hiddenPtrCompanies : [],
              }
            : c
        )
      );
      setPtrModal(null);
      notify(data.message || `PTR settings updated for "${chemist.companyName}"`, 'success');
    } catch (err) {
      notify('Network error updating PTR settings: ' + err.message, 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Submit Reject (Saves rejection in MySQL + dispatches rejection email truthfully)
  const handleConfirmReject = async () => {
    if (!rejectingChemist) return;
    setActionLoading(true);
    const chemToReject = rejectingChemist;
    const finalReason = rejectReason?.trim() || 'KYC Documents or Drug License Verification Failed';

    try {
      const res = await fetch(`/api/users/chemists/${chemToReject._id}/reject`, {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({ reason: finalReason }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.success) {
        notify(data.message || `Failed to reject chemist (HTTP ${res.status})`, 'error');
        return;
      }

      // Broadcast session termination only after DB confirms rejection
      try {
        const bc = new BroadcastChannel('niyansh_session_channel');
        bc.postMessage({ type: 'ACCOUNT_TERMINATED', email: chemToReject.email, userId: chemToReject._id });
        bc.close();
      } catch (e) {}
      try {
        localStorage.setItem('niyansh_terminated_user', JSON.stringify({ email: chemToReject.email, timestamp: Date.now() }));
      } catch (e) {}

      updateChemistList((prev) =>
        prev.map((c) =>
          c._id === chemToReject._id
            ? {
                ...c,
                ...(data.chemist || {}),
                isApproved: false,
                status: 'rejected',
                isActive: false,
                rejectionReason: finalReason,
              }
            : c
        )
      );
      setRejectingChemist(null);

      if (data.emailSent) {
        setEmailWarningBanner('');
        notify(data.message || `Rejection email dispatched to ${chemToReject.email}`, 'warning');
      } else {
        const errMsg = data.emailError || 'Email transport unavailable';
        setEmailWarningBanner(errMsg);
        notify(`Marked as rejected in DB, but email failed (${errMsg}).`, 'warning');
      }
    } catch (err) {
      notify('Network error rejecting chemist: ' + err.message, 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // Handle Resend Credentials (Opens credentials review & instant dispatch modal)
  const handleResendCredentials = (chemist) => {
    setCredentialsModalChemist(chemist);
    setEditingPassword(getChemistDefaultPassword(chemist));
  };

  // Execute Delete Chemist (Permanently deletes from MySQL users table; never fakes removal on failure)
  const executeDeleteChemist = async (chemist) => {
    setConfirmDeleteId(null);
    setActionLoading(true);

    try {
      const res = await fetch(`/api/users/chemists/${chemist._id}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data.success) {
        notify(data.message || `Failed to delete chemist from database (HTTP ${res.status})`, 'error');
        return;
      }

      // Broadcast immediate session termination after DB deletion succeeds
      try {
        const bc = new BroadcastChannel('niyansh_session_channel');
        bc.postMessage({ type: 'ACCOUNT_TERMINATED', email: chemist.email, userId: chemist._id });
        bc.close();
      } catch (e) {}
      try {
        localStorage.setItem('niyansh_terminated_user', JSON.stringify({ email: chemist.email, timestamp: Date.now() }));
      } catch (e) {}

      updateChemistList((prev) => prev.filter((c) => c._id !== chemist._id));
      notify(data.message || `Chemist "${chemist.companyName || chemist.name}" permanently deleted from database.`, 'success');
    } catch (err) {
      notify('Network error deleting chemist from database: ' + err.message, 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // Helper to open document preview
  const handleOpenDoc = (title, docUrl) => {
    if (!docUrl) {
      notify('No document uploaded for this field', 'warning');
      return;
    }
    const isPdf = docUrl.includes('application/pdf') || docUrl.endsWith('.pdf');
    setViewingDoc({
      title,
      url: docUrl,
      isPdf
    });
  };

  // Filter chemists
  const filteredChemists = chemists.filter(c => {
    const term = searchTerm.toLowerCase().trim();
    const matchesSearch = !term || 
      (c.companyName && c.companyName.toLowerCase().includes(term)) ||
      (c.name && c.name.toLowerCase().includes(term)) ||
      (c.email && c.email.toLowerCase().includes(term)) ||
      (c.phone && c.phone.includes(term)) ||
      (c.drugLicense && c.drugLicense.toLowerCase().includes(term)) ||
      (c.drugLicense1 && c.drugLicense1.toLowerCase().includes(term)) ||
      (c.gstin && c.gstin.toLowerCase().includes(term)) ||
      (c.pan && c.pan.toLowerCase().includes(term));

    const matchesStatus = statusFilter === 'All' || 
      (statusFilter === 'pending' && (!c.status || c.status === 'pending' || c.isApproved === false && c.status !== 'rejected')) ||
      (statusFilter === 'approved' && (c.status === 'approved' || c.isApproved === true)) ||
      (statusFilter === 'rejected' && c.status === 'rejected');

    return matchesSearch && matchesStatus;
  });

  // Pagination Calculations
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, statusFilter, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredChemists.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedChemists = filteredChemists.slice((safePage - 1) * pageSize, safePage * pageSize);

  // KPI Calculations
  const totalCount = chemists.length;
  const pendingCount = chemists.filter(c => !c.status || c.status === 'pending' || (c.isApproved === false && c.status !== 'rejected')).length;
  const approvedCount = chemists.filter(c => c.status === 'approved' || c.isApproved === true).length;
  const rejectedCount = chemists.filter(c => c.status === 'rejected').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      
      {/* Sticky Header, KPI Summary & Search/Filter Toolbar */}
      <div
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 18,
          backgroundColor: 'var(--bg-main, #f8fafc)',
          paddingTop: '4px',
          paddingBottom: '12px',
          borderBottom: '1px solid var(--border-light, #e2e8f0)',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}
      >
      {/* Header & KPI Summary */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h2 style={{ fontSize: '1.65rem', fontWeight: '800', color: 'var(--primary-blue)', margin: '0 0 4px 0', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Building2 size={26} color="#0c3d6c" />
            <span>{t('admin.chemists.title', 'Chemist Registrations & KYC Approvals')}</span>
          </h2>
          <p style={{ fontSize: '0.88rem', color: 'var(--text-medium)', margin: 0 }}>
            {t('admin.chemists.subtitle', 'Review retail pharmacy Drug Licenses (Form 20/21) & KYC documents, grant B2B wholesale portal access, and dispatch login credentials.')}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button 
            onClick={fetchChemists}
            className="btn btn-outline"
            style={{ padding: '8px 16px', fontSize: '0.86rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            <span>{t('admin.chemists.refreshList', 'Refresh List')}</span>
          </button>
        </div>
      </div>

      {/* KPI Stats Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 210px), 1fr))', gap: '14px' }}>
        <div className="card" style={{ padding: '16px 20px', border: '1px solid var(--border-light, #e2e8f0)' }}>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-light, #64748b)', fontWeight: '700', textTransform: 'uppercase' }}>{t('admin.chemists.totalApplications', 'Total Chemist Applications')}</div>
          <div className="tabular-nums" style={{ fontSize: '1.8rem', fontWeight: '900', color: 'var(--primary-blue, #0a365c)', marginTop: '4px' }}>{totalCount}</div>
        </div>

        <div className="card" style={{ padding: '16px 20px', border: pendingCount > 0 ? '1px solid rgba(245, 158, 11, 0.45)' : '1px solid var(--border-light, #e2e8f0)', backgroundColor: pendingCount > 0 ? 'rgba(245, 158, 11, 0.08)' : undefined }}>
          <div style={{ fontSize: '0.8rem', color: '#b45309', fontWeight: '700', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Clock size={16} /> {t('admin.chemists.pendingVerification', 'Pending Verification')}
          </div>
          <div className="tabular-nums" style={{ fontSize: '1.8rem', fontWeight: '900', color: '#b45309', marginTop: '4px' }}>{pendingCount}</div>
        </div>

        <div className="card" style={{ padding: '16px 20px', border: '1px solid rgba(15, 118, 110, 0.28)' }}>
          <div style={{ fontSize: '0.8rem', color: '#0f766e', fontWeight: '700', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <CheckCircle2 size={16} /> {t('admin.chemists.approvedActive', 'Approved & Active')}
          </div>
          <div className="tabular-nums" style={{ fontSize: '1.8rem', fontWeight: '900', color: '#0f766e', marginTop: '4px' }}>{approvedCount}</div>
        </div>

        <div className="card" style={{ padding: '16px 20px', border: '1px solid rgba(239, 68, 68, 0.3)' }}>
          <div style={{ fontSize: '0.8rem', color: '#b91c1c', fontWeight: '700', textTransform: 'uppercase', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <XCircle size={16} /> {t('admin.chemists.rejectedIncomplete', 'Rejected / Incomplete')}
          </div>
          <div className="tabular-nums" style={{ fontSize: '1.8rem', fontWeight: '900', color: '#b91c1c', marginTop: '4px' }}>{rejectedCount}</div>
        </div>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="card" style={{ padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
        <div style={{ position: 'relative', flex: '1 1 320px' }}>
          <Search size={18} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
          <input 
            type="text"
            placeholder={t('admin.chemists.searchPlaceholder', 'Search by Pharmacy, Chemist Name, Mobile, or Drug License No...')}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{
              width: '100%',
              padding: '10px 14px 10px 38px',
              borderRadius: '8px',
              border: '1px solid var(--border-medium, #cbd5e1)',
              backgroundColor: 'var(--bg-input)',
              color: 'var(--text-dark)',
              fontSize: '0.9rem'
            }}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.86rem', color: 'var(--text-medium)', fontWeight: '600' }}>{t('admin.chemists.filterStatusLabel', 'Filter Status:')}</span>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{
              padding: '9px 14px',
              borderRadius: '8px',
              border: '1px solid var(--border-medium, #cbd5e1)',
              fontSize: '0.88rem',
              fontWeight: '600',
              backgroundColor: 'var(--bg-input, #ffffff)',
              color: 'var(--text-dark)'
            }}
          >
            <option value="All">{t('admin.chemists.allRegistrations', 'All Registrations ({{count}})', { count: totalCount })}</option>
            <option value="pending">{t('admin.chemists.pendingOption', 'Pending Verification ({{count}})', { count: pendingCount })}</option>
            <option value="approved">{t('admin.chemists.approvedOption', 'Approved Active ({{count}})', { count: approvedCount })}</option>
            <option value="rejected">{t('admin.chemists.rejectedOption', 'Rejected ({{count}})', { count: rejectedCount })}</option>
          </select>
        </div>
      </div>
      </div>

      {fetchError && (
        <div
          style={{
            padding: '14px 18px',
            borderRadius: '12px',
            backgroundColor: 'rgba(239, 68, 68, 0.08)',
            border: '1px solid rgba(239, 68, 68, 0.35)',
            color: '#ef4444',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
            fontSize: '0.88rem',
            fontWeight: '600'
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <AlertCircle size={18} />
            {fetchError}
          </span>
          <button
            type="button"
            onClick={fetchChemists}
            className="btn btn-sm"
            style={{ backgroundColor: '#ef4444', color: '#ffffff', border: 'none', padding: '6px 14px', fontWeight: '700' }}
          >
            <RefreshCw size={14} /> {t('admin.chemists.retryBtn', 'Retry')}
          </button>
        </div>
      )}

      {/* Chemist Registrations Roster */}
      <div ref={rosterAnimRef} data-lenis-prevent="true" style={{ display: 'flex', flexDirection: 'column', gap: '16px', maxHeight: 'min(60dvh, 600px)', overflowY: 'auto', overscrollBehavior: 'contain', paddingRight: '4px' }}>
        {loading ? (
          <SkeletonLoader variant="admin-chemist-cards" rows={4} />
        ) : filteredChemists.length === 0 ? (
          <div className="card" style={{ padding: '50px 20px', textAlign: 'center', color: 'var(--text-medium)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
            <Building2 size={32} style={{ opacity: 0.4 }} />
            <div style={{ fontWeight: '700', color: 'var(--text-dark)' }}>
              {chemists.length === 0 ? t('admin.chemists.noApplicationsYet', 'No chemist applications in database yet.') : t('admin.chemists.noMatchingFilter', 'No chemist registrations match your current filter.')}
            </div>
            {(searchTerm || statusFilter !== 'All') && (
              <button
                type="button"
                onClick={() => { setSearchTerm(''); setStatusFilter('All'); }}
                className="btn btn-outline btn-sm"
              >
                Reset Search & Filter
              </button>
            )}
          </div>
        ) : (
          paginatedChemists.map((c) => {
            const isApproved = c.status === 'approved' || c.isApproved === true;
            const isRejected = c.status === 'rejected';
            const isPending = !isApproved && !isRejected;

            return (
              <div 
                key={c._id} 
                className="card"
                style={{
                  padding: '22px 24px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '16px',
                  borderLeft: isApproved ? '5px solid #10b981' : isRejected ? '5px solid #ef4444' : '5px solid #f59e0b',
                  backgroundColor: isPending ? 'rgba(245, 158, 11, 0.04)' : undefined
                }}
              >
                {/* Row 1: Pharmacy Name, Status Badge, Reg Date & Actions */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '14px', borderBottom: '1px solid var(--border-light, #e2e8f0)', paddingBottom: '14px' }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: '14px', minWidth: 0, flex: '1 1 260px' }}>
                    <div style={{
                      width: '44px',
                      height: '44px',
                      borderRadius: '10px',
                      backgroundColor: isApproved ? 'rgba(16, 185, 129, 0.14)' : isRejected ? 'rgba(239, 68, 68, 0.14)' : 'rgba(245, 158, 11, 0.16)',
                      color: isApproved ? '#10b981' : isRejected ? '#ef4444' : '#f59e0b',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}>
                      <Building2 size={24} />
                    </div>

                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: '800', color: 'var(--text-dark)' }}>
                          {c.companyName || c.name || 'Pharmacy Store'}
                        </h3>
                        
                        {/* Status Badge */}
                        {isApproved && (
                          <span style={{ fontSize: '0.75rem', backgroundColor: 'rgba(16, 185, 129, 0.14)', color: '#10b981', border: '1px solid rgba(16, 185, 129, 0.25)', fontWeight: '800', padding: '3px 10px', borderRadius: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <CheckCircle2 size={13} /> APPROVED & ACTIVE
                          </span>
                        )}
                        {isPending && (
                          <span style={{ fontSize: '0.75rem', backgroundColor: 'rgba(245, 158, 11, 0.16)', color: '#d97706', border: '1px solid rgba(245, 158, 11, 0.3)', fontWeight: '800', padding: '3px 10px', borderRadius: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <Clock size={13} /> PENDING VERIFICATION
                          </span>
                        )}
                        {isRejected && (
                          <span style={{ fontSize: '0.75rem', backgroundColor: 'rgba(239, 68, 68, 0.14)', color: '#ef4444', border: '1px solid rgba(239, 68, 68, 0.28)', fontWeight: '800', padding: '3px 10px', borderRadius: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <XCircle size={13} /> REJECTED
                          </span>
                        )}
                        {Boolean(c.hidePtr) ? (
                          <span style={{ fontSize: '0.72rem', backgroundColor: 'rgba(239, 68, 68, 0.1)', color: '#b91c1c', border: '1px solid rgba(239, 68, 68, 0.28)', fontWeight: '800', padding: '3px 9px', borderRadius: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <Lock size={12} /> PTR HIDDEN (MRP BILLING)
                          </span>
                        ) : Array.isArray(c.hiddenPtrCompanies) && c.hiddenPtrCompanies.length > 0 ? (
                          <span
                            title={`PTR hidden for: ${c.hiddenPtrCompanies.join(', ')}`}
                            style={{ fontSize: '0.72rem', backgroundColor: 'rgba(245, 158, 11, 0.12)', color: '#b45309', border: '1px solid rgba(245, 158, 11, 0.35)', fontWeight: '800', padding: '3px 9px', borderRadius: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                          >
                            <Lock size={12} /> PTR HIDDEN: {c.hiddenPtrCompanies.length} {c.hiddenPtrCompanies.length === 1 ? 'COMPANY' : 'COMPANIES'}
                          </span>
                        ) : isApproved ? (
                          <span style={{ fontSize: '0.72rem', backgroundColor: 'rgba(37, 99, 235, 0.08)', color: '#1d4ed8', border: '1px solid rgba(37, 99, 235, 0.22)', fontWeight: '700', padding: '3px 9px', borderRadius: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            <Eye size={12} /> FULL PTR ACCESS
                          </span>
                        ) : null}
                      </div>

                      <div style={{ fontSize: '0.82rem', color: 'var(--text-medium)', marginTop: '4px' }}>
                        {t('admin.chemistApprovals.registeredOn', 'Registered on:')} {formatDateTime(c.createdAt)}
                      </div>
                    </div>
                  </div>

                  {/* Actions Header */}
                  <div className="np-btn-group" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    {isPending && (
                      <>
                        <button
                          onClick={() => openPtrModal(c, 'approve')}
                          disabled={actionLoading}
                          className="btn"
                          style={{
                            backgroundColor: '#16a34a',
                            color: '#ffffff',
                            padding: '8px 16px',
                            borderRadius: '8px',
                            fontSize: '0.86rem',
                            fontWeight: '700',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px'
                          }}
                        >
                          <CheckCircle2 size={16} /> Approve Chemist
                        </button>

                        <button
                          onClick={() => setRejectingChemist(c)}
                          disabled={actionLoading}
                          className="btn"
                          style={{
                            backgroundColor: '#ef4444',
                            color: '#ffffff',
                            padding: '8px 14px',
                            borderRadius: '8px',
                            fontSize: '0.86rem',
                            fontWeight: '700',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px'
                          }}
                        >
                          <XCircle size={16} /> Reject
                        </button>
                      </>
                    )}

                    {isApproved && (
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={() => openPtrModal(c, 'edit')}
                          disabled={actionLoading}
                          className="btn btn-outline"
                          style={{
                            padding: '8px 12px',
                            fontSize: '0.82rem',
                            fontWeight: '700',
                            borderColor: (c.hidePtr || (c.hiddenPtrCompanies && c.hiddenPtrCompanies.length > 0)) ? '#f59e0b' : 'var(--border-medium)',
                            color: (c.hidePtr || (c.hiddenPtrCompanies && c.hiddenPtrCompanies.length > 0)) ? '#b45309' : 'var(--text-dark)',
                            backgroundColor: (c.hidePtr || (c.hiddenPtrCompanies && c.hiddenPtrCompanies.length > 0)) ? 'rgba(245, 158, 11, 0.08)' : undefined,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px'
                          }}
                          title="Configure PTR visibility & company-wise restrictions"
                        >
                          <Lock size={14} /> PTR &amp; Company Access
                        </button>
                        <button
                          type="button"
                          onClick={() => triggerSendEmail(c)}
                          disabled={dispatchingEmail}
                          className="btn btn-outline"
                          title="Send official credentials email to registered email"
                          style={{ padding: '8px 14px', fontSize: '0.84rem', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                        >
                          <Send size={14} className={dispatchingEmail ? 'animate-spin' : ''} />
                          {dispatchingEmail ? 'Sending Email...' : 'Resend Login Email'}
                        </button>

                        <a
                          href={buildWhatsAppUrl(c)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn"
                          title="Send login username & password directly on WhatsApp"
                          style={{
                            padding: '8px 13px',
                            fontSize: '0.84rem',
                            fontWeight: '700',
                            backgroundColor: '#25D366',
                            color: '#ffffff',
                            border: 'none',
                            borderRadius: '8px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            textDecoration: 'none'
                          }}
                        >
                          <MessageSquare size={14} /> WhatsApp Login
                        </a>

                        <button
                          type="button"
                          onClick={() => handleResendCredentials(c)}
                          className="btn"
                          title="View or customize credentials"
                          style={{
                            padding: '8px 12px',
                            fontSize: '0.84rem',
                            fontWeight: '700',
                            backgroundColor: '#eff6ff',
                            color: '#1d4ed8',
                            border: '1px solid #bfdbfe',
                            borderRadius: '8px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px'
                          }}
                        >
                          <Key size={13} /> View / Edit Pass
                        </button>
                      </div>
                    )}

                    {isRejected && (
                      confirmApproveId === c._id ? (
                        <div style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          backgroundColor: '#f0fdfa',
                          border: '1px solid #99f6e4',
                          padding: '4px 8px',
                          borderRadius: '6px'
                        }}>
                          <span style={{ fontSize: '0.78rem', color: '#166534', fontWeight: '700' }}>Re-Approve?</span>
                          <button
                            onClick={() => executeApprove(c)}
                            disabled={actionLoading}
                            style={{
                              backgroundColor: '#16a34a',
                              color: '#ffffff',
                              border: 'none',
                              borderRadius: '5px',
                              padding: '4px 8px',
                              fontSize: '0.75rem',
                              fontWeight: '700',
                              cursor: 'pointer'
                            }}
                          >
                            Yes
                          </button>
                          <button
                            onClick={() => setConfirmApproveId(null)}
                            disabled={actionLoading}
                            style={{
                              backgroundColor: '#f1f5f9',
                              color: '#475569',
                              border: '1px solid #cbd5e1',
                              borderRadius: '5px',
                              padding: '4px 8px',
                              fontSize: '0.75rem',
                              fontWeight: '600',
                              cursor: 'pointer'
                            }}
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setConfirmApproveId(c._id)}
                          disabled={actionLoading}
                          className="btn btn-secondary"
                          style={{ padding: '8px 14px', fontSize: '0.84rem', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                        >
                          <RefreshCw size={14} /> Re-Approve
                        </button>
                      )
                    )}

                    {/* IN-PLACE DELETE CONFIRMATION (No disruptive browser window.confirm popup) */}
                    {confirmDeleteId === c._id ? (
                      <div style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        backgroundColor: '#fef2f2',
                        border: '1.5px solid #fca5a5',
                        padding: '4px 10px',
                        borderRadius: '8px',
                        boxShadow: '0 2px 8px rgba(220, 38, 38, 0.15)',
                        animation: 'fadeIn 0.15s ease-in-out'
                      }}>
                        <span style={{ fontSize: '0.78rem', color: '#991b1b', fontWeight: '700' }}>Permanently Delete?</span>
                        <button
                          onClick={() => executeDeleteChemist(c)}
                          disabled={actionLoading}
                          style={{
                            backgroundColor: '#dc2626',
                            color: '#ffffff',
                            border: 'none',
                            borderRadius: '5px',
                            padding: '4px 8px',
                            fontSize: '0.75rem',
                            fontWeight: '700',
                            cursor: 'pointer'
                          }}
                        >
                          Yes, Delete
                        </button>
                        <button
                          onClick={() => setConfirmDeleteId(null)}
                          disabled={actionLoading}
                          style={{
                            backgroundColor: '#f1f5f9',
                            color: '#475569',
                            border: '1px solid #cbd5e1',
                            borderRadius: '5px',
                            padding: '4px 8px',
                            fontSize: '0.75rem',
                            fontWeight: '600',
                            cursor: 'pointer'
                          }}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setConfirmDeleteId(c._id)}
                        className="btn"
                        title="Delete registration"
                        style={{ padding: '8px', color: '#94a3b8', background: 'transparent', border: 'none', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', borderRadius: '6px' }}
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                </div>

                {/* Row 2: Chemist Contact & Regulatory Details Grid - 100% RESPONSIVE NO TEXT OVERLAP */}
                <div style={{ 
                  display: 'grid', 
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 245px), 1fr))', 
                  gap: '14px 18px', 
                  backgroundColor: 'var(--bg-surface-alt, #f8fafc)', 
                  padding: '14px 16px', 
                  borderRadius: '10px',
                  border: '1px solid var(--border-light, #e2e8f0)',
                  width: '100%',
                  boxSizing: 'border-box'
                }}>
                  {/* Contact Person */}
                  <div style={{ minWidth: 0 }}>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-light, #64748b)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block' }}>Contact Person</span>
                    <div style={{ fontSize: '0.9rem', fontWeight: '700', color: 'var(--text-dark)', marginTop: '3px', display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                      <User size={15} color="var(--primary-blue, #0c3d6c)" style={{ flexShrink: 0 }} />
                      <span style={{ wordBreak: 'break-word', overflow: 'hidden', textOverflow: 'ellipsis' }}>{c.name}</span>
                    </div>
                  </div>

                  {/* Mobile & Direct WhatsApp */}
                  <div style={{ minWidth: 0 }}>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-light, #64748b)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block' }}>Phone / WhatsApp</span>
                    <div style={{ fontSize: '0.9rem', fontWeight: '700', color: 'var(--text-dark)', marginTop: '3px', display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                      <a href={`tel:${c.phone}`} style={{ color: 'var(--primary-blue)', textDecoration: 'none', whiteSpace: 'nowrap' }}>+91 {c.phone}</a>
                      <a 
                        href={`https://wa.me/91${c.phone}?text=Hello%20${encodeURIComponent(c.name)}%2C%20regarding%20your%20Niyansh%20Pharma%20chemist%20registration%20for%20${encodeURIComponent(c.companyName)}.`} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        style={{ color: '#0f766e', display: 'inline-flex', alignItems: 'center', flexShrink: 0 }}
                        title="Chat on WhatsApp"
                      >
                        <MessageSquare size={16} />
                      </a>
                    </div>
                  </div>

                  {/* Registered Email */}
                  <div style={{ minWidth: 0 }}>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-light, #64748b)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block' }}>Email Address</span>
                    <div style={{ fontSize: '0.84rem', fontWeight: '600', color: 'var(--text-dark)', marginTop: '3px', display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                      <Mail size={15} color="var(--text-light, #64748b)" style={{ flexShrink: 0 }} />
                      <a href={`mailto:${c.email}`} style={{ color: '#0284c7', textDecoration: 'none', wordBreak: 'normal', overflowWrap: 'break-word', whiteSpace: 'normal', minWidth: 0, flex: 1 }} title={c.email}>{c.email}</a>
                    </div>
                  </div>

                  {/* Drug License 1 (Form 20) */}
                  <div style={{ minWidth: 0 }}>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-light, #64748b)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block' }}>Drug License 1 (Form 20)</span>
                    <div style={{ fontSize: '0.9rem', fontWeight: '800', color: '#10b981', marginTop: '3px', wordBreak: 'break-word', overflowWrap: 'break-word' }}>
                      {c.drugLicense1 || c.drugLicense || 'N/A'}
                    </div>
                  </div>

                  {/* Drug License 2 (Form 21) */}
                  <div style={{ minWidth: 0 }}>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-light, #64748b)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block' }}>Drug License 2 (Form 21)</span>
                    <div style={{ fontSize: '0.9rem', fontWeight: '800', color: '#10b981', marginTop: '3px', wordBreak: 'break-word', overflowWrap: 'break-word' }}>
                      {c.drugLicense2 || 'N/A'}
                    </div>
                  </div>

                  {/* Tax Identity (PAN & GSTIN) */}
                  <div style={{ minWidth: 0 }}>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-light, #64748b)', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block' }}>Tax Identity (PAN / GSTIN)</span>
                    <div style={{ fontSize: '0.86rem', fontWeight: '700', color: 'var(--text-dark)', marginTop: '3px', wordBreak: 'break-word', overflowWrap: 'break-word' }}>
                      {c.pan ? <span>PAN: <strong style={{ color: 'var(--primary-blue)' }}>{c.pan}</strong></span> : null}
                      {c.gstin ? <span style={{ display: 'block', fontSize: '0.8rem', color: 'var(--text-medium)' }}>GST: {c.gstin}</span> : null}
                      {!c.pan && !c.gstin && 'N/A'}
                    </div>
                  </div>

                  {/* B2B Wholesale Credentials Preview */}
                  <div style={{ 
                    minWidth: 0, 
                    backgroundColor: isApproved ? 'rgba(15, 118, 110, 0.08)' : 'var(--bg-surface, #ffffff)', 
                    padding: '8px 12px', 
                    borderRadius: '8px', 
                    border: '1px solid ' + (isApproved ? 'rgba(15, 118, 110, 0.35)' : 'var(--border-medium, #cbd5e1)') 
                  }}>
                    <span style={{ fontSize: '0.72rem', color: isApproved ? '#0f766e' : 'var(--text-light, #64748b)', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                      <Key size={12} /> Wholesale Login Credentials
                    </span>
                    <div style={{ fontSize: '0.82rem', marginTop: '4px', color: 'var(--text-dark)' }}>
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: '5px', marginBottom: '3px', minWidth: 0, flexWrap: 'wrap' }}>
                        <span style={{ color: 'var(--text-light, #64748b)', fontSize: '0.74rem', flexShrink: 0 }}>User:</span>
                        <strong style={{ color: 'var(--primary-blue)', wordBreak: 'normal', overflowWrap: 'break-word', fontSize: '0.78rem', minWidth: 0 }}>{c.email}</strong>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
                        <span style={{ color: 'var(--text-light, #64748b)', fontSize: '0.74rem' }}>Pass:</span>
                        <span style={{ 
                          backgroundColor: c.plainPassword ? 'rgba(245, 158, 11, 0.14)' : 'rgba(2, 132, 199, 0.12)', 
                          color: c.plainPassword ? '#d97706' : '#0284c7', 
                          padding: '1px 6px', 
                          borderRadius: '4px', 
                          fontFamily: c.plainPassword ? 'monospace' : 'inherit', 
                          fontWeight: '700', 
                          fontSize: '0.74rem',
                          border: c.plainPassword ? '1px solid rgba(245, 158, 11, 0.35)' : '1px solid rgba(2, 132, 199, 0.3)' 
                        }}>
                          {c.plainPassword || 'Set by User at Registration'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Rejection notice if rejected */}
                {isRejected && c.rejectionReason && (
                  <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px', padding: '10px 14px', fontSize: '0.85rem', color: '#991b1b', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <AlertCircle size={16} />
                    <span><strong>Rejection Reason:</strong> {c.rejectionReason}</span>
                  </div>
                )}

                {/* Row 3: Uploaded KYC Verification Documents */}
                <div>
                  <span style={{ fontSize: '0.78rem', color: '#475569', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '8px', display: 'block' }}>
                    Uploaded Regulatory Verification Documents:
                  </span>

                  <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                    {/* Drug License 1 Doc */}
                    <button
                      type="button"
                      onClick={() => handleOpenDoc('Drug License Form 20', c.drugLicense1Doc || c.drugLicense)}
                      className="btn card-hover-pharma"
                      style={{
                        padding: '8px 14px',
                        fontSize: '0.82rem',
                        fontWeight: '700',
                        borderRadius: '8px',
                        backgroundColor: c.drugLicense1Doc ? '#eff6ff' : '#f1f5f9',
                        color: c.drugLicense1Doc ? '#1d4ed8' : '#94a3b8',
                        border: '1px solid ' + (c.drugLicense1Doc ? '#93c5fd' : '#cbd5e1'),
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        cursor: c.drugLicense1Doc ? 'pointer' : 'not-allowed'
                      }}
                    >
                      <FileText size={15} />
                      <span>Drug License 1 (Form 20)</span>
                    </button>

                    {/* Drug License 2 Doc */}
                    {c.drugLicense2Doc && (
                      <button
                        type="button"
                        onClick={() => handleOpenDoc('Drug License Form 21', c.drugLicense2Doc)}
                        className="btn card-hover-pharma"
                        style={{
                          padding: '8px 14px',
                          fontSize: '0.82rem',
                          fontWeight: '700',
                          borderRadius: '8px',
                          backgroundColor: '#eff6ff',
                          color: '#1d4ed8',
                          border: '1px solid #93c5fd',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px'
                        }}
                      >
                        <FileText size={15} />
                        <span>Drug License 2 (Form 21)</span>
                      </button>
                    )}

                    {/* PAN Card Document (Mandatory) */}
                    {c.panDoc && (
                      <button
                        type="button"
                        onClick={() => handleOpenDoc('PAN Card Document', c.panDoc)}
                        className="btn card-hover-pharma"
                        style={{
                          padding: '8px 14px',
                          fontSize: '0.82rem',
                          fontWeight: '700',
                          borderRadius: '8px',
                          backgroundColor: '#fefce8',
                          color: '#a16207',
                          border: '1px solid #fde047',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px'
                        }}
                      >
                        <FileText size={15} />
                        <span>PAN Card Photo</span>
                      </button>
                    )}

                    {/* GSTIN Certificate (Optional) */}
                    {c.gstinDoc && (
                      <button
                        type="button"
                        onClick={() => handleOpenDoc('GSTIN Certificate', c.gstinDoc)}
                        className="btn card-hover-pharma"
                        style={{
                          padding: '8px 14px',
                          fontSize: '0.82rem',
                          fontWeight: '700',
                          borderRadius: '8px',
                          backgroundColor: '#f0fdf4',
                          color: '#15803d',
                          border: '1px solid #86efac',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px'
                        }}
                      >
                        <FileText size={15} />
                        <span>GSTIN Certificate</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {filteredChemists.length > 0 && (
        <div
          className="card"
          style={{
            padding: '12px 16px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '10px',
            fontSize: '0.84rem',
          }}
        >
          <div style={{ color: 'var(--text-medium)', fontWeight: '600' }}>
            Showing <strong>{((safePage - 1) * pageSize) + 1}</strong>–<strong>{Math.min(safePage * pageSize, filteredChemists.length)}</strong> of <strong>{filteredChemists.length}</strong>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <select
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              style={{ padding: '5px 9px', borderRadius: '6px', border: '1px solid var(--border-medium, #cbd5e1)', fontSize: '0.8rem', backgroundColor: 'var(--bg-input, #fff)', color: 'var(--text-dark)' }}
            >
              <option value={10}>10 / page</option>
              <option value={20}>20 / page</option>
              <option value={50}>50 / page</option>
            </select>
            {totalPages > 1 && (
              <>
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="btn btn-outline btn-sm"
                  style={{ padding: '4px 10px', fontSize: '0.8rem', opacity: safePage <= 1 ? 0.5 : 1 }}
                >
                  Prev
                </button>
                <span style={{ fontWeight: '700', color: 'var(--text-dark)' }}>
                  Page {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="btn btn-outline btn-sm"
                  style={{ padding: '4px 10px', fontSize: '0.8rem', opacity: safePage >= totalPages ? 0.5 : 1 }}
                >
                  Next
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL 1: HIGH-RES DOCUMENT VIEWER (Images & PDFs)               */}
      {/* ============================================================== */}
      {viewingDoc && typeof document !== 'undefined' && createPortal(
        <div 
          data-lenis-prevent
          data-modal-lock="true"
          role="dialog"
          aria-modal="true"
          onClick={() => setViewingDoc(null)}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            width: '100%',
            height: '100%',
            backgroundColor: 'rgba(15, 23, 42, 0.82)',
            backdropFilter: 'blur(8px)',
            zIndex: 10050,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            padding: '20px',
            overscrollBehavior: 'contain'
          }}
        >
          <div 
            data-lenis-prevent
            onClick={(e) => e.stopPropagation()}
            className="card animate-fade-in np-modal-shell"
            style={{
              maxWidth: '850px',
              width: '100%',
              maxHeight: '90dvh',
              display: 'flex',
              flexDirection: 'column',
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              overflow: 'hidden',
              boxShadow: '0 25px 50px rgba(0,0,0,0.3)'
            }}
          >
            {/* Modal Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 22px', borderBottom: '1px solid #e2e8f0', backgroundColor: '#f8fafc', flexShrink: 0 }}>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: '800', color: '#0c3d6c', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <FileText size={20} color="#0c3d6c" />
                <span>{viewingDoc.title}</span>
              </h3>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <a 
                  href={viewingDoc.url} 
                  download={viewingDoc.title.replace(/\s+/g, '_') + (viewingDoc.isPdf ? '.pdf' : '.jpg')}
                  className="btn btn-outline"
                  style={{ padding: '6px 14px', fontSize: '0.82rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <Download size={14} /> Download
                </a>
                <button 
                  onClick={() => setViewingDoc(null)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px', color: '#64748b' }}
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Modal Content */}
            <div data-lenis-prevent style={{ padding: '20px', flex: 1, minHeight: 0, overflowY: 'auto', WebkitOverflowScrolling: 'touch', overscrollBehavior: 'contain', textAlign: 'center', backgroundColor: '#f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {viewingDoc.isPdf ? (
                <iframe 
                  src={viewingDoc.url} 
                  title={viewingDoc.title}
                  style={{ width: '100%', height: '70vh', border: 'none', borderRadius: '8px' }}
                />
              ) : (
                <img 
                  src={viewingDoc.url} 
                  alt={viewingDoc.title}
                  style={{ maxWidth: '100%', maxHeight: '72vh', objectFit: 'contain', borderRadius: '8px', boxShadow: '0 4px 20px rgba(0,0,0,0.15)' }}
                />
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ============================================================== */}
      {/* MODAL 2: REJECT CHEMIST VERIFICATION NOTICE                     */}
      {/* ============================================================== */}
      {rejectingChemist && typeof document !== 'undefined' && createPortal(
        <div 
          data-lenis-prevent
          data-modal-lock="true"
          role="dialog"
          aria-modal="true"
          onClick={() => setRejectingChemist(null)}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            width: '100%',
            height: '100%',
            backgroundColor: 'rgba(15, 23, 42, 0.78)',
            backdropFilter: 'blur(6px)',
            zIndex: 10050,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            padding: '20px',
            overscrollBehavior: 'contain'
          }}
        >
          <div 
            data-lenis-prevent
            onClick={(e) => e.stopPropagation()}
            className="card animate-fade-in"
            style={{
              maxWidth: '500px',
              width: '100%',
              maxHeight: '90dvh',
              overflowY: 'auto',
              WebkitOverflowScrolling: 'touch',
              overscrollBehavior: 'contain',
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              padding: '24px',
              boxShadow: '0 25px 50px rgba(0,0,0,0.3)'
            }}
          >
            <h3 style={{ margin: '0 0 8px 0', fontSize: '1.25rem', color: '#b91c1c', fontWeight: '800' }}>
              Reject Chemist Registration
            </h3>
            <p style={{ fontSize: '0.88rem', color: '#64748b', margin: '0 0 16px 0' }}>
              Store: <strong>{rejectingChemist.companyName}</strong> ({rejectingChemist.email})
            </p>

            <div style={{ marginBottom: '18px' }}>
              <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                Reason for Rejection / Re-upload Notice:
              </label>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.88rem',
                  fontFamily: 'inherit'
                }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                onClick={() => setRejectingChemist(null)}
                className="btn btn-outline"
                style={{ padding: '8px 16px' }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmReject}
                disabled={actionLoading}
                className="btn btn-danger"
                style={{ padding: '8px 18px', fontWeight: '700' }}
              >
                {actionLoading ? 'Rejecting...' : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ============================================================== */}
      {/* MODAL 3: CREDENTIALS MANAGEMENT & DIRECT DISPATCH (EMAIL / WA) */}
      {/* ============================================================== */}
      {credentialsModalChemist && typeof document !== 'undefined' && createPortal(
        <div 
          data-lenis-prevent
          data-modal-lock="true"
          role="dialog"
          aria-modal="true"
          onClick={() => setCredentialsModalChemist(null)}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            width: '100%',
            height: '100%',
            backgroundColor: 'rgba(15, 23, 42, 0.75)',
            backdropFilter: 'blur(6px)',
            zIndex: 10050,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            padding: '16px',
            overscrollBehavior: 'contain'
          }}
        >
          <div 
            data-lenis-prevent
            onClick={(e) => e.stopPropagation()}
            className="card animate-fade-in"
            style={{
              maxWidth: '520px',
              width: '100%',
              maxHeight: '90dvh',
              overflowY: 'auto',
              WebkitOverflowScrolling: 'touch',
              overscrollBehavior: 'contain',
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              padding: '24px',
              boxShadow: '0 25px 50px rgba(0,0,0,0.3)',
              border: '1.5px solid #38bdf8'
            }}
          >
            {/* Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', borderBottom: '1px solid #e2e8f0', paddingBottom: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div style={{ width: '36px', height: '36px', borderRadius: '8px', backgroundColor: '#e0f2fe', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0284c7' }}>
                  <Key size={20} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.15rem', color: '#0c3d6c', fontWeight: '800' }}>
                    Chemist Wholesale Credentials
                  </h3>
                  <span style={{ fontSize: '0.78rem', color: '#64748b' }}>
                    {credentialsModalChemist.companyName} • {credentialsModalChemist.name}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCredentialsModalChemist(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', padding: '4px' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Credential Details */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginBottom: '22px' }}>
              {/* Portal URL */}
              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>
                  Wholesale Portal Address
                </label>
                <div style={{ display: 'flex', alignItems: 'center', backgroundColor: '#f8fafc', padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem', color: '#0c3d6c', fontWeight: '700' }}>
                  <span>https://niyanshpharma.com</span>
                </div>
              </div>

              {/* Username / Registered Email */}
              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>
                  Username (Registered Email)
                </label>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#f0f9ff', padding: '10px 12px', borderRadius: '8px', border: '1px solid #bae6fd' }}>
                  <span style={{ fontSize: '0.92rem', fontWeight: '800', color: '#0369a1', fontFamily: 'monospace', wordBreak: 'break-all' }}>
                    {credentialsModalChemist.email}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(credentialsModalChemist.email);
                      notify('Username copied to clipboard!', 'info');
                    }}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#0284c7', padding: '2px 6px', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.75rem', fontWeight: '700' }}
                  >
                    <Copy size={13} /> Copy
                  </button>
                </div>
              </div>

              {/* Password Input & Customizer */}
              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', marginBottom: '4px' }}>
                  Reset Password (Optional — Leave Blank to Keep User&apos;s Password)
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    type="text"
                    value={editingPassword}
                    onChange={(e) => setEditingPassword(e.target.value)}
                    placeholder="Leave blank to keep user's registration password..."
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: '8px',
                      border: '1.5px solid #f59e0b',
                      fontSize: '0.9rem',
                      fontFamily: editingPassword ? 'monospace' : 'inherit',
                      fontWeight: '700',
                      color: '#b45309',
                      backgroundColor: '#fefce8',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>
                <span style={{ fontSize: '0.73rem', color: '#64748b', marginTop: '4px', display: 'block' }}>
                  If left blank, the chemist logs in with the exact password they set during registration. Enter text only if you want to reset their password.
                </span>
              </div>
            </div>

            {/* Action Buttons */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                {/* Send Email Button */}
                <button
                  type="button"
                  disabled={dispatchingEmail}
                  onClick={async () => {
                    await triggerSendEmail(credentialsModalChemist, editingPassword);
                    setCredentialsModalChemist(null);
                  }}
                  className="btn btn-primary"
                  style={{
                    padding: '12px',
                    fontWeight: '800',
                    fontSize: '0.88rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    boxShadow: '0 4px 12px rgba(12, 61, 108, 0.25)'
                  }}
                >
                  <Send size={15} className={dispatchingEmail ? 'animate-spin' : ''} />
                  {dispatchingEmail ? 'Dispatching...' : 'Send Official Email'}
                </button>

                {/* Send WhatsApp Button */}
                <a
                  href={buildWhatsAppUrl(credentialsModalChemist, editingPassword)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn"
                  style={{
                    padding: '12px',
                    fontWeight: '800',
                    fontSize: '0.88rem',
                    backgroundColor: '#25D366',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    textDecoration: 'none',
                    boxShadow: '0 4px 12px rgba(37, 211, 102, 0.25)'
                  }}
                >
                  <MessageSquare size={16} /> Send on WhatsApp
                </a>
              </div>

              {/* Copy Full Credentials & Close */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px' }}>
                <button
                  type="button"
                  onClick={() => {
                    const pwdText = editingPassword.trim() || 'Password set by you during registration';
                    const text = `Niyansh Pharma Wholesale Login\nPortal: https://niyanshpharma.com\nUsername: ${credentialsModalChemist.email}\nPassword: ${pwdText}`;
                    navigator.clipboard.writeText(text);
                    setCopiedKey(true);
                    setTimeout(() => setCopiedKey(false), 2500);
                    notify('All login credentials copied to clipboard!', 'info');
                  }}
                  className="btn btn-outline"
                  style={{ padding: '8px 14px', fontSize: '0.8rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '6px' }}
                >
                  {copiedKey ? <Check size={14} color="#16a34a" /> : <Copy size={14} />}
                  {copiedKey ? 'Copied!' : 'Copy Login Text'}
                </button>

                <button
                  type="button"
                  onClick={() => setCredentialsModalChemist(null)}
                  className="btn btn-outline"
                  style={{ padding: '8px 16px', fontSize: '0.8rem' }}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* PTR & COMPANY-WISE RESTRICTION MODAL (Before Approve & Edit Access) */}
      {ptrModal && createPortal(
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.72)',
            zIndex: 99999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'auto',
            padding: '16px',
            backdropFilter: 'blur(4px)',
          }}
          onClick={() => !actionLoading && setPtrModal(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="np-modal-shell"
            style={{
              backgroundColor: 'var(--bg-surface, #ffffff)',
              color: 'var(--text-dark, #0f172a)',
              borderRadius: '14px',
              width: '100%',
              maxWidth: '580px',
              maxHeight: 'calc(100vh - 32px)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.4)',
              border: '1px solid var(--border-light, #e2e8f0)',
              margin: '0 auto',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div style={{
              padding: '16px 20px',
              borderBottom: '1px solid var(--border-light, #e2e8f0)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: ptrModal.mode === 'approve'
                ? 'linear-gradient(135deg, #065f46 0%, #059669 100%)'
                : 'linear-gradient(135deg, #0f3d6c 0%, #1d4ed8 100%)',
              color: '#ffffff',
            }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Lock size={17} />
                  {ptrModal.mode === 'approve' ? 'Approve Chemist — PTR & Company Access' : 'PTR & Company-wise Access Settings'}
                </h3>
                <div style={{ fontSize: '0.8rem', opacity: 0.9, marginTop: '2px' }}>
                  {ptrModal.chemist?.companyName || ptrModal.chemist?.name} ({ptrModal.chemist?.email})
                </div>
              </div>
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => setPtrModal(null)}
                style={{ background: 'rgba(255,255,255,0.18)', border: 'none', color: '#fff', borderRadius: '8px', width: '32px', height: '32px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Body */}
            <div style={{ padding: '18px 20px', overflowY: 'auto', overscrollBehavior: 'contain', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* 1. Global PTR Visibility Option */}
              <div style={{
                padding: '14px',
                borderRadius: '10px',
                border: ptrModal.hidePtr ? '1.5px solid #ef4444' : '1.5px solid #10b981',
                backgroundColor: ptrModal.hidePtr ? 'rgba(239, 68, 68, 0.06)' : 'rgba(16, 185, 129, 0.06)',
              }}>
                <div style={{ fontSize: '0.86rem', fontWeight: '800', marginBottom: '8px', color: 'var(--text-dark)' }}>
                  1. Global PTR Rate Visibility (All Products)
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <button
                    type="button"
                    onClick={() => setPtrModal((prev) => ({ ...prev, hidePtr: false }))}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '8px',
                      border: !ptrModal.hidePtr ? '2px solid #10b981' : '1px solid var(--border-medium, #cbd5e1)',
                      backgroundColor: !ptrModal.hidePtr ? '#ecfdf5' : 'var(--bg-surface, #fff)',
                      color: !ptrModal.hidePtr ? '#065f46' : 'var(--text-medium)',
                      fontWeight: '700',
                      fontSize: '0.82rem',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <div>Show PTR Rate</div>
                    <div style={{ fontSize: '0.72rem', fontWeight: '500', opacity: 0.85, marginTop: '2px' }}>
                      Wholesale PTR shown &amp; billed at PTR
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPtrModal((prev) => ({ ...prev, hidePtr: true }))}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '8px',
                      border: ptrModal.hidePtr ? '2px solid #ef4444' : '1px solid var(--border-medium, #cbd5e1)',
                      backgroundColor: ptrModal.hidePtr ? '#fef2f2' : 'var(--bg-surface, #fff)',
                      color: ptrModal.hidePtr ? '#991b1b' : 'var(--text-medium)',
                      fontWeight: '700',
                      fontSize: '0.82rem',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <div>Hide PTR Completely</div>
                    <div style={{ fontSize: '0.72rem', fontWeight: '500', opacity: 0.85, marginTop: '2px' }}>
                      Only MRP shown &amp; billed at MRP (GST incl.)
                    </div>
                  </button>
                </div>
              </div>

              {/* 2. Company-wise PTR Restriction (Multi-Select) */}
              <div style={{
                padding: '14px',
                borderRadius: '10px',
                border: '1px solid var(--border-light, #e2e8f0)',
                backgroundColor: 'var(--bg-surface-alt, #f8fafc)',
                opacity: ptrModal.hidePtr ? 0.55 : 1,
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
                  <div>
                    <div style={{ fontSize: '0.86rem', fontWeight: '800', color: 'var(--text-dark)' }}>
                      2. Company-wise PTR Hide (Multiple Companies)
                    </div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-medium)' }}>
                      {ptrModal.hidePtr
                        ? 'Global PTR is already hidden for all companies.'
                        : 'Select companies whose PTR should be HIDDEN for this chemist (billed at MRP).'}
                    </div>
                  </div>
                  <span style={{
                    fontSize: '0.74rem',
                    fontWeight: '800',
                    padding: '3px 9px',
                    borderRadius: '999px',
                    backgroundColor: ptrModal.hiddenPtrCompanies.length > 0 ? '#fef3c7' : '#e2e8f0',
                    color: ptrModal.hiddenPtrCompanies.length > 0 ? '#92400e' : '#475569',
                  }}>
                    {ptrModal.hiddenPtrCompanies.length} Selected
                  </span>
                </div>

                {/* Selected Company Chips (Scrollable so modal doesn't grow tall) */}
                {ptrModal.hiddenPtrCompanies.length > 0 && (
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignContent: 'flex-start',
                      gap: '6px',
                      marginBottom: '10px',
                      maxHeight: '84px',
                      overflowY: 'auto',
                      overscrollBehavior: 'contain',
                      padding: '4px 2px',
                    }}
                  >
                    {ptrModal.hiddenPtrCompanies.map((comp) => (
                      <span
                        key={comp}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          fontSize: '0.74rem',
                          fontWeight: '700',
                          backgroundColor: '#fffbeb',
                          color: '#92400e',
                          border: '1px solid #fcd34d',
                          borderRadius: '999px',
                          padding: '2px 8px',
                        }}
                      >
                        {comp}
                        <button
                          type="button"
                          disabled={ptrModal.hidePtr}
                          onClick={() =>
                            setPtrModal((prev) => ({
                              ...prev,
                              hiddenPtrCompanies: prev.hiddenPtrCompanies.filter((x) => x.toLowerCase() !== comp.toLowerCase()),
                            }))
                          }
                          style={{ background: 'none', border: 'none', color: '#b45309', cursor: 'pointer', padding: 0, display: 'flex', alignItems: 'center' }}
                          aria-label={`Remove ${comp}`}
                        >
                          <X size={12} />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                                {/* Search + Select All / Clear */}
                <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
                  <input
                    type="text"
                    disabled={ptrModal.hidePtr}
                    placeholder="Search company name..."
                    value={ptrModal.companySearch}
                    onChange={(e) => setPtrModal((prev) => ({ ...prev, companySearch: e.target.value }))}
                    style={{
                      flex: 1,
                      padding: '7px 10px',
                      borderRadius: '7px',
                      border: '1px solid var(--border-medium, #cbd5e1)',
                      fontSize: '0.82rem',
                      backgroundColor: 'var(--bg-input, #ffffff)',
                      color: 'var(--text-dark, #0f172a)',
                    }}
                  />
                  <button
                    type="button"
                    disabled={ptrModal.hidePtr}
                    onClick={() => {
                      const filtered = allCompanies.filter((co) => !ptrModal.companySearch.trim() || co.toLowerCase().includes(ptrModal.companySearch.trim().toLowerCase()));
                      setPtrModal((prev) => ({
                        ...prev,
                        hiddenPtrCompanies: [...new Set([...prev.hiddenPtrCompanies, ...filtered])],
                      }));
                    }}
                    className="btn btn-outline"
                    style={{ padding: '6px 10px', fontSize: '0.76rem', fontWeight: '700' }}
                  >
                    Select All Visible
                  </button>
                  <button
                    type="button"
                    disabled={ptrModal.hidePtr}
                    onClick={() => setPtrModal((prev) => ({ ...prev, hiddenPtrCompanies: [] }))}
                    className="btn btn-outline"
                    style={{ padding: '6px 10px', fontSize: '0.76rem', fontWeight: '700' }}
                  >
                    Clear All
                  </button>
                </div>

                {/* Scrollable Multi-select Checkbox List */}
                <div style={{
                  maxHeight: '200px',
                  overflowY: 'auto',
                  overscrollBehavior: 'contain',
                  border: '1px solid var(--border-light, #e2e8f0)',
                  borderRadius: '8px',
                  backgroundColor: 'var(--bg-surface, #ffffff)',
                  padding: '6px',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))',
                  gap: '4px',
                }}>
                  {allCompanies
                    .filter((co) => !ptrModal.companySearch.trim() || co.toLowerCase().includes(ptrModal.companySearch.trim().toLowerCase()))
                    .map((co) => {
                      const isChecked = ptrModal.hiddenPtrCompanies.some((x) => x.toLowerCase() === co.toLowerCase());
                      return (
                        <label
                          key={co}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '7px',
                            padding: '6px 8px',
                            borderRadius: '6px',
                            cursor: ptrModal.hidePtr ? 'not-allowed' : 'pointer',
                            fontSize: '0.8rem',
                            fontWeight: isChecked ? '700' : '500',
                            backgroundColor: isChecked ? 'rgba(245, 158, 11, 0.12)' : 'transparent',
                            color: isChecked ? '#92400e' : 'var(--text-dark)',
                          }}
                        >
                          <input
                            type="checkbox"
                            disabled={ptrModal.hidePtr}
                            checked={isChecked}
                            onChange={() => {
                              setPtrModal((prev) => {
                                const exists = prev.hiddenPtrCompanies.some((x) => x.toLowerCase() === co.toLowerCase());
                                return {
                                  ...prev,
                                  hiddenPtrCompanies: exists
                                    ? prev.hiddenPtrCompanies.filter((x) => x.toLowerCase() !== co.toLowerCase())
                                    : [...prev.hiddenPtrCompanies, co],
                                };
                              });
                            }}
                          />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{co}</span>
                        </label>
                      );
                    })}
                  {allCompanies.length === 0 && (
                    <div style={{ gridColumn: '1 / -1', padding: '12px', textAlign: 'center', fontSize: '0.8rem', color: 'var(--text-light)' }}>
                      No companies found in catalog.
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div style={{
              padding: '14px 20px',
              borderTop: '1px solid var(--border-light, #e2e8f0)',
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '10px',
              backgroundColor: 'var(--bg-surface-alt, #f8fafc)',
            }}>
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => setPtrModal(null)}
                className="btn btn-outline"
                style={{ padding: '9px 16px', fontSize: '0.85rem', fontWeight: '700' }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionLoading}
                onClick={() => {
                  if (ptrModal.mode === 'approve') {
                    executeApprove(ptrModal.chemist, {
                      hidePtr: ptrModal.hidePtr,
                      hiddenPtrCompanies: ptrModal.hiddenPtrCompanies,
                    });
                  } else {
                    executeUpdatePtrSettings();
                  }
                }}
                className="btn"
                style={{
                  padding: '9px 18px',
                  fontSize: '0.86rem',
                  fontWeight: '800',
                  backgroundColor: ptrModal.mode === 'approve' ? '#16a34a' : '#1d4ed8',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <CheckCircle2 size={16} />
                {actionLoading
                  ? 'Saving...'
                  : ptrModal.mode === 'approve'
                  ? 'Confirm & Approve Chemist'
                  : 'Save PTR Settings'}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

    </div>
  );
}
