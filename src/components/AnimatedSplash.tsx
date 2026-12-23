import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { triggerLightHaptic } from '../utils/haptics';

const FONT_BOLD = 'PlusJakartaSans_700Bold';
const FONT_SEMIBOLD = 'PlusJakartaSans_600SemiBold';

// Exact cropped dimensions of assets/splash-np-intro.webp (448x916, 63 frames, 3300ms, loop=1)
const WEBP_RATIO = 448 / 916;
const WEBP_DURATION_MS = 3300;
const SPLASH_NAVY = '#021528';
const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);

interface SplashHandoffContextValue {
  /** True once the splash lockup clears and the Auth sheet should glide up smoothly. */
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
  /** Brisk lockup reveal for already-signed-in returning chemists; full 3D video reveal on auth launch. */
  isAuthenticated?: boolean;
  /** Fires right as the white Auth sheet rises smoothly up over the centered lockup. */
  onExitStart?: () => void;
  onFinish: () => void;
}

/**
 * Full-bleed #021528 Animated Splash built from the cropped, bezel-free, watermark-free
 * 3D NP ribbon-draw clip (assets/splash-np-intro.webp, 329 KB, loop=1, 3.3s via expo-image Glide),
 * transitioning seamlessly into the static 3D NP monogram + Niyansh Pharma + layered teal/cyan waves
 * and finally handing off to AuthHeroShell's rising white sheet with ZERO text overlap.
 */
