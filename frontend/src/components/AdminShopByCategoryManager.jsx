import React, { useState, useEffect, useCallback, useRef, useDeferredValue } from 'react';
import { useLanguage } from '../context/LanguageContext';
import {
  LayoutGrid,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Upload,
  Save,
  RotateCcw,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  ChevronRight,
  Link2,
  Image as ImageIcon,
  Sparkles,
  Copy,
  X
} from 'lucide-react';
import { broadcastLiveEvent, SYNC_EVENTS } from '../utils/liveSync';
import { setCachedHomeContent } from '../utils/settingsCache';
import SkeletonLoader from './SkeletonLoader';

const DEFAULT_SECTION = {
  enabled: true,
  title: 'Shop By Category',
  subtitle: 'We distribute a comprehensive portfolio of pharmaceutical and clinical supplies.',
  buttonText: 'Explore Category'
};

const DEFAULT_CATEGORIES = [
  {
    id: 'cat-pharma-products',
    title: 'Pharma Products',
    desc: 'Extensive range of generic and branded prescription drugs and formulations.',
    image: '/pharma-products.jpg',
    link: '/products?category=Pharma Products',
    buttonText: '',
    enabled: true
  },
  {
    id: 'cat-injectables',
    title: 'Injectables & Critical Care',
    desc: 'Critical care and emergency hospital injectables in sterile ampoules.',
    image: '/injectables.jpg',
    link: '/products?category=Injectables',
    buttonText: '',
    enabled: true
  },
  {
    id: 'cat-otc-products',
    title: 'OTC Products',
    desc: 'Over-the-counter wellness essentials, supplements, and vitamins.',
    image: '/otc-products.jpg',
    link: '/products?category=OTC Products',
    buttonText: '',
    enabled: true
  },
  {
    id: 'cat-surgical-supplies',
    title: 'Surgical & Medical Supplies',
    desc: 'Clinical disposables, diagnostic kits, and medical surgical equipment.',
    image: '/surgical-supplies.jpg',
    link: '/products?category=Surgical %26 Medical Supplies',
    buttonText: '',
    enabled: true
  }
];

const PRESET_IMAGES = [
  { label: 'Pharma', url: '/pharma-products.jpg' },
  { label: 'Injectables', url: '/injectables.jpg' },
  { label: 'OTC', url: '/otc-products.jpg' },
  { label: 'Surgical', url: '/surgical-supplies.jpg' }
];

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to encode compressed image'));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(blob);
  });
}

function canvasToBlobAsync(canvas, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Canvas compression failed'));
      },
      'image/jpeg',
      quality
    );
  });
}

/**
 * Non-blocking, fast image compressor (640x360 JPEG <= ~90KB).
 * Uses createImageBitmap or ObjectURL so large phone photos never freeze the UI thread.
 */
async function compressCategoryImage(file, { width = 640, height = 360, maxBytes = 95000 } = {}) {
  let bitmap = null;
  let objectUrl = null;
  try {
    let source = null;
    let srcW = 0;
    let srcH = 0;

    if (typeof createImageBitmap === 'function') {
      try {
        bitmap = await createImageBitmap(file);
        source = bitmap;
        srcW = bitmap.width;
        srcH = bitmap.height;
      } catch (_) {
        bitmap = null;
      }
    }

    if (!source) {
      objectUrl = URL.createObjectURL(file);
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Unsupported or corrupted image file'));
        el.src = objectUrl;
      });
      source = img;
      srcW = img.naturalWidth || img.width;
      srcH = img.naturalHeight || img.height;
    }

    if (!srcW || !srcH) {
      throw new Error('Image has invalid dimensions');
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';

    const scale = Math.max(width / srcW, height / srcH);
    const drawW = Math.round(srcW * scale);
    const drawH = Math.round(srcH * scale);
    const dx = Math.round((width - drawW) / 2);
    const dy = Math.round((height - drawH) / 2);

    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(source, dx, dy, drawW, drawH);

    let blob = await canvasToBlobAsync(canvas, 0.8);
    if (blob.size > maxBytes * 0.72) {
      blob = await canvasToBlobAsync(canvas, 0.64);
    }
    return await blobToDataUrl(blob);
  } finally {
    if (bitmap && typeof bitmap.close === 'function') {
      try { bitmap.close(); } catch (_) {}
    }
    if (objectUrl) {
      try { URL.revokeObjectURL(objectUrl); } catch (_) {}
    }
  }
}

