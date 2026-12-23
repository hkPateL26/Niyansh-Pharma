import React, { useEffect, useState } from 'react';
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useSplashHandoff } from './AnimatedSplash';

export type AuthHeroMode = 'login' | 'register' | 'forgot' | 'pending-approval' | 'rejected';

const FONT_REGULAR = 'PlusJakartaSans_400Regular';
const FONT_BOLD = 'PlusJakartaSans_700Bold';
const FONT_SEMIBOLD = 'PlusJakartaSans_600SemiBold';
const EASE_SHEET = Easing.bezier(0.22, 1, 0.36, 1);
const HERO_NAVY = '#021528';

function getSheetCopy(mode: AuthHeroMode, hasLoggedInBefore: boolean): { title: string; subtitle: string } {
  if (mode === 'login') {
    return hasLoggedInBefore
      ? {
          title: 'Welcome Back',
          subtitle: 'Sign in for live PTR rates & faster dispatch',
        }
      : {
          title: 'Welcome',
          subtitle: 'B2B Wholesale Portal • Live PTR Rates',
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
      subtitle: 'Verify via email OTP to recover access',
    };
  }
  return { title: '', subtitle: '' };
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
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const { splashExiting } = useSplashHandoff();
  const reducedMotion = useReducedMotion();
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  const safeTop = Math.max(
    insets.top,
    Platform.OS === 'android' ? RNStatusBar.currentHeight || 0 : 0,
    24
  );

  const sheetProgress = useSharedValue(reducedMotion || splashExiting ? 1 : 0);
  const titleOpacity = useSharedValue(1);
  const titleTranslateY = useSharedValue(0);
  const waveSwayA = useSharedValue(0);
  const waveSwayB = useSharedValue(0);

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

  // Gentle full-bleed ribbon wave breathing sway
  useEffect(() => {
    if (reducedMotion) return;
    waveSwayA.value = withRepeat(
      withTiming(1, { duration: 6400, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );
    waveSwayB.value = withRepeat(
      withTiming(1, { duration: 7600, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );
    return () => {
      cancelAnimation(waveSwayA);
      cancelAnimation(waveSwayB);
    };
  }, [reducedMotion, waveSwayA, waveSwayB]);

  // Smooth rising white rounded sheet handoff from AnimatedSplash
  useEffect(() => {
    if (!splashExiting) return;
    if (reducedMotion) {
      sheetProgress.value = 1;
      return;
    }
    sheetProgress.value = withTiming(1, {
      duration: 440,
      easing: EASE_SHEET,
    });
  }, [reducedMotion, sheetProgress, splashExiting]);

  // Calm title transition on Login <-> KYC Register <-> Forgot
  useEffect(() => {
    if (reducedMotion) {
      titleOpacity.value = 1;
      titleTranslateY.value = 0;
      return;
    }
    titleOpacity.value = 0;
    titleTranslateY.value = 4;
    titleOpacity.value = withTiming(1, { duration: 180, easing: Easing.out(Easing.cubic) });
    titleTranslateY.value = withTiming(0, { duration: 180, easing: Easing.out(Easing.cubic) });
  }, [mode, reducedMotion, titleOpacity, titleTranslateY]);

  const sheetAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - sheetProgress.value) * Math.min(screenHeight * 0.6, 420) }],
  }));

  const titleAnimStyle = useAnimatedStyle(() => ({
    opacity: titleOpacity.value,
    transform: [{ translateY: titleTranslateY.value }],
  }));

  const overscan = screenWidth * 0.16;
  const waveWidth = screenWidth + overscan * 2;
  const waveAnimA = useAnimatedStyle(() => ({
    transform: [{ translateX: (waveSwayA.value - 0.5) * 20 }],
  }));
  const waveAnimB = useAnimatedStyle(() => ({
    transform: [{ translateX: (0.5 - waveSwayB.value) * 22 }],
  }));

  const heroHeight = keyboardOpen ? safeTop + 76 : safeTop + 188;
  const waveH = keyboardOpen ? 82 : 148;
  const copy = getSheetCopy(mode, hasLoggedInBefore);
  const showCenteredHeading = mode === 'login' || mode === 'register' || mode === 'forgot';

  return (
    <View style={styles.container}>
      {/* Full-bleed midnight navy header with lush flowing waves running all the way under the rounded sheet */}
      <View
        style={[
          styles.hero,
          {
            height: heroHeight,
            paddingTop: safeTop + (keyboardOpen ? 8 : 18),
          },
        ]}
      >
        <Animated.View
          pointerEvents="none"
          style={[styles.waveLayer, { width: waveWidth, left: -overscan, bottom: -4 }, waveAnimA]}
        >
          <Svg width="100%" height={waveH} viewBox="0 0 460 148" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id="heroWaveGradA" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0%" stopColor="#1EE3C0" stopOpacity="0.62" />
                <Stop offset="48%" stopColor="#0D9488" stopOpacity="0.54" />
                <Stop offset="100%" stopColor="#0EA5E9" stopOpacity="0.56" />
              </LinearGradient>
            </Defs>
            <Path
              d="M 0 66 C 98 16, 214 108, 344 46 C 398 20, 434 18, 460 14 L 460 148 L 0 148 Z"
              fill="url(#heroWaveGradA)"
            />
          </Svg>
        </Animated.View>

        <Animated.View
          pointerEvents="none"
          style={[styles.waveLayer, { width: waveWidth, left: -overscan, bottom: -6 }, waveAnimB]}
        >
          <Svg width="100%" height={waveH} viewBox="0 0 460 148" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id="heroWaveGradB" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0%" stopColor="#0F766E" stopOpacity="0.46" />
                <Stop offset="50%" stopColor="#2DD4BF" stopOpacity="0.38" />
                <Stop offset="100%" stopColor="#38BDF8" stopOpacity="0.48" />
              </LinearGradient>
            </Defs>
            <Path
              d="M 0 92 C 122 36, 240 124, 368 62 C 414 40, 442 36, 460 32 L 460 148 L 0 148 Z"
              fill="url(#heroWaveGradB)"
            />
          </Svg>
        </Animated.View>

        {/* Crisp subtle highlight crest */}
        <View
          pointerEvents="none"
          style={[styles.waveLayer, { width: waveWidth, left: -overscan, bottom: -2 }]}
        >
          <Svg width="100%" height={waveH} viewBox="0 0 460 148" preserveAspectRatio="none">
            <Path
              d="M 0 66 C 98 16, 214 108, 344 46 C 398 20, 434 18, 460 14"
              fill="none"
              stroke="#5EEAD4"
              strokeOpacity="0.38"
              strokeWidth={1.6}
            />
          </Svg>
        </View>

        {/* Centered crisp 3D NP monogram + 2-line Niyansh Pharma wordmark */}
        <View style={styles.brandRow}>
          <Image
            source={require('../../assets/np-3d-mark.png')}
            style={keyboardOpen ? styles.logoSmall : styles.logo}
            contentFit="contain"
          />
          <View style={styles.brandWordCol}>
            <Text allowFontScaling={false} style={[styles.brandPrimary, keyboardOpen && styles.brandCompact]}>
              Niyansh
            </Text>
            <Text allowFontScaling={false} style={[styles.brandSecondary, keyboardOpen && styles.brandCompact]}>
              Pharma
            </Text>
          </View>
        </View>
      </View>

      {/* Pure crisp full-width white bottom sheet */}
      <Animated.View style={[styles.sheet, sheetAnimStyle]}>
        <View style={styles.handleWrap}>
          <View style={styles.handle} />
        </View>

        {showCenteredHeading && !keyboardOpen ? (
          <Animated.View style={[styles.headingWrap, titleAnimStyle]}>
            <Text allowFontScaling={false} numberOfLines={1} style={styles.sheetHeading}>
              {copy.title}
            </Text>
            <Text allowFontScaling={false} numberOfLines={1} style={styles.sheetSub}>
              {copy.subtitle}
            </Text>
          </Animated.View>
        ) : null}

        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: HERO_NAVY,
  },
  hero: {
    width: '100%',
    backgroundColor: HERO_NAVY,
    overflow: 'hidden',
    position: 'relative',
    alignItems: 'center',
  },
  waveLayer: {
    position: 'absolute',
    bottom: 0,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    zIndex: 2,
    marginTop: 4,
  },
  logo: {
    width: 60,
    height: 50,
  },
  logoSmall: {
    width: 38,
    height: 32,
  },
  brandWordCol: {
    justifyContent: 'center',
  },
  brandPrimary: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 19.5,
    lineHeight: 20.5,
    letterSpacing: -0.3,
    includeFontPadding: false,
  },
  brandSecondary: {
    color: '#E2E8F0',
    fontFamily: FONT_SEMIBOLD,
    fontSize: 19.5,
    lineHeight: 21,
    letterSpacing: -0.2,
    includeFontPadding: false,
  },
  brandCompact: {
    fontSize: 15,
    lineHeight: 16.5,
  },
  sheet: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    marginTop: -30,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    overflow: 'hidden',
  },
  handleWrap: {
    alignItems: 'center',
    paddingTop: 11,
    paddingBottom: 4,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D5DCE5',
  },
  headingWrap: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 2,
    paddingHorizontal: 24,
    gap: 4,
  },
  sheetHeading: {
    color: HERO_NAVY,
    fontFamily: FONT_BOLD,
    fontSize: 28,
    lineHeight: 33,
    letterSpacing: -0.5,
    textAlign: 'center',
    includeFontPadding: false,
  },
  sheetSub: {
    color: '#64748B',
    fontFamily: FONT_REGULAR,
    fontSize: 12.5,
    lineHeight: 17,
    textAlign: 'center',
    includeFontPadding: false,
  },
});
