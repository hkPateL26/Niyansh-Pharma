import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  interpolateColor,
  SharedValue,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { ArrowRight, Package, ShieldCheck, Sparkles } from 'lucide-react-native';
import { resolveMediaUrl } from '../api/client';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { formatCurrency } from '../shared/formatters';
import {
  cleanPharmaText,
  getEffectiveMrp,
  getEffectivePtr,
  getMarginPercent,
  isNewProduct,
  ProductLike,
} from '../shared/pricing';
import { triggerLightHaptic } from '../utils/haptics';

const FONT_REGULAR = 'PlusJakartaSans_400Regular';
const FONT_SEMIBOLD = 'PlusJakartaSans_600SemiBold';
const FONT_BOLD = 'PlusJakartaSans_700Bold';

const SLIDE_GAP = 12;

export interface HeroSlideBanner {
  id?: string;
  image?: string;
  badge?: string;
  title?: string;
  subtitle?: string;
  productName?: string;
  composition?: string;
  mrpLabel?: string;
  schemeTag?: string;
  linkedProductId?: string;
  ctaText?: string;
  ctaLink?: string;
  enabled?: boolean;
}

export interface NewLaunchSetting {
  enabled?: boolean;
  badgeText?: string;
  heading?: string;
  productName?: string;
  formula?: string;
  description?: string;
  image?: string;
  mrp?: number | string;
  scheme?: string;
}

type UnifiedSlide =
  | { kind: 'banner'; key: string; banner: HeroSlideBanner }
  | { kind: 'spotlight'; key: string; product?: ProductLike; newLaunch?: NewLaunchSetting };

interface HeroLaunchCarouselProps {
  banners?: HeroSlideBanner[];
  newProducts?: ProductLike[];
}

function ParallaxSlideWrapper({
  index,
  slideWidth,
  scrollX,
  children,
}: {
  index: number;
  slideWidth: number;
  scrollX: SharedValue<number>;
  children: React.ReactNode;
}) {
  const step = slideWidth + SLIDE_GAP;
  const animStyle = useAnimatedStyle(() => {
    const inputRange = [(index - 1) * step, index * step, (index + 1) * step];
    const scale = interpolate(scrollX.value, inputRange, [0.94, 1, 0.94], Extrapolation.CLAMP);
    const opacity = interpolate(scrollX.value, inputRange, [0.78, 1, 0.78], Extrapolation.CLAMP);
    return {
      transform: [{ scale }],
      opacity,
    };
  });

  return <Animated.View style={[{ width: slideWidth }, animStyle]}>{children}</Animated.View>;
}

function MorphingDot({
  index,
  slideWidth,
  scrollX,
  activeColor,
  inactiveColor,
}: {
  index: number;
  slideWidth: number;
  scrollX: SharedValue<number>;
  activeColor: string;
  inactiveColor: string;
}) {
  const step = slideWidth + SLIDE_GAP;
  const dotStyle = useAnimatedStyle(() => {
    const inputRange = [(index - 1) * step, index * step, (index + 1) * step];
    const width = interpolate(scrollX.value, inputRange, [6, 22, 6], Extrapolation.CLAMP);
    const backgroundColor = interpolateColor(
      scrollX.value,
      inputRange,
      [inactiveColor, activeColor, inactiveColor]
    );
    return {
      width,
      backgroundColor,
    };
  });

  return <Animated.View style={[styles.dot, dotStyle]} />;
}

