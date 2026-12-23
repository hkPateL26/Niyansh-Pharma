import React, { useCallback } from 'react';
import {
  Platform,
  StatusBar as RNStatusBar,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import Animated, {
  Easing,
  SharedValue,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

export function useSafeHeaderTop(extra = 10): number {
  const insets = useSafeAreaInsets();
  const base = Math.max(
    insets.top,
    Platform.OS === 'android' ? RNStatusBar.currentHeight || 0 : 0
  );
  return base + extra;
}

export interface NavyWaveHeaderProps {
  /** Tighter wave curves for compact inner screen top bars. */
  compact?: boolean;
  /** Gentle calm 6000ms horizontal breathing sway (respects reduced motion). */
  animateSway?: boolean;
  /** Subtle 220ms opacity entrance on mount/focus. */
  fadeIn?: boolean;
  /** Optional tint overlay opacity (0 = #07223B Navy, 1 = #0A365C Corporate Blue). */
  secondaryTintOpacity?: SharedValue<number>;
}

/**
 * Full-bleed responsive Navy header SVG wave backdrop matching frontend/src/index.css tokens:
 * Base #07223B, secondary #0A365C, translucent #0D9488 @ 14-22% & #38BDF8 @ 8-12%.
 * Overscanned horizontally using useWindowDimensions so zero edges ever clip.
 */
export function NavyWaveHeader({
  compact = false,
  animateSway = false,
  fadeIn = false,
  secondaryTintOpacity,
}: NavyWaveHeaderProps) {
  const { width: screenWidth } = useWindowDimensions();
  const reducedMotion = useReducedMotion();

  const waveWidth = screenWidth * 1.4;
  const waveLeft = -screenWidth * 0.2;

  const opacity = useSharedValue(fadeIn && !reducedMotion ? 0 : 1);
  const drift = useSharedValue(0);

  useFocusEffect(
    useCallback(() => {
      if (reducedMotion) {
        opacity.value = 1;
        drift.value = 0;
        return;
      }

      if (fadeIn) {
        opacity.value = 0;
        opacity.value = withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) });
      } else {
        opacity.value = 1;
      }

      if (animateSway) {
        drift.value = -8;
        drift.value = withRepeat(
          withTiming(8, { duration: 6000, easing: Easing.inOut(Easing.sin) }),
          -1,
          true
        );
      }

      return () => {
        cancelAnimation(drift);
      };
    }, [animateSway, drift, fadeIn, opacity, reducedMotion])
  );

  const layer1Style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateX: drift.value }],
  }));

  const layer2Style = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateX: -drift.value * 0.65 }],
  }));

  const tintStyle = useAnimatedStyle(() => ({
    opacity: secondaryTintOpacity ? secondaryTintOpacity.value : 0,
  }));

  const waveBox = {
    position: 'absolute' as const,
    top: 0,
    bottom: 0,
    left: waveLeft,
    width: waveWidth,
  };

  return (
    <View pointerEvents="none" style={styles.root}>
      {secondaryTintOpacity ? (
        <Animated.View style={[StyleSheet.absoluteFill, styles.secondaryTint, tintStyle]} />
      ) : null}

      {/* Back teal wave (#0D9488 @ 16-20%) */}
      <Animated.View style={[waveBox, layer1Style]}>
        <Svg
          width="100%"
          height="100%"
          viewBox="0 0 420 180"
          preserveAspectRatio="none"
        >
          <Path
            d={
              compact
                ? 'M 0 68 C 95 14, 210 116, 330 42 C 370 18, 400 28, 420 20 L 420 180 L 0 180 Z'
                : 'M 0 74 C 90 22, 185 112, 305 48 C 355 22, 392 34, 420 24 L 420 180 L 0 180 Z'
            }
            fill="#0D9488"
            fillOpacity={compact ? 0.16 : 0.20}
          />
        </Svg>
      </Animated.View>

      {/* Mid sky-blue subtle crest (#38BDF8 @ 8-12%) */}
      <Animated.View style={[waveBox, layer2Style]}>
        <Svg
          width="100%"
          height="100%"
          viewBox="0 0 420 180"
          preserveAspectRatio="none"
        >
          <Path
            d={
              compact
                ? 'M 0 116 C 115 62, 240 132, 420 52 L 420 180 L 0 180 Z'
                : 'M 0 120 C 110 62, 225 130, 345 68 C 382 48, 404 44, 420 38 L 420 180 L 0 180 Z'
            }
            fill="#38BDF8"
            fillOpacity={compact ? 0.08 : 0.11}
          />
        </Svg>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: '#07223B',
    overflow: 'hidden',
  },
  secondaryTint: {
    backgroundColor: '#0A365C',
  },
});
