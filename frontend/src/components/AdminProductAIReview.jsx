import React, { useState } from 'react';
import { useLanguage } from '../context/LanguageContext';
import {
  Sparkles, CheckCircle2, AlertTriangle, XCircle, ShieldAlert,
  RefreshCw, Plus, Trash2, FileText, ExternalLink, Lock, Layers,
  Thermometer, Globe, Check, ChevronDown, ChevronUp, Key
} from 'lucide-react';

function ConfidenceBadge({ level }) {
  const { t } = useLanguage();
  const norm = String(level || '').toLowerCase();
  if (norm === 'high') {
    return (
      <span style={{ fontSize: '0.68rem', fontWeight: 700, padding: '1px 7px', borderRadius: '99px', backgroundColor: '#dcfce7', color: '#15803d', border: '1px solid #bbf7d0' }}>
        {t('admin.aiReview.highConfidence', 'High Confidence')}
      </span>
    );
  }
  if (norm === 'medium') {
    return (
      <span style={{ fontSize: '0.68rem', fontWeight: 700, padding: '1px 7px', borderRadius: '99px', backgroundColor: '#fef3c7', color: '#b45309', border: '1px solid #fde68a' }}>
        {t('admin.aiReview.mediumConfidence', 'Medium Confidence')}
      </span>
    );
  }
  if (norm === 'missing' || norm === 'low' || norm === 'uncertain') {
    return (
      <span style={{ fontSize: '0.68rem', fontWeight: 700, padding: '1px 7px', borderRadius: '99px', backgroundColor: '#fee2e2', color: '#b91c1c', border: '1px solid #fecaca' }}>
        {norm === 'missing' ? t('admin.aiReview.missing', 'Missing') : t('admin.aiReview.needsVerification', 'Needs Verification')}
      </span>
    );
  }
  return null;
}