function normalizeClientCategory(cat, idx) {
  return {
    id: String(cat?.id || `cat-${Date.now()}-${idx}`),
    title: String(cat?.title || '').trim(),
    desc: String(cat?.desc || ''),
    image: String(cat?.image || '/pharma-products.jpg'),
    link: String(cat?.link || '/products'),
    buttonText: String(cat?.buttonText || ''),
    enabled: cat?.enabled !== false
  };
}

const CategoryCardEditor = React.memo(function CategoryCardEditor({
  cat,
  idx,
  totalCount,
  defaultBtnText,
  catalogCategories,
  isUploading,
  onUpdate,
  onMove,
  onDuplicate,
  onDelete,
  onUploadFile
}) {
  const { t } = useLanguage();
  const fileInputRef = useRef(null);
  const isCustomDataUrl = String(cat.image || '').startsWith('data:');

  return (
    <div
      className="card"
      style={{
        padding: '18px',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        opacity: cat.enabled ? 1 : 0.72,
        border: cat.enabled ? '1px solid var(--border-light)' : '1px dashed #94a3b8'
      }}
    >
      {/* Card Toolbar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', paddingBottom: '10px', borderBottom: '1px solid var(--border-light)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '0.78rem', fontWeight: '800', backgroundColor: '#eff6ff', color: '#0c3d6c', padding: '3px 9px', borderRadius: '6px' }}>
            #{idx + 1}
          </span>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', cursor: 'pointer', fontSize: '0.82rem', fontWeight: '600', color: cat.enabled ? '#15803d' : '#64748b' }}>
            <input
              type="checkbox"
              checked={cat.enabled}
              onChange={(e) => onUpdate(cat.id, { enabled: e.target.checked })}
              style={{ accentColor: '#0c3d6c' }}
            />
            {cat.enabled ? 'Visible' : 'Hidden'}
          </label>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <button
            type="button"
            onClick={() => onMove(idx, -1)}
            disabled={idx === 0}
            title={t('admin.categoryManager.moveUp', 'Move Up')}
            className="btn btn-outline btn-sm"
            style={{ padding: '4px 7px', minHeight: 'auto' }}
          >
            <ArrowUp size={14} />
          </button>
          <button
            type="button"
            onClick={() => onMove(idx, 1)}
            disabled={idx === totalCount - 1}
            title={t('admin.categoryManager.moveDown', 'Move Down')}
            className="btn btn-outline btn-sm"
            style={{ padding: '4px 7px', minHeight: 'auto' }}
          >
            <ArrowDown size={14} />
          </button>
          <button
            type="button"
            onClick={() => onDuplicate(cat)}
            title={t('admin.categoryManager.duplicateCard', 'Duplicate Card')}
            className="btn btn-outline btn-sm"
            style={{ padding: '4px 7px', minHeight: 'auto' }}
          >
            <Copy size={14} />
          </button>
          <button
            type="button"
            onClick={() => onDelete(cat.id)}
            title={t('admin.categoryManager.deleteCard', 'Delete Card')}
            className="btn btn-outline btn-sm"
            style={{ padding: '4px 7px', minHeight: 'auto', color: '#dc2626', borderColor: '#fecaca' }}
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>

      {/* Image Preview + Reliable Upload Button */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        <div style={{ position: 'relative', height: '140px', borderRadius: '8px', overflow: 'hidden', backgroundColor: '#f1f5f9', border: '1px solid var(--border-light)' }}>
          <img
            src={cat.image || '/pharma-products.jpg'}
            alt={cat.title || 'Category'}
            decoding="async"
            onError={(e) => {
              e.target.onerror = null;
              e.target.src = '/pharma-products.jpg';
            }}
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          />
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                onUploadFile(cat.id, file);
              }
              e.target.value = '';
            }}
          />
          <button
            type="button"
            disabled={isUploading}
            onClick={() => fileInputRef.current?.click()}
            style={{
              position: 'absolute',
              right: '8px',
              bottom: '8px',
              backgroundColor: 'rgba(15, 23, 42, 0.86)',
              color: '#fff',
              padding: '6px 11px',
              borderRadius: '6px',
              border: 'none',
              fontSize: '0.78rem',
              fontWeight: '600',
              cursor: isUploading ? 'wait' : 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px'
            }}
          >
            <Upload size={13} />
            {isUploading ? 'Optimizing...' : 'Upload Photo'}
          </button>
        </div>

        {isCustomDataUrl && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '5px 9px', borderRadius: '6px', backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', fontSize: '0.76rem', color: '#166534', fontWeight: '600' }}>
            <span>{t('admin.categoryManager.customPhotoAttached', 'Custom photo attached (click Save & Publish Live)')}</span>
            <button
              type="button"
              onClick={() => onUpdate(cat.id, { image: '/pharma-products.jpg' })}
              style={{ background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '2px', fontSize: '0.75rem', fontWeight: '700', padding: 0 }}
            >
              <X size={13} /> Clear
            </button>
          </div>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.75rem', color: 'var(--text-medium)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <ImageIcon size={12} /> Presets:
          </span>
          {PRESET_IMAGES.map((p) => (
            <button
              key={p.url}
              type="button"
              onClick={() => onUpdate(cat.id, { image: p.url })}
              style={{
                fontSize: '0.72rem',
                padding: '2px 8px',
                borderRadius: '5px',
                border: cat.image === p.url ? '1px solid #0c3d6c' : '1px solid #cbd5e1',
                backgroundColor: cat.image === p.url ? '#eff6ff' : '#fff',
                color: cat.image === p.url ? '#0c3d6c' : '#475569',
                cursor: 'pointer',
                fontWeight: '600'
              }}
            >
              {p.label}
            </button>
          ))}
        </div>

        <input
          type="text"
          value={isCustomDataUrl ? '' : cat.image}
          onChange={(e) => onUpdate(cat.id, { image: e.target.value })}
          placeholder={isCustomDataUrl ? t('admin.categoryManager.urlPlaceholderCustom', 'Custom photo uploaded — or paste external URL to replace') : 'https://...'}
          style={{ padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.82rem' }}
        />
      </div>

      {/* Title */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <label style={{ fontSize: '0.8rem', fontWeight: '600', color: 'var(--text-dark)' }}>
          Category Title <span style={{ color: '#ef4444' }}>*</span>
        </label>
        <input
          type="text"
          value={cat.title}
          onChange={(e) => onUpdate(cat.id, { title: e.target.value })}
          placeholder={t('admin.categoryManager.titlePlaceholder', 'e.g., Pharma Products')}
          maxLength={90}
          style={{ padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.9rem', fontWeight: '600' }}
        />
      </div>

      {/* Description */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <label style={{ fontSize: '0.8rem', fontWeight: '600', color: 'var(--text-dark)' }}>
          Description
        </label>
        <textarea
          rows="2"
          value={cat.desc}
          onChange={(e) => onUpdate(cat.id, { desc: e.target.value })}
          placeholder={t('admin.categoryManager.descPlaceholder', 'Short description shown on the card...')}
          maxLength={240}
          style={{ padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.85rem', resize: 'vertical' }}
        />
      </div>

      {/* Target Link + Quick Catalog Category Picker */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <label style={{ fontSize: '0.8rem', fontWeight: '600', color: 'var(--text-dark)', display: 'flex', alignItems: 'center', gap: '5px' }}>
          <Link2 size={13} /> Target Link
        </label>
        <input
          type="text"
          value={cat.link}
          onChange={(e) => onUpdate(cat.id, { link: e.target.value })}
          placeholder={t('admin.categoryManager.linkPlaceholder', '/products?category=Pharma Products')}
          maxLength={260}
          style={{ padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.84rem' }}
        />
        {catalogCategories.length > 0 && (
          <select
            value=""
            onChange={(e) => {
              const val = e.target.value;
              if (val === '__ALL__') {
                onUpdate(cat.id, { link: '/products' });
              } else if (val) {
                onUpdate(cat.id, { link: `/products?category=${encodeURIComponent(val)}` });
              }
            }}
            style={{ padding: '6px 8px', border: '1px solid #e2e8f0', borderRadius: '6px', fontSize: '0.78rem', color: 'var(--text-medium)', backgroundColor: '#f8fafc' }}
          >
            <option value="">{t('admin.categoryManager.quickFillDefault', 'Quick-fill link from live catalog categories...')}</option>
            <option value="__ALL__">{t('admin.categoryManager.allProductsOpt', 'All Products (/products)')}</option>
            {catalogCategories.map((cName) => (
              <option key={cName} value={cName}>
                {cName}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Optional Per-Card Button Text */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
        <label style={{ fontSize: '0.8rem', fontWeight: '600', color: 'var(--text-dark)' }}>
          Button Text Override (optional)
        </label>
        <input
          type="text"
          value={cat.buttonText}
          onChange={(e) => onUpdate(cat.id, { buttonText: e.target.value })}
          placeholder={`${t('admin.categoryManager.btnDefaultPrefix', 'Default:')} ${defaultBtnText || t('admin.categoryManager.exploreCategory', 'Explore Category')}`}
          maxLength={40}
          style={{ padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '0.84rem' }}
        />
      </div>
    </div>
  );
});

const AdminShopByCategoryManager = React.memo(function AdminShopByCategoryManager({ token, showToast }) {
  const { t } = useLanguage();
  const [categorySection, setCategorySection] = useState(DEFAULT_SECTION);
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  const [catalogCategories, setCatalogCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [showPreview, setShowPreview] = useState(false);
  const [uploadingId, setUploadingId] = useState(null);

  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;

  const notify = useCallback((msg, type = 'success') => {
    setFeedback({ msg, type });
    if (typeof showToastRef.current === 'function') {
      showToastRef.current(msg, type);
    }
  }, []);

  // Load once on mount so parent Admin polling never resets unsaved edits or uploaded photos
  useEffect(() => {
    let active = true;
    const loadSettings = async () => {
      setLoading(true);
      try {
        const [homeRes, filtersRes] = await Promise.allSettled([
          fetch('/api/settings/home-content', { cache: 'no-store' }).then((r) => r.json()),
          fetch('/api/products/meta/filters', { cache: 'no-store' }).then((r) => r.json())
        ]);

        if (!active) return;

        if (homeRes.status === 'fulfilled' && homeRes.value?.success) {
          const data = homeRes.value;
          setCategorySection({
            ...DEFAULT_SECTION,
            ...(data.categorySection && typeof data.categorySection === 'object' ? data.categorySection : {})
          });
          if (Array.isArray(data.categories)) {
            setCategories(data.categories.map(normalizeClientCategory));
          }
        }

        if (filtersRes.status === 'fulfilled' && filtersRes.value?.success && Array.isArray(filtersRes.value.categories)) {
          setCatalogCategories(filtersRes.value.categories.filter(Boolean));
        }
        setDirty(false);
      } catch (err) {
        if (active) notify('Failed to load Shop By Category settings: ' + err.message, 'error');
      } finally {
        if (active) setLoading(false);
      }
    };

    loadSettings();
    return () => {
      active = false;
    };
  }, [notify]);

  const updateSectionField = useCallback((field, value) => {
    setCategorySection((prev) => ({ ...prev, [field]: value }));
    setDirty(true);
    setFeedback(null);
  }, []);

  const updateCard = useCallback((id, patch) => {
    setCategories((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    setDirty(true);
    setFeedback(null);
  }, []);

  const handleAddCard = useCallback(() => {
    const newCard = {
      id: `cat-${Date.now()}`,
      title: 'New Category',
      desc: 'Describe the pharmaceutical or clinical products in this category.',
      image: '/pharma-products.jpg',
      link: '/products',
      buttonText: '',
      enabled: true
    };
    setCategories((prev) => [...prev, newCard]);
    setDirty(true);
    setFeedback(null);
  }, []);

  const handleDuplicateCard = useCallback((card) => {
    const copy = {
      ...card,
      id: `cat-${Date.now()}`,
      title: `${card.title} (Copy)`
    };
    setCategories((prev) => [...prev, copy]);
    setDirty(true);
  }, []);

  const handleDeleteCard = useCallback((id) => {
    setCategories((prev) => prev.filter((c) => c.id !== id));
    setDirty(true);
    setFeedback(null);
  }, []);

  const handleMoveCard = useCallback((index, direction) => {
    setCategories((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
    setDirty(true);
  }, []);

  const handleImageUpload = useCallback(async (id, file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notify('Please select a valid image file (JPG, PNG, or WebP).', 'error');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      notify('Image file is too large (max 20 MB).', 'error');
      return;
    }
    setUploadingId(id);
    try {
      const dataUrl = await compressCategoryImage(file);
      setCategories((prev) => prev.map((c) => (c.id === id ? { ...c, image: dataUrl } : c)));
      setDirty(true);
      notify('Photo optimized and attached! Click "Save & Publish Live" to update the website.', 'success');
    } catch (err) {
      notify('Photo upload failed: ' + err.message, 'error');
    } finally {
      setUploadingId(null);
    }
  }, [notify]);

  const handleResetDefaults = useCallback(() => {
    if (!window.confirm(t('admin.shopByCategory.confirmResetDefaults', 'Reset Shop By Category section and cards back to the 4 default categories? Click Save & Publish Live afterward to publish.'))) {
      return;
    }
    setCategorySection(DEFAULT_SECTION);
    setCategories(DEFAULT_CATEGORIES);
    setDirty(true);
    setFeedback({ msg: t('admin.shopByCategory.defaultsRestored', 'Defaults restored in editor. Click "Save & Publish Live" to update the live website.'), type: 'success' });
  }, []);

  const handleSave = async () => {
    const cleanedTitle = String(categorySection.title || '').trim();
    if (!cleanedTitle) {
      notify('Section Title cannot be empty.', 'error');
      return;
    }

    const invalidCard = categories.find((c) => !String(c.title || '').trim());
    if (invalidCard) {
      notify('Every category card must have a Title before saving.', 'error');
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const payload = {
        categorySection: {
          enabled: categorySection.enabled !== false,
          title: cleanedTitle,
          subtitle: String(categorySection.subtitle || '').trim(),
          buttonText: String(categorySection.buttonText || '').trim() || 'Explore Category'
        },
        categories: categories.map((c) => ({
          id: c.id,
          title: String(c.title || '').trim(),
          desc: String(c.desc || '').trim(),
          image: String(c.image || '/pharma-products.jpg').trim() || '/pharma-products.jpg',
          link: String(c.link || '/products').trim() || '/products',
          buttonText: String(c.buttonText || '').trim(),
          enabled: c.enabled !== false
        }))
      };

      const res = await fetch('/api/settings/home-content', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || 'Failed to save Shop By Category settings');
      }

      if (data.categorySection) setCategorySection(data.categorySection);
      if (Array.isArray(data.categories)) setCategories(data.categories.map(normalizeClientCategory));

      setCachedHomeContent({
        categories: data.categories || payload.categories,
        categorySection: data.categorySection || payload.categorySection
      });
      broadcastLiveEvent(SYNC_EVENTS.SETTINGS_UPDATED, { source: 'shop-by-category' });
      setDirty(false);
      notify('Shop By Category updated and published to the live website!', 'success');
    } catch (err) {
      notify(err.message || 'Error saving Shop By Category settings', 'error');
    } finally {
      setSaving(false);
    }
  };

  const deferredCategories = useDeferredValue(categories);
  const deferredSection = useDeferredValue(categorySection);
  const activeCount = categories.filter((c) => c.enabled !== false).length;
  const previewCards = deferredCategories.filter((c) => c.enabled !== false);

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <SkeletonLoader variant="product-grid" count={6} />
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
      {/* Header */}
      <div className="np-card-header-actions" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '15px' }}>
        <div>
          <div className="np-page-title-block np-title-inline-badges" style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px', flexWrap: 'wrap' }}>
            <h2 style={{ fontSize: '1.6rem', color: 'var(--primary-blue)', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <LayoutGrid size={24} /> Shop By Category Manager
            </h2>
            <span style={{ fontSize: '0.75rem', backgroundColor: '#dcfce7', color: '#15803d', border: '1px solid #bbf7d0', padding: '3px 10px', borderRadius: '12px', fontWeight: '700' }}>
              Live Home Sync
            </span>
            {dirty && (
              <span style={{ fontSize: '0.75rem', backgroundColor: '#fef3c7', color: '#b45309', border: '1px solid #fde68a', padding: '3px 10px', borderRadius: '12px', fontWeight: '700' }}>
                Unsaved Changes
              </span>
            )}
          </div>
          <p style={{ color: 'var(--text-medium)', fontSize: '0.9rem', margin: 0 }}>
            Customize the Home page "Shop By Category" heading, subtitle, button labels, card images, descriptions, order, and target links.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            className="btn btn-outline btn-sm"
            style={{ gap: '6px' }}
          >
            {showPreview ? <EyeOff size={15} /> : <Eye size={15} />}
            {showPreview ? 'Hide Live Preview' : 'Show Live Preview'}
          </button>
          <button
            type="button"
            onClick={handleResetDefaults}
            className="btn btn-outline btn-sm"
            style={{ gap: '6px' }}
          >
            <RotateCcw size={15} /> Reset Defaults
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="btn btn-primary"
            style={{ padding: '10px 20px', gap: '8px', fontSize: '0.9rem', fontWeight: '700', boxShadow: '0 4px 12px rgba(12, 61, 108, 0.2)' }}
          >
            <Save size={16} /> {saving ? 'Publishing...' : 'Save & Publish Live'}
          </button>
        </div>
      </div>

      {/* Feedback */}
      {feedback && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '12px 18px',
            backgroundColor: feedback.type === 'error' ? '#fef2f2' : '#f0fdf4',
            border: `1px solid ${feedback.type === 'error' ? '#fecaca' : '#bbf7d0'}`,
            borderRadius: '8px',
            color: feedback.type === 'error' ? '#991b1b' : '#166534',
            fontSize: '0.92rem',
            fontWeight: '600'
          }}
          role={feedback.type === 'error' ? 'alert' : 'status'}
        >
          {feedback.type === 'error' ? <AlertCircle size={18} color="#dc2626" /> : <CheckCircle2 size={18} color="#16a34a" />}
          <span>{feedback.msg}</span>
        </div>
      )}

      {/* Section Header Settings Card */}
      <div className="card" style={{ padding: '22px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', paddingBottom: '12px', borderBottom: '1px solid var(--border-light)' }}>
          <h3 style={{ margin: 0, fontSize: '1.1rem', color: 'var(--text-dark)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Sparkles size={18} color="var(--primary-blue)" /> Section Header &amp; Global Button Settings
          </h3>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.88rem', fontWeight: '700', color: categorySection.enabled ? '#15803d' : '#64748b' }}>
            <input
              type="checkbox"
              checked={categorySection.enabled !== false}
              onChange={(e) => updateSectionField('enabled', e.target.checked)}
              style={{ width: '16px', height: '16px', accentColor: '#0c3d6c' }}
            />
            Show Section on Home Page
          </label>
        </div>

        <div className="np-responsive-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-dark)' }}>
              Section Heading <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <input
              type="text"
              value={categorySection.title}
              onChange={(e) => updateSectionField('title', e.target.value)}
              placeholder={t('admin.categoryManager.sectionTitlePlaceholder', 'Shop By Category')}
              maxLength={100}
              style={{ padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '0.92rem' }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-dark)' }}>
              Default Card Button Text
            </label>
            <input
              type="text"
              value={categorySection.buttonText}
              onChange={(e) => updateSectionField('buttonText', e.target.value)}
              placeholder={t('admin.categoryManager.exploreCategory', 'Explore Category')}
              maxLength={40}
              style={{ padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '0.92rem' }}
            />
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <label style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-dark)' }}>
            Section Subtitle
          </label>
          <input
            type="text"
            value={categorySection.subtitle}
            onChange={(e) => updateSectionField('subtitle', e.target.value)}
            placeholder={t('admin.categoryManager.sectionDescPlaceholder', 'We distribute a comprehensive portfolio of pharmaceutical and clinical supplies.')}
            maxLength={240}
            style={{ padding: '10px 12px', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '0.92rem' }}
          />
        </div>
      </div>

      {/* Category Cards Editor */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '1.15rem', color: 'var(--text-dark)' }}>
            Category Cards ({categories.length} total • {activeCount} visible)
          </h3>
          <p style={{ margin: '2px 0 0', fontSize: '0.84rem', color: 'var(--text-medium)' }}>
            Add, edit, reorder, hide, or remove category cards. Recommended: 4 cards per row on desktop.
          </p>
        </div>
        <button
          type="button"
          onClick={handleAddCard}
          className="btn btn-primary btn-sm"
          style={{ gap: '6px', padding: '9px 16px' }}
        >
          <Plus size={16} /> Add Category Card
        </button>
      </div>

      {categories.length === 0 ? (
        <div className="card" style={{ padding: '36px', textAlign: 'center', color: 'var(--text-medium)' }}>
          <p style={{ marginBottom: '12px' }}>{t('admin.categoryManager.noCardsConfigured', 'No category cards configured yet.')}</p>
          <button type="button" onClick={handleAddCard} className="btn btn-primary btn-sm" style={{ gap: '6px' }}>
            <Plus size={15} /> Add First Category
          </button>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '18px' }}>
          {categories.map((cat, idx) => (
            <CategoryCardEditor
              key={cat.id}
              cat={cat}
              idx={idx}
              totalCount={categories.length}
              defaultBtnText={categorySection.buttonText}
              catalogCategories={catalogCategories}
              isUploading={uploadingId === cat.id}
              onUpdate={updateCard}
              onMove={handleMoveCard}
              onDuplicate={handleDuplicateCard}
              onDelete={handleDeleteCard}
              onUploadFile={handleImageUpload}
            />
          ))}
        </div>
      )}

      {/* Optional Live Preview */}
      {showPreview && (
        <div className="card" style={{ padding: '24px', backgroundColor: 'var(--bg-surface)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.06em', color: '#0c3d6c', backgroundColor: '#eff6ff', padding: '4px 10px', borderRadius: '6px' }}>
              Live Website Preview {deferredSection.enabled === false ? '(Section Currently Hidden)' : ''}
            </span>
          </div>

          <div style={{ textAlign: 'center', marginBottom: '22px' }}>
            <h2 style={{ fontSize: '1.65rem', fontWeight: '800', color: 'var(--primary-blue)', marginBottom: '6px' }}>
              {deferredSection.title || 'Shop By Category'}
            </h2>
            {deferredSection.subtitle && (
              <p style={{ fontSize: '0.92rem', color: 'var(--text-medium)', margin: 0 }}>
                {deferredSection.subtitle}
              </p>
            )}
          </div>

          {previewCards.length === 0 ? (
            <p style={{ textAlign: 'center', color: 'var(--text-medium)', margin: '12px 0' }}>
              No visible category cards. Enable at least one card to display this section on the Home page.
            </p>
          ) : (
            <div className="grid-4">
              {previewCards.map((cat) => (
                <div
                  key={cat.id}
                  className="card"
                  style={{
                    padding: '0',
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                    height: '100%',
                    border: '1px solid var(--border-light)'
                  }}
                >
                  <div style={{ height: '140px', backgroundColor: 'var(--bg-surface-alt)' }}>
                    <img
                      src={cat.image || '/pharma-products.jpg'}
                      alt={cat.title}
                      decoding="async"
                      onError={(e) => {
                        e.target.onerror = null;
                        e.target.src = '/pharma-products.jpg';
                      }}
                      style={{ width: '100%', height: '140px', objectFit: 'cover', display: 'block' }}
                    />
                  </div>
                  <div style={{ padding: '16px', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                    <div>
                      <h3 style={{ fontSize: '1.02rem', fontWeight: '700', marginBottom: '6px', color: 'var(--text-dark)' }}>
                        {cat.title}
                      </h3>
                      <p style={{ fontSize: '0.82rem', color: 'var(--text-medium)', marginBottom: '14px', lineHeight: '1.45' }}>
                        {cat.desc}
                      </p>
                    </div>
                    <div
                      className="btn btn-outline btn-sm"
                      style={{ width: '100%', minHeight: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px', pointerEvents: 'none' }}
                    >
                      <span>{cat.buttonText || deferredSection.buttonText || 'Explore Category'}</span>
                      <ChevronRight size={14} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
});

export default AdminShopByCategoryManager;