export function AnimatedSplash({
  isReady = true,
  isAuthenticated = false,
  onExitStart,
  onFinish,
}: AnimatedSplashProps) {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const reducedMotion = useReducedMotion();
  const [stage2Ready, setStage2Ready] = useState(false);
  const [exiting, setExiting] = useState(false);

  const webpStartedRef = useRef(false);
  const hapticFiredRef = useRef(false);
  const exitStartedRef = useRef(false);
  const finishedRef = useRef(false);
  const isAuthenticatedRef = useRef(isAuthenticated);
  isAuthenticatedRef.current = isAuthenticated;

  const containerOpacity = useSharedValue(1);
  const webpOpacity = useSharedValue(1);
  const lockupOpacity = useSharedValue(reducedMotion || isAuthenticated ? 1 : 0);
  const lockupScale = useSharedValue(reducedMotion || isAuthenticated ? 1 : 0.96);
  const wordOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const wordShiftX = useSharedValue(reducedMotion ? 0 : -12);
  const waveOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const waveShiftX = useSharedValue(reducedMotion ? 0 : -28);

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

  const fireLeafHaptic = () => {
    if (hapticFiredRef.current || reducedMotion) return;
    hapticFiredRef.current = true;
    void triggerLightHaptic();
  };

  const beginEndLockupPhase = useCallback(() => {
    // Swap smoothly from final WebP frame into crisp static NP 3D mark + wordmark + flowing wave
    webpOpacity.value = withTiming(0, { duration: 160, easing: Easing.out(Easing.cubic) });
    lockupOpacity.value = withTiming(1, { duration: 220, easing: EASE_OUT });
    lockupScale.value = withTiming(1, { duration: 280, easing: EASE_OUT });
    wordOpacity.value = withDelay(60, withTiming(1, { duration: 260, easing: EASE_OUT }));
    wordShiftX.value = withDelay(60, withTiming(0, { duration: 300, easing: EASE_OUT }));
    waveOpacity.value = withDelay(40, withTiming(1, { duration: 320, easing: EASE_OUT }));
    waveShiftX.value = withDelay(40, withTiming(0, { duration: 420, easing: EASE_OUT }));
  }, [lockupOpacity, lockupScale, waveOpacity, waveShiftX, webpOpacity, wordOpacity, wordShiftX]);

  const scheduleAfterWebpLoad = useCallback(() => {
    if (webpStartedRef.current || reducedMotion || isAuthenticatedRef.current) return;
    webpStartedRef.current = true;
    setTimeout(() => fireLeafHaptic(), 1800);
    setTimeout(() => {
      beginEndLockupPhase();
    }, WEBP_DURATION_MS - 120);
    setTimeout(() => {
      setStage2Ready(true);
    }, WEBP_DURATION_MS + 460);
  }, [beginEndLockupPhase]);

  useEffect(() => {
    if (reducedMotion) {
      webpOpacity.value = 0;
      lockupOpacity.value = 1;
      lockupScale.value = 1;
      wordOpacity.value = 1;
      wordShiftX.value = 0;
      waveOpacity.value = 1;
      waveShiftX.value = 0;
      const t = setTimeout(() => setStage2Ready(true), 320);
      return () => clearTimeout(t);
    }

    if (isAuthenticatedRef.current) {
      // Brisk returning-chemist launch (~0.85s) straight into Home
      webpOpacity.value = 0;
      lockupOpacity.value = 1;
      lockupScale.value = 1;
      wordOpacity.value = withDelay(60, withTiming(1, { duration: 240, easing: EASE_OUT }));
      wordShiftX.value = withDelay(60, withTiming(0, { duration: 260, easing: EASE_OUT }));
      waveOpacity.value = withTiming(1, { duration: 300, easing: EASE_OUT });
      waveShiftX.value = withTiming(0, { duration: 360, easing: EASE_OUT });
      const t = setTimeout(() => setStage2Ready(true), 780);
      return () => clearTimeout(t);
    }

    // Fallback kick-off in case onLoad fires late on some devices
    const kickTimer = setTimeout(() => {
      scheduleAfterWebpLoad();
    }, 900);

    // Hard safety cap so splash can never hang
    const safetyTimer = setTimeout(() => {
      beginEndLockupPhase();
      setStage2Ready(true);
    }, 6200);

    return () => {
      clearTimeout(kickTimer);
      clearTimeout(safetyTimer);
    };
  }, [
    beginEndLockupPhase,
    lockupOpacity,
    lockupScale,
    reducedMotion,
    scheduleAfterWebpLoad,
    waveOpacity,
    waveShiftX,
    webpOpacity,
    wordOpacity,
    wordShiftX,
  ]);

  // Strict clean exit: fade splash lockup FIRST (or cleanly reveal rising Auth sheet) — zero text clash!
  useEffect(() => {
    if (!stage2Ready || !isReady || exitStartedRef.current || finishedRef.current) return;

    if (reducedMotion) {
      fireExitStart();
      containerOpacity.value = withTiming(
        0,
        { duration: 200, easing: Easing.out(Easing.cubic) },
        (ok) => {
          if (ok) runOnJS(fireFinish)();
        }
      );
      return;
    }

    // Stage A: Fade centered splash lockup & wave cleanly out on solid #021528 (160ms)
    lockupOpacity.value = withTiming(0, { duration: 160, easing: Easing.out(Easing.cubic) });
    lockupScale.value = withTiming(0.96, { duration: 160, easing: Easing.out(Easing.cubic) });
    waveOpacity.value = withTiming(0, { duration: 160, easing: Easing.out(Easing.cubic) });

    // Stage B: THEN fade solid #021528 backdrop as AuthHeroShell's white sheet glides smoothly up
    const revealTimer = setTimeout(() => {
      fireExitStart();
      containerOpacity.value = withTiming(
        0,
        { duration: isAuthenticated ? 220 : 280, easing: Easing.out(Easing.cubic) },
        (ok) => {
          if (ok) runOnJS(fireFinish)();
        }
      );
    }, 170);

    return () => clearTimeout(revealTimer);
  }, [
    containerOpacity,
    isAuthenticated,
    isReady,
    lockupOpacity,
    lockupScale,
    reducedMotion,
    stage2Ready,
    waveOpacity,
  ]);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: containerOpacity.value,
  }));

  const webpLayerStyle = useAnimatedStyle(() => ({
    opacity: webpOpacity.value,
  }));

  const lockupStyle = useAnimatedStyle(() => ({
    opacity: lockupOpacity.value,
    transform: [{ scale: lockupScale.value }],
  }));

  const wordStyle = useAnimatedStyle(() => ({
    opacity: wordOpacity.value,
    transform: [{ translateX: wordShiftX.value }],
  }));

  const waveStyle = useAnimatedStyle(() => ({
    opacity: waveOpacity.value,
    transform: [{ translateX: waveShiftX.value }],
  }));

  // Fit edge-to-edge horizontally on every phone aspect ratio (16:9 -> 21:9); cap height for tablets
  const videoWidth = Math.min(screenWidth, screenHeight * WEBP_RATIO);
  const videoHeight = videoWidth / WEBP_RATIO;
  const markWidth = Math.min(118, screenWidth * 0.28);
  const markHeight = markWidth * (272 / 324);

  return (
    <Animated.View
      style={[styles.container, containerStyle]}
      pointerEvents={exiting ? 'none' : 'auto'}
    >
      <StatusBar style="light" />

      {/* Layer 1: Exact cropped 3D NP ribbon-draw animated WebP on seamless #021528 */}
      {!reducedMotion && !isAuthenticated ? (
        <Animated.View pointerEvents="none" style={[styles.webpCenter, webpLayerStyle]}>
          <Image
            source={require('../../assets/splash-np-intro.webp')}
            style={{ width: videoWidth, height: videoHeight }}
            contentFit="contain"
            autoplay
            cachePolicy="memory"
            onLoad={scheduleAfterWebpLoad}
          />
        </Animated.View>
      ) : null}

      {/* Layer 2: Seamless flowing glossy teal/aqua/cyan wave sweep matching AuthHeroShell */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.waveBand,
          { width: screenWidth * 1.32, left: -screenWidth * 0.16 },
          waveStyle,
        ]}
      >
        <Svg width="100%" height={140} viewBox="0 0 420 140" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="splashWave1" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0%" stopColor="#1EE3C0" stopOpacity="0.65" />
              <Stop offset="55%" stopColor="#0D9488" stopOpacity="0.52" />
              <Stop offset="100%" stopColor="#0EA5E9" stopOpacity="0.48" />
            </LinearGradient>
            <LinearGradient id="splashWave2" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0%" stopColor="#0F766E" stopOpacity="0.45" />
              <Stop offset="50%" stopColor="#22D3EE" stopOpacity="0.55" />
              <Stop offset="100%" stopColor="#38BDF8" stopOpacity="0.42" />
            </LinearGradient>
          </Defs>
          <Path
            d="M 0 68 C 95 22, 200 104, 315 52 C 365 30, 395 26, 420 22 L 420 74 C 350 96, 265 112, 165 86 C 90 66, 35 90, 0 104 Z"
            fill="url(#splashWave1)"
          />
          <Path
            d="M 0 92 C 110 42, 225 114, 340 62 C 380 44, 402 42, 420 38 L 420 96 C 320 124, 215 104, 115 112 C 62 116, 26 112, 0 108 Z"
            fill="url(#splashWave2)"
          />
        </Svg>
      </Animated.View>

      {/* Layer 3: Crisp extracted 3D NP monogram + Niyansh Pharma wordmark lockup */}
      <Animated.View pointerEvents="none" style={[styles.lockupRow, lockupStyle]}>
        <Image
          source={require('../../assets/np-3d-mark.png')}
          style={{ width: markWidth, height: markHeight }}
          contentFit="contain"
        />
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
  webpCenter: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: SPLASH_NAVY,
  },
  waveBand: {
    position: 'absolute',
    top: '39%',
    height: 140,
  },
  lockupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    paddingHorizontal: 24,
  },
  wordCol: {
    flexDirection: 'column',
    justifyContent: 'center',
  },
  wordPrimary: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 31,
    lineHeight: 34,
    letterSpacing: -0.5,
    includeFontPadding: false,
  },
  wordSecondary: {
    color: '#FFFFFF',
    fontFamily: FONT_SEMIBOLD,
    fontSize: 31,
    lineHeight: 34,
    letterSpacing: -0.4,
    includeFontPadding: false,
  },
});
