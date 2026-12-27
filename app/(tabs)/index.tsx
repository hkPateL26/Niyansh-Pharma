import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getTabDockTotalHeight } from '../../src/utils/tabDock';
import { useFocusEffect, useRouter } from 'expo-router';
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
  FadeIn,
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
  Zap,
  X,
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
  RotateCcw,
} from 'lucide-react-native';
import { apiClient } from '../../src/api/client';
import { useAuth } from '../../src/context/AuthContext';
import { useTheme } from '../../src/context/ThemeContext';
import { SUPPORTED_LANGUAGES, useLanguage } from '../../src/context/LanguageContext';
import { useCartStore } from '../../src/store/useCartStore';
import { cleanPharmaText, isNewProduct, ProductLike } from '../../src/shared/pricing';
import { AnimatedButton, AnimatedPressCard } from '../../src/components/AnimatedPrimitives';
import { HomeSkeleton, ProductCardSkeleton } from '../../src/components/Skeleton';
import { ProProductCard } from '../../src/components/ProProductCard';
import { HeroLaunchCarousel, HeroSlideBanner } from '../../src/components/HeroLaunchCarousel';
import { FloatingCartBar } from '../../src/components/FloatingCartBar';
import { NavyWaveHeader, useSafeHeaderTop } from '../../src/components/NavyWaveHeader';
import { triggerLightHaptic, triggerSelectionHaptic } from '../../src/utils/haptics';
import { formatCurrency } from '../../src/shared/formatters';
import { reorderItems, type ReorderableOrder } from '../../src/utils/reorder';
import { resolveMediaUrl } from '../../src/shared/utils';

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
  logoUrl?: string;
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

// Curated pharma brand logos (ported from web's brandLogos.js LOCAL_BRAND_LOGOS)
const LOCAL_BRAND_LOGOS: Record<string, string> = {
  abbott: '/logos/abbott.png',
  ajanta: '/logos/ajanta-pharma.png',
  alembic: '/logos/alembic-pharmaceuticals.png',
  alkem: '/logos/alkem-laboratories.png',
  bayer: '/logos/bayer.png',
  bd: '/logos/becton-dickinson.png',
  'becton dickinson': '/logos/becton-dickinson.png',
  cadila: '/logos/cadila-pharmaceuticals.png',
  cipla: '/logos/cipla.png',
  'dr reddys': '/logos/dr-reddys.png',
  'dr reddy': '/logos/dr-reddys.png',
  fdc: '/logos/fdc-limited.png',
  glenmark: '/logos/glenmark-pharmaceuticals.png',
  himalaya: '/logos/himalaya-wellness.png',
  intas: '/logos/intas-pharmaceuticals.png',
  ipca: '/logos/ipca-laboratories.png',
  laborate: '/logos/laborate-pharmaceuticals.png',
  leeford: '/logos/leeford-healthcare.png',
  lupin: '/logos/lupin.png',
  mankind: '/logos/mankind-pharma.png',
  'micro labs': '/logos/micro-labs.jpg',
  morepen: '/logos/morepen-laboratories.png',
  'dr morepen': '/logos/morepen-laboratories.png',
  reckitt: '/logos/reckitt-benckiser.png',
  sanofi: '/logos/sanofi.png',
  steris: '/logos/steris-healthcare.png',
  sun: '/logos/sun-pharma.png',
  'sun pharma': '/logos/sun-pharma.png',
  torrent: '/logos/torrent-pharmaceuticals.png',
  vissco: '/logos/vissco-rehabilitation.png',
  wipro: '/logos/wipro-consumer-care.png',
  zydus: '/logos/zydus-lifesciences.png',
};

const STOP_WORDS = new Set([
  'pvt', 'private', 'ltd', 'limited', 'llp', 'inc', 'corp', 'co', 'company',
  'india', 'pharma', 'pharmaceutical', 'pharmaceuticals', 'healthcare',
  'lifesciences', 'laboratories', 'labs', 'wellness', 'consumer', 'care', 'rehabilitation',
]);

