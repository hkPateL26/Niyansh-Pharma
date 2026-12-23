import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { triggerLightHaptic } from '../utils/haptics';

const AnimatedPath = Animated.createAnimatedComponent(Path);

const FONT_REGULAR = 'PlusJakartaSans_400Regular';
const FONT_SEMIBOLD = 'PlusJakartaSans_600SemiBold';
const FONT_BOLD = 'PlusJakartaSans_700Bold';

const MONO_WIDTH = 152;
const MONO_HEIGHT = 96;
const ACCENT_LINE_WIDTH = 196;

// Bespoke geometric N -> P interlocking ribbon paths (echoing assets/np-mark.png)
const N_RIBBON_PATH =
  'M 22 92 L 22 34 C 22 24, 30 22, 36 30 L 60 68 C 66 77, 71 74, 76 62 C 83 45, 90 29, 98 15';
const P_RIBBON_PATH =
  'M 62 87 C 75 102, 103 98, 111 74 L 111 36 C 111 29, 116 26, 125 26 L 142 26 C 162 26, 162 62, 142 62 L 117 62';

// Measured arc lengths + round-cap safety margin
const N_PATH_LEN = 208;
const P_PATH_LEN = 222;
const SHEEN_SEG = 46;

const DRAW_EASE = Easing.bezier(0.22, 1, 0.36, 1);

interface SplashHandoffContextValue {
  /** True once the splash's solid backdrop begins fading out (after lockup fades to 0). */
  splashExiting: boolean;
}

const SplashHandoffContext = createContext<SplashHandoffContextValue>({
  splashExiting: true,
});

export function SplashHandoffProvider({
  splashExiting,
  children,
}: {
  splashExiting: boolean;
  children: React.ReactNode;
}) {
  return (
    <SplashHandoffContext.Provider value={{ splashExiting }}>
      {children}
    </SplashHandoffContext.Provider>
  );
}

export function useSplashHandoff() {
  return useContext(SplashHandoffContext);
}

interface AnimatedSplashProps {
  /** True once fonts + initial auth hydration have settled. */
  isReady?: boolean;
  /** Controls brisk returning-chemist timing vs full auth handoff. */
  isAuthenticated?: boolean;
  /** Fires strictly AFTER the centered NP lockup has faded out, as the solid backdrop reveals the app. */
  onExitStart?: () => void;
  onFinish: () => void;
}

/**
 * 100% solid opaque #07223B Deep Navy NP Ribbon-Draw splash with strict 2-stage exit:
 *   Stage 1: fade centered NP lockup + wordmark to 0 (scale 1 -> 0.96, 160ms) on solid Navy
 *   Stage 2: ONLY then fade solid #07223B backdrop out (220ms) — zero overlap or ghosting.
 */
