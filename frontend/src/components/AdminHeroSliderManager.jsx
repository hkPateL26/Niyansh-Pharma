import React, { useState, useEffect } from 'react';
import {
  Image as ImageIcon,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Save,
  Upload,
  Eye,
  EyeOff,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  ExternalLink
} from 'lucide-react';
import { broadcastLiveEvent, SYNC_EVENTS } from '../utils/liveSync';
import { setCachedBanners } from '../utils/settingsCache';

const DEFAULT_SLIDES = [
  {
    id: 'default-slide-1',
    image: '/banners/hero-banner-2.jpg',
    badge: 'WHO-GMP CERTIFIED SUPPLY',
    title: 'Genuine Formulations & Critical Care',
    subtitle: 'Direct wholesale distribution across Rajkot & Gujarat with verified batch compliance.',
    ctaText: 'Browse Catalog',
    ctaLink: '/products',
    fitMode: 'fit',
    enabled: true
  },
  {
    id: 'default-slide-2',
    image: '/banners/hero-banner-3.jpg',
    badge: 'HIGH-MARGIN B2B SCHEMES',
    title: '10+1 & 15+2 Chemist Bonus Deals',
    subtitle: 'Order fast at direct PTR rates with same-day cold-chain dispatch.',
    ctaText: 'Open Quick Order',
    ctaLink: '/quick-order',
    fitMode: 'fit',
    enabled: true
  }
];

function compressImageToDataUrl(file, maxDim = 1280, initialQuality = 0.84) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = (event) => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let { width, height } = img;
        if (width > height) {
          if (width > maxDim) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          }
        } else if (height > maxDim) {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#08111f';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        let quality = initialQuality;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        // Ensure compressed image stays well under Vercel's 4.5MB serverless request limit
        while (dataUrl.length > 480000 && quality > 0.45) {
          quality = Number((quality - 0.12).toFixed(2));
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        resolve(dataUrl);
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  });
}

