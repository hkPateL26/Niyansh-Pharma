import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import ProductCard from '../components/ProductCard';
import SkeletonLoader from '../components/SkeletonLoader';
import WatermarkedImage from '../components/WatermarkedImage';
import { isOurNiyanshProduct } from '../utils/watermark';
import { useAuth } from '../context/AuthContext';
import { useLiveSync, SYNC_EVENTS } from '../utils/liveSync';
import { 
  ShoppingBag, ArrowLeft, CheckCircle2, AlertTriangle, 
  Check, Truck, ShieldCheck, FileText, MessageSquare, 
  ChevronRight, Plus, Minus, Share2, 
  Building2, Package, Tag, Pill, Factory, Receipt, 
  Clock, Info, Lock, LogIn, Syringe, Droplets, Activity,
  Thermometer, Layers, Sparkles
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { cleanPharmaText, getEffectiveMrp, getEffectivePtr, getMarginPercent, canViewPtr } from '../utils/pricing';
import { EnterpriseReveal, ScrollStickyRail, ScrollProgressBar } from '../components/EnterpriseMotion';
import usePageSeo from '../hooks/usePageSeo';

function ProductDetail({ addToCart }) {
  const { t, translateCategory, translateDosageForm, formatCurrency } = useLanguage();
  const { id } = useParams();
  const { isLoggedIn, user, openAuth } = useAuth();
  const [product, setProduct] = useState(null);
  const [related, setRelated] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [fetchError, setFetchError] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [isAdded, setIsAdded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showStickyBuyBar, setShowStickyBuyBar] = useState(false);
  const primaryCtaRef = useRef(null);

  const fetchProduct = useCallback(async (isSilent = false, attempt = 0) => {
    if (!isSilent) {
      setLoading(true);
      setFetchError(false);
      setNotFound(false);
    }
    try {
      const response = await fetch(`/api/products/${id}`, {
        headers: isSilent ? { 'x-silent-request': 'true' } : {}
      });
      if (response.status === 404) {
        setProduct(null);
        setNotFound(true);
        return;
      }
      if (!response.ok) {
        if (attempt < 1) {
          await new Promise((r) => setTimeout(r, 900));
          return fetchProduct(isSilent, attempt + 1);
        }
        setFetchError(true);
        return;
      }
      const data = await response.json();
      setProduct(data.product);
      setRelated(data.related || []);
      setNotFound(false);
      setFetchError(false);
    } catch (error) {
      console.error('Error fetching product detail:', error);
      if (attempt < 1) {
        await new Promise((r) => setTimeout(r, 900));
        return fetchProduct(isSilent, attempt + 1);
      }
      if (!isSilent) setFetchError(true);
    } finally {
      if (!isSilent) setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchProduct();
    setQuantity(1);
    setActiveImageIndex(0);
    setIsAdded(false);
    setShowStickyBuyBar(false);
  }, [fetchProduct]);

  // Show floating sticky quick-add bar once primary CTA scrolls past the top viewport edge
  useEffect(() => {
    if (typeof window === 'undefined' || !('IntersectionObserver' in window)) return undefined;
    const el = primaryCtaRef.current;
    if (!el) return undefined;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setShowStickyBuyBar(!entry.isIntersecting && entry.boundingClientRect.top < 0);
      },
      { threshold: 0 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [product?._id, loading]);

  // Live sync for single product view
  useLiveSync((event) => {
    if (event.type === SYNC_EVENTS.PRODUCT_DELETED && (event.payload?.id === id || !event.payload?.id)) {
      setProduct(null);
    } else if (
      event.type === SYNC_EVENTS.PRODUCT_UPDATED ||
      event.type === 'TAB_FOCUSED_REVALIDATE'
    ) {
      fetchProduct(true);
    }
  }, [fetchProduct, id]);

  // Apply dynamic SEO title, meta description, canonical, OG tags, and Product + BreadcrumbList JSON-LD
  const canonicalProductSlug = product?.slug || id;
  const productSeoImage = product?.imageUrl || (Array.isArray(product?.images) && product.images[0]) || undefined;
  const productJsonLd = product
    ? {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'Product',
            name: product.name,
            description:
              (product.seoDescription && product.seoDescription.trim()) ||
              product.description ||
              `${product.name} (${product.composition || product.form || 'Pharmaceutical formulation'}) wholesale supply by Niyansh Pharma.`,
            sku: product.sku || product._id,
            brand: {
              '@type': 'Brand',
              name: product.brand || product.company || 'Niyansh Pharma',
            },
            image: productSeoImage
              ? (/^https?:\/\//i.test(productSeoImage) ? productSeoImage : `https://niyanshpharma.com${productSeoImage}`)
              : 'https://niyanshpharma.com/logo.jpg',
            offers: {
              '@type': 'Offer',
              url: `https://niyanshpharma.com/products/${canonicalProductSlug}`,
              priceCurrency: 'INR',
              price: Number(getEffectiveMrp(product) || 0).toFixed(2),
              availability:
                product.inStock === false
                  ? 'https://schema.org/OutOfStock'
                  : 'https://schema.org/InStock',
              seller: {
                '@type': 'Organization',
                name: 'Niyansh Pharma',
              },
            },
          },
          {
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://niyanshpharma.com/' },
              { '@type': 'ListItem', position: 2, name: 'Products', item: 'https://niyanshpharma.com/products' },
              { '@type': 'ListItem', position: 3, name: product.name, item: `https://niyanshpharma.com/products/${canonicalProductSlug}` },
            ],
          },
        ],
      }
    : null;

  usePageSeo({
    title: product
      ? ((product.seoTitle && product.seoTitle.trim()) || `${product.name} | Niyansh Pharma`)
      : (!loading ? 'Product Not Found | Niyansh Pharma' : 'Medicine Details | Niyansh Pharma'),
    description: product
      ? ((product.seoDescription && product.seoDescription.trim()) ||
         product.description ||
         `${product.name}${product.composition ? ` (${product.composition})` : ''} wholesale medicine by ${product.brand || product.company || 'Niyansh Pharma'}.`)
      : undefined,
    path: `/products/${canonicalProductSlug}`,
    image: productSeoImage,
    type: 'product',
    noindex: false,
    jsonLd: productJsonLd,
  });

  if (loading) {
    return <SkeletonLoader variant="product-detail" />;
  }

  if (!product) {
    return (
      <div className="container section" style={{ textAlign: 'center', padding: '60px 20px' }}>
        <div className="card" style={{ maxWidth: '480px', margin: '0 auto', padding: '40px' }}>
          <AlertTriangle size={48} color={fetchError && !notFound ? '#f59e0b' : '#ef4444'} style={{ margin: '0 auto 16px' }} />
          <h2 style={{ marginBottom: '10px', color: 'var(--text-dark)' }}>
            {fetchError && !notFound
              ? t('productDetail.tempUnavailableTitle', 'Unable to Load Product Right Now')
              : t('productDetail.notFoundTitle', 'Product Not Found')}
          </h2>
          <p style={{ margin: '0 0 24px', color: 'var(--text-medium)' }}>
            {fetchError && !notFound
              ? t('productDetail.tempUnavailableDesc', 'Our server is momentarily busy. Please tap Try Again to load this medicine.')
              : 'The medicine or formulation you requested does not exist or has been removed from catalog.'}
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <button onClick={() => fetchProduct()} className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
              ↻ {t('common.tryAgain', 'Try Again')}
            </button>
            <Link to="/products" className="btn btn-primary btn-sm">
              {t('productDetail.returnToProducts', '← Return to All Products')}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const showPtr = isLoggedIn && canViewPtr(user, product);
  const unitPrice = getEffectivePtr(product);
  const unitMrp = getEffectiveMrp(product);
  const marginPercent = showPtr ? getMarginPercent(product) : 0;
  const hasMargin = marginPercent > 0;
  const unitSavings = hasMargin ? (unitMrp - unitPrice) : 0;
  const totalOrderValue = unitPrice * (Number(quantity) || 1);
  const totalRetailValue = unitMrp * (Number(quantity) || 1);
  const totalChemistProfit = unitSavings * (Number(quantity) || 1);

  const handleWhatsAppOrder = () => {
    const rateLine = showPtr
      ? `*Est. Rate (PTR):* ₹${unitPrice.toFixed(2)} / unit\n*Est. Total Value:* ₹${totalOrderValue.toFixed(2)}`
      : `*MRP (Retail):* ₹${unitMrp.toFixed(2)} / unit\n*Rate Request:* Please share wholesale PTR quote`;

    const message = `Hello Niyansh Pharma,\nI would like to place a wholesale order enquiry for:\n\n*Product:* ${product.name}\n*Brand / Company:* ${product.brand || product.company || 'Niyansh Pharma'}\n*Packing:* ${product.packing || 'Standard'}\n*Composition:* ${product.composition || 'N/A'}\n*Quantity:* ${quantity} units\n${rateLine}\n*SKU:* ${product.sku || 'N/A'}\n\nPlease confirm availability and dispatch schedule.`;
    const whatsappUrl = `https://wa.me/919909923130?text=${encodeURIComponent(message)}`;
    window.open(whatsappUrl, '_blank');
  };

  const handleAddToCart = () => {
    if (!isLoggedIn && !user) {
      if (openAuth) openAuth();
      return;
    }
    if (addToCart) {
      const added = addToCart(product, quantity);
      if (added === false) return;
      setIsAdded(true);
      setTimeout(() => setIsAdded(false), 2200);
    }
  };

  const handleShare = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleQuantityPreset = (amount) => {
    setQuantity(prev => Math.max(1, prev + amount));
  };

  const rawGallery = (product.images && product.images.length > 0)
    ? product.images
    : (product.imageUrl ? [product.imageUrl] : []);
  const gallery = rawGallery.filter(img => 
    img && 
    typeof img === 'string' && 
    img.trim() !== '' && 
    img !== '/pharma-products.jpg' &&
    !img.includes('unsplash.com') &&
    !img.includes('placeholder.com')
  );
  const hasPhotos = gallery.length > 0;
  const currentPhoto = hasPhotos ? (gallery[activeImageIndex] || gallery[0]) : null;

  const cleanVal = (val, fb = '') => cleanPharmaText(val, fb);
  const displayCategory = cleanVal(product.category, 'Pharma Products');
  const displayComposition = cleanVal(product.composition, '');
  const displayPacking = cleanVal(product.packing, 'Standard Pack');

  return (
    <div className="section animate-fade-in product-detail-section" style={{ backgroundColor: 'var(--bg-main)', paddingTop: '20px', paddingBottom: '100px' }}>
      <ScrollProgressBar />
      <div className="container">
        
        {/* Breadcrumb & Navigation Bar */}
        <div className="product-detail-nav-bar" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '20px' }}>
          <div className="product-breadcrumb-wrap" style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', color: 'var(--text-medium)', flexWrap: 'wrap', maxWidth: '100%', wordBreak: 'break-word' }}>
            <Link to="/" style={{ color: 'var(--text-medium)', textDecoration: 'none' }}>{t('nav.home', 'Home')}</Link>
            <ChevronRight size={14} style={{ flexShrink: 0 }} />
            <Link to="/products" style={{ color: 'var(--text-medium)', textDecoration: 'none' }}>{t('nav.products', 'Products')}</Link>
            {displayCategory && (
              <>
                <ChevronRight size={14} style={{ flexShrink: 0 }} />
                <Link to={`/products?category=${encodeURIComponent(displayCategory)}`} style={{ color: 'var(--text-medium)', textDecoration: 'none' }}>
                  {displayCategory}
                </Link>
              </>
            )}
            <ChevronRight size={14} style={{ flexShrink: 0 }} />
            <span style={{ color: 'var(--primary-blue)', fontWeight: '700', wordBreak: 'break-word' }}>
              {product.name}
            </span>
          </div>

          <div className="product-detail-top-btns" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <button
              onClick={handleShare}
              className="btn btn-outline btn-sm"
              style={{ padding: '5px 12px', fontSize: '0.78rem', gap: '5px', borderRadius: '8px', backgroundColor: 'var(--bg-surface)', whiteSpace: 'nowrap' }}
              title={t('productDetail.copyLinkTitle', 'Copy product link')}
            >
              <Share2 size={13} /> {copied ? t('productDetail.linkCopied', 'Link Copied!') : t('productDetail.share', 'Share')}
            </button>
            <Link 
              to="/products" 
              className="btn btn-outline btn-sm"
              style={{ padding: '5px 12px', fontSize: '0.78rem', gap: '5px', borderRadius: '8px', backgroundColor: 'var(--bg-surface)', textDecoration: 'none', whiteSpace: 'nowrap' }}
            >
              <ArrowLeft size={13} /> {t('productDetail.backToCatalog', 'All Products')}
            </Link>
          </div>
        </div>

        {/* Main 2-Column Product Detail Layout */}
        <div className="detail-layout" style={{ marginBottom: '45px' }}>
          
          {/* ========================================================
              LEFT COLUMN: Product Photo Gallery & Visual Highlights
              ======================================================== */}
          <ScrollStickyRail style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            
            {/* Primary Main Photo Box - Fixed 1:1 Square Ratio */}
            <div style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              border: '1px solid var(--border-light)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '24px',
              width: '100%',
              aspectRatio: '1 / 1',
              maxWidth: '420px',
              margin: '0 auto',
              position: 'relative',
              overflow: 'hidden',
              boxSizing: 'border-box',
              boxShadow: '0 4px 20px rgba(0, 0, 0, 0.03)'
            }}>
              {Boolean(product.featured) && (
                <span style={{
                  position: 'absolute', top: '12px', left: '12px',
                  backgroundColor: '#fef3c7', color: '#b45309',
                  padding: '3px 9px', borderRadius: '6px', fontWeight: '700',
                  fontSize: '0.74rem', border: '1px solid #fde68a',
                  display: 'flex', alignItems: 'center', gap: '4px', zIndex: 2
                }}>
                  Featured Formulation
                </span>
              )}

              {gallery.length > 1 && (
                <span style={{
                  position: 'absolute', top: '12px', right: '12px',
                  backgroundColor: 'rgba(15, 23, 42, 0.75)', color: '#ffffff',
                  padding: '3px 10px', borderRadius: '12px', fontSize: '0.72rem',
                  fontWeight: '600', backdropFilter: 'blur(4px)', zIndex: 2
                }}>
                  {activeImageIndex + 1} / {gallery.length} Photos
                </span>
              )}

              {currentPhoto ? (
                <WatermarkedImage
                  src={currentPhoto}
                  alt={t('productDetail.packagingAlt', { name: product.name })}
                  loading="lazy"
                  disableWatermark={isOurNiyanshProduct(product)}
                  style={{
                    width: '100%',
                    height: '100%',
                    objectFit: 'contain',
                    objectPosition: 'center',
                    transition: 'transform 0.3s ease'
                  }}
                  onMouseOver={(e) => { e.currentTarget.style.transform = 'scale(1.04)'; }}
                  onMouseOut={(e) => { e.currentTarget.style.transform = 'scale(1)'; }}
                />
              ) : (
                /* Clinical Pharmaceutical Packaging Presentation */
                <div 
                  style={{ 
                    width: '100%', 
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: '#f8fafc',
                    borderRadius: '12px',
                    border: '1px dashed #cbd5e1',
                    padding: '24px',
                    boxSizing: 'border-box',
                    textAlign: 'center',
                    position: 'relative'
                  }}
                  aria-label={t('productDetail.noPhotoAria', 'No photograph available')}
                >
                  <span style={{ position: 'absolute', top: '12px', left: '16px', fontSize: '1.4rem', fontWeight: '900', color: '#cbd5e1', fontStyle: 'italic', userSelect: 'none' }}>
                    Rx
                  </span>
                  <div style={{ 
                    width: '64px', 
                    height: '64px', 
                    borderRadius: '50%', 
                    backgroundColor: '#e0f2fe', 
                    display: 'flex', 
                    alignItems: 'center', 
                    justifyContent: 'center',
                    marginBottom: '14px',
                    color: 'var(--primary-blue)'
                  }}>
                    {((product.form || '').toLowerCase().includes('inject')) ? <Syringe size={32} /> :
                     ((product.form || '').toLowerCase().includes('drop') || (product.form || '').toLowerCase().includes('syrup')) ? <Droplets size={32} /> :
                     ((product.form || '').toLowerCase().includes('cream') || (product.form || '').toLowerCase().includes('gel')) ? <Activity size={32} /> :
                     ((product.form || '').toLowerCase().includes('surgic') || (product.form || '').toLowerCase().includes('powder')) ? <Package size={32} /> :
                     <Pill size={32} />}
                  </div>
                  <h3 style={{ fontSize: '1.05rem', fontWeight: '800', color: 'var(--text-dark)', maxWidth: '90%', marginBottom: '4px' }}>
                    {product.name}
                  </h3>
                  <p style={{ fontSize: '0.85rem', color: 'var(--text-medium)', margin: '0 0 10px 0', fontWeight: '600' }}>
                    {product.composition || product.packing || product.form || 'Pharmaceutical Formulation'}
                  </p>
                  <span style={{ fontSize: '0.75rem', backgroundColor: '#e2e8f0', color: '#334155', padding: '4px 10px', borderRadius: '6px', fontWeight: '700' }}>
                    {product.brand || product.company}
                  </span>
                </div>
              )}
            </div>

            {/* Multiple Photo Thumbnails Row */}
            {gallery.length > 1 && (
              <div 
                className="no-scrollbar touch-scroll-row"
                style={{
                  display: 'flex',
                  gap: '10px',
                  overflowX: 'auto',
                  padding: '4px 2px 8px',
                  scrollbarWidth: 'none',
                  msOverflowStyle: 'none'
                }}
              >
                {gallery.map((imgUrl, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveImageIndex(idx)}
                    style={{
                      width: '68px',
                      height: '68px',
                      borderRadius: '10px',
                      flexShrink: 0,
                      padding: '4px',
                      backgroundColor: 'var(--bg-card)',
                      cursor: 'pointer',
                      border: activeImageIndex === idx ? '2.5px solid var(--primary-blue)' : '1px solid var(--border-light)',
                      boxShadow: activeImageIndex === idx ? '0 0 0 3px rgba(12, 61, 108, 0.15)' : 'none',
                      opacity: activeImageIndex === idx ? 1 : 0.65,
                      transition: 'all 0.2s ease',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden'
                    }}
                    aria-label={t('productDetail.viewPhotoAria', { num: idx + 1 })}
                  >
                    <WatermarkedImage
                      src={imgUrl}
                      alt={t('productDetail.thumbnailAlt', { num: idx + 1 })}
                      loading="lazy"
                      compact
                      disableWatermark={isOurNiyanshProduct(product)}
                      style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    />
                  </button>
                ))}
              </div>
            )}

            {/* Left Column Quick Trust Micro-Highlights */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 135px), 1fr))',
              gap: '10px',
              padding: '14px',
              backgroundColor: 'var(--bg-surface-alt)',
              borderRadius: '12px',
              border: '1px solid var(--border-light)',
              fontSize: '0.8rem',
              color: 'var(--text-medium)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <ShieldCheck size={16} color="var(--primary-blue)" />
                <span>{t('productDetail.verifiedGenuine', '100% Genuine Batch')}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Truck size={16} color="var(--primary-blue)" />
                <span>{t('features.deliveryTitle', 'Prompt Dispatch')}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Receipt size={16} color="var(--primary-blue)" />
                <span>{t('features.billingTitle', 'GST Tax Invoice')}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <CheckCircle2 size={16} color="#059669" />
                <span>{t('hero.statSupplyChainLabel', 'WHO-GMP Quality')}</span>
              </div>
            </div>

          </ScrollStickyRail>

          {/* ========================================================
              RIGHT COLUMN: Product Title, Commercial Order Box, Specs
              ======================================================== */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            
            {/* Header: Brand Chips & Title */}
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
                {product.brand && (
                  <span style={{
                    backgroundColor: 'var(--bg-surface-alt)',
                    color: 'var(--primary-blue)',
                    padding: '4px 10px',
                    borderRadius: '6px',
                    fontSize: '0.78rem',
                    fontWeight: '700',
                    textTransform: 'uppercase',
                    border: '1px solid var(--border-light)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}>
                    <Building2 size={13} /> {product.brand}
                  </span>
                )}
                {product.sku && (
                  <span style={{ fontSize: '0.76rem', color: 'var(--text-medium)', backgroundColor: 'var(--bg-surface-alt)', border: '1px solid var(--border-light)', padding: '4px 10px', borderRadius: '6px', fontWeight: '700', fontFamily: 'var(--font-family-mono)' }}>
                    SKU: {product.sku}
                  </span>
                )}
                {product.form && (
                  <span style={{ fontSize: '0.78rem', color: 'var(--primary-blue)', backgroundColor: 'var(--bg-surface-alt)', border: '1px solid var(--border-light)', padding: '4px 10px', borderRadius: '6px', fontWeight: '700' }}>
                    {product.form}
                  </span>
                )}
                {product.subCategory && (
                  <span style={{ fontSize: '0.78rem', color: 'var(--pharma-teal, #0f766e)', backgroundColor: '#f0fdfa', border: '1px solid #ccfbf1', padding: '4px 10px', borderRadius: '6px', fontWeight: '600' }}>
                    {product.subCategory}
                  </span>
                )}
                {product.strength && (
                  <span style={{ fontSize: '0.78rem', color: '#1d4ed8', backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', padding: '4px 10px', borderRadius: '6px', fontWeight: '700' }}>
                    {product.strength}
                  </span>
                )}
                {product.prescriptionRequired && (
                  <span style={{ fontSize: '0.76rem', color: '#b91c1c', backgroundColor: '#fef2f2', border: '1px solid #fecaca', padding: '4px 10px', borderRadius: '6px', fontWeight: '800', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <Lock size={12} /> {product.scheduleCategory && product.scheduleCategory !== 'Unverified' ? `Rx • ${product.scheduleCategory}` : t('productDetail.rxRequired', 'Rx Prescription Required')}
                  </span>
                )}
              </div>
              
              <h1 style={{ fontSize: 'clamp(1.4rem, 3.5vw, 2.1rem)', color: 'var(--text-dark)', margin: '0 0 6px 0', fontWeight: '800', lineHeight: 1.25 }}>
                {product.name}
              </h1>

              {displayComposition && (
                <p style={{ color: 'var(--text-medium)', fontSize: '0.95rem', fontStyle: 'italic', margin: '0 0 6px 0' }}>
                  {displayComposition}
                </p>
              )}

              <p style={{ color: 'var(--text-light)', fontSize: '0.86rem', margin: 0 }}>
                Category: <strong style={{ color: 'var(--text-dark)' }}>{displayCategory}</strong>
                {displayPacking && <span> • Packing: <strong style={{ color: 'var(--text-dark)' }}>{displayPacking}</strong></span>}
              </p>
            </div>

            {/* ========================================================
                COMMERCIAL WHOLESALE ORDER CARD (Directly Visible)
                ======================================================== */}
            <div style={{
              backgroundColor: 'var(--bg-card)',
              borderRadius: '14px',
              border: '1.5px solid var(--border-light)',
              padding: '20px',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
              boxShadow: 'var(--card-shadow)'
            }}>
              
              {/* Price & Stock Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  {showPtr ? (
                    <>
                      {hasMargin && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '0.85rem', color: 'var(--text-light)', textDecoration: 'line-through' }} className="tabular-nums">
                            MRP ₹{unitMrp.toFixed(2)}
                          </span>
                          <span style={{ fontSize: '0.78rem', backgroundColor: '#ecfdf5', color: '#059669', fontWeight: '800', padding: '2px 8px', borderRadius: '6px' }}>
                            {marginPercent}% {t('products.margin', 'MARGIN')}
                          </span>
                          <span style={{ fontSize: '0.75rem', color: '#059669', fontWeight: '600' }}>
                            (Save ₹{unitSavings.toFixed(2)}/unit)
                          </span>
                        </div>
                      )}

                      <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                        <span style={{ fontSize: '0.76rem', color: 'var(--primary-blue)', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                          PTR (Wholesale):
                        </span>
                        <span style={{ fontSize: '1.85rem', fontWeight: '800', color: 'var(--primary-blue)' }} className="tabular-nums">
                          ₹{unitPrice.toFixed(2)}
                        </span>
                        <span style={{ fontSize: '0.85rem', fontWeight: '500', color: 'var(--text-medium)' }}>
                          / {product.packing ? 'unit' : 'strip'}
                        </span>
                      </div>
                    </>
                  ) : (
                    <div>
                      <span style={{ fontSize: '0.76rem', color: 'var(--text-light)', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '2px' }}>
                        MRP (Retail Price):
                      </span>
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px' }}>
                        <span style={{ fontSize: '1.85rem', fontWeight: '800', color: 'var(--text-dark)' }} className="tabular-nums">
                          ₹{unitMrp.toFixed(2)}
                        </span>
                        <span style={{ fontSize: '0.85rem', fontWeight: '500', color: 'var(--text-medium)' }}>
                          / {product.packing ? 'unit' : 'strip'}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Stock Status Badge */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.88rem', fontWeight: '700', padding: '5px 12px', borderRadius: '8px', backgroundColor: product.inStock ? '#ecfdf5' : '#fef2f2', border: product.inStock ? '1px solid #a7f3d0' : '1px solid #fecaca' }}>
                  {product.inStock && (!product.stockQuantity || product.stockQuantity > 0) ? (
                    <>
                      <CheckCircle2 size={16} color="var(--secondary-green)" />
                      <span style={{ color: 'var(--secondary-green)' }}>
                        {t('products.inStock', 'In Stock')} {product.stockQuantity !== undefined && product.stockQuantity > 0 ? `(${product.stockQuantity})` : ''}
                      </span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle size={16} color="#ef4444" />
                      <span style={{ color: '#ef4444' }}>{t('products.outOfStock', 'Out of Stock')}</span>
                    </>
                  )}
                </div>
              </div>

              {/* Protected Wholesale Callout for Logged-Out Users */}
              {!isLoggedIn && (
                <div className="wholesale-protect-box" style={{
                  backgroundColor: '#eff6ff',
                  border: '1.5px dashed #3b82f6',
                  borderRadius: '10px',
                  padding: '12px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '12px',
                  width: '100%',
                  boxSizing: 'border-box'
                }}>
                  <div className="wholesale-protect-info" style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                    <div style={{ width: '36px', height: '36px', borderRadius: '8px', backgroundColor: '#dbeafe', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                      <Lock size={18} color="var(--primary-blue)" />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.88rem', fontWeight: '800', color: 'var(--primary-blue)' }}>
                        {t('productDetail.wholesaleProtected', 'Wholesale PTR Rate Protected')}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: '#475569', lineHeight: 1.35 }}>
                        {t('productDetail.wholesaleProtectedDesc', 'Special wholesale PTR rates and chemist trade margins are visible only to verified accounts.')}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={openAuth}
                    className="btn btn-primary btn-sm wholesale-protect-login-btn"
                    style={{ padding: '8px 16px', fontSize: '0.82rem', fontWeight: '700', borderRadius: '8px', gap: '6px', whiteSpace: 'nowrap' }}
                  >
                    <LogIn size={14} /> {t('productDetail.loginToViewPtr', 'Login to View PTR')}
                  </button>
                </div>
              )}

              {/* Quantity Stepper & Bulk Ordering Presets */}
              {product.inStock && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', paddingTop: '10px', borderTop: '1px solid #e2e8f0', width: '100%' }}>
                  <div className="product-qty-bulk-row" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', width: '100%' }}>
                    
                    {/* Stepper */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexShrink: 0 }}>
                      <span style={{ fontSize: '0.85rem', fontWeight: '700', color: 'var(--text-dark)' }}>
                        Quantity:
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', border: '1.5px solid var(--border-light)', borderRadius: '8px', overflow: 'hidden', height: '42px', backgroundColor: 'var(--bg-input)' }}>
                        <button 
                          type="button"
                          onClick={() => setQuantity(Math.max(1, quantity - 1))}
                          style={{ width: '42px', height: '100%', backgroundColor: 'var(--bg-surface-alt)', border: 'none', cursor: 'pointer', fontSize: '1.2rem', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-dark)' }}
                          aria-label={t('products.decreaseQty', 'Decrease quantity')}
                        >
                          <Minus size={15} />
                        </button>
                        <input 
                          type="number" 
                          min="1" 
                          value={quantity}
                          onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))}
                          style={{ width: '55px', height: '100%', textAlign: 'center', fontWeight: '800', fontSize: '1rem', border: 'none', outline: 'none', padding: 0, backgroundColor: 'var(--bg-input)', color: 'var(--text-dark)' }}
                          className="tabular-nums"
                          aria-label={t('productDetail.orderQuantityAria', 'Order Quantity')}
                        />
                        <button 
                          type="button"
                          onClick={() => setQuantity(quantity + 1)}
                          style={{ width: '42px', height: '100%', backgroundColor: 'var(--bg-surface-alt)', border: 'none', cursor: 'pointer', fontSize: '1.2rem', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-dark)' }}
                          aria-label={t('aiAssistant.increaseQty', 'Increase quantity')}
                        >
                          <Plus size={15} />
                        </button>
                      </div>
                    </div>

                    {/* Bulk Preset Chips for Retailers */}
                    <div className="product-bulk-chips-wrap" style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.74rem', color: 'var(--text-light)', fontWeight: '600' }}>{t('productDetail.addBulk', 'Add Bulk:')}</span>
                      {[5, 10, 25, 50, 100].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => handleQuantityPreset(preset)}
                          style={{
                            padding: '3px 8px',
                            borderRadius: '6px',
                            border: '1px solid var(--border-light)',
                            backgroundColor: 'var(--bg-card)',
                            color: 'var(--primary-blue)',
                            fontSize: '0.75rem',
                            fontWeight: '700',
                            cursor: 'pointer'
                          }}
                        >
                          +{preset}
                        </button>
                      ))}
                    </div>

                  </div>

                  {/* Live Order Valuation Summary */}
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    padding: '10px 14px',
                    borderRadius: '8px',
                    backgroundColor: '#e0f2fe',
                    color: '#0369a1',
                    fontSize: '0.85rem',
                    gap: '8px'
                  }}>
                    {showPtr ? (
                      <>
                        <div>
                          <span>{t('productDetail.totalCartValue', 'Total Cart Value (PTR):')} </span>
                          <strong style={{ fontSize: '1rem', fontWeight: '800' }} className="tabular-nums">
                            {formatCurrency(totalOrderValue)}
                          </strong>
                        </div>
                        {hasMargin && (
                          <div style={{ fontSize: '0.8rem', color: '#047857', fontWeight: '700' }}>
                            {t('productDetail.estProfit', 'Est. Chemist Profit:')} {formatCurrency(totalChemistProfit)}
                          </div>
                        )}
                      </>
                    ) : (
                      <>
                        <div>
                          <span>{t('productDetail.estRetailValue', 'Estimated Retail Value (MRP):')} </span>
                          <strong style={{ fontSize: '1rem', fontWeight: '800' }} className="tabular-nums">
                            {formatCurrency(totalRetailValue)}
                          </strong>
                        </div>
                        {isLoggedIn ? (
                          <span style={{ fontSize: '0.78rem', fontWeight: '700', color: '#475569' }}>
                            Billed at MRP (Inclusive of GST)
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={openAuth}
                            style={{ background: 'none', border: 'none', color: '#0369a1', fontSize: '0.8rem', fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}
                          >
                            <Lock size={12} /> {t('productDetail.loginToUnlock', 'Login to unlock wholesale PTR rates')}
                          </button>
                        )}
                      </>
                    )}
                  </div>

                  {/* Primary Call-to-Action Buttons */}
                  <div ref={primaryCtaRef} className="product-detail-actions">
                    <button 
                      onClick={handleAddToCart}
                      className={`btn product-cta-btn ${isAdded ? 'btn-secondary' : 'btn-primary'}`}
                    >
                      {isAdded ? (
                        <>
                          <Check size={18} /> {t('products.addedToCart', 'Added')} ({quantity})!
                        </>
                      ) : (
                        <>
                          <ShoppingBag size={18} /> {t('products.addToCart', 'Add to Cart')}
                        </>
                      )}
                    </button>

                    <button 
                      onClick={handleWhatsAppOrder}
                      className="btn product-cta-btn product-cta-whatsapp"
                    >
                      <MessageSquare size={18} /> {t('productDetail.orderOnWhatsApp', 'WhatsApp Order')}
                    </button>
                  </div>
                </div>
              )}

            </div>

            {/* Product Specifications Section */}
            <div>
              <h3 style={{ fontSize: '1.15rem', color: 'var(--text-dark)', fontWeight: '700', margin: '0 0 12px 0', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <FileText size={18} color="var(--primary-blue)" /> {t('productDetail.specifications', 'Product Specifications')}
              </h3>
              
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 240px), 1fr))',
                gap: '12px',
                backgroundColor: '#ffffff',
                border: '1px solid var(--border-light)',
                borderRadius: '12px',
                padding: '16px'
              }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-light)', fontWeight: '700', textTransform: 'uppercase' }}>{t('products.composition', 'Composition')}</span>
                  <span style={{ fontSize: '0.9rem', color: 'var(--text-dark)', fontWeight: '600', fontStyle: 'italic' }}>
                    {displayComposition || 'As per formulation standard'}
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-light)', fontWeight: '700', textTransform: 'uppercase' }}>{t('products.packing', 'Packaging')}</span>
                  <span style={{ fontSize: '0.9rem', color: 'var(--text-dark)', fontWeight: '600' }}>
                    {displayPacking || 'Standard Pack'}
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-light)', fontWeight: '700', textTransform: 'uppercase' }}>Dosage Form</span>
                  <span style={{ fontSize: '0.9rem', color: 'var(--text-dark)', fontWeight: '600' }}>
                    {cleanVal(product.form, 'Tablet / Capsule')}
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-light)', fontWeight: '700', textTransform: 'uppercase' }}>{t('productDetail.manufacturer', 'Manufacturer / Marketer')}</span>
                  <span style={{ fontSize: '0.9rem', color: 'var(--text-dark)', fontWeight: '600' }}>
                    {cleanVal(product.manufacturer || product.brand || product.company, 'Authorized Pharma Partner')}
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-light)', fontWeight: '700', textTransform: 'uppercase' }}>Category</span>
                  <span style={{ fontSize: '0.9rem', color: 'var(--text-dark)', fontWeight: '600' }}>
                    {displayCategory}
                  </span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-light)', fontWeight: '700', textTransform: 'uppercase' }}>{t('productDetail.skuCode', 'SKU Code')}</span>
                  <span style={{ fontSize: '0.9rem', color: 'var(--text-dark)', fontWeight: '600' }}>
                    {product.sku || 'N/A'}
                  </span>
                </div>
              </div>
            </div>

            {/* Description & Clinical Indications */}
            <div>
              <h3 style={{ fontSize: '1.15rem', color: 'var(--text-dark)', fontWeight: '700', margin: '0 0 10px 0', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Info size={18} color="var(--primary-blue)" /> {t('productDetail.descAndIndications', 'Description & Indications')}
              </h3>
              <div style={{
                backgroundColor: '#ffffff',
                border: '1px solid var(--border-light)',
                borderRadius: '12px',
                padding: '16px',
                color: 'var(--text-medium)',
                fontSize: '0.92rem',
                lineHeight: 1.65
              }}>
                {product.description || `${product.name} is a high-grade therapeutic pharmaceutical formulation distributed by Niyansh Pharma. Stored in temperature-controlled warehouses with batch compliance certificates.`}
              </div>
            </div>

            {/* Verified Medicine Uses, Features, Variants & Safety Information */}
            {product.verificationStatus !== 'pending_review' && (
              (product.therapeuticCategory ||
                (Array.isArray(product.uses) && product.uses.length > 0) ||
                (Array.isArray(product.keyFeatures) && product.keyFeatures.length > 0) ||
                (Array.isArray(product.variants) && product.variants.some((v) => v && v.verified !== false)) ||
                product.storageInstructions ||
                (Array.isArray(product.warnings) && product.warnings.length > 0)) && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {/* Uses & Therapeutic Class */}
                  {(product.therapeuticCategory || (Array.isArray(product.uses) && product.uses.length > 0)) && (
                    <div style={{ backgroundColor: '#ffffff', border: '1px solid var(--border-light)', borderRadius: '12px', padding: '16px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
                        <h3 style={{ fontSize: '1.05rem', color: 'var(--text-dark)', fontWeight: '700', margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Activity size={17} color="#0f766e" /> {t('productDetail.medicalUsesTitle', 'Medical Uses & Therapeutic Profile')}
                        </h3>
                        {product.therapeuticCategory && (
                          <span style={{ fontSize: '0.76rem', fontWeight: '700', backgroundColor: '#f0fdfa', color: '#0f766e', border: '1px solid #ccfbf1', padding: '3px 10px', borderRadius: '99px' }}>
                            {product.therapeuticCategory}
                          </span>
                        )}
                      </div>
                      {Array.isArray(product.uses) && product.uses.length > 0 && (
                        <ul style={{ margin: 0, paddingLeft: '18px', color: 'var(--text-medium)', fontSize: '0.9rem', lineHeight: 1.65, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          {product.uses.map((useItem, idx) => (
                            <li key={idx}>{useItem}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  {/* Key Features */}
                  {Array.isArray(product.keyFeatures) && product.keyFeatures.length > 0 && (
                    <div style={{ backgroundColor: '#ffffff', border: '1px solid var(--border-light)', borderRadius: '12px', padding: '16px' }}>
                      <h3 style={{ fontSize: '1.02rem', color: 'var(--text-dark)', fontWeight: '700', margin: '0 0 10px 0', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Sparkles size={16} color="var(--primary-blue)" /> {t('productDetail.keyFeaturesTitle', 'Key Features')}
                      </h3>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '8px' }}>
                        {product.keyFeatures.map((feat, idx) => (
                          <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '0.88rem', color: 'var(--text-medium)', backgroundColor: '#f8fafc', padding: '8px 10px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                            <CheckCircle2 size={15} color="#059669" style={{ flexShrink: 0, marginTop: '2px' }} />
                            <span>{feat}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Verified Available Variants */}
                  {Array.isArray(product.variants) && product.variants.filter((v) => v && v.verified !== false).length > 0 && (
                    <div style={{ backgroundColor: '#ffffff', border: '1px solid var(--border-light)', borderRadius: '12px', padding: '16px' }}>
                      <h3 style={{ fontSize: '1.02rem', color: 'var(--text-dark)', fontWeight: '700', margin: '0 0 10px 0', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Layers size={16} color="var(--primary-blue)" /> {t('productDetail.verifiedVariantsTitle', 'Verified Available Variants')}
                      </h3>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                        {product.variants
                          .filter((v) => v && v.verified !== false)
                          .map((v, idx) => {
                            const label = v.label || [v.strength, v.dosageForm, v.packSize].filter(Boolean).join(' • ');
                            return v.linkedProductId ? (
                              <Link
                                key={idx}
                                to={`/products/${v.linkedProductId}`}
                                style={{
                                  padding: '7px 12px',
                                  borderRadius: '8px',
                                  border: '1px solid #bfdbfe',
                                  backgroundColor: '#eff6ff',
                                  color: '#1e40af',
                                  fontSize: '0.82rem',
                                  fontWeight: '700',
                                  textDecoration: 'none',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                }}
                              >
                                <CheckCircle2 size={13} /> {label}
                              </Link>
                            ) : (
                              <span
                                key={idx}
                                style={{
                                  padding: '7px 12px',
                                  borderRadius: '8px',
                                  border: '1px solid var(--border-light)',
                                  backgroundColor: '#f8fafc',
                                  color: 'var(--text-dark)',
                                  fontSize: '0.82rem',
                                  fontWeight: '600',
                                }}
                              >
                                {label}
                              </span>
                            );
                          })}
                      </div>
                    </div>
                  )}

                  {/* Storage & Packaging */}
                  {(product.storageInstructions || product.packagingInfo) && (
                    <div style={{ backgroundColor: '#ffffff', border: '1px solid var(--border-light)', borderRadius: '12px', padding: '16px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '12px' }}>
                      {product.storageInstructions && (
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                          <Thermometer size={17} color="#0284c7" style={{ flexShrink: 0, marginTop: '2px' }} />
                          <div>
                            <div style={{ fontSize: '0.74rem', fontWeight: '700', color: 'var(--text-light)', textTransform: 'uppercase' }}>{t('productDetail.storageTitle', 'Storage Instructions')}</div>
                            <div style={{ fontSize: '0.88rem', color: 'var(--text-dark)', fontWeight: '600', marginTop: '2px' }}>{product.storageInstructions}</div>
                          </div>
                        </div>
                      )}
                      {product.packagingInfo && (
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
                          <Package size={17} color="#0284c7" style={{ flexShrink: 0, marginTop: '2px' }} />
                          <div>
                            <div style={{ fontSize: '0.74rem', fontWeight: '700', color: 'var(--text-light)', textTransform: 'uppercase' }}>{t('productDetail.packagingTitle', 'Packaging Details')}</div>
                            <div style={{ fontSize: '0.88rem', color: 'var(--text-dark)', fontWeight: '600', marginTop: '2px' }}>{product.packagingInfo}</div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Important Safety Warnings */}
                  {Array.isArray(product.warnings) && product.warnings.length > 0 && (
                    <div style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '12px', padding: '16px' }}>
                      <h3 style={{ fontSize: '1rem', color: '#991b1b', fontWeight: '800', margin: '0 0 8px 0', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <AlertTriangle size={17} color="#dc2626" /> {t('productDetail.warningsTitle', 'Important Precautions & Safety Warnings')}
                      </h3>
                      <ul style={{ margin: '0 0 10px 0', paddingLeft: '18px', color: '#7f1d1d', fontSize: '0.86rem', lineHeight: 1.6, display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        {product.warnings.map((w, idx) => (
                          <li key={idx}>{w}</li>
                        ))}
                      </ul>
                      <div style={{ fontSize: '0.76rem', color: '#991b1b', fontWeight: '600', borderTop: '1px solid #fecaca', paddingTop: '8px' }}>
                        {t('productDetail.medicalDisclaimer', 'Medical Disclaimer: Information shown is for licensed pharmacy & healthcare reference only. Always consult a registered medical practitioner. Do not self-medicate.')}
                      </div>
                    </div>
                  )}
                </div>
              )
            )}

          </div>

        </div>

        {/* Related Formulations Section */}
        {related.length > 0 && (
          <EnterpriseReveal>
          <div style={{ marginTop: '24px' }}>
            <div className="related-section-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
              <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                <h2 style={{ fontSize: 'clamp(1.15rem, 3vw, 1.4rem)', color: 'var(--text-dark)', fontWeight: '800', margin: '0 0 4px 0', lineHeight: 1.25 }}>
                  {t('productDetail.relatedTitle', 'Related Medicines & Formulations')}
                </h2>
                <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-medium)', lineHeight: 1.4 }}>
                  {t('productDetail.relatedDesc', 'Other high-demand therapeutic formulations in this category')}
                </p>
              </div>
              <Link
                to="/products"
                className="btn btn-outline btn-sm related-view-all-btn"
                style={{ textDecoration: 'none', whiteSpace: 'nowrap', flexShrink: 0, borderRadius: '8px', padding: '7px 14px', fontSize: '0.8rem' }}
              >
                {t('productDetail.viewAllCatalog', 'View All Catalog →')}
              </Link>
            </div>
            
            <div className="responsive-product-grid">
              {related.map((relProd) => (
                <ProductCard key={relProd._id} product={relProd} addToCart={addToCart} />
              ))}
            </div>
          </div>
          </EnterpriseReveal>
        )}

      </div>

      {/* Scroll-Triggered Sticky Bottom Quick-Add Bar */}
      {product.inStock && (
        <div
          className={`np-sticky-buybar ${showStickyBuyBar ? 'is-visible' : ''}`}
          aria-hidden={!showStickyBuyBar}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
            <div style={{ minWidth: 0, flex: '1 1 200px' }}>
              <div style={{ fontSize: '0.92rem', fontWeight: '800', color: 'var(--text-dark)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {product.name}
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-medium)', display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
                {showPtr ? (
                  <span style={{ color: '#0f766e', fontWeight: '700' }}>PTR: ₹{unitPrice.toFixed(2)}</span>
                ) : (
                  <span>MRP: ₹{unitMrp.toFixed(2)}</span>
                )}
                <span>• Qty: <strong>{quantity}</strong></span>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
              <button
                type="button"
                onClick={handleAddToCart}
                tabIndex={showStickyBuyBar ? 0 : -1}
                className={`btn btn-sm ${isAdded ? 'btn-secondary' : 'btn-primary'}`}
                style={{ padding: '8px 14px', borderRadius: '8px', fontWeight: '700', gap: '6px' }}
              >
                {isAdded ? <Check size={15} /> : <ShoppingBag size={15} />}
                <span>{isAdded ? t('products.addedToCart', 'Added') : t('products.addToCart', 'Add to Cart')}</span>
              </button>
              <button
                type="button"
                onClick={handleWhatsAppOrder}
                tabIndex={showStickyBuyBar ? 0 : -1}
                className="btn btn-sm btn-outline"
                style={{ padding: '8px 12px', borderRadius: '8px', fontWeight: '700', gap: '6px' }}
              >
                <MessageSquare size={15} />
                <span>WhatsApp</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default ProductDetail;