function normalizeBrandTokens(name: string): string[] {
  return String(name || '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function resolveBrandLogo(brandName: string, companyLogoMap: Record<string, string>): string | null {
  const raw = String(brandName || '').trim();
  if (!raw) return null;
  const lower = raw.toLowerCase();

  // 1. Check live /api/companies verified logoUrl map first
  if (companyLogoMap[lower] && !companyLogoMap[lower].includes('ui-avatars.com')) {
    return companyLogoMap[lower];
  }

  // 2. Check exact/core local brand logos
  const segments = raw.split(/[/|,]/).map((s) => s.trim()).filter(Boolean);
  for (const seg of [raw, ...segments]) {
    const tokens = normalizeBrandTokens(seg);
    const fullKey = tokens.join(' ');
    if (LOCAL_BRAND_LOGOS[fullKey]) return LOCAL_BRAND_LOGOS[fullKey];

    const core = tokens.filter((t) => !STOP_WORDS.has(t));
    const coreKey = core.join(' ');
    if (LOCAL_BRAND_LOGOS[coreKey]) return LOCAL_BRAND_LOGOS[coreKey];

    for (const tok of core) {
      if (tok.length >= 3 && LOCAL_BRAND_LOGOS[tok]) {
        return LOCAL_BRAND_LOGOS[tok];
      }
    }
  }

  return null;
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase())
    .slice(0, 2)
    .join('');
}