export function AnimatedSplash({
  isReady = true,
  isAuthenticated = false,
  onExitStart,
  onFinish,
}: AnimatedSplashProps) {
  const reducedMotion = useReducedMotion();
  const [sequenceDone, setSequenceDone] = useState(false);
  const [exiting, setExiting] = useState(false);
  const finishedRef = useRef(false);
  const exitStartedRef = useRef(false);
  const backdropFadeStartedRef = useRef(false);
  const hapticFiredRef = useRef(false);
  const isAuthenticatedRef = useRef(isAuthenticated);
  isAuthenticatedRef.current = isAuthenticated;

  const containerOpacity = useSharedValue(1);
  const lockupOpacity = useSharedValue(1);
  const lockupScale = useSharedValue(1);
  const nOffset = useSharedValue(reducedMotion ? 0 : N_PATH_LEN);
  const pOffset = useSharedValue(reducedMotion ? 0 : P_PATH_LEN);
  const leafOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const leafScale = useSharedValue(reducedMotion ? 1 : 0.4);
  const sheenNProgress = useSharedValue(0);
  const sheenPProgress = useSharedValue(0);
  const sheenOpacity = useSharedValue(0);
  const wordOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const wordShiftX = useSharedValue(reducedMotion ? 0 : -8);
  const lineProgress = useSharedValue(reducedMotion ? 1 : 0);
  const subtitleOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const subtitleShiftY = useSharedValue(reducedMotion ? 0 : 4);
  const trailOpacity = useSharedValue(reducedMotion ? 0.14 : 0);
  const trailOffset = useSharedValue(reducedMotion ? 0 : 120);

  const fireFinish = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onFinish();
  };

  const fireBackdropReveal = () => {
    if (backdropFadeStartedRef.current) return;
    backdropFadeStartedRef.current = true;
    setExiting(true);
    onExitStart?.();
  };

  const fireLockHaptic = () => {
    if (hapticFiredRef.current || reducedMotion) return;
    hapticFiredRef.current = true;
    void triggerLightHaptic();
  };

  // Play the full ribbon-draw reveal on a 100% solid opaque #07223B canvas (0.00s - 1.05s)
  useEffect(() => {
    if (reducedMotion) {
      nOffset.value = 0;
      pOffset.value = 0;
      leafOpacity.value = 1;
      leafScale.value = 1;
      wordOpacity.value = 1;
      wordShiftX.value = 0;
      lineProgress.value = 1;
      subtitleOpacity.value = 1;
      subtitleShiftY.value = 0;
      trailOpacity.value = 0.14;
      trailOffset.value = 0;
      const doneTimer = setTimeout(() => setSequenceDone(true), 320);
      const safetyTimer = setTimeout(() => {
        setSequenceDone(true);
      }, 2400);
      return () => {
        clearTimeout(doneTimer);
        clearTimeout(safetyTimer);
      };
    }

    const fast = isAuthenticatedRef.current;

    // 1) Live drawn N -> P interlocking ribbons (bold, high contrast)
    nOffset.value = withTiming(0, { duration: fast ? 310 : 430, easing: DRAW_EASE });
    pOffset.value = withDelay(
      fast ? 70 : 100,
      withTiming(0, { duration: fast ? 290 : 390, easing: DRAW_EASE })
    );

    // 2) Medical leaf bloom + curved ribbon sheen
    const leafStart = fast ? 230 : 420;
    leafOpacity.value = withDelay(
      leafStart,
      withTiming(1, { duration: fast ? 180 : 220, easing: DRAW_EASE })
    );
    leafScale.value = withDelay(
      leafStart,
      withTiming(1, { duration: fast ? 200 : 240, easing: DRAW_EASE })
    );

    const sheenStart = fast ? 260 : 460;
    sheenOpacity.value = withDelay(
      sheenStart,
      withSequence(
        withTiming(0.86, { duration: 90, easing: Easing.out(Easing.quad) }),
        withTiming(0, {
          duration: fast ? 170 : 220,
          easing: Easing.in(Easing.quad),
        })
      )
    );
    sheenNProgress.value = withDelay(
      sheenStart,
      withTiming(1, { duration: fast ? 220 : 300, easing: Easing.inOut(Easing.cubic) })
    );
    sheenPProgress.value = withDelay(
      sheenStart + 40,
      withTiming(1, { duration: fast ? 220 : 300, easing: Easing.inOut(Easing.cubic) })
    );

    // One-shot subtle haptic as the monogram locks in
    const hapticTimer = setTimeout(() => {
      fireLockHaptic();
    }, fast ? 340 : 580);

    // 3) Wordmark + teal accent rule + subtitle + subtle bottom wave
    const wordStart = fast ? 290 : 590;
    wordOpacity.value = withDelay(
      wordStart,
      withTiming(1, { duration: fast ? 180 : 260, easing: DRAW_EASE })
    );
    wordShiftX.value = withDelay(
      wordStart,
      withTiming(0, { duration: fast ? 190 : 260, easing: DRAW_EASE })
    );
    lineProgress.value = withDelay(
      wordStart + 40,
      withTiming(1, { duration: fast ? 200 : 260, easing: DRAW_EASE })
    );
    subtitleOpacity.value = withDelay(
      wordStart + 80,
      withTiming(1, { duration: fast ? 160 : 230, easing: DRAW_EASE })
    );
    subtitleShiftY.value = withDelay(
      wordStart + 80,
      withTiming(0, { duration: fast ? 160 : 230, easing: DRAW_EASE })
    );
    trailOpacity.value = withDelay(
      fast ? 250 : 500,
      withTiming(0.18, { duration: fast ? 220 : 340, easing: DRAW_EASE })
    );
    trailOffset.value = withDelay(
      fast ? 250 : 500,
      withTiming(0, { duration: fast ? 240 : 360, easing: DRAW_EASE })
    );

    // Hold solid Navy until full sequence completes (1.05s full / 0.56s returning)
    const readyAt = fast ? 560 : 1050;
    const doneTimer = setTimeout(() => setSequenceDone(true), readyAt);
    // Safety cap so a stalled auth hydration can never lock the user on splash
    const safetyTimer = setTimeout(() => {
      setSequenceDone(true);
    }, 3200);

    return () => {
      clearTimeout(hapticTimer);
      clearTimeout(doneTimer);
      clearTimeout(safetyTimer);
    };
  }, [
    leafOpacity,
    leafScale,
    lineProgress,
    nOffset,
    pOffset,
    reducedMotion,
    sheenNProgress,
    sheenOpacity,
    sheenPProgress,
    subtitleOpacity,
    subtitleShiftY,
    trailOffset,
    trailOpacity,
    wordOpacity,
    wordShiftX,
  ]);

  // Strict 2-stage exit: Stage 1 fades NP lockup completely to 0; Stage 2 THEN reveals screen underneath
  useEffect(() => {
    if (!sequenceDone || !isReady || exitStartedRef.current || finishedRef.current) return;
    exitStartedRef.current = true;

    const lockupFadeMs = reducedMotion ? 110 : 160;
    const backdropFadeMs = reducedMotion ? 180 : 220;

    // Stage 1: Fade centered NP lockup + wordmark + bottom trail out on solid #07223B
    lockupOpacity.value = withTiming(0, {
      duration: lockupFadeMs,
      easing: Easing.out(Easing.cubic),
    });
    if (!reducedMotion) {
      lockupScale.value = withTiming(0.96, {
        duration: lockupFadeMs,
        easing: Easing.out(Easing.cubic),
      });
    }

    // Stage 2: Start solid #07223B backdrop fade ONLY after lockup reaches opacity 0
    const stage2Timer = setTimeout(() => {
      fireBackdropReveal();
      containerOpacity.value = withTiming(
        0,
        { duration: backdropFadeMs, easing: Easing.out(Easing.cubic) },
        (finished) => {
          if (finished) {
            runOnJS(fireFinish)();
          }
        }
      );
    }, lockupFadeMs + 10);

    return () => {
      clearTimeout(stage2Timer);
    };
  }, [containerOpacity, isReady, lockupOpacity, lockupScale, reducedMotion, sequenceDone]);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: containerOpacity.value,
  }));

  const lockupStyle = useAnimatedStyle(() => ({
    opacity: lockupOpacity.value,
    transform: [{ scale: lockupScale.value }],
  }));

  const trailLayerStyle = useAnimatedStyle(() => ({
    opacity: lockupOpacity.value,
  }));

  const nAnimatedProps = useAnimatedProps(() => ({
    strokeDashoffset: nOffset.value,
  }));

  const pAnimatedProps = useAnimatedProps(() => ({
    strokeDashoffset: pOffset.value,
  }));

  const sheenNAnimatedProps = useAnimatedProps(() => ({
    strokeDashoffset: SHEEN_SEG - sheenNProgress.value * (N_PATH_LEN + SHEEN_SEG),
    strokeOpacity: sheenOpacity.value,
  }));

  const sheenPAnimatedProps = useAnimatedProps(() => ({
    strokeDashoffset: SHEEN_SEG - sheenPProgress.value * (P_PATH_LEN + SHEEN_SEG),
    strokeOpacity: sheenOpacity.value * 0.9,
  }));

  const trailAnimatedProps = useAnimatedProps(() => ({
    strokeDashoffset: trailOffset.value,
    strokeOpacity: trailOpacity.value,
  }));

  const leafStyle = useAnimatedStyle(() => ({
    opacity: leafOpacity.value,
    transform: [{ scale: leafScale.value }],
  }));

  const wordStyle = useAnimatedStyle(() => ({
    opacity: wordOpacity.value,
    transform: [{ translateX: wordShiftX.value }],
  }));

  const accentLineStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: (lineProgress.value - 1) * (ACCENT_LINE_WIDTH / 2) },
      { scaleX: Math.max(0.001, lineProgress.value) },
    ],
    opacity: lineProgress.value > 0.01 ? 1 : 0,
  }));

  const subtitleStyle = useAnimatedStyle(() => ({
    opacity: subtitleOpacity.value,
    transform: [{ translateY: subtitleShiftY.value }],
  }));

  return (
    <Animated.View
      style={[styles.container, containerStyle]}
      pointerEvents={exiting ? 'none' : 'auto'}
    >
      <StatusBar style="light" />

      {/* Subtle trailing bottom ribbon wave (fades cleanly with Stage 1) */}
      <Animated.View pointerEvents="none" style={[styles.trailWrap, trailLayerStyle]}>
        <Svg width="100%" height={110} viewBox="0 0 420 110" preserveAspectRatio="none">
          <AnimatedPath
            d="M -10 88 C 90 36, 200 98, 305 46 C 350 24, 390 22, 430 16"
            fill="none"
            stroke="#0D9488"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeDasharray={520}
            animatedProps={trailAnimatedProps}
          />
          <AnimatedPath
            d="M -10 98 C 110 54, 220 106, 330 62 C 370 46, 400 44, 430 40"
            fill="none"
            stroke="#38BDF8"
            strokeWidth={1.6}
            strokeLinecap="round"
            strokeDasharray={520}
            animatedProps={trailAnimatedProps}
          />
        </Svg>
      </Animated.View>

      <Animated.View style={[styles.center, lockupStyle]}>
        {/* Bold, crisp NP Ribbon-Draw Monogram + Blooming Medical Leaf */}
        <View style={styles.monogramBox}>
          <Svg width={MONO_WIDTH} height={MONO_HEIGHT} viewBox="0 0 180 112">
            <Defs>
              <LinearGradient id="npGradN" x1="0" y1="1" x2="1" y2="0">
                <Stop offset="0%" stopColor="#FFFFFF" />
                <Stop offset="58%" stopColor="#F0F9FF" />
                <Stop offset="100%" stopColor="#38BDF8" />
              </LinearGradient>
              <LinearGradient id="npGradP" x1="0" y1="1" x2="1" y2="0">
                <Stop offset="0%" stopColor="#0D9488" />
                <Stop offset="52%" stopColor="#2DD4BF" />
                <Stop offset="100%" stopColor="#38BDF8" />
              </LinearGradient>
            </Defs>

            {/* Primary N -> swoosh ribbon */}
            <AnimatedPath
              d={N_RIBBON_PATH}
              fill="none"
              stroke="url(#npGradN)"
              strokeWidth={13}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={N_PATH_LEN}
              animatedProps={nAnimatedProps}
            />

            {/* Interlocking P ribbon */}
            <AnimatedPath
              d={P_RIBBON_PATH}
              fill="none"
              stroke="url(#npGradP)"
              strokeWidth={13}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={P_PATH_LEN}
              animatedProps={pAnimatedProps}
            />

            {/* Specular translucent sheen riding directly along the N & P ribbon curvature */}
            <AnimatedPath
              d={N_RIBBON_PATH}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth={13}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={`${SHEEN_SEG} ${N_PATH_LEN + SHEEN_SEG}`}
              animatedProps={sheenNAnimatedProps}
            />
            <AnimatedPath
              d={P_RIBBON_PATH}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth={13}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={`${SHEEN_SEG} ${P_PATH_LEN + SHEEN_SEG}`}
              animatedProps={sheenPAnimatedProps}
            />
          </Svg>

          {/* Blooming minimal medical leaf (GPU-composited Animated.View overlay for Android reliability) */}
          <Animated.View pointerEvents="none" style={[styles.leafOverlay, leafStyle]}>
            <Svg width={32} height={32} viewBox="0 0 32 32">
              <Defs>
                <LinearGradient id="npLeafGrad" x1="0" y1="1" x2="1" y2="0">
                  <Stop offset="0%" stopColor="#059669" />
                  <Stop offset="100%" stopColor="#2DD4BF" />
                </LinearGradient>
              </Defs>
              <Path
                d="M 7 25 C 6 13, 14 6, 26 5 C 25 17, 18 24, 7 25 Z"
                fill="url(#npLeafGrad)"
              />
              <Path
                d="M 8 24 C 12 19, 17 13, 23 8"
                fill="none"
                stroke="#FFFFFF"
                strokeOpacity={0.82}
                strokeWidth={1.7}
                strokeLinecap="round"
              />
            </Svg>
          </Animated.View>
        </View>

        {/* Wordmark */}
        <Animated.View style={[styles.wordRow, wordStyle]}>
          <Text allowFontScaling={false} style={styles.wordPrimary}>
            Niyansh{' '}
          </Text>
          <Text allowFontScaling={false} style={styles.wordAccent}>
            Pharma
          </Text>
        </Animated.View>

        {/* Left-anchored teal accent line */}
        <View style={styles.accentLineTrack}>
          <Animated.View style={[styles.accentLineFill, accentLineStyle]} />
        </View>

        <Animated.Text allowFontScaling={false} style={[styles.subtitle, subtitleStyle]}>
          Authorized Wholesale Portal
        </Animated.Text>
      </Animated.View>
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
  trailWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 110,
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  monogramBox: {
    width: MONO_WIDTH,
    height: MONO_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  leafOverlay: {
    position: 'absolute',
    left: 48,
    top: 4,
    width: 32,
    height: 32,
  },
  wordRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    marginTop: 16,
  },
  wordPrimary: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 28,
    letterSpacing: -0.45,
    includeFontPadding: false,
  },
  wordAccent: {
    color: '#38BDF8',
    fontFamily: FONT_SEMIBOLD,
    fontSize: 28,
    letterSpacing: -0.3,
    includeFontPadding: false,
  },
  accentLineTrack: {
    width: ACCENT_LINE_WIDTH,
    height: 2,
    borderRadius: 1,
    overflow: 'hidden',
    backgroundColor: 'rgba(13, 148, 136, 0.24)',
    marginTop: 12,
  },
  accentLineFill: {
    width: ACCENT_LINE_WIDTH,
    height: 2,
    borderRadius: 1,
    backgroundColor: '#0D9488',
  },
  subtitle: {
    color: 'rgba(226, 232, 240, 0.88)',
    fontFamily: FONT_REGULAR,
    fontSize: 12.5,
    letterSpacing: 0.4,
    marginTop: 10,
    includeFontPadding: false,
  },
});