function AnimatedBannerSlide({
  banner,
  isActive,
  bannerHeight,
  onPress,
  fallbackCta,
}: {
  banner: HeroSlideBanner;
  isActive: boolean;
  bannerHeight: number;
  onPress: () => void;
  fallbackCta: string;
}) {
  const imgUri = resolveMediaUrl(banner.image);
  const heading = banner.title || banner.productName || 'Niyansh Pharma Wholesale';
  const sub = banner.subtitle || banner.composition || '';

  const imgScale = useSharedValue(1.06);
  const badgeOpacity = useSharedValue(0);
  const badgeY = useSharedValue(10);
  const textOpacity = useSharedValue(0);
  const textY = useSharedValue(14);
  const ctaOpacity = useSharedValue(0);
  const ctaScale = useSharedValue(0.9);

  useEffect(() => {
    if (isActive) {
      imgScale.value = 1.06;
      imgScale.value = withTiming(1, { duration: 3600, easing: Easing.out(Easing.cubic) });

      badgeOpacity.value = 0;
      badgeY.value = 10;
      badgeOpacity.value = withDelay(60, withTiming(1, { duration: 320, easing: Easing.out(Easing.cubic) }));
      badgeY.value = withDelay(60, withTiming(0, { duration: 320, easing: Easing.out(Easing.cubic) }));

      textOpacity.value = 0;
      textY.value = 14;
      textOpacity.value = withDelay(150, withTiming(1, { duration: 360, easing: Easing.out(Easing.cubic) }));
      textY.value = withDelay(150, withTiming(0, { duration: 360, easing: Easing.out(Easing.cubic) }));

      ctaOpacity.value = 0;
      ctaScale.value = 0.9;
      ctaOpacity.value = withDelay(240, withTiming(1, { duration: 320, easing: Easing.out(Easing.cubic) }));
      ctaScale.value = withDelay(240, withTiming(1, { duration: 320, easing: Easing.out(Easing.back(1.25)) }));
    } else {
      badgeOpacity.value = 0.35;
      textOpacity.value = 0.35;
      ctaOpacity.value = 0.35;
    }
  }, [badgeOpacity, badgeY, ctaOpacity, ctaScale, imgScale, isActive, textOpacity, textY]);

  const imgAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: imgScale.value }],
  }));
  const badgeAnimStyle = useAnimatedStyle(() => ({
    opacity: badgeOpacity.value,
    transform: [{ translateY: badgeY.value }],
  }));
  const textAnimStyle = useAnimatedStyle(() => ({
    opacity: textOpacity.value,
    transform: [{ translateY: textY.value }],
  }));
  const ctaAnimStyle = useAnimatedStyle(() => ({
    opacity: ctaOpacity.value,
    transform: [{ scale: ctaScale.value }],
  }));

  return (
    <TouchableOpacity
      activeOpacity={0.92}
      onPress={onPress}
      style={[styles.bannerCard, { height: bannerHeight }]}
    >
      {imgUri ? (
        <Animated.View style={[StyleSheet.absoluteFill, imgAnimStyle]}>
          <Image source={{ uri: imgUri }} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
        </Animated.View>
      ) : null}
      <LinearGradient
        colors={['rgba(7,34,59,0.06)', 'rgba(7,34,59,0.48)', 'rgba(7,34,59,0.95)']}
        locations={[0, 0.42, 1]}
        style={styles.bannerScrim}
      >
        <Animated.View style={[styles.bannerTopRow, badgeAnimStyle]}>
          {banner.badge ? (
            <View style={styles.bannerBadge}>
              <ShieldCheck color="#2DD4BF" size={11} />
              <Text allowFontScaling={false} style={styles.bannerBadgeText} numberOfLines={1}>
                {banner.badge}
              </Text>
            </View>
          ) : <View />}
          {banner.mrpLabel ? (
            <View style={styles.mrpChip}>
              <Text allowFontScaling={false} style={styles.mrpChipText}>
                MRP ₹{banner.mrpLabel}
              </Text>
            </View>
          ) : null}
        </Animated.View>

        <View style={styles.bannerBottomRow}>
          <Animated.View style={[{ flex: 1, minWidth: 0 }, textAnimStyle]}>
            <Text allowFontScaling={false} style={styles.bannerTitle} numberOfLines={2}>
              {heading}
            </Text>
            {sub ? (
              <Text allowFontScaling={false} style={styles.bannerSub} numberOfLines={1}>
                {sub}
              </Text>
            ) : null}
          </Animated.View>
          <Animated.View style={[styles.ctaPill, ctaAnimStyle]}>
            <Text allowFontScaling={false} style={styles.ctaPillText} numberOfLines={1}>
              {banner.ctaText || fallbackCta}
            </Text>
            <ArrowRight color="#07223B" size={13} strokeWidth={2.5} />
          </Animated.View>
        </View>
      </LinearGradient>
    </TouchableOpacity>
  );
}

