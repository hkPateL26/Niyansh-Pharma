import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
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

/**
 * Full-screen #07223B brand splash matching the native launch background (zero white flash).
 * Plays a crisp ~1.3s 60fps intro sequence and cross-fades out once hydration + auth complete.
 */
export function AnimatedSplash({ isReady = true, onFinish }: AnimatedSplashProps) {
  const reducedMotion = useReducedMotion();
  const [sequenceDone, setSequenceDone] = useState(false);
  const finishedRef = useRef(false);

  const containerOpacity = useSharedValue(1);
  const markScale = useSharedValue(reducedMotion ? 1 : 0.6);
  const markOpacity = useSharedValue(0);
  const markShiftX = useSharedValue(0);
  const wordOpacity = useSharedValue(0);
  const wordShiftX = useSharedValue(reducedMotion ? 0 : 14);
  const taglineOpacity = useSharedValue(0);
  const taglineShiftY = useSharedValue(reducedMotion ? 0 : 6);

  const fireFinish = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onFinish();
  };

  useEffect(() => {
    if (reducedMotion) {
      markOpacity.value = withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) });
      wordOpacity.value = withDelay(80, withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) }));
      taglineOpacity.value = withDelay(160, withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) }));
      const t = setTimeout(() => setSequenceDone(true), 700);
      return () => clearTimeout(t);
    }

    // a) NP mark scales in (0.6 -> 1.0, spring)
    markOpacity.value = withTiming(1, { duration: 260, easing: Easing.out(Easing.cubic) });
    markScale.value = withSpring(1, { damping: 14, stiffness: 185, mass: 0.9 });

    // b) Mark gently shifts left while wordmark fades/slides in beside it
    markShiftX.value = withDelay(
      340,
      withSpring(-6, { damping: 18, stiffness: 190 })
    );
    wordOpacity.value = withDelay(
      360,
      withTiming(1, { duration: 300, easing: Easing.out(Easing.cubic) })
    );
    wordShiftX.value = withDelay(
      360,
      withTiming(0, { duration: 320, easing: Easing.out(Easing.cubic) })
    );

    // c) Tagline fades in
    taglineOpacity.value = withDelay(
      640,
      withTiming(1, { duration: 300, easing: Easing.out(Easing.cubic) })
    );
    taglineShiftY.value = withDelay(
      640,
      withTiming(0, { duration: 300, easing: Easing.out(Easing.cubic) })
    );

    // Minimum ~1.25s display window before permitting exit
    const doneTimer = setTimeout(() => setSequenceDone(true), 1250);
    // Safety cap so a stalled auth check can never trap the user on splash
    const safetyTimer = setTimeout(() => {
      setSequenceDone(true);
      containerOpacity.value = withTiming(0, { duration: 260, easing: Easing.out(Easing.cubic) }, (ok) => {
        if (ok) runOnJS(fireFinish)();
      });
    }, 3600);

    return () => {
      clearTimeout(doneTimer);
      clearTimeout(safetyTimer);
    };
  }, [
    containerOpacity,
    markOpacity,
    markScale,
    markShiftX,
    reducedMotion,
    taglineOpacity,
    taglineShiftY,
    wordOpacity,
    wordShiftX,
  ]);

  // d) Cross-fade out smoothly once both intro sequence AND app hydration/auth check complete
  useEffect(() => {
    if (!sequenceDone || !isReady || finishedRef.current) return;
    containerOpacity.value = withTiming(
      0,
      { duration: 300, easing: Easing.out(Easing.cubic) },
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

  const taglineStyle = useAnimatedStyle(() => ({
    opacity: taglineOpacity.value,
    transform: [{ translateY: taglineShiftY.value }],
  }));

  return (
    <Animated.View style={[styles.container, containerStyle]} pointerEvents="auto">
      <View style={styles.subtleGlow} />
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

        <Animated.Text allowFontScaling={false} style={[styles.tagline, taglineStyle]}>
          Direct Wholesale. Faster Dispatch.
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
  subtleGlow: {
    position: 'absolute',
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: 'rgba(13, 148, 136, 0.14)',
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  markTile: {
    width: 66,
    height: 66,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    padding: 8,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 18,
    elevation: 10,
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
    fontSize: 30,
    lineHeight: 33,
    letterSpacing: -0.6,
    includeFontPadding: false,
  },
  wordAccent: {
    color: '#2DD4BF',
    fontFamily: FONT_SEMIBOLD,
    fontSize: 16,
    letterSpacing: 3.2,
    textTransform: 'uppercase',
    marginTop: 1,
    includeFontPadding: false,
  },
  tagline: {
    color: 'rgba(226, 232, 240, 0.82)',
    fontFamily: FONT_REGULAR,
    fontSize: 13.5,
    letterSpacing: 0.3,
    marginTop: 18,
    includeFontPadding: false,
  },
});
