import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { 
  ShieldCheck, 
  Award, 
  Truck, 
  Building2, 
  Target, 
  HeartHandshake, 
  CheckCircle2, 
  PhoneCall, 
  MessageSquare, 
  Users, 
  Layers, 
  Globe,
  ArrowRight,
  Package,
  Clock,
  Mail
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import AnimatedCounter from '../components/AnimatedCounter';
import useScrollReveal from '../hooks/useScrollReveal';
import usePageSeo from '../hooks/usePageSeo';
import { resolveVerifiedBrandLogo } from '../utils/brandLogos';
import {
  EnterpriseReveal,
  EnterpriseStaggerItem,
  SplitWordReveal,
  ScrollScrubParallax,
  ScrollProgressBar,
} from '../components/EnterpriseMotion';
import { gsap, ensureScrollTrigger, isReducedMotion } from '../utils/scrollEngine';
import { getCachedBanners, setCachedBanners, DEFAULT_ABOUT_HERO_BG } from '../utils/settingsCache';

function About() {
  const { t, language } = useLanguage();
  const aboutRootRef = useRef(null);
  useScrollReveal();
  usePageSeo({
    title: 'About Niyansh Pharma | Wholesale Pharma Distributor Since Rajkot',
    description:
      'Learn about Niyansh Pharma — trusted B2B pharmaceutical wholesale distributor in Rajkot, Gujarat delivering genuine WHO-GMP medicines and cold-chain supplies.',
    path: '/about',
  });

  useEffect(() => {
    if (typeof window === 'undefined' || isReducedMotion() || !aboutRootRef.current) return undefined;
    ensureScrollTrigger();
    const mm = gsap.matchMedia();

    mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
      const ctx = gsap.context(() => {
        const heroEl = aboutRootRef.current.querySelector('.np-page-hero');
        const crestEl = aboutRootRef.current.querySelector('.np-hero-logo-crest');
        if (heroEl && crestEl) {
          gsap.to(crestEl, {
            yPercent: 16,
            rotation: 10,
            ease: 'none',
            scrollTrigger: {
              trigger: heroEl,
              start: 'top top',
              end: 'bottom top',
              scrub: true,
            },
          });
        }

        const metricBars = aboutRootRef.current.querySelectorAll('.np-metric-bar');
        if (metricBars.length > 0) {
          gsap.fromTo(
            metricBars,
            { scaleX: 0 },
            {
              scaleX: 1,
              duration: 0.6,
              stagger: 0.08,
              ease: 'power3.out',
              scrollTrigger: {
                trigger: metricBars[0],
                start: 'top 88%',
                once: true,
              },
            }
          );
        }

        const warehouseClip = aboutRootRef.current.querySelector('.np-warehouse-clip');
        if (warehouseClip) {
          gsap.fromTo(
            warehouseClip,
            { clipPath: 'inset(7% round 24px)' },
            {
              clipPath: 'inset(0% round 12px)',
              ease: 'none',
              scrollTrigger: {
                trigger: warehouseClip,
                start: 'top 86%',
                end: 'top 42%',
                scrub: 0.9,
                once: true,
              },
            }
          );
        }
      }, aboutRootRef);

      return () => ctx.revert();
    });

    return () => mm.revert();
  }, []);
  const [heroImage, setHeroImage] = useState(() => getCachedBanners()?.aboutHeroImage || '');
  const [liveProductsCount, setLiveProductsCount] = useState(500);
  const [liveCompaniesCount, setLiveCompaniesCount] = useState(15);
  const [brandsList, setBrandsList] = useState([
    'Abbott', 'Alkem', 'Aristo', 'Biochem', 'Cipla', 'Daxia Healthcare', 'Dr. Morepen',
    'Glenmark', 'Healing Pharma', 'Intas', 'Ipca', 'Leeford Healthcare',
    'Lupin', 'Macleods', 'Mankind', 'Sun Pharma', 'Torrent', 'Troikaa Pharmaceuticals', 'Zydus Cadila'
  ]);

  useEffect(() => {
    fetch('/api/settings/banners', { cache: 'no-store' })
      .then(res => res.json())
      .then(data => {
        if (data.success && data.banners) {
          setCachedBanners(data.banners);
          setHeroImage(data.banners.aboutHeroImage || DEFAULT_ABOUT_HERO_BG);
        } else {
          setHeroImage((prev) => prev || DEFAULT_ABOUT_HERO_BG);
        }
      })
      .catch(err => {
        console.warn('Could not fetch banner settings:', err);
        setHeroImage((prev) => prev || DEFAULT_ABOUT_HERO_BG);
      });

    fetch('/api/products?limit=1')
      .then(res => res.json())
      .then(data => {
        if (data.success && typeof data.total === 'number' && data.total > 0) {
          setLiveProductsCount(data.total);
        }
      })
      .catch(err => console.warn('Could not fetch products count:', err));

    fetch('/api/products/meta/filters')
      .then(res => res.json())
      .then(data => {
        if (data.success) {
          const brandMap = new Map();
          const isMedicineOrProduct = (name) => {
            if (!name || typeof name !== 'string') return true;
            const clean = name.trim();
            if (clean.length < 2 || clean.length > 32) return true;
            if (/\b(tab|tablets?|cap|capsules?|inj|injection|syp|syrup|drop|drops|cream|gel|soap|susp|lotion|solution|powder|spray|wash|vial|amp|mouthwash|pads?|diaper|bandage)\b/i.test(clean)) return true;
            if (/\b\d+\s*(ml|gm|mg|mcg|iu|dt|sr|er|cr|pr|xl|ds|od|md)\b/i.test(clean)) return true;
            if (/\d+\/\d+|\(\d+/i.test(clean)) return true;
            if (/\d/.test(clean)) return true;
            return false;
          };

          const sanitizeAndAdd = (name) => {
            if (isMedicineOrProduct(name)) return;
            const clean = name.trim();
            const lower = clean.toLowerCase();
            if (!brandMap.has(lower)) {
              const formatted = clean === clean.toUpperCase() && clean.length > 3
                ? clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase()
                : clean;
              brandMap.set(lower, formatted);
            }
          };

          brandsList.forEach(sanitizeAndAdd);
          if (Array.isArray(data.companies)) data.companies.forEach(sanitizeAndAdd);

          const combined = Array.from(brandMap.values()).filter(Boolean).sort((a, b) => a.localeCompare(b));
          if (combined.length > 0) setBrandsList(combined);
          if (Array.isArray(data.companies) && data.companies.length > 0) {
            setLiveCompaniesCount(data.companies.length);
          }
        }
      })
      .catch(err => console.warn('Could not fetch companies count:', err));
  }, []);

  const stats = [
    { 
      numeric: liveProductsCount,
      suffix: '+',
      label: t('about.statFormulationsLabel', 'Registered Formulations'), 
      desc: t('about.statFormulationsDesc', 'Tablets, Capsules, Syrups, Injectables & Surgicals') 
    },
    { 
      numeric: 1200,
      suffix: '+',
      label: t('about.statClientsLabel', 'Retail & Hospital Clients'), 
      desc: t('about.statClientsDesc', 'Medical stores and healthcare institutions across Gujarat') 
    },
    { 
      numeric: liveCompaniesCount,
      suffix: '+',
      label: t('about.statPartnersLabel', 'Reputed Pharma Partners'), 
      desc: t('about.statPartnersDesc', 'Cipla, Sun Pharma, Abbott, Zydus, Daxia & more') 
    },
    { 
      numeric: 100,
      suffix: '%',
      label: t('about.statComplianceLabel', 'WHO-GMP Compliance'), 
      desc: t('about.statComplianceDesc', 'Strict regulatory quality and batch compliance') 
    }
  ];

  const values = [
    {
      icon: <ShieldCheck size={28} color="var(--primary-blue)" />,
      title: t('features.genuineTitle', '100% Genuine Medicines'),
      desc: t('features.genuineDesc', 'We enforce stringent authenticity protocols. Every batch is directly sourced from licensed pharmaceutical corporations with verified drug master files and manufacturer warranties.')
    },
    {
      icon: <Award size={28} color="var(--secondary-green)" />,
      title: t('hero.statSupplyChainLabel', 'WHO-GMP Quality Standards'),
      desc: t('features.genuineDesc', 'All distributed medicines and contract manufactured formulations comply with World Health Organization Good Manufacturing Practices (WHO-GMP) and national pharmacopeia guidelines.')
    },
    {
      icon: <Truck size={28} color="var(--accent-blue)" />,
      title: t('features.deliveryTitle', 'Fast & Temperature-Controlled Dispatch'),
      desc: t('features.deliveryDesc', 'Our specialized warehousing and delivery routes guarantee timely delivery to retail pharmacies, clinics, and hospitals across Rajkot, Saurashtra, and PAN India.')
    },
    {
      icon: <HeartHandshake size={28} color="var(--primary-blue)" />,
      title: t('features.pricingTitle', 'Ethical B2B Pricing & Trade Schemes'),
      desc: t('features.pricingDesc', 'We support independent pharmacy owners and institutions with transparent PTR wholesale rates, competitive margins, volume discounts, and attractive trade scheme bonuses.')
    }
  ];

  const infrastructureHighlights = [
    {
      title: t('about.warehouseTitle', 'Central Distribution Hub (Rajkot)'),
      desc: t('about.warehouseDesc', 'Equipped with temperature-controlled zones, high-density storage, and computerized batch-tracking inventory software for prompt picking and packing.')
    },
    {
      title: t('services.manufacturingTitle', 'Contract Manufacturing Network'),
      desc: t('services.manufacturingDesc', 'Collaborating with state-of-the-art third-party production facilities to formulate custom tablets, capsules, dry syrups, and injectables under private labels.')
    },
    {
      title: t('services.supplierTitle', 'Omnichannel B2B Support'),
      desc: t('services.supplierDesc', 'Instant digital order booking through our online Quick Order portal, WhatsApp automated dispatch desk, and direct phone order coordination.')
    },
    {
      title: t('about.warehousePill1', 'Regulatory & Quality Compliance'),
      desc: t('hero.badge', 'Complete statutory compliance with licensed wholesale drug storage, valid GST invoicing, and verified batch tracking.')
    }
  ];

  const handleWhatsApp = () => {
    const msg = language === 'gu' 
      ? "નમસ્તે નિયાંશ ફાર્મા, મારે આપની હોલસેલ અને દવા વિતરણ સેવાઓ વિશે વધુ જાણવું છે." 
      : language === 'hi' 
      ? "नमस्ते नियांश फार्मा, मुझे आपकी थोक दवा वितरण सेवाओं के बारे में अधिक जानकारी चाहिए।"
      : "Hello Niyansh Pharma team, I would like to know more about your pharmaceutical wholesale and distribution services.";
    window.open(`https://wa.me/919909923130?text=${encodeURIComponent(msg)}`, '_blank');
  };

  return (
    <div ref={aboutRootRef} style={{ width: '100%' }} className="animate-fade-in">
      <ScrollProgressBar />
      
      {/* Hero Section */}
      <section className="np-page-hero" style={heroImage ? {
        backgroundImage: `linear-gradient(145deg, rgba(7, 34, 59, 0.94), rgba(10, 48, 82, 0.92)), url("${heroImage}")`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        color: '#ffffff',
        padding: 'clamp(34px, 5vw, 52px) 0 clamp(36px, 5.5vw, 54px) 0'
      } : {
        color: '#ffffff',
        padding: 'clamp(34px, 5vw, 52px) 0 clamp(36px, 5.5vw, 54px) 0'
      }}>
        {/* Subtle Niyansh Pharma Circular Emblem Watermark Behind Hero */}
        <div className="np-hero-logo-crest" aria-hidden="true">
          <div className="np-hero-logo-ring">
            <img src="/np-hero-logo.png" alt="" loading="lazy" />
          </div>
        </div>
        <div className="container" style={{ textAlign: 'center', maxWidth: '850px', position: 'relative', zIndex: 2 }}>
          <span style={{
            backgroundColor: 'rgba(15, 118, 110, 0.25)',
            border: '1px solid rgba(45, 212, 191, 0.35)',
            color: '#5eead4',
            padding: '5px 14px',
            borderRadius: '6px',
            fontSize: '0.8rem',
            fontWeight: '700',
            textTransform: 'uppercase',
            letterSpacing: '0.06em',
            display: 'inline-block',
            marginBottom: '18px'
          }}>
            {t('about.badge', 'WHO-GMP Certified Pharmaceutical Distributor')}
          </span>
          <h1 style={{ fontSize: 'clamp(2.2rem, 4.5vw, 3.2rem)', color: '#ffffff', lineHeight: '1.2', fontWeight: '800', marginBottom: '20px' }}>
            {t('about.title', 'About Niyansh Pharma')}
          </h1>
          <p style={{ fontSize: '1.1rem', color: '#e2e8f0', lineHeight: '1.65', marginBottom: '30px' }}>
            {t('about.subtitle', 'Niyansh Pharma is a premier pharmaceutical wholesale distributor and stockist based in Rajkot, Gujarat. We bridge top pharmaceutical manufacturers with retail chemists, dispensaries, nursing homes, and hospitals across Western India.')}
          </p>

          <div style={{ display: 'flex', gap: '14px', justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link to="/products" className="btn btn-secondary" style={{ padding: '12px 28px', fontSize: '0.95rem' }}>
              {t('categories.viewProducts', 'Explore Products')}
            </Link>
            <button 
              onClick={handleWhatsApp} 
              className="btn btn-outline" 
              style={{ borderColor: '#ffffff', color: '#ffffff', padding: '12px 28px', fontSize: '0.95rem', gap: '8px' }}
            >
              <MessageSquare size={16} /> {t('common.whatsapp', 'Contact Sales')}
            </button>
          </div>
        </div>
      </section>

      {/* Metrics Counter Strip */}
      <section style={{ backgroundColor: 'var(--bg-surface)', borderBottom: '1px solid var(--border-light)', padding: 'clamp(28px, 5vw, 40px) 0' }}>
        <div className="container">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 155px), 1fr))', gap: 'clamp(14px, 3vw, 25px)', textAlign: 'center' }}>
            {stats.map((item, idx) => (
              <div key={idx} className="card-hover-pharma pharma-reveal" style={{ padding: '16px 12px', borderRadius: '14px', backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-light)' }}>
                <div style={{ fontSize: '2.4rem', fontWeight: '800', color: 'var(--primary-blue)', lineHeight: '1', fontFamily: 'var(--font-family-mono)', fontVariantNumeric: 'tabular-nums' }}>
                  <AnimatedCounter end={item.numeric} suffix={item.suffix} />
                </div>
                <div style={{ fontSize: '1.02rem', fontWeight: '700', color: 'var(--text-dark)', marginTop: '8px', marginBottom: '4px' }}>
                  {item.label}
                </div>
                <div style={{ fontSize: '0.84rem', color: 'var(--text-medium)', lineHeight: '1.4' }}>
                  {item.desc}
                </div>
                <div className="np-metric-bar" aria-hidden="true" />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Who We Are & Mission / Vision Section */}
      <section className="section" style={{ backgroundColor: 'var(--bg-main)' }}>
        <div className="container responsive-split-layout">
          <div>
            <span style={{
              backgroundColor: 'var(--bg-surface-alt)',
              border: '1px solid var(--border-light)',
              color: 'var(--primary-blue)',
              padding: '5px 12px',
              borderRadius: '6px',
              fontSize: '0.8rem',
              fontWeight: '700',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              display: 'inline-block',
              marginBottom: '15px'
            }}>
              {t('about.backgroundBadge', 'Our Background')}
            </span>
            <h2 style={{ fontSize: 'clamp(1.5rem, 4vw, 2.2rem)', marginBottom: '18px', color: 'var(--text-dark)' }}>
              {t('about.backgroundTitle', 'A Trusted Partner for Healthcare Retailers & Institutions')}
            </h2>
            <p style={{ color: 'var(--text-medium)', fontSize: '1rem', lineHeight: '1.7', marginBottom: '18px' }}>
              {t('about.backgroundP1', 'Headquartered at University Road in Rajkot, Niyansh Pharma was established with a singular objective: to eliminate supply-chain bottlenecks in the pharmaceutical distribution network by providing immediate access to genuine formulations at wholesale rates.')}
            </p>
            <p style={{ color: 'var(--text-medium)', fontSize: '1rem', lineHeight: '1.7', marginBottom: '25px' }}>
              {t('about.backgroundP2', 'Today, our catalogue comprises an extensive range of medicinal formulations ranging from essential antibiotics, cardiovascular and diabetic medications, dermatology topicals, and critical injectables to disposable medical supplies and wellness OTC brands.')}
            </p>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: '15px' }}>
              <div className="card" style={{ padding: '20px', border: '1px solid var(--border-light, #e2e8f0)', borderRadius: '10px' }}>
                <h3 style={{ fontSize: '1.1rem', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Target size={18} color="var(--primary-blue)" /> {t('about.ourMission', 'Our Mission')}
                </h3>
                <p style={{ fontSize: '0.88rem', color: 'var(--text-medium)', lineHeight: '1.5' }}>
                  {t('about.missionText', 'To ensure that vital, high-quality, and affordable pharmaceutical products reach every patient through an efficient, transparent, and technology-driven supply ecosystem.')}
                </p>
              </div>

              <div className="card" style={{ padding: '20px', border: '1px solid rgba(15, 118, 110, 0.25)', backgroundColor: 'rgba(15, 118, 110, 0.03)', borderRadius: '10px' }}>
                <h3 style={{ fontSize: '1.1rem', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Globe size={18} color="var(--secondary-green)" /> {t('about.ourVision', 'Our Vision')}
                </h3>
                <p style={{ fontSize: '0.88rem', color: 'var(--text-medium)', lineHeight: '1.5' }}>
                  {t('about.visionText', 'To become Gujarat’s most dependable healthcare supply-chain partner by continuously innovating our logistics, inventory availability, and customer service.')}
                </p>
              </div>
            </div>
          </div>

          {/* Quick Facility Spotlight Card */}
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div className="card pharma-reveal" style={{ padding: '30px', backgroundColor: 'var(--bg-card)', borderRadius: '16px' }}>
              <ScrollScrubParallax
                className="np-warehouse-clip"
                scaleFrom={1.12}
                scaleTo={1}
                yFrom={0}
                yTo={0}
                once={true}
                style={{ height: '220px', borderRadius: '12px', marginBottom: '20px' }}
              >
                <img 
                  src="/pharma-products.jpg" 
                  alt={t('about.warehouseTitle', 'Central Warehouse & Operations')}
                  loading="lazy"
                  style={{ width: '100%', height: '220px', objectFit: 'cover', display: 'block' }}
                  onError={(e) => { e.target.onerror = null; e.target.src = '/pharma-products.jpg'; }}
                />
              </ScrollScrubParallax>

              <h3 style={{ fontSize: '1.25rem', marginBottom: '10px', color: 'var(--primary-blue)' }}>
                {t('about.warehouseTitle', 'Central Warehouse & Operations')}
              </h3>
              <p style={{ fontSize: '0.9rem', color: 'var(--text-medium)', lineHeight: '1.6', marginBottom: '18px' }}>
                {t('about.warehouseDesc', 'Conveniently located at Panchayat Nagar-3, University Road, Rajkot. Our facility operates with strict sanitation and climate controls ensuring all medicines retain their pharmacopeial potency.')}
              </p>

              <div style={{ borderTop: '1px solid var(--border-light)', paddingTop: '15px', display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '0.88rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-medium)' }}>
                  <CheckCircle2 size={16} color="var(--secondary-green)" />
                  <span>{t('about.warehousePill1', 'Licensed wholesale drug storage & cold-chain distribution')}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-medium)' }}>
                  <CheckCircle2 size={16} color="var(--secondary-green)" />
                  <span>{t('about.warehousePill2', 'Daily dispatch routes covering Saurashtra & Gujarat')}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--text-medium)' }}>
                  <CheckCircle2 size={16} color="var(--secondary-green)" />
                  <span>{t('about.warehousePill3', 'Dedicated B2B account support for pharmacies')}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Values Section */}
      <section className="section" style={{ backgroundColor: 'var(--bg-surface)' }}>
        <div className="container">
          <EnterpriseReveal style={{ textAlign: 'center', maxWidth: '700px', margin: '0 auto 40px auto' }}>
            <SplitWordReveal text={t('about.whyChooseTitle', 'Why Healthcare Providers Choose Us')} className="section-title" />
            <p className="section-subtitle">
              {t('about.whyChooseSubtitle', 'We uphold the highest benchmarks in pharmaceutical distribution, trade terms, and client care.')}
            </p>
          </EnterpriseReveal>

          <div className="grid-2">
            {values.map((v, i) => (
              <EnterpriseStaggerItem key={i} index={i}>
                <div className="card card-hover-pharma" style={{ padding: '28px', display: 'flex', gap: '20px', alignItems: 'flex-start', height: '100%' }}>
                  <div style={{ backgroundColor: 'rgba(12, 61, 108, 0.06)', padding: '14px', borderRadius: '12px', display: 'flex', flexShrink: 0 }}>
                    {v.icon}
                  </div>
                  <div>
                    <h3 style={{ fontSize: '1.2rem', marginBottom: '8px', color: 'var(--text-dark)' }}>{v.title}</h3>
                    <p style={{ fontSize: '0.92rem', color: 'var(--text-medium)', lineHeight: '1.6' }}>{v.desc}</p>
                  </div>
                </div>
              </EnterpriseStaggerItem>
            ))}
          </div>
        </div>
      </section>

      {/* Infrastructure & Capabilities */}
      <section className="section" style={{ backgroundColor: 'var(--bg-main)' }}>
        <div className="container">
          <EnterpriseReveal style={{ textAlign: 'center', maxWidth: '700px', margin: '0 auto 40px auto' }}>
            <SplitWordReveal text={t('about.infraTitle', 'Infrastructure & Trade Capabilities')} className="section-title" />
            <p className="section-subtitle">
              {t('about.infraSubtitle', 'End-to-end supply solutions designed to support modern healthcare logistics.')}
            </p>
          </EnterpriseReveal>

          <div className="grid-4">
            {infrastructureHighlights.map((inf, idx) => (
              <EnterpriseStaggerItem key={idx} index={idx}>
                <div className="card" style={{ padding: '24px', display: 'flex', flexDirection: 'column', height: '100%' }}>
                  <div style={{ backgroundColor: 'rgba(56, 142, 60, 0.08)', width: '42px', height: '42px', borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '16px', color: 'var(--secondary-green)', fontWeight: '800' }}>
                    {idx + 1}
                  </div>
                  <h3 style={{ fontSize: '1.1rem', marginBottom: '10px', color: 'var(--primary-blue)' }}>{inf.title}</h3>
                  <p style={{ fontSize: '0.88rem', color: 'var(--text-medium)', lineHeight: '1.5', flex: 1 }}>{inf.desc}</p>
                </div>
              </EnterpriseStaggerItem>
            ))}
          </div>
        </div>
      </section>

      {/* Brands Collaboration Banner */}
      <section className="section" style={{ backgroundColor: 'var(--bg-surface)' }}>
        <div className="container" style={{ textAlign: 'center' }}>
          <SplitWordReveal text={t('about.brandNetworkTitle', 'Our Brand Network')} className="section-title" />
          <p className="section-subtitle">
            {t('about.brandNetworkSubtitle', 'Authorised distribution partner for India’s most trusted pharmaceutical manufacturers.')}
          </p>

          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '12px', marginTop: '24px' }}>
            {brandsList.slice(0, 36).map((b, i) => {
              const brandLogo = resolveVerifiedBrandLogo(b);
              return (
                <Link
                  key={i}
                  to={`/products?brand=${encodeURIComponent(b)}`}
                  title={t('hero.browseBrandTitle', { brand: b })}
                  className="brand-pill-card"
                >
                  <span
                    className="brand-pill-emblem"
                    style={brandLogo ? { backgroundColor: '#ffffff', padding: '2px', overflow: 'hidden' } : undefined}
                  >
                    {brandLogo ? (
                      <img
                        src={brandLogo}
                        alt={b}
                        loading="lazy"
                        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                        onError={(e) => { e.currentTarget.style.display = 'none'; }}
                      />
                    ) : (
                      <Building2 size={13} />
                    )}
                  </span>
                  <span>{b}</span>
                </Link>
              );
            })}
          </div>

          <div style={{ marginTop: '28px', textAlign: 'center' }}>
            <Link 
              to="/companies" 
              className="btn btn-outline"
              style={{ fontWeight: '700', padding: '10px 24px', fontSize: '0.9rem', borderRadius: '8px', borderColor: 'var(--primary-blue)', color: 'var(--primary-blue)' }}
            >
              {t('about.exploreAllCompanies', 'Explore All Authorized Pharmaceutical Companies')} &rarr;
            </Link>
          </div>
        </div>
      </section>

      {/* Verified Corporate Credentials & Operating Hours */}
      <section style={{ backgroundColor: 'var(--bg-card)', borderTop: '1px solid var(--border-light)', borderBottom: '1px solid var(--border-light)', padding: '40px 0' }}>
        <div className="container">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: '20px' }}>
            
            {/* Box 1: Operating Hours */}
            <div className="card card-hover-pharma" style={{ padding: '22px', display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
              <div style={{ backgroundColor: 'rgba(12, 61, 108, 0.08)', padding: '12px', borderRadius: '12px', color: 'var(--primary-blue)', flexShrink: 0 }}>
                <Clock size={22} />
              </div>
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: '800', marginBottom: '6px', color: 'var(--text-dark)' }}>
                  {language === 'gu' ? 'કામકાજના કલાકો' : language === 'hi' ? 'कार्य समय' : 'Business Operating Hours'}
                </h3>
                <div style={{ fontSize: '0.92rem', fontWeight: '700', color: 'var(--primary-blue)', marginBottom: '4px' }}>
                  9:00 AM – 9:00 PM <span style={{ fontSize: '0.8rem', color: 'var(--text-medium)', fontWeight: '500' }}>({language === 'gu' ? 'સોમવાર - શનિવાર' : language === 'hi' ? 'सोमवार - शनिवार' : 'Mon – Sat'})</span>
                </div>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-medium)', lineHeight: '1.4' }}>
                  <span><strong>{language === 'gu' ? 'લંચ બ્રેક' : language === 'hi' ? 'लंच ब्रेक' : 'Lunch Break'}:</strong> 2:00 PM – 4:00 PM</span><br/>
                  <span style={{ color: '#b91c1c', fontWeight: '600' }}>• {language === 'gu' ? 'રવિવાર: રજા' : language === 'hi' ? 'रविवार: अवकाश' : 'Sunday: Holiday'}</span>
                </div>
              </div>
            </div>

            {/* Box 2: Official Contact */}
            <div className="card card-hover-pharma" style={{ padding: '22px', display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
              <div style={{ backgroundColor: 'rgba(56, 142, 60, 0.08)', padding: '12px', borderRadius: '12px', color: 'var(--secondary-green)', flexShrink: 0 }}>
                <Mail size={22} />
              </div>
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: '800', marginBottom: '6px', color: 'var(--text-dark)' }}>
                  {language === 'gu' ? 'સત્તાવાર સંપર્ક' : language === 'hi' ? 'आधिकारिक संपर्क' : 'Official Communications'}
                </h3>
                <div style={{ fontSize: '0.92rem', fontWeight: '700', marginBottom: '4px' }}>
                  <a href="mailto:info@niyanshpharma.com" style={{ color: 'var(--primary-blue)', textDecoration: 'none' }}>
                    info@niyanshpharma.com
                  </a>
                </div>
                <div style={{ fontSize: '0.84rem', color: 'var(--text-medium)' }}>
                  <a href="tel:+919909923130" style={{ color: 'var(--text-dark)', fontWeight: '600', textDecoration: 'none' }}>
                    +91 99099 23130
                  </a> / <a href="tel:+919316566894" style={{ color: 'var(--text-dark)', fontWeight: '600', textDecoration: 'none' }}>
                    +91 93165 66894
                  </a>
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-light)', marginTop: '4px' }}>
                  Rajkot, Gujarat - 360005
                </div>
              </div>
            </div>

            {/* Box 3: Verified Statutory Registrations */}
            <div className="card card-hover-pharma" style={{ padding: '22px', display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
              <div style={{ backgroundColor: 'rgba(12, 61, 108, 0.08)', padding: '12px', borderRadius: '12px', color: 'var(--primary-blue)', flexShrink: 0 }}>
                <ShieldCheck size={22} />
              </div>
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: '800', marginBottom: '6px', color: 'var(--text-dark)' }}>
                  {language === 'gu' ? 'ચકાસાયેલ લાયસન્સ અને નોંધણી' : language === 'hi' ? 'सत्यापित लाइसेंस एवं पंजीकरण' : 'Verified Statutory Licenses'}
                </h3>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-medium)', lineHeight: '1.5' }}>
                  <div><strong>{t('about.drugLicLabel', 'Drug Lic:')}</strong> 20B GJ-RJT-264618, 21B GJ-RJT-264619</div>
                  <div><strong>GSTIN:</strong> 24BVXPP6108F2Z7</div>
                  <div><strong>{t('about.fssaiLicLabel', 'FSSAI Lic:')}</strong> 20726030000567</div>
                </div>
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* Call To Action Strip */}
      <section style={{
        backgroundColor: '#0A365C',
        borderTop: '1px solid rgba(255, 255, 255, 0.1)',
        color: '#ffffff',
        padding: '48px 0'
      }}>
        <div className="container" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '30px' }}>
          <div>
            <h2 style={{ color: '#ffffff', fontSize: '2rem', marginBottom: '8px' }}>
              {t('about.ctaTitle', 'Ready to do Business with Niyansh Pharma?')}
            </h2>
            <p style={{ color: '#e2e8f0', fontSize: '1.05rem', maxWidth: '680px' }}>
              {t('about.ctaSubtitle', 'Connect with our business development desk to unlock verified wholesale trade margins, credit terms, and reliable formulation dispatches.')}
            </p>
          </div>

          <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap' }}>
            <Link 
              to="/partner" 
              className="btn btn-secondary" 
              style={{ backgroundColor: 'var(--secondary-green)', padding: '14px 28px', fontSize: '1rem', gap: '8px' }}
            >
              <HeartHandshake size={18} /> {t('about.businessWithUsBtn', 'Business With Us')}
            </Link>
            <Link 
              to="/contact" 
              className="btn btn-outline" 
              style={{ borderColor: '#ffffff', color: '#ffffff', padding: '14px 28px', fontSize: '1rem', gap: '8px' }}
            >
              <PhoneCall size={18} /> {t('about.contactOfficeBtn', 'Contact Office')}
            </Link>
          </div>
        </div>
      </section>

    </div>
  );
}

export default About;
