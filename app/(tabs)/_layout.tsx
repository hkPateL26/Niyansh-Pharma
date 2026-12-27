import React, { useEffect } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Tabs, useRouter, useSegments } from 'expo-router';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Home, Package, ShoppingCart, FileText, User } from 'lucide-react-native';
import { useAuth } from '../../src/context/AuthContext';
import { useTheme } from '../../src/context/ThemeContext';
import { useLanguage } from '../../src/context/LanguageContext';
import { useCartStore } from '../../src/store/useCartStore';
import { haptics } from '../../src/utils/haptics';
import {
  TAB_DOCK_HEIGHT,
  TAB_DOCK_HORIZONTAL_MARGIN,
  getTabDockBottomMargin,
} from '../../src/utils/tabDock';

type TabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

const ICON_MAP: Record<string, React.ComponentType<{ color: string; size: number; strokeWidth: number }>> = {
  index: Home,
  catalog: Package,
  cart: ShoppingCart,
  ledger: FileText,
  profile: User,
};

function DockTabButton({
  routeName,
  label,
  focused,
  isDark,
  cartCount,
  onPress,
  onLongPress,
}: {
  routeName: string;
  label: string;
  focused: boolean;
  isDark: boolean;
  cartCount: number;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const reducedMotion = useReducedMotion();
  const scale = useSharedValue(1);
  const pillScale = useSharedValue(focused ? 1 : 0.9);
  const pillOpacity = useSharedValue(focused ? 1 : 0);

  useEffect(() => {
    if (reducedMotion) {
      pillScale.value = 1;
      pillOpacity.value = focused ? 1 : 0;
      scale.value = 1;
      return;
    }
    pillScale.value = withSpring(focused ? 1 : 0.88, { damping: 16, stiffness: 260 });
    pillOpacity.value = withSpring(focused ? 1 : 0, { damping: 20, stiffness: 260 });
    scale.value = withSpring(focused ? 1.07 : 1, { damping: 15, stiffness: 240 });
  }, [focused, pillOpacity, pillScale, reducedMotion, scale]);

  const iconAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const pillAnimStyle = useAnimatedStyle(() => ({
    opacity: pillOpacity.value,
    transform: [{ scale: pillScale.value }],
  }));

  const IconComp = ICON_MAP[routeName] || Home;
  const activeBg = isDark ? '#0D9488' : '#07223B';
  const activeIconColor = '#FFFFFF';
  const inactiveIconColor = isDark ? '#94A3B8' : '#64748B';
  const activeLabelColor = isDark ? '#2DD4BF' : '#07223B';

  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityState={focused ? { selected: true } : {}}
      accessibilityLabel={label}
      activeOpacity={0.8}
      onPress={onPress}
      onLongPress={onLongPress}
      style={styles.tabBtn}
    >
      <View style={styles.iconSlot}>
        <Animated.View style={[styles.activePill, { backgroundColor: activeBg }, pillAnimStyle]} />
        <Animated.View style={iconAnimStyle}>
          <IconComp
            color={focused ? activeIconColor : inactiveIconColor}
            size={19}
            strokeWidth={focused ? 2.4 : 2}
          />
          {routeName === 'cart' && cartCount > 0 ? (
            <View
              style={[
                styles.cartBadge,
                { backgroundColor: focused ? '#2DD4BF' : '#0D9488' },
              ]}
            >
              <Text
                allowFontScaling={false}
                style={[styles.cartBadgeText, { color: focused ? '#07223B' : '#FFFFFF' }]}
              >
                {cartCount > 99 ? '99+' : cartCount}
              </Text>
            </View>
          ) : null}
        </Animated.View>
      </View>

      <Text
        allowFontScaling={false}
        numberOfLines={1}
        style={[
          styles.tabLabel,
          {
            fontFamily: focused ? 'PlusJakartaSans_700Bold' : 'PlusJakartaSans_600SemiBold',
            color: focused ? activeLabelColor : inactiveIconColor,
          },
        ]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

function FloatingPillTabBar({ state, descriptors, emitter, navigateToTab, insets }: TabBarProps) {
  const { isDark } = useTheme();
  const reducedMotion = useReducedMotion();
  const cartCount = useCartStore((s) => s.items.reduce((acc, it) => acc + (it.quantity || 0), 0));
  const bottomMargin = getTabDockBottomMargin(insets.bottom);
  const dockOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const dockTranslateY = useSharedValue(reducedMotion ? 0 : 16);

  useEffect(() => {
    if (reducedMotion) {
      dockOpacity.value = 1;
      dockTranslateY.value = 0;
      return;
    }
    dockOpacity.value = withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) });
    dockTranslateY.value = withTiming(0, { duration: 240, easing: Easing.out(Easing.cubic) });
  }, [dockOpacity, dockTranslateY, reducedMotion]);

  const dockEnterStyle = useAnimatedStyle(() => ({
    opacity: dockOpacity.value,
    transform: [{ translateY: dockTranslateY.value }],
  }));

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[styles.dockWrapper, dockEnterStyle]}
    >
      <View
        style={[
          styles.dock,
          {
            marginHorizontal: TAB_DOCK_HORIZONTAL_MARGIN,
            marginBottom: bottomMargin,
            backgroundColor: isDark ? '#0C1727' : '#FFFFFF',
            borderColor: isDark ? 'rgba(148, 163, 184, 0.16)' : 'rgba(7, 34, 59, 0.08)',
            shadowOpacity: isDark ? 0.45 : 0.13,
          },
        ]}
      >
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const isFocused = state.index === index;
          const label =
            typeof options.title === 'string' && options.title.length > 0
              ? options.title
              : route.name;

          const onPress = () => {
            const event = emitter.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!isFocused && !event.defaultPrevented) {
              void haptics.light();
              navigateToTab(route.key);
            }
          };

          const onLongPress = () => {
            emitter.emit({
              type: 'tabLongPress',
              target: route.key,
            });
          };

          return (
            <DockTabButton
              key={route.key}
              routeName={route.name}
              label={label}
              focused={isFocused}
              isDark={isDark}
              cartCount={cartCount}
              onPress={onPress}
              onLongPress={onLongPress}
            />
          );
        })}
      </View>
    </Animated.View>
  );
}

