import React, { useState, useEffect, useCallback } from 'react';
import {
  Sparkles, Save, Plus, Trash2, RefreshCw, Globe, BarChart3,
  BookOpen, AlertCircle, CheckCircle2, MessageSquare, Mic, Camera
} from 'lucide-react';
import SkeletonLoader from './SkeletonLoader';
import { useLanguage } from '../context/LanguageContext';

export default function AdminAISettings({ token, showToast, showNotification }) {
  const { t } = useLanguage();
  const notify = useCallback(
    (msg, type = 'success') => {
      if (typeof showToast === 'function') showToast(msg, type);
      else if (typeof showNotification === 'function') showNotification(msg, type);
    },
    [showToast, showNotification]
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [geminiEnabled, setGeminiEnabled] = useState(false);
  const [config, setConfig] = useState({
    responseLanguage: 'auto',
    customInstructions: '',
    customKnowledgeDocs: [],
    customSynonyms: [],
    whatsappNumber: '919909923130',
    enableVoice: true,
    enableSlipScanner: true,
  });
  const [analytics, setAnalytics] = useState({
    totalSessions: 0,
    totalQueries: 0,
    languageBreakdown: [],
    topQueries: [],
    unmatchedQueries: [],
    feedbackStats: { helpful: 0, needsImprovement: 0 },
  });

  const [newDoc, setNewDoc] = useState({ title: '', keywords: '', content: '' });
  const [newSyn, setNewSyn] = useState({ alias: '', target: '' });

  const getHeaders = useCallback(() => {
    const authToken = token || localStorage.getItem('niyansh_token') || localStorage.getItem('token');
    return {
      'Content-Type': 'application/json',
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    };
  }, [token]);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cfgRes, anaRes] = await Promise.all([
        fetch('/api/ai/admin/config', { headers: getHeaders() }),
        fetch('/api/ai/admin/analytics', { headers: getHeaders() }),
      ]);
      const cfgData = await cfgRes.json().catch(() => ({}));
      const anaData = await anaRes.json().catch(() => ({}));
      if (cfgRes.ok && cfgData.success) {
        setGeminiEnabled(Boolean(cfgData.geminiEnabled));
        if (cfgData.config) setConfig(cfgData.config);
      }
      if (anaRes.ok && anaData.success && anaData.analytics) {
        setAnalytics(anaData.analytics);
      }
    } catch (err) {
      console.error('Failed to load AI Studio:', err);
    } finally {
      setLoading(false);
    }
  }, [getHeaders]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const handleSaveConfig = async (nextConfig = config) => {
    setSaving(true);
    try {
      const res = await fetch('/api/ai/admin/config', {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify(nextConfig),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Failed to save settings');
      }
      if (data.config) setConfig(data.config);
      notify('AI Studio settings saved & live!', 'success');
    } catch (err) {
      notify(err.message || 'Error saving AI settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddDoc = () => {
    if (!newDoc.title.trim() || !newDoc.content.trim()) {
      notify('Please enter both Title and Answer Content.', 'error');
      return;
    }
    const created = {
      id: `custom_${Date.now()}`,
      title: newDoc.title.trim(),
      keywords: newDoc.keywords
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean),
      content: newDoc.content.trim(),
      enabled: true,
    };
    const nextConfig = {
      ...config,
      customKnowledgeDocs: [...(config.customKnowledgeDocs || []), created],
    };
    setConfig(nextConfig);
    setNewDoc({ title: '', keywords: '', content: '' });
    handleSaveConfig(nextConfig);
  };

  const handleRemoveDoc = (docId) => {
    const nextConfig = {
      ...config,
      customKnowledgeDocs: (config.customKnowledgeDocs || []).filter((d) => d.id !== docId),
    };
    setConfig(nextConfig);
    handleSaveConfig(nextConfig);
  };

  const handleToggleDoc = (docId) => {
    const nextConfig = {
      ...config,
      customKnowledgeDocs: (config.customKnowledgeDocs || []).map((d) =>
        d.id === docId ? { ...d, enabled: d.enabled === false } : d
      ),
    };
    setConfig(nextConfig);
    handleSaveConfig(nextConfig);
  };

  const handleAddSynonym = async (aliasVal = newSyn.alias, targetVal = newSyn.target) => {
    const alias = String(aliasVal || '').trim().toLowerCase();
    const target = String(targetVal || '').trim();
    if (!alias || !target) {
      notify('Enter both Search Term / Alias and Target Medicine / Salt.', 'error');
      return;
    }
    try {
      const res = await fetch('/api/ai/admin/train-synonym', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ alias, target }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.message || 'Failed to train synonym');
      setConfig((prev) => ({ ...prev, customSynonyms: data.customSynonyms || [] }));
      if (aliasVal === newSyn.alias) setNewSyn({ alias: '', target: '' });
      notify(`Trained AI: "${alias}" -> "${target}"`, 'success');
    } catch (err) {
      notify(err.message || 'Failed to train synonym', 'error');
    }
  };

  const handleRemoveSynonym = (synId) => {
    const nextConfig = {
      ...config,
      customSynonyms: (config.customSynonyms || []).filter((s) => s.id !== synId),
    };
    setConfig(nextConfig);
    handleSaveConfig(nextConfig);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Header Card */}
      <div
        className="card"
        style={{
          padding: '20px',
          borderRadius: '14px',
          background: 'linear-gradient(135deg, #0c3d6c 0%, #164e63 100%)',
          color: '#ffffff',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '12px',
              backgroundColor: 'rgba(56, 189, 248, 0.2)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Sparkles size={22} color="#38bdf8" />
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700, color: '#ffffff' }}>
              Niyanshu AI Studio & Knowledge Hub
            </h2>
            <p style={{ margin: '3px 0 0', fontSize: '0.84rem', color: '#cbd5e1' }}>
              Control multilingual mirroring, custom trade rules, live knowledge FAQs, and view chemist search analytics.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '5px 10px',
              borderRadius: '99px',
              fontSize: '0.75rem',
              fontWeight: 700,
              backgroundColor: geminiEnabled ? 'rgba(34, 197, 94, 0.2)' : 'rgba(245, 158, 11, 0.2)',
              color: geminiEnabled ? '#86efac' : '#fde68a',
            }}
          >
            {geminiEnabled ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
            {geminiEnabled ? 'Gemini AI Active' : 'Smart RAG Fallback Mode'}
          </span>

          <button
            type="button"
            onClick={fetchAll}
            disabled={loading}
            className="btn btn-sm"
            style={{
              backgroundColor: 'rgba(255,255,255,0.15)',
              color: '#ffffff',
              border: '1px solid rgba(255,255,255,0.25)',
              borderRadius: '8px',
              padding: '6px 12px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {loading ? (
        <>
          <SkeletonLoader variant="metrics" />
          <SkeletonLoader variant="table" rows={4} />
        </>
      ) : (
      <>
      {/* Analytics KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
        <div className="card" style={{ padding: '16px', borderRadius: '12px' }}>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted, #64748b)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
            <MessageSquare size={14} color="#0284c7" /> Total AI Conversations
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, marginTop: '6px' }}>
            {analytics.totalSessions || 0}
          </div>
        </div>

        <div className="card" style={{ padding: '16px', borderRadius: '12px' }}>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted, #64748b)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
            <BarChart3 size={14} color="#10b981" /> Logged AI Queries
          </div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, marginTop: '6px' }}>
            {analytics.totalQueries || 0}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '4px' }}>
            👍 {analytics.feedbackStats?.helpful || 0} helpful · 👎 {analytics.feedbackStats?.needsImprovement || 0} flagged
          </div>
        </div>

        <div className="card" style={{ padding: '16px', borderRadius: '12px' }}>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted, #64748b)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Globe size={14} color="#8b5cf6" /> Active Languages
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', marginTop: '8px' }}>
            {(analytics.languageBreakdown || []).slice(0, 5).map((l) => (
              <span
                key={l.language}
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: '99px',
                  backgroundColor: 'rgba(2, 132, 199, 0.12)',
                  color: '#0284c7',
                }}
              >
                {String(l.language).toUpperCase()}: {l.count}
              </span>
            ))}
            {(!analytics.languageBreakdown || analytics.languageBreakdown.length === 0) && (
              <span style={{ fontSize: '0.82rem', color: '#64748b' }}>{t('admin.aiSettings.autoMirrorReady', 'Auto-Mirror Ready')}</span>
            )}
          </div>
        </div>
      </div>

      {/* Settings Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '18px' }}>
        {/* Core Behavior Card */}
        <div className="card" style={{ padding: '18px', borderRadius: '12px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Globe size={17} color="#0284c7" /> Language & Assistant Rules
          </h3>

          <div>
            <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '5px' }}>
              Reply Language Policy
            </label>
            <select
              value={config.responseLanguage}
              onChange={(e) => setConfig({ ...config, responseLanguage: e.target.value })}
              style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem' }}
            >
              <option value="auto">{t('admin.aiSettings.langAuto', 'Auto-Mirror User Language & Script (Recommended — All Languages)')}</option>
              <option value="en">{t('admin.aiSettings.langEn', 'Always Reply in English')}</option>
              <option value="gu">{t('admin.aiSettings.langGu', 'Always Reply in Gujarati (ગુજરાતી)')}</option>
              <option value="hi">{t('admin.aiSettings.langHi', 'Always Reply in Hindi (हिन्दी)')}</option>
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '5px' }}>
              WhatsApp Human Support Number (with country code)
            </label>
            <input
              type="text"
              value={config.whatsappNumber}
              onChange={(e) => setConfig({ ...config, whatsappNumber: e.target.value })}
              placeholder="919909923130"
              style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem' }}
            />
          </div>

          <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.84rem', fontWeight: 600, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={config.enableVoice !== false}
                onChange={(e) => setConfig({ ...config, enableVoice: e.target.checked })}
              />
              <Mic size={14} /> Voice Input
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.84rem', fontWeight: 600, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={config.enableSlipScanner !== false}
                onChange={(e) => setConfig({ ...config, enableSlipScanner: e.target.checked })}
              />
              <Camera size={14} /> Bulk Slip Scanner
            </label>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '5px' }}>
              Custom Live Instructions / Seasonal Offers
            </label>
            <textarea
              rows={4}
              value={config.customInstructions}
              onChange={(e) => setConfig({ ...config, customInstructions: e.target.value })}
              placeholder="Example: Minimum wholesale order is ₹2,500. Mention same-day Rajkot dispatch for orders before 5 PM."
              style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', resize: 'vertical' }}
            />
          </div>

          <button
            type="button"
            onClick={() => handleSaveConfig(config)}
            disabled={saving}
            className="btn btn-primary"
            style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '9px 16px', borderRadius: '8px' }}
          >
            <Save size={15} />
            {saving ? 'Saving...' : 'Save AI Rules'}
          </button>
        </div>

        {/* Dynamic Knowledge Base Card */}
        <div className="card" style={{ padding: '18px', borderRadius: '12px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <BookOpen size={17} color="#10b981" /> Dynamic Knowledge FAQs ({(config.customKnowledgeDocs || []).length})
          </h3>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', padding: '10px', borderRadius: '10px', backgroundColor: 'rgba(15, 23, 42, 0.03)', border: '1px solid #e2e8f0' }}>
            <input
              type="text"
              placeholder={t('admin.aiSettings.topicPlaceholder', 'Topic Title (e.g. Return & Expiry Policy)')}
              value={newDoc.title}
              onChange={(e) => setNewDoc({ ...newDoc, title: e.target.value })}
              style={{ padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.84rem' }}
            />
            <input
              type="text"
              placeholder={t('admin.aiSettings.keywordsPlaceholder', 'Keywords (comma separated: return, expiry, damage, credit note)')}
              value={newDoc.keywords}
              onChange={(e) => setNewDoc({ ...newDoc, keywords: e.target.value })}
              style={{ padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.84rem' }}
            />
            <textarea
              rows={2}
              placeholder={t('admin.aiSettings.answerPlaceholder', 'Verified Policy / Answer...')}
              value={newDoc.content}
              onChange={(e) => setNewDoc({ ...newDoc, content: e.target.value })}
              style={{ padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.84rem' }}
            />
            <button
              type="button"
              onClick={handleAddDoc}
              className="btn btn-sm btn-primary"
              style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '6px 12px', borderRadius: '6px' }}
            >
              <Plus size={14} /> Add Knowledge Doc
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '260px', overflowY: 'auto' }}>
            {(config.customKnowledgeDocs || []).length === 0 ? (
              <p style={{ fontSize: '0.82rem', color: '#64748b', margin: '4px 0' }}>
                No custom FAQs added yet. Add return policies, credit terms, or special schemes above!
              </p>
            ) : (
              config.customKnowledgeDocs.map((doc) => (
                <div
                  key={doc.id}
                  style={{
                    padding: '10px',
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: '10px',
                    opacity: doc.enabled === false ? 0.55 : 1,
                  }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: '0.85rem' }}>{doc.title}</div>
                    <div style={{ fontSize: '0.75rem', color: '#0284c7', marginTop: '2px' }}>
                      Keywords: {Array.isArray(doc.keywords) ? doc.keywords.join(', ') : doc.keywords}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: '#475569', marginTop: '4px' }}>{doc.content}</div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <button
                      type="button"
                      onClick={() => handleToggleDoc(doc.id)}
                      style={{ fontSize: '0.72rem', padding: '3px 7px', borderRadius: '5px', border: '1px solid #cbd5e1', cursor: 'pointer' }}
                    >
                      {doc.enabled === false ? 'Enable' : 'Disable'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveDoc(doc.id)}
                      style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '3px' }}
                      title={t('admin.aiSettings.deleteDocTitle', 'Delete doc')}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* AI Synonym & Alias Training Hub */}
      <div className="card" style={{ padding: '18px', borderRadius: '12px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Sparkles size={17} color="#8b5cf6" /> Train AI: Product Aliases &amp; Local Terms ({(config.customSynonyms || []).length})
        </h3>
        <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b' }}>
          Map customer slang, Gujarati/Hindi terms, or spelling variations to exact product names or salts in your live catalog.
        </p>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <input
            type="text"
            placeholder="User term / alias (e.g. gas ni goli, pan d)"
            value={newSyn.alias}
            onChange={(e) => setNewSyn({ ...newSyn, alias: e.target.value })}
            style={{ flex: '1 1 200px', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.84rem' }}
          />
          <input
            type="text"
            placeholder="Target product / salt (e.g. Pantoprazole, Pan-D)"
            value={newSyn.target}
            onChange={(e) => setNewSyn({ ...newSyn, target: e.target.value })}
            style={{ flex: '1 1 220px', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.84rem' }}
          />
          <button
            type="button"
            onClick={() => handleAddSynonym()}
            className="btn btn-sm btn-primary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '8px 14px', borderRadius: '6px' }}
          >
            <Plus size={14} /> Train Alias
          </button>
        </div>

        {(config.customSynonyms || []).length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {config.customSynonyms.map((syn) => (
              <div
                key={syn.id}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '5px 10px',
                  borderRadius: '99px',
                  backgroundColor: 'rgba(139, 92, 246, 0.1)',
                  border: '1px solid rgba(139, 92, 246, 0.25)',
                  fontSize: '0.78rem',
                }}
              >
                <span style={{ fontWeight: 700, color: '#6d28d9' }}>"{syn.alias}"</span>
                <span>→</span>
                <span style={{ fontWeight: 600 }}>{syn.target}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveSynonym(syn.id)}
                  style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: 0, display: 'inline-flex' }}
                  title="Remove trained alias"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Unmatched Medicine Demands & Top Queries */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '18px' }}>
        <div className="card" style={{ padding: '18px', borderRadius: '12px' }}>
          <h3 style={{ margin: '0 0 10px', fontSize: '0.95rem', fontWeight: 700 }}>
            Top Pharma Searches
          </h3>
          {(analytics.topQueries || []).length === 0 ? (
            <p style={{ fontSize: '0.82rem', color: '#64748b' }}>{t('admin.aiSettings.noLogs', 'No search logs recorded yet.')}</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {analytics.topQueries.map((q, idx) => (
                <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', padding: '6px 8px', borderRadius: '6px', backgroundColor: 'rgba(15, 23, 42, 0.03)' }}>
                  <span style={{ fontWeight: 600 }}>{q.query}</span>
                  <span style={{ color: '#0284c7', fontWeight: 700 }}>{q.count}x</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card" style={{ padding: '18px', borderRadius: '12px' }}>
          <h3 style={{ margin: '0 0 10px', fontSize: '0.95rem', fontWeight: 700, color: '#b45309' }}>
            Unmatched / Missing Medicine Demands
          </h3>
          {(analytics.unmatchedQueries || []).length === 0 ? (
            <p style={{ fontSize: '0.82rem', color: '#64748b' }}>Great! No unmatched medicine requests logged yet.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              {analytics.unmatchedQueries.map((q, idx) => (
                <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', fontSize: '0.82rem', padding: '6px 8px', borderRadius: '6px', backgroundColor: '#fffbeb', border: '1px solid #fde68a' }}>
                  <span style={{ fontWeight: 600, color: '#92400e', flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{q.query}</span>
                  <span style={{ color: '#b45309', fontWeight: 700 }}>{q.count}x</span>
                  <button
                    type="button"
                    onClick={() => setNewSyn({ alias: q.query, target: '' })}
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderRadius: '5px',
                      border: '1px solid #f59e0b',
                      backgroundColor: '#fef3c7',
                      color: '#92400e',
                      cursor: 'pointer',
                    }}
                  >
                    Train AI
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      </>
      )}
    </div>
  );
}
