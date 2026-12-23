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

const FONT_BOLD = 'PlusJakartaSans_700Bold';
const FONT_SEMIBOLD = 'PlusJakartaSans_600SemiBold';
const EASE_SHEET = Easing.bezier(0.22, 1, 0.36, 1);
const HERO_NAVY = '#021528';

function getSheetHeading(mode: AuthHeroMode, hasLoggedInBefore: boolean): string {
  if (mode === 'login') {
    return hasLoggedInBefore ? 'Welcome Back' : 'Welcome';
  }
  if (mode === 'register') {
    return 'Create Account';
  }
  if (mode === 'forgot') {
    return 'Reset Password';
  }
  if (mode === 'pending-approval') {
    return 'Under Review';
  }
  return 'Update Needed';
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

  // Video-exact rising white rounded sheet handoff from AnimatedSplash
  useEffect(() => {
    if (!splashExiting) return;
    if (reducedMotion) {
      sheetProgress.value = 1;
      return;
    }
    sheetProgress.value = withTiming(1, {
      duration: 460,
      easing: EASE_SHEET,
    });
  }, [reducedMotion, sheetProgress, splashExiting]);

  // Subtle title transition on Login <-> KYC Register <-> Forgot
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
    transform: [{ translateY: (1 - sheetProgress.value) * Math.min(screenHeight * 0.65, 480) }],
  }));

  const titleAnimStyle = useAnimatedStyle(() => ({
    opacity: titleOpacity.value,
    transform: [{ translateY: titleTranslateY.value }],
  }));

  const overscan = screenWidth * 0.18;
  const waveWidth = screenWidth + overscan * 2;
  const waveAnimA = useAnimatedStyle(() => ({
    transform: [{ translateX: (waveSwayA.value - 0.5) * 20 }],
  }));
  const waveAnimB = useAnimatedStyle(() => ({
    transform: [{ translateX: (0.5 - waveSwayB.value) * 24 }],
  }));

  const heroHeight = keyboardOpen ? safeTop + 78 : safeTop + 178;
  const heading = getSheetHeading(mode, hasLoggedInBefore);
  const showCenteredHeading = mode === 'login' || mode === 'register' || mode === 'forgot';

  return (
    <View style={styles.container}>
      {/* Full-bleed midnight navy header matching the exact video palette & ribbon waves */}
      <View
        style={[
          styles.hero,
          {
            height: heroHeight,
            paddingTop: safeTop + (keyboardOpen ? 8 : 14),
          },
        ]}
      >
        {/* Layered glossy teal -> emerald -> aqua -> sky-blue ribbon waves (full width, zero clip) */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.waveLayer,
            { width: waveWidth, left: -overscan, bottom: keyboardOpen ? -16 : 6 },
            waveAnimA,
          ]}
        >
          <Svg width="100%" height={keyboardOpen ? 72 : 124} viewBox="0 0 460 124" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id="heroRibbonA" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0%" stopColor="#1EE3C0" stopOpacity="0.92" />
                <Stop offset="42%" stopColor="#0D9488" stopOpacity="0.82" />
                <Stop offset="76%" stopColor="#0EA5E9" stopOpacity="0.82" />
                <Stop offset="100%" stopColor="#38BDF8" stopOpacity="0.88" />
              </LinearGradient>
            </Defs>
            <Path
              d="M 0 58 C 105 8, 225 104, 345 48 C 398 24, 434 20, 460 16 L 460 72 C 378 98, 286 118, 184 82 C 106 54, 44 74, 0 92 Z"
              fill="url(#heroRibbonA)"
            />
          </Svg>
        </Animated.View>

        <Animated.View
          pointerEvents="none"
          style={[
            styles.waveLayer,
            { width: waveWidth, left: -overscan, bottom: keyboardOpen ? -20 : 2 },
            waveAnimB,
          ]}
        >
          <Svg width="100%" height={keyboardOpen ? 72 : 124} viewBox="0 0 460 124" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id="heroRibbonB" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0%" stopColor="#0D9488" stopOpacity="0.48" />
                <Stop offset="48%" stopColor="#2DD4BF" stopOpacity="0.72" />
                <Stop offset="100%" stopColor="#0284C7" stopOpacity="0.62" />
              </LinearGradient>
            </Defs>
            <Path
              d="M 0 86 C 118 32, 240 118, 366 64 C 412 44, 440 42, 460 36 L 460 100 C 370 122, 260 108, 152 104 C 84 102, 34 106, 0 112 Z"
              fill="url(#heroRibbonB)"
            />
          </Svg>
        </Animated.View>

        {/* Centered 3D NP monogram + 2-line Niyansh Pharma wordmark */}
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

      {/* Always-crisp pure white bottom rounded sheet sliding smoothly up */}
      <Animated.View style={[styles.sheet, sheetAnimStyle]}>
        {/* Subtle centered grab handle matching video frame_15 */}
        <View style={styles.handleWrap}>
          <View style={styles.handle} />
        </View>

        {showCenteredHeading && !keyboardOpen ? (
          <Animated.View style={[styles.headingWrap, titleAnimStyle]}>
            <Text allowFontScaling={false} numberOfLines={1} style={styles.sheetHeading}>
              {heading}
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
    marginTop: 6,
  },
  logo: {
    width: 58,
    height: 49,
  },
  logoSmall: {
    width: 40,
    height: 34,
  },
  brandWordCol: {
    justifyContent: 'center',
  },
  brandPrimary: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 19,
    lineHeight: 20,
    letterSpacing: -0.3,
    includeFontPadding: false,
  },
  brandSecondary: {
    color: '#FFFFFF',
    fontFamily: FONT_SEMIBOLD,
    fontSize: 19,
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
    marginTop: -28,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    overflow: 'hidden',
    shadowColor: '#021528',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.16,
    shadowRadius: 16,
  },
  handleWrap: {
    alignItems: 'center',
    paddingTop: 12,
    paddingBottom: 6,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
  },
  headingWrap: {
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 2,
    paddingHorizontal: 22,
  },
  sheetHeading: {
    color: HERO_NAVY,
    fontFamily: FONT_BOLD,
    fontSize: 29,
    lineHeight: 35,
    letterSpacing: -0.5,
    textAlign: 'center',
    includeFontPadding: false,
  },
});
