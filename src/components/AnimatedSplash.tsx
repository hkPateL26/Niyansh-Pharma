import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import Svg, { Circle, Defs, LinearGradient, Path, RadialGradient, Stop } from 'react-native-svg';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { triggerLightHaptic } from '../utils/haptics';

const FONT_BOLD = 'PlusJakartaSans_700Bold';
const FONT_SEMIBOLD = 'PlusJakartaSans_600SemiBold';

const SPLASH_NAVY = '#021528';
const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);

interface SplashHandoffContextValue {
  /** True once the splash lockup clears and the Auth sheet glides smoothly up. */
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
  /** Brisk lockup reveal for already-signed-in returning chemists. */
  isAuthenticated?: boolean;
  /** Fires strictly AFTER the centered lockup fades out on solid Navy. */
  onExitStart?: () => void;
  onFinish: () => void;
}

/**
 * Razor-sharp 60fps native HD splash on solid #021528 (zero blurry video compression!).
 * Choreography:
 *   1) Glowing teal/aqua ribbon sweep shoots in across center from the left edge
 *   2) Crisp 1:1 native-DPI 3D NP monogram unfolds cleanly with radial teal aura + sparkle burst
 *   3) Diagonal white glass sheen glides once across the NP lockup (plus subtle haptic)
 *   4) NP settles beside crisp white "Niyansh Pharma" + flowing teal/cyan wave sweep
 *   5) Strict 2-stage exit: lockup fades cleanly to 0 on solid Navy -> white Login sheet glides up
 */
