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
  Save,
  X,
  FileText,
  MapPin,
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

export default function AdminServicesHub({
  activeServiceKey = 'manufacturing',
  onSelectService,
  enquiries = [],
  careers = [],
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
  const [routing, setRouting] = useState({
    manufacturing: { notifyEmail: 'info@niyanshpharma.com', autoAckUser: true },
    partner: { notifyEmail: 'info@niyanshpharma.com', autoAckUser: true },
    supplier: { notifyEmail: 'info@niyanshpharma.com', autoAckUser: true },
    career: { notifyEmail: 'info@niyanshpharma.com', autoAckUser: true },
  });
  const [savingRouting, setSavingRouting] = useState(false);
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
  const activeRule = routing[activeMeta.key] || { notifyEmail: 'info@niyanshpharma.com', autoAckUser: true };

  const getAuthHeaders = (includeJson = false) => {
    const activeToken = token || localStorage.getItem('niyansh_admin_token') || '';
    return {
      ...(includeJson ? { 'Content-Type': 'application/json' } : {}),
      ...(activeToken ? { Authorization: `Bearer ${activeToken}` } : {}),
    };
  };

  const fetchRouting = async () => {
    const activeToken = token || localStorage.getItem('niyansh_admin_token') || '';
    if (!activeToken) return;
    try {
      const res = await fetch('/api/settings/services-email-routing', {
        headers: getAuthHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success && data.data) {
        setRouting(data.data);
      }
    } catch (_) {}
  };

  useEffect(() => {
    fetchRouting();
  }, [token]);

  useEffect(() => {
    setSearchTerm('');
    setStatusFilter('All');
    setConfirmDeleteId(null);
  }, [activeServiceKey]);

  const counts = useMemo(
    () => ({
      manufacturing: enquiries.filter((e) => e.type === 'Manufacturing').length,
      partner: enquiries.filter((e) => e.type === 'Partner').length,
      supplier: enquiries.filter((e) => e.type === 'Supplier').length,
      career: careers.length,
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

  const handleSaveRouting = async (e) => {
    e?.preventDefault?.();
    setSavingRouting(true);
    try {
      const res = await fetch('/api/settings/services-email-routing', {
        method: 'PUT',
        headers: getAuthHeaders(true),
        body: JSON.stringify(routing),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        showToast?.(data.message || 'Failed to save service email routing', 'error');
        return;
      }
      if (data.data) setRouting(data.data);
      showToast?.(`Email routing saved for ${activeMeta.title}!`, 'success');
    } catch (err) {
      showToast?.('Error saving email routing: ' + err.message, 'error');
    } finally {
      setSavingRouting(false);
    }
  };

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
    await Promise.allSettled([onRefreshData?.(), fetchRouting()]);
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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Top Title & Quick Service Switcher */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
        <div>
          <h2 style={{ fontSize: '1.6rem', fontWeight: '800', color: 'var(--primary-blue)', margin: '0 0 4px 0', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <ActiveIcon size={24} color={activeMeta.accent} />
            <span>Services • {activeMeta.title}</span>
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

      {/* 4 Dedicated Service Menu Tabs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px' }}>
        {Object.values(SERVICE_META).map((svc) => {
          const Icon = svc.icon;
          const isActive = svc.key === activeMeta.key;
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
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                <div style={{ width: '34px', height: '34px', borderRadius: '8px', backgroundColor: isActive ? svc.accent : 'rgba(148, 163, 184, 0.16)', color: isActive ? '#fff' : svc.accent, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <Icon size={17} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.86rem', fontWeight: '800', color: 'var(--text-dark)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {svc.title}
                  </div>
                  <div style={{ fontSize: '0.73rem', color: 'var(--text-light)' }}>
                    {routing[svc.key]?.notifyEmail || 'info@niyanshpharma.com'}
                  </div>
                </div>
              </div>
              <span className="tabular-nums" style={{ padding: '2px 9px', borderRadius: '999px', fontSize: '0.78rem', fontWeight: '800', backgroundColor: isActive ? svc.accent : 'rgba(100,116,139,0.14)', color: isActive ? '#fff' : 'var(--text-dark)' }}>
                {counts[svc.key] || 0}
              </span>
            </button>
          );
        })}
      </div>

      {/* Separate Email Routing Settings for This Service */}
      <form
        onSubmit={handleSaveRouting}
        className="card"
        style={{
          padding: '16px 20px',
          borderLeft: `4px solid ${activeMeta.accent}`,
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '14px',
        }}
      >
        <div style={{ flex: '1 1 280px' }}>
          <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: '800', color: 'var(--text-medium)', textTransform: 'uppercase', marginBottom: '6px' }}>
            {activeMeta.title} — Dedicated Alert Recipient Email(s)
          </label>
          <input
            type="text"
            value={activeRule.notifyEmail || ''}
            onChange={(e) =>
              setRouting((prev) => ({
                ...prev,
                [activeMeta.key]: { ...(prev[activeMeta.key] || {}), notifyEmail: e.target.value },
              }))
            }
            placeholder="info@niyanshpharma.com (comma-separated for multiple)"
            style={{
              width: '100%',
              padding: '9px 12px',
              borderRadius: '8px',
              border: '1px solid var(--border-medium, #cbd5e1)',
              backgroundColor: 'var(--bg-input)',
              color: 'var(--text-dark)',
              fontSize: '0.88rem',
            }}
          />
        </div>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '9px 12px', borderRadius: '8px', border: '1px solid var(--border-light)', cursor: 'pointer', fontSize: '0.84rem', fontWeight: '600', color: 'var(--text-dark)' }}>
          <input
            type="checkbox"
            checked={activeRule.autoAckUser !== false}
            onChange={(e) =>
              setRouting((prev) => ({
                ...prev,
                [activeMeta.key]: { ...(prev[activeMeta.key] || {}), autoAckUser: e.target.checked },
              }))
            }
          />
          <span>Auto-send Confirmation Email to User</span>
        </label>

        <button
          type="submit"
          disabled={savingRouting}
          className="btn btn-primary"
          style={{ padding: '9px 18px', fontSize: '0.85rem', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
        >
          <Save size={15} />
          <span>{savingRouting ? 'Saving...' : 'Save Mail Routing'}</span>
        </button>
      </form>

      {/* Search & Status Filter */}
      <div className="card" style={{ padding: '14px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ position: 'relative', flex: '1 1 280px' }}>
          <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={`Search ${activeMeta.title} by name, phone, email, or details...`}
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

      {/* Active Service Submissions List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {itemsForActiveService.length === 0 ? (
          <div className="card" style={{ padding: '48px 20px', textAlign: 'center', color: 'var(--text-light)' }}>
            No {activeMeta.title} submissions found yet.
          </div>
        ) : (
          itemsForActiveService.map((item) => {
            const currentStatus = item.status || 'Pending';
            const cleanPhone = String(item.phone || '').replace(/\D/g, '').slice(-10);
            const isCareer = activeMeta.key === 'career';
            const resumeUrl = item.resumePath
              ? item.resumePath.startsWith('http')
                ? item.resumePath
                : item.resumePath
              : '';

            return (
              <div
                key={item._id}
                className="card"
                style={{
                  padding: '20px 22px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '14px',
                  borderLeft: `4px solid ${activeMeta.accent}`,
                }}
              >
                {/* Header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', borderBottom: '1px solid var(--border-light, #e2e8f0)', paddingBottom: '12px' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: '1.1rem', color: 'var(--text-dark)' }}>{item.name}</strong>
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
                      {item.lastEmailedAt && (
                        <span style={{ fontSize: '0.72rem', fontWeight: '700', padding: '2px 8px', borderRadius: '999px', backgroundColor: 'rgba(16, 185, 129, 0.14)', color: '#047857', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <CheckCircle2 size={12} /> Replied by Mail
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-light)', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '5px' }}>
                      <Clock size={12} /> Submitted: {formatIstDate(item.createdAt)}
                    </div>
                  </div>

                  {/* Actions */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    {item.email && (
                      <button
                        type="button"
                        onClick={() => handleOpenReplyModal(item)}
                        className="btn btn-primary"
                        style={{ padding: '6px 12px', fontSize: '0.8rem', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                      >
                        <Mail size={14} /> Send Email Reply
                      </button>
                    )}

                    {cleanPhone && (
                      <a
                        href={`https://wa.me/91${cleanPhone}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn"
                        style={{ padding: '6px 12px', fontSize: '0.8rem', fontWeight: '700', backgroundColor: '#25D366', color: '#fff', border: 'none', borderRadius: '8px', display: 'inline-flex', alignItems: 'center', gap: '5px', textDecoration: 'none' }}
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
                        padding: '6px 10px',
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

                {/* Details Grid */}
                <div className="admin-form-grid-2-1" style={{ gap: '16px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '7px', fontSize: '0.85rem' }}>
                    {cleanPhone && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Phone size={14} color="#0c3d6c" />
                        <a href={`tel:${cleanPhone}`} style={{ fontWeight: '700', color: 'var(--primary-blue)' }}>+91 {cleanPhone}</a>
                      </div>
                    )}
                    {item.email && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Mail size={14} color="#0284c7" />
                        <a href={`mailto:${item.email}`} style={{ color: '#0284c7', fontWeight: '600', wordBreak: 'break-all' }}>{item.email}</a>
                      </div>
                    )}
                    {item.address && (
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px', color: 'var(--text-medium)' }}>
                        <MapPin size={14} style={{ flexShrink: 0, marginTop: '2px' }} />
                        <span>{item.address}</span>
                      </div>
                    )}
                    {isCareer && item.experience && (
                      <div>
                        <strong>Experience:</strong> {item.experience}
                      </div>
                    )}
                    {resumeUrl && (
                      <a
                        href={resumeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#0f766e', fontWeight: '700', textDecoration: 'underline', marginTop: '2px' }}
                      >
                        <FileText size={14} /> View / Download Resume <ExternalLink size={12} />
                      </a>
                    )}
                    {!isCareer && item.attachment && (
                      <a
                        href={item.attachment}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#0284c7', fontWeight: '700', textDecoration: 'underline', marginTop: '2px' }}
                      >
                        <FileText size={14} /> View Product Portfolio <ExternalLink size={12} />
                      </a>
                    )}
                  </div>

                  <div style={{ borderLeft: '2px solid var(--border-light, #f1f5f9)', paddingLeft: '16px' }}>
                    <strong style={{ fontSize: '0.82rem', display: 'block', marginBottom: '5px', color: 'var(--text-dark)' }}>
                      {isCareer ? 'Cover Letter / Summary:' : 'Submitted Specifications & Message:'}
                    </strong>
                    <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-medium)', whiteSpace: 'pre-line', lineHeight: '1.55' }}>
                      {isCareer ? (item.coverLetter || 'No cover letter provided.') : (item.message || '—')}
                    </p>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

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