export default function AdminHeroSliderManager({ token, showToast }) {
  const [slides, setSlides] = useState([]);
  const [bannersMeta, setBannersMeta] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);

  const getAuthToken = () => {
    if (token) return token;
    if (typeof window !== 'undefined') {
      return localStorage.getItem('niyansh_admin_token') || '';
    }
    return '';
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch('/api/settings/banners', { cache: 'no-store', headers: { 'x-silent-request': 'true' } })
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        if (data?.success && data.banners) {
          setCachedBanners(data.banners);
          setBannersMeta(data.banners);
          setSlides(
            Array.isArray(data.banners.heroSlides)
              ? data.banners.heroSlides
              : DEFAULT_SLIDES
          );
        } else {
          setSlides(DEFAULT_SLIDES);
        }
      })
      .catch(() => {
        if (active) setSlides(DEFAULT_SLIDES);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const notify = (msg, type = 'success') => {
    setStatusMsg({ text: msg, type });
    if (showToast) showToast(msg, type);
    setTimeout(() => setStatusMsg(null), 4000);
  };

  const handleAddSlide = () => {
    const nextIdx = slides.length + 1;
    setSlides((prev) => [
      {
        id: `slide-${Date.now()}`,
        image: '/banners/hero-banner-2.jpg',
        badge: 'NEW PROMO',
        title: `Featured Wholesale Banner ${nextIdx}`,
        subtitle: '',
        ctaText: 'Explore Products',
        ctaLink: '/products',
        fitMode: 'fit',
        enabled: true
      },
      ...prev
    ]);
    setHasUnsavedChanges(true);
  };

  const handleUploadAndAddSlide = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notify('Please upload a valid JPG, PNG, or WEBP image', 'error');
      return;
    }
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setSlides((prev) => [
        {
          id: `slide-${Date.now()}`,
          image: dataUrl,
          badge: '',
          title: '',
          subtitle: '',
          ctaText: '',
          ctaLink: '/products',
          fitMode: 'fit',
          enabled: true
        },
        ...prev
      ]);
      setHasUnsavedChanges(true);
      notify('Photo added as Slide #1! Click "Save & Publish Live" to publish.');
    } catch (err) {
      notify(err.message || 'Could not process image', 'error');
    }
  };

  const updateSlide = (id, patch) => {
    setSlides((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    setHasUnsavedChanges(true);
  };

  const moveSlide = (index, direction) => {
    const target = index + direction;
    if (target < 0 || target >= slides.length) return;
    setSlides((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
    setHasUnsavedChanges(true);
  };

  const removeSlide = (id) => {
    setSlides((prev) => prev.filter((s) => s.id !== id));
    setHasUnsavedChanges(true);
  };

  const handleFileUpload = async (id, e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notify('Please upload a valid JPG, PNG, or WEBP image', 'error');
      return;
    }
    try {
      const dataUrl = await compressImageToDataUrl(file);
      updateSlide(id, { image: dataUrl });
      notify('Image uploaded! Click "Save & Publish Live" to update the website.');
    } catch (err) {
      notify(err.message || 'Could not process image', 'error');
    }
  };

  const handleSave = async () => {
    const validSlides = slides.filter((s) => s.image && s.image.trim().length > 0);
    const authToken = getAuthToken();
    if (!authToken) {
      notify('Admin session token missing. Please sign out and log in again.', 'error');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/settings/banners', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`
        },
        body: JSON.stringify({
          homeHeroImage: bannersMeta.homeHeroImage,
          aboutHeroImage: bannersMeta.aboutHeroImage,
          quickOrderBannerImage: bannersMeta.quickOrderBannerImage,
          heroSlides: validSlides
        })
      });
      const text = await res.text();
      let data = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch (_) {
        data = { message: `Server returned HTTP ${res.status}` };
      }
      if (res.ok && data.success) {
        if (Array.isArray(data.banners?.heroSlides)) {
          setSlides(data.banners.heroSlides);
          setBannersMeta(data.banners);
          setCachedBanners(data.banners);
        }
        setHasUnsavedChanges(false);
        broadcastLiveEvent(SYNC_EVENTS.SETTINGS_UPDATED, { source: 'hero-slider' });
        notify('Hero Slider saved and published live!');
      } else {
        notify(data.message || `Failed to save Hero Slider (HTTP ${res.status})`, 'error');
      }
    } catch (err) {
      notify('Network error while saving slides: ' + err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = () => {
    setSlides(DEFAULT_SLIDES);
    setHasUnsavedChanges(true);
    notify('Default banners restored in editor. Click "Save & Publish Live" to apply.');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '14px' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '6px' }}>
            <h2 style={{ fontSize: '1.55rem', color: 'var(--primary-blue)', margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <ImageIcon size={24} /> Home Hero Slider Manager
            </h2>
            <span style={{ fontSize: '0.74rem', backgroundColor: '#dcfce7', color: '#15803d', border: '1px solid #bbf7d0', padding: '3px 10px', borderRadius: '12px', fontWeight: '700' }}>
              Auto-Fit Any Photo (Zero Crop)
            </span>
          </div>
          <p style={{ color: 'var(--text-medium)', fontSize: '0.88rem', margin: 0, maxWidth: '720px' }}>
            Upload custom banners or promotional flyers (wide, square, or portrait). Using <strong>Auto-Fit</strong> mode, every uploaded photo fits cleanly without awkward cropping. Leave Title/Subtitle blank if your poster already has text.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button type="button" onClick={handleResetDefaults} className="btn btn-outline btn-sm" style={{ padding: '9px 14px', borderRadius: '10px', gap: '6px' }}>
            <RotateCcw size={15} /> Reset Defaults
          </button>
          <label
            className="btn btn-outline btn-sm"
            style={{ padding: '9px 14px', borderRadius: '10px', gap: '6px', borderColor: '#059669', color: '#059669', cursor: 'pointer', margin: 0 }}
          >
            <Upload size={15} /> Upload Photo Slide
            <input type="file" accept="image/*" onChange={handleUploadAndAddSlide} style={{ display: 'none' }} />
          </label>
          <button type="button" onClick={handleAddSlide} className="btn btn-outline btn-sm" style={{ padding: '9px 14px', borderRadius: '10px', gap: '6px', borderColor: 'var(--primary-blue)', color: 'var(--primary-blue)' }}>
            <Plus size={16} /> Add Slide
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="btn btn-primary"
            style={{
              padding: '10px 20px',
              gap: '8px',
              fontSize: '0.88rem',
              fontWeight: '700',
              borderRadius: '10px',
              boxShadow: hasUnsavedChanges ? '0 0 0 3px rgba(34, 197, 94, 0.35)' : undefined
            }}
          >
            <Save size={16} /> {saving ? 'Publishing...' : (hasUnsavedChanges ? 'Save & Publish Live *' : 'Save & Publish Live')}
          </button>
        </div>
      </div>

      {statusMsg && (
        <div
          role={statusMsg.type === 'error' ? 'alert' : 'status'}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '12px 16px',
            borderRadius: '10px',
            backgroundColor: statusMsg.type === 'error' ? '#fef2f2' : '#f0fdf4',
            border: `1px solid ${statusMsg.type === 'error' ? '#fecaca' : '#bbf7d0'}`,
            color: statusMsg.type === 'error' ? '#991b1b' : '#166534',
            fontSize: '0.88rem',
            fontWeight: '600'
          }}
        >
          {statusMsg.type === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {loading ? (
        <div className="card" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-light)' }}>
          Loading Hero Slider settings...
        </div>
      ) : slides.length === 0 ? (
        <div className="card" style={{ padding: '42px 20px', textAlign: 'center' }}>
          <ImageIcon size={40} style={{ color: 'var(--text-light)', marginBottom: '10px' }} />
          <h3 style={{ margin: '0 0 6px', color: 'var(--text-dark)' }}>No Custom Slides Configured</h3>
          <p style={{ margin: '0 0 16px', color: 'var(--text-medium)', fontSize: '0.88rem' }}>
            Click &quot;Add Slide&quot; to upload your first custom hero photo, then save.
          </p>
          <button type="button" onClick={handleAddSlide} className="btn btn-primary btn-sm">
            <Plus size={16} /> Add First Slide
          </button>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          {slides.map((slide, index) => (
            <div
              key={slide.id}
              className="card"
              style={{
                padding: '18px',
                border: slide.enabled ? '1px solid var(--border-light)' : '1px dashed var(--border-medium)',
                opacity: slide.enabled ? 1 : 0.72
              }}
            >
              {/* Slide Top Bar */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', paddingBottom: '12px', marginBottom: '14px', borderBottom: '1px solid var(--border-light)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ padding: '3px 10px', borderRadius: '6px', backgroundColor: 'var(--bg-surface-alt)', border: '1px solid var(--border-light)', color: 'var(--primary-blue)', fontSize: '0.76rem', fontWeight: '700', fontFamily: 'var(--font-family-mono)' }}>
                    Slide #{index + 1}
                  </span>
                  <span style={{ fontSize: '0.78rem', fontWeight: '700', color: slide.enabled ? '#059669' : 'var(--text-light)' }}>
                    {slide.enabled ? '● Active on Home' : '○ Hidden'}
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <button
                    type="button"
                    onClick={() => moveSlide(index, -1)}
                    disabled={index === 0}
                    title="Move Up"
                    style={{ padding: '6px 8px', borderRadius: '8px', border: '1px solid var(--border-light)', background: 'var(--bg-surface-alt)', color: 'var(--text-dark)', opacity: index === 0 ? 0.4 : 1 }}
                  >
                    <ArrowUp size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveSlide(index, 1)}
                    disabled={index === slides.length - 1}
                    title="Move Down"
                    style={{ padding: '6px 8px', borderRadius: '8px', border: '1px solid var(--border-light)', background: 'var(--bg-surface-alt)', color: 'var(--text-dark)', opacity: index === slides.length - 1 ? 0.4 : 1 }}
                  >
                    <ArrowDown size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSlide(slide.id, { enabled: !slide.enabled })}
                    title={slide.enabled ? 'Hide slide' : 'Show slide'}
                    style={{ padding: '6px 10px', borderRadius: '8px', border: '1px solid var(--border-light)', background: 'var(--bg-surface-alt)', color: 'var(--text-dark)', display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.76rem', fontWeight: '700' }}
                  >
                    {slide.enabled ? <Eye size={14} /> : <EyeOff size={14} />}
                    <span>{slide.enabled ? 'Visible' : 'Hidden'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => removeSlide(slide.id)}
                    title="Delete Slide"
                    style={{ padding: '6px 9px', borderRadius: '8px', border: '1px solid #fecaca', background: '#fef2f2', color: '#dc2626' }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>

              {/* Split: Adaptive Live Preview + Form Controls */}
              <div className="admin-contact-split" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.35fr)', gap: '18px', alignItems: 'start' }}>
                {/* Left: Live Adaptive Preview */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div
                    style={{
                      position: 'relative',
                      width: '100%',
                      height: '200px',
                      borderRadius: '14px',
                      overflow: 'hidden',
                      backgroundColor: '#08111f',
                      border: '1px solid var(--border-light)'
                    }}
                  >
                    {slide.image ? (
                      <>
                        {slide.fitMode !== 'cover' && (
                          <img
                            src={slide.image}
                            alt=""
                            aria-hidden="true"
                            className="np-slide-bg-blur"
                          />
                        )}
                        <img
                          src={slide.image}
                          alt={slide.title || `Slide ${index + 1}`}
                          className={slide.fitMode === 'cover' ? 'np-slide-fg-cover' : 'np-slide-fg-fit'}
                        />
                      </>
                    ) : null}
                    {(slide.badge || slide.title || slide.subtitle || slide.ctaText) && (
                      <div
                        style={{
                          position: 'absolute',
                          inset: 0,
                          zIndex: 2,
                          background: 'linear-gradient(180deg, rgba(8,17,31,0.05) 0%, rgba(8,17,31,0.85) 100%)',
                          padding: '14px',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'flex-end'
                        }}
                      >
                        {slide.badge && (
                          <span style={{ alignSelf: 'flex-start', fontSize: '0.62rem', fontWeight: '700', color: '#5eead4', background: 'rgba(15, 118, 110, 0.25)', border: '1px solid rgba(45, 212, 191, 0.4)', padding: '2px 8px', borderRadius: '6px', marginBottom: '4px' }}>
                            {slide.badge}
                          </span>
                        )}
                        {slide.title && (
                          <div style={{ color: '#ffffff', fontWeight: '800', fontSize: '0.96rem', lineHeight: 1.2 }}>
                            {slide.title}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Upload File + Fit Mode */}
                  <div className="np-responsive-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <label
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                        padding: '9px 12px',
                        borderRadius: '9px',
                        backgroundColor: 'rgba(12, 61, 108, 0.08)',
                        color: 'var(--primary-blue)',
                        border: '1px solid rgba(12, 61, 108, 0.22)',
                        fontWeight: '700',
                        fontSize: '0.8rem',
                        cursor: 'pointer'
                      }}
                    >
                      <Upload size={15} />
                      <span>Upload Photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleFileUpload(slide.id, e)}
                        style={{ display: 'none' }}
                      />
                    </label>

                    <select
                      value={slide.fitMode === 'cover' ? 'cover' : 'fit'}
                      onChange={(e) => updateSlide(slide.id, { fitMode: e.target.value })}
                      style={{
                        padding: '8px 10px',
                        borderRadius: '9px',
                        border: '1px solid var(--border-medium)',
                        backgroundColor: 'var(--bg-input)',
                        color: 'var(--text-dark)',
                        fontSize: '0.8rem',
                        fontWeight: '600'
                      }}
                    >
                      <option value="fit">Auto-Fit (No Crop)</option>
                      <option value="cover">Full Cover (Crop Edges)</option>
                    </select>
                  </div>
                </div>

                {/* Right: Slide Fields */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', minWidth: 0 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <label style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-medium)' }}>
                      Image URL or Uploaded Data <span className="required-star">*</span>
                    </label>
                    <input
                      type="text"
                      className="no-uppercase"
                      data-no-uppercase="true"
                      value={slide.image?.startsWith('data:') ? '[Uploaded Custom Image]' : (slide.image || '')}
                      onChange={(e) => {
                        if (!e.target.value.startsWith('[Uploaded')) {
                          updateSlide(slide.id, { image: e.target.value });
                        }
                      }}
                      placeholder="/banners/hero-banner-2.jpg or https://..."
                      style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', backgroundColor: 'var(--bg-input)', color: 'var(--text-dark)', fontSize: '0.84rem' }}
                    />
                  </div>

                  <div className="np-responsive-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <label style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-medium)' }}>
                        Badge Pill (Optional)
                      </label>
                      <input
                        type="text"
                        className="no-uppercase"
                        data-no-uppercase="true"
                        value={slide.badge || ''}
                        onChange={(e) => updateSlide(slide.id, { badge: e.target.value })}
                        placeholder="E.g., NEW LAUNCH"
                        style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', backgroundColor: 'var(--bg-input)', color: 'var(--text-dark)', fontSize: '0.84rem' }}
                      />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <label style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-medium)' }}>
                        Headline (Optional)
                      </label>
                      <input
                        type="text"
                        className="no-uppercase"
                        data-no-uppercase="true"
                        value={slide.title || ''}
                        onChange={(e) => updateSlide(slide.id, { title: e.target.value })}
                        placeholder="Leave blank for pure image banner"
                        style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', backgroundColor: 'var(--bg-input)', color: 'var(--text-dark)', fontSize: '0.84rem' }}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <label style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-medium)' }}>
                      Subtitle (Optional)
                    </label>
                    <input
                      type="text"
                      className="no-uppercase"
                      data-no-uppercase="true"
                      value={slide.subtitle || ''}
                      onChange={(e) => updateSlide(slide.id, { subtitle: e.target.value })}
                      placeholder="Short description..."
                      style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', backgroundColor: 'var(--bg-input)', color: 'var(--text-dark)', fontSize: '0.84rem' }}
                    />
                  </div>

                  <div className="np-responsive-2col" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <label style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-medium)' }}>
                        Button Text (Optional)
                      </label>
                      <input
                        type="text"
                        className="no-uppercase"
                        data-no-uppercase="true"
                        value={slide.ctaText || ''}
                        onChange={(e) => updateSlide(slide.id, { ctaText: e.target.value })}
                        placeholder="E.g., Order Now"
                        style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', backgroundColor: 'var(--bg-input)', color: 'var(--text-dark)', fontSize: '0.84rem' }}
                      />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <label style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-medium)' }}>
                        Button Link
                      </label>
                      <input
                        type="text"
                        className="no-uppercase"
                        data-no-uppercase="true"
                        value={slide.ctaLink || ''}
                        onChange={(e) => updateSlide(slide.id, { ctaLink: e.target.value })}
                        placeholder="/products or /quick-order"
                        style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border-medium)', backgroundColor: 'var(--bg-input)', color: 'var(--text-dark)', fontSize: '0.84rem' }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
