import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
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

const OFFICIAL_NAVY = '#07223B';
const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);
const ACCENT_W = 112;

interface SplashHandoffContextValue {
  /** True once the splash backdrop begins revealing the already-mounted app/login screen. */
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
  /** Brisk launch for already-logged-in chemists. */
  isAuthenticated?: boolean;
  /** Fires strictly as the solid #07223B backdrop starts fading out (after logo fades to 0). */
  onExitStart?: () => void;
  onFinish: () => void;
}

/**
 * Clean, calm, flagship Niyansh Pharma splash using the official transparent website logo
 * (assets/splash-logo.png — exact Blue + Green + Capsule + White wordmark) on solid #07223B.
 * Zero color drift, zero blurry upscaled video, zero blank pause, zero jatka.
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

  const backdropOpacity = useSharedValue(1);
  const logoOpacity = useSharedValue(reducedMotion ? 1 : 0);
  const logoScale = useSharedValue(reducedMotion ? 1 : 0.92);
  const logoShiftY = useSharedValue(reducedMotion ? 0 : 8);
  const barProgress = useSharedValue(reducedMotion ? 1 : 0);
  const barOpacity = useSharedValue(reducedMotion ? 1 : 0);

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

  const fireHapticOnce = () => {
    if (hapticFiredRef.current || reducedMotion) return;
    hapticFiredRef.current = true;
    void triggerLightHaptic();
  };

  useEffect(() => {
    if (reducedMotion) {
      logoOpacity.value = 1;
      logoScale.value = 1;
      logoShiftY.value = 0;
      barProgress.value = 1;
      barOpacity.value = 1;
      const t = setTimeout(() => setSequenceDone(true), 280);
      return () => clearTimeout(t);
    }

    const fast = isAuthenticatedRef.current;

    // Subtle crisp entrance of the official website logo on seamless #07223B
    logoOpacity.value = withTiming(1, { duration: fast ? 240 : 380, easing: EASE_OUT });
    logoScale.value = withTiming(1, { duration: fast ? 300 : 480, easing: EASE_OUT });
    logoShiftY.value = withTiming(0, { duration: fast ? 300 : 460, easing: EASE_OUT });

    // Official Blue (#155E95) -> Pharma Green (#2E9E36) accent line glides cleanly left-to-right
    barOpacity.value = withDelay(fast ? 120 : 240, withTiming(1, { duration: 160, easing: EASE_OUT }));
    barProgress.value = withDelay(
      fast ? 120 : 240,
      withTiming(1, { duration: fast ? 260 : 400, easing: EASE_OUT })
    );

    const hapticTimer = setTimeout(() => {
      fireHapticOnce();
    }, fast ? 280 : 540);

    const doneTimer = setTimeout(() => setSequenceDone(true), fast ? 620 : 1020);
    const safetyTimer = setTimeout(() => setSequenceDone(true), 3000);

    return () => {
      clearTimeout(hapticTimer);
      clearTimeout(doneTimer);
      clearTimeout(safetyTimer);
    };
  }, [barOpacity, barProgress, logoOpacity, logoScale, logoShiftY, reducedMotion]);

  // Unified zero-jatka 2-step exit: logo fades out cleanly (150ms), THEN backdrop reveals screen (220ms)
  useEffect(() => {
    if (!sequenceDone || !isReady || exitStartedRef.current || finishedRef.current) return;
    exitStartedRef.current = true;

    const logoOutMs = reducedMotion ? 100 : 150;
    const backdropOutMs = reducedMotion ? 180 : 220;

    logoOpacity.value = withTiming(0, { duration: logoOutMs, easing: Easing.out(Easing.cubic) });
    barOpacity.value = withTiming(0, { duration: logoOutMs, easing: Easing.out(Easing.cubic) });
    if (!reducedMotion) {
      logoScale.value = withTiming(0.97, { duration: logoOutMs, easing: Easing.out(Easing.cubic) });
    }

    const revealTimer = setTimeout(() => {
      fireExitStart();
      backdropOpacity.value = withTiming(
        0,
        { duration: backdropOutMs, easing: Easing.out(Easing.cubic) },
        (ok) => {
          if (ok) runOnJS(fireFinish)();
        }
      );
    }, logoOutMs);

    return () => clearTimeout(revealTimer);
  }, [backdropOpacity, barOpacity, isReady, logoOpacity, logoScale, reducedMotion, sequenceDone]);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  const logoWrapStyle = useAnimatedStyle(() => ({
    opacity: logoOpacity.value,
    transform: [{ translateY: logoShiftY.value }, { scale: logoScale.value }],
  }));

  const barWrapStyle = useAnimatedStyle(() => ({
    opacity: barOpacity.value,
  }));

  const barFillStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: (barProgress.value - 1) * (ACCENT_W / 2) },
      { scaleX: Math.max(0.001, barProgress.value) },
    ],
  }));

  const logoWidth = Math.min(224, screenWidth * 0.58);
  const logoHeight = logoWidth * (288 / 360);

  return (
    <Animated.View
      style={[styles.container, backdropStyle]}
      pointerEvents={exiting ? 'none' : 'auto'}
    >
      <StatusBar style="light" />
      <View style={styles.center}>
        <Animated.View style={logoWrapStyle}>
          <Image
            source={require('../../assets/splash-logo.png')}
            style={{ width: logoWidth, height: logoHeight }}
            contentFit="contain"
          />
        </Animated.View>

        <Animated.View style={[styles.accentTrack, barWrapStyle]}>
          <Animated.View style={[styles.accentFillWrap, barFillStyle]}>
            <LinearGradient
              colors={['#155E95', '#2E9E36']}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={styles.accentGradient}
            />
          </Animated.View>
        </Animated.View>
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
    backgroundColor: OFFICIAL_NAVY,
    zIndex: 9999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  accentTrack: {
    width: ACCENT_W,
    height: 3,
    borderRadius: 2,
    overflow: 'hidden',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    marginTop: 22,
  },
  accentFillWrap: {
    width: ACCENT_W,
    height: 3,
    borderRadius: 2,
    overflow: 'hidden',
  },
  accentGradient: {
    width: ACCENT_W,
    height: 3,
  },
});
