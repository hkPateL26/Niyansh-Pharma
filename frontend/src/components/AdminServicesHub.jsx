import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Factory,
  Handshake,
  Shield,
  Briefcase,
  Mail,
  Send,
  Phone,
  Search,
  RefreshCw,
  Trash2,
  MessageSquare,
  ExternalLink,
  CheckCircle2,
  Clock,
  X,
  FileText,
  MapPin,
  Download,
  Building2,
} from 'lucide-react';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

const SERVICE_META = {
  manufacturing: {
    key: 'manufacturing',
    tabId: 'service-manufacturing',
    title: 'Contract Manufacturing',
    subtitle: 'Third-party & institutional manufacturing formulations and batch enquiries.',
    enquiryType: 'Manufacturing',
    icon: Factory,
    accent: '#0c3d6c',
    replyDefaultSubject: 'Contract Manufacturing Quotation & Batch Feasibility — Niyansh Pharma',
  },
  partner: {
    key: 'partner',
    tabId: 'service-partner',
    title: 'Distribution & Supply',
    subtitle: 'Wholesale distributor, stockist, and B2B pharmacy partnership requests.',
    enquiryType: 'Partner',
    icon: Handshake,
    accent: '#059669',
    replyDefaultSubject: 'Wholesale Distribution & Supply Partnership — Niyansh Pharma',
  },
  supplier: {
    key: 'supplier',
    tabId: 'service-supplier',
    title: 'Third Party Manufacturing',
    subtitle: 'Manufacturer & brand onboarding submissions with product portfolios.',
    enquiryType: 'Supplier',
    icon: Shield,
    accent: '#0284c7',
    replyDefaultSubject: 'Supplier / Third Party Onboarding Review — Niyansh Pharma',
  },
  career: {
    key: 'career',
    tabId: 'service-career',
    title: 'Career With Us',
    subtitle: 'Job applications, candidate resumes, and HR interview communications.',
    enquiryType: null,
    icon: Briefcase,
    accent: '#0f766e',
    replyDefaultSubject: 'Regarding Your Job Application — Niyansh Pharma HR Desk',
  },
};

const NOTE_KEYS = new Set(['NOTES', 'NOTE', 'MESSAGE', 'COMMENTS', 'ADDITIONAL NOTES', 'PORTFOLIO DETAILS', 'REMARKS']);
const LINK_KEYS = new Set(['PORTFOLIO LINK', 'ATTACHMENT', 'RESUME', 'DOCUMENT LINK', 'WEBSITE']);

const FIELD_LABEL_MAP = {
  COMPANY: 'Company Name',
  'DISTRIBUTOR NAME': 'Distributor / Agency',
  'STORE/HOSPITAL NAME': 'Store / Hospital Name',
  'OWNER/CONTACT PERSON': 'Owner / Contact Person',
  'CONTACT PERSON': 'Contact Person',
  DESIGNATION: 'Designation',
  'REQUESTED FORMULATIONS': 'Requested Formulations',
  'ESTIMATED BATCH SIZE': 'Estimated Batch Size',
  'DRUG LICENSE': 'Drug License No.',
  GSTIN: 'GSTIN',
  'PORTFOLIO FILE': 'Uploaded File',
  'PORTFOLIO DETAILS': 'Portfolio Summary',
};

function formatFieldLabel(rawKey) {
  const upper = rawKey.trim().toUpperCase();
  if (FIELD_LABEL_MAP[upper]) return FIELD_LABEL_MAP[upper];
  return upper
    .toLowerCase()
    .replace(/(?:^|\s|\/)\S/g, (m) => m.toUpperCase());
}

/**
 * Parses semi-structured "KEY: VALUE" multi-line form submissions into crisp labeled
 * spec items + extracted note text + downloadable attachment link, stripping empty blanks
 * and raw inline data:base64 strings.
 */