export default function AdminProductAIReview({
  isAnalyzing,
  aiAnalysis,
  aiApprovalStatus, // 'none' | 'pending_review' | 'approved' | 'rejected'
  hasImages,
  onTriggerAnalyze,
  onApproveAi,
  onRejectAi,
  onSelectDuplicate,
  onSaveGeminiKey,
  isSuperAdmin = false,
  // Editable AI-enriched product fields
  prodStrength, setProdStrength,
  prodTherapeuticCategory, setProdTherapeuticCategory,
  prodUses, setProdUses,
  prodKeyFeatures, setProdKeyFeatures,
  prodVariants, setProdVariants,
  prodPackagingInfo, setProdPackagingInfo,
  prodStorageInstructions, setProdStorageInstructions,
  prodWarnings, setProdWarnings,
  prodPrescriptionRequired, setProdPrescriptionRequired,
  prodScheduleCategory, setProdScheduleCategory,
  prodSeoTitle, setProdSeoTitle,
  prodSeoDescription, setProdSeoDescription,
  extractedOcrText,
}) {
  const { t } = useLanguage();
  const [showOcrText, setShowOcrText] = useState(false);
  const [newUseInput, setNewUseInput] = useState('');
  const [newFeatureInput, setNewFeatureInput] = useState('');
  const [newWarningInput, setNewWarningInput] = useState('');
  const [geminiKeyInput, setGeminiKeyInput] = useState('');
  const [isSavingKey, setIsSavingKey] = useState(false);

  const fieldConf = aiAnalysis?.fieldConfidence || {};
  const uncertainFields = Array.isArray(aiAnalysis?.uncertainFields) ? aiAnalysis.uncertainFields : [];
  const missingFields = Array.isArray(aiAnalysis?.missingFields) ? aiAnalysis.missingFields : [];
  const duplicateCandidates = Array.isArray(aiAnalysis?.duplicateCandidates) ? aiAnalysis.duplicateCandidates : [];
  const groundingSources = Array.isArray(aiAnalysis?.groundingSources) ? aiAnalysis.groundingSources : [];

  const isUncertainOrMissing = (fieldKey) => {
    const c = String(fieldConf[fieldKey] || '').toLowerCase();
    if (c === 'low' || c === 'uncertain' || c === 'missing') return true;
    return uncertainFields.some((u) => u.field === fieldKey) || missingFields.includes(fieldKey);
  };

  const hasStructuredData = Boolean(
    aiAnalysis ||
    aiApprovalStatus !== 'none' ||
    prodStrength ||
    prodTherapeuticCategory ||
    (prodUses && prodUses.length > 0) ||
    (prodKeyFeatures && prodKeyFeatures.length > 0) ||
    (prodVariants && prodVariants.length > 0) ||
    prodStorageInstructions ||
    (prodWarnings && prodWarnings.length > 0) ||
    prodSeoTitle ||
    prodSeoDescription ||
    extractedOcrText
  );

  const handleAddListItem = (val, setter, resetInput) => {
    const clean = (val || '').trim();
    if (!clean) return;
    setter((prev) => [...(Array.isArray(prev) ? prev : []), clean]);
    resetInput('');
  };

  const handleUpdateListItem = (idx, nextVal, setter) => {
    setter((prev) => (Array.isArray(prev) ? prev.map((item, i) => (i === idx ? nextVal : item)) : []));
  };

  const handleRemoveListItem = (idx, setter) => {
    setter((prev) => (Array.isArray(prev) ? prev.filter((_, i) => i !== idx) : []));
  };

  const handleAddVariant = () => {
    setProdVariants((prev) => [
      ...(Array.isArray(prev) ? prev : []),
      {
        label: '',
        strength: '',
        dosageForm: '',
        packSize: '',
        verified: false,
        needsVerification: true,
        source: 'admin_added',
        note: '',
      },
    ]);
  };

  const handleUpdateVariant = (idx, patch) => {
    setProdVariants((prev) =>
      Array.isArray(prev)
        ? prev.map((v, i) => {
            if (i !== idx) return v;
            const next = { ...v, ...patch };
            if (!patch.label && (patch.strength !== undefined || patch.dosageForm !== undefined || patch.packSize !== undefined)) {
              const autoParts = [next.strength, next.dosageForm, next.packSize].filter(Boolean);
              if (autoParts.length > 0 && (!v.label || v.label === [v.strength, v.dosageForm, v.packSize].filter(Boolean).join(' • '))) {
                next.label = autoParts.join(' • ');
              }
            }
            return next;
          })
        : []
    );
  };

  const handleRemoveVariant = (idx) => {
    setProdVariants((prev) => (Array.isArray(prev) ? prev.filter((_, i) => i !== idx) : []));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', width: '100%', boxSizing: 'border-box' }}>
      {/* Top AI Assistant Banner */}
      <div
        style={{
          padding: '12px 14px',
          borderRadius: '10px',
          background: isAnalyzing
            ? 'linear-gradient(135deg, #eff6ff 0%, #f0fdfa 100%)'
            : aiApprovalStatus === 'approved'
            ? 'linear-gradient(135deg, #ecfdf5 0%, #f0fdf4 100%)'
            : aiApprovalStatus === 'pending_review'
            ? 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)'
            : '#f8fafc',
          border: isAnalyzing
            ? '1.5px solid #93c5fd'
            : aiApprovalStatus === 'approved'
            ? '1.5px solid #86efac'
            : aiApprovalStatus === 'pending_review'
            ? '1.5px solid #fcd34d'
            : '1px solid #cbd5e1',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          boxSizing: 'border-box',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <div
              style={{
                width: '34px',
                height: '34px',
                borderRadius: '8px',
                backgroundColor: aiApprovalStatus === 'approved' ? '#16a34a' : '#0c3d6c',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              {isAnalyzing ? <RefreshCw size={17} className="animate-spin" /> : <Sparkles size={17} />}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.88rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <span>{t('admin.aiReview.panelTitle', 'AI Medicine Recognition & Safety Review')}</span>
                {aiAnalysis?.overallConfidence && (
                  <span
                    style={{
                      fontSize: '0.7rem',
                      fontWeight: 800,
                      padding: '2px 8px',
                      borderRadius: '99px',
                      backgroundColor:
                        aiAnalysis.overallConfidence === 'high'
                          ? '#dcfce7'
                          : aiAnalysis.overallConfidence === 'medium'
                          ? '#fef3c7'
                          : '#fee2e2',
                      color:
                        aiAnalysis.overallConfidence === 'high'
                          ? '#15803d'
                          : aiAnalysis.overallConfidence === 'medium'
                          ? '#b45309'
                          : '#b91c1c',
                    }}
                  >
                    {aiAnalysis.overallConfidence.toUpperCase()} CONFIDENCE
                    {Number.isFinite(aiAnalysis.confidenceScore) ? ` (${aiAnalysis.confidenceScore}%)` : ''}
                  </span>
                )}
              </div>
              <div style={{ fontSize: '0.78rem', color: '#475569', marginTop: '2px' }}>
                {isAnalyzing
                  ? t('admin.productAi.runningStatus', 'Running Vision AI, OCR text extraction, medical reference check & duplicate scan...')
                  : aiApprovalStatus === 'approved'
                  ? t('admin.productAi.approvedStatus', 'AI-generated medicine info approved by Admin. Ready to save and publish.')
                  : aiApprovalStatus === 'pending_review'
                  ? t('admin.productAi.pendingStatus', 'Review & edit extracted details below. Product cannot publish live until approved.')
                  : aiApprovalStatus === 'rejected'
                  ? t('admin.productAi.rejectedStatus', 'AI suggestions rejected. Enter or verify product details manually.')
                  : t('admin.productAi.idleHint', 'Upload a product photo on the left or click "AI Analyze Photo" to auto-fill medicine details.')}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            {hasImages && (
              <button
                type="button"
                onClick={onTriggerAnalyze}
                disabled={isAnalyzing}
                style={{
                  padding: '6px 11px',
                  borderRadius: '7px',
                  border: '1px solid #0284c7',
                  backgroundColor: '#ffffff',
                  color: '#0369a1',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: isAnalyzing ? 'not-allowed' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                }}
              >
                <RefreshCw size={13} className={isAnalyzing ? 'animate-spin' : ''} />
                {aiAnalysis ? 'Re-Analyze Photo' : 'AI Analyze Photo'}
              </button>
            )}

            {aiApprovalStatus === 'pending_review' && !isAnalyzing && (
              <>
                <button
                  type="button"
                  onClick={onApproveAi}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '7px',
                    border: 'none',
                    backgroundColor: '#16a34a',
                    color: '#ffffff',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <CheckCircle2 size={14} /> Approve AI Content
                </button>
                <button
                  type="button"
                  onClick={onRejectAi}
                  style={{
                    padding: '6px 11px',
                    borderRadius: '7px',
                    border: '1px solid #fecaca',
                    backgroundColor: '#fef2f2',
                    color: '#b91c1c',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <XCircle size={14} /> Reject
                </button>
              </>
            )}

            {aiApprovalStatus === 'approved' && !isAnalyzing && (
              <button
                type="button"
                onClick={onRejectAi}
                style={{
                  padding: '5px 10px',
                  borderRadius: '7px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  color: '#475569',
                  fontSize: '0.74rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Clear AI Approval
              </button>
            )}
          </div>
        </div>

        {/* Low Confidence / Unidentifiable Product Banner */}
        {aiAnalysis && (aiAnalysis.lowConfidence || !aiAnalysis.verified) && (
          <div
            role="alert"
            style={{
              padding: '10px 12px',
              borderRadius: '8px',
              backgroundColor: '#fef2f2',
              border: '1px solid #fca5a5',
              color: '#991b1b',
              fontSize: '0.82rem',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'flex-start',
              gap: '8px',
            }}
          >
            <AlertTriangle size={17} style={{ flexShrink: 0, marginTop: '1px' }} />
            <div>
              <div>{aiAnalysis.verificationMessage || 'Product information could not be verified. Please enter or verify the details manually.'}</div>
              {aiAnalysis.failureReason && (
                <div style={{ fontSize: '0.75rem', fontWeight: 500, color: '#b91c1c', marginTop: '3px' }}>
                  Details: {aiAnalysis.failureReason}
                </div>
              )}
              {(aiAnalysis.code === 'MISSING_API_KEY' || aiAnalysis.code === 'INVALID_API_KEY') && onSaveGeminiKey && (
                <div style={{ marginTop: '8px', padding: '8px 10px', borderRadius: '6px', backgroundColor: '#ffffff', border: '1px solid #fecaca', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <Key size={13} color="#0284c7" />
                    {isSuperAdmin
                      ? 'Save Google Gemini API Key to enable AI Image Detection:'
                      : 'Ask Super Admin to configure GEMINI_API_KEY in AI Settings.'}
                  </div>
                  {isSuperAdmin && (
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      <input
                        type="password"
                        placeholder={t('admin.aiReview.apiKeyPlaceholder', 'Paste Gemini API Key (AIza...)')}
                        value={geminiKeyInput}
                        onChange={(e) => setGeminiKeyInput(e.target.value)}
                        style={{ flex: 1, minWidth: '180px', padding: '6px 9px', borderRadius: '5px', border: '1px solid #cbd5e1', fontSize: '0.78rem' }}
                      />
                      <button
                        type="button"
                        disabled={isSavingKey || geminiKeyInput.trim().length < 12}
                        onClick={async () => {
                          setIsSavingKey(true);
                          const ok = await onSaveGeminiKey(geminiKeyInput.trim());
                          setIsSavingKey(false);
                          if (ok) setGeminiKeyInput('');
                        }}
                        style={{ padding: '6px 12px', borderRadius: '5px', border: 'none', backgroundColor: '#0284c7', color: '#fff', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer' }}
                      >
                        {isSavingKey ? 'Saving...' : 'Save Key & Re-Analyze'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Duplicate Product Alert */}
        {duplicateCandidates.length > 0 && (
          <div
            style={{
              padding: '10px 12px',
              borderRadius: '8px',
              backgroundColor: '#fff7ed',
              border: '1px solid #fdba74',
              color: '#9a3412',
              fontSize: '0.8rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px',
            }}
          >
            <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
              <ShieldAlert size={15} /> Potential Duplicate Product Found in Catalog
            </div>
            {duplicateCandidates.map((dup) => (
              <div
                key={dup._id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '8px',
                  backgroundColor: '#ffffff',
                  padding: '6px 10px',
                  borderRadius: '6px',
                  border: '1px solid #fed7aa',
                }}
              >
                <div>
                  <strong>{dup.name}</strong> {dup.sku ? `(${dup.sku})` : ''} • {dup.company} {dup.packing ? `• ${dup.packing}` : ''}
                  <span style={{ marginLeft: '6px', fontSize: '0.7rem', color: '#c2410c', fontWeight: 700 }}>
                    [{dup.matchReason === 'identical_image' ? 'Same Image Uploaded' : dup.matchReason === 'exact_name' ? 'Exact Name Match' : 'Similar Name'}]
                  </span>
                </div>
                {onSelectDuplicate && (
                  <button
                    type="button"
                    onClick={() => onSelectDuplicate(dup)}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '5px',
                      border: '1px solid #ea580c',
                      backgroundColor: '#fff7ed',
                      color: '#c2410c',
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    Edit Existing Instead
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Highlight Missing or Uncertain Fields */}
        {(missingFields.length > 0 || uncertainFields.length > 0) && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '0.76rem' }}>
            {missingFields.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '5px' }}>
                <span style={{ fontWeight: 700, color: '#991b1b' }}>Missing fields:</span>
                {missingFields.map((f) => (
                  <span key={f} style={{ padding: '1px 7px', borderRadius: '4px', backgroundColor: '#fee2e2', color: '#b91c1c', fontWeight: 600 }}>
                    {f}
                  </span>
                ))}
              </div>
            )}
            {uncertainFields.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '5px' }}>
                <span style={{ fontWeight: 700, color: '#92400e' }}>Verify manually:</span>
                {uncertainFields.slice(0, 6).map((u, idx) => (
                  <span
                    key={`${u.field}-${idx}`}
                    title={u.reason}
                    style={{ padding: '1px 7px', borderRadius: '4px', backgroundColor: '#fef3c7', color: '#92400e', fontWeight: 600 }}
                  >
                    {u.field}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Raw OCR & Grounding Sources Toggle */}
        {(extractedOcrText || groundingSources.length > 0) && (
          <div>
            <button
              type="button"
              onClick={() => setShowOcrText((prev) => !prev)}
              style={{
                background: 'none',
                border: 'none',
                padding: 0,
                color: '#0369a1',
                fontSize: '0.76rem',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              <FileText size={13} />
              {showOcrText ? 'Hide Extracted Packaging Text & Sources' : 'View Extracted Packaging OCR Text & Sources'}
              {showOcrText ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>

            {showOcrText && (
              <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {extractedOcrText && (
                  <pre
                    style={{
                      margin: 0,
                      padding: '8px 10px',
                      backgroundColor: '#ffffff',
                      border: '1px solid #cbd5e1',
                      borderRadius: '6px',
                      fontSize: '0.75rem',
                      color: '#334155',
                      whiteSpace: 'pre-wrap',
                      maxHeight: '130px',
                      overflowY: 'auto',
                      fontFamily: 'monospace',
                    }}
                  >
                    {extractedOcrText}
                  </pre>
                )}
                {groundingSources.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', fontSize: '0.72rem' }}>
                    <span style={{ fontWeight: 700, color: '#475569' }}>References:</span>
                    {groundingSources.map((src, i) => (
                      <a
                        key={i}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ color: '#0284c7', display: 'inline-flex', alignItems: 'center', gap: '3px', textDecoration: 'underline' }}
                      >
                        {src.title} <ExternalLink size={10} />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Editable Clinical, Variant, Safety & SEO Fields */}
      {hasStructuredData && (
        <div
          style={{
            padding: '14px',
            borderRadius: '10px',
            border: '1px solid #e2e8f0',
            backgroundColor: '#f8fafc',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
            boxSizing: 'border-box',
          }}
          className="admin-workspace-panel"
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <span style={{ fontSize: '0.88rem', fontWeight: 800, color: 'var(--text-dark)', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <ShieldAlert size={16} color="#0c3d6c" /> Verified Medicine Intelligence, Variants &amp; SEO
            </span>
            <span style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>
              All fields below are editable before publishing
            </span>
          </div>

          {/* Strength, Therapeutic Category, Schedule & Rx Flag */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '4px' }}>
                <label htmlFor="modal-strength" style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-dark)' }}>
                  Strength / Potency
                </label>
                <ConfidenceBadge level={fieldConf.strength} />
              </div>
              <input
                id="modal-strength"
                type="text"
                placeholder={t('admin.aiReview.strengthPlaceholder', 'E.g., 500 mg, 650 mg, 100 mg/5 ml')}
                value={prodStrength}
                onChange={(e) => setProdStrength(e.target.value)}
                style={{
                  padding: '8px 11px',
                  border: isUncertainOrMissing('strength') ? '1.5px solid #f59e0b' : '1px solid #cbd5e1',
                  borderRadius: '7px',
                  fontSize: '0.86rem',
                  backgroundColor: '#ffffff',
                }}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '4px' }}>
                <label htmlFor="modal-therapeutic" style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-dark)' }}>
                  Therapeutic Category
                </label>
                <ConfidenceBadge level={fieldConf.therapeuticCategory} />
              </div>
              <input
                id="modal-therapeutic"
                type="text"
                placeholder={t('admin.aiReview.therapeuticPlaceholder', 'E.g., Analgesic & Antipyretic')}
                value={prodTherapeuticCategory}
                onChange={(e) => setProdTherapeuticCategory(e.target.value)}
                style={{
                  padding: '8px 11px',
                  border: isUncertainOrMissing('therapeuticCategory') ? '1.5px solid #f59e0b' : '1px solid #cbd5e1',
                  borderRadius: '7px',
                  fontSize: '0.86rem',
                  backgroundColor: '#ffffff',
                }}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label htmlFor="modal-schedule" style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-dark)' }}>
                Drug Schedule &amp; Rx Flag
              </label>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <input
                  id="modal-schedule"
                  type="text"
                  placeholder={t('admin.aiReview.schedulePlaceholder', 'Schedule H / OTC')}
                  value={prodScheduleCategory}
                  onChange={(e) => setProdScheduleCategory(e.target.value)}
                  style={{
                    flex: 1,
                    minWidth: 0,
                    padding: '8px 10px',
                    border: '1px solid #cbd5e1',
                    borderRadius: '7px',
                    fontSize: '0.84rem',
                    backgroundColor: '#ffffff',
                  }}
                />
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '5px',
                    padding: '7px 10px',
                    borderRadius: '7px',
                    border: prodPrescriptionRequired ? '1.5px solid #dc2626' : '1px solid #cbd5e1',
                    backgroundColor: prodPrescriptionRequired ? '#fef2f2' : '#ffffff',
                    color: prodPrescriptionRequired ? '#b91c1c' : '#475569',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={Boolean(prodPrescriptionRequired)}
                    onChange={(e) => setProdPrescriptionRequired(e.target.checked)}
                    style={{ accentColor: '#dc2626' }}
                  />
                  <Lock size={12} /> Rx Only
                </label>
              </div>
            </div>
          </div>

          {/* Packaging Info & Storage Instructions */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <label htmlFor="modal-packinfo" style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-dark)' }}>
                Packaging Information
              </label>
              <input
                id="modal-packinfo"
                type="text"
                placeholder={t('admin.aiReview.packagingPlaceholder', 'E.g., Blister strip of 10 tablets in carton')}
                value={prodPackagingInfo}
                onChange={(e) => setProdPackagingInfo(e.target.value)}
                style={{ padding: '8px 11px', border: '1px solid #cbd5e1', borderRadius: '7px', fontSize: '0.85rem', backgroundColor: '#ffffff' }}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label htmlFor="modal-storage" style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-dark)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <Thermometer size={13} color="#0284c7" /> Storage Instructions
                </label>
                <ConfidenceBadge level={fieldConf.storageInstructions} />
              </div>
              <input
                id="modal-storage"
                type="text"
                placeholder={t('admin.aiReview.storagePlaceholder', 'E.g., Store below 25°C in a dry place, away from light')}
                value={prodStorageInstructions}
                onChange={(e) => setProdStorageInstructions(e.target.value)}
                style={{
                  padding: '8px 11px',
                  border: isUncertainOrMissing('storageInstructions') ? '1.5px solid #f59e0b' : '1px solid #cbd5e1',
                  borderRadius: '7px',
                  fontSize: '0.85rem',
                  backgroundColor: '#ffffff',
                }}
              />
            </div>
          </div>

          {/* Uses / What the Medicine Is Used For */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
              <label style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-dark)' }}>
                Uses / Indications (Verified Only — No Dosage Advice)
              </label>
              <ConfidenceBadge level={fieldConf.uses} />
            </div>
            {(prodUses || []).map((u, idx) => (
              <div key={idx} style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                <input
                  type="text"
                  value={u}
                  onChange={(e) => handleUpdateListItem(idx, e.target.value, setProdUses)}
                  style={{ flex: 1, minWidth: 0, padding: '7px 10px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.83rem', backgroundColor: '#ffffff' }}
                />
                <button
                  type="button"
                  onClick={() => handleRemoveListItem(idx, setProdUses)}
                  style={{ background: '#fee2e2', color: '#b91c1c', border: 'none', borderRadius: '6px', padding: '7px', cursor: 'pointer' }}
                  title={t('admin.aiReview.removeUse', 'Remove use')}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
            <div style={{ display: 'flex', gap: '6px' }}>
              <input
                type="text"
                placeholder="Add verified medical use (e.g., Relief of mild to moderate pain and fever)"
                value={newUseInput}
                onChange={(e) => setNewUseInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddListItem(newUseInput, setProdUses, setNewUseInput);
                  }
                }}
                style={{ flex: 1, minWidth: 0, padding: '7px 10px', border: '1px dashed #94a3b8', borderRadius: '6px', fontSize: '0.82rem', backgroundColor: '#ffffff' }}
              />
              <button
                type="button"
                onClick={() => handleAddListItem(newUseInput, setProdUses, setNewUseInput)}
                style={{ padding: '7px 11px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                <Plus size={13} /> Add Use
              </button>
            </div>
          </div>

          {/* Key Features */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-dark)' }}>
              Key Product Features ({(prodKeyFeatures || []).length})
            </label>
            {(prodKeyFeatures || []).map((feat, idx) => (
              <div key={idx} style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                <input
                  type="text"
                  value={feat}
                  onChange={(e) => handleUpdateListItem(idx, e.target.value, setProdKeyFeatures)}
                  style={{ flex: 1, minWidth: 0, padding: '7px 10px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.83rem', backgroundColor: '#ffffff' }}
                />
                <button
                  type="button"
                  onClick={() => handleRemoveListItem(idx, setProdKeyFeatures)}
                  style={{ background: '#fee2e2', color: '#b91c1c', border: 'none', borderRadius: '6px', padding: '7px', cursor: 'pointer' }}
                  title={t('admin.aiReview.removeFeature', 'Remove feature')}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
            <div style={{ display: 'flex', gap: '6px' }}>
              <input
                type="text"
                placeholder="Add key feature (e.g., Tamper-evident blister packaging)"
                value={newFeatureInput}
                onChange={(e) => setNewFeatureInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddListItem(newFeatureInput, setProdKeyFeatures, setNewFeatureInput);
                  }
                }}
                style={{ flex: 1, minWidth: 0, padding: '7px 10px', border: '1px dashed #94a3b8', borderRadius: '6px', fontSize: '0.82rem', backgroundColor: '#ffffff' }}
              />
              <button
                type="button"
                onClick={() => handleAddListItem(newFeatureInput, setProdKeyFeatures, setNewFeatureInput)}
                style={{ padding: '7px 11px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                <Plus size={13} /> Add Feature
              </button>
            </div>
          </div>

          {/* Verified Variants */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
              <label style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-dark)', display: 'flex', alignItems: 'center', gap: '5px' }}>
                <Layers size={14} color="#0c3d6c" /> Available Medicine Variants ({(prodVariants || []).length})
              </label>
              <button
                type="button"
                onClick={handleAddVariant}
                style={{ padding: '4px 10px', borderRadius: '6px', border: '1px solid #bfdbfe', backgroundColor: '#eff6ff', color: '#1d4ed8', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                <Plus size={12} /> Add Variant
              </button>
            </div>

            {(prodVariants || []).length === 0 ? (
              <div style={{ fontSize: '0.78rem', color: '#64748b', padding: '8px 10px', backgroundColor: '#ffffff', borderRadius: '6px', border: '1px dashed #cbd5e1' }}>
                No verified variants added yet. AI only includes variants supported by packaging or verified references.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {prodVariants.map((v, idx) => (
                  <div
                    key={idx}
                    style={{
                      padding: '9px 10px',
                      borderRadius: '8px',
                      backgroundColor: '#ffffff',
                      border: v.verified ? '1px solid #bbf7d0' : '1.5px solid #fcd34d',
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
                      gap: '8px',
                      alignItems: 'center',
                    }}
                  >
                    <input
                      type="text"
                      placeholder={t('admin.aiReview.variantStrengthPlaceholder', 'Strength (e.g. 500 mg)')}
                      value={v.strength || ''}
                      onChange={(e) => handleUpdateVariant(idx, { strength: e.target.value })}
                      style={{ padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: '5px', fontSize: '0.8rem' }}
                    />
                    <input
                      type="text"
                      placeholder={t('admin.aiReview.variantFormPlaceholder', 'Form (e.g. Tablet)')}
                      value={v.dosageForm || ''}
                      onChange={(e) => handleUpdateVariant(idx, { dosageForm: e.target.value })}
                      style={{ padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: '5px', fontSize: '0.8rem' }}
                    />
                    <input
                      type="text"
                      placeholder={t('admin.aiReview.variantPackPlaceholder', 'Pack Size (e.g. 10x10)')}
                      value={v.packSize || ''}
                      onChange={(e) => handleUpdateVariant(idx, { packSize: e.target.value })}
                      style={{ padding: '6px 8px', border: '1px solid #cbd5e1', borderRadius: '5px', fontSize: '0.8rem' }}
                    />
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                      <button
                        type="button"
                        onClick={() => handleUpdateVariant(idx, { verified: !v.verified, needsVerification: v.verified })}
                        style={{
                          padding: '4px 8px',
                          borderRadius: '5px',
                          border: 'none',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          backgroundColor: v.verified ? '#dcfce7' : '#fef3c7',
                          color: v.verified ? '#15803d' : '#b45309',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '3px',
                          whiteSpace: 'nowrap',
                        }}
                        title={t('admin.aiReview.toggleAdminVerifyTitle', 'Click to toggle Admin Verification status for this variant')}
                      >
                        {v.verified ? <Check size={11} /> : <AlertTriangle size={11} />}
                        {v.verified ? 'Verified' : 'Verify?'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveVariant(idx)}
                        style={{ background: '#fee2e2', color: '#b91c1c', border: 'none', borderRadius: '5px', padding: '5px', cursor: 'pointer' }}
                        title={t('admin.aiReview.removeVariant', 'Remove variant')}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Important Warnings & Precautions */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
              <label style={{ fontSize: '0.82rem', fontWeight: 700, color: '#991b1b', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <AlertTriangle size={14} color="#dc2626" /> Important Precautions &amp; Warnings
              </label>
              <ConfidenceBadge level={fieldConf.warnings} />
            </div>
            {(prodWarnings || []).map((w, idx) => (
              <div key={idx} style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                <input
                  type="text"
                  value={w}
                  onChange={(e) => handleUpdateListItem(idx, e.target.value, setProdWarnings)}
                  style={{ flex: 1, minWidth: 0, padding: '7px 10px', border: '1px solid #fecaca', borderRadius: '6px', fontSize: '0.83rem', backgroundColor: '#ffffff' }}
                />
                <button
                  type="button"
                  onClick={() => handleRemoveListItem(idx, setProdWarnings)}
                  style={{ background: '#fee2e2', color: '#b91c1c', border: 'none', borderRadius: '6px', padding: '7px', cursor: 'pointer' }}
                  title={t('admin.aiReview.removeWarning', 'Remove warning')}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
            <div style={{ display: 'flex', gap: '6px' }}>
              <input
                type="text"
                placeholder="Add precaution or safety warning (e.g., Consult doctor before use during pregnancy)"
                value={newWarningInput}
                onChange={(e) => setNewWarningInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddListItem(newWarningInput, setProdWarnings, setNewWarningInput);
                  }
                }}
                style={{ flex: 1, minWidth: 0, padding: '7px 10px', border: '1px dashed #fca5a5', borderRadius: '6px', fontSize: '0.82rem', backgroundColor: '#ffffff' }}
              />
              <button
                type="button"
                onClick={() => handleAddListItem(newWarningInput, setProdWarnings, setNewWarningInput)}
                style={{ padding: '7px 11px', borderRadius: '6px', border: '1px solid #fecaca', backgroundColor: '#fef2f2', color: '#b91c1c', fontSize: '0.78rem', fontWeight: 700, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                <Plus size={13} /> Add Warning
              </button>
            </div>
          </div>

          {/* SEO Title & Meta Description */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px', paddingTop: '8px', borderTop: '1px solid #e2e8f0' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label htmlFor="modal-seotitle" style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-dark)', display: 'flex', alignItems: 'center', gap: '4px' }}>
                  <Globe size={13} color="#0284c7" /> SEO Title
                </label>
                <span style={{ fontSize: '0.7rem', color: (prodSeoTitle || '').length > 65 ? '#dc2626' : '#64748b' }}>
                  {(prodSeoTitle || '').length}/65
                </span>
              </div>
              <input
                id="modal-seotitle"
                type="text"
                placeholder="E.g., Dolo 650 Tablet (Paracetamol 650mg) | Niyansh Pharma"
                value={prodSeoTitle}
                onChange={(e) => setProdSeoTitle(e.target.value)}
                style={{ padding: '8px 11px', border: '1px solid #cbd5e1', borderRadius: '7px', fontSize: '0.84rem', backgroundColor: '#ffffff' }}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label htmlFor="modal-seodesc" style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-dark)' }}>
                  SEO Meta Description
                </label>
                <span style={{ fontSize: '0.7rem', color: (prodSeoDescription || '').length > 160 ? '#dc2626' : '#64748b' }}>
                  {(prodSeoDescription || '').length}/160
                </span>
              </div>
              <textarea
                id="modal-seodesc"
                rows={2}
                placeholder={t('admin.aiReview.seoDescPlaceholder', 'Concise search engine meta description...')}
                value={prodSeoDescription}
                onChange={(e) => setProdSeoDescription(e.target.value)}
                style={{ padding: '7px 11px', border: '1px solid #cbd5e1', borderRadius: '7px', fontSize: '0.83rem', resize: 'vertical', backgroundColor: '#ffffff' }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
