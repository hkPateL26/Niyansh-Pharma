import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  ScrollView,
  StyleProp,
  StyleSheet,
  useWindowDimensions,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';

// Shared ref-counted native-driven shimmer clock so all visible skeleton boxes
// animate smoothly in sync with a single Animated.loop.
const shimmerProgress = new Animated.Value(0);
let activeSubscribers = 0;
let activeLoop: Animated.CompositeAnimation | null = null;
let reduceMotionCached = false;
let reduceMotionInitialized = false;
let reduceMotionListenerSub: { remove?: () => void } | null = null;
const motionListeners = new Set<(reduced: boolean) => void>();

function ensureReduceMotionSubscription() {
  if (reduceMotionInitialized) return;
  reduceMotionInitialized = true;
  AccessibilityInfo.isReduceMotionEnabled()
    .then((enabled) => {
      reduceMotionCached = Boolean(enabled);
      motionListeners.forEach((fn) => fn(reduceMotionCached));
      if (reduceMotionCached) {
        stopSharedLoop();
      } else if (activeSubscribers > 0) {
        startSharedLoop();
      }
    })
    .catch(() => {
      // Fallback: leave animations enabled if unavailable
    });
  reduceMotionListenerSub = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
    reduceMotionCached = Boolean(enabled);
    motionListeners.forEach((fn) => fn(reduceMotionCached));
    if (reduceMotionCached) {
      stopSharedLoop();
    } else if (activeSubscribers > 0) {
      startSharedLoop();
    }
  });
}

function startSharedLoop() {
  if (activeLoop || reduceMotionCached) return;
  shimmerProgress.setValue(0);
  activeLoop = Animated.loop(
    Animated.timing(shimmerProgress, {
      toValue: 1,
      duration: 1150,
      easing: Easing.inOut(Easing.ease),
      useNativeDriver: true,
    })
  );
  activeLoop.start();
}

function stopSharedLoop() {
  if (activeLoop) {
    activeLoop.stop();
    activeLoop = null;
  }
  shimmerProgress.setValue(0);
}

function useShimmerReducedMotion(): boolean {
  const [reduced, setReduced] = useState(reduceMotionCached);

  useEffect(() => {
    ensureReduceMotionSubscription();
    activeSubscribers += 1;
    motionListeners.add(setReduced);
    setReduced(reduceMotionCached);
    if (!reduceMotionCached) {
      startSharedLoop();
    }

    return () => {
      motionListeners.delete(setReduced);
      activeSubscribers = Math.max(0, activeSubscribers - 1);
      if (activeSubscribers === 0) {
        stopSharedLoop();
        reduceMotionListenerSub?.remove?.();
        reduceMotionListenerSub = null;
        reduceMotionInitialized = false;
      }
    };
  }, []);

  return reduced;
}

export interface SkeletonBoxProps {
  width?: number | `${number}%` | 'auto';
  height: number;
  borderRadius?: number;
  style?: StyleProp<ViewStyle>;
}

export function SkeletonBox({
  width = '100%',
  height,
  borderRadius = 8,
  style,
}: SkeletonBoxProps) {
  const { isDark } = useTheme();
  const reducedMotion = useShimmerReducedMotion();
  const [layoutWidth, setLayoutWidth] = useState<number>(typeof width === 'number' ? width : 0);

  const baseColor = isDark ? '#1E293B' : '#E2E8F0';
  const highlightColor = isDark ? '#334155' : '#F1F5F9';

  const translateXRef = useRef(
    shimmerProgress.interpolate({
      inputRange: [0, 1],
      outputRange: [-180, 180],
    })
  );

  // Use measured width when available so the highlight sweeps cleanly across the box
  const dynamicTranslateX =
    layoutWidth > 0
      ? shimmerProgress.interpolate({
          inputRange: [0, 1],
          outputRange: [-layoutWidth, layoutWidth],
        })
      : translateXRef.current;

  const pulseOpacity = shimmerProgress.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0, 0.85, 0],
  });

  return (
    <View
      accessibilityRole="none"
      onLayout={(e) => {
        const w = Math.round(e.nativeEvent.layout.width);
        if (w > 0 && Math.abs(w - layoutWidth) > 2) {
          setLayoutWidth(w);
        }
      }}
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: baseColor,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      {!reducedMotion ? (
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: highlightColor,
              opacity: pulseOpacity,
              transform: [{ translateX: dynamicTranslateX }],
            },
          ]}
        />
      ) : null}
    </View>
  );
}

