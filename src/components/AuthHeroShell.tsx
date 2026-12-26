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
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { NavyWaveHeader } from './NavyWaveHeader';
import { useSplashHandoff } from './AnimatedSplash';
import { useTheme } from '../context/ThemeContext';

export type AuthHeroMode = 'login' | 'register' | 'forgot' | 'pending-approval' | 'rejected';

const FONT_REGULAR = 'PlusJakartaSans_400Regular';
const FONT_BOLD = 'PlusJakartaSans_700Bold';
const OFFICIAL_NAVY = '#07223B';
const HERO_EASE = Easing.bezier(0.22, 1, 0.36, 1);
const SHEET_OVERLAP = 28;
const LOGO_ASPECT = 288 / 360;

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
  const { colors } = useTheme();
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

  // Single transparent splash-logo.png geometry (ZERO box/tile, smooth scale + translateX/Y morph)
  const heroLogoW = getHeroLogoWidth(screenWidth);
  const heroLogoH = heroLogoW * LOGO_ASPECT;
  const expandedLogoCenterY = safeTop + (expandedHeroH - SHEET_OVERLAP - safeTop) / 2;
  const compactLogoScale = keyboardOpen
    ? Math.max(0.32, Math.min(0.42, 50 / heroLogoH))
    : Math.max(0.46, Math.min(0.56, (compactHeroH - safeTop - SHEET_OVERLAP - 6) / heroLogoH));
  const compactLogoCenterY = keyboardOpen
    ? safeTop + (compactHeroH - SHEET_OVERLAP - safeTop) / 2
    : safeTop + (compactHeroH - SHEET_OVERLAP - safeTop) / 2;

  const targetLogoScale = isCompact ? compactLogoScale : 1;
  const targetLogoTranslateY = isCompact ? compactLogoCenterY - expandedLogoCenterY : 0;
  // Slightly left-align on Register/Keyboard? Actually keeping it cleanly centered looks super balanced with zero crop;
  // subtle X shift of 0 keeps symmetry matching Login & AnimatedSplash glide 1:1.
  const targetLogoTranslateX = 0;

  const heroHeight = useSharedValue(targetHeroH);
  const logoScale = useSharedValue(targetLogoScale);
  const logoTranslateX = useSharedValue(targetLogoTranslateX);
  const logoTranslateY = useSharedValue(targetLogoTranslateY);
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

  // Animate Hero height & single transparent logo morph smoothly between ~41% Login and ~18% Register (340ms)
  useEffect(() => {
    const nextTint = mode === 'register' ? 1 : 0;
    if (reducedMotion) {
      heroHeight.value = targetHeroH;
      logoScale.value = targetLogoScale;
      logoTranslateX.value = targetLogoTranslateX;
      logoTranslateY.value = targetLogoTranslateY;
      morph.value = nextTint;
      return;
    }
    heroHeight.value = withTiming(targetHeroH, { duration: 340, easing: HERO_EASE });
    logoScale.value = withSpring(targetLogoScale, { damping: 18, stiffness: 180, mass: 0.85 });
    logoTranslateX.value = withSpring(targetLogoTranslateX, { damping: 18, stiffness: 180, mass: 0.85 });
    logoTranslateY.value = withSpring(targetLogoTranslateY, { damping: 18, stiffness: 180, mass: 0.85 });
    morph.value = withTiming(nextTint, { duration: 280, easing: Easing.out(Easing.cubic) });
  }, [
    heroHeight,
    logoScale,
    logoTranslateX,
    logoTranslateY,
    mode,
    morph,
    reducedMotion,
    targetHeroH,
    targetLogoScale,
    targetLogoTranslateX,
    targetLogoTranslateY,
  ]);

  // Smooth calm sheet & logo settle once splash fades out (zero jump, zero text overlap)
  useEffect(() => {
    if (!splashExiting) return;
    if (reducedMotion) {
      sheetShiftY.value = 0;
      return;
    }
    sheetShiftY.value = withSpring(0, { damping: 20, stiffness: 200, mass: 0.85 });
    if (!isCompact) {
      logoScale.value = withSpring(1, { damping: 16, stiffness: 185, mass: 0.82 });
    }
  }, [isCompact, logoScale, reducedMotion, sheetShiftY, splashExiting]);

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

  const logoMorphStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: logoTranslateX.value },
      { translateY: logoTranslateY.value },
      { scale: logoScale.value },
    ],
  }));

  const sheetAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: sheetShiftY.value }],
  }));

  const titleAnimStyle = useAnimatedStyle(() => ({
    opacity: titleOpacity.value,
    transform: [{ translateY: titleTranslateY.value }],
  }));

  const copy = getSheetCopy(mode, hasLoggedInBefore);
  const showHeading = mode === 'login' || mode === 'register' || mode === 'forgot';

  return (
    <View style={[styles.container, { backgroundColor: colors.surface }]}>
      {/* Dynamic proportional NavyWaveHeader (#07223B <-> #0A365C) */}
      <Animated.View style={[styles.hero, heroAnimStyle]}>
        <NavyWaveHeader animateSway fadeIn secondaryTintOpacity={morph} />

        {/* Single transparent official splash-logo.png smoothly morphed across Login / Register / Keyboard */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.brandAnchor,
            {
              top: expandedLogoCenterY - heroLogoH / 2,
              left: (screenWidth - heroLogoW) / 2,
              width: heroLogoW,
              height: heroLogoH,
            },
            logoMorphStyle,
          ]}
        >
          <Image
            source={require('../../assets/splash-logo.png')}
            style={{ width: heroLogoW, height: heroLogoH }}
            contentFit="contain"
          />
        </Animated.View>
      </Animated.View>

      {/* Theme-aware rounded bottom sheet — fills remaining height edge-to-edge */}
      <Animated.View style={[styles.sheet, { backgroundColor: colors.surface }, sheetAnimStyle]}>
        {showHeading && !keyboardOpen ? (
          <Animated.View
            style={[
              styles.headingWrap,
              { paddingTop: mode === 'register' ? 18 : 24 },
              titleAnimStyle,
            ]}
          >
            <Text
              allowFontScaling={false}
              numberOfLines={1}
              style={[styles.sheetHeading, { color: colors.text }]}
            >
              {copy.title}
            </Text>
            <Text
              allowFontScaling={false}
              numberOfLines={1}
              style={[styles.sheetSub, { color: colors.textMuted }]}
            >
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
  brandAnchor: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  sheet: {
    flex: 1,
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
    fontFamily: FONT_BOLD,
    fontSize: 27,
    lineHeight: 32,
    letterSpacing: -0.4,
    textAlign: 'center',
    includeFontPadding: false,
  },
  sheetSub: {
    fontFamily: FONT_REGULAR,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
    includeFontPadding: false,
  },
});
