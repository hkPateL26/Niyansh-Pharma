import React, { useEffect, useState } from 'react';
import { Keyboard, Platform, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Path, Stop } from 'react-native-svg';
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../context/ThemeContext';

export type AuthHeroMode = 'login' | 'register' | 'forgot' | 'pending-approval' | 'rejected';

const FONT_REGULAR = 'PlusJakartaSans_400Regular';
const FONT_BOLD = 'PlusJakartaSans_700Bold';

const HERO_COPY: Record<AuthHeroMode, { title: string; subtitle: string }> = {
  login: {
    title: 'Welcome Back',
    subtitle: 'Sign in for live PTR rates & faster dispatch',
  },
  register: {
    title: 'Create Account',
    subtitle: '2-step chemist KYC for wholesale access',
  },
  forgot: {
    title: 'Reset Password',
    subtitle: 'Verify via OTP to recover your portal access',
  },
  'pending-approval': {
    title: 'Under Review',
    subtitle: 'We are verifying your Drug License & KYC',
  },
  rejected: {
    title: 'Update Needed',
    subtitle: 'Review feedback & resubmit your KYC',
  },
};

export function AuthHeroShell({
  mode,
  topInset,
  children,
}: {
  mode: AuthHeroMode;
  topInset: number;
  children: React.ReactNode;
}) {
  const { isDark, colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  const registerOverlay = useSharedValue(mode === 'register' ? 1 : 0);
  const sheetY = useSharedValue(reducedMotion ? 0 : 40);
  const sheetOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const heroTextOpacity = useSharedValue(1);
  const heroCompact = useSharedValue(0);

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

  useEffect(() => {
    if (reducedMotion) {
      sheetY.value = 0;
      sheetOpacity.value = 1;
      return;
    }
    sheetOpacity.value = withTiming(1, { duration: 240, easing: Easing.out(Easing.cubic) });
    sheetY.value = withSpring(0, { damping: 18, stiffness: 200, mass: 0.9 });
  }, [reducedMotion, sheetOpacity, sheetY]);

  useEffect(() => {
    registerOverlay.value = withTiming(mode === 'register' ? 1 : 0, {
      duration: 280,
      easing: Easing.out(Easing.cubic),
    });
  }, [mode, registerOverlay]);

  useEffect(() => {
    heroCompact.value = withTiming(keyboardOpen ? 1 : 0, {
      duration: 200,
      easing: Easing.out(Easing.cubic),
    });
    heroTextOpacity.value = withTiming(keyboardOpen ? 0 : 1, {
      duration: 160,
      easing: Easing.out(Easing.cubic),
    });
  }, [heroCompact, heroTextOpacity, keyboardOpen]);

  const tealOverlayStyle = useAnimatedStyle(() => ({
    opacity: registerOverlay.value,
  }));

  const sheetAnimStyle = useAnimatedStyle(() => ({
    opacity: sheetOpacity.value,
    transform: [{ translateY: sheetY.value }],
  }));

  const subtitleStyle = useAnimatedStyle(() => ({
    opacity: heroTextOpacity.value,
    transform: [{ translateY: heroCompact.value * -4 }],
  }));

  const copy = HERO_COPY[mode] || HERO_COPY.login;

  return (
    <View style={[styles.container, { backgroundColor: '#07223B' }]}>
      {/* Flowing Hero Header */}
      <View
        style={[
          styles.hero,
          {
            paddingTop: topInset + (keyboardOpen ? 10 : 18),
            paddingBottom: keyboardOpen ? 30 : 52,
          },
        ]}
      >
        {/* Smooth GPU color shift layer: Navy (#07223B) <-> Deep Teal (#0A3D4D) */}
        <Animated.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, styles.tealLayer, tealOverlayStyle]}
        />

        {/* Flowing Abstract Teal / Cyan / Blue SVG Waves */}
        <Svg
          pointerEvents="none"
          width="100%"
          height="100%"
          viewBox="0 0 400 220"
          preserveAspectRatio="none"
          style={StyleSheet.absoluteFill}
        >
          <Defs>
            <SvgLinearGradient id="waveGrad1" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#0D9488" stopOpacity="0.28" />
              <Stop offset="1" stopColor="#2DD4BF" stopOpacity="0.06" />
            </SvgLinearGradient>
            <SvgLinearGradient id="waveGrad2" x1="1" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#38BDF8" stopOpacity="0.22" />
              <Stop offset="1" stopColor="#0D9488" stopOpacity="0.04" />
            </SvgLinearGradient>
          </Defs>
          <Path
            d="M -20 90 C 60 20, 170 140, 290 55 C 340 20, 385 45, 420 25 L 420 240 L -20 240 Z"
            fill="url(#waveGrad1)"
          />
          <Path
            d="M -20 155 C 85 95, 195 190, 315 118 C 365 88, 395 110, 420 95 L 420 240 L -20 240 Z"
            fill="url(#waveGrad2)"
          />
          <Path
            d="M 220 -20 C 260 55, 345 40, 420 90 L 420 -20 Z"
            fill="rgba(45, 212, 191, 0.12)"
          />
        </Svg>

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

          <Animated.View key={mode} entering={reducedMotion ? undefined : FadeIn.duration(220)}>
            <Text
              allowFontScaling={false}
              style={[styles.heroTitle, keyboardOpen && styles.heroTitleCompact]}
            >
              {copy.title}
            </Text>
            {!keyboardOpen ? (
              <Animated.Text allowFontScaling={false} style={[styles.heroSub, subtitleStyle]}>
                {copy.subtitle}
              </Animated.Text>
            ) : null}
          </Animated.View>
        </View>
      </View>

      {/* Rounded Bottom Sheet */}
      <Animated.View
        style={[
          styles.sheet,
          {
            backgroundColor: isDark ? colors.background : '#FFFFFF',
          },
          sheetAnimStyle,
        ]}
      >
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  hero: {
    paddingHorizontal: 22,
    overflow: 'hidden',
    position: 'relative',
  },
  tealLayer: {
    backgroundColor: '#0A3D4D',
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
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    padding: 5,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 8,
    elevation: 6,
  },
  logoImg: {
    width: '100%',
    height: '100%',
  },
  brandName: {
    color: 'rgba(255, 255, 255, 0.92)',
    fontFamily: FONT_BOLD,
    fontSize: 14,
    letterSpacing: 0.3,
    includeFontPadding: false,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 28,
    letterSpacing: -0.5,
    includeFontPadding: false,
  },
  heroTitleCompact: {
    fontSize: 21,
  },
  heroSub: {
    color: 'rgba(226, 232, 240, 0.85)',
    fontFamily: FONT_REGULAR,
    fontSize: 13.5,
    marginTop: 4,
    includeFontPadding: false,
  },
  sheet: {
    flex: 1,
    marginTop: -26,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    overflow: 'hidden',
    shadowColor: '#07223B',
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.16,
    shadowRadius: 18,
    elevation: 16,
  },
});
