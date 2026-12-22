import React, { useEffect, useState } from 'react';
import { Keyboard, Platform, StatusBar as RNStatusBar, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Path, Stop } from 'react-native-svg';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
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
  children,
}: {
  mode: AuthHeroMode;
  topInset?: number;
  children: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const { isDark } = useTheme();
  const reducedMotion = useReducedMotion();
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  const safeTop = Math.max(
    insets.top,
    Platform.OS === 'android' ? RNStatusBar.currentHeight || 0 : 0,
    24
  );

  // Single persistent animated container for headline copy (no key remount, no FadeIn ghost frames)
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

  useEffect(() => {
    if (reducedMotion) {
      copyOpacity.value = 1;
      copyTranslateY.value = 0;
      return;
    }
    copyOpacity.value = 0.25;
    copyTranslateY.value = 8;
    copyOpacity.value = withTiming(1, { duration: 200, easing: Easing.out(Easing.cubic) });
    copyTranslateY.value = withTiming(0, { duration: 200, easing: Easing.out(Easing.cubic) });
  }, [copyOpacity, copyTranslateY, mode, reducedMotion]);

  const copyAnimStyle = useAnimatedStyle(() => ({
    opacity: copyOpacity.value,
    transform: [{ translateY: copyTranslateY.value }],
  }));

  const copy = HERO_COPY[mode] || HERO_COPY.login;

  return (
    <View style={styles.container}>
      {/* Cohesive Deep Navy #07223B Hero Header for all auth modes */}
      <View
        style={[
          styles.hero,
          {
            paddingTop: safeTop + (keyboardOpen ? 10 : 16),
            paddingBottom: keyboardOpen ? 28 : 48,
          },
        ]}
      >
        {/* Subtle translucent Teal / Sky flowing SVG waves */}
        <Svg
          pointerEvents="none"
          width="100%"
          height="100%"
          viewBox="0 0 400 220"
          preserveAspectRatio="none"
          style={StyleSheet.absoluteFill}
        >
          <Defs>
            <SvgLinearGradient id="npWaveTeal" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#0D9488" stopOpacity="0.30" />
              <Stop offset="1" stopColor="#0D9488" stopOpacity="0.06" />
            </SvgLinearGradient>
            <SvgLinearGradient id="npWaveSky" x1="1" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#38BDF8" stopOpacity="0.12" />
              <Stop offset="1" stopColor="#38BDF8" stopOpacity="0.02" />
            </SvgLinearGradient>
          </Defs>
          <Path
            d="M -20 96 C 70 24, 175 138, 295 58 C 345 24, 388 46, 420 28 L 420 240 L -20 240 Z"
            fill="url(#npWaveTeal)"
          />
          <Path
            d="M -20 158 C 90 100, 198 188, 320 120 C 368 92, 396 112, 420 98 L 420 240 L -20 240 Z"
            fill="url(#npWaveSky)"
          />
          <Path
            d="M 225 -20 C 268 54, 348 40, 420 90 L 420 -20 Z"
            fill="rgba(13, 148, 136, 0.22)"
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

      {/* Crisp static rounded bottom sheet (no elevation/opacity layer ghosting over ScrollView text) */}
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
    paddingHorizontal: 22,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: '#07223B',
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
    marginTop: -24,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    overflow: 'hidden',
    shadowColor: '#041424',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.14,
    shadowRadius: 14,
  },
});