function NewLaunchSpotlightSlide({
  product,
  bannerHeight,
  isApprovedChemist,
  language,
  onPress,
}: {
  product: ProductLike;
  bannerHeight: number;
  isApprovedChemist: boolean;
  language: 'en' | 'gu' | 'hi';
  onPress: () => void;
}) {
  const ptr = getEffectivePtr(product);
  const mrp = getEffectiveMrp(product);
  const margin = isApprovedChemist && product.ptrVisible !== false ? getMarginPercent(product) : 0;
  const imgUri = resolveMediaUrl(cleanPharmaText(product.imageUrl, ''));
  const comp = cleanPharmaText(product.company || product.brand, 'Niyansh Pharma');
  const pack = cleanPharmaText(product.packing || product.form, 'Wholesale Pack');

  return (
    <TouchableOpacity activeOpacity={0.92} onPress={onPress}>
      <LinearGradient
        colors={['#07223B', '#0A365C', '#0F766E']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.splitCard, { height: bannerHeight }]}
      >
        <View style={styles.splitLeft}>
          <View style={styles.glowAmberBadge}>
            <Sparkles color="#FDE68A" size={10} />
            <Text allowFontScaling={false} style={styles.glowAmberText}>
              NEW LAUNCH
            </Text>
          </View>
          <View style={{ gap: 2 }}>
            <Text allowFontScaling={false} style={styles.splitTitle} numberOfLines={2}>
              {product.name || 'New Formulation'}
            </Text>
            <Text allowFontScaling={false} style={styles.splitSub} numberOfLines={1}>
              {comp} • {pack}
            </Text>
          </View>
          <View style={styles.splitPriceRow}>
            {isApprovedChemist && product.ptrVisible !== false && ptr > 0 ? (
              <>
                <Text allowFontScaling={false} style={styles.splitPrice}>
                  PTR {formatCurrency(ptr, language)}
                </Text>
                {margin > 0 ? (
                  <View style={styles.splitMarginPill}>
                    <Text allowFontScaling={false} style={styles.splitMarginText}>
                      {margin}% Margin
                    </Text>
                  </View>
                ) : null}
              </>
            ) : mrp > 0 ? (
              <Text allowFontScaling={false} style={styles.splitPrice}>
                MRP {formatCurrency(mrp, language)}
              </Text>
            ) : null}
          </View>
          <View style={styles.splitCtaRow}>
            <Text allowFontScaling={false} style={styles.splitCtaText}>
              View Details
            </Text>
            <ArrowRight color="#2DD4BF" size={13} strokeWidth={2.5} />
          </View>
        </View>

        <View style={styles.splitRightStage}>
          {imgUri ? (
            <Image source={{ uri: imgUri }} style={styles.splitImg} contentFit="contain" transition={180} />
          ) : (
            <Package color="#0A365C" size={40} strokeWidth={1.6} />
          )}
        </View>
      </LinearGradient>
    </TouchableOpacity>
  );
}

