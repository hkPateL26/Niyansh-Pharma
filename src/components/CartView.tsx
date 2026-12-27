import React, { useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import Animated, {
  Easing,
  FadeOutRight,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getTabDockTotalHeight } from '../utils/tabDock';
import { useRouter } from 'expo-router';
import { Surface } from 'react-native-paper';
import {
  ArrowLeft,
  Trash2,
  Plus,
  Minus,
  ShoppingBag,
  AlertTriangle,
  Truck,
  Gift,
  ArrowRight,
  Lock,
  CheckCircle2,
  Sparkles,
} from 'lucide-react-native';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { useCartStore } from '../store/useCartStore';
import { computeCartSummary, CartSummary, parseSchemeBonus } from '../shared/cartPricing';
import { getStockBoxCount } from '../shared/pricing';
import Toast from 'react-native-toast-message';
import { formatCurrency } from '../shared/formatters';
import { AnimatedButton } from './AnimatedPrimitives';
import { CartSkeleton } from './Skeleton';
import { NavyWaveHeader } from './NavyWaveHeader';
import { triggerLightHaptic, triggerSelectionHaptic } from '../utils/haptics';

const FONT_REGULAR = 'PlusJakartaSans_400Regular';
const FONT_SEMIBOLD = 'PlusJakartaSans_600SemiBold';
const FONT_BOLD = 'PlusJakartaSans_700Bold';

function AnimatedEmptyCart({
  onBrowse,
  t,
}: {
  onBrowse: () => void;
  t: (key: string, fallback?: string) => string;
}) {
  const { colors } = useTheme();
  const floatY = useSharedValue(0);
  const haloScale = useSharedValue(0.95);
  const haloOpacity = useSharedValue(0.35);

  useEffect(() => {
    floatY.value = withRepeat(
      withSequence(
        withTiming(-8, { duration: 1100, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: 1100, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );
    haloScale.value = withRepeat(
      withSequence(
        withTiming(1.16, { duration: 1100, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.95, { duration: 1100, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );
    haloOpacity.value = withRepeat(
      withSequence(
        withTiming(0.14, { duration: 1100, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.38, { duration: 1100, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      true
    );
  }, [floatY, haloOpacity, haloScale]);

  const iconFloatStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: floatY.value }],
  }));

  const haloStyle = useAnimatedStyle(() => ({
    transform: [{ scale: haloScale.value }],
    opacity: haloOpacity.value,
  }));

  return (
    <View style={styles.emptyWrap}>
      <View style={styles.emptyIconStage}>
        <Animated.View style={[styles.emptyHalo, { backgroundColor: colors.badgeTealBg }, haloStyle]} />
        <Animated.View style={[styles.emptyIcon, { backgroundColor: colors.badgeTealBg }, iconFloatStyle]}>
          <ShoppingBag color={colors.teal} size={36} strokeWidth={1.8} />
        </Animated.View>
      </View>

      <Text
        allowFontScaling={false}
        style={[styles.emptyTitle, { color: colors.text }]}
      >
        {t('mobile.cart.emptyTitle', 'Your Wholesale Cart is Empty')}
      </Text>

      <Text
        style={[styles.emptySub, { color: colors.textMuted }]}
      >
        {t(
          'mobile.cart.emptySub',
          'Browse the wholesale catalog or Trade Schemes to add boxes to your order.'
        )}
      </Text>

      <View>
        <AnimatedButton
          onPress={onBrowse}
          style={[styles.primaryBtn, { backgroundColor: colors.teal }]}
        >
          <Sparkles color="#FFFFFF" size={15} />
          <Text allowFontScaling={false} style={styles.primaryBtnText}>
            {t('mobile.cart.browseProducts', 'Browse Wholesale Catalog')}
          </Text>
        </AnimatedButton>
      </View>
    </View>
  );
}

function AnimatedCartLineItem({
  line,
  index,
  language,
  onUpdateQty,
  onRemove,
}: {
  line: CartSummary['lineItems'][number];
  index: number;
  language: 'en' | 'gu' | 'hi';
  onUpdateQty: (id: string, nextQty: number) => void;
  onRemove: (id: string) => void;
}) {
  const { colors, isDark } = useTheme();
  const stepperScale = useSharedValue(1);
  const priceScale = useSharedValue(1);

  const stepperAnim = useAnimatedStyle(() => ({
    transform: [{ scale: stepperScale.value }],
  }));

  const priceAnim = useAnimatedStyle(() => ({
    transform: [{ scale: priceScale.value }],
  }));

  const triggerStepPop = () => {
    stepperScale.value = withSequence(
      withTiming(0.92, { duration: 65 }),
      withSpring(1.06, { damping: 12, stiffness: 260 }),
      withSpring(1, { damping: 14, stiffness: 220 })
    );
    priceScale.value = withSequence(
      withTiming(1.08, { duration: 90 }),
      withSpring(1, { damping: 14, stiffness: 220 })
    );
  };

  return (
    <Animated.View
      exiting={FadeOutRight.duration(160)}
      layout={LinearTransition.duration(180)}
    >
      <Surface
        elevation={1}
        style={[styles.lineCard, { backgroundColor: colors.card, borderColor: colors.border }]}
      >
        <View style={styles.lineTop}>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text allowFontScaling={false} style={[styles.lineCompany, { color: colors.teal }]}>
              {line.company} • {line.packing}
            </Text>
            <Text style={[styles.lineName, { color: colors.text }]} numberOfLines={2}>
              {line.productName}
            </Text>
            <Text allowFontScaling={false} style={[styles.lineMeta, { color: line.unitPrice > 0 ? colors.textMuted : colors.danger }]}>
              {line.unitPrice > 0
                ? `${line.boxes} Box (${line.totalUnits} units) × ${formatCurrency(line.unitPrice, language)} • GST ${line.gstRate}%`
                : 'Quote / Price Unavailable — remove item'}
            </Text>
            {(() => {
              const parsed = parseSchemeBonus(line.boxes, line.scheme);
              if (!parsed.buyReq || !parsed.freeAward) {
                return line.bonusUnits > 0 ? (
                  <View style={[styles.bonusBadge, { backgroundColor: colors.amberBg }]}>
                    <Gift color={colors.amber} size={11} />
                    <Text allowFontScaling={false} style={[styles.bonusText, { color: colors.amber }]}>
                      +{line.bonusUnits} Free Units ({line.scheme})
                    </Text>
                  </View>
                ) : null;
              }
              const unlocked = parsed.bonusQty > 0;
              const needed = Math.max(0, parsed.buyReq - line.boxes);
              return (
                <View
                  style={[
                    styles.schemeNudgePill,
                    {
                      backgroundColor: isDark ? 'rgba(16, 185, 129, 0.16)' : '#ECFDF5',
                      borderColor: isDark ? 'rgba(52, 211, 153, 0.35)' : '#A7F3D0',
                    },
                  ]}
                >
                  <Gift color={isDark ? '#34D399' : '#059669'} size={11} />
                  <Text
                    allowFontScaling={false}
                    style={[
                      styles.schemeNudgeText,
                      { color: isDark ? '#6EE7B7' : '#0F766E' },
                    ]}
                  >
                    {unlocked
                      ? `✓ Scheme unlocked: ${parsed.bonusQty} free bonus!`
                      : `Add ${needed} more to unlock ${parsed.buyReq}+${parsed.freeAward} FREE!`}
                  </Text>
                </View>
              );
            })()}
          </View>

          <TouchableOpacity
            onPress={() => {
              triggerLightHaptic();
              if (line.product) onRemove(line.product);
            }}
            style={styles.removeBtn}
          >
            <Trash2 color={colors.danger} size={16} />
          </TouchableOpacity>
        </View>

        <View style={styles.lineBottom}>
          <Animated.View
            style={[
              styles.stepper,
              { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
              stepperAnim,
            ]}
          >
            <TouchableOpacity
              onPress={() => {
                triggerSelectionHaptic();
                triggerStepPop();
                if (line.product) onUpdateQty(line.product, line.boxes - 1);
              }}
              style={styles.stepBtn}
            >
              <Minus color={colors.text} size={14} />
            </TouchableOpacity>
            <Text allowFontScaling={false} style={[styles.stepQty, { color: colors.text }]}>
              {line.boxes}
            </Text>
            <TouchableOpacity
              onPress={() => {
                triggerSelectionHaptic();
                triggerStepPop();
                if (!line.product) return;
                const cap = getStockBoxCount(line.productObj);
                if (cap !== null && line.boxes + 1 > cap) {
                  Toast.show({
                    type: 'info',
                    text1: 'Stock limit reached',
                    text2: `Only ${cap} box${cap === 1 ? '' : 'es'} in stock — max available added.`,
                    visibilityTime: 2200,
                  });
                  return;
                }
                onUpdateQty(line.product, line.boxes + 1);
              }}
              style={styles.stepBtn}
            >
              <Plus color={colors.text} size={14} />
            </TouchableOpacity>
          </Animated.View>

          <Animated.Text
            allowFontScaling={false}
            style={[styles.lineTotal, { color: colors.text }, priceAnim]}
          >
            {formatCurrency(line.lineSubtotal, language)}
          </Animated.Text>
        </View>

        <View style={styles.quickQtyRow}>
          {[10, 25, 50, 100].map((add) => {
            const stockCap = getStockBoxCount(line.productObj);
            const hasStockCap = stockCap !== null && stockCap > 0;
            return (
              <TouchableOpacity
                key={add}
                activeOpacity={0.78}
                onPress={() => {
                  if (!line.product) return;
                  triggerSelectionHaptic();
                  triggerStepPop();
                  const base = Math.max(1, Number(line.boxes) || 1);
                  const next = base + add;
                  if (hasStockCap && stockCap !== null && next > stockCap) {
                    Toast.show({
                      type: 'info',
                      text1: 'Stock limit reached',
                      text2: `Only ${stockCap} box${stockCap === 1 ? '' : 'es'} in stock — max available added.`,
                      visibilityTime: 2200,
                    });
                    onUpdateQty(line.product, Math.max(base, stockCap));
                    return;
                  }
                  onUpdateQty(line.product, next);
                }}
                style={[
                  styles.quickQtyChip,
                  { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                ]}
              >
                <Text allowFontScaling={false} style={[styles.quickQtyText, { color: colors.text }]}>
                  +{add}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </Surface>
    </Animated.View>
  );
}

export function CartView({ isTab = false }: { isTab?: boolean }) {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { colors } = useTheme();
  const { language, t } = useLanguage();
  const { user, isAuthenticated } = useAuth();

  const items = useCartStore((s) => s.items);
  const hasHydrated = useCartStore((s) => s._hasHydrated);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const removeFromCart = useCartStore((s) => s.removeFromCart);
  const clearCart = useCartStore((s) => s.clearCart);

  const summary = useMemo(
    () => computeCartSummary(items, isAuthenticated ? user : null),
    [items, isAuthenticated, user]
  );

  // Smooth animated delivery progress bar
  const progressAnim = useSharedValue(summary.freeDeliveryProgress);
  const truckScale = useSharedValue(1);
  const grandTotalScale = useSharedValue(1);

  useEffect(() => {
    progressAnim.value = withTiming(summary.freeDeliveryProgress, {
      duration: 450,
      easing: Easing.out(Easing.cubic),
    });
    if (summary.freeDeliveryUnlocked) {
      truckScale.value = withSequence(
        withSpring(1.2, { damping: 10, stiffness: 240 }),
        withSpring(1, { damping: 14, stiffness: 220 })
      );
    }
  }, [progressAnim, summary.freeDeliveryProgress, summary.freeDeliveryUnlocked, truckScale]);

  useEffect(() => {
    if (summary.grandTotal > 0) {
      grandTotalScale.value = withSequence(
        withTiming(1.06, { duration: 90 }),
        withSpring(1, { damping: 14, stiffness: 220 })
      );
    }
  }, [grandTotalScale, summary.grandTotal]);

  const progressFillStyle = useAnimatedStyle(() => ({
    width: `${progressAnim.value}%`,
  }));

  const truckIconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: truckScale.value }],
  }));

  const grandTotalAnim = useAnimatedStyle(() => ({
    transform: [{ scale: grandTotalScale.value }],
  }));

  const handleFixAllMoqs = () => {
    triggerLightHaptic();
    summary.moqWarnings.forEach((w) => {
      if (w.productId) updateQuantity(w.productId, w.required);
    });
  };

  if (!hasHydrated) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <View
          style={[
            styles.topBar,
            { backgroundColor: colors.primaryNavy, paddingTop: Math.max(insets.top, 10) + 10, overflow: 'hidden' },
          ]}
        >
          <NavyWaveHeader compact />
          {!isTab ? (
            <TouchableOpacity
              onPress={() => {
                triggerLightHaptic();
                router.back();
              }}
              style={styles.iconBtn}
            >
              <ArrowLeft color="#FFFFFF" size={20} />
            </TouchableOpacity>
          ) : (
            <View style={styles.tabBadgeIcon}>
              <ShoppingBag color="#2DD4BF" size={18} />
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text allowFontScaling={false} style={styles.topTitle}>
              {t('mobile.cart.headerTitle', 'Wholesale Cart')}
            </Text>
            <Text allowFontScaling={false} style={styles.topSub}>
              {t('mobile.common.loading', 'Loading cart...')}
            </Text>
          </View>
        </View>
        <CartSkeleton itemCount={3} />
      </View>
    );
  }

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
        {!isTab ? (
          <TouchableOpacity
            onPress={() => {
              triggerLightHaptic();
              router.back();
            }}
            style={styles.iconBtn}
          >
            <ArrowLeft color="#FFFFFF" size={20} />
          </TouchableOpacity>
        ) : (
          <View style={styles.tabBadgeIcon}>
            <ShoppingBag color="#2DD4BF" size={18} />
          </View>
        )}

        <View style={{ flex: 1 }}>
          <Text allowFontScaling={false} style={styles.topTitle}>
            {t('mobile.cart.headerTitle', 'Wholesale Cart')}
          </Text>
          <Text allowFontScaling={false} style={styles.topSub}>
            {summary.totalItems} SKUs • {summary.totalQty} {t('mobile.order.boxes', 'Boxes')}
          </Text>
        </View>

        {items.length > 0 ? (
          <TouchableOpacity
            onPress={() => {
              triggerLightHaptic();
              clearCart();
            }}
            style={styles.clearBtn}
          >
            <Trash2 color="#FCA5A5" size={16} />
          </TouchableOpacity>
        ) : (
          <View style={{ width: 38 }} />
        )}
      </View>

      {items.length === 0 ? (
        <AnimatedEmptyCart
          onBrowse={() => router.push('/(tabs)/catalog')}
          t={t}
        />
      ) : (
        <>
          <ScrollView contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
            {/* Free Delivery Progress Bar */}
            <View>
              <Surface elevation={1} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.deliveryRow}>
                  <Animated.View style={truckIconStyle}>
                    {summary.freeDeliveryUnlocked ? (
                      <CheckCircle2 color={colors.success} size={18} />
                    ) : (
                      <Truck color={colors.teal} size={17} />
                    )}
                  </Animated.View>
                  <Text style={[styles.deliveryText, { color: colors.text }]}>
                    {summary.freeDeliveryUnlocked
                      ? t('mobile.cart.freeDeliveryUnlocked', 'Free Cold-Chain / Transport Delivery Unlocked!')
                      : `${t('mobile.cart.addMoreForFreeDelivery', 'Add more for Free Delivery')}: ${formatCurrency(summary.remainingForFreeDelivery, language)}`}
                  </Text>
                </View>
                <View style={[styles.progressTrack, { backgroundColor: colors.surfaceAlt }]}>
                  <Animated.View
                    style={[
                      styles.progressFill,
                      {
                        backgroundColor: summary.freeDeliveryUnlocked ? colors.success : colors.teal,
                      },
                      progressFillStyle,
                    ]}
                  />
                </View>
              </Surface>
            </View>

            {/* MOQ Warnings Banner */}
            {summary.moqWarnings.length > 0 ? (
              <Animated.View exiting={FadeOutRight.duration(160)}>
                <Surface elevation={1} style={[styles.moqBanner, { backgroundColor: colors.amberBg, borderColor: colors.amber }]}>
                  <View style={styles.moqTop}>
                    <AlertTriangle color={colors.amber} size={16} />
                    <Text style={[styles.moqTitle, { color: colors.amber }]}>
                      {summary.moqWarnings.length} item(s) below Minimum Order Qty
                    </Text>
                    <TouchableOpacity
                      onPress={handleFixAllMoqs}
                      style={[styles.fixMoqBtn, { backgroundColor: colors.amber }]}
                    >
                      <Text allowFontScaling={false} style={styles.fixMoqText}>
                        Fix All
                      </Text>
                    </TouchableOpacity>
                  </View>
                </Surface>
              </Animated.View>
            ) : null}

            {/* Animated Line Items */}
            {summary.lineItems.map((line, idx) => (
              <AnimatedCartLineItem
                key={String(line.product || line.productName)}
                line={line}
                index={idx}
                language={language}
                onUpdateQty={updateQuantity}
                onRemove={removeFromCart}
              />
            ))}

            {/* GST & Totals Summary */}
            <Animated.View layout={LinearTransition.duration(180)}>
              <Surface elevation={1} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text allowFontScaling={false} style={[styles.summaryHeading, { color: colors.text }]}>
                  {t('mobile.cart.title', 'Billing Estimate')}
                </Text>
                <View style={styles.sumRow}>
                  <Text style={[styles.sumKey, { color: colors.textMuted }]}>{t('mobile.cart.subtotal', 'Taxable Subtotal')}</Text>
                  <Text allowFontScaling={false} style={[styles.sumVal, { color: colors.text }]}>
                    {formatCurrency(summary.taxableSubtotal, language)}
                  </Text>
                </View>
                <View style={styles.sumRow}>
                  <Text style={[styles.sumKey, { color: colors.textMuted }]}>CGST (50%)</Text>
                  <Text allowFontScaling={false} style={[styles.sumVal, { color: colors.text }]}>
                    {formatCurrency(summary.cgstAmount, language)}
                  </Text>
                </View>
                <View style={styles.sumRow}>
                  <Text style={[styles.sumKey, { color: colors.textMuted }]}>SGST (50%)</Text>
                  <Text allowFontScaling={false} style={[styles.sumVal, { color: colors.text }]}>
                    {formatCurrency(summary.sgstAmount, language)}
                  </Text>
                </View>
                {summary.totalBonusUnits > 0 ? (
                  <View style={styles.sumRow}>
                    <Text style={[styles.sumKey, { color: colors.amber }]}>{t('mobile.cart.freeBonusUnits', 'Scheme Bonus Value')}</Text>
                    <Text allowFontScaling={false} style={[styles.sumVal, { color: colors.amber }]}>
                      +{summary.totalBonusUnits} Free (~{formatCurrency(summary.totalSchemeSavings, language)})
                    </Text>
                  </View>
                ) : null}
                <View style={[styles.sumDivider, { backgroundColor: colors.border }]} />
                <View style={styles.sumRow}>
                  <Text allowFontScaling={false} style={[styles.grandKey, { color: colors.text }]}>
                    {t('mobile.cart.grandTotal', 'Grand Total')}
                  </Text>
                  <Animated.Text
                    allowFontScaling={false}
                    style={[styles.grandVal, { color: colors.teal }, grandTotalAnim]}
                  >
                    {formatCurrency(summary.grandTotal, language)}
                  </Animated.Text>
                </View>
              </Surface>
            </Animated.View>
          </ScrollView>

          {/* Bottom Checkout Bar */}
          <View
            style={[
              styles.bottomBar,
              {
                backgroundColor: colors.surface,
                borderTopColor: colors.border,
                gap: 10,
                paddingBottom: isTab ? getTabDockTotalHeight(insets.bottom) + 8 : Math.max(insets.bottom, 12),
              },
            ]}
          >
            <View style={{ flexShrink: 0 }}>
              <Text allowFontScaling={false} style={[styles.bottomLabel, { color: colors.textMuted }]}>
                {t('mobile.cart.grandTotal', 'Grand Total')}
              </Text>
              <Animated.Text
                allowFontScaling={false}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
                style={[styles.bottomTotal, { color: colors.text }, grandTotalAnim]}
              >
                {formatCurrency(summary.grandTotal, language)}
              </Animated.Text>
            </View>

            {isAuthenticated ? (
              <AnimatedButton
                onPress={() => router.push('/checkout')}
                style={[styles.checkoutBtn, { backgroundColor: colors.teal, flex: 1, minWidth: 0, maxWidth: 230 }]}
              >
                <Text
                  allowFontScaling={false}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.78}
                  style={[styles.checkoutBtnText, { flexShrink: 1 }]}
                >
                  {t('mobile.cart.proceedCheckout', 'Proceed to Checkout')}
                </Text>
                <ArrowRight color="#FFFFFF" size={16} />
              </AnimatedButton>
            ) : (
              <AnimatedButton
                onPress={() => router.push('/(tabs)/profile')}
                style={[styles.checkoutBtn, { backgroundColor: colors.btnPrimary, flex: 1, minWidth: 0, maxWidth: 230 }]}
              >
                <Lock color="#2dd4bf" size={15} />
                <Text
                  allowFontScaling={false}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.78}
                  style={[styles.checkoutBtnText, { flexShrink: 1 }]}
                >
                  {t('mobile.cart.loginToCheckout', 'Login to Checkout')}
                </Text>
              </AnimatedButton>
            )}
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingBottom: 12,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBadgeIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: 'rgba(45,212,191,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: 'rgba(220,38,38,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: { color: '#FFFFFF', fontFamily: FONT_BOLD, fontSize: 16 },
  topSub: { color: '#99F6E4', fontFamily: FONT_REGULAR, fontSize: 11, marginTop: 1 },
  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  emptyIconStage: {
    width: 96,
    height: 96,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyHalo: {
    position: 'absolute',
    width: 88,
    height: 88,
    borderRadius: 28,
  },
  emptyIcon: { width: 68, height: 68, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { fontFamily: FONT_BOLD, fontSize: 18, textAlign: 'center' },
  emptySub: { fontFamily: FONT_REGULAR, fontSize: 13, textAlign: 'center', lineHeight: 20 },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 6,
  },
  primaryBtnText: { color: '#FFFFFF', fontFamily: FONT_BOLD, fontSize: 13.5, includeFontPadding: false },
  scrollBody: { padding: 14, paddingBottom: 24, gap: 12 },
  card: { borderRadius: 14, borderWidth: 1, padding: 14, gap: 10 },
  deliveryRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  deliveryText: { fontFamily: FONT_SEMIBOLD, fontSize: 12, flex: 1 },
  progressTrack: { height: 8, borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 4 },
  moqBanner: { borderRadius: 12, borderWidth: 1, padding: 12 },
  moqTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  moqTitle: { flex: 1, fontFamily: FONT_BOLD, fontSize: 12 },
  fixMoqBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 7 },
  fixMoqText: { color: '#FFFFFF', fontFamily: FONT_BOLD, fontSize: 11, includeFontPadding: false },
  lineCard: { borderRadius: 12, borderWidth: 1, padding: 12, gap: 10 },
  lineTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  lineCompany: { fontFamily: FONT_BOLD, fontSize: 10, textTransform: 'uppercase' },
  lineName: { fontFamily: FONT_BOLD, fontSize: 14, marginTop: 2 },
  lineMeta: { fontFamily: FONT_REGULAR, fontSize: 11.5, marginTop: 3 },
  bonusBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginTop: 5,
  },
  bonusText: { fontFamily: FONT_BOLD, fontSize: 10.5, includeFontPadding: false },
  schemeNudgePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    marginTop: 6,
    maxWidth: '100%',
  },
  schemeNudgeText: {
    fontFamily: FONT_BOLD,
    fontSize: 10.5,
    flexShrink: 1,
    includeFontPadding: false,
  },
  quickQtyRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingTop: 2,
  },
  quickQtyChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  quickQtyText: {
    fontFamily: FONT_BOLD,
    fontSize: 11,
    includeFontPadding: false,
  },
  removeBtn: { padding: 6 },
  lineBottom: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepper: { flexDirection: 'row', alignItems: 'center', borderRadius: 8, borderWidth: 1 },
  stepBtn: { paddingHorizontal: 10, paddingVertical: 6 },
  stepQty: { fontFamily: FONT_BOLD, fontSize: 13, minWidth: 24, textAlign: 'center' },
  lineTotal: { fontFamily: FONT_BOLD, fontSize: 15 },
  summaryHeading: { fontFamily: FONT_BOLD, fontSize: 14 },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sumKey: { fontFamily: FONT_REGULAR, fontSize: 12.5 },
  sumVal: { fontFamily: FONT_SEMIBOLD, fontSize: 12.5 },
  sumDivider: { height: 1, marginVertical: 4 },
  grandKey: { fontFamily: FONT_BOLD, fontSize: 15 },
  grandVal: { fontFamily: FONT_BOLD, fontSize: 17 },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    gap: 12,
  },
  bottomLabel: { fontFamily: FONT_SEMIBOLD, fontSize: 11 },
  bottomTotal: { fontFamily: FONT_BOLD, fontSize: 17 },
  checkoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 12,
    flexShrink: 0,
  },
  checkoutBtnText: { color: '#FFFFFF', fontFamily: FONT_BOLD, fontSize: 13.5, includeFontPadding: false },
});
