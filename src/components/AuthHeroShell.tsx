import React, { useCallback, useEffect, useState } from 'react';
import {
  Keyboard,
  Platform,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import Animated, {
  Easing,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../context/ThemeContext';

export type AuthHeroMode = 'login' | 'register' | 'forgot' | 'pending-approval' | 'rejected';

const FONT_REGULAR = 'PlusJakartaSans_400Regular';
const FONT_BOLD = 'PlusJakartaSans_700Bold';

function getHeroCopy(mode: AuthHeroMode, hasLoggedInBefore: boolean): { title: string; subtitle: string } {
  if (mode === 'login') {
    return hasLoggedInBefore
      ? {
          title: 'Welcome Back',
          subtitle: 'Sign in for live PTR rates & faster dispatch',
        }
      : {
          title: 'Welcome',
          subtitle: 'Sign in or register for live wholesale rates',
        };
  }
  if (mode === 'register') {
    return {
      title: 'Create Account',
      subtitle: '2-step chemist KYC for wholesale access',
    };
  }
  if (mode === 'forgot') {
    return {
      title: 'Reset Password',
      subtitle: 'Verify via OTP to recover your portal access',
    };
  }
  if (mode === 'pending-approval') {
    return {
      title: 'Under Review',
      subtitle: 'We are verifying your Drug License & KYC',
    };
  }
  return {
    title: 'Update Needed',
    subtitle: 'Review feedback & resubmit your KYC',
  };
}

export function AuthHeroShell({
  mode,
  hasLoggedInBefore = true,
  children,
}: {
  mode: AuthHeroMode;
  hasLoggedInBefore?: boolean;
  topInset?: number;
  children: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const { isDark } = useTheme();
  const reducedMotion = useReducedMotion();
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  const safeTop = Math.max(
    insets.top,
    Platform.OS === 'android' ? RNStatusBar.currentHeight || 0 : 0,
    24
  );

  // Full-bleed overscan dimensions so waves NEVER clip at left/right edges during sway or morph
  const waveWidth = screenWidth * 1.4;
  const waveLeft = -screenWidth * 0.2;

  const enterOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const drift = useSharedValue(0);
  const morph = useSharedValue(mode === 'register' ? 1 : 0);

  // Single persistent animated container for headline copy (calm opacity + tiny 6dp glide, zero bounce)
  const copyOpacity = useSharedValue(1);
  const copyTranslateY = useSharedValue(0);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const s = Keyboard.addListener(showEvent, () => setKeyboardOpen(true));
    const h = Keyboard.addListener(hideEvent, () => setKeyboardOpen(false));
    return () => {
      s.remove();
      h.remove();
    };
  }, []);

  // Gentle fade-in + calm continuous horizontal sway on focus (±8dp, 6000ms)
  useFocusEffect(
    useCallback(() => {
      if (reducedMotion) {
        enterOpacity.value = 1;
        drift.value = 0;
        return;
      }

      enterOpacity.value = 0;
      enterOpacity.value = withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) });

      drift.value = -8;
      drift.value = withRepeat(
        withTiming(8, { duration: 6000, easing: Easing.inOut(Easing.sin) }),
        -1,
        true
      );

      return () => {
        cancelAnimation(drift);
      };
    }, [drift, enterOpacity, reducedMotion])
  );

  // Calm, silky wave morph (±18dp max, 260ms) + Deep Navy (#07223B) <-> Deep Ocean (#063042)
  useEffect(() => {
    const target = mode === 'register' ? 1 : 0;
    if (reducedMotion) {
      morph.value = target;
      copyOpacity.value = 1;
      copyTranslateY.value = 0;
      return;
    }

    morph.value = withTiming(target, {
      duration: 280,
      easing: Easing.out(Easing.cubic),
    });

    copyOpacity.value = 0.7;
    copyTranslateY.value = 6;
    copyOpacity.value = withTiming(1, { duration: 240, easing: Easing.out(Easing.cubic) });
    copyTranslateY.value = withTiming(0, { duration: 240, easing: Easing.out(Easing.cubic) });
  }, [copyOpacity, copyTranslateY, mode, morph, reducedMotion]);

  const oceanOverlayStyle = useAnimatedStyle(() => ({
    opacity: morph.value,
  }));

  const wave1Style = useAnimatedStyle(() => ({
    opacity: enterOpacity.value,
    transform: [
      { translateX: interpolate(morph.value, [0, 1], [0, -18]) + drift.value },
      { translateY: interpolate(morph.value, [0, 1], [0, 5]) },
    ],
  }));

  const wave2Style = useAnimatedStyle(() => ({
    opacity: enterOpacity.value,
    transform: [
      { translateX: interpolate(morph.value, [0, 1], [0, 16]) - drift.value * 0.65 },
      { scaleY: interpolate(morph.value, [0, 1], [1, 1.04]) },
    ],
  }));

  const wave3Style = useAnimatedStyle(() => ({
    opacity: enterOpacity.value,
    transform: [
      { translateX: interpolate(morph.value, [0, 1], [0, -12]) + drift.value * 0.4 },
      { translateY: interpolate(morph.value, [0, 1], [0, -4]) },
    ],
  }));

  const copyAnimStyle = useAnimatedStyle(() => ({
    opacity: copyOpacity.value,
    transform: [{ translateY: copyTranslateY.value }],
  }));

  const copy = getHeroCopy(mode, hasLoggedInBefore);
  const waveLayerBox = {
    position: 'absolute' as const,
    top: 0,
    bottom: 0,
    left: waveLeft,
    width: waveWidth,
  };

  return (
    <View style={styles.container}>
      {/* Full-bleed edge-to-edge hero extending behind Android notch & under rounded bottom sheet */}
      <View
        style={[
          styles.hero,
          {
            paddingTop: safeTop + (keyboardOpen ? 10 : 14),
            paddingBottom: keyboardOpen ? 28 : 42,
          },
        ]}
      >
        {/* Smooth Deep Navy (#07223B) -> Rich Deep Ocean (#063042) cross-fade layer */}
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, styles.oceanLayer, oceanOverlayStyle]}
        />

        {/* Layer 1 (Back wave): deep teal-blue #0D9488 @ 0.20 */}
        <Animated.View pointerEvents="none" style={[waveLayerBox, wave1Style]}>
          <Svg width="100%" height="100%" viewBox="0 0 420 260" preserveAspectRatio="none">
            <Path
              d="M 0 108 C 90 36, 185 162, 305 72 C 355 34, 392 52, 420 38 L 420 260 L 0 260 Z"
              fill="#0D9488"
              fillOpacity={0.20}
            />
          </Svg>
        </Animated.View>

        {/* Layer 2 (Mid ribbon): rich cyan-teal #14B8A6 @ 0.18 */}
        <Animated.View pointerEvents="none" style={[waveLayerBox, wave2Style]}>
          <Svg width="100%" height="100%" viewBox="0 0 420 260" preserveAspectRatio="none">
            <Path
              d="M 0 176 C 105 92, 225 186, 340 102 C 380 72, 405 68, 420 62 L 420 260 L 0 260 Z"
              fill="#14B8A6"
              fillOpacity={0.18}
            />
          </Svg>
        </Animated.View>

        {/* Layer 3 (Front highlight): soft sky blue #38BDF8 @ 0.10 */}
        <Animated.View pointerEvents="none" style={[waveLayerBox, wave3Style]}>
          <Svg width="100%" height="100%" viewBox="0 0 420 260" preserveAspectRatio="none">
            <Path
              d="M 0 64 C 125 14, 245 118, 420 24 L 420 260 L 0 260 Z"
              fill="#38BDF8"
              fillOpacity={0.10}
            />
          </Svg>
        </Animated.View>

        <View style={styles.heroContent}>
          <View style={styles.brandBadgeRow}>
            <View style={styles.logoTile}>
              <Image
                source={require('../../assets/np-mark.png')}
                style={styles.logoImg}
                contentFit="contain"
              />
            </View>
            <Text allowFontScaling={false} style={styles.brandName}>
              Niyansh Pharma
            </Text>
          </View>

          <Animated.View style={copyAnimStyle}>
            <Text
              allowFontScaling={false}
              numberOfLines={1}
              style={[styles.heroTitle, keyboardOpen && styles.heroTitleCompact]}
            >
              {copy.title}
            </Text>
            {!keyboardOpen ? (
              <Text allowFontScaling={false} numberOfLines={2} style={styles.heroSub}>
                {copy.subtitle}
              </Text>
            ) : null}
          </Animated.View>
        </View>
      </View>

      {/* Rock-steady rounded bottom sheet */}
      <View
        style={[
          styles.sheet,
          {
            backgroundColor: isDark ? '#0F1D2E' : '#FFFFFF',
          },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#07223B',
  },
  hero: {
    width: '100%',
    overflow: 'hidden',
    position: 'relative',
    paddingHorizontal: 22,
    backgroundColor: '#07223B',
  },
  oceanLayer: {
    backgroundColor: '#063042',
  },
  heroContent: {
    zIndex: 2,
    gap: 12,
  },
  brandBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logoTile: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    padding: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoImg: {
    width: '100%',
    height: '100%',
  },
  brandName: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 14,
    letterSpacing: 0.25,
    includeFontPadding: false,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 27,
    lineHeight: 33,
    letterSpacing: -0.4,
    includeFontPadding: false,
  },
  heroTitleCompact: {
    fontSize: 21,
    lineHeight: 26,
  },
  heroSub: {
    color: 'rgba(226, 232, 240, 0.86)',
    fontFamily: FONT_REGULAR,
    fontSize: 13.5,
    lineHeight: 19,
    marginTop: 4,
    includeFontPadding: false,
  },
  sheet: {
    flex: 1,
    marginTop: -28,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    overflow: 'hidden',
    shadowColor: '#041424',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.14,
    shadowRadius: 14,
  },
});