export function HeroLaunchCarousel({
  banners = [],
  newProducts = [],
}: HeroLaunchCarouselProps) {
  const router = useRouter();
  const { width: windowWidth } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const { colors, isDark } = useTheme();
  const { language, t } = useLanguage();
  const { user, isAuthenticated } = useAuth();

  const slideWidth = Math.max(280, windowWidth - 32);
  const step = slideWidth + SLIDE_GAP;
  const bannerHeight = Math.max(176, Math.min(204, Math.round(slideWidth * 0.52)));

  const scrollRef = useRef<Animated.ScrollView>(null);
  const scrollX = useSharedValue(0);
  const [activeIdx, setActiveIdx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const isApprovedChemist = Boolean(
    isAuthenticated &&
      (user?.role === 'admin' ||
        user?.role === 'superadmin' ||
        user?.isApproved === true ||
        user?.status === 'approved')
  );

  const slides: UnifiedSlide[] = useMemo(() => {
    const list: UnifiedSlide[] = [];

    // 1. Admin Hero Slider Banners
    const activeBanners = Array.isArray(banners)
      ? banners.filter((b) => b && b.enabled !== false && typeof b.image === 'string' && b.image.trim().length > 0)
      : [];
    activeBanners.forEach((b, idx) => {
      list.push({
        kind: 'banner',
        key: b.id || `banner-${idx}`,
        banner: b,
      });
    });

    // 2. Surface up to 3 newly added products directly in the Hero Slider
    const recent = (Array.isArray(newProducts) ? newProducts : [])
      .filter((p) => p && p._id && (isNewProduct(p) || list.length === 0))
      .slice(0, 3);
    recent.forEach((p, idx) => {
      list.push({
        kind: 'spotlight',
        key: `new-${p._id || idx}`,
        product: p,
      });
    });

    // Fallback banner only while loading / if no active banners or new products exist
    if (list.length === 0) {
      list.push({
        kind: 'banner',
        key: 'fallback-banner',
        banner: {
          badge: 'WHO-GMP CERTIFIED SUPPLY',
          title: t('mobile.home.heroTitle', 'B2B Wholesale Distribution'),
          subtitle: t('mobile.home.heroSubtitle', 'Same-day dispatch & GST-ready billing'),
          ctaText: t('mobile.home.browseCatalog', 'Explore'),
          ctaLink: '/products',
        },
      });
    }

    return list;
  }, [banners, newProducts, t]);

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (e) => {
      scrollX.value = e.contentOffset.x;
    },
  });

  // Auto-advance every 4.5 seconds (pauses while touching/dragging or reduced motion)
  useEffect(() => {
    if (slides.length <= 1 || isDragging || reducedMotion) return;
    const timer = setInterval(() => {
      setActiveIdx((prev) => {
        const next = (prev + 1) % slides.length;
        scrollRef.current?.scrollTo({ x: next * step, animated: true });
        return next;
      });
    }, 4500);
    return () => clearInterval(timer);
  }, [isDragging, reducedMotion, slides.length, step]);

  const navigateBanner = (b: HeroSlideBanner) => {
    triggerLightHaptic();
    if (b.linkedProductId) {
      router.push(`/product/${b.linkedProductId}`);
      return;
    }
    const link = (b.ctaLink || '').trim();
    if (link === '/quick-order') {
      router.push('/(tabs)/catalog');
      return;
    }
    if (link.includes('search=')) {
      const q = decodeURIComponent(link.split('search=')[1].split('&')[0] || '');
      router.push({ pathname: '/(tabs)/catalog', params: { q } });
      return;
    }
    if (b.productName) {
      router.push({ pathname: '/(tabs)/catalog', params: { q: b.productName } });
      return;
    }
    router.push('/(tabs)/catalog');
  };

  return (
    <View style={styles.wrap}>
      <Animated.ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={step}
        decelerationRate="fast"
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        onScrollBeginDrag={() => setIsDragging(true)}
        onScrollEndDrag={() => setIsDragging(false)}
        onMomentumScrollEnd={(e) => {
          setIsDragging(false);
          const idx = Math.round(e.nativeEvent.contentOffset.x / step);
          if (idx >= 0 && idx < slides.length) setActiveIdx(idx);
        }}
        contentContainerStyle={{ gap: SLIDE_GAP }}
      >
        {slides.map((slide, idx) => {
          if (slide.kind === 'spotlight' && slide.product) {
            return (
              <ParallaxSlideWrapper key={slide.key} index={idx} slideWidth={slideWidth} scrollX={scrollX}>
                <NewLaunchSpotlightSlide
                  product={slide.product}
                  bannerHeight={bannerHeight}
                  isApprovedChemist={isApprovedChemist}
                  language={language}
                  onPress={() => {
                    triggerLightHaptic();
                    if (slide.product?._id) router.push(`/product/${slide.product._id}`);
                  }}
                />
              </ParallaxSlideWrapper>
            );
          }
          const b = slide.kind === 'banner' ? slide.banner : {};
          return (
            <ParallaxSlideWrapper key={slide.key} index={idx} slideWidth={slideWidth} scrollX={scrollX}>
              <AnimatedBannerSlide
                banner={b}
                isActive={activeIdx === idx}
                bannerHeight={bannerHeight}
                onPress={() => navigateBanner(b)}
                fallbackCta={t('mobile.home.browseCatalog', 'Explore')}
              />
            </ParallaxSlideWrapper>
          );
        })}
      </Animated.ScrollView>

      {/* Animated Morphing Pill Dots */}
      {slides.length > 1 ? (
        <View style={styles.dotsRow}>
          {slides.map((s, idx) => (
            <MorphingDot
              key={`dot-${s.key}`}
              index={idx}
              slideWidth={slideWidth}
              scrollX={scrollX}
              activeColor={isDark ? '#2DD4BF' : '#0F766E'}
              inactiveColor={colors.border}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  bannerCard: {
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#07223B',
  },
  bannerScrim: {
    flex: 1,
    padding: 14,
    justifyContent: 'space-between',
  },
  bannerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  bannerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(7, 34, 59, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(45, 212, 191, 0.4)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    maxWidth: '72%',
  },
  bannerBadgeText: {
    color: '#F8FAFC',
    fontFamily: FONT_BOLD,
    fontSize: 9.5,
    includeFontPadding: false,
  },
  mrpChip: {
    backgroundColor: 'rgba(15, 118, 110, 0.9)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  mrpChipText: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 10,
    includeFontPadding: false,
  },
  bannerBottomRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 10,
  },
  bannerTitle: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 14.5,
    lineHeight: 19,
    includeFontPadding: false,
  },
  bannerSub: {
    color: '#CBD5E1',
    fontFamily: FONT_REGULAR,
    fontSize: 11,
    marginTop: 3,
    includeFontPadding: false,
  },
  ctaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9,
    flexShrink: 0,
  },
  ctaPillText: {
    color: '#07223B',
    fontFamily: FONT_BOLD,
    fontSize: 10.5,
    includeFontPadding: false,
  },
  splitCard: {
    borderRadius: 16,
    padding: 13,
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 12,
  },
  splitLeft: {
    flex: 1.35,
    justifyContent: 'space-between',
    minWidth: 0,
  },
  glowAmberBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(245, 158, 11, 0.22)',
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.55)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  glowAmberText: {
    color: '#FDE68A',
    fontFamily: FONT_BOLD,
    fontSize: 9,
    includeFontPadding: false,
  },
  splitTitle: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 15.5,
    lineHeight: 20,
    includeFontPadding: false,
  },
  splitSub: {
    color: '#CBD5E1',
    fontFamily: FONT_REGULAR,
    fontSize: 11,
    includeFontPadding: false,
  },
  splitPriceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  splitPrice: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 13,
    includeFontPadding: false,
  },
  splitMarginPill: {
    backgroundColor: 'rgba(16, 185, 129, 0.25)',
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.5)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  splitMarginText: {
    color: '#6EE7B7',
    fontFamily: FONT_BOLD,
    fontSize: 9.5,
    includeFontPadding: false,
  },
  splitCtaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  splitCtaText: {
    color: '#2DD4BF',
    fontFamily: FONT_BOLD,
    fontSize: 11.5,
    includeFontPadding: false,
  },
  splitRightStage: {
    flex: 0.95,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 8,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.16,
    shadowRadius: 4,
  },
  splitImg: {
    width: '100%',
    height: '100%',
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  dot: {
    height: 6,
    borderRadius: 3,
  },
});
