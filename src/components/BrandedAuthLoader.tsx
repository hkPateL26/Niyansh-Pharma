import React, { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import Svg, { Circle } from 'react-native-svg';
import Animated, {
  Easing,
  cancelAnimation,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../context/ThemeContext';

interface BrandedAuthLoaderProps {
  visible: boolean;
  title?: string;
  subtitle?: string;
}

const FONT_REGULAR = 'PlusJakartaSans_400Regular';
const FONT_BOLD = 'PlusJakartaSans_700Bold';

function PulsingDot({ delay, color, active, reduced }: { delay: number; color: string; active: boolean; reduced: boolean }) {
  const opacity = useSharedValue(0.35);

  useEffect(() => {
    if (!active || reduced) {
      cancelAnimation(opacity);
      opacity.value = 0.7;
      return;
    }
    opacity.value = withDelay(
      delay,
      withRepeat(
        withSequence(
          withTiming(1, { duration: 420, easing: Easing.inOut(Easing.ease) }),
          withTiming(0.28, { duration: 420, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        false
      )
    );
    return () => {
      cancelAnimation(opacity);
    };
  }, [active, delay, opacity, reduced]);

  const dotStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return <Animated.View style={[styles.dot, { backgroundColor: color }, dotStyle]} />;
}

/**
 * Skyward-inspired full-screen animated loader.
 * Covers the screen cleanly (zero half-visible inputs or buttons behind it) with smooth 220ms fade.
 */
export function BrandedAuthLoader({
  visible,
  title = 'Logging you in',
  subtitle = 'Getting your wholesale desk ready',
}: BrandedAuthLoaderProps) {
  const { isDark } = useTheme();
  const reducedMotion = useReducedMotion();
  const [mounted, setMounted] = useState(visible);

  const overlayOpacity = useSharedValue(0);
  const outerRotate = useSharedValue(0);
  const innerRotate = useSharedValue(0);
  const markScale = useSharedValue(1);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      overlayOpacity.value = withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) });

      if (reducedMotion) {
        cancelAnimation(outerRotate);
        cancelAnimation(innerRotate);
        cancelAnimation(markScale);
        outerRotate.value = 0;
        innerRotate.value = 0;
        markScale.value = 1;
        return;
      }

      outerRotate.value = withRepeat(
        withTiming(360, { duration: 1400, easing: Easing.linear }),
        -1,
        false
      );
      innerRotate.value = withRepeat(
        withTiming(-360, { duration: 1800, easing: Easing.linear }),
        -1,
        false
      );
      markScale.value = withRepeat(
        withSequence(
          withTiming(1.04, { duration: 900, easing: Easing.inOut(Easing.sin) }),
          withTiming(0.94, { duration: 900, easing: Easing.inOut(Easing.sin) })
        ),
        -1,
        false
      );
    } else if (mounted) {
      cancelAnimation(outerRotate);
      cancelAnimation(innerRotate);
      cancelAnimation(markScale);
      overlayOpacity.value = withTiming(
        0,
        { duration: 200, easing: Easing.in(Easing.cubic) },
        (finished) => {
          if (finished) {
            runOnJS(setMounted)(false);
          }
        }
      );
    }

    return () => {
      cancelAnimation(outerRotate);
      cancelAnimation(innerRotate);
      cancelAnimation(markScale);
    };
  }, [innerRotate, markScale, mounted, outerRotate, overlayOpacity, reducedMotion, visible]);

  const overlayStyle = useAnimatedStyle(() => ({
    opacity: overlayOpacity.value,
  }));

  const outerRingStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${outerRotate.value}deg` }],
  }));

  const innerRingStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${innerRotate.value}deg` }],
  }));

  const markAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: markScale.value }],
  }));

  if (!mounted) return null;

  const bgColor = isDark ? '#071525' : '#FFFFFF';
  const trackColor = isDark ? 'rgba(56, 189, 248, 0.14)' : 'rgba(7, 34, 59, 0.08)';
  const innerArcColor = isDark ? '#38BDF8' : '#07223B';
  const titleColor = isDark ? '#F8FAFC' : '#07223B';
  const subtitleColor = isDark ? '#94A3B8' : '#64748B';
  const tileBg = isDark ? '#0F2238' : '#F4F7FB';

  return (
    <Modal visible={mounted} transparent animationType="none" statusBarTranslucent>
      <Animated.View style={[styles.fullscreen, { backgroundColor: bgColor }, overlayStyle]}>
        <StatusBar style={isDark ? 'light' : 'dark'} />

        <View style={styles.ringStage}>
          {/* Outer slow rotating Teal arc ring */}
          <Animated.View style={[styles.ringOuter, outerRingStyle]}>
            <Svg width={118} height={118} viewBox="0 0 118 118">
              <Circle
                cx={59}
                cy={59}
                r={52}
                stroke={trackColor}
                strokeWidth={4}
                fill="none"
              />
              <Circle
                cx={59}
                cy={59}
                r={52}
                stroke="#0D9488"
                strokeWidth={4}
                strokeLinecap="round"
                strokeDasharray="96 232"
                fill="none"
              />
            </Svg>
          </Animated.View>

          {/* Counter-rotating inner Navy / Sky thin arc ring */}
          <Animated.View style={[styles.ringInner, innerRingStyle]}>
            <Svg width={94} height={94} viewBox="0 0 94 94">
              <Circle
                cx={47}
                cy={47}
                r={42}
                stroke={innerArcColor}
                strokeWidth={2.5}
                strokeLinecap="round"
                strokeDasharray="52 212"
                fill="none"
              />
            </Svg>
          </Animated.View>

          {/* Gently breathing NP emblem */}
          <Animated.View style={[styles.markTile, { backgroundColor: tileBg }, markAnimStyle]}>
            <Image
              source={require('../../assets/np-mark.png')}
              style={styles.markImg}
              contentFit="contain"
            />
          </Animated.View>
        </View>

        <Text allowFontScaling={false} style={[styles.title, { color: titleColor }]}>
          {title}
        </Text>
        {subtitle ? (
          <Text allowFontScaling={false} style={[styles.subtitle, { color: subtitleColor }]}>
            {subtitle}
          </Text>
        ) : null}

        <View style={styles.dotsRow}>
          <PulsingDot delay={0} color="#0D9488" active={visible} reduced={reducedMotion} />
          <PulsingDot delay={160} color="#14B8A6" active={visible} reduced={reducedMotion} />
          <PulsingDot delay={320} color={innerArcColor} active={visible} reduced={reducedMotion} />
        </View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fullscreen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  ringStage: {
    width: 118,
    height: 118,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  ringOuter: {
    position: 'absolute',
    width: 118,
    height: 118,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringInner: {
    position: 'absolute',
    width: 94,
    height: 94,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markTile: {
    width: 58,
    height: 58,
    borderRadius: 17,
    padding: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markImg: {
    width: '100%',
    height: '100%',
  },
  title: {
    fontFamily: FONT_BOLD,
    fontSize: 19,
    letterSpacing: -0.3,
    textAlign: 'center',
    includeFontPadding: false,
  },
  subtitle: {
    fontFamily: FONT_REGULAR,
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 7,
    includeFontPadding: false,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    marginTop: 20,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
});
