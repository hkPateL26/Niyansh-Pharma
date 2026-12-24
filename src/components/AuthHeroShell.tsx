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
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { NavyWaveHeader } from './NavyWaveHeader';
import { useSplashHandoff } from './AnimatedSplash';

export type AuthHeroMode = 'login' | 'register' | 'forgot' | 'pending-approval' | 'rejected';

const FONT_REGULAR = 'PlusJakartaSans_400Regular';
const FONT_BOLD = 'PlusJakartaSans_700Bold';
const OFFICIAL_NAVY = '#07223B';
const HERO_EASE = Easing.bezier(0.22, 1, 0.36, 1);
const SHEET_OVERLAP = 28;

/** Shared proportional Login hero height (~41% clamped [280, 360]) used by both AuthHeroShell and AnimatedSplash. */
export function getLoginHeroHeight(screenHeight: number): number {
  return Math.max(280, Math.min(360, Math.round(screenHeight * 0.41)));
}

/** Shared compact Register hero height (~18% clamped safely above notch/status bar). */
export function getCompactHeroHeight(screenHeight: number, safeTop: number): number {
  return Math.max(safeTop + 76, Math.min(168, Math.round(screenHeight * 0.18)));
}

/** Shared width of the official centered splash-logo.png inside the expanded Login hero. */
export function getHeroLogoWidth(screenWidth: number): number {
  return Math.min(208, screenWidth * 0.54);
}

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

  const isCompact = mode === 'register' || keyboardOpen;
  const expandedHeroH = getLoginHeroHeight(screenHeight);
  const compactHeroH = keyboardOpen ? safeTop + 68 : getCompactHeroHeight(screenHeight, safeTop);
  const targetHeroH = isCompact ? compactHeroH : expandedHeroH;

  const heroHeight = useSharedValue(targetHeroH);
  const compactProgress = useSharedValue(isCompact ? 1 : 0);
  const morph = useSharedValue(mode === 'register' ? 1 : 0);
  const sheetShiftY = useSharedValue(reducedMotion || splashExiting ? 0 : 22);
  const titleOpacity = useSharedValue(1);
  const titleTranslateY = useSharedValue(0);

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

  // Animate Hero height & logo layout smoothly between ~41% Login and ~18% Register (340ms)
  useEffect(() => {
    const nextCompact = isCompact ? 1 : 0;
    const nextTint = mode === 'register' ? 1 : 0;
    if (reducedMotion) {
      heroHeight.value = targetHeroH;
      compactProgress.value = nextCompact;
      morph.value = nextTint;
      return;
    }
    heroHeight.value = withTiming(targetHeroH, { duration: 340, easing: HERO_EASE });
    compactProgress.value = withTiming(nextCompact, { duration: 320, easing: HERO_EASE });
    morph.value = withTiming(nextTint, { duration: 280, easing: Easing.out(Easing.cubic) });
  }, [compactProgress, heroHeight, isCompact, mode, morph, reducedMotion, targetHeroH]);

  // Smooth calm sheet settle once splash fades out (zero jump, zero text overlap)
  useEffect(() => {
    if (!splashExiting) return;
    if (reducedMotion) {
      sheetShiftY.value = 0;
      return;
    }
    sheetShiftY.value = withTiming(0, { duration: 300, easing: HERO_EASE });
  }, [reducedMotion, sheetShiftY, splashExiting]);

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

  const heroAnimStyle = useAnimatedStyle(() => ({
    height: heroHeight.value,
  }));

  // Expanded centered official logo (visible on Login & Forgot)
  const expandedLogoStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, 1 - compactProgress.value * 1.45),
    transform: [
      { scale: 1 - compactProgress.value * 0.12 },
      { translateY: -compactProgress.value * 14 },
    ],
  }));

  // Compact top-left horizontal row (visible on Register & when keyboard is open)
  const compactLogoStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, (compactProgress.value - 0.25) / 0.75),
    transform: [{ translateY: (1 - compactProgress.value) * 8 }],
  }));

  const sheetAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: sheetShiftY.value }],
  }));

  const titleAnimStyle = useAnimatedStyle(() => ({
    opacity: titleOpacity.value,
    transform: [{ translateY: titleTranslateY.value }],
  }));

  const heroLogoW = getHeroLogoWidth(screenWidth);
  const heroLogoH = heroLogoW * (288 / 360);
  const copy = getSheetCopy(mode, hasLoggedInBefore);
  const showHeading = mode === 'login' || mode === 'register' || mode === 'forgot';

  return (
    <View style={styles.container}>
      {/* Dynamic proportional NavyWaveHeader (#07223B <-> #0A365C) */}
      <Animated.View style={[styles.hero, heroAnimStyle]}>
        <NavyWaveHeader animateSway fadeIn secondaryTintOpacity={morph} />

        {/* Expanded Centered Official Logo (Login / Forgot) */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.expandedBrandWrap,
            {
              top: safeTop,
              bottom: SHEET_OVERLAP,
            },
            expandedLogoStyle,
          ]}
        >
          <Image
            source={require('../../assets/splash-logo.png')}
            style={{ width: heroLogoW, height: heroLogoH }}
            contentFit="contain"
          />
        </Animated.View>

        {/* Compact Top-Left Brand Bar (KYC Register / Keyboard Open) */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.compactBrandRow,
            {
              top: safeTop + (keyboardOpen ? 8 : 12),
            },
            compactLogoStyle,
          ]}
        >
          <View style={styles.compactLogoTile}>
            <Image
              source={require('../../assets/np-mark.png')}
              style={styles.compactLogoImg}
              contentFit="contain"
            />
          </View>
          <View style={styles.compactWordCol}>
            <Text allowFontScaling={false} style={styles.compactBrandTitle}>
              Niyansh Pharma
            </Text>
            {!keyboardOpen ? (
              <Text allowFontScaling={false} style={styles.compactBrandTag}>
                CARE • QUALITY • TRUST
              </Text>
            ) : null}
          </View>
        </Animated.View>
      </Animated.View>

      {/* Pure crisp white bottom sheet — fills remaining height edge-to-edge */}
      <Animated.View style={[styles.sheet, sheetAnimStyle]}>
        {showHeading && !keyboardOpen ? (
          <Animated.View
            style={[
              styles.headingWrap,
              { paddingTop: mode === 'register' ? 18 : 24 },
              titleAnimStyle,
            ]}
          >
            <Text allowFontScaling={false} numberOfLines={1} style={styles.sheetHeading}>
              {copy.title}
            </Text>
            <Text allowFontScaling={false} numberOfLines={1} style={styles.sheetSub}>
              {copy.subtitle}
            </Text>
          </Animated.View>
        ) : (
          <View style={{ height: 14 }} />
        )}

        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: OFFICIAL_NAVY,
  },
  hero: {
    width: '100%',
    backgroundColor: OFFICIAL_NAVY,
    overflow: 'hidden',
    position: 'relative',
  },
  expandedBrandWrap: {
    position: 'absolute',
    left: 24,
    right: 24,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  compactBrandRow: {
    position: 'absolute',
    left: 20,
    right: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    zIndex: 2,
  },
  compactLogoTile: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactLogoImg: {
    width: '100%',
    height: '100%',
  },
  compactWordCol: {
    justifyContent: 'center',
    gap: 1,
  },
  compactBrandTitle: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 16.5,
    lineHeight: 19,
    letterSpacing: -0.25,
    includeFontPadding: false,
  },
  compactBrandTag: {
    color: '#CBD5E1',
    fontFamily: FONT_BOLD,
    fontSize: 8.5,
    letterSpacing: 1.3,
    includeFontPadding: false,
  },
  sheet: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    marginTop: -SHEET_OVERLAP,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    overflow: 'hidden',
  },
  headingWrap: {
    alignItems: 'center',
    paddingBottom: 4,
    paddingHorizontal: 24,
    gap: 5,
  },
  sheetHeading: {
    color: OFFICIAL_NAVY,
    fontFamily: FONT_BOLD,
    fontSize: 27,
    lineHeight: 32,
    letterSpacing: -0.4,
    textAlign: 'center',
    includeFontPadding: false,
  },
  sheetSub: {
    color: '#475569',
    fontFamily: FONT_REGULAR,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
    includeFontPadding: false,
  },
});
