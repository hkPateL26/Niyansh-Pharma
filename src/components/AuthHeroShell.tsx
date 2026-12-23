import React, { useEffect, useState } from 'react';
import {
  Keyboard,
  Platform,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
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
import { useTheme } from '../context/ThemeContext';
import { NavyWaveHeader } from './NavyWaveHeader';
import { useSplashHandoff } from './AnimatedSplash';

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
  const { isDark } = useTheme();
  const { splashExiting } = useSplashHandoff();
  const reducedMotion = useReducedMotion();
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  const safeTop = Math.max(
    insets.top,
    Platform.OS === 'android' ? RNStatusBar.currentHeight || 0 : 0,
    24
  );

  const morph = useSharedValue(mode === 'register' ? 1 : 0);
  const copyOpacity = useSharedValue(1);
  const copyTranslateY = useSharedValue(0);
  const sheetProgress = useSharedValue(reducedMotion || splashExiting ? 1 : 0);

  // Seamless shared-element settle as splash cross-fades out (zero bounce, zero ghosting)
  useEffect(() => {
    if (!splashExiting) return;
    if (reducedMotion) {
      sheetProgress.value = 1;
      return;
    }
    sheetProgress.value = withTiming(1, {
      duration: 420,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
    });
  }, [reducedMotion, sheetProgress, splashExiting]);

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

  // Calm #07223B <-> #0A365C tint shift + subtle headline fade
  useEffect(() => {
    const target = mode === 'register' ? 1 : 0;
    if (reducedMotion) {
      morph.value = target;
      copyOpacity.value = 1;
      copyTranslateY.value = 0;
      return;
    }
    morph.value = withTiming(target, {
      duration: 240,
      easing: Easing.out(Easing.cubic),
    });
    copyOpacity.value = 0;
    copyTranslateY.value = 4;
    copyOpacity.value = withTiming(1, { duration: 180, easing: Easing.out(Easing.cubic) });
    copyTranslateY.value = withTiming(0, { duration: 180, easing: Easing.out(Easing.cubic) });
  }, [copyOpacity, copyTranslateY, mode, morph, reducedMotion]);

  const copyAnimStyle = useAnimatedStyle(() => ({
    opacity: copyOpacity.value,
    transform: [{ translateY: copyTranslateY.value }],
  }));

  const sheetAnimStyle = useAnimatedStyle(() => ({
    opacity: sheetProgress.value,
    transform: [{ translateY: (1 - sheetProgress.value) * 42 }],
  }));

  const copy = getHeroCopy(mode, hasLoggedInBefore);

  return (
    <View style={styles.container}>
      {/* Full-bleed edge-to-edge hero reusing unified NavyWaveHeader (#07223B <-> #0A365C) */}
      <View
        style={[
          styles.hero,
          {
            paddingTop: safeTop + (keyboardOpen ? 10 : 14),
            paddingBottom: keyboardOpen ? 28 : 42,
          },
        ]}
      >
        <NavyWaveHeader animateSway fadeIn secondaryTintOpacity={morph} />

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

      {/* Rock-steady rounded bottom sheet matching website surface tokens (#FFFFFF / #0C1727) */}
      <Animated.View
        style={[
          styles.sheet,
          {
            backgroundColor: isDark ? '#0C1727' : '#FFFFFF',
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
    backgroundColor: '#07223B',
  },
  hero: {
    width: '100%',
    overflow: 'hidden',
    position: 'relative',
    paddingHorizontal: 22,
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