export default function TabLayout() {
  const { t } = useLanguage();
  const { colors } = useTheme();
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  // Strict full-screen auth gate: keep logged-out users on Login / KYC Register only
  useEffect(() => {
    if (authLoading || isAuthenticated) return;
    if (segments[0] === '(tabs)' && segments[segments.length - 1] !== 'profile') {
      router.replace('/(tabs)/profile');
    }
  }, [authLoading, isAuthenticated, router, segments]);

  const showTabBar = !authLoading && isAuthenticated;

  return (
    <Tabs
      tabBar={(props) => (showTabBar ? <FloatingPillTabBar {...props} /> : null)}
      screenOptions={{
        headerShown: false,
        animation: 'fade',
        sceneStyle: { backgroundColor: colors.background },
        tabBarStyle: {
          position: 'absolute',
          backgroundColor: 'transparent',
          borderTopWidth: 0,
          elevation: 0,
          display: showTabBar ? 'flex' : 'none',
        },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('mobile.tabs.home', 'Home') }} />
      <Tabs.Screen name="catalog" options={{ title: t('mobile.tabs.catalog', 'Catalog') }} />
      <Tabs.Screen name="cart" options={{ title: t('mobile.tabs.cart', 'Cart') }} />
      <Tabs.Screen name="ledger" options={{ title: t('mobile.tabs.ledger', 'Ledger') }} />
      <Tabs.Screen name="profile" options={{ title: t('mobile.tabs.profile', 'Profile') }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  dockWrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'transparent',
  },
  dock: {
    height: TAB_DOCK_HEIGHT,
    borderRadius: TAB_DOCK_HEIGHT / 2,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 6,
    shadowColor: '#07223B',
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 20,
    elevation: 14,
  },
  tabBtn: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    gap: 2,
  },
  iconSlot: {
    width: 48,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  activePill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 15,
  },
  tabLabel: {
    fontSize: 10.5,
    includeFontPadding: false,
    textAlign: 'center',
  },
  cartBadge: {
    position: 'absolute',
    top: -6,
    right: -11,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  cartBadgeText: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 9,
    includeFontPadding: false,
  },
});
