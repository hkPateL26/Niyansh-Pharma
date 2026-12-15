import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { m, AnimatePresence } from 'framer-motion';
import useEmblaCarousel from 'embla-carousel-react';
import Autoplay from 'embla-carousel-autoplay';
import Fade from 'embla-carousel-fade';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { HERO_EASE_OUT } from './HeroKineticText';
import { useLanguage } from '../context/LanguageContext';

const SLIDE_DELAY_MS = 30000;

export default function HeroSlider({
  slides = [],
  loading = false,
  embedded = false,
  showOverlay = true,
  onSlideChange = null,
}) {
  const { t } = useLanguage();
  const activeSlides = useMemo(
    () =>
      Array.isArray(slides)
        ? slides.filter((s) => s && s.enabled !== false && typeof s.image === 'string' && s.image.trim().length > 0)
        : [],
    [slides]
  );

  const prefersReducedMotion = useMemo(
    () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    []
  );

  const autoplayPlugin = useMemo(
    () =>
      Autoplay({
        delay: SLIDE_DELAY_MS,
        stopOnInteraction: false,
        stopOnMouseEnter: false,
        playOnInit: true,
      }),
    []
  );

  const fadePlugin = useMemo(() => Fade(), []);
  const plugins = useMemo(() => [fadePlugin, autoplayPlugin], [fadePlugin, autoplayPlugin]);

  const [emblaRef, emblaApi] = useEmblaCarousel(
    {
      loop: activeSlides.length > 1,
      containScroll: false,
      duration: prefersReducedMotion ? 16 : 36,
    },
    plugins
  );

  const [selectedIndex, setSelectedIndex] = useState(0);

  const onSelect = useCallback(() => {
    if (!emblaApi) return;
    const snapIdx = emblaApi.selectedScrollSnap();
    setSelectedIndex(snapIdx);
    if (typeof onSlideChange === 'function') {
      onSlideChange(snapIdx);
    }
  }, [emblaApi, onSlideChange]);

  useEffect(() => {
    if (!emblaApi) return;
    onSelect();
    emblaApi.on('select', onSelect);
    emblaApi.on('reInit', onSelect);
    return () => {
      emblaApi.off('select', onSelect);
      emblaApi.off('reInit', onSelect);
    };
  }, [emblaApi, onSelect]);

  // Keep continuous rotation running reliably across slide updates & tab switches
  useEffect(() => {
    if (!emblaApi) return;
    emblaApi.reInit();

    const ensurePlaying = () => {
      try {
        const autoplay = emblaApi.plugins()?.autoplay;
        if (!autoplay) return;
        if (activeSlides.length > 1) {
          autoplay.play();
        } else {
          autoplay.stop();
        }
      } catch (_) {}
    };

    ensurePlaying();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        ensurePlaying();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [emblaApi, activeSlides.length]);

  if (loading && activeSlides.length === 0) {
    const loaderShell = (
      <div className={`np-hero-slider-shell ${embedded ? 'np-hero-slider-embedded' : ''}`}>
        <div className="np-embla-slide skeleton-shimmer" style={{ backgroundColor: '#0c3d6c', opacity: 0.85 }} />
      </div>
    );
    if (embedded) return loaderShell;
    return (
      <section className="np-hero-slider-section" aria-label={t('hero.loadingBannersAria', 'Loading Featured Promotional Banners')}>
        <div className="container">{loaderShell}</div>
      </section>
    );
  }

  if (activeSlides.length === 0) return null;

  const sliderShell = (
    <div
      className={`np-hero-slider-shell ${embedded ? 'np-hero-slider-embedded' : ''}`}
      aria-label={t('hero.featuredBannersAria', 'Featured Promotional Banners')}
    >
      <div className="np-embla-viewport" ref={emblaRef}>
        <div className="np-embla-container">
          {activeSlides.map((slide, idx) => {
            const hasOverlayContent =
              showOverlay && Boolean(slide.badge || slide.title || slide.subtitle || slide.ctaText);
            const isCover = slide.fitMode === 'cover';

            return (
              <div
                key={slide.id || idx}
                className="np-embla-slide"
                data-active={selectedIndex === idx ? 'true' : 'false'}
              >
                {/* Ambient backdrop for legacy non-16:9 photos */}
                {!isCover && (
                  <img
                    src={slide.image}
                    alt=""
                    aria-hidden="true"
                    className="np-slide-bg-blur"
                    loading={idx === 0 ? 'eager' : 'lazy'}
                    decoding="async"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                )}

                {/* Foreground Photo */}
                <img
                  src={slide.image}
                  alt={
                    slide.title === 'Genuine Formulations & Critical Care'
                      ? t('hero.defaultSlideTitle', slide.title)
                      : slide.title === '10+1 & 15+2 Chemist Bonus Deals'
                        ? t('hero.defaultSlideBonusTitle', slide.title)
                        : (slide.title || t('hero.bannerAlt', { num: idx + 1 }))
                  }
                  className={isCover ? 'np-slide-fg-cover' : 'np-slide-fg-fit'}
                  loading={idx === 0 ? 'eager' : 'lazy'}
                  fetchPriority={idx === 0 ? 'high' : 'low'}
                  decoding="async"
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = '/banners/hero-banner-2.jpg';
                  }}
                />

                {/* Optional Overlay Text & CTA (Standalone Non-Embedded Mode) */}
                {hasOverlayContent && (
                  <div className="np-slide-overlay">
                    <AnimatePresence mode="wait">
                      {selectedIndex === idx && (
                        <m.div
                          key={`overlay-${slide.id || idx}`}
                          className="np-slide-overlay-content"
                          initial={{ opacity: 0, y: 12 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          transition={{ duration: 0.34, ease: HERO_EASE_OUT }}
                        >
                          {slide.badge && (
                            <span className="np-slide-badge">
                              <ShieldCheck size={12} /> {slide.badge}
                            </span>
                          )}
                          {slide.title && <h2 className="np-slide-title">{slide.title}</h2>}
                          {slide.subtitle && <p className="np-slide-subtitle">{slide.subtitle}</p>}
                          {slide.ctaText && (
                            <Link
                              to={slide.ctaLink || '/products'}
                              className="btn btn-secondary btn-sm"
                              style={{
                                borderRadius: '8px',
                                padding: '8px 18px',
                                fontSize: '0.84rem',
                                fontWeight: '700',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                              }}
                            >
                              <span>{slide.ctaText}</span>
                              <ArrowRight size={15} />
                            </Link>
                          )}
                        </m.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {activeSlides.length > 1 && (
        <div className="np-slider-progress-track" aria-hidden="true">
          <m.div
            key={`progress-${selectedIndex}`}
            className="np-slider-progress-bar"
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: SLIDE_DELAY_MS / 1000, ease: 'linear' }}
          />
        </div>
      )}
    </div>
  );

  if (embedded) return sliderShell;

  return (
    <section className="np-hero-slider-section" aria-label={t('hero.featuredBannersAria', 'Featured Promotional Banners')}>
      <div className="container">{sliderShell}</div>
    </section>
  );
}
