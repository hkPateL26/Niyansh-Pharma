import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Linking } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import {
  Package,
  Lock,
  Plus,
  Minus,
  Tag,
  ShieldCheck,
  Pill,
  Syringe,
  Droplets,
  Activity,
  MessageCircle,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react-native';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { useCartStore } from '../store/useCartStore';
import { resolveMediaUrl } from '../api/client';
import { formatCurrency } from '../shared/formatters';
import {
  cleanPharmaText,
  getEffectiveMrp,
  getEffectivePtr,
  getMarginPercent,
  getStockBoxCount,
  isNewProduct,
  ProductLike,
} from '../shared/pricing';
import { AnimatedPressCard } from './AnimatedPrimitives';
import { triggerLightHaptic, triggerSuccessHaptic, triggerWarningHaptic } from '../utils/haptics';

const FONT_REGULAR = 'PlusJakartaSans_400Regular';
const FONT_SEMIBOLD = 'PlusJakartaSans_600SemiBold';
const FONT_BOLD = 'PlusJakartaSans_700Bold';

interface ProProductCardProps {
  item: ProductLike;
  width?: number | string;
  variant?: 'grid' | 'list';
}

function getFormIcon(form: string, color: string) {
  const f = (form || '').toLowerCase();
  if (f.includes('inject')) return <Syringe size={22} color={color} />;
  if (f.includes('drop') || f.includes('syrup') || f.includes('liquid') || f.includes('susp')) {
    return <Droplets size={22} color={color} />;
  }
  if (f.includes('cream') || f.includes('gel') || f.includes('ointment')) {
    return <Activity size={22} color={color} />;
  }
  if (f.includes('surgic') || f.includes('powder')) {
    return <Package size={22} color={color} />;
  }
  return <Pill size={22} color={color} />;
}

export function ProProductCard({ item, width, variant = 'grid' }: ProProductCardProps) {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const { language, t } = useLanguage();
  const { user, isAuthenticated } = useAuth();
  const [imgError, setImgError] = useState(false);
  const [justAdded, setJustAdded] = useState(false);
  const actionScale = useSharedValue(1);

  const actionAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: actionScale.value }],
  }));

  useEffect(() => {
    if (!justAdded) return;
    const timer = setTimeout(() => setJustAdded(false), 650);
    return () => clearTimeout(timer);
  }, [justAdded]);

  const cartItem = useCartStore((s) => s.items.find((i) => i.product?._id === item._id));
  const addToCart = useCartStore((s) => s.addToCart);
  const updateQuantity = useCartStore((s) => s.updateQuantity);

  const isApprovedChemist = Boolean(
    isAuthenticated &&
      (user?.role === 'admin' ||
        user?.role === 'superadmin' ||
        user?.isApproved === true ||
        user?.status === 'approved')
  );
  const showPtr = isApprovedChemist && item.ptrVisible !== false;
  const isRestrictedPtr = isApprovedChemist && item.ptrVisible === false;
  const isNew = isNewProduct(item);

  const ptr = getEffectivePtr(item);
  const mrp = getEffectiveMrp(item);
  const margin = showPtr ? getMarginPercent(item) : 0;

  const rawBrand = cleanPharmaText(item.company || item.brand, '');
  const showBrandTag = Boolean(
    rawBrand && rawBrand.toLowerCase() !== (item.name || '').trim().toLowerCase()
  );
  const category = cleanPharmaText(item.category, 'Pharma');
  const form = cleanPharmaText(item.form, '');
  const packing = cleanPharmaText(item.packing || item.form, 'Standard');
  const composition = cleanPharmaText(item.composition, '');
  const scheme = cleanPharmaText(item.scheme, '');
  const sku = cleanPharmaText(item.sku, '');

  const candidateImg = cleanPharmaText(item.imageUrl, '') ||
    (Array.isArray(item.images) ? item.images.find((u) => cleanPharmaText(u, '') !== '') || '' : '');
  const imgUri =
    candidateImg &&
    candidateImg !== '/pharma-products.jpg' &&
    !candidateImg.includes('unsplash.com') &&
    !candidateImg.includes('placeholder.com')
      ? resolveMediaUrl(candidateImg)
      : '';

  const stockCap = getStockBoxCount(item);
  const inStock = item.inStock !== false && (stockCap === null || stockCap > 0);
  const qty = cartItem?.quantity || 0;

  const handleWhatsAppOrder = () => {
    triggerLightHaptic();
    const priceText = showPtr
      ? ptr > 0
        ? `*PTR (Wholesale):* ₹${ptr.toFixed(2)} / unit`
        : `*PTR (Wholesale):* Quote on Request`
      : mrp > 0
        ? `*MRP:* ₹${mrp.toFixed(2)} / unit\n*Note:* Please share wholesale PTR quote`
        : `*Note:* Please share wholesale PTR quote`;

    const greeting =
      language === 'gu'
        ? `નમસ્તે નિયાંશ ફાર્મા, મારે આ પ્રોડક્ટ માટે પૂછપરછ / ઓર્ડર કરવો છે:`
        : language === 'hi'
          ? `नमस्ते नियांश फार्मा, मुझे इस उत्पाद के लिए पूछताछ / ऑर्डर करना है:`
          : `Hello Niyansh Pharma, I would like to enquire about wholesale booking for:`;

    const msg = `${greeting}\n\n*Product Name:* ${item.name || ''}\n*Company:* ${rawBrand || 'Niyansh Pharma'}\n*Packing:* ${packing}\n*Composition:* ${composition || 'N/A'}\n${priceText}\n*SKU:* ${sku || 'N/A'}\n\nPlease confirm availability and dispatch schedule.`;
    Linking.openURL(`https://wa.me/919909923130?text=${encodeURIComponent(msg)}`).catch(() => {});
  };

  const handleAddPress = () => {
    if (!inStock) {
      triggerWarningHaptic();
      return;
    }
    if (!isApprovedChemist) {
      triggerLightHaptic();
      router.push('/(tabs)/profile');
      return;
    }
    triggerSuccessHaptic();
    actionScale.value = withSequence(
      withTiming(0.96, { duration: 60 }),
      withTiming(1, { duration: 110 })
    );
    setJustAdded(true);
    addToCart(item, 1, true);
  };

  const isList = variant === 'list';

  return (
    <AnimatedPressCard
      onPress={() => {
        if (item._id) router.push(`/product/${item._id}`);
      }}
      style={[
        styles.card,
        width ? { width: width as number } : { flex: 1 },
        !isList && styles.gridCardHeight,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
        },
      ]}
    >
      {/* Image Stage */}
      <View
        style={[
          styles.imgBox,
          isList && { height: 130 },
          { backgroundColor: isDark ? '#13233b' : '#F8FAFC' },
        ]}
      >
        {imgUri && !imgError ? (
          <Image
            source={{ uri: imgUri }}
            style={styles.img}
            contentFit="contain"
            transition={150}
            onError={() => setImgError(true)}
          />
        ) : (
          <View style={styles.rxPlaceholder}>
            <View style={[styles.rxIconCircle, { backgroundColor: colors.badgeTealBg }]}>
              {getFormIcon(form, colors.teal)}
            </View>
            <Text allowFontScaling={false} style={[styles.rxSubText, { color: colors.textMuted }]} numberOfLines={1}>
              {packing}
            </Text>
            <Text allowFontScaling={false} style={[styles.rxWatermark, { color: colors.textMuted }]}>
              Rx
            </Text>
          </View>
        )}

        {/* Top-Left Brand Badge */}
        {showBrandTag && (
          <View
            style={[
              styles.topBrandBadge,
              {
                backgroundColor: isDark ? 'rgba(12, 23, 39, 0.92)' : 'rgba(255, 255, 255, 0.96)',
                borderColor: colors.border,
              },
            ]}
          >
            <Text allowFontScaling={false} style={[styles.topBrandText, { color: colors.text }]} numberOfLines={1}>
              {rawBrand}
            </Text>
          </View>
        )}

        {/* Top-Right NEW Badge for recently added formulations */}
        {isNew && (
          <View
            style={[
              styles.topNewBadge,
              {
                backgroundColor: isDark ? '#0D9488' : '#059669',
              },
            ]}
          >
            <Text allowFontScaling={false} style={styles.topNewBadgeText}>
              NEW
            </Text>
          </View>
        )}

        {/* Bottom-Right Priority Badge: Scheme > Featured > WHO-GMP */}
        <View style={styles.bottomRightBadgeWrap}>
          {scheme ? (
            <View
              style={[
                styles.cornerBadge,
                {
                  backgroundColor: isDark ? 'rgba(234, 88, 12, 0.22)' : '#FFF7ED',
                  borderColor: isDark ? 'rgba(251, 146, 60, 0.45)' : '#FED7AA',
                },
              ]}
            >
              <Tag color={isDark ? '#FDBA74' : '#EA580C'} size={9} />
              <Text allowFontScaling={false} style={[styles.cornerBadgeText, { color: isDark ? '#FDBA74' : '#EA580C' }]} numberOfLines={1}>
                {scheme}
              </Text>
            </View>
          ) : item.featured ? (
            <View
              style={[
                styles.cornerBadge,
                {
                  backgroundColor: isDark ? colors.amberBg : '#FEF3C7',
                  borderColor: isDark ? 'rgba(245, 158, 11, 0.45)' : '#FDE68A',
                },
              ]}
            >
              <Text allowFontScaling={false} style={[styles.cornerBadgeText, { color: isDark ? '#FCD34D' : '#B45309' }]} numberOfLines={1}>
                ★ Featured
              </Text>
            </View>
          ) : (
            <View
              style={[
                styles.cornerBadge,
                {
                  backgroundColor: isDark ? colors.successBg : '#ECFDF5',
                  borderColor: isDark ? 'rgba(52, 211, 153, 0.4)' : '#A7F3D0',
                },
              ]}
            >
              <ShieldCheck color={isDark ? '#6EE7B7' : '#059669'} size={9} />
              <Text allowFontScaling={false} style={[styles.cornerBadgeText, { color: isDark ? '#6EE7B7' : '#059669' }]} numberOfLines={1}>
                WHO-GMP
              </Text>
            </View>
          )}
        </View>
      </View>

      {/* Card Body */}
      <View style={[styles.body, { borderTopColor: colors.borderSubtle }]}>
        {/* Category + Rx + SKU Row */}
        <View style={styles.metaHeaderRow}>
          <Text allowFontScaling={false} style={[styles.categoryText, { color: colors.textMuted }]} numberOfLines={1}>
            {category}
          </Text>
          <View style={styles.metaRight}>
            {item.prescriptionRequired && (
              <View
                style={[
                  styles.rxPill,
                  {
                    backgroundColor: isDark ? colors.dangerBg : '#FEF2F2',
                    borderColor: isDark ? 'rgba(248,113,113,0.45)' : '#FECACA',
                  },
                ]}
              >
                <Text allowFontScaling={false} style={[styles.rxPillText, { color: isDark ? '#FCA5A5' : '#DC2626' }]}>Rx</Text>
              </View>
            )}
            {Boolean(sku) && (
              <Text allowFontScaling={false} style={[styles.skuText, { color: colors.textMuted }]} numberOfLines={1}>
                {sku}
              </Text>
            )}
          </View>
        </View>

        {/* Product Title */}
        <Text allowFontScaling={false} style={[styles.titleText, { color: colors.text }]} numberOfLines={2}>
          {item.name || 'Pharma Formulation'}
        </Text>

        {/* Packing & Form */}
        <Text allowFontScaling={false} style={[styles.packingText, { color: colors.textMedium }]} numberOfLines={1}>
          {t('mobile.product.packing', 'Packing')}: {packing}
          {form ? ` • ${form}` : ''}
        </Text>

        {/* Composition Snippet (reserve uniform 2-line slot in grid mode) */}
        {isList ? (
          Boolean(composition) && (
            <Text allowFontScaling={false} style={[styles.compText, { color: colors.textMuted }]} numberOfLines={2}>
              Comp: {composition}
            </Text>
          )
        ) : (
          <Text allowFontScaling={false} style={[styles.compText, styles.compSlot, { color: colors.textMuted }]} numberOfLines={2}>
            {composition ? `Comp: ${composition}` : ' '}
          </Text>
        )}

        {/* Pricing Block */}
        <View style={[styles.priceBlock, { borderTopColor: colors.borderSubtle }]}>
          {showPtr ? (
            <>
              <View style={styles.rowBetween}>
                {mrp > ptr ? (
                  <Text allowFontScaling={false} style={[styles.mrpStrike, { color: colors.textMuted }]}>
                    {t('mobile.product.mrp', 'MRP')} {formatCurrency(mrp, language)}
                  </Text>
                ) : (
                  <View />
                )}
                {margin > 0 && (
                  <View style={[styles.marginBadge, { backgroundColor: colors.successBg }]}>
                    <Text allowFontScaling={false} style={[styles.marginText, { color: colors.success }]}>
                      {margin}% {t('mobile.product.margin', 'MARGIN')}
                    </Text>
                  </View>
                )}
              </View>
              <View style={styles.rowBetween}>
                <Text allowFontScaling={false} style={[styles.ptrValue, { color: ptr > 0 ? colors.teal : colors.textMuted }]} numberOfLines={1}>
                  {item.ptrVisible === false
                    ? `${t('mobile.product.mrp', 'MRP')}: ${mrp > 0 ? formatCurrency(mrp, language) : 'Quote / N/A'}`
                    : `${t('mobile.product.ptr', 'PTR')}: ${ptr > 0 ? formatCurrency(ptr, language) : 'Price N/A'}`}
                </Text>
                <View style={styles.stockInline}>
                  {inStock ? <CheckCircle2 color="#059669" size={11} /> : <AlertTriangle color="#EF4444" size={11} />}
                  <Text allowFontScaling={false} style={[styles.stockInlineText, { color: inStock ? '#059669' : '#EF4444' }]}>
                    {inStock ? t('mobile.product.inStock', 'In Stock') : t('mobile.product.outOfStock', 'Out')}
                  </Text>
                </View>
              </View>
            </>
          ) : isRestrictedPtr ? (
            <>
              <View style={styles.rowBetween}>
                <Text allowFontScaling={false} style={[styles.ptrValue, { color: colors.text }]} numberOfLines={1}>
                  {t('mobile.product.mrp', 'MRP')}: {mrp > 0 ? formatCurrency(mrp, language) : 'Quote / N/A'}
                </Text>
                <View style={styles.stockInline}>
                  {inStock ? <CheckCircle2 color="#059669" size={11} /> : <AlertTriangle color="#EF4444" size={11} />}
                  <Text allowFontScaling={false} style={[styles.stockInlineText, { color: inStock ? '#059669' : '#EF4444' }]}>
                    {inStock ? t('mobile.product.inStock', 'In Stock') : t('mobile.product.outOfStock', 'Out')}
                  </Text>
                </View>
              </View>
              <View style={[styles.loginDashedPill, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                <Text allowFontScaling={false} style={[styles.loginDashedText, { color: colors.textMuted }]} numberOfLines={1}>
                  Rate on Request • MRP Billing
                </Text>
              </View>
            </>
          ) : (
            <>
              <View style={styles.rowBetween}>
                <Text allowFontScaling={false} style={[styles.ptrValue, { color: colors.text }]} numberOfLines={1}>
                  {t('mobile.product.mrp', 'MRP')}: {formatCurrency(mrp, language)}
                </Text>
                <View style={styles.stockInline}>
                  {inStock ? <CheckCircle2 color="#059669" size={11} /> : <AlertTriangle color="#EF4444" size={11} />}
                  <Text allowFontScaling={false} style={[styles.stockInlineText, { color: inStock ? '#059669' : '#EF4444' }]}>
                    {inStock ? t('mobile.product.inStock', 'In Stock') : t('mobile.product.outOfStock', 'Out')}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => {
                  triggerLightHaptic();
                  router.push('/(tabs)/profile');
                }}
                style={[styles.loginDashedPill, { backgroundColor: colors.badgeTealBg, borderColor: colors.teal }]}
              >
                <Lock color={colors.teal} size={10} />
                <Text allowFontScaling={false} style={[styles.loginDashedText, { color: colors.teal }]} numberOfLines={1}>
                  {t('mobile.product.loginForPtr', 'Login for PTR Rate')}
                </Text>
              </TouchableOpacity>
            </>
          )}
        </View>

        {/* Action Row: Add / Stepper + WhatsApp */}
        <View style={styles.actionsRow}>
          <Animated.View style={[{ flex: 1 }, actionAnimStyle]}>
            {isApprovedChemist && qty > 0 ? (
              <View style={[styles.stepper, { backgroundColor: justAdded ? '#059669' : colors.teal }]}>
                <TouchableOpacity
                  onPress={() => {
                    triggerLightHaptic();
                    if (item._id) updateQuantity(item._id, qty - 1);
                  }}
                  style={styles.stepTouch}
                >
                  <Minus color="#FFFFFF" size={13} strokeWidth={2.5} />
                </TouchableOpacity>
                <Text allowFontScaling={false} style={styles.stepQty}>
                  {justAdded ? `✓ ${qty}` : `${qty} ${t('mobile.order.boxes', 'Box')}`}
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    if (stockCap !== null && qty >= stockCap) {
                      triggerWarningHaptic();
                      if (item._id) updateQuantity(item._id, qty + 1);
                      return;
                    }
                    triggerLightHaptic();
                    actionScale.value = withSequence(
                      withTiming(0.96, { duration: 55 }),
                      withTiming(1, { duration: 110 })
                    );
                    if (item._id) updateQuantity(item._id, qty + 1);
                  }}
                  style={styles.stepTouch}
                >
                  <Plus color="#FFFFFF" size={13} strokeWidth={2.5} />
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                disabled={!inStock || (isApprovedChemist && item.ptrVisible !== false && ptr <= 0)}
                onPress={handleAddPress}
                style={[
                  styles.addBtn,
                  {
                    backgroundColor: !inStock || (isApprovedChemist && item.ptrVisible !== false && ptr <= 0) ? colors.border : justAdded ? '#059669' : colors.btnPrimary,
                    opacity: inStock && !(isApprovedChemist && item.ptrVisible !== false && ptr <= 0) ? 1 : 0.6,
                  },
                ]}
              >
                {justAdded ? (
                  <CheckCircle2 color="#FFFFFF" size={12} strokeWidth={2.5} />
                ) : (
                  <Plus color="#FFFFFF" size={12} strokeWidth={2.5} />
                )}
                <Text
                  allowFontScaling={false}
                  adjustsFontSizeToFit
                  minimumFontScale={0.78}
                  style={styles.addBtnText}
                  numberOfLines={1}
                >
                  {!inStock
                    ? t('mobile.product.outOfStock', 'Out')
                    : justAdded
                      ? t('mobile.product.added', 'Added')
                      : t('mobile.order.addToOrder', 'Add')}
                </Text>
              </TouchableOpacity>
            )}
          </Animated.View>

          <TouchableOpacity
            onPress={handleWhatsAppOrder}
            style={[
              styles.waBtn,
              {
                backgroundColor: isDark ? 'rgba(16,185,129,0.2)' : '#DCFCE7',
                borderColor: isDark ? 'rgba(52,211,153,0.45)' : '#86EFAC',
              },
            ]}
            accessibilityLabel="Order on WhatsApp"
          >
            <MessageCircle color={isDark ? '#6EE7B7' : '#15803D'} size={15} />
          </TouchableOpacity>
        </View>
      </View>
    </AnimatedPressCard>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  gridCardHeight: {
    height: 342,
  },
  imgBox: {
    height: 112,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
    position: 'relative',
  },
  img: {
    width: '100%',
    height: '100%',
  },
  rxPlaceholder: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  rxIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rxSubText: {
    fontFamily: FONT_SEMIBOLD,
    fontSize: 9.5,
    marginTop: 4,
  },
  rxWatermark: {
    position: 'absolute',
    bottom: 2,
    left: 4,
    fontFamily: FONT_BOLD,
    fontSize: 10,
    opacity: 0.45,
    fontStyle: 'italic',
  },
  topBrandBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    maxWidth: '64%',
    paddingHorizontal: 6,
    paddingVertical: 2.5,
    borderRadius: 6,
    borderWidth: 1,
  },
  topNewBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    paddingHorizontal: 6,
    paddingVertical: 2.5,
    borderRadius: 6,
  },
  topNewBadgeText: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 8,
    letterSpacing: 0.4,
    includeFontPadding: false,
  },
  topBrandText: {
    fontFamily: FONT_BOLD,
    fontSize: 8.5,
    includeFontPadding: false,
  },
  bottomRightBadgeWrap: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    maxWidth: '85%',
  },
  cornerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  cornerBadgeText: {
    fontFamily: FONT_BOLD,
    fontSize: 8.5,
    includeFontPadding: false,
    flexShrink: 1,
  },
  body: {
    padding: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 5,
    flex: 1,
  },
  metaHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  categoryText: {
    fontFamily: FONT_BOLD,
    fontSize: 8.5,
    textTransform: 'uppercase',
    flex: 1,
    marginRight: 6,
  },
  metaRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 0,
  },
  rxPill: {
    borderWidth: 1,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
  },
  rxPillText: {
    fontFamily: FONT_BOLD,
    fontSize: 8,
    color: '#B91C1C',
    includeFontPadding: false,
  },
  skuText: {
    fontFamily: FONT_REGULAR,
    fontSize: 8.5,
    flexShrink: 0,
  },
  titleText: {
    fontFamily: FONT_BOLD,
    fontSize: 12.5,
    lineHeight: 16.5,
    minHeight: 33,
  },
  packingText: {
    fontFamily: FONT_SEMIBOLD,
    fontSize: 10,
    includeFontPadding: false,
  },
  compText: {
    fontFamily: FONT_REGULAR,
    fontSize: 9.5,
    lineHeight: 13,
  },
  compSlot: {
    minHeight: 26,
  },
  priceBlock: {
    marginTop: 'auto',
    paddingTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 4,
  },
  rowBetween: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  ptrValue: {
    fontFamily: FONT_BOLD,
    fontSize: 12.5,
    includeFontPadding: false,
    flexShrink: 0,
  },
  mrpStrike: {
    fontFamily: FONT_REGULAR,
    fontSize: 9.5,
    textDecorationLine: 'line-through',
    includeFontPadding: false,
  },
  marginBadge: {
    paddingHorizontal: 4,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  marginText: {
    fontFamily: FONT_BOLD,
    fontSize: 8,
    includeFontPadding: false,
  },
  stockInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    flexShrink: 0,
  },
  stockInlineText: {
    fontFamily: FONT_BOLD,
    fontSize: 9,
    includeFontPadding: false,
  },
  loginDashedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  loginDashedText: {
    fontFamily: FONT_BOLD,
    fontSize: 9.5,
    includeFontPadding: false,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    height: 34,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  addBtnText: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 11,
    includeFontPadding: false,
    flexShrink: 1,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 34,
    borderRadius: 8,
    paddingHorizontal: 4,
  },
  stepTouch: {
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  stepQty: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 10.5,
    includeFontPadding: false,
  },
  waBtn: {
    width: 36,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
});