export function ProductCardSkeleton({
  variant = 'grid',
}: {
  variant?: 'grid' | 'horizontal';
}) {
  const { colors } = useTheme();
  const { width: windowWidth } = useWindowDimensions();
  const isCompact = windowWidth < 380;
  const horizontalWidth = isCompact ? 196 : 220;

  return (
    <View
      style={[
        styles.productCard,
        {
          backgroundColor: colors.card,
          borderColor: colors.border,
          width: variant === 'horizontal' ? horizontalWidth : '100%',
        },
      ]}
    >
      <SkeletonBox width="100%" height={variant === 'horizontal' ? 116 : 108} borderRadius={0} />
      <View style={styles.productBody}>
        <SkeletonBox width="48%" height={14} borderRadius={6} />
        <SkeletonBox width="92%" height={14} borderRadius={5} />
        <SkeletonBox width="68%" height={12} borderRadius={5} />
        <View style={styles.priceRow}>
          <SkeletonBox width="42%" height={18} borderRadius={6} />
          <SkeletonBox width="32%" height={14} borderRadius={5} />
        </View>
        <SkeletonBox width="100%" height={34} borderRadius={9} style={{ marginTop: 4 }} />
      </View>
    </View>
  );
}

export function HomeSkeleton() {
  const { width: windowWidth } = useWindowDimensions();
  const isCompact = windowWidth < 380;
  const hPad = isCompact ? 12 : 16;

  return (
    <View style={[styles.homeWrap, { paddingHorizontal: hPad }]}>
      {/* 4 Quick Actions */}
      <View style={styles.rowGap8}>
        {[0, 1, 2, 3].map((idx) => (
          <View key={idx} style={styles.flex1}>
            <SkeletonBox width="100%" height={74} borderRadius={12} />
          </View>
        ))}
      </View>

      {/* Hero Banner */}
      <SkeletonBox width="100%" height={isCompact ? 172 : 186} borderRadius={16} />

      {/* Category Chips Row */}
      <View style={styles.sectionBlock}>
        <View style={styles.betweenRow}>
          <SkeletonBox width={132} height={18} borderRadius={6} />
          <SkeletonBox width={58} height={14} borderRadius={5} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {[88, 102, 76, 94, 84].map((w, idx) => (
            <SkeletonBox key={idx} width={w} height={34} borderRadius={999} />
          ))}
        </ScrollView>
      </View>

      {/* Featured 2-Column Product Cards */}
      <View style={styles.sectionBlock}>
        <View style={styles.betweenRow}>
          <SkeletonBox width={168} height={18} borderRadius={6} />
          <SkeletonBox width={58} height={14} borderRadius={5} />
        </View>
        <View style={styles.gridRow}>
          <View style={styles.gridHalf}>
            <ProductCardSkeleton variant="grid" />
          </View>
          <View style={styles.gridHalf}>
            <ProductCardSkeleton variant="grid" />
          </View>
        </View>
      </View>

      {/* Brand Network 2-row Grid */}
      <View style={styles.sectionBlock}>
        <SkeletonBox width={148} height={18} borderRadius={6} />
        <View style={styles.brandGrid}>
          {[0, 1, 2, 3].map((idx) => (
            <View key={idx} style={styles.brandCell}>
              <SkeletonBox width="100%" height={68} borderRadius={12} />
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

export function CatalogSkeleton({
  showFilterChips = true,
  cardCount = 6,
}: {
  showFilterChips?: boolean;
  cardCount?: number;
}) {
  const cards = Array.from({ length: cardCount }, (_, i) => i);

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.catalogWrap}
    >
      {showFilterChips ? (
        <View style={styles.filterChipsRow}>
          {[74, 96, 82, 88, 70].map((w, idx) => (
            <SkeletonBox key={idx} width={w} height={30} borderRadius={999} />
          ))}
        </View>
      ) : null}

      <View style={styles.catalogGrid}>
        {cards.map((idx) => (
          <View key={idx} style={styles.catalogCell}>
            <ProductCardSkeleton variant="grid" />
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

export function ProductDetailSkeleton() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const imageHeight = Math.min(280, Math.round(windowWidth * 0.72));

  return (
    <View style={[styles.fullScreen, { backgroundColor: colors.background }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 96 }}
      >
        {/* Top Image Area */}
        <SkeletonBox width="100%" height={imageHeight} borderRadius={0} />

        <View style={styles.detailContent}>
          {/* Company Pill + Title + Salt */}
          <SkeletonBox width={120} height={22} borderRadius={999} />
          <SkeletonBox width="90%" height={22} borderRadius={6} />
          <SkeletonBox width="64%" height={16} borderRadius={5} />

          {/* Pricing / Scheme Card */}
          <View style={[styles.surfaceCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.betweenRow}>
              <SkeletonBox width="40%" height={24} borderRadius={6} />
              <SkeletonBox width="28%" height={18} borderRadius={6} />
            </View>
            <SkeletonBox width="72%" height={14} borderRadius={5} />
            <View style={styles.rowGap8}>
              <SkeletonBox width={92} height={24} borderRadius={999} />
              <SkeletonBox width={116} height={24} borderRadius={999} />
            </View>
          </View>

          {/* Specs Block */}
          <View style={[styles.surfaceCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <SkeletonBox width={136} height={16} borderRadius={5} />
            {[0, 1, 2, 3].map((idx) => (
              <View key={idx} style={styles.betweenRow}>
                <SkeletonBox width="36%" height={13} borderRadius={4} />
                <SkeletonBox width="46%" height={13} borderRadius={4} />
              </View>
            ))}
          </View>
        </View>
      </ScrollView>

      {/* Docked Bottom Action Bar */}
      <View
        style={[
          styles.bottomBar,
          {
            backgroundColor: colors.card,
            borderTopColor: colors.border,
            paddingBottom: insets.bottom + 12,
          },
        ]}
      >
        <SkeletonBox width={104} height={44} borderRadius={12} />
        <SkeletonBox width="100%" height={44} borderRadius={12} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

export function CartSkeleton({ itemCount = 3 }: { itemCount?: number }) {
  const { colors } = useTheme();
  const rows = Array.from({ length: itemCount }, (_, i) => i);

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.listPad}
    >
      {/* Free delivery progress card */}
      <View style={[styles.surfaceCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <SkeletonBox width="68%" height={14} borderRadius={5} />
        <SkeletonBox width="100%" height={8} borderRadius={999} />
      </View>

      {/* Cart item rows */}
      {rows.map((idx) => (
        <View
          key={idx}
          style={[styles.surfaceCard, { backgroundColor: colors.card, borderColor: colors.border }]}
        >
          <View style={styles.betweenRow}>
            <View style={{ flex: 1, gap: 7, paddingRight: 10 }}>
              <SkeletonBox width="52%" height={11} borderRadius={4} />
              <SkeletonBox width="88%" height={15} borderRadius={5} />
              <SkeletonBox width="66%" height={12} borderRadius={4} />
            </View>
            <SkeletonBox width={28} height={28} borderRadius={8} />
          </View>
          <View style={[styles.betweenRow, { marginTop: 4 }]}>
            <SkeletonBox width={108} height={32} borderRadius={9} />
            <SkeletonBox width={76} height={18} borderRadius={6} />
          </View>
        </View>
      ))}

      {/* Subtotal / Billing summary card */}
      <View style={[styles.surfaceCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <SkeletonBox width={132} height={16} borderRadius={5} />
        {[0, 1, 2].map((idx) => (
          <View key={idx} style={styles.betweenRow}>
            <SkeletonBox width="44%" height={13} borderRadius={4} />
            <SkeletonBox width="26%" height={13} borderRadius={4} />
          </View>
        ))}
        <View style={[styles.divider, { backgroundColor: colors.border }]} />
        <View style={styles.betweenRow}>
          <SkeletonBox width="38%" height={18} borderRadius={6} />
          <SkeletonBox width="34%" height={20} borderRadius={6} />
        </View>
      </View>
    </ScrollView>
  );
}

export function LedgerSkeleton({
  variant = 'orders',
  rowCount = 4,
}: {
  variant?: 'orders' | 'ledger';
  rowCount?: number;
}) {
  const { colors } = useTheme();
  const rows = Array.from({ length: rowCount }, (_, i) => i);

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.listPad}
    >
      {/* Top Credit / Summary Strip */}
      {variant === 'ledger' ? (
        <View style={[styles.surfaceCard, { backgroundColor: colors.card, borderColor: colors.border, padding: 16 }]}>
          <View style={styles.betweenRow}>
            <SkeletonBox width="48%" height={15} borderRadius={5} />
            <SkeletonBox width={74} height={22} borderRadius={999} />
          </View>
          <SkeletonBox width="56%" height={28} borderRadius={8} />
          <SkeletonBox width="100%" height={10} borderRadius={999} />
          <View style={styles.rowGap8}>
            <SkeletonBox width="100%" height={38} borderRadius={10} style={{ flex: 1 }} />
            <SkeletonBox width="100%" height={38} borderRadius={10} style={{ flex: 1 }} />
          </View>
        </View>
      ) : (
        <View style={[styles.surfaceCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.rowGap8}>
            <View style={{ flex: 0.9, gap: 6, alignItems: 'center' }}>
              <SkeletonBox width="70%" height={11} borderRadius={4} />
              <SkeletonBox width="46%" height={18} borderRadius={5} />
            </View>
            <View style={{ flex: 0.9, gap: 6, alignItems: 'center' }}>
              <SkeletonBox width="68%" height={11} borderRadius={4} />
              <SkeletonBox width="44%" height={18} borderRadius={5} />
            </View>
            <View style={{ flex: 1.4, gap: 6, alignItems: 'center' }}>
              <SkeletonBox width="64%" height={11} borderRadius={4} />
              <SkeletonBox width="82%" height={18} borderRadius={5} />
            </View>
          </View>
        </View>
      )}

      {/* Order / Ledger Card Rows */}
      {rows.map((idx) => (
        <View
          key={idx}
          style={[styles.surfaceCard, { backgroundColor: colors.card, borderColor: colors.border }]}
        >
          <View style={styles.betweenRow}>
            <View style={{ flex: 1, gap: 6, paddingRight: 10 }}>
              <SkeletonBox width="54%" height={14} borderRadius={5} />
              <SkeletonBox width="40%" height={11} borderRadius={4} />
            </View>
            <SkeletonBox width={76} height={22} borderRadius={999} />
          </View>
          <SkeletonBox width="78%" height={12} borderRadius={4} />
          <View style={styles.betweenRow}>
            <SkeletonBox width="36%" height={16} borderRadius={5} />
            <SkeletonBox width={62} height={14} borderRadius={5} />
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

export function OrderDetailSkeleton() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.fullScreen, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.navyTopHeader,
          { backgroundColor: colors.primaryNavy, paddingTop: insets.top + 12 },
        ]}
      >
        <SkeletonBox width={34} height={34} borderRadius={10} />
        <View style={{ flex: 1, gap: 6 }}>
          <SkeletonBox width="58%" height={16} borderRadius={5} />
          <SkeletonBox width="36%" height={11} borderRadius={4} />
        </View>
        <SkeletonBox width={78} height={24} borderRadius={999} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.listPad, { paddingBottom: insets.bottom + 92 }]}
      >
        {/* Status Stepper Card */}
        <View style={[styles.surfaceCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <SkeletonBox width="46%" height={16} borderRadius={5} />
          <View style={styles.stepperRow}>
            {[0, 1, 2, 3].map((idx) => (
              <View key={idx} style={styles.stepperNode}>
                <SkeletonBox width={24} height={24} borderRadius={12} />
                <SkeletonBox width={46} height={10} borderRadius={4} />
              </View>
            ))}
          </View>
        </View>

        {/* Address / Dispatch Box */}
        <View style={[styles.surfaceCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <SkeletonBox width="52%" height={15} borderRadius={5} />
          <SkeletonBox width="92%" height={13} borderRadius={4} />
          <SkeletonBox width="74%" height={13} borderRadius={4} />
          <SkeletonBox width="60%" height={13} borderRadius={4} />
        </View>

        {/* Line Items */}
        <View style={[styles.surfaceCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <SkeletonBox width="40%" height={15} borderRadius={5} />
          {[0, 1, 2].map((idx) => (
            <View key={idx} style={[styles.betweenRow, { paddingVertical: 4 }]}>
              <View style={{ flex: 1, gap: 6, paddingRight: 10 }}>
                <SkeletonBox width="84%" height={13} borderRadius={4} />
                <SkeletonBox width="48%" height={11} borderRadius={4} />
              </View>
              <SkeletonBox width={66} height={15} borderRadius={5} />
            </View>
          ))}
        </View>

        {/* Totals Card */}
        <View style={[styles.surfaceCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <SkeletonBox width="42%" height={15} borderRadius={5} />
          <View style={styles.betweenRow}>
            <SkeletonBox width="38%" height={13} borderRadius={4} />
            <SkeletonBox width="26%" height={13} borderRadius={4} />
          </View>
          <View style={styles.betweenRow}>
            <SkeletonBox width="32%" height={13} borderRadius={4} />
            <SkeletonBox width="24%" height={13} borderRadius={4} />
          </View>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <View style={styles.betweenRow}>
            <SkeletonBox width="40%" height={18} borderRadius={5} />
            <SkeletonBox width="32%" height={20} borderRadius={6} />
          </View>
        </View>
      </ScrollView>

      <View
        style={[
          styles.bottomBar,
          {
            backgroundColor: colors.card,
            borderTopColor: colors.border,
            paddingBottom: insets.bottom + 12,
          },
        ]}
      >
        <SkeletonBox width="100%" height={48} borderRadius={14} />
      </View>
    </View>
  );
}

export function ProfileSkeleton() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.fullScreen, { backgroundColor: colors.background }]}>
      {/* Hero Header */}
      <View
        style={[
          styles.profileHero,
          { backgroundColor: colors.primaryNavy, paddingTop: insets.top + 16 },
        ]}
      >
        <SkeletonBox width={62} height={62} borderRadius={31} />
        <View style={{ flex: 1, gap: 7 }}>
          <SkeletonBox width="66%" height={18} borderRadius={6} />
          <SkeletonBox width="48%" height={13} borderRadius={5} />
          <SkeletonBox width={104} height={22} borderRadius={999} />
        </View>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.listPad}>
        {/* Credit Status Card */}
        <View style={[styles.surfaceCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.betweenRow}>
            <SkeletonBox width="46%" height={15} borderRadius={5} />
            <SkeletonBox width={70} height={20} borderRadius={999} />
          </View>
          <SkeletonBox width="100%" height={10} borderRadius={999} />
          <View style={styles.betweenRow}>
            <SkeletonBox width="34%" height={13} borderRadius={4} />
            <SkeletonBox width="34%" height={13} borderRadius={4} />
          </View>
        </View>

        {/* 2x2 KYC Vault Grid */}
        <View style={styles.kycGrid}>
          {[0, 1, 2, 3].map((idx) => (
            <View
              key={idx}
              style={[
                styles.kycCellCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <SkeletonBox width="52%" height={12} borderRadius={4} />
              <SkeletonBox width="86%" height={14} borderRadius={5} />
              <SkeletonBox width="58%" height={20} borderRadius={999} />
            </View>
          ))}
        </View>

        {/* Action List Rows */}
        <View style={[styles.surfaceCard, { backgroundColor: colors.card, borderColor: colors.border, gap: 14 }]}>
          {[0, 1, 2, 3, 4].map((idx) => (
            <View key={idx} style={styles.actionRow}>
              <SkeletonBox width={28} height={28} borderRadius={8} />
              <SkeletonBox width="62%" height={14} borderRadius={5} />
              <SkeletonBox width={20} height={14} borderRadius={4} style={{ marginLeft: 'auto' }} />
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  fullScreen: {
    flex: 1,
  },
  flex1: {
    flex: 1,
  },
  rowGap8: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  betweenRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  homeWrap: {
    paddingTop: 14,
    paddingBottom: 28,
    gap: 18,
  },
  sectionBlock: {
    gap: 10,
  },
  chipRow: {
    gap: 8,
  },
  gridRow: {
    flexDirection: 'row',
    gap: 10,
  },
  gridHalf: {
    flex: 1,
    minWidth: 0,
  },
  brandGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  brandCell: {
    width: '48%',
    flexGrow: 1,
  },
  catalogWrap: {
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 28,
    gap: 12,
  },
  filterChipsRow: {
    flexDirection: 'row',
    gap: 8,
    overflow: 'hidden',
  },
  catalogGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -5,
  },
  catalogCell: {
    width: '50%',
    padding: 5,
  },
  productCard: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  productBody: {
    padding: 10,
    gap: 7,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  detailContent: {
    padding: 16,
    gap: 12,
  },
  listPad: {
    padding: 16,
    gap: 12,
  },
  surfaceCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  divider: {
    height: 1,
    width: '100%',
    marginVertical: 2,
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  navyTopHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
  },
  stepperNode: {
    alignItems: 'center',
    gap: 6,
  },
  profileHero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingBottom: 20,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
  },
  kycGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  kycCellCard: {
    width: '48%',
    flexGrow: 1,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
});