function parseStructuredSubmission(rawText = '', fallbackAttachment = '') {
  const fields = [];
  const noteParts = [];
  let embeddedDataUrl = '';
  let embeddedExternalUrl = '';
  let fileNameHint = '';

  const lines = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
  let activeNoteMode = false;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!trimmed) {
      if (activeNoteMode && noteParts.length > 0 && noteParts[noteParts.length - 1] !== '') {
        noteParts.push('');
      }
      continue;
    }

    const colonIdx = trimmed.indexOf(':');
    const maybeKey = colonIdx > 0 ? trimmed.slice(0, colonIdx).trim() : '';
    const isLikelyHeaderKey =
      colonIdx > 1 &&
      colonIdx <= 42 &&
      /^[A-Za-z0-9\s/()&-]+$/.test(maybeKey);

    if (isLikelyHeaderKey) {
      const upperKey = maybeKey.toUpperCase();
      const val = trimmed.slice(colonIdx + 1).trim();

      if (NOTE_KEYS.has(upperKey)) {
        activeNoteMode = true;
        if (val) {
          if (upperKey === 'PORTFOLIO DETAILS') {
            fields.push({ key: upperKey, label: formatFieldLabel(upperKey), value: val });
          } else {
            noteParts.push(val);
          }
        }
        continue;
      }

      activeNoteMode = false;
      if (!val) continue; // Skip empty fields cleanly

      if (val.startsWith('data:')) {
        embeddedDataUrl = val;
        continue;
      }

      if (LINK_KEYS.has(upperKey) && /^https?:\/\//i.test(val)) {
        embeddedExternalUrl = val;
        continue;
      }

      if (upperKey === 'PORTFOLIO FILE') {
        fileNameHint = val;
      }

      fields.push({
        key: upperKey,
        label: formatFieldLabel(upperKey),
        value: val,
      });
    } else if (activeNoteMode) {
      if (!trimmed.startsWith('data:')) {
        noteParts.push(trimmed);
      } else {
        embeddedDataUrl = trimmed;
      }
    } else if (!trimmed.startsWith('data:')) {
      noteParts.push(trimmed);
    }
  }

  const finalAttachment =
    fallbackAttachment && String(fallbackAttachment).trim()
      ? String(fallbackAttachment).trim()
      : embeddedDataUrl || embeddedExternalUrl;

  return {
    fields,
    notes: noteParts.join('\n').trim(),
    attachmentUrl: finalAttachment,
    fileNameHint,
  };
}

