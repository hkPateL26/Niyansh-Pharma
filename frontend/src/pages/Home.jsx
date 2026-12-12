import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { m, AnimatePresence } from 'framer-motion';
import {
  ShieldCheck, Truck, Percent, Headset, Globe, ShoppingCart, MessageSquare,
  PhoneCall, Mail, Search, ArrowRight, Award, Building2, Package, CheckCircle2, X, ChevronRight
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import AnimatedCounter from '../components/AnimatedCounter';
import HeroSlider from '../components/HeroSlider';
import { HeroAnimatedHeadline, HERO_EASE_OUT } from '../components/HeroKineticText';
import ErrorBoundary from '../components/ErrorBoundary';
import {
  EnterpriseReveal,
  EnterpriseStaggerItem,
  SplitWordReveal,
  ScrollScrubParallax,
  ScrollProgressBar,
} from '../components/EnterpriseMotion';
import { gsap, ScrollTrigger, ensureScrollTrigger, isReducedMotion } from '../utils/scrollEngine';
import useScrollReveal from '../hooks/useScrollReveal';
import usePageSeo from '../hooks/usePageSeo';
import { useLiveSync, SYNC_EVENTS } from '../utils/liveSync';
import { resolveVerifiedBrandLogo } from '../utils/brandLogos';
import {
  getCachedBanners,
  setCachedBanners,
  getCachedHomeContent,
  setCachedHomeContent,
  DEFAULT_HERO_BG,
  DEFAULT_HERO_SLIDES
} from '../utils/settingsCache';

function Home({ addToCart }) {
  const { t, language } = useLanguage();
  const navigate = useNavigate();
  const homeRootRef = useRef(null);
  useScrollReveal();
  usePageSeo({
    title:
      language === 'gu'
        ? 'નિયાંશ ફાર્મા - જથ્થાબંધ ફાર્માસ્યુટિકલ વિતરક | રાજકોટ, ગુજરાત'
        : language === 'hi'
        ? 'नियांश फार्मा - थोक दवा वितरक | राजकोट, गुजरात'
        : 'Niyansh Pharma - Wholesale Pharmaceutical Distributor | Gujarat',
    description:
      'Niyansh Pharma is a leading pharmaceutical wholesale distributor in Rajkot, Gujarat. Distributing genuine WHO-GMP medicines, OTC products, critical care injectables, and surgical medical supplies across Gujarat with fast dispatch.',
    path: '/',
  });

  // Phase 1: Desktop-only GSAP ScrollTrigger choreography (deferred past first paint to avoid forced reflow)
  useEffect(() => {
    if (typeof window === 'undefined' || isReducedMotion() || !homeRootRef.current) return undefined;
    let mm = null;
    const rafId = window.requestAnimationFrame(() => {
      if (!homeRootRef.current) return;
      ensureScrollTrigger();
      mm = gsap.matchMedia();

    mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
      const ctx = gsap.context(() => {
        const heroEl = homeRootRef.current.querySelector('.home-hero-section');
        const crestEl = homeRootRef.current.querySelector('.np-hero-logo-crest');
        if (heroEl && crestEl) {
          gsap.to(crestEl, {
            yPercent: 18,
            rotation: 12,
            ease: 'none',
            scrollTrigger: {
              trigger: heroEl,
              start: 'top top',
              end: 'bottom top',
              scrub: true,
            },
          });
        }

        const stepsGrid = homeRootRef.current.querySelector('.pharma-steps-grid');
        const stepsLine = homeRootRef.current.querySelector('.np-steps-progress-line');
        const stepCards = Array.from(homeRootRef.current.querySelectorAll('.pharma-step-card'));
        if (stepsGrid && stepsLine) {
          gsap.fromTo(
            stepsLine,
            { scaleX: 0 },
            {
              scaleX: 1,
              ease: 'none',
              scrollTrigger: {
                trigger: stepsGrid,
                start: 'top 82%',
                end: 'top 42%',
                scrub: 0.7,
                once: true,
                onUpdate: (self) => {
                  const activeCount = Math.max(1, Math.ceil(self.progress * stepCards.length));
                  stepCards.forEach((card, idx) => {
                    card.classList.toggle('is-step-active', idx < activeCount);
                  });
                },
              },
            }
          );
        }

        const specMatrix = homeRootRef.current.querySelector('.np-spec-matrix');
        const specBars = homeRootRef.current.querySelectorAll('.np-spec-bar');
        if (specMatrix && specBars.length > 0) {
          gsap.fromTo(
            specBars,
            { scaleX: 0 },
            {
              scaleX: 1,
              duration: 0.55,
              stagger: 0.08,
              ease: 'power3.out',
              scrollTrigger: {
                trigger: specMatrix,
                start: 'top 84%',
                once: true,
              },
            }
          );
        }

        const marqueeWrap = homeRootRef.current.querySelector('.brands-marquee-wrap');
        const marqueeTracks = Array.from(
          homeRootRef.current.querySelectorAll('.brands-marquee-track, .brands-marquee-track-reverse')
        );
        if (marqueeWrap && marqueeTracks.length > 0) {
          const rateProxy = { rate: 1 };
          const applyMarqueeRate = () => {
            marqueeTracks.forEach((track) => {
              if (typeof track.getAnimations !== 'function') return;
              track.getAnimations().forEach((anim) => {
                anim.playbackRate = rateProxy.rate;
              });
            });
          };

          ScrollTrigger.create({
            trigger: marqueeWrap,
            start: 'top bottom',
            end: 'bottom top',
            onUpdate: (self) => {
              const boost = 1 + Math.min(2.2, Math.abs(self.getVelocity()) / 700);
              gsap.killTweensOf(rateProxy);
              rateProxy.rate = boost;
              applyMarqueeRate();
              gsap.to(rateProxy, {
                rate: 1,
                duration: 0.75,
                ease: 'power2.out',
                onUpdate: applyMarqueeRate,
              });
            },
          });
        }

        const actionBand = homeRootRef.current.querySelector('.np-action-band-inner');
        if (actionBand) {
          gsap.fromTo(
            actionBand,
            { y: 20, opacity: 0.78 },
            {
              y: 0,
              opacity: 1,
              duration: 0.55,
              ease: 'power3.out',
              scrollTrigger: {
                trigger: actionBand,
                start: 'top 86%',
                once: true,
              },
            }
          );
        }
      }, homeRootRef);

      return () => ctx.revert();
    });
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      mm?.revert();
    };
  }, []);
  const initialBanners = useMemo(() => getCachedBanners(), []);
  const initialHome = useMemo(() => getCachedHomeContent(), []);

  const [heroSearch, setHeroSearch] = useState('');
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [liveProductsCount, setLiveProductsCount] = useState(initialHome?.liveProductsCount || 500);
  const [liveCompaniesCount, setLiveCompaniesCount] = useState(initialHome?.liveCompaniesCount || 15);
  const [isBannerLoading, setIsBannerLoading] = useState(!Array.isArray(initialBanners?.heroSlides));

  // Dynamic Banners & Home Content Settings (hydrated immediately from cache so custom photos never flash defaults on reload)
  const [heroBgImage, setHeroBgImage] = useState(initialBanners?.homeHeroImage || '');
  const [heroSlides, setHeroSlides] = useState(
    Array.isArray(initialBanners?.heroSlides) ? initialBanners.heroSlides : []
  );
  const [brandsList, setBrandsList] = useState(
    Array.isArray(initialHome?.brands) && initialHome.brands.length > 0
      ? initialHome.brands
      : [
          'Abbott', 'Alkem', 'Aristo', 'Biochem', 'Cipla', 'Daxia Healthcare', 'Dr. Morepen',
          'Glenmark', 'Healing Pharma', 'Intas', 'Ipca', 'Leeford Healthcare',
          'Lupin', 'Macleods', 'Mankind', 'Sun Pharma', 'Torrent', 'Troikaa Pharmaceuticals', 'Zydus Cadila'
        ]
  );
  const [companyLogoMap, setCompanyLogoMap] = useState({});
  const [categorySection, setCategorySection] = useState(
    initialHome?.categorySection && typeof initialHome.categorySection === 'object'
      ? initialHome.categorySection
      : { enabled: true, title: '', subtitle: '', buttonText: '' }
  );
  const [dynamicCategories, setDynamicCategories] = useState(
    Array.isArray(initialHome?.categories) && initialHome.categories.length > 0
      ? initialHome.categories
      : [
          {
            name: 'Pharma Products',
            title: t('categories.pharmaTitle', 'Pharma Medicines'),
            desc: t('categories.pharmaDesc', 'Tablets, Capsules, Syrups, Ointments & more.'),
            image: '/pharma-products.webp',
            link: '/products?category=Pharma Products'
          },
          {
            name: 'OTC Products',
            title: t('categories.otcTitle', 'OTC Products'),
            desc: t('categories.otcDesc', 'Over-the-counter medicines & wellness supplies.'),
            image: '/otc-products.webp',
            link: '/products?category=OTC Products'
          },
          {
            name: 'Injectables',
            title: t('categories.injectablesTitle', 'Injectables'),
            desc: t('categories.injectablesDesc', 'Critical care vials, ampoules, and IV infusions.'),
            image: '/injectables.webp',
            link: '/products?category=Injectables'
          },
          {
            name: 'Surgical & Medical Supplies',
            title: t('categories.surgicalTitle', 'Surgical & Medical'),
            desc: t('categories.surgicalDesc', 'Gloves, syringes, needles, dressings & consumables.'),
            image: '/surgical-supplies.webp',
            link: '/products?category=Surgical %26 Medical Supplies'
          }
        ]
  );

  const fetchBrandsAndStats = useCallback(() => {
    // 1. Fetch dynamic banners & admin-configured Hero Slider slides (always bypass HTTP cache)
    fetch('/api/settings/banners', { cache: 'no-store' })
      .then(res => res.json())
      .then(data => {
        if (data.success && data.banners) {
          setCachedBanners(data.banners);
          setHeroBgImage(data.banners.homeHeroImage || DEFAULT_HERO_BG);
          setHeroSlides(
            Array.isArray(data.banners.heroSlides)
              ? data.banners.heroSlides
              : DEFAULT_HERO_SLIDES
          );
        } else {
          setHeroBgImage((prev) => prev || DEFAULT_HERO_BG);
          setHeroSlides((prev) => (prev.length > 0 ? prev : DEFAULT_HERO_SLIDES));
        }
      })
      .catch(err => {
        console.warn('Could not load banner settings:', err);
        setHeroBgImage((prev) => prev || DEFAULT_HERO_BG);
        setHeroSlides((prev) => (prev.length > 0 ? prev : DEFAULT_HERO_SLIDES));
      })
      .finally(() => {
        setIsBannerLoading(false);
      });

    // 2. Fetch dynamic home brands & categories from settings + filters + companies + total count
    Promise.allSettled([
      fetch('/api/settings/home-content', { cache: 'no-store' }).then(r => r.json()),
      fetch('/api/products/meta/filters').then(r => r.json()),
      fetch('/api/companies').then(r => r.json()),
      fetch('/api/products?limit=1').then(r => r.json())
    ]).then(([settingsRes, filtersRes, companiesRes, countRes]) => {
      const brandMap = new Map();

      // Strict filter: Exclude individual medicine products & dosage forms from manufacturer list
      const isMedicineOrProduct = (name) => {
        if (!name || typeof name !== 'string') return true;
        const clean = name.trim();
        if (clean.length < 2 || clean.length > 32) return true;
        // Filter out pharmaceutical dosage forms & formulation terms
        if (/\b(tab|tablets?|cap|capsules?|inj|injection|syp|syrup|drop|drops|cream|gel|soap|susp|suspension|lotion|solution|powder|spray|wash|vial|amp|ampoule|mouthwash|pads?|diaper|bandage|dressing|ointment|oint|infusion|fluid|respule|inhaler)\b/i.test(clean)) return true;
        // Filter out strength numbers like 500mg, 10ml, 500/15, 200dt, 500sr, etc.
        if (/\b\d+\s*(ml|gm|mg|mcg|iu|dt|sr|er|cr|pr|xl|ds|od|md)\b/i.test(clean)) return true;
        if (/\d+\/\d+|\(\d+/i.test(clean)) return true;
        // Filter out numbers in brand name (indicative of medicine formulations like "Anastrazone 1")
        if (/\d/.test(clean)) return true;
        return false;
      };

      const addBrand = (name) => {
        if (isMedicineOrProduct(name)) return;
        const clean = name.trim();
        const lower = clean.toLowerCase();
        if (!brandMap.has(lower)) {
          let formatted = clean === clean.toUpperCase() && clean.length > 3
            ? clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase()
            : clean;
          
          if (lower === 'daxia') formatted = 'Daxia Healthcare';
          if (lower === 'zydus') formatted = 'Zydus Cadila';
          if (lower === 'troikaa') formatted = 'Troikaa Pharmaceuticals';
          if (lower === 'biochem') formatted = 'Biochem';
          brandMap.set(lower, formatted);
        }
      };

      // 1. Initial curated default manufacturers
      const coreManufacturers = [
        'Abbott', 'Alkem', 'Aristo', 'AstraZeneca', 'Biochem',
        'Cadila', 'Cipla', 'Daxia Healthcare', 'Dr. Morepen', 'Dr. Reddy\'s',
        'FDC Limited', 'Glenmark', 'Healing Pharma', 'Intas', 'Ipca',
        'Leeford Healthcare', 'Lupin', 'Macleods', 'Mankind', 'Pfizer',
        'Sanofi', 'Sun Pharma', 'Torrent', 'Troikaa Pharmaceuticals', 'Zydus Cadila'
      ];
      coreManufacturers.forEach(addBrand);

      // 2. From Settings
      if (settingsRes.status === 'fulfilled' && settingsRes.value.success) {
        if (Array.isArray(settingsRes.value.brands)) {
          settingsRes.value.brands.forEach(addBrand);
        }
        if (Array.isArray(settingsRes.value.categories)) {
          setDynamicCategories(settingsRes.value.categories);
        }
        if (settingsRes.value.categorySection && typeof settingsRes.value.categorySection === 'object') {
          setCategorySection(settingsRes.value.categorySection);
        }
      }

      // 3. From Registered Company Directory (Highest credibility)
      if (companiesRes.status === 'fulfilled' && companiesRes.value.success && Array.isArray(companiesRes.value.companies)) {
        const nextLogos = {};
        companiesRes.value.companies.forEach(c => {
          if (c && c.name) {
            addBrand(c.name);
            if (c.logoUrl && !c.logoUrl.includes('ui-avatars.com')) {
              nextLogos[c.name.trim().toLowerCase()] = c.logoUrl;
            }
          }
        });
        setCompanyLogoMap(prev => ({ ...prev, ...nextLogos }));
      }

      // 4. From Product Database Companies (Real Manufacturer Entities only)
      if (filtersRes.status === 'fulfilled' && filtersRes.value.success) {
        if (Array.isArray(filtersRes.value.companies)) {
          filtersRes.value.companies.forEach(addBrand);
          if (filtersRes.value.companies.length > 0) {
            setLiveCompaniesCount(filtersRes.value.companies.length);
          }
        }
      }

      // 5. Live product total
      if (countRes.status === 'fulfilled' && countRes.value.success && typeof countRes.value.total === 'number') {
        setLiveProductsCount(countRes.value.total);
      }

      const mergedBrands = Array.from(brandMap.values()).filter(Boolean).sort((a, b) => a.localeCompare(b));
      if (mergedBrands.length > 0) {
        setBrandsList(mergedBrands);
      }

      const nextCategories = (settingsRes.status === 'fulfilled' && settingsRes.value.success && Array.isArray(settingsRes.value.categories))
        ? settingsRes.value.categories
        : undefined;
      const nextCategorySection = (settingsRes.status === 'fulfilled' && settingsRes.value.success && settingsRes.value.categorySection && typeof settingsRes.value.categorySection === 'object')
        ? settingsRes.value.categorySection
        : undefined;
      const nextProdCount = (countRes.status === 'fulfilled' && countRes.value.success && typeof countRes.value.total === 'number')
        ? countRes.value.total
        : undefined;
      const nextCompCount = (filtersRes.status === 'fulfilled' && filtersRes.value.success && Array.isArray(filtersRes.value.companies) && filtersRes.value.companies.length > 0)
        ? filtersRes.value.companies.length
        : undefined;

      if (mergedBrands.length > 0 || nextCategories || nextCategorySection || nextProdCount || nextCompCount) {
        setCachedHomeContent({
          brands: mergedBrands.length > 0 ? mergedBrands : undefined,
          categories: nextCategories,
          categorySection: nextCategorySection,
          liveProductsCount: nextProdCount,
          liveCompaniesCount: nextCompCount
        });
      }
    }).catch(err => console.warn('Dynamic brands sync error:', err));
  }, []);

  useEffect(() => {
    fetchBrandsAndStats();
  }, [fetchBrandsAndStats]);

  // Real-time live sync across admin changes & mobile pull-to-refresh
  useLiveSync((event) => {
    if (
      event.type === SYNC_EVENTS.SETTINGS_UPDATED ||
      event.type === SYNC_EVENTS.COMPANY_MUTATED ||
      event.type === SYNC_EVENTS.PRODUCT_CREATED ||
      event.type === SYNC_EVENTS.PRODUCT_BULK_IMPORTED ||
      event.type === SYNC_EVENTS.PRODUCT_DELETED ||
      (event.type === 'TAB_FOCUSED_REVALIDATE' && event.payload?.source === 'pull-to-refresh')
    ) {
      fetchBrandsAndStats();
    }
  });

  // Dual counter-flow marquee streams (curated & optimized for locked 60 FPS performance)
  const { track1Stream, track2Stream } = useMemo(() => {
    const premierTrack1 = [
      'Cipla', 'Sun Pharma', 'Biochem', 'Zydus Cadila', 'Daxia Healthcare',
      'Abbott', 'Alkem Laboratories', 'Dr. Reddy\'s', 'Lupin', 'Mankind Pharma',
      'Torrent Pharmaceuticals', 'Glenmark', 'Ajanta Pharma', 'Macleods'
    ];

    const premierTrack2 = [
      'Troikaa Pharmaceuticals', 'Intas Pharmaceuticals', 'Ipca Laboratories',
      'Leeford Healthcare', 'Aristo Pharmaceuticals', 'Healing Pharma',
      'FDC Limited', 'Cadila Pharmaceuticals', 'AstraZeneca', 'Sanofi India',
      'Dr. Morepen', 'Pfizer', 'Akumentis Healthcare', 'Amanta Healthcare'
    ];

    // Combine premier list with any additional verified corporate companies from database
    const extraCompanies = (brandsList || []).filter(c => 
      !premierTrack1.includes(c) && !premierTrack2.includes(c) &&
      !/\b(clip|shampoo|freight|rotacaps?|forte|pudina|drops?|cream|gel|soap|tab|tablets?|cap|capsules?|inj|injection|dus\.pow|support|watch|bandage|dressing)\b/i.test(c)
    );

    const fullTrack1 = [...premierTrack1, ...extraCompanies.filter((_, i) => i % 2 === 0).slice(0, 4)];
    const fullTrack2 = [...premierTrack2, ...extraCompanies.filter((_, i) => i % 2 === 1).slice(0, 4)];

    return {
      track1Stream: [...fullTrack1, ...fullTrack1], // Loop twice for continuous infinite marquee
      track2Stream: [...fullTrack2, ...fullTrack2]
    };
  }, [brandsList]);

  const handleHeroSearchSubmit = (e) => {
    e.preventDefault();
    if (heroSearch.trim()) {
      navigate(`/products?search=${encodeURIComponent(heroSearch.trim())}`);
    } else {
      navigate('/products');
    }
  };

  const categories = useMemo(
    () => (Array.isArray(dynamicCategories) ? dynamicCategories.filter((c) => c && c.enabled !== false) : []),
    [dynamicCategories]
  );
  const categorySectionTitle = categorySection?.title?.trim() || t('categories.title', 'Shop By Category');
  const categorySectionSubtitle = categorySection?.subtitle !== undefined && categorySection?.subtitle !== ''
    ? categorySection.subtitle
    : t('categories.subtitle', 'We distribute a comprehensive portfolio of pharmaceutical and clinical supplies.');
  const defaultCategoryBtnText = categorySection?.buttonText?.trim() || t('categories.viewProducts', 'Explore Category');

  const features = [
    {
      code: 'SPEC-01',
      icon: <ShieldCheck size={20} color="var(--pharma-teal, #0f766e)" />,
      title: t('features.genuineTitle', 'Genuine & Quality Assured'),
      desc: t('features.genuineDesc', '100% genuine products sourced directly from reputed pharmaceutical companies.')
    },
    {
      code: 'SPEC-02',
      icon: <Globe size={20} color="var(--pharma-teal, #0f766e)" />,
      title: t('features.networkTitle', 'Strong Network'),
      desc: t('features.networkDesc', 'Extensive distribution reach covering Rajkot, Gujarat, and surrounding regions.')
    },
    {
      code: 'SPEC-03',
      icon: <Percent size={20} color="var(--pharma-teal, #0f766e)" />,
      title: t('features.pricingTitle', 'Competitive Wholesale Rates'),
      desc: t('features.pricingDesc', 'Best profit margins and wholesale pricing structures for medical stores.')
    },
    {
      code: 'SPEC-04',
      icon: <Truck size={20} color="var(--pharma-teal, #0f766e)" />,
      title: t('features.deliveryTitle', 'Fast & Reliable Delivery'),
      desc: t('features.deliveryDesc', 'Timely and safe delivery mapping medical stores, clinics, and hospitals.')
    },
    {
      code: 'SPEC-05',
      icon: <Headset size={20} color="var(--pharma-teal, #0f766e)" />,
      title: t('features.supportTitle', 'Professional Support'),
      desc: t('features.supportDesc', 'Our dedicated customer care team resolves order queries promptly.')
    },
    {
      code: 'SPEC-06',
      icon: <ShieldCheck size={20} color="var(--pharma-teal, #0f766e)" />,
      title: t('features.coldChainTitle', 'Cold-Chain Logistics'),
      desc: t('features.coldChainDesc', 'Strict temperature-controlled handling for insulin, vaccines, and biologics.')
    }
  ];

  const brands = [
    'Abbott',
    'Alkem',
    'Biochem',
    'Cipla',
    'Dr. Morepen',
    'Healing Pharma',
    'Intas',
    'Leeford Healthcare',
    'Namcare Pharma',
    'Steris Pharma',
    'Sun Pharma',
    'Troikaa Pharmaceuticals',
    'Zydus'
  ];

  const handleQuickWhatsApp = () => {
    const msg = language === 'gu'
      ? "નમસ્તે નિયાંશ ફાર્મા, મારે હોલસેલ દવાનો ઓર્ડર આપવો છે. કૃપા કરીને વિગતો આપો."
      : language === 'hi'
      ? "नमस्ते नियांश फार्मा, मुझे थोक दवा ऑर्डर करना है। कृपया सहायता करें।"
      : "Hello Niyansh Pharma, I would like to place a quick wholesale order. Please guide me.";
    window.open(`https://wa.me/919909923130?text=${encodeURIComponent(msg)}`, '_blank');
  };

  const enabledHeroSlides = useMemo(
    () =>
      Array.isArray(heroSlides)
        ? heroSlides.filter((s) => s && s.enabled !== false && typeof s.image === 'string' && s.image.trim().length > 0)
        : [],
    [heroSlides]
  );

  const safeSlideIndex =
    enabledHeroSlides.length > 0 ? Math.min(activeSlideIndex, enabledHeroSlides.length - 1) : 0;
  const activeSlide = enabledHeroSlides[safeSlideIndex] || null;
  const showEmbeddedSlider = enabledHeroSlides.length > 0 || isBannerLoading;

  const splitSlideHeadline = (rawTitle) => {
    const clean = (rawTitle || '').trim();
    if (!clean) return null;
    const words = clean.split(/\s+/);
    if (words.length <= 2) {
      return { lead: '', highlight: clean };
    }
    const highlightCount = words.length >= 4 ? 2 : 1;
    return {
      lead: words.slice(0, words.length - highlightCount).join(' '),
      highlight: words.slice(words.length - highlightCount).join(' '),
    };
  };

  const rawSlideTitle = (activeSlide?.title || '').trim();
  const translatedSlideTitle = rawSlideTitle === 'Genuine Formulations & Critical Care'
    ? t('hero.defaultSlideTitle', rawSlideTitle)
    : rawSlideTitle;
  const dynamicHeadline = splitSlideHeadline(translatedSlideTitle);
  const rawBadge = (activeSlide?.badge || '').trim();
  const activeBadgeText = (rawBadge === 'WHO-GMP CERTIFIED SUPPLY'
    ? t('hero.defaultSlideBadge', rawBadge)
    : rawBadge) || t('hero.badge', 'Authorized Wholesale & Distribution • PAN India');
  const rawSubtitle = (activeSlide?.subtitle || '').trim();
  const activeSubtitleText =
    (rawSubtitle === 'Direct wholesale distribution across Rajkot & Gujarat with verified batch compliance.'
      ? t('hero.defaultSlideSubtitle', rawSubtitle)
      : rawSubtitle) ||
    t('hero.subtitle', 'Niyansh Pharma delivers genuine healthcare formulations, generic medicines, and hospital consumables from certified manufacturers with verified batch compliance and prompt delivery across Saurashtra & Gujarat.');
  const activeHighlights = Array.isArray(activeSlide?.highlights) ? activeSlide.highlights.filter(Boolean).slice(0, 4) : [];
  const activeMrpLabel = (activeSlide?.mrpLabel || '').trim();
  const activeSchemeTag = (activeSlide?.schemeTag || '').trim();
  const activeComposition = (activeSlide?.composition || '').trim();
  const rawCtaText = (activeSlide?.ctaText || '').trim();
  const activeCtaText = rawCtaText === 'Browse Catalog'
    ? t('hero.browseCatalog', 'Browse Catalog')
    : rawCtaText;
  const activeCtaLink = (activeSlide?.ctaLink || '').trim() || '/products';
  const isExternalCta = /^https?:\/\//i.test(activeCtaLink);

  return (
    <div ref={homeRootRef} style={{ width: '100%' }}>
      <ScrollProgressBar />
      
      {/* Clinical Enterprise Hero Section */}
      <section className="home-hero-section np-hero-clinical" style={heroBgImage ? {
        backgroundImage: `linear-gradient(145deg, rgba(7, 34, 59, 0.94), rgba(10, 48, 82, 0.92)), url("${heroBgImage}")`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        color: '#ffffff',
        padding: 'clamp(28px, 4.2vw, 46px) 0 clamp(26px, 4vw, 42px) 0'
      } : {
        color: '#ffffff',
        padding: 'clamp(28px, 4.2vw, 46px) 0 clamp(26px, 4vw, 42px) 0'
      }}>
        {/* Subtle Niyansh Pharma Circular Emblem Watermark Behind Hero */}
        <div className="np-hero-logo-crest" aria-hidden="true">
          <div className="np-hero-logo-ring">
            <img src="/np-hero-logo.webp" alt="" width="230" height="184" loading="eager" fetchPriority="high" />
          </div>
        </div>

        <div className="container" style={{ position: 'relative', zIndex: 2 }}>
          <div className="hero-container-grid">
            <div style={{ minWidth: 0 }}>
              <AnimatePresence mode="wait" initial={false}>
                <m.div
                  key={activeSlide?.id || `hero-slide-${safeSlideIndex}`}
                  className="hero-dynamic-copy"
                  initial={{ opacity: 1 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0, y: -6, transition: { duration: 0.16, ease: HERO_EASE_OUT } }}
                >
                  {/* Clean Clinical Kicker + Optional MRP/Scheme Tag (Decoration: fade only) */}
                  <m.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ duration: 0.24, ease: HERO_EASE_OUT }}
                    style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}
                  >
                    <div className="np-hero-kicker" style={{ marginBottom: 0 }}>
                      <span>{activeBadgeText}</span>
                    </div>
                    {activeSchemeTag && activeSchemeTag.toLowerCase() !== activeBadgeText.toLowerCase() && (
                      <span style={{
                        fontSize: '0.7rem',
                        fontWeight: '800',
                        padding: '3px 9px',
                        borderRadius: '999px',
                        backgroundColor: 'rgba(245, 158, 11, 0.18)',
                        border: '1px solid rgba(251, 191, 36, 0.4)',
                        color: '#fde68a',
                        letterSpacing: '0.04em',
                        textTransform: 'uppercase'
                      }}>
                        {activeSchemeTag}
                      </span>
                    )}
                    {activeMrpLabel && (
                      <span style={{
                        fontSize: '0.72rem',
                        fontWeight: '800',
                        fontFamily: 'var(--font-family-mono)',
                        padding: '3px 10px',
                        borderRadius: '999px',
                        backgroundColor: 'rgba(20, 184, 166, 0.2)',
                        border: '1px solid rgba(94, 234, 212, 0.4)',
                        color: '#5eead4'
                      }}>
                        {activeMrpLabel}
                      </span>
                    )}
                  </m.div>

                  {dynamicHeadline ? (
                    <HeroAnimatedHeadline
                      lead={dynamicHeadline.lead}
                      highlight={dynamicHeadline.highlight}
                      style={{
                        fontSize: 'clamp(1.75rem, 3.9vw, 2.85rem)',
                        color: '#ffffff',
                        lineHeight: '1.14',
                        fontWeight: '800',
                        letterSpacing: '-0.028em',
                        marginBottom: '12px',
                        fontFamily: 'var(--font-family-headings)'
                      }}
                    />
                  ) : (
                    <HeroAnimatedHeadline
                      lead={t('hero.title', 'Your Trusted Partner in')}
                      highlight={t('hero.titleHighlight', 'Pharma, OTC & Surgical')}
                      tail={t('hero.titleEnd', 'Supplies')}
                      style={{
                        fontSize: 'clamp(1.75rem, 3.9vw, 2.85rem)',
                        color: '#ffffff',
                        lineHeight: '1.14',
                        fontWeight: '800',
                        letterSpacing: '-0.028em',
                        marginBottom: '12px',
                        fontFamily: 'var(--font-family-headings)'
                      }}
                    />
                  )}

                  {activeComposition && !activeSubtitleText.toLowerCase().includes(activeComposition.toLowerCase().split(' ')[0]) && (
                    <m.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.3, delay: 0.08, ease: HERO_EASE_OUT }}
                      style={{
                        fontSize: '0.84rem',
                        fontWeight: '700',
                        color: '#99f6e4',
                        marginBottom: '6px',
                        letterSpacing: '0.01em'
                      }}
                    >
                      {activeComposition}
                    </m.div>
                  )}

                  <m.p
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.34, delay: 0.09, ease: HERO_EASE_OUT }}
                    style={{ fontSize: 'clamp(0.92rem, 1.9vw, 1rem)', color: '#cbd5e1', marginBottom: activeHighlights.length > 0 ? '14px' : '18px', maxWidth: '52ch', fontWeight: '400', lineHeight: '1.58' }}
                  >
                    {activeSubtitleText}
                  </m.p>

                  {activeHighlights.length > 0 && (
                    <m.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.3, delay: 0.14, ease: HERO_EASE_OUT }}
                      style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 16px', marginBottom: '18px' }}
                    >
                      {activeHighlights.slice(0, 3).map((item, hIdx) => (
                        <span
                          key={`${safeSlideIndex}-${item}-${hIdx}`}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            color: '#e2e8f0',
                            fontSize: '0.8rem',
                            fontWeight: '600'
                          }}
                        >
                          <CheckCircle2 size={13} color="#5eead4" style={{ flexShrink: 0 }} />
                          <span>{item}</span>
                        </span>
                      ))}
                    </m.div>
                  )}
                </m.div>
              </AnimatePresence>

                {/* Direct B2B Medicine / Salt / Company Search Bar */}
                <form onSubmit={handleHeroSearchSubmit} className="np-hero-search-form" role="search" aria-label={t('hero.searchCatalogAriaLabel', 'Search pharmaceutical catalog')}>
                  <Search size={18} color="#64748b" style={{ flexShrink: 0 }} />
                  <input
                    type="text"
                    value={heroSearch}
                    onChange={(e) => setHeroSearch(e.target.value)}
                    placeholder={t('hero.searchPlaceholder', 'Search medicine, salt composition, or company...')}
                    className="np-hero-search-input"
                  />
                  {heroSearch && (
                    <button
                      type="button"
                      onClick={() => setHeroSearch('')}
                      aria-label={t('hero.clearSearchAria', 'Clear search')}
                      style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', padding: '4px', display: 'flex', alignItems: 'center' }}
                    >
                      <X size={15} />
                    </button>
                  )}
                  <button type="submit" className="np-hero-search-btn">
                    <span>{t('common.search', 'Search')}</span>
                    <ArrowRight size={15} />
                  </button>
                </form>

                {/* Two-Level B2B Action Hierarchy */}
                <div className="hero-cta-buttons" style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                  {activeCtaText ? (
                    isExternalCta ? (
                      <a href={activeCtaLink} target="_blank" rel="noopener noreferrer" className="btn hero-quick-order-btn" style={{ padding: '11px 20px', fontSize: '0.92rem', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                        <AnimatePresence mode="popLayout" initial={false}>
                          <m.span
                            key={activeCtaText}
                            initial={{ opacity: 0, y: 5 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -5 }}
                            transition={{ duration: 0.18, ease: HERO_EASE_OUT }}
                          >
                            {activeCtaText}
                          </m.span>
                        </AnimatePresence>
                        <ArrowRight size={16} />
                      </a>
                    ) : (
                      <Link to={activeCtaLink} className="btn hero-quick-order-btn" style={{ padding: '11px 20px', fontSize: '0.92rem', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                        <AnimatePresence mode="popLayout" initial={false}>
                          <m.span
                            key={activeCtaText}
                            initial={{ opacity: 0, y: 5 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -5 }}
                            transition={{ duration: 0.18, ease: HERO_EASE_OUT }}
                          >
                            {activeCtaText}
                          </m.span>
                        </AnimatePresence>
                        <ArrowRight size={16} />
                      </Link>
                    )
                  ) : (
                    <Link to="/quick-order" className="btn hero-quick-order-btn" style={{ padding: '11px 20px', fontSize: '0.92rem', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                      <Package size={17} /> {t('hero.quickOrder', 'Quick Order Pad')}
                    </Link>
                  )}

                  {activeCtaLink !== '/companies' && (
                    <Link to="/companies" className="btn hero-whatsapp-btn" style={{ padding: '11px 18px', fontSize: '0.9rem', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                      <Building2 size={16} /> {t('hero.browseCompanies', 'Browse Companies')}
                    </Link>
                  )}

                  <button onClick={handleQuickWhatsApp} type="button" style={{ background: 'transparent', border: 'none', color: '#cbd5e1', padding: '8px 6px', fontSize: '0.88rem', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', textDecoration: 'underline', textUnderlineOffset: '4px' }}>
                    <MessageSquare size={15} color="#2dd4bf" /> {t('hero.whatsappOrder', 'WhatsApp Order')}
                  </button>
                </div>
            </div>

            {/* Right Column: Embedded Hero Slider or Wholesale Advantage Frame */}
            <div style={{ minWidth: 0 }}>
              {showEmbeddedSlider ? (
                <ErrorBoundary fallback={null}>
                  <HeroSlider
                    slides={heroSlides}
                    loading={isBannerLoading}
                    embedded
                    showOverlay={false}
                    onSlideChange={setActiveSlideIndex}
                  />
                </ErrorBoundary>
              ) : (
                <div className="hero-trust-card pharma-glass-card" style={{
                  borderRadius: '10px', padding: 'clamp(18px, 3vw, 26px)', minWidth: 0
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '16px', borderBottom: '1px solid rgba(255, 255, 255, 0.14)', paddingBottom: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <ShieldCheck size={18} color="#2dd4bf" />
                      <h3 style={{ color: '#ffffff', fontSize: 'clamp(0.98rem, 2.8vw, 1.12rem)', fontWeight: '700', margin: 0 }}>
                        {t('hero.wholesaleAdvantage', 'Wholesale Supply Metrics')}
                      </h3>
                    </div>
                    <span style={{ fontSize: '0.72rem', fontFamily: 'var(--font-family-mono)', backgroundColor: 'rgba(45, 212, 191, 0.16)', color: '#5eead4', border: '1px solid rgba(45, 212, 191, 0.35)', fontWeight: '700', padding: '2px 8px', borderRadius: '6px', letterSpacing: '0.04em' }}>
                      {t('hero.liveB2B', 'LIVE B2B')}
                    </span>
                  </div>

                  <div className="hero-stat-grid" style={{ marginBottom: '16px' }}>
                    <div style={{ backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: '8px', padding: '12px', border: '1px solid rgba(255,255,255,0.1)' }}>
                      <div style={{ fontSize: 'clamp(1.15rem, 3vw, 1.4rem)', fontWeight: '700', color: '#ffffff', lineHeight: 1.15 }}>
                        <AnimatedCounter end={liveProductsCount} suffix="+" className="animated-stat-glow" />
                      </div>
                      <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '4px' }}>{t('hero.statFormulationsLabel', 'WHO-GMP Formulations')}</div>
                    </div>
                    <div style={{ backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: '8px', padding: '12px', border: '1px solid rgba(255,255,255,0.1)' }}>
                      <div style={{ fontSize: 'clamp(1.15rem, 3vw, 1.4rem)', fontWeight: '700', color: '#5eead4', lineHeight: 1.15 }}>
                        <AnimatedCounter end={liveCompaniesCount} suffix="+" className="animated-stat-glow" style={{ color: '#5eead4' }} />
                      </div>
                      <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '4px' }}>{t('hero.statCompaniesLabel', 'Pharma Manufacturers')}</div>
                    </div>
                    <div style={{ backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: '8px', padding: '12px', border: '1px solid rgba(255,255,255,0.1)' }}>
                      <div style={{ fontSize: 'clamp(1.05rem, 2.8vw, 1.25rem)', fontWeight: '700', color: '#ffffff', lineHeight: 1.15 }}>
                        <AnimatedCounter end={100} suffix="%" className="animated-stat-glow" />
                      </div>
                      <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '4px' }}>{t('hero.statSupplyChainLabel', 'WHO-GMP Verified Batch')}</div>
                    </div>
                    <div style={{ backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: '8px', padding: '12px', border: '1px solid rgba(255,255,255,0.1)' }}>
                      <div style={{ fontSize: 'clamp(1.05rem, 2.8vw, 1.25rem)', fontWeight: '700', color: '#cbd5e1', lineHeight: 1.15 }}>
                        <AnimatedCounter end={99.8} decimals={1} suffix="%" className="animated-stat-glow" style={{ color: '#cbd5e1' }} />
                      </div>
                      <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: '4px' }}>{t('hero.statDispatchLabel', 'Same-Day Dispatch Rate')}</div>
                    </div>
                  </div>

                  <div style={{ padding: '11px 14px', backgroundColor: 'rgba(4, 15, 28, 0.45)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.08)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                    <div>
                      <span style={{ fontSize: '0.72rem', color: '#94a3b8', display: 'block' }}>{t('hero.callWholesaleDesk', 'Rajkot Dispatch Desk')}</span>
                      <a href="tel:+919909923130" style={{ color: '#ffffff', fontWeight: '700', fontSize: '0.96rem', fontFamily: 'var(--font-family-mono)', textDecoration: 'none', whiteSpace: 'nowrap' }}>+91 99099 23130</a>
                    </div>
                    <a 
                      href="https://wa.me/919909923130?text=Hello%20Niyansh%20Pharma%2C%20I%20would%20like%20to%20place%20a%20wholesale%20order." 
                      target="_blank" 
                      rel="noopener noreferrer"
                      style={{ backgroundColor: '#0f766e', color: '#ffffff', padding: '8px 14px', borderRadius: '7px', fontSize: '0.82rem', fontWeight: '600', display: 'inline-flex', alignItems: 'center', gap: '6px', textDecoration: 'none', minHeight: '36px' }}
                    >
                      <MessageSquare size={14} /> WhatsApp Desk
                    </a>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Operational SLA Strip below Hero */}
          {showEmbeddedSlider && (
            <div className="np-sla-strip">
              <div className="np-sla-cell">
                <div className="np-sla-val">
                  <AnimatedCounter end={liveProductsCount} suffix="+" />
                </div>
                <div className="np-sla-label">{t('hero.statFormulationsLabel', 'Quality Formulations')}</div>
                <span className="np-sla-sub">{t('hero.slaActiveSkus', 'Active Wholesale SKUs')}</span>
              </div>

              <div className="np-sla-cell">
                <div className="np-sla-val" style={{ color: '#5eead4' }}>
                  <AnimatedCounter end={liveCompaniesCount} suffix="+" />
                </div>
                <div className="np-sla-label">{t('hero.statCompaniesLabel', 'Pharma Network')}</div>
                <span className="np-sla-sub">{t('hero.slaDirectMfg', 'Direct Manufacturers')}</span>
              </div>

              <div className="np-sla-cell">
                <div className="np-sla-val">
                  <AnimatedCounter end={100} suffix="%" />
                </div>
                <div className="np-sla-label">{t('hero.statSupplyChainLabel', 'Certified Supply Chain')}</div>
                <span className="np-sla-sub">{t('hero.slaFdcaVerified', 'FDCA & WHO-GMP Verified')}</span>
              </div>

              <div className="np-sla-cell">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                  <div>
                    <div className="np-sla-val" style={{ color: '#5eead4' }}>
                      <AnimatedCounter end={99.8} decimals={1} suffix="%" />
                    </div>
                    <div className="np-sla-label">{t('hero.statDispatchLabel', 'Dispatch in Saurashtra')}</div>
                  </div>
                  <a
                    href="tel:+919909923130"
                    style={{ backgroundColor: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.16)', color: '#ffffff', padding: '6px 10px', borderRadius: '6px', fontSize: '0.76rem', fontWeight: '600', fontFamily: 'var(--font-family-mono)', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '5px', whiteSpace: 'nowrap' }}
                  >
                    <PhoneCall size={12} color="#2dd4bf" /> +91 99099 23130
                  </a>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Shop By Category Section */}
      {categorySection?.enabled !== false && categories.length > 0 && (
      <section className="section" style={{ backgroundColor: 'var(--bg-surface)' }}>
        <div className="container">
          <EnterpriseReveal>
            <SplitWordReveal key={categorySectionTitle} text={categorySectionTitle} className="section-title" />
            {categorySectionSubtitle && (
              <p className="section-subtitle">{categorySectionSubtitle}</p>
            )}
          </EnterpriseReveal>
          
          <div className="grid-4">
            {categories.map((cat, i) => {
              const cardLink = String(cat.link || '/products').trim() || '/products';
              const isExternalLink = /^https?:\/\//i.test(cardLink);
              const btnLabel = String(cat.buttonText || '').trim() || defaultCategoryBtnText;
              return (
              <EnterpriseStaggerItem key={cat.id || i} index={i}>
                <div 
                  className="card category-card-hover card-hover-pharma" 
                  style={{
                    padding: '0', overflow: 'hidden', display: 'flex', flexDirection: 'column',
                    height: '100%', border: '1px solid var(--border-light)'
                  }}
                >
                  <div
                    style={{ height: '160px', backgroundColor: 'var(--bg-surface-alt)', overflow: 'hidden' }}
                  >
                    <img 
                      src={cat.image || '/pharma-products.jpg'} 
                      alt={cat.title} 
                      loading="lazy"
                      decoding="async"
                      className="category-card-img"
                      onError={(e) => {
                        e.target.onerror = null;
                        e.target.src = '/pharma-products.jpg';
                      }}
                      style={{ width: '100%', height: '160px', objectFit: 'cover', display: 'block' }}
                    />
                  </div>
                  <div style={{ padding: '20px', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                    <div>
                      <h3 style={{ fontSize: '1.1rem', fontWeight: '700', marginBottom: '8px', minHeight: '2.6rem', lineHeight: '1.35', color: 'var(--text-dark)' }}>{cat.title}</h3>
                      <p style={{ fontSize: '0.86rem', color: 'var(--text-medium)', marginBottom: '16px', minHeight: '3.6rem', lineHeight: '1.5' }}>{cat.desc}</p>
                    </div>
                    {isExternalLink ? (
                      <a href={cardLink} target="_blank" rel="noopener noreferrer" className="btn btn-outline btn-sm" style={{ width: '100%', textAlign: 'center', marginTop: 'auto', minHeight: '38px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                        <span>{btnLabel}</span>
                        <ChevronRight size={15} />
                      </a>
                    ) : (
                      <Link to={cardLink} className="btn btn-outline btn-sm" style={{ width: '100%', textAlign: 'center', marginTop: 'auto', minHeight: '38px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                        <span>{btnLabel}</span>
                        <ChevronRight size={15} />
                      </Link>
                    )}
                  </div>
                </div>
              </EnterpriseStaggerItem>
              );
            })}
          </div>
        </div>
      </section>
      )}

      {/* Distribution Architecture & Quality Specifications (3x2 Hairline Matrix) */}
      <section className="section" style={{ backgroundColor: 'var(--bg-main)' }}>
        <div className="container">
          <EnterpriseReveal>
            <SplitWordReveal text={t('features.title', 'Why Choose Niyansh Pharma?')} className="section-title" />
            <p className="section-subtitle">{t('features.subtitle', 'We prioritize quality, affordability, and professional distribution logistics.')}</p>
          </EnterpriseReveal>

          <EnterpriseReveal delay={0.05}>
            <div className="np-spec-matrix">
              {features.map((feat, i) => (
                <div key={i} className="np-spec-cell">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                    <div style={{
                      width: '38px',
                      height: '38px',
                      backgroundColor: 'var(--bg-surface-alt)',
                      border: '1px solid var(--border-light)',
                      borderRadius: '8px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}>
                      {feat.icon}
                    </div>
                    <span style={{ fontFamily: 'var(--font-family-mono)', fontSize: '0.72rem', fontWeight: '600', color: 'var(--text-light)' }}>
                      {feat.code}
                    </span>
                  </div>
                  <h3 style={{ fontSize: '1.05rem', fontWeight: '700', margin: 0, color: 'var(--text-dark)' }}>{feat.title}</h3>
                  <p style={{ fontSize: '0.88rem', color: 'var(--text-medium)', lineHeight: '1.55', margin: 0 }}>{feat.desc}</p>
                  <span className="np-spec-bar" aria-hidden="true" />
                </div>
              ))}
            </div>
          </EnterpriseReveal>
        </div>
      </section>

      {/* Easy Ordering Process - Clean 4-Step B2B Procurement Workflow */}
      <section className="section" style={{ backgroundColor: 'var(--bg-surface)' }}>
        <div className="container">
          <EnterpriseReveal>
            <SplitWordReveal text={t('orderingProcess.title', 'Easy Ordering Process')} className="section-title" />
            <p className="section-subtitle">{t('orderingProcess.subtitle', 'How medical stores and healthcare institutions order from us in 4 simple steps.')}</p>
          </EnterpriseReveal>

          <div className="grid-4 pharma-steps-grid" style={{ paddingTop: '8px', position: 'relative' }}>
            <div className="np-steps-progress-track" aria-hidden="true">
              <div className="np-steps-progress-line" />
            </div>
            {[
              { step: '01', title: t('orderingProcess.step1Title', 'Search Medicines'), desc: t('orderingProcess.step1Desc', 'Browse our product catalog by brand name, salt composition, or company.') },
              { step: '02', title: t('orderingProcess.step2Title', 'Add to Inquiry Cart'), desc: t('orderingProcess.step2Desc', 'Select required pack sizes and quantities into your inquiry cart.') },
              { step: '03', title: t('orderingProcess.step3Title', 'Confirm Store Details'), desc: t('orderingProcess.step3Desc', 'Enter your pharmacy name, mobile number, and drug license details.') },
              { step: '04', title: t('orderingProcess.step4Title', 'Instant Dispatch & Delivery'), desc: t('orderingProcess.step4Desc', 'Receive instant wholesale invoice quotation and expedited delivery.') }
            ].map((step, i) => (
              <EnterpriseStaggerItem key={i} index={i}>
                <div className="pharma-step-card">
                  <div className="pharma-step-badge">
                    {step.step}
                  </div>
                  <h3 className="pharma-step-title" style={{ textAlign: 'left' }}>{step.title}</h3>
                  <p className="pharma-step-desc" style={{ textAlign: 'left' }}>{step.desc}</p>
                </div>
              </EnterpriseStaggerItem>
            ))}
          </div>
        </div>
      </section>

      {/* B2B Procurement Action Band */}
      <section className="section" style={{
        backgroundColor: '#0A365C',
        borderTop: '1px solid rgba(255,255,255,0.1)',
        borderBottom: '1px solid rgba(255,255,255,0.1)',
        color: '#ffffff',
        padding: 'clamp(28px, 4vw, 40px) 0'
      }}>
        <div className="container np-action-band-inner" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '20px' }}>
          <div style={{ flex: '1 1 320px', minWidth: 0 }}>
            <div style={{ fontSize: '0.76rem', fontFamily: 'var(--font-family-mono)', color: '#5eead4', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '6px' }}>
              {t('hero.workstationBadge', 'Rajkot Distribution Workstation')}
            </div>
            <h2 style={{ color: '#ffffff', fontSize: 'clamp(1.35rem, 3.6vw, 1.9rem)', marginBottom: '8px', lineHeight: 1.25 }}>
              {t('quickOrder.title', 'B2B Fast Quick Order Workstation')}
            </h2>
            <p style={{ color: '#cbd5e1', fontSize: 'clamp(0.9rem, 2.2vw, 1rem)', maxWidth: '660px', lineHeight: 1.55, margin: 0 }}>
              {t('quickOrder.subtitle', 'Search all formulations, bulk add to cart, and download or print wholesale purchase invoices instantly.')}
            </p>
          </div>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', flexShrink: 0 }}>
            <Link 
              to="/quick-order"
              className="btn"
              style={{
                backgroundColor: '#0f766e',
                color: '#ffffff',
                border: '1px solid #14b8a6',
                padding: '12px 22px',
                fontSize: '0.94rem',
                fontWeight: '600',
                gap: '8px'
              }}
            >
              <Package size={17} />
              <span>{t('hero.quickOrder', 'Open Quick Order')}</span>
            </Link>
            <button 
              onClick={handleQuickWhatsApp} 
              className="btn" 
              style={{
                backgroundColor: 'rgba(255,255,255,0.08)',
                border: '1px solid rgba(255,255,255,0.28)',
                color: '#ffffff',
                padding: '12px 20px',
                fontSize: '0.92rem',
                gap: '8px'
              }}
            >
              <MessageSquare size={17} />
              {t('hero.whatsappOrder', 'WhatsApp Order')}
            </button>
          </div>
        </div>
      </section>

      {/* Brands We Deal In Section - Clean Dual-Track Directory */}
      <section className="section" style={{ backgroundColor: 'var(--bg-surface)', overflow: 'hidden' }}>
        <div className="container">
          <EnterpriseReveal style={{ textAlign: 'center', maxWidth: '760px', margin: '0 auto 24px auto' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', padding: '5px 14px', borderRadius: '6px', backgroundColor: 'var(--bg-surface-alt)', border: '1px solid var(--border-light)', color: 'var(--primary-blue)', fontSize: '0.78rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '14px' }}>
              <Building2 size={14} color="var(--pharma-teal, #0f766e)" />
              <span>{t('about.brandNetworkBadge', 'Direct Manufacturer Network')} • <span className="tabular-nums">{liveCompaniesCount || 50}+</span> {t('about.brandsCountLabel', 'Partners')}</span>
            </div>
            <SplitWordReveal text={t('about.brandNetworkTitle', 'Our Brand Network')} className="section-title" />
            <p className="section-subtitle">{t('about.brandNetworkSubtitle', 'Authorised distribution partner for India’s most trusted pharmaceutical manufacturers.')}</p>
          </EnterpriseReveal>

          {/* Dual Counter-Flow Animated Marquees */}
          <div className="brands-marquee-wrap">
            {/* Track 1: Streaming Left */}
            <div className="brands-marquee-container">
              <div className="brands-marquee-track">
                {track1Stream.map((brand, i) => {
                  const brandLogo = resolveVerifiedBrandLogo(brand, companyLogoMap);
                  return (
                    <Link
                      key={`t1-${i}`}
                      to={`/products?brand=${encodeURIComponent(brand)}`}
                      title={t('hero.browseBrandTitle', { brand })}
                      className="brand-pill-card"
                    >
                      <span
                        className="brand-pill-emblem"
                        style={brandLogo ? { backgroundColor: '#ffffff', padding: '2px', overflow: 'hidden' } : undefined}
                      >
                        {brandLogo ? (
                          <img
                            src={brandLogo}
                            alt={brand}
                            loading="lazy"
                            style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                            onError={(e) => { e.currentTarget.style.display = 'none'; }}
                          />
                        ) : (
                          <Building2 size={13} />
                        )}
                      </span>
                      <span>{brand}</span>
                    </Link>
                  );
                })}
              </div>
            </div>

            {/* Track 2: Streaming Right in Counter-Flow Direction */}
            <div className="brands-marquee-container">
              <div className="brands-marquee-track-reverse">
                {track2Stream.map((brand, i) => {
                  const brandLogo = resolveVerifiedBrandLogo(brand, companyLogoMap);
                  return (
                    <Link
                      key={`t2-${i}`}
                      to={`/products?brand=${encodeURIComponent(brand)}`}
                      title={t('hero.browseBrandTitle', { brand })}
                      className="brand-pill-card"
                    >
                      <span
                        className="brand-pill-emblem"
                        style={brandLogo ? { backgroundColor: '#ffffff', padding: '2px', overflow: 'hidden' } : undefined}
                      >
                        {brandLogo ? (
                          <img
                            src={brandLogo}
                            alt={brand}
                            loading="lazy"
                            style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                            onError={(e) => { e.currentTarget.style.display = 'none'; }}
                          />
                        ) : (
                          <Building2 size={13} />
                        )}
                      </span>
                      <span>{brand}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          </div>

        </div>
      </section>
    </div>
  );
}

export default Home;
