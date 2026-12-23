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
import { NavyWaveHeader } from './NavyWaveHeader';
import { useSplashHandoff } from './AnimatedSplash';

export type AuthHeroMode = 'login' | 'register' | 'forgot' | 'pending-approval' | 'rejected';

const FONT_REGULAR = 'PlusJakartaSans_400Regular';
const FONT_BOLD = 'PlusJakartaSans_700Bold';
const OFFICIAL_NAVY = '#07223B';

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
  const { splashExiting } = useSplashHandoff();
  const reducedMotion = useReducedMotion();
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  const safeTop = Math.max(
    insets.top,
    Platform.OS === 'android' ? RNStatusBar.currentHeight || 0 : 0,
    24
  );

  const morph = useSharedValue(mode === 'register' ? 1 : 0);
  const sheetShiftY = useSharedValue(reducedMotion || splashExiting ? 0 : 18);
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

  // Subtle calm settle once splash begins revealing the Login screen (zero giant jump, zero wave cut)
  useEffect(() => {
    if (!splashExiting) return;
    if (reducedMotion) {
      sheetShiftY.value = 0;
      return;
    }
    sheetShiftY.value = withTiming(0, {
      duration: 280,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
    });
  }, [reducedMotion, sheetShiftY, splashExiting]);

  // Calm #07223B <-> #0A365C wave tint shift + title fade on Login <-> KYC Register <-> Forgot
  useEffect(() => {
    const target = mode === 'register' ? 1 : 0;
    if (reducedMotion) {
      morph.value = target;
      titleOpacity.value = 1;
      titleTranslateY.value = 0;
      return;
    }
    morph.value = withTiming(target, { duration: 240, easing: Easing.out(Easing.cubic) });
    titleOpacity.value = 0;
    titleTranslateY.value = 4;
    titleOpacity.value = withTiming(1, { duration: 180, easing: Easing.out(Easing.cubic) });
    titleTranslateY.value = withTiming(0, { duration: 180, easing: Easing.out(Easing.cubic) });
  }, [mode, morph, reducedMotion, titleOpacity, titleTranslateY]);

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
    <View style={styles.container}>
      {/* Unified website NavyWaveHeader (#07223B <-> #0A365C) extending seamlessly behind rounded corners */}
      <View
        style={[
          styles.hero,
          {
            paddingTop: safeTop + (keyboardOpen ? 10 : 18),
            paddingBottom: keyboardOpen ? 36 : 52,
          },
        ]}
      >
        <NavyWaveHeader animateSway fadeIn secondaryTintOpacity={morph} />

        {/* Official website NP mark on crisp white emblem tile + Niyansh Pharma wordmark */}
        <View style={styles.brandRow}>
          <View style={styles.logoTile}>
            <Image
              source={require('../../assets/np-mark.png')}
              style={styles.logoImg}
              contentFit="contain"
            />
          </View>
          <View style={styles.brandWordCol}>
            <Text allowFontScaling={false} style={styles.brandPrimary}>
              Niyansh Pharma
            </Text>
            {!keyboardOpen ? (
              <Text allowFontScaling={false} style={styles.brandTag}>
                CARE • QUALITY • TRUST
              </Text>
            ) : null}
          </View>
        </View>
      </View>

      {/* Pure crisp white sheet — NO fake gray drag handle bar */}
      <Animated.View style={[styles.sheet, sheetAnimStyle]}>
        {showHeading && !keyboardOpen ? (
          <Animated.View style={[styles.headingWrap, titleAnimStyle]}>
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
    alignItems: 'center',
    paddingHorizontal: 22,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    zIndex: 2,
  },
  logoTile: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    padding: 5,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#041424',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.16,
    shadowRadius: 8,
  },
  logoImg: {
    width: '100%',
    height: '100%',
  },
  brandWordCol: {
    justifyContent: 'center',
    gap: 2,
  },
  brandPrimary: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 20,
    lineHeight: 23,
    letterSpacing: -0.3,
    includeFontPadding: false,
  },
  brandTag: {
    color: '#CBD5E1',
    fontFamily: FONT_BOLD,
    fontSize: 9.5,
    letterSpacing: 1.5,
    includeFontPadding: false,
  },
  sheet: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    marginTop: -28,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    overflow: 'hidden',
  },
  headingWrap: {
    alignItems: 'center',
    paddingTop: 24,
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
