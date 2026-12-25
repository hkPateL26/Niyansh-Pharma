import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Platform, StatusBar as RNStatusBar, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, Defs, LinearGradient as SvgGrad, Path, Stop } from 'react-native-svg';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { triggerLightHaptic } from '../utils/haptics';

const AnimatedPath = Animated.createAnimatedComponent(Path);

const OFFICIAL_NAVY = '#07223B';
const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);

// Exact aspect ratios of the sliced official assets/splash-logo.png (360x288 split at y=169)
const EMBLEM_RATIO = 169 / 360;
const WORDMARK_RATIO = 119 / 360;
const ACCENT_W = 128;

// Curved vector ribbon trail lengths (calculated generously so strokeDashoffset starts offscreen)
const TRAIL_LEN = 460;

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
  /** Accelerated 5-part snap for returning signed-in chemists. */
  isAuthenticated?: boolean;
  /** Fires strictly as solid #07223B begins cross-fading into the mounted screen. */
  onExitStart?: () => void;
  onFinish: () => void;
}

/**
 * Creative 60fps 5-part assembly splash using the EXACT official Niyansh Pharma website logo
 * sliced cleanly from assets/splash-logo.png (65 KB total across 5 transparent PNG layers):
 *   1) Twin Royal-Blue & Pharma-Green vector energy ribbons sweep in from opposite sides
 *   2) Official Royal-Blue "N" whips in from left & Pharma-Green "P" + swoosh interlocks from right
 *   3) Blue/White capsule drops cleanly into cradle + Green leaf blooms upward + botanical sparkles
 *   4) Subtle diagonal glass sheen glides across emblem + official NIYANSH PHARMA wordmark rises
 *   5) Strict 2-stage zero-jatka exit into the already-mounted Login / Home screen
 */