export function AnimatedSplash({
  isReady = true,
  isAuthenticated = false,
  onExitStart,
  onFinish,
}: AnimatedSplashProps) {
  const { width: screenWidth } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const [sequenceDone, setSequenceDone] = useState(false);
  const [exiting, setExiting] = useState(false);

  const hapticFiredRef = useRef(false);
  const exitStartedRef = useRef(false);
  const finishedRef = useRef(false);
  const isAuthenticatedRef = useRef(isAuthenticated);
  isAuthenticatedRef.current = isAuthenticated;

  const containerOpacity = useSharedValue(1);
  const streakX = useSharedValue(reducedMotion ? screenWidth * 1.4 : -screenWidth * 1.2);
  const streakOpacity = useSharedValue(0);

  const auraOpacity = useSharedValue(reducedMotion ? 0.3 : 0);
  const auraScale = useSharedValue(reducedMotion ? 1 : 0.6);

  const logoReveal = useSharedValue(reducedMotion ? 1 : 0);
  const logoScale = useSharedValue(reducedMotion ? 1 : 0.86);
  const logoShiftX = useSharedValue(0);

  const sparkleOpacity = useSharedValue(0);
  const sparkleScale = useSharedValue(0.65);

  const sheenX = useSharedValue(-190);
  const sheenOpacity = useSharedValue(0);

  const wordOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const wordShiftX = useSharedValue(reducedMotion ? 0 : 12);

  const waveOpacity = useSharedValue(reducedMotion ? 0.9 : 0);
  const waveShiftX = useSharedValue(reducedMotion ? 0 : -34);

  const lockupOpacity = useSharedValue(1);
  const lockupScale = useSharedValue(1);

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

  useEffect(() => {
    if (reducedMotion) {
      logoReveal.value = 1;
      logoScale.value = 1;
      wordOpacity.value = 1;
      wordShiftX.value = 0;
      waveOpacity.value = 0.85;
      waveShiftX.value = 0;
      auraOpacity.value = 0.25;
      const t = setTimeout(() => setSequenceDone(true), 320);
      return () => clearTimeout(t);
    }

    const fast = isAuthenticatedRef.current;

    if (fast) {
      // Brisk ~0.8s launch straight into Home for returning logged-in chemists
      logoReveal.value = withTiming(1, { duration: 240, easing: EASE_OUT });
      logoScale.value = withTiming(1, { duration: 280, easing: EASE_OUT });
      auraOpacity.value = withTiming(0.32, { duration: 260, easing: EASE_OUT });
      auraScale.value = withTiming(1, { duration: 300, easing: EASE_OUT });
      wordOpacity.value = withDelay(90, withTiming(1, { duration: 240, easing: EASE_OUT }));
      wordShiftX.value = withDelay(90, withTiming(0, { duration: 260, easing: EASE_OUT }));
      waveOpacity.value = withTiming(0.85, { duration: 320, easing: EASE_OUT });
      waveShiftX.value = withTiming(0, { duration: 380, easing: EASE_OUT });
      const t = setTimeout(() => setSequenceDone(true), 780);
      return () => clearTimeout(t);
    }

    // 1) Crisp luminous ribbon streak shoots from left edge across center (0.00s - 0.50s)
    streakOpacity.value = withSequence(
      withTiming(0.95, { duration: 90, easing: Easing.out(Easing.quad) }),
      withDelay(240, withTiming(0, { duration: 220, easing: Easing.in(Easing.quad) }))
    );
    streakX.value = withTiming(screenWidth * 1.15, { duration: 520, easing: EASE_OUT });

    // 2) Crisp 3D NP monogram unfolds cleanly at native DPI with radial teal aura + sparkle twinkle
    logoReveal.value = withDelay(110, withTiming(1, { duration: 480, easing: EASE_OUT }));
    logoScale.value = withDelay(110, withTiming(1, { duration: 520, easing: EASE_OUT }));
    auraOpacity.value = withDelay(140, withTiming(0.45, { duration: 420, easing: EASE_OUT }));
    auraScale.value = withDelay(140, withTiming(1.06, { duration: 520, easing: EASE_OUT }));

    sparkleOpacity.value = withDelay(
      420,
      withSequence(
        withTiming(1, { duration: 150, easing: Easing.out(Easing.quad) }),
        withDelay(260, withTiming(0, { duration: 340, easing: Easing.in(Easing.quad) }))
      )
    );
    sparkleScale.value = withDelay(420, withTiming(1.12, { duration: 600, easing: EASE_OUT }));

    // 3) Specular glass sheen sweeps across the finished NP mark
    sheenOpacity.value = withDelay(
      560,
      withSequence(
        withTiming(0.9, { duration: 90, easing: Easing.out(Easing.quad) }),
        withDelay(180, withTiming(0, { duration: 160, easing: Easing.in(Easing.quad) }))
      )
    );
    sheenX.value = withDelay(560, withTiming(210, { duration: 420, easing: Easing.inOut(Easing.cubic) }));

    const hapticTimer = setTimeout(() => {
      fireLockHaptic();
    }, 580);

    // 4) NP monogram glides slightly left while crisp "Niyansh Pharma" + flowing wave sweep in
    logoShiftX.value = withDelay(900, withTiming(-6, { duration: 340, easing: EASE_OUT }));
    wordOpacity.value = withDelay(920, withTiming(1, { duration: 280, easing: EASE_OUT }));
    wordShiftX.value = withDelay(920, withTiming(0, { duration: 320, easing: EASE_OUT }));
    waveOpacity.value = withDelay(860, withTiming(0.95, { duration: 380, easing: EASE_OUT }));
    waveShiftX.value = withDelay(860, withTiming(0, { duration: 480, easing: EASE_OUT }));

    const doneTimer = setTimeout(() => setSequenceDone(true), 1520);
    const safetyTimer = setTimeout(() => setSequenceDone(true), 3600);

    return () => {
      clearTimeout(hapticTimer);
      clearTimeout(doneTimer);
      clearTimeout(safetyTimer);
    };
  }, [
    auraOpacity,
    auraScale,
    logoReveal,
    logoScale,
    logoShiftX,
    reducedMotion,
    screenWidth,
    sheenOpacity,
    sheenX,
    sparkleOpacity,
    sparkleScale,
    streakOpacity,
    streakX,
    waveOpacity,
    waveShiftX,
    wordOpacity,
    wordShiftX,
  ]);

  // Strict 2-stage exit: Stage A fades centered lockup completely to 0; Stage B reveals rising sheet
  useEffect(() => {
    if (!sequenceDone || !isReady || exitStartedRef.current || finishedRef.current) return;
    exitStartedRef.current = true;

    const fadeLockupMs = reducedMotion ? 110 : 170;
    const fadeBackdropMs = reducedMotion ? 180 : 250;

    lockupOpacity.value = withTiming(0, { duration: fadeLockupMs, easing: Easing.out(Easing.cubic) });
    lockupScale.value = withTiming(0.96, { duration: fadeLockupMs, easing: Easing.out(Easing.cubic) });
    waveOpacity.value = withTiming(0, { duration: fadeLockupMs, easing: Easing.out(Easing.cubic) });
    auraOpacity.value = withTiming(0, { duration: fadeLockupMs, easing: Easing.out(Easing.cubic) });

    const stageBTimer = setTimeout(() => {
      fireExitStart();
      containerOpacity.value = withTiming(
        0,
        { duration: fadeBackdropMs, easing: Easing.out(Easing.cubic) },
        (ok) => {
          if (ok) runOnJS(fireFinish)();
        }
      );
    }, fadeLockupMs + 12);

    return () => clearTimeout(stageBTimer);
  }, [auraOpacity, containerOpacity, isReady, lockupOpacity, lockupScale, reducedMotion, sequenceDone, waveOpacity]);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: containerOpacity.value,
  }));

  const streakStyle = useAnimatedStyle(() => ({
    opacity: streakOpacity.value,
    transform: [{ translateX: streakX.value }],
  }));

  const auraStyle = useAnimatedStyle(() => ({
    opacity: auraOpacity.value,
    transform: [{ scale: auraScale.value }],
  }));

  const markW = Math.min(116, screenWidth * 0.29);
  const markH = markW * (272 / 324);

  const logoRevealStyle = useAnimatedStyle(() => ({
    width: markW * logoReveal.value,
    transform: [{ scale: logoScale.value }, { translateX: logoShiftX.value }],
    opacity: logoReveal.value > 0.02 ? 1 : 0,
  }));

  const sheenStyle = useAnimatedStyle(() => ({
    opacity: sheenOpacity.value,
    transform: [{ translateX: sheenX.value }, { rotate: '24deg' }],
  }));

  const sparkleStyle = useAnimatedStyle(() => ({
    opacity: sparkleOpacity.value,
    transform: [{ scale: sparkleScale.value }],
  }));

  const wordStyle = useAnimatedStyle(() => ({
    opacity: wordOpacity.value,
    transform: [{ translateX: wordShiftX.value }],
  }));

  const waveStyle = useAnimatedStyle(() => ({
    opacity: waveOpacity.value,
    transform: [{ translateX: waveShiftX.value }],
  }));

  const lockupStyle = useAnimatedStyle(() => ({
    opacity: lockupOpacity.value,
    transform: [{ scale: lockupScale.value }],
  }));

  const waveWidth = screenWidth * 1.36;

  return (
    <Animated.View
      style={[styles.container, containerStyle]}
      pointerEvents={exiting ? 'none' : 'auto'}
    >
      <StatusBar style="light" />

      {/* Subtle radial teal glow behind NP monogram */}
      <Animated.View pointerEvents="none" style={[styles.auraWrap, auraStyle]}>
        <Svg width={300} height={300} viewBox="0 0 300 300">
          <Defs>
            <RadialGradient id="npAura" cx="50%" cy="50%" r="50%">
              <Stop offset="0%" stopColor="#2DD4BF" stopOpacity="0.45" />
              <Stop offset="45%" stopColor="#0D9488" stopOpacity="0.18" />
              <Stop offset="100%" stopColor="#021528" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Circle cx="150" cy="150" r="150" fill="url(#npAura)" />
        </Svg>
      </Animated.View>

      {/* Luminous teal/white streak shooting smoothly across center from left edge */}
      {!reducedMotion && !isAuthenticated ? (
        <Animated.View pointerEvents="none" style={[styles.streakWrap, streakStyle]}>
          <Svg width={240} height={110} viewBox="0 0 240 110">
            <Defs>
              <LinearGradient id="streakGrad" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0%" stopColor="#0D9488" stopOpacity="0" />
                <Stop offset="65%" stopColor="#2DD4BF" stopOpacity="0.72" />
                <Stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.95" />
              </LinearGradient>
            </Defs>
            <Path
              d="M 4 74 C 68 88, 134 18, 232 48"
              fill="none"
              stroke="url(#streakGrad)"
              strokeWidth={10}
              strokeLinecap="round"
            />
          </Svg>
        </Animated.View>
      ) : null}

      {/* Crisp flowing teal -> cyan wave band sweeping cleanly beneath the lockup */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.waveBand,
          { width: waveWidth, left: -screenWidth * 0.18 },
          waveStyle,
        ]}
      >
        <Svg width="100%" height={132} viewBox="0 0 460 132" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="sw1" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0%" stopColor="#1EE3C0" stopOpacity="0.55" />
              <Stop offset="50%" stopColor="#0D9488" stopOpacity="0.45" />
              <Stop offset="100%" stopColor="#0EA5E9" stopOpacity="0.42" />
            </LinearGradient>
            <LinearGradient id="sw2" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0%" stopColor="#0F766E" stopOpacity="0.32" />
              <Stop offset="55%" stopColor="#22D3EE" stopOpacity="0.42" />
              <Stop offset="100%" stopColor="#38BDF8" stopOpacity="0.30" />
            </LinearGradient>
          </Defs>
          <Path
            d="M 0 64 C 102 18, 218 104, 344 50 C 394 28, 430 22, 460 18 L 460 66 C 378 96, 286 112, 180 82 C 102 58, 42 82, 0 98 Z"
            fill="url(#sw1)"
          />
          <Path
            d="M 0 88 C 118 42, 236 116, 360 64 C 402 46, 434 42, 460 36 L 460 92 C 362 122, 246 106, 134 108 C 72 110, 28 106, 0 104 Z"
            fill="url(#sw2)"
          />
        </Svg>
      </Animated.View>

      {/* Main Razor-Sharp Native-DPI Lockup */}
      <Animated.View pointerEvents="none" style={[styles.lockupRow, lockupStyle]}>
        {/* Left-to-right GPU-masked reveal of crisp 3D NP monogram */}
        <View style={{ width: markW, height: markH, position: 'relative', justifyContent: 'center' }}>
          <Animated.View style={[styles.logoMask, { height: markH }, logoRevealStyle]}>
            <Image
              source={require('../../assets/np-3d-mark.png')}
              style={{ width: markW, height: markH }}
              contentFit="contain"
            />
            {/* Diagonal white specular sheen */}
            <Animated.View style={[styles.sheenBar, sheenStyle]} />
          </Animated.View>

          {/* Twinkling bokeh sparkles around the emerald leaf */}
          <Animated.View style={[styles.sparkleWrap, sparkleStyle]}>
            <Svg width={markW + 34} height={markH + 34} viewBox="0 0 150 130">
              <Circle cx="76" cy="24" r="3.2" fill="#6EE7B7" opacity="0.95" />
              <Circle cx="94" cy="18" r="2.1" fill="#A5F3FC" opacity="0.88" />
              <Circle cx="108" cy="34" r="2.6" fill="#2DD4BF" opacity="0.9" />
              <Circle cx="62" cy="38" r="1.9" fill="#FFFFFF" opacity="0.82" />
              <Circle cx="46" cy="64" r="2.2" fill="#5EEAD4" opacity="0.75" />
              <Circle cx="118" cy="66" r="2" fill="#38BDF8" opacity="0.82" />
              <Circle cx="30" cy="88" r="2.4" fill="#2DD4BF" opacity="0.7" />
              <Circle cx="86" cy="10" r="1.6" fill="#FFFFFF" opacity="0.92" />
            </Svg>
          </Animated.View>
        </View>

        <Animated.View style={[styles.wordCol, wordStyle]}>
          <Text allowFontScaling={false} style={styles.wordPrimary}>
            Niyansh
          </Text>
          <Text allowFontScaling={false} style={styles.wordSecondary}>
            Pharma
          </Text>
        </Animated.View>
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
    backgroundColor: SPLASH_NAVY,
    zIndex: 9999,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  auraWrap: {
    position: 'absolute',
    width: 300,
    height: 300,
    alignItems: 'center',
    justifyContent: 'center',
  },
  streakWrap: {
    position: 'absolute',
    left: 0,
    width: 240,
    height: 110,
  },
  waveBand: {
    position: 'absolute',
    top: '56%',
    height: 132,
  },
  lockupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 20,
  },
  logoMask: {
    overflow: 'hidden',
    position: 'relative',
  },
  sheenBar: {
    position: 'absolute',
    top: -40,
    bottom: -40,
    left: 0,
    width: 34,
    backgroundColor: 'rgba(255, 255, 255, 0.36)',
  },
  sparkleWrap: {
    position: 'absolute',
    top: -17,
    left: -17,
  },
  wordCol: {
    justifyContent: 'center',
  },
  wordPrimary: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 30,
    lineHeight: 33,
    letterSpacing: -0.5,
    includeFontPadding: false,
  },
  wordSecondary: {
    color: '#FFFFFF',
    fontFamily: FONT_SEMIBOLD,
    fontSize: 30,
    lineHeight: 33,
    letterSpacing: -0.35,
    includeFontPadding: false,
  },
});
