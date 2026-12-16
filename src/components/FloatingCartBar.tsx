import React, { useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Animated, { SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import { ShoppingBag, ArrowRight } from 'lucide-react-native';
import { useCartStore } from '../store/useCartStore';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { computeCartSummary } from '../shared/cartPricing';
import { formatCurrency } from '../shared/formatters';
import { triggerLightHaptic } from '../utils/haptics';

const FONT_SEMIBOLD = 'PlusJakartaSans_600SemiBold';
const FONT_BOLD = 'PlusJakartaSans_700Bold';

export function FloatingCartBar() {
  const router = useRouter();
  const { colors } = useTheme();
  const { language, t } = useLanguage();
  const { user, isAuthenticated } = useAuth();
  const items = useCartStore((s) => s.items);

  const summary = useMemo(() => computeCartSummary(items, isAuthenticated ? user : null), [items, isAuthenticated, user]);

  if (!items || items.length === 0) return null;

  return (
    <Animated.View
      entering={SlideInDown.duration(220)}
      exiting={SlideOutDown.duration(180)}
      style={styles.wrap}
    >
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={() => {
          triggerLightHaptic();
          router.push('/(tabs)/cart');
        }}
        style={[styles.bar, { backgroundColor: colors.primaryNavy, borderColor: colors.teal }]}
      >
        <View style={styles.left}>
          <View style={[styles.iconBox, { backgroundColor: 'rgba(45, 212, 191, 0.2)' }]}>
            <ShoppingBag color="#2dd4bf" size={16} />
          </View>
          <Text allowFontScaling={false} style={styles.summaryText}>
            {summary.totalItems} {t('mobile.cart.items', 'Items')} •{' '}
            {formatCurrency(summary.grandTotal, language)}
          </Text>
        </View>

        <View style={styles.right}>
          <Text allowFontScaling={false} style={styles.ctaText}>
            {t('mobile.cart.viewCart', 'View Cart')}
          </Text>
          <ArrowRight color="#2dd4bf" size={15} />
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 10,
    zIndex: 50,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1,
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 1,
  },
  iconBox: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryText: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 13,
    includeFontPadding: false,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 0,
  },
  ctaText: {
    color: '#2dd4bf',
    fontFamily: FONT_SEMIBOLD,
    fontSize: 12.5,
    includeFontPadding: false,
  },
});