export function AnimatedSplash({
  isReady = true,
  isAuthenticated = false,
  onExitStart,
  onFinish,
}: AnimatedSplashProps) {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const [sequenceDone, setSequenceDone] = useState(false);
  const [exiting, setExiting] = useState(false);

  const hapticFiredRef = useRef(false);
  const exitStartedRef = useRef(false);
  const finishedRef = useRef(false);
  const isAuthenticatedRef = useRef(isAuthenticated);
  isAuthenticatedRef.current = isAuthenticated;

  const backdropOpacity = useSharedValue(1);
  const sceneOpacity = useSharedValue(1);
  // Subtle spring-scale entrance for the whole official logo assembly on launch
  const sceneScale = useSharedValue(reducedMotion ? 1 : 0.88);
  const sceneShiftY = useSharedValue(0);

  // Twin brand ribbon draw offsets
  const trailBlueOffset = useSharedValue(reducedMotion ? 0 : TRAIL_LEN);
  const trailGreenOffset = useSharedValue(reducedMotion ? 0 : TRAIL_LEN);
  const trailOpacity = useSharedValue(0);

  // Piece 1: Official Royal-Blue "N"
  const nX = useSharedValue(reducedMotion ? 0 : -105);
  const nScale = useSharedValue(reducedMotion ? 1 : 0.72);
  const nRotate = useSharedValue(reducedMotion ? 0 : -8);
  const nOpacity = useSharedValue(reducedMotion ? 1 : 0);

  // Piece 2: Official Blue Swoosh + Pharma-Green "P"
  const pX = useSharedValue(reducedMotion ? 0 : 105);
  const pScale = useSharedValue(reducedMotion ? 1 : 0.72);
  const pRotate = useSharedValue(reducedMotion ? 0 : 8);
  const pOpacity = useSharedValue(reducedMotion ? 1 : 0);

  // Piece 3: Official Blue/White Capsule
  const capY = useSharedValue(reducedMotion ? 0 : -42);
  const capScale = useSharedValue(reducedMotion ? 1 : 0.16);
  const capRotate = useSharedValue(reducedMotion ? 0 : -48);
  const capOpacity = useSharedValue(reducedMotion ? 1 : 0);

  // Piece 4: Official Green Medical Leaf
  const leafY = useSharedValue(reducedMotion ? 0 : 34);
  const leafScale = useSharedValue(reducedMotion ? 1 : 0.15);
  const leafRotate = useSharedValue(reducedMotion ? 0 : -26);
  const leafOpacity = useSharedValue(reducedMotion ? 1 : 0);

  // Botanical sparkles + subtle glass sheen + bottom flowing brand waves
  const sparkleOpacity = useSharedValue(0);
  const sparkleScale = useSharedValue(0.65);
  const sheenX = useSharedValue(-160);
  const sheenOpacity = useSharedValue(0);
  const waveOpacity = useSharedValue(reducedMotion ? 0.36 : 0);
  const waveShiftX = useSharedValue(reducedMotion ? 0 : -36);

  // Piece 5: Official Wordmark + Blue -> Green Accent Bar
  const wordY = useSharedValue(reducedMotion ? 0 : 22);
  const wordOpacity = useSharedValue(reducedMotion ? 1 : 0);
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
      const t = setTimeout(() => setSequenceDone(true), 300);
      return () => clearTimeout(t);
    }

    const fast = isAuthenticatedRef.current;
    const s = fast ? 0.62 : 1;
    // Start smoothly right after native #07223B launch handoff (zero dead pause)
    const d0 = fast ? 80 : 120;

    // Gentle spring-scale entrance for the official logo assembly
    sceneScale.value = withDelay(
      d0,
      withSpring(1, { damping: 14, stiffness: 165, mass: 0.82 })
    );

    // 1) Twin Royal-Blue & Pharma-Green curved energy ribbons sweep across center
    trailOpacity.value = withDelay(
      d0,
      withSequence(
        withTiming(0.95, { duration: Math.round(140 * s), easing: Easing.out(Easing.quad) }),
        withDelay(Math.round(460 * s), withTiming(0, { duration: Math.round(320 * s), easing: Easing.in(Easing.quad) }))
      )
    );
    trailBlueOffset.value = withDelay(d0, withTiming(0, { duration: Math.round(580 * s), easing: EASE_OUT }));
    trailGreenOffset.value = withDelay(
      d0 + Math.round(90 * s),
      withTiming(0, { duration: Math.round(580 * s), easing: EASE_OUT })
    );

    // 2) Official Royal-Blue "N" whips boldly in from left
    nOpacity.value = withDelay(d0 + Math.round(60 * s), withTiming(1, { duration: Math.round(280 * s), easing: EASE_OUT }));
    nX.value = withDelay(d0 + Math.round(60 * s), withTiming(0, { duration: Math.round(520 * s), easing: EASE_OUT }));
    nScale.value = withDelay(d0 + Math.round(60 * s), withTiming(1, { duration: Math.round(540 * s), easing: EASE_OUT }));
    nRotate.value = withDelay(d0 + Math.round(60 * s), withTiming(0, { duration: Math.round(520 * s), easing: EASE_OUT }));

    // 3) Official Swoosh + Pharma-Green "P" interlocks decisively from right
    pOpacity.value = withDelay(d0 + Math.round(260 * s), withTiming(1, { duration: Math.round(280 * s), easing: EASE_OUT }));
    pX.value = withDelay(d0 + Math.round(260 * s), withTiming(0, { duration: Math.round(540 * s), easing: EASE_OUT }));
    pScale.value = withDelay(d0 + Math.round(260 * s), withTiming(1, { duration: Math.round(540 * s), easing: EASE_OUT }));
    pRotate.value = withDelay(d0 + Math.round(260 * s), withTiming(0, { duration: Math.round(540 * s), easing: EASE_OUT }));

    // 4) Medicine capsule drops playfully from above into cradle
    capOpacity.value = withDelay(d0 + Math.round(600 * s), withTiming(1, { duration: Math.round(200 * s), easing: EASE_OUT }));
    capY.value = withDelay(d0 + Math.round(600 * s), withSpring(0, { damping: 12, stiffness: 185, mass: 0.85 }));
    capScale.value = withDelay(d0 + Math.round(600 * s), withSpring(1, { damping: 11, stiffness: 195, mass: 0.85 }));
    capRotate.value = withDelay(d0 + Math.round(600 * s), withSpring(0, { damping: 12, stiffness: 175 }));

    // 5) Green medical leaf blooms strongly upward out of stem
    leafOpacity.value = withDelay(d0 + Math.round(680 * s), withTiming(1, { duration: Math.round(220 * s), easing: EASE_OUT }));
    leafY.value = withDelay(d0 + Math.round(680 * s), withSpring(0, { damping: 12, stiffness: 175, mass: 0.82 }));
    leafScale.value = withDelay(d0 + Math.round(680 * s), withSpring(1, { damping: 11, stiffness: 180, mass: 0.82 }));
    leafRotate.value = withDelay(d0 + Math.round(680 * s), withSpring(0, { damping: 12, stiffness: 170 }));

    // Crisp Blue/Green/White botanical sparkle burst around leaf & swoosh
    sparkleOpacity.value = withDelay(
      d0 + Math.round(760 * s),
      withSequence(
        withTiming(1, { duration: Math.round(180 * s), easing: Easing.out(Easing.quad) }),
        withDelay(Math.round(360 * s), withTiming(0, { duration: Math.round(340 * s), easing: Easing.in(Easing.quad) }))
      )
    );
    sparkleScale.value = withDelay(
      d0 + Math.round(760 * s),
      withTiming(1.22, { duration: Math.round(720 * s), easing: EASE_OUT })
    );

    // Subtle soft white glass sheen sweep clipped inside the emblem box
    sheenOpacity.value = withDelay(
      d0 + Math.round(980 * s),
      withSequence(
        withTiming(0.42, { duration: Math.round(100 * s), easing: Easing.out(Easing.quad) }),
        withDelay(Math.round(220 * s), withTiming(0, { duration: Math.round(160 * s), easing: Easing.in(Easing.quad) }))
      )
    );
    sheenX.value = withDelay(
      d0 + Math.round(980 * s),
      withTiming(270, { duration: Math.round(480 * s), easing: Easing.inOut(Easing.cubic) })
    );

    // One-shot haptic right as capsule & leaf lock into the official emblem
    const hapticTimer = setTimeout(() => {
      fireHapticOnce();
    }, d0 + Math.round(860 * s));

    // 6) Official NIYANSH PHARMA wordmark rises cleanly + Blue -> Green accent bar draws + calm waves glide
    wordOpacity.value = withDelay(d0 + Math.round(860 * s), withTiming(1, { duration: Math.round(380 * s), easing: EASE_OUT }));
    wordY.value = withDelay(d0 + Math.round(860 * s), withTiming(0, { duration: Math.round(400 * s), easing: EASE_OUT }));

    barOpacity.value = withDelay(d0 + Math.round(1020 * s), withTiming(1, { duration: Math.round(160 * s), easing: EASE_OUT }));
    barProgress.value = withDelay(d0 + Math.round(1020 * s), withTiming(1, { duration: Math.round(420 * s), easing: EASE_OUT }));

    waveOpacity.value = withDelay(d0 + Math.round(720 * s), withTiming(0.38, { duration: Math.round(520 * s), easing: EASE_OUT }));
    waveShiftX.value = withDelay(d0 + Math.round(720 * s), withTiming(0, { duration: Math.round(760 * s), easing: EASE_OUT }));

    const doneTimer = setTimeout(() => setSequenceDone(true), d0 + (fast ? 1150 : 1960));
    const safetyTimer = setTimeout(() => setSequenceDone(true), 4200);

    return () => {
      clearTimeout(hapticTimer);
      clearTimeout(doneTimer);
      clearTimeout(safetyTimer);
    };
  }, [
    barOpacity,
    barProgress,
    capOpacity,
    capRotate,
    capScale,
    capY,
    leafOpacity,
    leafRotate,
    leafScale,
    leafY,
    nOpacity,
    nRotate,
    nScale,
    nX,
    pOpacity,
    pRotate,
    pScale,
    pX,
    reducedMotion,
    sheenOpacity,
    sheenX,
    sparkleOpacity,
    sparkleScale,
    trailBlueOffset,
    trailGreenOffset,
    trailOpacity,
    waveOpacity,
    waveShiftX,
    wordOpacity,
    wordY,
  ]);

  const logoW = Math.min(244, screenWidth * 0.64);
  const emblemH = logoW * EMBLEM_RATIO;
  const wordH = logoW * WORDMARK_RATIO;
  const waveW = screenWidth * 1.32;

  // Compute exact pixel center of AuthHeroShell's expanded Login hero logo for seamless glide handoff
  // (Compensate half of accentTrack height + marginTop = 20.5/2 so the emblem+wordmark optical center matches 1:1)
  const safeTop = Math.max(
    insets.top,
    Platform.OS === 'android' ? RNStatusBar.currentHeight || 0 : 0,
    24
  );
  const loginHeroH = Math.max(280, Math.min(360, Math.round(screenHeight * 0.41)));
  const heroLogoCenterY = safeTop + (loginHeroH - 28 - safeTop) / 2;
  const splashCenterY = screenHeight / 2;
  const heroLogoW = Math.min(208, screenWidth * 0.54);
  const glideTargetScale = heroLogoW / logoW;
  const glideTargetY = heroLogoCenterY - splashCenterY + 10.25 * glideTargetScale;

  // 2-stage handoff: glide official logo straight into Login's ~41% Navy hero center (zero overlap over form!)
  useEffect(() => {
    if (!sequenceDone || !isReady || exitStartedRef.current || finishedRef.current) return;
    exitStartedRef.current = true;

    const handoffToLogin = !isAuthenticatedRef.current && !reducedMotion;
    const glideMs = handoffToLogin ? 320 : reducedMotion ? 100 : 160;
    const backdropOutMs = reducedMotion ? 180 : 220;

    barOpacity.value = withTiming(0, { duration: 150, easing: Easing.out(Easing.cubic) });
    waveOpacity.value = withTiming(0, { duration: 180, easing: Easing.out(Easing.cubic) });

    if (handoffToLogin) {
      // Glide logo straight UP into exact Login hero center & scale cleanly to match AuthHeroShell
      sceneShiftY.value = withTiming(glideTargetY, { duration: glideMs, easing: EASE_OUT });
      sceneScale.value = withTiming(glideTargetScale, { duration: glideMs, easing: EASE_OUT });
    } else {
      sceneOpacity.value = withTiming(0, { duration: glideMs, easing: Easing.out(Easing.cubic) });
      if (!reducedMotion) {
        sceneScale.value = withTiming(0.97, { duration: glideMs, easing: Easing.out(Easing.cubic) });
        sceneShiftY.value = withTiming(-10, { duration: glideMs, easing: Easing.out(Easing.cubic) });
      }
    }

    const revealTimer = setTimeout(() => {
      fireExitStart();
      if (handoffToLogin) {
        sceneOpacity.value = withTiming(0, { duration: backdropOutMs, easing: Easing.out(Easing.cubic) });
      }
      backdropOpacity.value = withTiming(
        0,
        { duration: backdropOutMs, easing: Easing.out(Easing.cubic) },
        (ok) => {
          if (ok) runOnJS(fireFinish)();
        }
      );
    }, glideMs);

    return () => clearTimeout(revealTimer);
  }, [
    backdropOpacity,
    barOpacity,
    glideTargetScale,
    glideTargetY,
    isReady,
    reducedMotion,
    sceneOpacity,
    sceneScale,
    sceneShiftY,
    sequenceDone,
    waveOpacity,
  ]);

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.value,
  }));

  const sceneStyle = useAnimatedStyle(() => ({
    opacity: sceneOpacity.value,
    transform: [{ translateY: sceneShiftY.value }, { scale: sceneScale.value }],
  }));

  const trailLayerStyle = useAnimatedStyle(() => ({
    opacity: trailOpacity.value,
  }));

  const blueTrailProps = useAnimatedProps(() => ({
    strokeDashoffset: trailBlueOffset.value,
  }));

  const greenTrailProps = useAnimatedProps(() => ({
    strokeDashoffset: trailGreenOffset.value,
  }));

  const nStyle = useAnimatedStyle(() => ({
    opacity: nOpacity.value,
    transform: [
      { translateX: nX.value },
      { scale: nScale.value },
      { rotate: `${nRotate.value}deg` },
    ],
  }));

  const pStyle = useAnimatedStyle(() => ({
    opacity: pOpacity.value,
    transform: [
      { translateX: pX.value },
      { scale: pScale.value },
      { rotate: `${pRotate.value}deg` },
    ],
  }));

  const capStyle = useAnimatedStyle(() => ({
    opacity: capOpacity.value,
    transform: [
      { translateY: capY.value },
      { scale: capScale.value },
      { rotate: `${capRotate.value}deg` },
    ],
  }));

  const leafStyle = useAnimatedStyle(() => ({
    opacity: leafOpacity.value,
    transform: [
      { translateY: leafY.value },
      { scale: leafScale.value },
      { rotate: `${leafRotate.value}deg` },
    ],
  }));

  const sparkleStyle = useAnimatedStyle(() => ({
    opacity: sparkleOpacity.value,
    transform: [{ scale: sparkleScale.value }],
  }));

  const sheenStyle = useAnimatedStyle(() => ({
    opacity: sheenOpacity.value,
    transform: [{ translateX: sheenX.value }, { rotate: '22deg' }],
  }));

  const wordStyle = useAnimatedStyle(() => ({
    opacity: wordOpacity.value,
    transform: [{ translateY: wordY.value }],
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

  const waveStyle = useAnimatedStyle(() => ({
    opacity: waveOpacity.value,
    transform: [{ translateX: waveShiftX.value }],
  }));

  return (
    <Animated.View
      style={[styles.container, backdropStyle]}
      pointerEvents={exiting ? 'none' : 'auto'}
    >
      <StatusBar style="light" />

      {/* Subtle bottom brand waves matching official Royal-Blue + Pharma-Green + Teal */}
      <Animated.View
        pointerEvents="none"
        style={[styles.waveWrap, { width: waveW, left: -screenWidth * 0.16 }, waveStyle]}
      >
        <Svg width="100%" height={130} viewBox="0 0 460 130" preserveAspectRatio="none">
          <Defs>
            <SvgGrad id="offWaveBlue" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0%" stopColor="#155E95" stopOpacity="0.85" />
              <Stop offset="55%" stopColor="#0D9488" stopOpacity="0.65" />
              <Stop offset="100%" stopColor="#2E9E36" stopOpacity="0.72" />
            </SvgGrad>
            <SvgGrad id="offWaveGreen" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0%" stopColor="#0A365C" stopOpacity="0.9" />
              <Stop offset="60%" stopColor="#155E95" stopOpacity="0.72" />
              <Stop offset="100%" stopColor="#2E9E36" stopOpacity="0.58" />
            </SvgGrad>
          </Defs>
          <Path
            d="M 0 68 C 110 22, 232 104, 348 48 C 398 24, 434 28, 460 20 L 460 130 L 0 130 Z"
            fill="url(#offWaveBlue)"
          />
          <Path
            d="M 0 92 C 124 44, 246 118, 366 66 C 410 48, 438 46, 460 40 L 460 130 L 0 130 Z"
            fill="url(#offWaveGreen)"
          />
        </Svg>
      </Animated.View>

      {/* Twin curved Royal-Blue & Pharma-Green ribbon trails drawn live */}
      {!reducedMotion ? (
        <Animated.View pointerEvents="none" style={[styles.trailWrap, trailLayerStyle]}>
          <Svg width={screenWidth} height={190} viewBox="0 0 400 190" preserveAspectRatio="none">
            <Defs>
              <SvgGrad id="ribbonBlue" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0%" stopColor="#155E95" stopOpacity="0" />
                <Stop offset="55%" stopColor="#2563EB" stopOpacity="0.9" />
                <Stop offset="100%" stopColor="#93C5FD" stopOpacity="0.95" />
              </SvgGrad>
              <SvgGrad id="ribbonGreen" x1="1" y1="0" x2="0" y2="0">
                <Stop offset="0%" stopColor="#2E9E36" stopOpacity="0" />
                <Stop offset="55%" stopColor="#2E9E36" stopOpacity="0.9" />
                <Stop offset="100%" stopColor="#86EFAC" stopOpacity="0.95" />
              </SvgGrad>
            </Defs>
            <AnimatedPath
              d="M -10 132 C 88 148, 138 38, 250 74 C 296 90, 336 86, 412 42"
              fill="none"
              stroke="url(#ribbonBlue)"
              strokeWidth={3.2}
              strokeLinecap="round"
              strokeDasharray={TRAIL_LEN}
              animatedProps={blueTrailProps}
            />
            <AnimatedPath
              d="M 410 118 C 312 138, 256 32, 146 82 C 98 104, 58 106, -12 58"
              fill="none"
              stroke="url(#ribbonGreen)"
              strokeWidth={2.8}
              strokeLinecap="round"
              strokeDasharray={TRAIL_LEN}
              animatedProps={greenTrailProps}
            />
          </Svg>
        </Animated.View>
      ) : null}

      {/* Assembled 5-Layer Official Website Logo */}
      <Animated.View style={[styles.center, sceneStyle]}>
        <View style={{ width: logoW, height: emblemH, position: 'relative' }}>
          {/* Layer 1: Official Royal-Blue "N" */}
          <Animated.View style={[styles.layer, { width: logoW, height: emblemH }, nStyle]}>
            <Image
              source={require('../../assets/splash-parts/part-n.png')}
              style={{ width: logoW, height: emblemH }}
              contentFit="contain"
            />
          </Animated.View>

          {/* Layer 2: Official Blue Swoosh + Pharma-Green "P" */}
          <Animated.View style={[styles.layer, { width: logoW, height: emblemH }, pStyle]}>
            <Image
              source={require('../../assets/splash-parts/part-p-swoosh.png')}
              style={{ width: logoW, height: emblemH }}
              contentFit="contain"
            />
          </Animated.View>

          {/* Layer 3: Official Blue/White Medicine Capsule */}
          <Animated.View style={[styles.layer, { width: logoW, height: emblemH }, capStyle]}>
            <Image
              source={require('../../assets/splash-parts/part-capsule.png')}
              style={{ width: logoW, height: emblemH }}
              contentFit="contain"
            />
          </Animated.View>

          {/* Layer 4: Official Pharma-Green Medical Leaf */}
          <Animated.View style={[styles.layer, { width: logoW, height: emblemH }, leafStyle]}>
            <Image
              source={require('../../assets/splash-parts/part-leaf.png')}
              style={{ width: logoW, height: emblemH }}
              contentFit="contain"
            />
          </Animated.View>

          {/* Botanical Blue/Green/White sparkle burst around leaf & swoosh */}
          <Animated.View pointerEvents="none" style={[styles.sparkleWrap, sparkleStyle]}>
            <Svg width={logoW} height={emblemH} viewBox="0 0 360 169">
              <Circle cx="176" cy="24" r="3.6" fill="#4ADE80" opacity="0.95" />
              <Circle cx="212" cy="14" r="2.6" fill="#60A5FA" opacity="0.9" />
              <Circle cx="232" cy="36" r="3.0" fill="#FFFFFF" opacity="0.88" />
              <Circle cx="148" cy="34" r="2.3" fill="#86EFAC" opacity="0.85" />
              <Circle cx="152" cy="84" r="2.2" fill="#93C5FD" opacity="0.8" />
              <Circle cx="204" cy="96" r="2.5" fill="#4ADE80" opacity="0.8" />
              <Circle cx="192" cy="6" r="2.0" fill="#FFFFFF" opacity="0.92" />
            </Svg>
          </Animated.View>

          {/* Delicate diagonal glass sheen clipped cleanly inside emblem bounds */}
          <View pointerEvents="none" style={[styles.sheenClip, { width: logoW, height: emblemH }]}>
            <Animated.View style={[styles.sheenStripe, sheenStyle]} />
          </View>
        </View>

        {/* Layer 5: Official NIYANSH PHARMA • CARE • QUALITY • TRUST wordmark */}
        <Animated.View style={[{ width: logoW, height: wordH }, wordStyle]}>
          <Image
            source={require('../../assets/splash-parts/part-wordmark.png')}
            style={{ width: logoW, height: wordH }}
            contentFit="contain"
          />
        </Animated.View>

        {/* Crisp Blue -> Pharma Green brand accent underline */}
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
    backgroundColor: OFFICIAL_NAVY,
    zIndex: 9999,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  waveWrap: {
    position: 'absolute',
    bottom: 0,
    height: 130,
  },
  trailWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '36%',
    height: 190,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  layer: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  sparkleWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  sheenClip: {
    position: 'absolute',
    top: 0,
    left: 0,
    overflow: 'hidden',
  },
  sheenStripe: {
    position: 'absolute',
    top: -36,
    bottom: -36,
    left: 0,
    width: 28,
    backgroundColor: 'rgba(255, 255, 255, 0.34)',
  },
  accentTrack: {
    width: ACCENT_W,
    height: 2.5,
    borderRadius: 2,
    overflow: 'hidden',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    marginTop: 18,
  },
  accentFillWrap: {
    width: ACCENT_W,
    height: 2.5,
    borderRadius: 2,
    overflow: 'hidden',
  },
  accentGradient: {
    width: ACCENT_W,
    height: 2.5,
  },
});
