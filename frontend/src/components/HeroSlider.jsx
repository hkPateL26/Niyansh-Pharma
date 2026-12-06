import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { m, AnimatePresence } from 'framer-motion';
import useEmblaCarousel from 'embla-carousel-react';
import Autoplay from 'embla-carousel-autoplay';
import Fade from 'embla-carousel-fade';
import { ChevronLeft, ChevronRight, ArrowRight, ShieldCheck } from 'lucide-react';
import { TypewriterSpan, HERO_EASE_OUT } from './HeroKineticText';

export default function HeroSlider({
  slides = [],
  loading = false,
  embedded = false,
  showOverlay = true,
  onSlideChange = null,
}) {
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
    () => Autoplay({ delay: 4800, stopOnInteraction: false, stopOnMouseEnter: true, playOnInit: !prefersReducedMotion }),
    [prefersReducedMotion]
  );

  const fadePlugin = useMemo(() => Fade(), []);

  const plugins = useMemo(() => [autoplayPlugin, fadePlugin], [autoplayPlugin, fadePlugin]);

  const [emblaRef, emblaApi] = useEmblaCarousel(
    { loop: activeSlides.length > 1, align: 'center', containScroll: false, skipSnaps: false },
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

  // Re-initialize Embla safely whenever admin updates slides dynamically
  useEffect(() => {
    if (!emblaApi) return;
    emblaApi.reInit();
    try {
      const autoplay = emblaApi.plugins()?.autoplay;
      if (autoplay) {
        if (activeSlides.length > 1) {
          autoplay.play();
        } else {
          autoplay.stop();
        }
      }
    } catch (_) {}
  }, [emblaApi, activeSlides.length]);

  if (loading && activeSlides.length === 0) {
    const loaderShell = (
      <div className={`np-hero-slider-shell ${embedded ? 'np-hero-slider-embedded' : ''}`}>
        <div className="np-embla-slide skeleton-shimmer" style={{ backgroundColor: '#0c3d6c', opacity: 0.85 }} />
      </div>
    );
    if (embedded) return loaderShell;
    return (
      <section className="np-hero-slider-section" aria-label="Loading Featured Promotional Banners">
        <div className="container">{loaderShell}</div>
      </section>
    );
  }

  if (activeSlides.length === 0) return null;

  const scrollPrev = () => emblaApi && emblaApi.scrollPrev();
  const scrollNext = () => emblaApi && emblaApi.scrollNext();
  const scrollTo = (idx) => emblaApi && emblaApi.scrollTo(idx);

  const sliderShell = (
    <div
      className={`np-hero-slider-shell ${embedded ? 'np-hero-slider-embedded' : ''}`}
      aria-label="Featured Promotional Banners"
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
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                )}

                {/* Foreground Photo */}
                <img
                  src={slide.image}
                  alt={slide.title || `Niyansh Pharma Banner ${idx + 1}`}
                  className={isCover ? 'np-slide-fg-cover' : 'np-slide-fg-fit'}
                  loading={idx === 0 ? 'eager' : 'lazy'}
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = '/banners/hero-banner-2.jpg';
                  }}
                />

                {/* Optional Overlay Text & CTA */}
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
                          transition={{ duration: 0.3, ease: HERO_EASE_OUT }}
                        >
                          {slide.badge && (
                            <span className="np-slide-badge">
                              <ShieldCheck size={12} /> {slide.badge}
                            </span>
                          )}
                          {slide.title && (
                            <h2 className="np-slide-title">
                              <TypewriterSpan text={slide.title} delayMs={60} speedMs={22} />
                            </h2>
                          )}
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
        <>
          <div className="np-slider-progress-track" aria-hidden="true">
            <m.div
              key={`progress-${selectedIndex}`}
              className="np-slider-progress-bar"
              initial={{ scaleX: 0 }}
              animate={{ scaleX: prefersReducedMotion ? 1 : 1 }}
              transition={prefersReducedMotion ? { duration: 0 } : { duration: 4.8, ease: 'linear' }}
            />
          </div>

          <button
            type="button"
            className="np-slider-arrow prev"
            onClick={scrollPrev}
            aria-label="Previous slide"
          >
            <ChevronLeft size={20} />
          </button>
          <button
            type="button"
            className="np-slider-arrow next"
            onClick={scrollNext}
            aria-label="Next slide"
          >
            <ChevronRight size={20} />
          </button>

          <div className="np-slider-dots" role="tablist" aria-label="Slide selector">
            {activeSlides.map((s, idx) => (
              <button
                key={s.id || idx}
                type="button"
                role="tab"
                aria-selected={selectedIndex === idx}
                aria-label={`Go to slide ${idx + 1}`}
                onClick={() => scrollTo(idx)}
                className={`np-slider-dot ${selectedIndex === idx ? 'active' : ''}`}
              >
                {selectedIndex === idx && (
                  <m.span
                    layoutId={embedded ? 'npHeroActiveDotEmbedded' : 'npHeroActiveDot'}
                    className="np-slider-dot-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  />
                )}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );

  if (embedded) return sliderShell;

  return (
    <section className="np-hero-slider-section" aria-label="Featured Promotional Banners">
      <div className="container">{sliderShell}</div>
    </section>
  );
}