function openOrDownloadAttachment(url, suggestedName = 'portfolio-document') {
  if (!url) return;
  if (!url.startsWith('data:')) {
    window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }
  try {
    const [header, b64] = url.split(',');
    const mimeMatch = header.match(/data:([^;]+)/);
    const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
    const binary = atob(b64 || '');
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: mime });
    const objectUrl = URL.createObjectURL(blob);
    const opened = window.open(objectUrl, '_blank', 'noopener,noreferrer');
    if (!opened) {
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = suggestedName || 'document.pdf';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
    setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
  } catch (_) {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export default function AdminServicesHub({
  activeServiceKey = 'manufacturing',
  onSelectService,
  enquiries = [],
  careers = [],
  unseenCounts = {},
  token,
  showToast,
  onUpdateEnquiryStatus,
  onEnquiryUpdated,
  onCareerUpdated,
  onDeleteEnquiryDirect,
  onDeleteCareerDirect,
  onRefreshData,
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [replyModalItem, setReplyModalItem] = useState(null);
  const [replySubject, setReplySubject] = useState('');
  const [replyMessage, setReplyMessage] = useState('');
  const [replyNextStatus, setReplyNextStatus] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useBodyScrollLock(Boolean(replyModalItem));

  const activeMeta = SERVICE_META[activeServiceKey] || SERVICE_META.manufacturing;
  const ActiveIcon = activeMeta.icon;

  const getAuthHeaders = (includeJson = false) => {
    const activeToken = token || localStorage.getItem('niyansh_admin_token') || '';
    return {
      ...(includeJson ? { 'Content-Type': 'application/json' } : {}),
      ...(activeToken ? { Authorization: `Bearer ${activeToken}` } : {}),
    };
  };

  useEffect(() => {
    setSearchTerm('');
    setStatusFilter('All');
    setCurrentPage(1);
    setConfirmDeleteId(null);
  }, [activeServiceKey]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, statusFilter, pageSize]);

  const counts = useMemo(
    () => ({
      manufacturing: enquiries.filter((e) => e.type === 'Manufacturing').length,
      partner: enquiries.filter((e) => e.type === 'Partner').length,
      supplier: enquiries.filter((e) => e.type === 'Supplier').length,
      career: careers.length,
    }),
    [enquiries, careers]
  );

  const pendingCounts = useMemo(
    () => ({
      manufacturing: enquiries.filter((e) => e.type === 'Manufacturing' && (e.status || 'Pending') === 'Pending').length,
      partner: enquiries.filter((e) => e.type === 'Partner' && (e.status || 'Pending') === 'Pending').length,
      supplier: enquiries.filter((e) => e.type === 'Supplier' && (e.status || 'Pending') === 'Pending').length,
      career: careers.filter((c) => (c.status || 'Pending') === 'Pending').length,
    }),
    [enquiries, careers]
  );

  const itemsForActiveService = useMemo(() => {
    const rawList =
      activeMeta.key === 'career'
        ? careers
        : enquiries.filter((e) => e.type === activeMeta.enquiryType);

    const q = searchTerm.trim().toLowerCase();
    return rawList.filter((item) => {
      const status = item.status || 'Pending';
      if (statusFilter !== 'All' && status !== statusFilter) return false;
      if (!q) return true;
      return (
        (item.name || '').toLowerCase().includes(q) ||
        (item.email || '').toLowerCase().includes(q) ||
        (item.phone || '').toLowerCase().includes(q) ||
        (item.position || '').toLowerCase().includes(q) ||
        (item.address || '').toLowerCase().includes(q) ||
        (item.message || '').toLowerCase().includes(q)
      );
    });
  }, [activeMeta, careers, enquiries, searchTerm, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(itemsForActiveService.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedItems = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return itemsForActiveService.slice(start, start + pageSize);
  }, [itemsForActiveService, safePage, pageSize]);

  const handleOpenReplyModal = (item) => {
    setReplyModalItem(item);
    setReplySubject(
      activeMeta.key === 'career'
        ? `Regarding Your Application for ${item.position || 'Open Role'} — Niyansh Pharma`
        : `${activeMeta.replyDefaultSubject}`
    );
    setReplyMessage(
      activeMeta.key === 'career'
        ? `Thank you for applying for the ${item.position || ''} position at Niyansh Pharma. Our HR team has reviewed your profile and would like to schedule a discussion with you.`
        : `Thank you for your ${activeMeta.title} enquiry with Niyansh Pharma. Our team has reviewed your requirements and would like to connect with you.`
    );
    setReplyNextStatus(activeMeta.key === 'career' ? 'Reviewed' : 'Contacted');
  };

  const handleSendReplyEmail = async (e) => {
    e.preventDefault();
    if (!replyModalItem) return;
    setSendingReply(true);
    try {
      const endpoint =
        activeMeta.key === 'career'
          ? `/api/careers/${replyModalItem._id}/reply-email`
          : `/api/enquiries/${replyModalItem._id}/reply-email`;

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: getAuthHeaders(true),
        body: JSON.stringify({
          to: replyModalItem.email,
          subject: replySubject,
          message: replyMessage,
          nextStatus: replyNextStatus,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        showToast?.(data.message || 'Failed to send reply email', 'error');
        return;
      }

      if (activeMeta.key === 'career' && data.career) {
        onCareerUpdated?.(data.career);
      } else if (data.enquiry) {
        onEnquiryUpdated?.(data.enquiry);
      }

      showToast?.(data.message || `Email sent to ${replyModalItem.email}!`, 'success');
      setReplyModalItem(null);
    } catch (err) {
      showToast?.('Error sending email: ' + err.message, 'error');
    } finally {
      setSendingReply(false);
    }
  };

  const handleCareerStatusChange = async (careerId, nextStatus) => {
    try {
      const res = await fetch(`/api/careers/${careerId}`, {
        method: 'PUT',
        headers: getAuthHeaders(true),
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success && data.career) {
        onCareerUpdated?.(data.career);
        showToast?.(`Application marked as ${nextStatus}`, 'success');
      } else {
        showToast?.(data.message || 'Failed to update status', 'error');
      }
    } catch (err) {
      showToast?.('Error updating status: ' + err.message, 'error');
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    await Promise.allSettled([onRefreshData?.()]);
    setRefreshing(false);
  };

  const statusOptions =
    activeMeta.key === 'career'
      ? ['Pending', 'Reviewed', 'Shortlisted', 'Hired', 'Rejected']
      : ['Pending', 'Contacted', 'Completed'];

  const formatIstDate = (val) => {
    if (!val) return '-';
    const d = new Date(val);
    if (isNaN(d.getTime())) return String(val);
    return d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  };

  const getStatusBadgeStyle = (st) => {
    switch (st) {
      case 'Completed':
      case 'Hired':
        return { bg: 'rgba(16, 185, 129, 0.14)', color: '#047857', border: '#a7f3d0' };
      case 'Contacted':
      case 'Reviewed':
      case 'Shortlisted':
        return { bg: 'rgba(2, 132, 199, 0.12)', color: '#0369a1', border: '#bae6fd' };
      case 'Rejected':
        return { bg: 'rgba(239, 68, 68, 0.12)', color: '#b91c1c', border: '#fecaca' };
      default:
        return { bg: 'rgba(245, 158, 11, 0.14)', color: '#b45309', border: '#fde68a' };
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Sticky Top Header, 4 Service Switcher Cards, Search & Status Filter */}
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
      {/* Top Title & Refresh */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
        <div>
          <h2 style={{ fontSize: '1.6rem', fontWeight: '800', color: 'var(--primary-blue)', margin: '0 0 4px 0', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <ActiveIcon size={24} color={activeMeta.accent} />
            <span>Services &bull; {activeMeta.title}</span>
          </h2>
          <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-medium)' }}>{activeMeta.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          className="btn btn-outline"
          style={{ padding: '8px 15px', fontSize: '0.84rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
          <span>Refresh</span>
        </button>
      </div>

      {/* 4 Dedicated Service Switcher Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px' }}>
        {Object.values(SERVICE_META).map((svc) => {
          const Icon = svc.icon;
          const isActive = svc.key === activeMeta.key;
          const totalCount = counts[svc.key] || 0;
          const pendingCount = pendingCounts[svc.key] || 0;
          const unseen = Number(unseenCounts[svc.tabId] || 0);

          return (
            <button
              key={svc.key}
              type="button"
              onClick={() => onSelectService?.(svc.tabId)}
              className="card"
              style={{
                padding: '13px 15px',
                textAlign: 'left',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                border: isActive ? `2px solid ${svc.accent}` : '1px solid var(--border-light, #e2e8f0)',
                backgroundColor: isActive ? 'rgba(12, 61, 108, 0.06)' : undefined,
                position: 'relative',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                <div style={{ position: 'relative', width: '36px', height: '36px', borderRadius: '9px', backgroundColor: isActive ? svc.accent : 'rgba(148, 163, 184, 0.16)', color: isActive ? '#fff' : svc.accent, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Icon size={17} />
                  {unseen > 0 && !isActive && (
                    <span
                      title={`${unseen} new unread submission(s)`}
                      style={{
                        position: 'absolute',
                        top: '-3px',
                        right: '-3px',
                        width: '10px',
                        height: '10px',
                        borderRadius: '50%',
                        backgroundColor: '#ef4444',
                        border: '2px solid #fff',
                        boxShadow: '0 0 0 2px rgba(239,68,68,0.28)',
                      }}
                    />
                  )}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.86rem', fontWeight: '800', color: 'var(--text-dark)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {svc.title}
                  </div>
                  <div style={{ fontSize: '0.73rem', color: pendingCount > 0 ? '#b45309' : 'var(--text-light)', fontWeight: pendingCount > 0 ? '700' : '500' }}>
                    {pendingCount > 0 ? `${pendingCount} Pending` : 'All caught up'}
                  </div>
                </div>
              </div>
              <span className="tabular-nums" style={{ padding: '2px 9px', borderRadius: '999px', fontSize: '0.78rem', fontWeight: '800', backgroundColor: isActive ? svc.accent : 'rgba(100,116,139,0.14)', color: isActive ? '#fff' : 'var(--text-dark)' }}>
                {totalCount}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search & Status Filter */}
      <div className="card" style={{ padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ position: 'relative', flex: '1 1 280px' }}>
          <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={`Search ${activeMeta.title} by name, company, phone, email, or details...`}
            style={{
              width: '100%',
              padding: '9px 12px 9px 36px',
              borderRadius: '8px',
              border: '1px solid var(--border-medium, #cbd5e1)',
              backgroundColor: 'var(--bg-input)',
              color: 'var(--text-dark)',
              fontSize: '0.88rem',
            }}
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          style={{
            padding: '9px 12px',
            borderRadius: '8px',
            border: '1px solid var(--border-medium, #cbd5e1)',
            backgroundColor: 'var(--bg-input)',
            color: 'var(--text-dark)',
            fontSize: '0.86rem',
            fontWeight: '600',
          }}
        >
          <option value="All">All Statuses ({counts[activeMeta.key] || 0})</option>
          {statusOptions.map((st) => (
            <option key={st} value={st}>{st}</option>
          ))}
        </select>
      </div>
      </div>

      {/* Active Service Submissions List (Scrollable) */}
      <div
        data-lenis-prevent="true"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
          maxHeight: 'min(60dvh, 600px)',
          overflowY: 'auto',
          overscrollBehavior: 'contain',
          paddingRight: '4px',
        }}
      >
        {itemsForActiveService.length === 0 ? (
          <div className="card" style={{ padding: '48px 20px', textAlign: 'center', color: 'var(--text-light)' }}>
            No {activeMeta.title} submissions found yet.
          </div>
        ) : (
          paginatedItems.map((item) => {
            const currentStatus = item.status || 'Pending';
            const cleanPhone = String(item.phone || '').replace(/\D/g, '').slice(-10);
            const isCareer = activeMeta.key === 'career';
            const hasReplied = Boolean(item.lastEmailedAt);
            const stStyle = getStatusBadgeStyle(currentStatus);

            const parsed = isCareer
              ? { fields: [], notes: item.coverLetter || '', attachmentUrl: item.resumePath || '', fileNameHint: 'Resume' }
              : parseStructuredSubmission(item.message, item.attachment);

            const visibleFields = [...parsed.fields];
            if (!isCareer && item.designation && !visibleFields.some((f) => f.key === 'DESIGNATION')) {
              visibleFields.unshift({ key: 'DESIGNATION', label: 'Designation', value: item.designation });
            }

            return (
              <div
                key={item._id}
                className="card"
                style={{
                  padding: '20px 22px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '16px',
                  borderLeft: `4px solid ${hasReplied ? '#10b981' : activeMeta.accent}`,
                }}
              >
                {/* Card Header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', borderBottom: '1px solid var(--border-light, #e2e8f0)', paddingBottom: '12px' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: '1.12rem', color: 'var(--text-dark)' }}>{item.name}</strong>
                      {isCareer && item.position && (
                        <span style={{ fontSize: '0.74rem', fontWeight: '800', padding: '3px 9px', borderRadius: '6px', backgroundColor: 'rgba(15, 118, 110, 0.12)', color: '#0f766e' }}>
                          {item.position}
                        </span>
                      )}
                      {item.designation && (
                        <span style={{ fontSize: '0.74rem', fontWeight: '700', padding: '3px 9px', borderRadius: '6px', backgroundColor: 'rgba(2, 132, 199, 0.1)', color: '#0369a1' }}>
                          {item.designation}
                        </span>
                      )}
                      <span style={{ fontSize: '0.72rem', fontWeight: '800', padding: '2px 9px', borderRadius: '999px', backgroundColor: stStyle.bg, color: stStyle.color, border: `1px solid ${stStyle.border}` }}>
                        {currentStatus}
                      </span>
                      {hasReplied && (
                        <span style={{ fontSize: '0.72rem', fontWeight: '800', padding: '3px 10px', borderRadius: '999px', backgroundColor: '#ecfdf5', color: '#047857', border: '1px solid #6ee7b7', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                          <CheckCircle2 size={12} /> Reply Sent &bull; {formatIstDate(item.lastEmailedAt)}
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-light)', marginTop: '5px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                      <Clock size={12} /> Submitted: {formatIstDate(item.createdAt)}
                    </div>
                  </div>

                  {/* Action Controls */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    {item.email && (
                      <button
                        type="button"
                        onClick={() => handleOpenReplyModal(item)}
                        className={hasReplied ? 'btn btn-outline' : 'btn btn-primary'}
                        style={{
                          padding: '7px 13px',
                          fontSize: '0.8rem',
                          fontWeight: '700',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          ...(hasReplied
                            ? { borderColor: '#10b981', color: '#047857', backgroundColor: 'rgba(16, 185, 129, 0.08)' }
                            : {}),
                        }}
                      >
                        {hasReplied ? <CheckCircle2 size={14} /> : <Mail size={14} />}
                        <span>{hasReplied ? 'Replied ✓ (Send Again)' : 'Send Email Reply'}</span>
                      </button>
                    )}

                    {cleanPhone && (
                      <a
                        href={`https://wa.me/91${cleanPhone}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn"
                        style={{ padding: '7px 13px', fontSize: '0.8rem', fontWeight: '700', backgroundColor: '#25D366', color: '#fff', border: 'none', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '5px', textDecoration: 'none' }}
                      >
                        <MessageSquare size={14} /> WhatsApp
                      </a>
                    )}

                    <select
                      value={currentStatus}
                      onChange={(e) =>
                        isCareer
                          ? handleCareerStatusChange(item._id, e.target.value)
                          : onUpdateEnquiryStatus?.(item._id, e.target.value)
                      }
                      style={{
                        padding: '7px 10px',
                        borderRadius: '6px',
                        fontSize: '0.82rem',
                        fontWeight: '700',
                        border: '1px solid var(--border-medium)',
                        backgroundColor: 'var(--bg-input)',
                        color: 'var(--text-dark)',
                      }}
                    >
                      {statusOptions.map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>

                    {confirmDeleteId === item._id ? (
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                        <button
                          type="button"
                          onClick={async () => {
                            setConfirmDeleteId(null);
                            if (isCareer) {
                              await onDeleteCareerDirect?.(item._id);
                            } else {
                              await onDeleteEnquiryDirect?.(item._id);
                            }
                          }}
                          style={{ backgroundColor: '#dc2626', color: '#fff', border: 'none', borderRadius: '5px', padding: '5px 9px', fontSize: '0.75rem', fontWeight: '700', cursor: 'pointer' }}
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          style={{ backgroundColor: '#f1f5f9', color: '#475569', border: '1px solid #cbd5e1', borderRadius: '5px', padding: '5px 8px', fontSize: '0.75rem', cursor: 'pointer' }}
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item._id)}
                        style={{ color: '#ef4444', background: 'none', border: 'none', cursor: 'pointer', padding: '5px' }}
                        title="Delete entry"
                      >
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                </div>

                {/* Body Grid: Contact Panel (Left) + Structured Specs Cards (Right) */}
                <div className="admin-service-body-grid">
                  {/* Contact Information Box */}
                  <div
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                      padding: '14px',
                      borderRadius: '10px',
                      backgroundColor: 'rgba(148, 163, 184, 0.08)',
                      border: '1px solid var(--border-light, #e2e8f0)',
                      minWidth: 0,
                      fontSize: '0.85rem',
                    }}
                  >
                    <div style={{ fontSize: '0.71rem', fontWeight: '800', letterSpacing: '0.06em', textTransform: 'uppercase', color: 'var(--text-light)' }}>
                      Contact Details
                    </div>

                    {cleanPhone && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Phone size={14} color="#0c3d6c" style={{ flexShrink: 0 }} />
                        <a href={`tel:${cleanPhone}`} style={{ fontWeight: '700', color: 'var(--primary-blue)', whiteSpace: 'nowrap' }}>+91 {cleanPhone}</a>
                      </div>
                    )}

                    {item.email && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                        <Mail size={14} color="#0284c7" style={{ flexShrink: 0 }} />
                        <a href={`mailto:${item.email}`} style={{ color: '#0284c7', fontWeight: '600', overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
                          {item.email}
                        </a>
                      </div>
                    )}

                    {item.address && (
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', color: 'var(--text-medium)', minWidth: 0 }}>
                        <MapPin size={14} style={{ flexShrink: 0, marginTop: '2px', color: '#64748b' }} />
                        <span style={{ overflowWrap: 'anywhere' }}>{item.address}</span>
                      </div>
                    )}

                    {isCareer && item.experience && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', paddingTop: '2px' }}>
                        <Building2 size={14} color="#0f766e" style={{ flexShrink: 0 }} />
                        <span><strong>Experience:</strong> {item.experience}</span>
                      </div>
                    )}

                    {parsed.attachmentUrl && (
                      <button
                        type="button"
                        onClick={() => openOrDownloadAttachment(parsed.attachmentUrl, parsed.fileNameHint || (isCareer ? `${item.name}-resume` : `${item.name}-portfolio.pdf`))}
                        style={{
                          marginTop: '4px',
                          padding: '8px 11px',
                          borderRadius: '8px',
                          border: '1px solid #bae6fd',
                          backgroundColor: '#eff6ff',
                          color: '#0369a1',
                          fontSize: '0.8rem',
                          fontWeight: '700',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '6px',
                          width: '100%',
                        }}
                      >
                        {parsed.attachmentUrl.startsWith('data:') ? <Download size={14} /> : <FileText size={14} />}
                        <span>{isCareer ? 'View / Download Resume' : 'View / Download Portfolio'}</span>
                        <ExternalLink size={12} />
                      </button>
                    )}
                  </div>

                  {/* Structured Specification Grid + Notes */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', minWidth: 0 }}>
                    {isCareer ? (
                      <>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '10px' }}>
                          <div style={{ padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-light, #e2e8f0)', backgroundColor: 'rgba(15, 118, 110, 0.04)' }}>
                            <div style={{ fontSize: '0.69rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-light)', marginBottom: '3px' }}>
                              Applied Position
                            </div>
                            <div style={{ fontSize: '0.88rem', fontWeight: '800', color: '#0f766e' }}>
                              {item.position || '—'}
                            </div>
                          </div>
                          <div style={{ padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-light, #e2e8f0)', backgroundColor: 'rgba(148, 163, 184, 0.06)' }}>
                            <div style={{ fontSize: '0.69rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-light)', marginBottom: '3px' }}>
                              Work Experience
                            </div>
                            <div style={{ fontSize: '0.88rem', fontWeight: '700', color: 'var(--text-dark)' }}>
                              {item.experience || '—'}
                            </div>
                          </div>
                          <div style={{ padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-light, #e2e8f0)', backgroundColor: 'rgba(148, 163, 184, 0.06)' }}>
                            <div style={{ fontSize: '0.69rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-light)', marginBottom: '3px' }}>
                              Resume / CV
                            </div>
                            <div style={{ fontSize: '0.86rem', fontWeight: '700', color: parsed.attachmentUrl ? '#0369a1' : 'var(--text-light)' }}>
                              {parsed.attachmentUrl ? 'Attached ✓' : 'Not uploaded'}
                            </div>
                          </div>
                        </div>

                        <div style={{ padding: '12px 14px', borderRadius: '9px', border: '1px solid var(--border-light, #e2e8f0)', backgroundColor: 'rgba(148, 163, 184, 0.05)' }}>
                          <div style={{ fontSize: '0.71rem', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-light)', marginBottom: '5px' }}>
                            Cover Letter / Applicant Summary
                          </div>
                          <div style={{ fontSize: '0.86rem', color: parsed.notes ? 'var(--text-dark)' : 'var(--text-light)', lineHeight: '1.55', whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>
                            {parsed.notes || 'No additional cover letter written by candidate.'}
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        {visibleFields.length > 0 && (
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: '10px' }}>
                            {visibleFields.map((field, fIdx) => (
                              <div
                                key={`${field.key}-${fIdx}`}
                                style={{
                                  padding: '10px 12px',
                                  borderRadius: '9px',
                                  border: '1px solid var(--border-light, #e2e8f0)',
                                  backgroundColor: 'rgba(148, 163, 184, 0.06)',
                                  minWidth: 0,
                                }}
                              >
                                <div style={{ fontSize: '0.69rem', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-light)', marginBottom: '3px' }}>
                                  {field.label}
                                </div>
                                <div style={{ fontSize: '0.86rem', fontWeight: '700', color: 'var(--text-dark)', overflowWrap: 'anywhere', wordBreak: 'break-word', lineHeight: '1.35' }}>
                                  {field.value}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        {parsed.notes && (
                          <div style={{ padding: '12px 14px', borderRadius: '9px', border: '1px solid var(--border-light, #e2e8f0)', backgroundColor: 'rgba(12, 61, 108, 0.04)' }}>
                            <div style={{ fontSize: '0.71rem', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-light)', marginBottom: '4px' }}>
                              Notes &amp; Message
                            </div>
                            <div style={{ fontSize: '0.86rem', color: 'var(--text-dark)', lineHeight: '1.55', whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>
                              {parsed.notes}
                            </div>
                          </div>
                        )}

                        {visibleFields.length === 0 && !parsed.notes && (
                          <div style={{ padding: '12px 14px', borderRadius: '9px', border: '1px dashed var(--border-light, #cbd5e1)', color: 'var(--text-light)', fontSize: '0.85rem' }}>
                            No additional specifications submitted.
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Official Reply Sent Confirmation Log */}
                {hasReplied && (
                  <div
                    style={{
                      padding: '11px 14px',
                      borderRadius: '9px',
                      backgroundColor: '#ecfdf5',
                      border: '1px solid #a7f3d0',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '3px',
                      fontSize: '0.81rem',
                      color: '#065f46',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', fontWeight: '800' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <CheckCircle2 size={14} color="#059669" />
                        Reply Sent to {item.lastEmailTo || item.email}
                      </span>
                      <span style={{ fontSize: '0.75rem', fontWeight: '700', color: '#047857' }}>
                        {formatIstDate(item.lastEmailedAt)}
                      </span>
                    </div>
                    {item.lastEmailSubject && (
                      <div>
                        <strong>Subject:</strong> {item.lastEmailSubject}
                      </div>
                    )}
                    {item.lastEmailMessage && (
                      <div style={{ color: '#047857', whiteSpace: 'pre-line', overflowWrap: 'anywhere', marginTop: '2px' }}>
                        {item.lastEmailMessage}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {itemsForActiveService.length > 0 && (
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
            Showing <strong>{((safePage - 1) * pageSize) + 1}</strong>–<strong>{Math.min(safePage * pageSize, itemsForActiveService.length)}</strong> of <strong>{itemsForActiveService.length}</strong>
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

      {/* Responsive Reply Email Modal */}
      {replyModalItem && typeof document !== 'undefined' && createPortal(
        <div
          data-lenis-prevent
          data-modal-lock="true"
          role="dialog"
          aria-modal="true"
          onClick={() => setReplyModalItem(null)}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.78)',
            backdropFilter: 'blur(6px)',
            zIndex: 10050,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSendReplyEmail}
            className="card"
            style={{
              width: '100%',
              maxWidth: '540px',
              backgroundColor: 'var(--bg-card, #ffffff)',
              borderRadius: '16px',
              padding: '24px',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
              boxShadow: '0 25px 50px rgba(0,0,0,0.3)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-light)', paddingBottom: '10px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.12rem', fontWeight: '800', color: 'var(--primary-blue)' }}>
                  Reply via Official Email ({activeMeta.title})
                </h3>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-light)' }}>
                  To: {replyModalItem.name} &lt;{replyModalItem.email}&gt;
                </span>
              </div>
              <button type="button" onClick={() => setReplyModalItem(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}>
                <X size={20} />
              </button>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '700', marginBottom: '4px', color: 'var(--text-medium)' }}>Subject *</label>
              <input
                type="text"
                required
                value={replySubject}
                onChange={(e) => setReplySubject(e.target.value)}
                style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', backgroundColor: 'var(--bg-input)', color: 'var(--text-dark)', fontSize: '0.88rem' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '700', marginBottom: '4px', color: 'var(--text-medium)' }}>Message *</label>
              <textarea
                rows={5}
                required
                value={replyMessage}
                onChange={(e) => setReplyMessage(e.target.value)}
                style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', backgroundColor: 'var(--bg-input)', color: 'var(--text-dark)', fontSize: '0.88rem', fontFamily: 'inherit' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '700', marginBottom: '4px', color: 'var(--text-medium)' }}>Update Status After Send</label>
              <select
                value={replyNextStatus}
                onChange={(e) => setReplyNextStatus(e.target.value)}
                style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid var(--border-medium)', backgroundColor: 'var(--bg-input)', color: 'var(--text-dark)', fontSize: '0.86rem' }}
              >
                {statusOptions.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
              <button type="button" onClick={() => setReplyModalItem(null)} className="btn btn-outline" style={{ padding: '8px 16px' }}>
                Cancel
              </button>
              <button type="submit" disabled={sendingReply} className="btn btn-primary" style={{ padding: '8px 18px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <Send size={14} className={sendingReply ? 'animate-spin' : ''} />
                <span>{sendingReply ? 'Sending...' : 'Send Official Email'}</span>
              </button>
            </div>
          </form>
        </div>,
        document.body
      )}
    </div>
  );
}
