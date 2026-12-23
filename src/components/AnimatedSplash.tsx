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

const MONO_WIDTH = 132;
const MONO_HEIGHT = 82;
const ACCENT_LINE_WIDTH = 188;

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
  /** True once the splash begins its exit cross-fade (or after it completes). */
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
  /** Controls brisk returning-chemist timing (~0.75s) vs full auth handoff (~1.3s). */
  isAuthenticated?: boolean;
  /** Fires right as the splash starts cross-fading out so AuthHeroShell settles seamlessly. */
  onExitStart?: () => void;
  onFinish: () => void;
}

/**
 * Keynote-grade 60fps vector NP Ribbon-Draw splash on seamless #07223B Deep Navy.
 * Zero video files, zero spinner, zero hard cut into AuthHeroShell or Home.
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
  const hapticFiredRef = useRef(false);
  const isAuthenticatedRef = useRef(isAuthenticated);
  isAuthenticatedRef.current = isAuthenticated;

  // Shared values (initialized to static final frame if reduced motion is enabled)
  const containerOpacity = useSharedValue(1);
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
  const lockupShiftY = useSharedValue(0);

  const fireFinish = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onFinish();
  };

  const fireExitStart = () => {
    if (exitStartedRef.current) return;
    exitStartedRef.current = true;
    setExiting(true);
    onExitStart?.();
  };

  const fireLockHaptic = () => {
    if (hapticFiredRef.current || reducedMotion) return;
    hapticFiredRef.current = true;
    void triggerLightHaptic();
  };

  // Start the ribbon-draw choreography once on mount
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
      const doneTimer = setTimeout(() => setSequenceDone(true), 260);
      const safetyTimer = setTimeout(() => {
        fireExitStart();
        containerOpacity.value = withTiming(
          0,
          { duration: 200, easing: Easing.out(Easing.cubic) },
          (ok) => {
            if (ok) runOnJS(fireFinish)();
          }
        );
      }, 2400);
      return () => {
        clearTimeout(doneTimer);
        clearTimeout(safetyTimer);
      };
    }

    const fast = isAuthenticatedRef.current;

    // 1) Live drawn N -> P interlocking ribbons (0.00s - 0.45s full, brisk when returning)
    nOffset.value = withTiming(0, { duration: fast ? 310 : 390, easing: DRAW_EASE });
    pOffset.value = withDelay(
      fast ? 70 : 95,
      withTiming(0, { duration: fast ? 290 : 355, easing: DRAW_EASE })
    );

    // 2) Medical leaf bloom + specular ribbon sheen (0.38s - 0.62s)
    const leafStart = fast ? 220 : 380;
    leafOpacity.value = withDelay(
      leafStart,
      withTiming(1, { duration: fast ? 180 : 220, easing: DRAW_EASE })
    );
    leafScale.value = withDelay(
      leafStart,
      withTiming(1, { duration: fast ? 200 : 240, easing: DRAW_EASE })
    );

    const sheenStart = fast ? 250 : 410;
    sheenOpacity.value = withDelay(
      sheenStart,
      withSequence(
        withTiming(0.82, { duration: 90, easing: Easing.out(Easing.quad) }),
        withTiming(0, {
          duration: fast ? 170 : 210,
          easing: Easing.in(Easing.quad),
        })
      )
    );
    sheenNProgress.value = withDelay(
      sheenStart,
      withTiming(1, { duration: fast ? 220 : 290, easing: Easing.inOut(Easing.cubic) })
    );
    sheenPProgress.value = withDelay(
      sheenStart + 40,
      withTiming(1, { duration: fast ? 220 : 290, easing: Easing.inOut(Easing.cubic) })
    );

    // One-shot crisp haptic as the monogram locks in (0.55s full / 0.34s returning)
    const hapticTimer = setTimeout(() => {
      fireLockHaptic();
    }, fast ? 340 : 550);

    // 3) Wordmark + teal accent rule + subtitle + subtle trailing wave (0.55s - 0.85s)
    const wordStart = fast ? 290 : 550;
    wordOpacity.value = withDelay(
      wordStart,
      withTiming(1, { duration: fast ? 180 : 260, easing: DRAW_EASE })
    );
    wordShiftX.value = withDelay(
      wordStart,
      withTiming(0, { duration: fast ? 190 : 260, easing: DRAW_EASE })
    );
    lineProgress.value = withDelay(
      wordStart + 35,
      withTiming(1, { duration: fast ? 200 : 265, easing: DRAW_EASE })
    );
    subtitleOpacity.value = withDelay(
      wordStart + 70,
      withTiming(1, { duration: fast ? 160 : 230, easing: DRAW_EASE })
    );
    subtitleShiftY.value = withDelay(
      wordStart + 70,
      withTiming(0, { duration: fast ? 160 : 230, easing: DRAW_EASE })
    );
    trailOpacity.value = withDelay(
      fast ? 260 : 480,
      withTiming(0.16, { duration: fast ? 220 : 340, easing: DRAW_EASE })
    );
    trailOffset.value = withDelay(
      fast ? 260 : 480,
      withTiming(0, { duration: fast ? 240 : 360, easing: DRAW_EASE })
    );

    const readyAt = fast ? 530 : 850;
    const doneTimer = setTimeout(() => setSequenceDone(true), readyAt);
    const safetyTimer = setTimeout(() => {
      setSequenceDone(true);
      fireExitStart();
      containerOpacity.value = withTiming(
        0,
        { duration: 240, easing: Easing.out(Easing.cubic) },
        (ok) => {
          if (ok) runOnJS(fireFinish)();
        }
      );
    }, 3200);

    return () => {
      clearTimeout(hapticTimer);
      clearTimeout(doneTimer);
      clearTimeout(safetyTimer);
    };
  }, [
    containerOpacity,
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

  // 4) Seamless shared-element handoff once sequence & auth readiness settle
  useEffect(() => {
    if (!sequenceDone || !isReady || finishedRef.current) return;
    fireExitStart();

    const exitDuration = reducedMotion ? 200 : isAuthenticated ? 220 : 380;
    if (!reducedMotion && !isAuthenticated) {
      // Gentle upward settle hinting toward the Login hero lockup
      lockupShiftY.value = withTiming(-18, { duration: exitDuration, easing: DRAW_EASE });
    }
    containerOpacity.value = withTiming(
      0,
      { duration: exitDuration, easing: Easing.out(Easing.cubic) },
      (finished) => {
        if (finished) {
          runOnJS(fireFinish)();
        }
      }
    );
  }, [containerOpacity, isAuthenticated, isReady, lockupShiftY, reducedMotion, sequenceDone]);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: containerOpacity.value,
  }));

  const lockupStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: lockupShiftY.value }],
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

      {/* Subtle trailing bottom ribbon wave harmonizing with AuthHeroShell's NavyWaveHeader */}
      <View pointerEvents="none" style={styles.trailWrap}>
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
      </View>

      <Animated.View style={[styles.center, lockupStyle]}>
        {/* Bespoke NP Ribbon-Draw Monogram + Blooming Medical Leaf */}
        <View style={styles.monogramBox}>
          <Svg width={MONO_WIDTH} height={MONO_HEIGHT} viewBox="0 0 180 112">
            <Defs>
              <LinearGradient id="npGradN" x1="0" y1="1" x2="1" y2="0">
                <Stop offset="0%" stopColor="#FFFFFF" />
                <Stop offset="62%" stopColor="#E0F2FE" />
                <Stop offset="100%" stopColor="#38BDF8" />
              </LinearGradient>
              <LinearGradient id="npGradP" x1="0" y1="1" x2="1" y2="0">
                <Stop offset="0%" stopColor="#0F766E" />
                <Stop offset="48%" stopColor="#0D9488" />
                <Stop offset="100%" stopColor="#2DD4BF" />
              </LinearGradient>
            </Defs>

            {/* Primary N -> swoosh ribbon */}
            <AnimatedPath
              d={N_RIBBON_PATH}
              fill="none"
              stroke="url(#npGradN)"
              strokeWidth={11.5}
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
              strokeWidth={11.5}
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
              strokeWidth={11.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={`${SHEEN_SEG} ${N_PATH_LEN + SHEEN_SEG}`}
              animatedProps={sheenNAnimatedProps}
            />
            <AnimatedPath
              d={P_RIBBON_PATH}
              fill="none"
              stroke="#FFFFFF"
              strokeWidth={11.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={`${SHEEN_SEG} ${P_PATH_LEN + SHEEN_SEG}`}
              animatedProps={sheenPAnimatedProps}
            />
          </Svg>

          {/* Blooming minimal medical leaf (GPU-composited Animated.View overlay for Android reliability) */}
          <Animated.View pointerEvents="none" style={[styles.leafOverlay, leafStyle]}>
            <Svg width={28} height={28} viewBox="0 0 32 32">
              <Defs>
                <LinearGradient id="npLeafGrad" x1="0" y1="1" x2="1" y2="0">
                  <Stop offset="0%" stopColor="#059669" />
                  <Stop offset="100%" stopColor="#0D9488" />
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
                strokeOpacity={0.78}
                strokeWidth={1.6}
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
    left: 41,
    top: 4,
    width: 28,
    height: 28,
  },
  wordRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
    marginTop: 14,
  },
  wordPrimary: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 27,
    letterSpacing: -0.45,
    includeFontPadding: false,
  },
  wordAccent: {
    color: '#38BDF8',
    fontFamily: FONT_SEMIBOLD,
    fontSize: 27,
    letterSpacing: -0.3,
    includeFontPadding: false,
  },
  accentLineTrack: {
    width: ACCENT_LINE_WIDTH,
    height: 2,
    borderRadius: 1,
    overflow: 'hidden',
    backgroundColor: 'rgba(13, 148, 136, 0.22)',
    marginTop: 12,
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
    letterSpacing: 0.4,
    marginTop: 10,
    includeFontPadding: false,
  },
});
