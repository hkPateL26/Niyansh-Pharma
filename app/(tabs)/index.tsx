import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  RefreshControl,
  useWindowDimensions,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import LottieView from 'lottie-react-native';
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetView,
} from '@gorhom/bottom-sheet';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
import {
  ShieldCheck,
  ArrowRight,
  Search,
  SlidersHorizontal,
  Globe,
  Check,
  ChevronDown,
  ShoppingCart,
  Zap,
  Building2,
  Tag,
  FileText,
  Pill,
  Sun,
  Moon,
  Syringe,
  FlaskConical,
  Droplets,
  Package,
  Sparkles,
  LayoutGrid,
} from 'lucide-react-native';
import { apiClient } from '../../src/api/client';
import { useAuth } from '../../src/context/AuthContext';
import { useTheme } from '../../src/context/ThemeContext';
import { SUPPORTED_LANGUAGES, useLanguage } from '../../src/context/LanguageContext';
import { useCartStore } from '../../src/store/useCartStore';
import { ProductLike } from '../../src/shared/pricing';
import { AnimatedButton, AnimatedPressCard, ShimmerSkeleton } from '../../src/components/AnimatedPrimitives';
import { ProProductCard } from '../../src/components/ProProductCard';
import { HeroLaunchCarousel, HeroSlideBanner } from '../../src/components/HeroLaunchCarousel';
import { FloatingCartBar } from '../../src/components/FloatingCartBar';
import { triggerLightHaptic, triggerSelectionHaptic } from '../../src/utils/haptics';

const FONT_REGULAR = 'PlusJakartaSans_400Regular';
const FONT_SEMIBOLD = 'PlusJakartaSans_600SemiBold';
const FONT_BOLD = 'PlusJakartaSans_700Bold';

// Minimal inline Lottie pulse animation (zero external network dependency)
const LIVE_PULSE_LOTTIE = {
  v: '5.5.7',
  fr: 30,
  ip: 0,
  op: 60,
  w: 24,
  h: 24,
  nm: 'Pulse',
  ddd: 0,
  assets: [],
  layers: [
    {
      ddd: 0,
      ind: 1,
      ty: 4,
      nm: 'Ring',
      sr: 1,
      ks: {
        o: { a: 1, k: [{ t: 0, s: [75] }, { t: 45, s: [0] }, { t: 60, s: [0] }] },
        s: { a: 1, k: [{ t: 0, s: [50, 50] }, { t: 45, s: [120, 120] }, { t: 60, s: [120, 120] }] },
        p: { a: 0, k: [12, 12, 0] },
      },
      shapes: [
        { ty: 'el', p: { a: 0, k: [0, 0] }, s: { a: 0, k: [14, 14] } },
        { ty: 'fl', c: { a: 0, k: [0.18, 0.83, 0.75, 1] }, o: { a: 0, k: 100 } },
      ],
      ip: 0,
      op: 60,
      st: 0,
    },
    {
      ddd: 0,
      ind: 2,
      ty: 4,
      nm: 'Core',
      sr: 1,
      ks: { p: { a: 0, k: [12, 12, 0] } },
      shapes: [
        { ty: 'el', p: { a: 0, k: [0, 0] }, s: { a: 0, k: [8, 8] } },
        { ty: 'fl', c: { a: 0, k: [0.18, 0.83, 0.75, 1] }, o: { a: 0, k: 100 } },
      ],
      ip: 0,
      op: 60,
      st: 0,
    },
  ],
};

interface CompanyItem {
  _id: string;
  name: string;
  inStockCount?: number;
  count?: number;
}

