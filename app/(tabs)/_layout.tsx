import React, { useEffect } from 'react';
import { View, Text, StyleSheet, ColorValue } from 'react-native';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { Home, Package, ShoppingCart, FileText, User } from 'lucide-react-native';
import { useTheme } from '../../src/context/ThemeContext';
import { useLanguage } from '../../src/context/LanguageContext';
import { useCartStore } from '../../src/store/useCartStore';
import { triggerSelectionHaptic } from '../../src/utils/haptics';

function TabIconWithPill({
  focused,
  icon,
  pillColor,
}: {
  focused: boolean;
  icon: React.ReactNode;
  pillColor: string;
}) {
  const scale = useSharedValue(focused ? 1.06 : 1);

  useEffect(() => {
    scale.value = withSpring(focused ? 1.08 : 1, { damping: 14, stiffness: 240 });
  }, [focused, scale]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={[styles.pillWrap, focused && { backgroundColor: pillColor }, animStyle]}>
      {icon}
    </Animated.View>
  );
}

export default function TabLayout() {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const insets = useSafeAreaInsets();
  const extraBottom = Math.max(insets.bottom, 0);
  const cartCount = useCartStore((s) => s.items.reduce((acc, it) => acc + (it.quantity || 0), 0));

  const renderLabel =
    (label: string) =>
    ({ focused, color }: { focused: boolean; color: ColorValue }) =>
      (
        <Text
          allowFontScaling={false}
          style={{
            fontFamily: focused ? 'PlusJakartaSans_700Bold' : 'PlusJakartaSans_600SemiBold',
            fontSize: 11,
            color,
            textAlign: 'center',
            includeFontPadding: false,
            marginTop: 2,
          }}
        >
          {label}
        </Text>
      );

  return (
    <Tabs
      screenListeners={{
        tabPress: () => {
          triggerSelectionHaptic();
        },
      }}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.tabActive,
        tabBarInactiveTintColor: colors.tabInactive,
        tabBarItemStyle: { paddingHorizontal: 0 },
        tabBarStyle: {
          backgroundColor: colors.tabBarBg,
          borderTopColor: colors.tabBarBorder,
          borderTopWidth: 1,
          height: 66 + extraBottom,
          paddingBottom: 8 + extraBottom,
          paddingTop: 6,
          elevation: 12,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('mobile.tabs.home', 'Home'),
          tabBarLabel: renderLabel(t('mobile.tabs.home', 'Home')),
          tabBarIcon: ({ color, focused }) => (
            <TabIconWithPill
              focused={focused}
              pillColor={colors.badgeTealBg}
              icon={<Home color={color} size={20} strokeWidth={focused ? 2.4 : 2} />}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="catalog"
        options={{
          title: t('mobile.tabs.catalog', 'Catalog'),
          tabBarLabel: renderLabel(t('mobile.tabs.catalog', 'Catalog')),
          tabBarIcon: ({ color, focused }) => (
            <TabIconWithPill
              focused={focused}
              pillColor={colors.badgeTealBg}
              icon={<Package color={color} size={20} strokeWidth={focused ? 2.4 : 2} />}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="cart"
        options={{
          title: t('mobile.tabs.cart', 'Cart'),
          tabBarLabel: renderLabel(t('mobile.tabs.cart', 'Cart')),
          tabBarIcon: ({ color, focused }) => (
            <TabIconWithPill
              focused={focused}
              pillColor={colors.badgeTealBg}
              icon={
                <View style={styles.cartIconWrap}>
                  <ShoppingCart color={color} size={20} strokeWidth={focused ? 2.4 : 2} />
                  {cartCount > 0 ? (
                    <View style={styles.cartBadge}>
                      <Text allowFontScaling={false} style={styles.cartBadgeText}>
                        {cartCount > 99 ? '99+' : cartCount}
                      </Text>
                    </View>
                  ) : null}
                </View>
              }
            />
          ),
        }}
      />
      <Tabs.Screen
        name="ledger"
        options={{
          title: t('mobile.tabs.ledger', 'Ledger'),
          tabBarLabel: renderLabel(t('mobile.tabs.ledger', 'Ledger')),
          tabBarIcon: ({ color, focused }) => (
            <TabIconWithPill
              focused={focused}
              pillColor={colors.badgeTealBg}
              icon={<FileText color={color} size={20} strokeWidth={focused ? 2.4 : 2} />}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t('mobile.tabs.profile', 'Profile'),
          tabBarLabel: renderLabel(t('mobile.tabs.profile', 'Profile')),
          tabBarIcon: ({ color, focused }) => (
            <TabIconWithPill
              focused={focused}
              pillColor={colors.badgeTealBg}
              icon={<User color={color} size={20} strokeWidth={focused ? 2.4 : 2} />}
            />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  pillWrap: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartIconWrap: {
    position: 'relative',
  },
  cartBadge: {
    position: 'absolute',
    top: -6,
    right: -10,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#07223B',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  cartBadgeText: {
    color: '#FFFFFF',
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 9,
    includeFontPadding: false,
  },
});
