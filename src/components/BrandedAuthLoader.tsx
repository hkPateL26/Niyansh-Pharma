import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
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
const FONT_SEMIBOLD = 'PlusJakartaSans_600SemiBold';

function PulsingDot({ delay, color, active, reduced }: { delay: number; color: string; active: boolean; reduced: boolean }) {
  const opacity = useSharedValue(0.32);

  useEffect(() => {
    if (!active || reduced) {
      cancelAnimation(opacity);
      opacity.value = 0.65;
      return;
    }
    opacity.value = withDelay(
      delay,
      withRepeat(
        withSequence(
          withTiming(1, { duration: 400, easing: Easing.inOut(Easing.ease) }),
          withTiming(0.25, { duration: 400, easing: Easing.inOut(Easing.ease) })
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
 * Compact full-screen animated loader featuring refined 72dp orbiting Teal/Navy arcs
 * around a transparent NP mark (no enclosing white square/circle box).
 */
export function BrandedAuthLoader({
  visible,
  title = 'Logging you in',
  subtitle = 'Getting your wholesale desk ready',
}: BrandedAuthLoaderProps) {
  const { isDark } = useTheme();
  const reducedMotion = useReducedMotion();
  const [mounted, setMounted] = useState(visible);
  const wasMountedRef = useRef(visible);
  const unmountTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const overlayOpacity = useSharedValue(0);
  const outerRotate = useSharedValue(0);
  const innerRotate = useSharedValue(0);
  const markScale = useSharedValue(1);

  useEffect(() => {
    if (unmountTimerRef.current) {
      clearTimeout(unmountTimerRef.current);
      unmountTimerRef.current = null;
    }

    if (visible) {
      wasMountedRef.current = true;
      setMounted(true);
      overlayOpacity.value = withTiming(1, { duration: 200, easing: Easing.out(Easing.cubic) });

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
        withTiming(360, { duration: 1350, easing: Easing.linear }),
        -1,
        false
      );
      innerRotate.value = withRepeat(
        withTiming(-360, { duration: 1750, easing: Easing.linear }),
        -1,
        false
      );
      markScale.value = withRepeat(
        withSequence(
          withTiming(1.04, { duration: 900, easing: Easing.inOut(Easing.sin) }),
          withTiming(0.95, { duration: 900, easing: Easing.inOut(Easing.sin) })
        ),
        -1,
        false
      );
    } else if (wasMountedRef.current) {
      cancelAnimation(outerRotate);
      cancelAnimation(innerRotate);
      cancelAnimation(markScale);
      overlayOpacity.value = withTiming(
        0,
        { duration: 190, easing: Easing.in(Easing.cubic) },
        (finished) => {
          if (finished) {
            runOnJS(setMounted)(false);
          }
        }
      );
      unmountTimerRef.current = setTimeout(() => {
        wasMountedRef.current = false;
        setMounted(false);
        unmountTimerRef.current = null;
      }, 260);
    }

    return () => {
      cancelAnimation(outerRotate);
      cancelAnimation(innerRotate);
      cancelAnimation(markScale);
      if (unmountTimerRef.current) {
        clearTimeout(unmountTimerRef.current);
        unmountTimerRef.current = null;
      }
    };
  }, [innerRotate, markScale, outerRotate, overlayOpacity, reducedMotion, visible]);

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

  const bgColor = isDark ? '#07111E' : '#FFFFFF';
  const trackColor = isDark ? 'rgba(56, 189, 248, 0.14)' : 'rgba(7, 34, 59, 0.08)';
  const innerArcColor = isDark ? '#38BDF8' : '#07223B';
  const titleColor = isDark ? '#F8FAFC' : '#07223B';
  const subtitleColor = isDark ? '#94A3B8' : '#64748B';

  return (
    <Animated.View
      pointerEvents={visible ? 'auto' : 'none'}
      style={[
        StyleSheet.absoluteFill,
        styles.fullscreen,
        { backgroundColor: bgColor, zIndex: 99999, elevation: 99999 },
        overlayStyle,
      ]}
    >
      {visible ? <StatusBar style={isDark ? 'light' : 'dark'} /> : null}

      <View style={styles.ringStage}>
          {/* Outer rotating Teal arc ring (72dp) */}
          <Animated.View style={[styles.ringOuter, outerRingStyle]}>
            <Svg width={72} height={72} viewBox="0 0 72 72">
              <Circle
                cx={36}
                cy={36}
                r={32}
                stroke={trackColor}
                strokeWidth={2.8}
                fill="none"
              />
              <Circle
                cx={36}
                cy={36}
                r={32}
                stroke="#0D9488"
                strokeWidth={2.8}
                strokeLinecap="round"
                strokeDasharray="60 142"
                fill="none"
              />
            </Svg>
          </Animated.View>

          {/* Counter-rotating inner Navy / Sky thin arc ring */}
          <Animated.View style={[styles.ringInner, innerRingStyle]}>
            <Svg width={56} height={56} viewBox="0 0 56 56">
              <Circle
                cx={28}
                cy={28}
                r={25}
                stroke={innerArcColor}
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeDasharray="34 124"
                fill="none"
              />
            </Svg>
          </Animated.View>

          {/* Transparent NP emblem with NO enclosing box/card/circle */}
          <Animated.View style={[styles.markWrap, markAnimStyle]}>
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
        <PulsingDot delay={160} color="#0D9488" active={visible} reduced={reducedMotion} />
        <PulsingDot delay={320} color={innerArcColor} active={visible} reduced={reducedMotion} />
      </View>
    </Animated.View>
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
    width: 72,
    height: 72,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  ringOuter: {
    position: 'absolute',
    width: 72,
    height: 72,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringInner: {
    position: 'absolute',
    width: 56,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markWrap: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markImg: {
    width: '100%',
    height: '100%',
  },
  title: {
    fontFamily: FONT_SEMIBOLD,
    fontSize: 16,
    letterSpacing: -0.2,
    textAlign: 'center',
    includeFontPadding: false,
  },
  subtitle: {
    fontFamily: FONT_REGULAR,
    fontSize: 12.5,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: 5,
    includeFontPadding: false,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 14,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
});