function getColorFromName(name: string): string {
  const colors = [
    '#0F766E', '#0E7490', '#7C3AED', '#C026D3', '#DB2777',
    '#EA580C', '#16A34A', '#0891B2', '#BE123C', '#4338CA',
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash) % colors.length];
}

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { width: windowWidth } = useWindowDimensions();
  const isCompact = windowWidth < 380;
  const headerTop = useSafeHeaderTop(8);
  const { colors, isDark, toggleTheme } = useTheme();
  const { language, setLanguage, t } = useLanguage();
  const { user, isAuthenticated } = useAuth();
  const cartCount = useCartStore((s) => s.items.reduce((acc, it) => acc + (it.quantity || 0), 0));
  const addToCart = useCartStore((s) => s.addToCart);

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedHomeSearch, setDebouncedHomeSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);

  const authCacheKey = isAuthenticated ? String(user?._id || user?.phone || 'auth') : 'guest';

  useEffect(() => {
    const trimmed = searchQuery.trim();
    const timer = setTimeout(() => {
      setDebouncedHomeSearch((prev) => (prev === trimmed ? prev : trimmed));
    }, 320);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const scrollY = useSharedValue(0);
  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event: { contentOffset: { y: number } }) => {
      scrollY.value = event.contentOffset.y;
    },
  });

  const collapsibleRowStyle = useAnimatedStyle(() => {
    const translateY = interpolate(scrollY.value, [0, 56], [0, -6], Extrapolation.CLAMP);
    const opacity = interpolate(scrollY.value, [0, 48], [1, 0.85], Extrapolation.CLAMP);
    return {
      opacity,
      transform: [{ translateY }],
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
    queryKey: ['featured-products', authCacheKey],
    queryFn: async () => {
      const res = await apiClient.get('/products', { params: { featured: true, limit: 10 } });
      const list: ProductLike[] =
        res.data?.products || res.data?.data || (Array.isArray(res.data) ? res.data : []);
      if (list.length > 0) return list;
      const fb = await apiClient.get('/products', { params: { limit: 10 } });
      return (fb.data?.products || fb.data?.data || (Array.isArray(fb.data) ? fb.data : [])) as ProductLike[];
    },
  });

  const { data: newProducts = [], refetch: refetchNewProducts } = useQuery<ProductLike[]>({
    queryKey: ['home-new-products', authCacheKey],
    queryFn: async () => {
      const res = await apiClient.get('/products', { params: { limit: 6 } });
      return (res.data?.products || res.data?.data || (Array.isArray(res.data) ? res.data : [])) as ProductLike[];
    },
    staleTime: 5 * 60 * 1000,
  });

  const { data: searchSuggestions = [], isFetching: suggestionsLoading } = useQuery<ProductLike[]>({
    queryKey: ['home-search-suggestions', authCacheKey, debouncedHomeSearch],
    queryFn: async () => {
      const res = await apiClient.get('/products', {
        params: { search: debouncedHomeSearch, limit: 6 },
      });
      return (res.data?.products || res.data?.data || (Array.isArray(res.data) ? res.data : [])) as ProductLike[];
    },
    enabled: debouncedHomeSearch.length >= 2,
    staleTime: 30 * 1000,
  });

  const { data: companies = [] } = useQuery({
    queryKey: ['home-companies'],
    queryFn: async () => {
      const res = await apiClient.get('/companies', { params: { limit: 24 } });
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

  const { data: lastOrder = null, refetch: refetchLastOrder } = useQuery<(ReorderableOrder & { grandTotal?: number; finalTotal?: number; totalAmount?: number }) | null>({
    queryKey: ['home-last-order', user?._id || user?.phone || 'guest'],
    queryFn: async () => {
      const res = await apiClient.get('/orders');
      const list = res.data?.orders || res.data?.data || (Array.isArray(res.data) ? res.data : []);
      if (!Array.isArray(list) || list.length === 0) return null;
      const valid = list.find((o) => String(o?.orderStatus || '') !== 'Cancelled' && Array.isArray(o?.items) && o.items.length > 0);
      return valid || null;
    },
    enabled: isAuthenticated,
    staleTime: 60 * 1000,
  });

  useFocusEffect(
    useCallback(() => {
      if (isAuthenticated) {
        void refetchLastOrder();
      }
    }, [isAuthenticated, refetchLastOrder])
  );

  // Build company logo map from API response
  const companyLogoMap = useMemo(() => {
    const map: Record<string, string> = {};
    companies.forEach((c) => {
      if (c.logoUrl && !c.logoUrl.includes('ui-avatars.com')) {
        map[c.name.trim().toLowerCase()] = c.logoUrl;
      }
    });
    return map;
  }, [companies]);

  // Build brand tiles: prioritize API companies, fallback to curated defaults
  const brandTiles = useMemo(() => {
    const seen = new Set<string>();
    const tiles: Array<{ name: string; logoUrl: string | null; skuCount: number }> = [];

    // 1. API companies first (highest credibility)
    companies.forEach((c) => {
      const key = c.name.trim().toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        tiles.push({
          name: c.name,
          logoUrl: c.logoUrl && !c.logoUrl.includes('ui-avatars.com') ? c.logoUrl : resolveBrandLogo(c.name, companyLogoMap),
          skuCount: c.inStockCount ?? c.count ?? 0,
        });
      }
    });

    // 2. Curated default manufacturers (from web's coreManufacturers)
    const coreManufacturers = [
      'Abbott', 'Alkem', 'Aristo', 'AstraZeneca', 'Biochem',
      'Cadila', 'Cipla', 'Daxia Healthcare', 'Dr. Morepen', "Dr. Reddy's",
      'FDC Limited', 'Glenmark', 'Healing Pharma', 'Intas', 'Ipca',
      'Leeford Healthcare', 'Lupin', 'Macleods', 'Mankind', 'Pfizer',
      'Sanofi', 'Sun Pharma', 'Torrent', 'Troikaa Pharmaceuticals', 'Zydus Cadila',
    ];

    coreManufacturers.forEach((name) => {
      const key = name.trim().toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        tiles.push({
          name,
          logoUrl: resolveBrandLogo(name, companyLogoMap),
          skuCount: 0,
        });
      }
    });

    return tiles.slice(0, 20); // Limit to 20 tiles for 2-row grid
  }, [companies, companyLogoMap]);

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

  // Filter Wholesale Highlights to exclude featured products
  const featuredIds = new Set(products.slice(0, 8).map((p) => String(p._id)));
  const wholesaleHighlights = useMemo(
    () => products.slice(8).filter((p) => !featuredIds.has(String(p._id))).slice(0, 4),
    [products]
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      {/* Sticky Collapsible Header + Search Bar */}
      <View
        style={[
          styles.stickyHeader,
          {
            backgroundColor: colors.primaryNavy,
            paddingTop: headerTop,
            paddingHorizontal: isCompact ? 12 : 16,
            overflow: 'hidden',
          },
        ]}
      >
        <NavyWaveHeader animateSway />
        <Animated.View style={[styles.headerTopRow, collapsibleRowStyle]}>
          <View style={[styles.brandBlock, isCompact && { gap: 8 }]}>
            <View style={[styles.brandLogoBox, isCompact && { width: 34, height: 34, borderRadius: 9 }]}>
              <Image
                source={require('../../assets/np-mark.png')}
                style={styles.headerBrandLogoImg}
                resizeMode="contain"
              />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text allowFontScaling={false} style={[styles.brandTitle, isCompact && { fontSize: 14.5 }]} numberOfLines={1}>
                {t('mobile.home.title', 'Niyansh Pharma')}
              </Text>
              <Text allowFontScaling={false} style={[styles.brandSubtitle, isCompact && { fontSize: 10 }]} numberOfLines={1}>
                {isAuthenticated && user?.companyName
                  ? user.companyName
                  : t('mobile.home.subtitle', 'Rajkot Hub • B2B Wholesale')}
              </Text>
            </View>
          </View>

          <View style={[styles.headerActions, isCompact && { gap: 5 }]}>
            <TouchableOpacity
              onPress={() => {
                triggerLightHaptic();
                toggleTheme();
              }}
              activeOpacity={0.8}
              style={[styles.cartIconBtn, isCompact && { width: 34, height: 34 }]}
            >
              {isDark ? (
                <Sun color="#FBBF24" size={isCompact ? 16 : 18} strokeWidth={2} />
              ) : (
                <Moon color="#FFFFFF" size={isCompact ? 16 : 18} strokeWidth={2} />
              )}
            </TouchableOpacity>

            <TouchableOpacity
              onPress={openLanguageSheet}
              activeOpacity={0.8}
              style={[styles.langTriggerBtn, isCompact && { paddingHorizontal: 8, height: 34, gap: 3 }]}
            >
              <Globe color="#2dd4bf" size={12} />
              <Text allowFontScaling={false} style={styles.langTriggerText}>
                {activeLangCode}
              </Text>
              <ChevronDown color="#CBD5E1" size={11} />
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
              isCompact && { paddingLeft: 10, gap: 6, paddingVertical: 4 },
            ]}
          >
            <Search color={colors.textMuted} size={isCompact ? 16 : 17} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
              placeholder={
                isCompact
                  ? t('mobile.home.searchPlaceholderShort', 'Search medicines...')
                  : t('mobile.home.searchPlaceholder', 'Search medicine, salt, company...')
              }
              placeholderTextColor={colors.textMuted}
              style={[styles.searchInput, { color: colors.text }, isCompact && { fontSize: 12.5 }]}
              returnKeyType="search"
              onSubmitEditing={() => {
                triggerLightHaptic();
                setSearchFocused(false);
                router.push({ pathname: '/(tabs)/catalog', params: { q: searchQuery.trim() } });
              }}
            />
            {searchQuery.length > 0 ? (
              <TouchableOpacity
                onPress={() => {
                  triggerLightHaptic();
                  setSearchQuery('');
                  setDebouncedHomeSearch('');
                }}
                style={{ padding: 4 }}
              >
                <X color={colors.textMuted} size={15} />
              </TouchableOpacity>
            ) : null}
            <TouchableOpacity
              onPress={() => {
                triggerLightHaptic();
                router.push({ pathname: '/(tabs)/catalog', params: { q: searchQuery.trim() } });
              }}
              style={[styles.filterIconBtn, { backgroundColor: colors.badgeTealBg }, isCompact && { width: 32, height: 32 }]}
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
            style={[styles.askNiyanshHeaderPill, isCompact && { height: 40, paddingHorizontal: 9, gap: 4 }]}
          >
            <View style={styles.askNiyanshIconWrap}>
              <Sparkles color="#38bdf8" size={14} />
              <View style={styles.askNiyanshDot} />
            </View>
            <Text allowFontScaling={false} style={[styles.askNiyanshPillText, isCompact && { fontSize: 11 }]}>
              {isCompact ? 'Ask AI' : 'Ask Niyansh'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Live Search Suggestions Dropdown */}
        {searchFocused && debouncedHomeSearch.length >= 2 && (searchSuggestions.length > 0 || suggestionsLoading) ? (
          <View
            style={{
              marginTop: 8,
              borderRadius: 12,
              backgroundColor: colors.card,
              borderWidth: 1,
              borderColor: colors.border,
              overflow: 'hidden',
            }}
          >
            {suggestionsLoading && searchSuggestions.length === 0 ? (
              <Text allowFontScaling={false} style={{ padding: 12, fontFamily: FONT_REGULAR, fontSize: 12, color: colors.textMuted }}>
                Searching "{debouncedHomeSearch}"...
              </Text>
            ) : (
              <>
                {searchSuggestions.slice(0, 5).map((sug, idx) => (
                  <TouchableOpacity
                    key={String(sug._id || idx)}
                    activeOpacity={0.8}
                    onPress={() => {
                      triggerLightHaptic();
                      setSearchFocused(false);
                      if (sug._id) router.push(`/product/${sug._id}`);
                    }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 10,
                      paddingHorizontal: 12,
                      paddingVertical: 10,
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: colors.border,
                    }}
                  >
                    <Search color={colors.teal} size={14} />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text allowFontScaling={false} numberOfLines={1} style={{ fontFamily: FONT_BOLD, fontSize: 12.5, color: colors.text }}>
                        {sug.name}
                      </Text>
                      <Text allowFontScaling={false} numberOfLines={1} style={{ fontFamily: FONT_REGULAR, fontSize: 10.5, color: colors.textMuted }}>
                        {cleanPharmaText(sug.company || sug.brand, 'Niyansh Pharma')}
                        {sug.packing ? ` • ${sug.packing}` : ''}
                      </Text>
                    </View>
                    {isNewProduct(sug) ? (
                      <View style={{ backgroundColor: isDark ? '#0D9488' : '#059669', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5 }}>
                        <Text allowFontScaling={false} style={{ color: '#FFFFFF', fontFamily: FONT_BOLD, fontSize: 8.5 }}>NEW</Text>
                      </View>
                    ) : null}
                  </TouchableOpacity>
                ))}
                <TouchableOpacity
                  onPress={() => {
                    triggerLightHaptic();
                    setSearchFocused(false);
                    router.push({ pathname: '/(tabs)/catalog', params: { q: searchQuery.trim() } });
                  }}
                  style={{ paddingHorizontal: 12, paddingVertical: 9, alignItems: 'center', backgroundColor: colors.surfaceAlt }}
                >
                  <Text allowFontScaling={false} style={{ fontFamily: FONT_BOLD, fontSize: 12, color: colors.teal }}>
                    See all results for "{searchQuery.trim()}" →
                  </Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        ) : null}
      </View>

      <Animated.ScrollView
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: getTabDockTotalHeight(insets.bottom) + (cartCount > 0 ? 64 : 16) },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => {
              triggerLightHaptic();
              void refetch();
              void refetchNewProducts();
              if (isAuthenticated) void refetchLastOrder();
            }}
            tintColor={colors.teal}
          />
        }
      >
        {isLoading && products.length === 0 ? (
          <View style={{ marginHorizontal: -16, marginTop: -16 }}>
            <HomeSkeleton />
          </View>
        ) : (
        <Animated.View entering={FadeIn.duration(180)} style={{ gap: 18 }}>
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
        <HeroLaunchCarousel banners={heroBanners} newProducts={newProducts} />

        {/* Slim 1-Tap Reorder Strip (logged-in chemists with past order only) */}
        {isAuthenticated && lastOrder ? (
          <View
            style={[
              styles.reorderStrip,
              {
                backgroundColor: colors.card,
                borderColor: isDark ? colors.border : 'rgba(15, 23, 42, 0.06)',
              },
            ]}
          >
            <View style={[styles.reorderIconWrap, { backgroundColor: colors.badgeTealBg }]}>
              <RotateCcw color={colors.teal} size={15} strokeWidth={2.3} />
            </View>
            <Text
              allowFontScaling={false}
              numberOfLines={1}
              style={[styles.reorderText, { color: colors.text }]}
            >
              Last Order #{lastOrder.orderNumber} • {lastOrder.items?.length || 0} item{(lastOrder.items?.length || 0) === 1 ? '' : 's'} • {formatCurrency(Number(lastOrder.grandTotal ?? lastOrder.finalTotal ?? lastOrder.totalAmount) || 0, language)}
            </Text>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => {
                triggerLightHaptic();
                reorderItems(lastOrder, addToCart, products);
              }}
              style={[styles.reorderPill, { backgroundColor: colors.btnPrimary }]}
            >
              <Text allowFontScaling={false} style={styles.reorderPillText}>
                Reorder
              </Text>
            </TouchableOpacity>
          </View>
        ) : null}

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
                  { backgroundColor: colors.card, borderColor: isDark ? colors.border : 'rgba(15, 23, 42, 0.06)' },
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
              <ProductCardSkeleton key={idx} variant="horizontal" />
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

        {/* Our Brand Network - 2-Row Horizontal Grid */}
        {brandTiles.length > 0 ? (
          <View style={styles.brandNetworkSection}>
            <View style={styles.sectionHeader}>
              <Text allowFontScaling={false} style={[styles.sectionTitle, { color: colors.text }]}>
                {t('mobile.home.brandNetwork', 'Our Brand Network')}
              </Text>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.brandGridRail}
            >
              {brandTiles.map((brand, idx) => (
                <TouchableOpacity
                  key={`${brand.name}-${idx}`}
                  onPress={() => {
                    triggerLightHaptic();
                    router.push({
                      pathname: '/(tabs)/catalog',
                      params: { company: brand.name },
                    });
                  }}
                  style={[styles.brandTile, { backgroundColor: colors.card, borderColor: colors.border }]}
                  activeOpacity={0.85}
                >
                  <View style={styles.brandLogoContainer}>
                    {brand.logoUrl ? (
                      <Image
                        source={{ uri: resolveMediaUrl(brand.logoUrl) }}
                        style={styles.brandLogoImg}
                        resizeMode="contain"
                        onError={() => {}}
                      />
                    ) : (
                      <View
                        style={[
                          styles.brandLogoFallback,
                          { backgroundColor: getColorFromName(brand.name) },
                        ]}
                      >
                        <Text style={styles.brandLogoInitials}>{getInitials(brand.name)}</Text>
                      </View>
                    )}
                  </View>
                  <Text allowFontScaling={false} style={[styles.brandTileName, { color: colors.text }]} numberOfLines={2}>
                    {brand.name}
                  </Text>
                  {brand.skuCount > 0 && (
                    <View style={[styles.brandTileBadge, { backgroundColor: colors.successBg }]}>
                      <Text allowFontScaling={false} style={[styles.brandTileBadgeText, { color: colors.success }]}>
                        {brand.skuCount} SKUs
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        ) : null}

        {/* Wholesale Highlights 2-Column Grid (exclude featured) */}
        {wholesaleHighlights.length > 0 ? (
          <>
            <View style={styles.sectionHeader}>
              <Text allowFontScaling={false} style={[styles.sectionTitle, { color: colors.text }]}>
                {t('mobile.home.wholesaleHighlights', 'Wholesale Highlights')}
              </Text>
            </View>
            <View style={styles.gridWrap}>
              {wholesaleHighlights.map((item, idx) => (
                <View key={String(item._id || idx)} style={styles.gridCell}>
                  <ProProductCard item={item} />
                </View>
              ))}
            </View>
          </>
        ) : null}
        </Animated.View>
        )}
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
  headerBrandLogoImg: {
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
    backgroundColor: '#0D9488',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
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
  reorderStrip: {
    marginTop: 10,
    minHeight: 50,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 10,
    paddingVertical: 7,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    shadowColor: '#07223B',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  reorderIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  reorderText: {
    flex: 1,
    minWidth: 0,
    fontFamily: FONT_SEMIBOLD,
    fontSize: 12,
    includeFontPadding: false,
  },
  reorderPill: {
    paddingHorizontal: 12,
    height: 32,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  reorderPillText: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 11.5,
    includeFontPadding: false,
  },
  searchHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  askNiyanshHeaderPill: {
    height: 44,
    paddingHorizontal: 11,
    borderRadius: 12,
    backgroundColor: '#0A365C',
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
    backgroundColor: '#0D9488',
    borderWidth: 1,
    borderColor: '#0A365C',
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
    paddingHorizontal: 16,
    paddingTop: 16,
    gap: 18,
  },
  quickActionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  quickActionCell: {
    flex: 1,
  },
  quickActionTile: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 10,
    paddingHorizontal: 4,
    alignItems: 'center',
    gap: 6,
    shadowColor: '#07223B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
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
    marginBottom: 10,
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
    paddingHorizontal: 4,
  },
  categoryCard: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    gap: 6,
    minWidth: 74,
    shadowColor: '#07223B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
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

  /* Brand Network 2-Row Grid */
  brandNetworkSection: {
    marginBottom: 8,
  },
  brandGridRail: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
  brandTile: {
    width: 168,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(15, 23, 42, 0.06)',
    padding: 12,
    alignItems: 'center',
    shadowColor: '#07223B',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  brandLogoContainer: {
    width: 44,
    height: 44,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
    overflow: 'hidden',
  },
  brandLogoImg: {
    width: '100%',
    height: '100%',
  },
  brandLogoFallback: {
    width: '100%',
    height: '100%',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandLogoInitials: {
    fontFamily: FONT_BOLD,
    fontSize: 14,
    color: '#FFFFFF',
  },
  brandTileName: {
    fontFamily: FONT_BOLD,
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 16,
    marginBottom: 6,
  },
  brandTileBadge: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  brandTileBadgeText: {
    fontFamily: FONT_SEMIBOLD,
    fontSize: 10,
    color: '#059669',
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
});