import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

interface AnimatedSplashProps {
  /** True once fonts + initial auth hydration have settled. */
  isReady?: boolean;
  onFinish: () => void;
}

const FONT_REGULAR = 'PlusJakartaSans_400Regular';
const FONT_SEMIBOLD = 'PlusJakartaSans_600SemiBold';
const FONT_BOLD = 'PlusJakartaSans_700Bold';
const ACCENT_LINE_WIDTH = 166;

/**
 * Full-screen edge-to-edge #07223B Deep Navy launch screen matching the native Android splash.
 * No giant circle glow, no royal blue, no spinner — plays a crisp ~1.1s Duet-style lockup
 * and cross-fades cleanly once hydration + auth complete.
 */
export function AnimatedSplash({ isReady = true, onFinish }: AnimatedSplashProps) {
  const reducedMotion = useReducedMotion();
  const [sequenceDone, setSequenceDone] = useState(false);
  const finishedRef = useRef(false);

  const containerOpacity = useSharedValue(1);
  const markScale = useSharedValue(reducedMotion ? 1 : 0.72);
  const markOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const markShiftX = useSharedValue(0);
  const wordOpacity = useSharedValue(0);
  const wordShiftX = useSharedValue(reducedMotion ? 0 : 12);
  const lineShiftX = useSharedValue(reducedMotion ? 0 : -ACCENT_LINE_WIDTH);
  const subtitleOpacity = useSharedValue(0);
  const subtitleShiftY = useSharedValue(reducedMotion ? 0 : 6);

  const fireFinish = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onFinish();
  };

  useEffect(() => {
    if (reducedMotion) {
      markOpacity.value = 1;
      markScale.value = 1;
      wordOpacity.value = withTiming(1, { duration: 180, easing: Easing.out(Easing.cubic) });
      lineShiftX.value = 0;
      subtitleOpacity.value = withDelay(60, withTiming(1, { duration: 180, easing: Easing.out(Easing.cubic) }));
      const t = setTimeout(() => setSequenceDone(true), 600);
      return () => clearTimeout(t);
    }

    // 1) Crisp NP logo mark pops in gently at center (0.72 -> 1.0, smooth spring)
    markOpacity.value = withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) });
    markScale.value = withSpring(1, { damping: 16, stiffness: 195, mass: 0.85 });

    // 2) Mark glides gently left while "Niyansh Pharma" wordmark fades & slides in beside it
    markShiftX.value = withDelay(
      270,
      withSpring(-4, { damping: 18, stiffness: 200 })
    );
    wordOpacity.value = withDelay(
      290,
      withTiming(1, { duration: 260, easing: Easing.out(Easing.cubic) })
    );
    wordShiftX.value = withDelay(
      290,
      withTiming(0, { duration: 280, easing: Easing.out(Easing.cubic) })
    );

    // 3) Thin teal accent line (#0D9488) sweeps smoothly beneath the wordmark + subtitle fades in
    lineShiftX.value = withDelay(
      520,
      withTiming(0, { duration: 360, easing: Easing.out(Easing.cubic) })
    );
    subtitleOpacity.value = withDelay(
      600,
      withTiming(1, { duration: 280, easing: Easing.out(Easing.cubic) })
    );
    subtitleShiftY.value = withDelay(
      600,
      withTiming(0, { duration: 280, easing: Easing.out(Easing.cubic) })
    );

    // ~1.1s display window before permitting clean cross-fade exit
    const doneTimer = setTimeout(() => setSequenceDone(true), 1100);
    // Safety cap so a stalled auth check can never hold the user on splash
    const safetyTimer = setTimeout(() => {
      setSequenceDone(true);
      containerOpacity.value = withTiming(0, { duration: 240, easing: Easing.out(Easing.cubic) }, (ok) => {
        if (ok) runOnJS(fireFinish)();
      });
    }, 3200);

    return () => {
      clearTimeout(doneTimer);
      clearTimeout(safetyTimer);
    };
  }, [
    containerOpacity,
    lineShiftX,
    markOpacity,
    markScale,
    markShiftX,
    reducedMotion,
    subtitleOpacity,
    subtitleShiftY,
    wordOpacity,
    wordShiftX,
  ]);

  // 4) Single smooth cross-fade out once sequence and app readiness settle
  useEffect(() => {
    if (!sequenceDone || !isReady || finishedRef.current) return;
    containerOpacity.value = withTiming(
      0,
      { duration: 260, easing: Easing.out(Easing.cubic) },
      (finished) => {
        if (finished) {
          runOnJS(fireFinish)();
        }
      }
    );
  }, [containerOpacity, isReady, sequenceDone]);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: containerOpacity.value,
  }));

  const markStyle = useAnimatedStyle(() => ({
    opacity: markOpacity.value,
    transform: [{ translateX: markShiftX.value }, { scale: markScale.value }],
  }));

  const wordStyle = useAnimatedStyle(() => ({
    opacity: wordOpacity.value,
    transform: [{ translateX: wordShiftX.value }],
  }));

  const lineSweepStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: lineShiftX.value }],
  }));

  const subtitleStyle = useAnimatedStyle(() => ({
    opacity: subtitleOpacity.value,
    transform: [{ translateY: subtitleShiftY.value }],
  }));

  return (
    <Animated.View style={[styles.container, containerStyle]} pointerEvents="auto">
      <StatusBar style="light" />
      <View style={styles.center}>
        <View style={styles.brandRow}>
          <Animated.View style={[styles.markTile, markStyle]}>
            <Image
              source={require('../../assets/np-mark.png')}
              style={styles.markImg}
              contentFit="contain"
            />
          </Animated.View>

          <Animated.View style={[styles.wordWrap, wordStyle]}>
            <Text allowFontScaling={false} style={styles.wordPrimary}>
              Niyansh
            </Text>
            <Text allowFontScaling={false} style={styles.wordAccent}>
              Pharma
            </Text>
          </Animated.View>
        </View>

        <View style={styles.accentLineTrack}>
          <Animated.View style={[styles.accentLineFill, lineSweepStyle]} />
        </View>

        <Animated.Text allowFontScaling={false} style={[styles.subtitle, subtitleStyle]}>
          Direct Wholesale • Faster Dispatch
        </Animated.Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#07223B',
    zIndex: 9999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  markTile: {
    width: 60,
    height: 60,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    padding: 7,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 6,
  },
  markImg: {
    width: '100%',
    height: '100%',
  },
  wordWrap: {
    flexDirection: 'column',
    justifyContent: 'center',
  },
  wordPrimary: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 28,
    lineHeight: 31,
    letterSpacing: -0.5,
    includeFontPadding: false,
  },
  wordAccent: {
    color: '#2DD4BF',
    fontFamily: FONT_SEMIBOLD,
    fontSize: 13.5,
    letterSpacing: 3.4,
    textTransform: 'uppercase',
    marginTop: 2,
    includeFontPadding: false,
  },
  accentLineTrack: {
    width: ACCENT_LINE_WIDTH,
    height: 2,
    borderRadius: 1,
    overflow: 'hidden',
    backgroundColor: 'rgba(13, 148, 136, 0.22)',
    marginTop: 18,
  },
  accentLineFill: {
    width: ACCENT_LINE_WIDTH,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#0D9488',
  },
  subtitle: {
    color: 'rgba(226, 232, 240, 0.84)',
    fontFamily: FONT_REGULAR,
    fontSize: 12.5,
    letterSpacing: 0.35,
    marginTop: 12,
    includeFontPadding: false,
  },
});
