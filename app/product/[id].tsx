import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  FlatList,
  Dimensions,
  Share,
  Linking,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import Animated, {
  FadeInUp,
  FadeOutDown,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import Toast from 'react-native-toast-message';
import { Surface } from 'react-native-paper';
import {
  ArrowLeft,
  Package,
  ShieldCheck,
  Tag,
  Plus,
  Minus,
  ShoppingBag,
  AlertCircle,
  Lock,
  Share2,
  MessageCircle,
  Truck,
  FileText,
  CheckCircle2,
  Thermometer,
  AlertTriangle,
  Sparkles,
  Layers,
  RotateCcw,
  Star,
  Gift,
} from 'lucide-react-native';
import { apiClient, resolveMediaUrl } from '../../src/api/client';
import { useAuth } from '../../src/context/AuthContext';
import { useTheme } from '../../src/context/ThemeContext';
import { useLanguage } from '../../src/context/LanguageContext';
import { useCartStore } from '../../src/store/useCartStore';
import { useFavoritesStore } from '../../src/store/useFavoritesStore';
import { parseSchemeBonus } from '../../src/shared/cartPricing';
import { formatCurrency } from '../../src/shared/formatters';
import {
  cleanPharmaText,
  getEffectiveMrp,
  getEffectivePtr,
  getMarginPercent,
  getStockBoxCount,
  ProductLike,
} from '../../src/shared/pricing';
import { ProProductCard } from '../../src/components/ProProductCard';
import { ProductDetailSkeleton } from '../../src/components/Skeleton';
import { NavyWaveHeader } from '../../src/components/NavyWaveHeader';
import {
  triggerLightHaptic,
  triggerSelectionHaptic,
  triggerSuccessHaptic,
  triggerWarningHaptic,
} from '../../src/utils/haptics';

const FONT_REGULAR = 'PlusJakartaSans_400Regular';
const FONT_SEMIBOLD = 'PlusJakartaSans_600SemiBold';
const FONT_BOLD = 'PlusJakartaSans_700Bold';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const GALLERY_WIDTH = SCREEN_WIDTH - 28;
const BULK_CHIPS = [10, 25, 50, 100];

interface CustomFieldDef {
  key: string;
  label: string;
  active?: boolean;
}

export default function ProductDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const { language, t } = useLanguage();
  const { user, isAuthenticated } = useAuth();
  const isApprovedChemist = Boolean(
    isAuthenticated &&
      (user?.role === 'admin' ||
        user?.role === 'superadmin' ||
        user?.isApproved === true ||
        user?.status === 'approved')
  );
  const authCacheKey = isAuthenticated ? String(user?._id || user?.phone || 'auth') : 'guest';
  const addToCart = useCartStore((s) => s.addToCart);
  const toggleFavorite = useFavoritesStore((s) => s.toggleFavorite);
  const favoriteProductIds = useFavoritesStore((s) => s.favoriteProductIds);

  const [qty, setQty] = useState(1);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [toastVisible, setToastVisible] = useState(false);
  const [lastAddedQty, setLastAddedQty] = useState(1);
  const [justAdded, setJustAdded] = useState(false);
  const galleryRef = useRef<FlatList<string>>(null);
  const addScale = useSharedValue(1);

  const addAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: addScale.value }],
  }));

  useEffect(() => {
    if (!toastVisible) return;
    const tmr = setTimeout(() => setToastVisible(false), 2800);
    return () => clearTimeout(tmr);
  }, [toastVisible]);

  useEffect(() => {
    if (!justAdded) return;
    const tmr = setTimeout(() => setJustAdded(false), 750);
    return () => clearTimeout(tmr);
  }, [justAdded]);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['product', id, authCacheKey],
    enabled: !!id,
    queryFn: async () => {
      const res = await apiClient.get<{
        success?: boolean;
        product?: ProductLike;
        related?: ProductLike[];
      }>(`/products/${id}`);
      const payload = res.data;
      const productObj =
        payload?.product || (payload && (payload as ProductLike)._id ? (payload as unknown as ProductLike) : null);
      return {
        product: productObj,
        related: Array.isArray(payload?.related) ? payload.related : [],
      };
    },
  });

  const { data: customFieldDefs = [] } = useQuery<CustomFieldDef[]>({
    queryKey: ['product-custom-fields'],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      try {
        const res = await apiClient.get<{ success?: boolean; fields?: CustomFieldDef[] }>(
          '/products/custom-fields'
        );
        return Array.isArray(res.data?.fields) ? res.data.fields : [];
      } catch {
        return [];
      }
    },
  });

  const product = data?.product || null;
  const related = data?.related || [];

  const galleryImages = useMemo(() => {
    if (!product) return [] as string[];
    const rawList: string[] = [];
    if (Array.isArray(product.images) && product.images.length > 0) {
      product.images.forEach((img) => {
        const resolved = resolveMediaUrl(img);
        if (resolved && !rawList.includes(resolved)) rawList.push(resolved);
      });
    }
    const primary = resolveMediaUrl(product.imageUrl);
    if (primary && !rawList.includes(primary)) {
      rawList.unshift(primary);
    }
    return rawList;
  }, [product]);

  const handleGalleryScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const idx = Math.round(e.nativeEvent.contentOffset.x / GALLERY_WIDTH);
    if (idx !== activeImageIdx && idx >= 0 && idx < galleryImages.length) {
      setActiveImageIdx(idx);
    }
  };

  const scrollToImage = (idx: number) => {
    triggerSelectionHaptic();
    setActiveImageIdx(idx);
    galleryRef.current?.scrollToIndex({ index: idx, animated: true });
  };

  const handleShare = async () => {
    if (!product) return;
    triggerLightHaptic();
    try {
      await Share.share({
        title: product.name || 'Niyansh Pharma Product',
        message: `${product.name}${product.company ? ` by ${product.company}` : ''} — https://niyanshpharma.com/products/${product._id || id}`,
      });
    } catch {
      // user cancelled share
    }
  };

  const handleAdd = () => {
    if (!product) return;
    const stockCapNow = getStockBoxCount(product);
    if (product.inStock === false || (stockCapNow !== null && stockCapNow <= 0)) {
      triggerWarningHaptic();
      Toast.show({
        type: 'info',
        text1: 'Out of stock',
        text2: `${product.name || 'This item'} is currently out of stock.`,
        visibilityTime: 2400,
      });
      return;
    }
    const isMrpBilling = product.ptrVisible === false;
    const validPrice = isMrpBilling ? getEffectiveMrp(product) > 0 : getEffectivePtr(product) > 0;
    if (!validPrice) {
      triggerWarningHaptic();
      Toast.show({
        type: 'info',
        text1: 'Quote / Price Unavailable',
        text2: 'Wholesale rate is not set for this medicine yet.',
        visibilityTime: 2600,
      });
      return;
    }
    const safeQty = stockCapNow !== null ? Math.min(qty, stockCapNow) : qty;
    if (safeQty !== qty) {
      triggerWarningHaptic();
      setQty(safeQty);
      Toast.show({
        type: 'info',
        text1: 'Stock limit reached',
        text2: `Only ${stockCapNow} box${stockCapNow === 1 ? '' : 'es'} in stock — max available added.`,
        visibilityTime: 2400,
      });
    }
    triggerSuccessHaptic();
    addScale.value = withSequence(
      withTiming(0.96, { duration: 60 }),
      withTiming(1, { duration: 110 })
    );
    addToCart(product, safeQty, true);
    setLastAddedQty(safeQty);
    setJustAdded(true);
    setToastVisible(true);
  };

  const handleResetQty = () => {
    triggerSelectionHaptic();
    const minMoq = Math.max(1, Number(product?.minReorderQty) || 1);
    setQty(minMoq);
  };

  const resolvedFavId = String(product?._id || id || '');
  const isStarred = Boolean(resolvedFavId && favoriteProductIds.includes(resolvedFavId));

  const handleToggleFavorite = () => {
    if (!resolvedFavId) return;
    triggerSelectionHaptic();
    const added = toggleFavorite(resolvedFavId);
    Toast.show({
      type: added ? 'success' : 'info',
      text1: added ? 'Added to Regulars' : 'Removed from Regulars',
      text2: added
        ? 'Filter by ★ Regulars in Catalog for fast reordering.'
        : `${product?.name || 'Medicine'} removed from your Regulars list.`,
      visibilityTime: 2200,
    });
  };

  const handleWhatsApp = () => {
    if (!product) return;
    triggerLightHaptic();
    const ptrVal = getEffectivePtr(product);
    const mrpVal = getEffectiveMrp(product);
    const comp = cleanPharmaText(product.company || product.brand, 'Niyansh Pharma');
    const pack = cleanPharmaText(product.packing, 'Standard Pack');
    const salt = cleanPharmaText(product.composition, '');
    const priceLine = isAuthenticated
      ? `PTR: ₹${ptrVal.toFixed(2)} | Qty: ${qty} Box`
      : `MRP: ₹${mrpVal.toFixed(2)} (Requesting Wholesale PTR Quote) | Qty: ${qty} Box`;
    const msg = [
      `Hello Niyansh Pharma,`,
      `I would like to order / inquire about:`,
      `*${product.name}*`,
      `Company: ${comp}`,
      `Packing: ${pack}`,
      salt ? `Composition: ${salt}` : '',
      product.sku ? `SKU: ${product.sku}` : '',
      priceLine,
    ]
      .filter(Boolean)
      .join('\n');
    Linking.openURL(`https://wa.me/919909923130?text=${encodeURIComponent(msg)}`);
  };

  if (isLoading) {
    return <ProductDetailSkeleton />;
  }

  if (isError || !product) {
    return (
      <View style={[styles.centerScreen, { backgroundColor: colors.background, padding: 24 }]}>
        <AlertCircle color="#DC2626" size={36} />
        <Text allowFontScaling={false} style={[styles.errorText, { color: colors.text }]}>
          {t('mobile.product.loadError', 'Could not load product details')}
        </Text>
        <TouchableOpacity
          onPress={() => refetch()}
          style={[styles.retryBtn, { backgroundColor: colors.teal }]}
        >
          <Text allowFontScaling={false} style={styles.retryBtnText}>
            {t('mobile.common.retry', 'Retry')}
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  const ptr = getEffectivePtr(product);
  const mrp = getEffectiveMrp(product);
  const margin = getMarginPercent(product);
  const gstRate = product.gstRate !== undefined ? Number(product.gstRate) : 12;
  const rawCompany = cleanPharmaText(product.company || product.brand, '');
  const showCompany =
    !!rawCompany && rawCompany.toLowerCase() !== (product.name || '').trim().toLowerCase();
  const company = rawCompany || 'Niyansh Pharma';
  const form = cleanPharmaText(product.form, 'Tablet');
  const packing = cleanPharmaText(product.packing, 'Standard Pack');
  const composition = cleanPharmaText(product.composition, '');
  const strength = cleanPharmaText(product.strength, '');
  const scheme = cleanPharmaText(product.scheme, '');
  const qualitySpecs = cleanPharmaText(product.qualitySpecs, 'WHO-GMP Certified');
  const description = cleanPharmaText(product.description, '');
  const scheduleCategory = cleanPharmaText(product.scheduleCategory, '');
  const therapeuticCategory = cleanPharmaText(
    product.therapeuticCategory || product.subCategory,
    ''
  );
  const stockCap = getStockBoxCount(product);
  const inStock = product.inStock !== false && (stockCap === null || stockCap > 0);
  const isMrpMode = product.ptrVisible === false;
  const hasOrderPrice = isMrpMode ? mrp > 0 : ptr > 0;
  const canAddToCart = inStock && hasOrderPrice;
  const isPendingReview = product.verificationStatus === 'pending_review';

  const labelMap = new Map<string, string>();
  customFieldDefs.forEach((d) => {
    if (d.key && d.label) labelMap.set(d.key, d.label);
  });

  const dynamicCustomFields = Array.isArray(product.customFields)
    ? product.customFields.filter((cf) => cf && (cf.label || cf.key) && cf.value)
    : [];

  const usesList = Array.isArray(product.uses) ? product.uses.filter(Boolean) : [];
  const keyFeaturesList = Array.isArray(product.keyFeatures)
    ? product.keyFeatures.filter(Boolean)
    : [];
  const verifiedVariants = Array.isArray(product.variants)
    ? product.variants.filter((v) => v && v.verified !== false)
    : [];
  const warningsList = Array.isArray(product.warnings) ? product.warnings.filter(Boolean) : [];
  const storageText = cleanPharmaText(product.storageInstructions, '');
  const packagingText = cleanPharmaText(product.packagingInfo, '');

  const specRows: Array<{ label: string; value: string }> = [
    ...(composition ? [{ label: t('mobile.product.composition', 'Composition'), value: composition }] : []),
    { label: t('mobile.product.packing', 'Packing'), value: packing },
    { label: t('mobile.product.form', 'Dosage Form'), value: form },
    { label: t('mobile.product.manufacturer', 'Company / Brand'), value: company },
    ...(product.category
      ? [{ label: t('mobile.product.category', 'Category'), value: String(product.category) }]
      : []),
    ...(product.sku ? [{ label: 'SKU Code', value: String(product.sku) }] : []),
    ...(product.hsnCode ? [{ label: 'HSN Code', value: String(product.hsnCode) }] : []),
    ...(product.unitsPerBox
      ? [{ label: t('mobile.product.unitsPerBox', 'Units / Box'), value: String(product.unitsPerBox) }]
      : []),
    ...(strength ? [{ label: t('mobile.product.strength', 'Strength'), value: strength }] : []),
    ...dynamicCustomFields.map((cf) => ({
      label: cf.label || labelMap.get(cf.key || '') || cf.key || 'Spec',
      value: String(cf.value),
    })),
  ];

  const unitsPerBox = Math.max(1, Number(product.unitsPerBox) || 10);
  const totalPtr = (isMrpMode ? mrp : ptr) * qty * unitsPerBox;
  const estProfit = isMrpMode || ptr <= 0 ? 0 : Math.max(0, (mrp - ptr) * qty * unitsPerBox);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      {/* Top Bar */}
      <View
        style={[
          styles.topBar,
          { backgroundColor: colors.primaryNavy, paddingTop: Math.max(insets.top, 10) + 10, overflow: 'hidden' },
        ]}
      >
        <NavyWaveHeader compact />
        <TouchableOpacity
          onPress={() => {
            triggerLightHaptic();
            router.back();
          }}
          style={styles.backBtn}
        >
          <ArrowLeft color="#FFFFFF" size={20} />
        </TouchableOpacity>
        <Text allowFontScaling={false} style={styles.topTitle} numberOfLines={1}>
          {product.name || t('mobile.product.detailsTitle', 'Product Details')}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <TouchableOpacity onPress={handleToggleFavorite} style={styles.backBtn}>
            <Star
              color={isStarred ? '#FDE047' : '#FFFFFF'}
              fill={isStarred ? '#FDE047' : 'transparent'}
              size={18}
            />
          </TouchableOpacity>
          <TouchableOpacity onPress={handleShare} style={styles.backBtn}>
            <Share2 color="#FFFFFF" size={18} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
        {/* Multi-Image Gallery */}
        <Surface
          elevation={1}
          style={[styles.heroImgCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          {galleryImages.length > 0 ? (
            <FlatList
              ref={galleryRef}
              data={galleryImages}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              keyExtractor={(uri, i) => `${uri}-${i}`}
              onMomentumScrollEnd={handleGalleryScroll}
              renderItem={({ item: uri }) => (
                <View style={{ width: GALLERY_WIDTH, height: 220, alignItems: 'center', justifyContent: 'center' }}>
                  <Image
                    source={{ uri }}
                    style={styles.heroImg}
                    contentFit="contain"
                    transition={200}
                  />
                </View>
              )}
            />
          ) : (
            <View style={{ height: 190, alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <View style={[styles.rxFallbackBox, { backgroundColor: colors.surfaceAlt }]}>
                <Package color={colors.teal} size={46} strokeWidth={1.5} />
              </View>
              <Text allowFontScaling={false} style={{ fontFamily: FONT_SEMIBOLD, fontSize: 12, color: colors.textMuted }}>
                {form} • {packing}
              </Text>
            </View>
          )}

          {/* Top-left Scheme / Featured badge */}
          <View style={styles.badgeOverlayRow}>
            {scheme ? (
              <View style={[styles.badgePill, { backgroundColor: colors.amber }]}>
                <Tag color="#FFFFFF" size={12} />
                <Text allowFontScaling={false} style={styles.badgeText}>
                  {scheme}
                </Text>
              </View>
            ) : product.featured ? (
              <View style={[styles.badgePill, { backgroundColor: '#D97706' }]}>
                <Sparkles color="#FFFFFF" size={12} />
                <Text allowFontScaling={false} style={styles.badgeText}>
                  Featured
                </Text>
              </View>
            ) : null}
          </View>

          {/* Top-right Stock + Photo count */}
          <View style={styles.topRightOverlays}>
            {galleryImages.length > 1 ? (
              <View style={styles.photoCountPill}>
                <Text allowFontScaling={false} style={styles.photoCountText}>
                  {activeImageIdx + 1} / {galleryImages.length}
                </Text>
              </View>
            ) : null}
            <View
              style={[
                styles.stockPill,
                { backgroundColor: inStock ? colors.successBg : colors.dangerBg },
              ]}
            >
              <Text
                allowFontScaling={false}
                style={[styles.stockText, { color: inStock ? colors.success : colors.danger }]}
              >
                {inStock
                  ? t('mobile.product.inStock', 'In Stock')
                  : t('mobile.product.outOfStock', 'Out of Stock')}
              </Text>
            </View>
          </View>
        </Surface>

        {/* Thumbnail Strip */}
        {galleryImages.length > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.thumbStrip}
          >
            {galleryImages.map((uri, idx) => {
              const active = idx === activeImageIdx;
              return (
                <TouchableOpacity
                  key={`${uri}-thumb-${idx}`}
                  onPress={() => scrollToImage(idx)}
                  style={[
                    styles.thumbBox,
                    {
                      backgroundColor: colors.surface,
                      borderColor: active ? colors.teal : colors.border,
                      borderWidth: active ? 2 : 1,
                    },
                  ]}
                >
                  <Image source={{ uri }} style={styles.thumbImg} contentFit="contain" />
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        ) : null}

        {/* Title & Top Pills */}
        <View style={styles.headerBlock}>
          {showCompany ? (
            <Text allowFontScaling={false} style={[styles.companyLabel, { color: colors.teal }]}>
              {company}
            </Text>
          ) : null}
          <Text allowFontScaling={false} style={[styles.productTitle, { color: colors.text }]}>
            {product.name}
          </Text>
          {composition ? (
            <Text allowFontScaling={false} style={[styles.compositionText, { color: colors.textMedium }]}>
              {composition}
            </Text>
          ) : null}

          <View style={styles.pillWrap}>
            {product.prescriptionRequired ? (
              <View style={[styles.metaPill, { backgroundColor: colors.dangerBg }]}>
                <Text allowFontScaling={false} style={[styles.metaPillText, { color: colors.danger }]}>
                  Rx
                </Text>
              </View>
            ) : null}
            {scheduleCategory ? (
              <View style={[styles.metaPill, { backgroundColor: colors.amberBg }]}>
                <Text allowFontScaling={false} style={[styles.metaPillText, { color: colors.amber }]}>
                  {scheduleCategory}
                </Text>
              </View>
            ) : null}
            {form ? (
              <View style={[styles.metaPill, { backgroundColor: colors.surfaceAlt }]}>
                <Text allowFontScaling={false} style={[styles.metaPillText, { color: colors.textMedium }]}>
                  {form}
                </Text>
              </View>
            ) : null}
            {strength ? (
              <View style={[styles.metaPill, { backgroundColor: colors.surfaceAlt }]}>
                <Text allowFontScaling={false} style={[styles.metaPillText, { color: colors.textMedium }]}>
                  {strength}
                </Text>
              </View>
            ) : null}
            {therapeuticCategory ? (
              <View style={[styles.metaPill, { backgroundColor: colors.badgeTealBg }]}>
                <Text allowFontScaling={false} style={[styles.metaPillText, { color: colors.teal }]}>
                  {therapeuticCategory}
                </Text>
              </View>
            ) : null}
            {product.sku ? (
              <View style={[styles.metaPill, { backgroundColor: colors.surfaceAlt }]}>
                <Text allowFontScaling={false} style={[styles.metaPillText, { color: colors.textMuted }]}>
                  SKU: {product.sku}
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        {/* 2x2 Trust Strip */}
        <View style={styles.trustGrid}>
          {[
            { icon: ShieldCheck, text: t('mobile.product.genuineBatch', '100% Genuine Batch') },
            { icon: Truck, text: t('mobile.product.promptDispatch', 'Prompt Dispatch') },
            { icon: FileText, text: t('mobile.product.gstInvoice', 'GST Tax Invoice') },
            { icon: CheckCircle2, text: qualitySpecs },
          ].map((item, idx) => {
            const IconComp = item.icon;
            return (
              <View
                key={idx}
                style={[styles.trustItem, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <IconComp color={colors.teal} size={14} />
                <Text allowFontScaling={false} style={[styles.trustText, { color: colors.textMedium }]} numberOfLines={1}>
                  {item.text}
                </Text>
              </View>
            );
          })}
        </View>

        {/* Pricing + Bulk Quick-Add Card */}
        <Surface
          elevation={1}
          style={[styles.pricingCard, { backgroundColor: colors.card, borderColor: colors.border }]}
        >
          {isApprovedChemist ? (
            <>
              <View style={styles.pricingGrid}>
                <View style={styles.pricingCell}>
                  <Text allowFontScaling={false} style={[styles.cellLabel, { color: colors.textMuted }]}>
                    {t('mobile.product.ptrLabel', 'Wholesale PTR')}
                  </Text>
                  <Text allowFontScaling={false} style={[styles.cellValuePrimary, { color: (isMrpMode ? mrp : ptr) > 0 ? colors.teal : colors.textMuted }]}>
                    {isMrpMode
                      ? (mrp > 0 ? formatCurrency(mrp, language) : 'Quote / N/A')
                      : (ptr > 0 ? formatCurrency(ptr, language) : 'Quote / Price Unavailable')}
                  </Text>
                </View>
                <View style={styles.pricingCell}>
                  <Text allowFontScaling={false} style={[styles.cellLabel, { color: colors.textMuted }]}>
                    MRP
                  </Text>
                  <Text allowFontScaling={false} style={[styles.cellValueStrike, { color: colors.textMuted }]}>
                    {formatCurrency(mrp, language)}
                  </Text>
                </View>
                <View style={styles.pricingCell}>
                  <Text allowFontScaling={false} style={[styles.cellLabel, { color: colors.textMuted }]}>
                    {t('mobile.product.marginGst', 'Margin / GST')}
                  </Text>
                  <Text allowFontScaling={false} style={[styles.cellValue, { color: colors.success }]}>
                    {margin}% • {gstRate}% GST
                  </Text>
                </View>
              </View>

              {/* Live Order Calculation + Bulk Chips */}
              <View style={[styles.liveCalcRow, { borderTopColor: colors.border }]}>
                <View>
                  <Text allowFontScaling={false} style={[styles.cellLabel, { color: colors.textMuted }]}>
                    {t('mobile.product.orderTotal', 'Order Total')} ({qty} Box)
                  </Text>
                  <Text allowFontScaling={false} style={[styles.liveTotalVal, { color: colors.text }]}>
                    {formatCurrency(totalPtr, language)}
                  </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text allowFontScaling={false} style={[styles.cellLabel, { color: colors.textMuted }]}>
                    {t('mobile.product.estProfit', 'Est. Chemist Profit')}
                  </Text>
                  <Text allowFontScaling={false} style={[styles.liveProfitVal, { color: colors.success }]}>
                    +{formatCurrency(estProfit, language)}
                  </Text>
                </View>
              </View>

              <View style={styles.bulkRow}>
                {BULK_CHIPS.map((add) => {
                  const hasStockCap = stockCap !== null && stockCap > 0;
                  return (
                    <TouchableOpacity
                      key={add}
                      disabled={!inStock}
                      onPress={() => {
                        triggerSelectionHaptic();
                        setQty((q) => {
                          const base = Math.max(1, Number(q) || 1);
                          const next = base + add;
                          if (hasStockCap && stockCap !== null && next > stockCap) {
                            triggerWarningHaptic();
                            Toast.show({
                              type: 'info',
                              text1: 'Stock limit reached',
                              text2: `Only ${stockCap} box${stockCap === 1 ? '' : 'es'} in stock — max available added.`,
                              visibilityTime: 2200,
                            });
                            return Math.max(base, stockCap);
                          }
                          return next;
                        });
                      }}
                      style={[styles.bulkChip, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, opacity: inStock ? 1 : 0.45 }]}
                    >
                      <Text allowFontScaling={false} style={[styles.bulkChipText, { color: colors.text }]}>
                        +{add}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
                {qty > 1 ? (
                  <TouchableOpacity
                    onPress={handleResetQty}
                    style={[
                      styles.bulkChip,
                      styles.resetChip,
                      { backgroundColor: colors.dangerBg, borderColor: colors.danger },
                    ]}
                  >
                    <RotateCcw color={colors.danger} size={12} />
                    <Text allowFontScaling={false} style={[styles.bulkChipText, { color: colors.danger }]}>
                      {t('mobile.common.reset', 'Reset')}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </View>

              {(() => {
                const schemeParsed = parseSchemeBonus(qty, scheme);
                if (!schemeParsed.buyReq || !schemeParsed.freeAward) return null;
                const unlocked = schemeParsed.bonusQty > 0;
                const needed = Math.max(0, schemeParsed.buyReq - qty);
                return (
                  <View
                    style={{
                      marginTop: 8,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 7,
                      paddingHorizontal: 10,
                      paddingVertical: 7,
                      borderRadius: 999,
                      borderWidth: 1,
                      backgroundColor: isDark ? 'rgba(16, 185, 129, 0.16)' : '#ECFDF5',
                      borderColor: isDark ? 'rgba(52, 211, 153, 0.35)' : '#A7F3D0',
                    }}
                  >
                    <Gift color={isDark ? '#34D399' : '#059669'} size={14} />
                    <Text
                      allowFontScaling={false}
                      style={{
                        flex: 1,
                        fontFamily: FONT_BOLD,
                        fontSize: 11.5,
                        color: isDark ? '#6EE7B7' : '#0F766E',
                        includeFontPadding: false,
                      }}
                    >
                      {unlocked
                        ? `✓ Scheme unlocked: ${schemeParsed.bonusQty} free bonus!`
                        : `Add ${needed} more to unlock ${schemeParsed.buyReq}+${schemeParsed.freeAward} FREE!`}
                    </Text>
                  </View>
                );
              })()}
            </>
          ) : (
            <View style={{ gap: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View>
                  <Text allowFontScaling={false} style={[styles.cellLabel, { color: colors.textMuted }]}>
                    {t('mobile.product.retailMrp', 'Retail MRP')}
                  </Text>
                  <Text allowFontScaling={false} style={[styles.cellValuePrimary, { color: colors.text }]}>
                    {formatCurrency(mrp, language)}
                  </Text>
                </View>
                <Text allowFontScaling={false} style={{ fontFamily: FONT_SEMIBOLD, fontSize: 12, color: colors.textMuted }}>
                  {gstRate}% GST
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  triggerLightHaptic();
                  router.push('/(tabs)/profile');
                }}
                style={[
                  styles.protectedBanner,
                  { backgroundColor: colors.badgeTealBg, borderColor: colors.teal },
                ]}
              >
                <Lock color={colors.teal} size={16} />
                <Text allowFontScaling={false} style={[styles.protectedText, { color: colors.teal }]}>
                  {t('mobile.product.ptrProtected', 'Wholesale PTR Rate Protected — Login to View PTR')}
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </Surface>

        {/* Product Specifications Card (incl. Dynamic Admin Custom Fields) */}
        <Surface
          elevation={1}
          style={[styles.infoCard, { backgroundColor: colors.card, borderColor: colors.border }]}
        >
          <Text allowFontScaling={false} style={[styles.sectionTitle, { color: colors.text }]}>
            {t('mobile.product.specifications', 'Product Specifications')}
          </Text>
          {specRows.map((row, idx) => (
            <View
              key={`${row.label}-${idx}`}
              style={[
                styles.specRow,
                { borderBottomColor: colors.border },
                idx === specRows.length - 1 && { borderBottomWidth: 0 },
              ]}
            >
              <Text allowFontScaling={false} style={[styles.specKey, { color: colors.textMuted }]}>
                {row.label}
              </Text>
              <Text allowFontScaling={false} style={[styles.specVal, { color: colors.text }]}>
                {row.value}
              </Text>
            </View>
          ))}
        </Surface>

        {/* Clinical & Admin Sections (hidden if pending_review) */}
        {!isPendingReview && description ? (
          <Surface
            elevation={1}
            style={[styles.infoCard, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <Text allowFontScaling={false} style={[styles.sectionTitle, { color: colors.text }]}>
              {t('mobile.product.descriptionTitle', 'Description & Indications')}
            </Text>
            <Text allowFontScaling={false} style={[styles.descText, { color: colors.textMedium }]}>
              {description}
            </Text>
          </Surface>
        ) : null}

        {!isPendingReview && usesList.length > 0 ? (
          <Surface
            elevation={1}
            style={[styles.infoCard, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <View style={styles.sectionHeaderRow}>
              <Text allowFontScaling={false} style={[styles.sectionTitle, { color: colors.text }]}>
                {t('mobile.product.medicalUses', 'Medical Uses & Therapeutic Profile')}
              </Text>
              {therapeuticCategory ? (
                <View style={[styles.metaPill, { backgroundColor: colors.badgeTealBg }]}>
                  <Text allowFontScaling={false} style={[styles.metaPillText, { color: colors.teal }]}>
                    {therapeuticCategory}
                  </Text>
                </View>
              ) : null}
            </View>
            <View style={styles.bulletList}>
              {usesList.map((u, i) => (
                <View key={i} style={styles.bulletRow}>
                  <View style={[styles.bulletDot, { backgroundColor: colors.teal }]} />
                  <Text allowFontScaling={false} style={[styles.bulletText, { color: colors.textMedium }]}>
                    {u}
                  </Text>
                </View>
              ))}
            </View>
          </Surface>
        ) : null}

        {!isPendingReview && keyFeaturesList.length > 0 ? (
          <Surface
            elevation={1}
            style={[styles.infoCard, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <Text allowFontScaling={false} style={[styles.sectionTitle, { color: colors.text }]}>
              {t('mobile.product.keyFeatures', 'Key Features')}
            </Text>
            <View style={styles.featureGrid}>
              {keyFeaturesList.map((feat, i) => (
                <View
                  key={i}
                  style={[styles.featureItem, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
                >
                  <CheckCircle2 color={colors.success} size={15} />
                  <Text allowFontScaling={false} style={[styles.featureText, { color: colors.text }]}>
                    {feat}
                  </Text>
                </View>
              ))}
            </View>
          </Surface>
        ) : null}

        {!isPendingReview && verifiedVariants.length > 0 ? (
          <Surface
            elevation={1}
            style={[styles.infoCard, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 }}>
              <Layers color={colors.teal} size={16} />
              <Text allowFontScaling={false} style={[styles.sectionTitle, { color: colors.text, marginBottom: 0 }]}>
                {t('mobile.product.variants', 'Verified Available Variants')}
              </Text>
            </View>
            <View style={styles.variantWrap}>
              {verifiedVariants.map((v, idx) => {
                const label =
                  v.label ||
                  [v.strength, v.dosageForm, v.packSize].filter(Boolean).join(' • ') ||
                  'Variant';
                const linkedId = v.linkedProductId;
                return linkedId ? (
                  <TouchableOpacity
                    key={idx}
                    onPress={() => {
                      triggerLightHaptic();
                      router.push(`/product/${linkedId}`);
                    }}
                    style={[
                      styles.variantChip,
                      { backgroundColor: colors.badgeTealBg, borderColor: colors.teal },
                    ]}
                  >
                    <Text allowFontScaling={false} style={[styles.variantChipText, { color: colors.teal }]}>
                      {label} →
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <View
                    key={idx}
                    style={[
                      styles.variantChip,
                      { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                    ]}
                  >
                    <Text allowFontScaling={false} style={[styles.variantChipText, { color: colors.textMedium }]}>
                      {label}
                    </Text>
                  </View>
                );
              })}
            </View>
          </Surface>
        ) : null}

        {!isPendingReview && (storageText || packagingText) ? (
          <Surface
            elevation={1}
            style={[styles.infoCard, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
              <Thermometer color={colors.teal} size={16} />
              <Text allowFontScaling={false} style={[styles.sectionTitle, { color: colors.text, marginBottom: 0 }]}>
                {t('mobile.product.storageTitle', 'Storage & Packaging')}
              </Text>
            </View>
            {storageText ? (
              <Text allowFontScaling={false} style={[styles.descText, { color: colors.textMedium }]}>
                {storageText}
              </Text>
            ) : null}
            {packagingText ? (
              <Text allowFontScaling={false} style={[styles.descText, { color: colors.textMedium, marginTop: 6 }]}>
                {packagingText}
              </Text>
            ) : null}
          </Surface>
        ) : null}

        {!isPendingReview && warningsList.length > 0 ? (
          <Surface
            elevation={1}
            style={[
              styles.infoCard,
              {
                backgroundColor: isDark ? '#251518' : '#FEF2F2',
                borderColor: isDark ? '#7F1D1D' : '#FECACA',
              },
            ]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
              <AlertTriangle color={colors.danger} size={16} />
              <Text allowFontScaling={false} style={[styles.sectionTitle, { color: colors.danger, marginBottom: 0 }]}>
                {t('mobile.product.warningsTitle', 'Important Precautions & Safety Warnings')}
              </Text>
            </View>
            <View style={styles.bulletList}>
              {warningsList.map((w, i) => (
                <View key={i} style={styles.bulletRow}>
                  <View style={[styles.bulletDot, { backgroundColor: colors.danger }]} />
                  <Text allowFontScaling={false} style={[styles.bulletText, { color: isDark ? '#FECACA' : '#7F1D1D' }]}>
                    {w}
                  </Text>
                </View>
              ))}
            </View>
            <Text allowFontScaling={false} style={[styles.disclaimerText, { color: isDark ? '#FCA5A5' : '#991B1B' }]}>
              {t(
                'mobile.product.disclaimer',
                'Medical Disclaimer: Information is for licensed pharmacies & healthcare professionals. Verify batch & prescription requirements before dispensing.'
              )}
            </Text>
          </Surface>
        ) : null}

        {/* Related Medicines */}
        {related.length > 0 ? (
          <View style={styles.relatedSection}>
            <Text allowFontScaling={false} style={[styles.relatedHeading, { color: colors.text }]}>
              {t('mobile.product.relatedMedicines', 'Related Medicines')}
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 10, paddingVertical: 4 }}
            >
              {related.map((rel, idx) => (
                <ProProductCard key={String(rel._id || idx)} item={rel} width={196} />
              ))}
            </ScrollView>
          </View>
        ) : null}
      </ScrollView>

      {/* Floating Toast Pill above bottom bar */}
      {toastVisible ? (
        <Animated.View
          entering={FadeInUp.duration(220)}
          exiting={FadeOutDown.duration(180)}
          style={[styles.toastPill, { bottom: Math.max(insets.bottom, 12) + 66 }]}
        >
          <View style={styles.toastLeft}>
            <CheckCircle2 color="#FFFFFF" size={17} />
            <Text allowFontScaling={false} style={styles.toastText} numberOfLines={1}>
              {t('mobile.product.addedToast', 'Added')} {lastAddedQty} {lastAddedQty === 1 ? 'box' : 'boxes'} to Order
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => {
              triggerLightHaptic();
              setToastVisible(false);
              router.push('/cart');
            }}
            style={styles.toastActionBtn}
          >
            <Text allowFontScaling={false} style={styles.toastActionText}>
              {t('mobile.cart.viewCart', 'View Cart')} →
            </Text>
          </TouchableOpacity>
        </Animated.View>
      ) : null}

      {/* Bottom Sticky Action Bar */}
      <View
        style={[
          styles.bottomBar,
          {
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
            paddingBottom: Math.max(insets.bottom, 12),
          },
        ]}
      >
        {isApprovedChemist ? (
          <>
            <View style={[styles.stepper, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
              <TouchableOpacity
                onPress={() => {
                  triggerLightHaptic();
                  setQty((q) => Math.max(1, q - 1));
                }}
                style={styles.stepBtn}
              >
                <Minus color={colors.text} size={16} />
              </TouchableOpacity>
              <Text allowFontScaling={false} style={[styles.stepQty, { color: colors.text }]}>
                {qty}
              </Text>
              <TouchableOpacity
                disabled={!inStock}
                onPress={() => {
                  if (stockCap !== null && qty >= stockCap) {
                    triggerWarningHaptic();
                    Toast.show({
                      type: 'info',
                      text1: 'Stock limit reached',
                      text2: `Only ${stockCap} box${stockCap === 1 ? '' : 'es'} in stock — max available added.`,
                      visibilityTime: 2200,
                    });
                    setQty(Math.max(1, stockCap));
                    return;
                  }
                  triggerLightHaptic();
                  setQty((q) => q + 1);
                }}
                style={[styles.stepBtn, { opacity: inStock ? 1 : 0.4 }]}
              >
                <Plus color={colors.text} size={16} />
              </TouchableOpacity>
            </View>

            {qty > 1 ? (
              <TouchableOpacity
                onPress={handleResetQty}
                style={[styles.resetIconBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
                accessibilityLabel="Reset quantity to 1"
              >
                <RotateCcw color={colors.textMuted} size={16} />
              </TouchableOpacity>
            ) : null}

            <Animated.View style={[{ flex: 1, minWidth: 0 }, addAnimStyle]}>
              <TouchableOpacity
                activeOpacity={0.85}
                disabled={!canAddToCart}
                onPress={handleAdd}
                style={[
                  styles.addBtn,
                  {
                    backgroundColor: !canAddToCart
                      ? colors.border
                      : justAdded
                      ? '#059669'
                      : colors.teal,
                    opacity: canAddToCart ? 1 : 0.72,
                  },
                ]}
              >
                {justAdded ? (
                  <CheckCircle2 color="#FFFFFF" size={17} />
                ) : (
                  <ShoppingBag color="#FFFFFF" size={17} />
                )}
                <Text
                  allowFontScaling={false}
                  adjustsFontSizeToFit
                  minimumFontScale={0.76}
                  style={[styles.addBtnText, { flexShrink: 1 }]}
                  numberOfLines={1}
                >
                  {!inStock
                    ? t('mobile.product.outOfStock', 'Out of Stock')
                    : !hasOrderPrice
                    ? 'Price Unavailable'
                    : justAdded
                    ? `${t('mobile.product.added', 'Added')} ✓`
                    : `${t('mobile.product.addToCart', 'Add')} • ${formatCurrency(totalPtr, language)}`}
                </Text>
              </TouchableOpacity>
            </Animated.View>

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={handleWhatsApp}
              style={styles.waBottomBtn}
            >
              <MessageCircle color="#FFFFFF" size={18} />
            </TouchableOpacity>
          </>
        ) : (
          <>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => {
                triggerLightHaptic();
                router.push('/(tabs)/profile');
              }}
              style={[styles.addBtn, { backgroundColor: colors.btnPrimary }]}
            >
              <Lock color="#2DD4BF" size={16} />
              <Text
                allowFontScaling={false}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                style={[styles.addBtnText, { flexShrink: 1 }]}
                numberOfLines={1}
              >
                {t('mobile.product.loginToOrder', 'Login for PTR & Order')}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={handleWhatsApp}
              style={styles.waBottomBtn}
            >
              <MessageCircle color="#FFFFFF" size={18} />
            </TouchableOpacity>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  centerScreen: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  errorText: { fontFamily: FONT_SEMIBOLD, fontSize: 15, textAlign: 'center' },
  retryBtn: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10 },
  retryBtnText: { color: '#FFFFFF', fontFamily: FONT_BOLD, fontSize: 13 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 14,
    gap: 10,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: {
    flex: 1,
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 16,
    textAlign: 'center',
    includeFontPadding: false,
  },
  scrollBody: {
    padding: 14,
    paddingBottom: 16,
    gap: 14,
  },
  heroImgCard: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  heroImg: {
    width: '92%',
    height: 200,
  },
  rxFallbackBox: {
    width: 84,
    height: 84,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeOverlayRow: {
    position: 'absolute',
    top: 12,
    left: 12,
  },
  topRightOverlays: {
    position: 'absolute',
    top: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  photoCountPill: {
    backgroundColor: 'rgba(15,23,42,0.72)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  photoCountText: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 10,
    includeFontPadding: false,
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  badgeText: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 11,
    includeFontPadding: false,
  },
  stockPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  stockText: {
    fontFamily: FONT_BOLD,
    fontSize: 11,
    includeFontPadding: false,
  },
  thumbStrip: {
    gap: 8,
    paddingVertical: 2,
  },
  thumbBox: {
    width: 64,
    height: 64,
    borderRadius: 10,
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbImg: {
    width: '100%',
    height: '100%',
  },
  headerBlock: { gap: 4 },
  companyLabel: {
    fontFamily: FONT_BOLD,
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    includeFontPadding: false,
  },
  productTitle: {
    fontFamily: FONT_BOLD,
    fontSize: 20,
    lineHeight: 26,
    includeFontPadding: false,
  },
  compositionText: {
    fontFamily: FONT_REGULAR,
    fontSize: 13,
    lineHeight: 19,
  },
  pillWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  metaPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 7,
  },
  metaPillText: {
    fontFamily: FONT_SEMIBOLD,
    fontSize: 11,
    includeFontPadding: false,
  },
  trustGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  trustItem: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  trustText: {
    flex: 1,
    fontFamily: FONT_SEMIBOLD,
    fontSize: 11,
    includeFontPadding: false,
  },
  pricingCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  pricingGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  pricingCell: { flex: 1, gap: 4 },
  cellLabel: { fontFamily: FONT_REGULAR, fontSize: 11, includeFontPadding: false },
  cellValuePrimary: { fontFamily: FONT_BOLD, fontSize: 18, includeFontPadding: false },
  cellValueStrike: {
    fontFamily: FONT_SEMIBOLD,
    fontSize: 14,
    textDecorationLine: 'line-through',
    includeFontPadding: false,
  },
  cellValue: { fontFamily: FONT_BOLD, fontSize: 13, includeFontPadding: false },
  liveCalcRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  liveTotalVal: { fontFamily: FONT_BOLD, fontSize: 16, includeFontPadding: false },
  liveProfitVal: { fontFamily: FONT_BOLD, fontSize: 15, includeFontPadding: false },
  bulkRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  bulkChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
  bulkChipText: { fontFamily: FONT_BOLD, fontSize: 12, includeFontPadding: false },
  protectedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  protectedText: { fontFamily: FONT_BOLD, fontSize: 12, includeFontPadding: false },
  infoCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  sectionTitle: { fontFamily: FONT_BOLD, fontSize: 14, marginBottom: 8, includeFontPadding: false },
  specRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingVertical: 9,
    borderBottomWidth: 1,
    gap: 12,
  },
  specKey: { fontFamily: FONT_REGULAR, fontSize: 12, width: '38%' },
  specVal: { fontFamily: FONT_SEMIBOLD, fontSize: 13, flex: 1, textAlign: 'right' },
  descText: { fontFamily: FONT_REGULAR, fontSize: 13, lineHeight: 20 },
  bulletList: { gap: 7 },
  bulletRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  bulletDot: { width: 6, height: 6, borderRadius: 3, marginTop: 7 },
  bulletText: { flex: 1, fontFamily: FONT_REGULAR, fontSize: 13, lineHeight: 19 },
  featureGrid: { gap: 8 },
  featureItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  featureText: { flex: 1, fontFamily: FONT_SEMIBOLD, fontSize: 12, lineHeight: 18 },
  variantWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  variantChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
  },
  variantChipText: { fontFamily: FONT_SEMIBOLD, fontSize: 12, includeFontPadding: false },
  disclaimerText: {
    fontFamily: FONT_REGULAR,
    fontSize: 11,
    lineHeight: 16,
    marginTop: 10,
    opacity: 0.9,
  },
  relatedSection: { gap: 8, marginTop: 4 },
  relatedHeading: { fontFamily: FONT_BOLD, fontSize: 16, includeFontPadding: false },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  resetChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  resetIconBtn: {
    width: 38,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toastPill: {
    position: 'absolute',
    left: 14,
    right: 14,
    backgroundColor: '#0F766E',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
  },
  toastLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  toastText: {
    flex: 1,
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 12.5,
    includeFontPadding: false,
  },
  toastActionBtn: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    flexShrink: 0,
  },
  toastActionText: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 11.5,
    includeFontPadding: false,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    height: 46,
    paddingHorizontal: 4,
  },
  stepBtn: {
    width: 34,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepQty: {
    fontFamily: FONT_BOLD,
    fontSize: 15,
    minWidth: 26,
    textAlign: 'center',
    includeFontPadding: false,
  },
  addBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 12,
  },
  addBtnText: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 13,
    includeFontPadding: false,
  },
  waBottomBtn: {
    width: 46,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#0F766E',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