const CATEGORY_RAIL = [
  { key: 'Tablet', label: 'Tablets', Icon: Pill },
  { key: 'Injection', label: 'Injections', Icon: Syringe },
  { key: 'Syrup', label: 'Syrups', Icon: FlaskConical },
  { key: 'Drops', label: 'Drops', Icon: Droplets },
  { key: 'Capsule', label: 'Capsules', Icon: Package },
  { key: 'Cream', label: 'Creams', Icon: Sparkles },
  { key: 'All', label: 'All', Icon: LayoutGrid },
];

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { width: windowWidth } = useWindowDimensions();
  const { colors, isDark, toggleTheme } = useTheme();
  const { language, setLanguage, t } = useLanguage();
  const { user, isAuthenticated } = useAuth();
  const cartCount = useCartStore((s) => s.items.reduce((acc, it) => acc + (it.quantity || 0), 0));

  const [searchQuery, setSearchQuery] = useState('');

  const scrollY = useSharedValue(0);
  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.value = event.contentOffset.y;
    },
  });

  const collapsibleRowStyle = useAnimatedStyle(() => {
    const height = interpolate(scrollY.value, [0, 56], [52, 0], Extrapolation.CLAMP);
    const opacity = interpolate(scrollY.value, [0, 36], [1, 0], Extrapolation.CLAMP);
    const marginBottom = interpolate(scrollY.value, [0, 56], [10, 0], Extrapolation.CLAMP);
    return {
      height,
      opacity,
      marginBottom,
      overflow: 'hidden',
    };
  });

  const languageSheetRef = useRef<BottomSheetModal>(null);
  const snapPoints = useMemo(() => ['34%'], []);

  const {
    data: products = [],
    isLoading,
    isRefetching,
    refetch,
  } = useQuery({
    queryKey: ['featured-products'],
    queryFn: async () => {
      const res = await apiClient.get('/products', { params: { featured: true, limit: 10 } });
      const list: ProductLike[] =
        res.data?.products || res.data?.data || (Array.isArray(res.data) ? res.data : []);
      if (list.length > 0) return list;
      const fb = await apiClient.get('/products', { params: { limit: 10 } });
      return (fb.data?.products || fb.data?.data || (Array.isArray(fb.data) ? fb.data : [])) as ProductLike[];
    },
  });

  const { data: companies = [] } = useQuery({
    queryKey: ['home-companies'],
    queryFn: async () => {
      const res = await apiClient.get('/companies', { params: { limit: 12 } });
      return (res.data?.companies || []) as CompanyItem[];
    },
    staleTime: 5 * 60 * 1000,
  });

  const { data: heroBanners = [] } = useQuery<HeroSlideBanner[]>({
    queryKey: ['home-banners'],
    queryFn: async () => {
      const res = await apiClient.get('/settings/banners');
      return Array.isArray(res.data?.banners?.heroSlides) ? res.data.banners.heroSlides : [];
    },
    staleTime: 5 * 60 * 1000,
  });

  const activeLangCode = useMemo(() => {
    if (language === 'gu') return 'ગુ';
    if (language === 'hi') return 'हि';
    return 'EN';
  }, [language]);

  const openLanguageSheet = useCallback(() => {
    triggerLightHaptic();
    languageSheetRef.current?.present();
  }, []);

  const handleSelectLanguage = useCallback(
    (code: 'en' | 'gu' | 'hi') => {
      triggerSelectionHaptic();
      setLanguage(code);
      languageSheetRef.current?.dismiss();
    },
    [setLanguage]
  );


  const renderBackdrop = useCallback(
    (props: React.ComponentProps<typeof BottomSheetBackdrop>) => (
      <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} opacity={0.45} />
    ),
    []
  );

  const quickActions = useMemo(
    () => [
      {
        label: t('mobile.home.quickOrder', 'Quick Order'),
        Icon: Zap,
        tint: isDark ? 'rgba(45, 212, 191, 0.14)' : '#E6F7F5',
        iconColor: colors.teal,
        onPress: () => router.push('/(tabs)/catalog'),
      },
      {
        label: t('mobile.home.companies', 'Companies'),
        Icon: Building2,
        tint: isDark ? 'rgba(56, 189, 248, 0.14)' : '#EBF4FF',
        iconColor: isDark ? '#38bdf8' : '#0A365C',
        onPress: () => router.push('/(tabs)/catalog'),
      },
      {
        label: t('mobile.home.schemes', 'Schemes'),
        Icon: Tag,
        tint: isDark ? 'rgba(245, 158, 11, 0.15)' : '#FEF3C7',
        iconColor: colors.amber,
        onPress: () => router.push('/(tabs)/catalog'),
      },
      {
        label: t('mobile.home.myLedger', 'My Ledger'),
        Icon: FileText,
        tint: isDark ? 'rgba(52, 211, 153, 0.14)' : '#ECFDF5',
        iconColor: colors.success,
        onPress: () => router.push('/(tabs)/ledger'),
      },
    ],
    [colors.amber, colors.success, colors.teal, isDark, router, t]
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      {/* Sticky Collapsible Header + Search Bar */}
      <View
        style={[
          styles.stickyHeader,
          {
            backgroundColor: colors.primaryNavy,
            paddingTop: insets.top + 8,
          },
        ]}
      >
        <Animated.View style={[styles.headerTopRow, collapsibleRowStyle]}>
          <View style={styles.brandBlock}>
            <View style={styles.brandLogoBox}>
              <Image
                source={require('../../assets/np-mark.png')}
                style={styles.brandLogoImg}
                contentFit="contain"
              />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text allowFontScaling={false} style={styles.brandTitle} numberOfLines={1}>
                {t('mobile.home.title', 'Niyansh Pharma')}
              </Text>
              <Text allowFontScaling={false} style={styles.brandSubtitle} numberOfLines={1}>
                {isAuthenticated && user?.companyName
                  ? user.companyName
                  : t('mobile.home.subtitle', 'Rajkot Hub • B2B Wholesale')}
              </Text>
            </View>
          </View>

          <View style={styles.headerActions}>
            <TouchableOpacity
              onPress={() => {
                triggerLightHaptic();
                toggleTheme();
              }}
              activeOpacity={0.8}
              style={styles.cartIconBtn}
            >
              {isDark ? (
                <Sun color="#FBBF24" size={18} strokeWidth={2} />
              ) : (
                <Moon color="#FFFFFF" size={18} strokeWidth={2} />
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                triggerLightHaptic();
                router.push('/(tabs)/cart');
              }}
              activeOpacity={0.8}
              style={styles.cartIconBtn}
            >
              <ShoppingCart color="#FFFFFF" size={18} strokeWidth={2} />
              {cartCount > 0 ? (
                <View style={styles.cartBadge}>
                  <Text allowFontScaling={false} style={styles.cartBadgeText}>
                    {cartCount > 99 ? '99+' : cartCount}
                  </Text>
                </View>
              ) : null}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={openLanguageSheet}
              activeOpacity={0.8}
              style={styles.langTriggerBtn}
            >
              <Globe color="#2dd4bf" size={13} />
              <Text allowFontScaling={false} style={styles.langTriggerText}>
                {activeLangCode}
              </Text>
              <ChevronDown color="#CBD5E1" size={12} />
            </TouchableOpacity>
          </View>
        </Animated.View>

        {/* Sticky Rounded Search Bar + Ask Niyansh Pill */}
        <View style={styles.searchHeaderRow}>
          <View
            style={[
              styles.searchBarWrap,
              {
                flex: 1,
                backgroundColor: isDark ? '#0e1a2b' : '#FFFFFF',
                borderColor: isDark ? '#1e3148' : '#DCE3EC',
              },
            ]}
          >
            <Search color={colors.textMuted} size={17} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder={t('mobile.home.searchPlaceholder', 'Search medicine, salt, company...')}
              placeholderTextColor={colors.textMuted}
              style={[styles.searchInput, { color: colors.text }]}
              returnKeyType="search"
              onSubmitEditing={() => {
                triggerLightHaptic();
                router.push({ pathname: '/(tabs)/catalog', params: { q: searchQuery.trim() } });
              }}
            />
            <TouchableOpacity
              onPress={() => {
                triggerLightHaptic();
                router.push({ pathname: '/(tabs)/catalog', params: { q: searchQuery.trim() } });
              }}
              style={[styles.filterIconBtn, { backgroundColor: colors.badgeTealBg }]}
            >
              <SlidersHorizontal color={colors.teal} size={15} />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => {
              triggerLightHaptic();
              router.push('/ai-assistant');
            }}
            style={styles.askNiyanshHeaderPill}
          >
            <View style={styles.askNiyanshIconWrap}>
              <Sparkles color="#38bdf8" size={14} />
              <View style={styles.askNiyanshDot} />
            </View>
            <Text allowFontScaling={false} style={styles.askNiyanshPillText}>
              Ask Niyansh
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <Animated.ScrollView
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: cartCount > 0 ? 84 : 28 },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => {
              triggerLightHaptic();
              refetch();
            }}
            tintColor={colors.teal}
          />
        }
      >
        {/* 4-Tile Quick Action Strip */}
        <View style={styles.quickActionRow}>
          {quickActions.map((act) => {
            const IconComp = act.Icon;
            return (
              <View key={act.label} style={styles.quickActionCell}>
                <AnimatedPressCard
                  onPress={act.onPress}
                  style={[
                    styles.quickActionTile,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <View style={[styles.quickActionIcon, { backgroundColor: act.tint }]}>
                    <IconComp color={act.iconColor} size={18} strokeWidth={2.1} />
                  </View>
                  <Text
                    allowFontScaling={false}
                    style={[styles.quickActionLabel, { color: colors.text }]}
                    numberOfLines={1}
                  >
                    {act.label}
                  </Text>
                </AnimatedPressCard>
              </View>
            );
          })}
        </View>

        {/* Amazon / Flipkart-Style Animated Hero Slider */}
        <HeroLaunchCarousel banners={heroBanners} />

        {/* Shop By Category Rail */}
        <View style={styles.sectionHeader}>
          <Text allowFontScaling={false} style={[styles.sectionTitle, { color: colors.text }]}>
            {t('mobile.home.shopByCategory', 'Shop By Category')}
          </Text>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryRail}>
          {CATEGORY_RAIL.map((cat) => {
            const IconComp = cat.Icon;
            return (
              <AnimatedPressCard
                key={cat.key}
                onPress={() =>
                  router.push({
                    pathname: '/(tabs)/catalog',
                    params: cat.key === 'All' ? {} : { form: cat.key },
                  })
                }
                style={[
                  styles.categoryCard,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <View style={[styles.squircleIcon, { backgroundColor: colors.badgeTealBg }]}>
                  <IconComp color={colors.teal} size={19} strokeWidth={2} />
                </View>
                <Text allowFontScaling={false} style={[styles.categoryLabel, { color: colors.text }]}>
                  {t(`mobile.home.${cat.label.toLowerCase()}`, cat.label)}
                </Text>
              </AnimatedPressCard>
            );
          })}
        </ScrollView>

        {/* Featured Products */}
        <View style={styles.sectionHeader}>
          <Text allowFontScaling={false} style={[styles.sectionTitle, { color: colors.text }]}>
            {t('mobile.home.featuredTitle', 'Featured Products')}
          </Text>
          <TouchableOpacity
            onPress={() => {
              triggerLightHaptic();
              router.push('/(tabs)/catalog');
            }}
            style={styles.viewAllBtn}
          >
            <Text allowFontScaling={false} style={[styles.sectionLink, { color: colors.teal }]}>
              {t('mobile.home.viewAll', 'View All')}
            </Text>
            <ArrowRight color={colors.teal} size={14} />
          </TouchableOpacity>
        </View>

        {isLoading ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {[1, 2, 3].map((idx) => (
              <ShimmerSkeleton
                key={idx}
                cardBg={colors.card}
                borderColor={colors.border}
                shimmerBg={colors.surfaceAlt}
                variant="horizontal"
              />
            ))}
          </ScrollView>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginHorizontal: -16 }}
            contentContainerStyle={{ paddingHorizontal: 16, gap: 12, paddingVertical: 4 }}
          >
            {products.slice(0, 8).map((item, idx) => (
              <ProProductCard key={String(item._id || idx)} item={item} width={224} />
            ))}
          </ScrollView>
        )}

        {/* Our Brand Network Strip */}
        {companies.length > 0 ? (
          <View style={{ gap: 10 }}>
            <View style={styles.sectionHeader}>
              <Text allowFontScaling={false} style={[styles.sectionTitle, { color: colors.text }]}>
                {t('mobile.home.brandNetwork', 'Our Brand Network')}
              </Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.brandRail}>
              {companies.map((comp, idx) => (
                <AnimatedPressCard
                  key={comp._id || idx}
                  onPress={() =>
                    router.push({
                      pathname: '/(tabs)/catalog',
                      params: { company: comp.name },
                    })
                  }
                  style={[
                    styles.brandCard,
                    { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <View style={[styles.brandIconCircle, { backgroundColor: colors.surfaceAlt }]}>
                    <Building2 color={colors.teal} size={15} />
                  </View>
                  <View style={{ flexShrink: 0 }}>
                    <Text allowFontScaling={false} style={[styles.brandCardName, { color: colors.text }]}>
                      {comp.name}
                    </Text>
                    <Text allowFontScaling={false} style={[styles.brandCardCount, { color: colors.textMuted }]}>
                      {comp.inStockCount ?? comp.count ?? 'Verified'} SKUs
                    </Text>
                  </View>
                </AnimatedPressCard>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* Wholesale Highlights 2-Column Grid */}
        {products.length > 0 ? (
          <>
            <View style={styles.sectionHeader}>
              <Text allowFontScaling={false} style={[styles.sectionTitle, { color: colors.text }]}>
                Wholesale Highlights
              </Text>
            </View>
            <View style={styles.gridWrap}>
              {products.slice(0, 4).map((item, idx) => (
                <View key={String(item._id || idx)} style={styles.gridCell}>
                  <ProProductCard item={item} />
                </View>
              ))}
            </View>
          </>
        ) : null}
      </Animated.ScrollView>

      {/* Slide-Up Floating Cart Bar */}
      <FloatingCartBar />

      {/* Bottom Sheet Language Picker */}
      <BottomSheetModal
        ref={languageSheetRef}
        index={0}
        snapPoints={snapPoints}
        backdropComponent={renderBackdrop}
        backgroundStyle={{ backgroundColor: colors.surface }}
        handleIndicatorStyle={{ backgroundColor: colors.border }}
      >
        <BottomSheetView style={styles.sheetContent}>
          <Text allowFontScaling={false} style={[styles.sheetTitle, { color: colors.text }]}>
            Select Language
          </Text>
          <View style={styles.sheetList}>
            {SUPPORTED_LANGUAGES.map((lang) => {
              const selected = language === lang.code;
              return (
                <TouchableOpacity
                  key={lang.code}
                  activeOpacity={0.8}
                  onPress={() => handleSelectLanguage(lang.code)}
                  style={[
                    styles.sheetRow,
                    {
                      backgroundColor: selected ? colors.badgeTealBg : colors.surfaceAlt,
                      borderColor: selected ? colors.teal : colors.border,
                    },
                  ]}
                >
                  <View>
                    <Text allowFontScaling={false} style={[styles.sheetRowTitle, { color: colors.text }]}>
                      {lang.nativeLabel}
                    </Text>
                    <Text allowFontScaling={false} style={[styles.sheetRowSub, { color: colors.textMuted }]}>
                      {lang.label}
                    </Text>
                  </View>
                  {selected ? <Check color={colors.teal} size={20} strokeWidth={2.5} /> : null}
                </TouchableOpacity>
              );
            })}
          </View>
        </BottomSheetView>
      </BottomSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  stickyHeader: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomLeftRadius: 18,
    borderBottomRightRadius: 18,
    zIndex: 20,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  brandBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    minWidth: 0,
  },
  brandBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(15, 118, 110, 0.28)',
    borderWidth: 1,
    borderColor: 'rgba(45, 212, 191, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  brandTitle: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 15.5,
    includeFontPadding: false,
  },
  brandSubtitle: {
    color: '#94A3B8',
    fontFamily: FONT_REGULAR,
    fontSize: 11,
    marginTop: 1,
    includeFontPadding: false,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  brandLogoBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  brandLogoImg: {
    width: '100%',
    height: '100%',
  },
  cartIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  cartBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: '#0F766E',
    borderWidth: 1.5,
    borderColor: '#07223B',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  cartBadgeText: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 9,
    includeFontPadding: false,
  },
  langTriggerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    flexShrink: 0,
  },
  langTriggerText: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 12,
    includeFontPadding: false,
  },
  searchHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  askNiyanshHeaderPill: {
    height: 44,
    paddingHorizontal: 11,
    borderRadius: 12,
    backgroundColor: '#0c3d6c',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.5)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  askNiyanshIconWrap: {
    position: 'relative',
    width: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  askNiyanshDot: {
    position: 'absolute',
    top: -1,
    right: -1,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#14b8a6',
    borderWidth: 1,
    borderColor: '#0c3d6c',
  },
  askNiyanshPillText: {
    fontFamily: FONT_BOLD,
    fontSize: 11.5,
    color: '#FFFFFF',
    includeFontPadding: false,
  },
  searchBarWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 12,
    paddingRight: 5,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontFamily: FONT_REGULAR,
    fontSize: 13,
    paddingVertical: 4,
  },
  filterIconBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  scrollContent: {
    padding: 16,
    gap: 14,
  },
  quickActionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  quickActionCell: {
    flex: 1,
  },
  quickActionTile: {
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 4,
    alignItems: 'center',
    gap: 6,
  },
  quickActionIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickActionLabel: {
    fontFamily: FONT_SEMIBOLD,
    fontSize: 10.5,
    textAlign: 'center',
    includeFontPadding: false,
  },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontFamily: FONT_BOLD,
    fontSize: 16,
    includeFontPadding: false,
  },
  viewAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 6,
    flexShrink: 0,
  },
  sectionLink: {
    fontFamily: FONT_BOLD,
    fontSize: 12.5,
    includeFontPadding: false,
  },
  categoryRail: {
    gap: 8,
    paddingVertical: 2,
  },
  categoryCard: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    gap: 6,
    minWidth: 74,
  },
  squircleIcon: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryLabel: {
    fontFamily: FONT_SEMIBOLD,
    fontSize: 11,
    includeFontPadding: false,
  },
  brandRail: {
    gap: 8,
    paddingVertical: 2,
  },
  brandCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  brandIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandCardName: {
    fontFamily: FONT_BOLD,
    fontSize: 12,
    includeFontPadding: false,
  },
  brandCardCount: {
    fontFamily: FONT_REGULAR,
    fontSize: 10,
    marginTop: 2,
    includeFontPadding: false,
  },
  gridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
  },
  gridCell: {
    width: '48.4%',
  },
  sheetContent: {
    paddingHorizontal: 20,
    paddingTop: 6,
    paddingBottom: 24,
    gap: 12,
  },
  sheetTitle: {
    fontFamily: FONT_BOLD,
    fontSize: 17,
  },
  sheetList: {
    gap: 10,
  },
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  sheetRowTitle: {
    fontFamily: FONT_BOLD,
    fontSize: 14,
  },
  sheetRowSub: {
    fontFamily: FONT_REGULAR,
    fontSize: 11,
    marginTop: 2,
  },
  aiFab: {
    position: 'absolute',
    right: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    elevation: 7,
    zIndex: 45,
  },
  aiFabText: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 12,
    includeFontPadding: false,
  },
});
