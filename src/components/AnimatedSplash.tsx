import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  Defs,
  G,
  LinearGradient as SvgLinearGradient,
  Path,
  Rect,
  Stop,
} from 'react-native-svg';

interface AnimatedSplashProps {
  onFinish: () => void;
}

const FONT_SEMIBOLD = 'PlusJakartaSans_600SemiBold';
const FONT_BOLD = 'PlusJakartaSans_700Bold';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedG = Animated.createAnimatedComponent(G);

const NIYANSH_LETTERS = ['N', 'I', 'Y', 'A', 'N', 'S', 'H'];
const PHARMA_LETTERS = ['P', 'H', 'A', 'R', 'M', 'A'];

function AnimatedLetter({
  char,
  index,
  baseDelay,
  stepDelay,
  style,
  isNiyanshA = false,
}: {
  char: string;
  index: number;
  baseDelay: number;
  stepDelay: number;
  style: object;
  isNiyanshA?: boolean;
}) {
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(8);
  const scale = useSharedValue(0.88);

  useEffect(() => {
    const d = baseDelay + index * stepDelay;
    opacity.value = withDelay(d, withTiming(1, { duration: 220, easing: Easing.out(Easing.cubic) }));
    translateY.value = withDelay(d, withTiming(0, { duration: 240, easing: Easing.out(Easing.cubic) }));
    scale.value = withDelay(d, withTiming(1, { duration: 240, easing: Easing.out(Easing.cubic) }));
  }, [baseDelay, index, opacity, scale, stepDelay, translateY]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }, { scale: scale.value }],
  }));

  return (
    <Animated.View style={[styles.letterBox, animStyle]}>
      <Text allowFontScaling={false} style={style}>
        {char}
      </Text>
      {isNiyanshA ? <View style={styles.aGreenTriangle} /> : null}
    </Animated.View>
  );
}

export function AnimatedSplash({ onFinish }: AnimatedSplashProps) {
  const containerOpacity = useSharedValue(1);

  // Stroke-draw progress (1 = hidden, 0 = fully drawn)
  const nStroke = useSharedValue(1);
  const pStroke = useSharedValue(1);
  const leafStroke = useSharedValue(1);
  const capsuleStroke = useSharedValue(1);

  // Gradient fill opacity (fades in as strokes finish)
  const markFillOpacity = useSharedValue(0);
  const capsuleOpacity = useSharedValue(0);

  // — PHARMA — divider lines
  const lineScaleX = useSharedValue(0);

  // CARE • QUALITY • TRUST
  const tagOpacity = useSharedValue(0);
  const tagTranslateY = useSharedValue(8);

  useEffect(() => {
    // 1. Draw NP strokes sequentially
    nStroke.value = withTiming(0, { duration: 680, easing: Easing.inOut(Easing.cubic) });
    pStroke.value = withDelay(220, withTiming(0, { duration: 680, easing: Easing.inOut(Easing.cubic) }));
    leafStroke.value = withDelay(380, withTiming(0, { duration: 500, easing: Easing.out(Easing.cubic) }));
    capsuleStroke.value = withDelay(440, withTiming(0, { duration: 480, easing: Easing.out(Easing.cubic) }));

    // Fill gradients smoothly once outlines are drawn
    markFillOpacity.value = withDelay(540, withTiming(1, { duration: 420, easing: Easing.out(Easing.ease) }));
    capsuleOpacity.value = withDelay(600, withTiming(1, { duration: 360, easing: Easing.out(Easing.ease) }));

    // 2. Divider lines expand
    lineScaleX.value = withDelay(1120, withTiming(1, { duration: 420, easing: Easing.out(Easing.cubic) }));

    // 3. Tagline fades in
    tagOpacity.value = withDelay(1580, withTiming(1, { duration: 380, easing: Easing.out(Easing.cubic) }));
    tagTranslateY.value = withDelay(1580, withTiming(0, { duration: 380, easing: Easing.out(Easing.cubic) }));

    // 4. Exit fade out
    containerOpacity.value = withDelay(
      2350,
      withTiming(0, { duration: 380, easing: Easing.out(Easing.ease) }, (finished) => {
        if (finished) {
          runOnJS(onFinish)();
        }
      })
    );
  }, [
    capsuleOpacity,
    capsuleStroke,
    containerOpacity,
    leafStroke,
    lineScaleX,
    markFillOpacity,
    nStroke,
    onFinish,
    pStroke,
    tagOpacity,
    tagTranslateY,
  ]);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: containerOpacity.value,
  }));

  const lineStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: lineScaleX.value }],
  }));

  const tagStyle = useAnimatedStyle(() => ({
    opacity: tagOpacity.value,
    transform: [{ translateY: tagTranslateY.value }],
  }));

  // Animated SVG props for stroke drawing
  const nProps = useAnimatedProps(() => ({
    strokeDashoffset: nStroke.value * 520,
    fillOpacity: markFillOpacity.value,
  }));

  const pProps = useAnimatedProps(() => ({
    strokeDashoffset: pStroke.value * 520,
    fillOpacity: markFillOpacity.value,
  }));

  const leafProps = useAnimatedProps(() => ({
    strokeDashoffset: leafStroke.value * 180,
    fillOpacity: markFillOpacity.value,
  }));

  const capsuleGroupProps = useAnimatedProps(() => ({
    opacity: capsuleOpacity.value,
  }));

  const capsuleOutlineProps = useAnimatedProps(() => ({
    strokeDashoffset: capsuleStroke.value * 140,
  }));

  return (
    <Animated.View style={[styles.container, containerStyle]} pointerEvents="auto">
      <View style={styles.center}>
        {/* 100% Vector NP Logo (Zero Pixelation) */}
        <Svg width={178} height={148} viewBox="0 0 180 150" style={styles.svgLogo}>
          <Defs>
            <SvgLinearGradient id="blueGrad" x1="0" y1="1" x2="1" y2="0">
              <Stop offset="0" stopColor="#0B3B8C" />
              <Stop offset="0.55" stopColor="#1D6FE2" />
              <Stop offset="1" stopColor="#0EA5E9" />
            </SvgLinearGradient>
            <SvgLinearGradient id="greenGrad" x1="0" y1="1" x2="1" y2="0">
              <Stop offset="0" stopColor="#15803D" />
              <Stop offset="0.6" stopColor="#22C55E" />
              <Stop offset="1" stopColor="#65A30D" />
            </SvgLinearGradient>
            <SvgLinearGradient id="leafGrad" x1="0" y1="1" x2="1" y2="0">
              <Stop offset="0" stopColor="#16A34A" />
              <Stop offset="1" stopColor="#84CC16" />
            </SvgLinearGradient>
          </Defs>

          {/* Blue N + Sweeping Ribbon */}
          <AnimatedPath
            d="M 18 124 L 18 42 C 18 38 24 36 28 38 L 62 76 C 48 92 48 112 62 126 C 46 116 38 98 34 86 L 34 124 Z"
            fill="url(#blueGrad)"
            stroke="#38BDF8"
            strokeWidth={2}
            strokeDasharray={520}
            animatedProps={nProps}
          />
          <AnimatedPath
            d="M 52 98 C 46 82 62 66 84 48 C 102 32 114 18 116 8 C 118 28 104 50 82 68 C 66 82 58 96 64 112 C 66 118 72 124 80 126 C 62 128 56 112 52 98 Z"
            fill="url(#blueGrad)"
            stroke="#38BDF8"
            strokeWidth={1.8}
            strokeDasharray={520}
            animatedProps={nProps}
          />

          {/* Green P + Lower Curve */}
          <AnimatedPath
            d="M 68 126 C 88 128 106 112 110 88 L 136 88 C 158 88 168 74 168 58 C 168 40 156 28 134 28 L 116 28 C 112 36 108 42 104 46 L 132 46 C 144 46 150 52 150 59 C 150 67 144 72 132 72 L 104 72 C 98 72 95 76 95 82 C 94 102 82 116 68 126 Z"
            fill="url(#greenGrad)"
            stroke="#4ADE80"
            strokeWidth={2}
            strokeDasharray={520}
            animatedProps={pProps}
          />

          {/* Green Leaf */}
          <AnimatedPath
            d="M 76 50 C 72 32 82 22 98 18 C 98 34 90 46 78 52 Z"
            fill="url(#leafGrad)"
            stroke="#84CC16"
            strokeWidth={1.6}
            strokeDasharray={180}
            animatedProps={leafProps}
          />

          {/* Tilted Capsule in Center */}
          <G transform="translate(81, 95) rotate(-45)">
            <AnimatedG animatedProps={capsuleGroupProps}>
              <Rect x={-20} y={-9} width={40} height={18} rx={9} fill="#FFFFFF" />
              <Path d="M 0 -9 L 11 -9 A 9 9 0 0 1 11 9 L 0 9 Z" fill="#1D6FE2" />
            </AnimatedG>
            <AnimatedPath
              d="M -11 -9 L 11 -9 A 9 9 0 0 1 11 9 L -11 9 A 9 9 0 0 1 -11 -9 Z"
              fill="none"
              stroke="#38BDF8"
              strokeWidth={1.8}
              strokeDasharray={140}
              animatedProps={capsuleOutlineProps}
            />
          </G>
        </Svg>

        {/* Letter-by-Letter NIYANSH */}
        <View style={styles.wordRow}>
          {NIYANSH_LETTERS.map((ch, idx) => (
            <AnimatedLetter
              key={`n-${idx}`}
              char={ch}
              index={idx}
              baseDelay={640}
              stepDelay={70}
              style={styles.brandTitle}
              isNiyanshA={ch === 'A'}
            />
          ))}
        </View>

        {/* — P H A R M A — */}
        <View style={styles.pharmaRow}>
          <Animated.View style={[styles.dividerLine, lineStyle]} />
          <View style={styles.pharmaLetters}>
            {PHARMA_LETTERS.map((ch, idx) => (
              <AnimatedLetter
                key={`p-${idx}`}
                char={ch}
                index={idx}
                baseDelay={1150}
                stepDelay={55}
                style={styles.pharmaText}
              />
            ))}
          </View>
          <Animated.View style={[styles.dividerLine, lineStyle]} />
        </View>

        {/* CARE • QUALITY • TRUST */}
        <Animated.View style={[styles.tagRow, tagStyle]}>
          <Text allowFontScaling={false} style={styles.tagText}>
            CARE
          </Text>
          <View style={[styles.tagDot, { backgroundColor: '#38BDF8' }]} />
          <Text allowFontScaling={false} style={styles.tagText}>
            QUALITY
          </Text>
          <View style={[styles.tagDot, { backgroundColor: '#4ADE80' }]} />
          <Text allowFontScaling={false} style={styles.tagText}>
            TRUST
          </Text>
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
    backgroundColor: '#0D192B',
    zIndex: 9999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  svgLogo: {
    marginBottom: 8,
  },
  wordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  letterBox: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  brandTitle: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 32,
    includeFontPadding: false,
  },
  aGreenTriangle: {
    position: 'absolute',
    bottom: 6,
    width: 0,
    height: 0,
    borderLeftWidth: 4,
    borderRightWidth: 4,
    borderBottomWidth: 7,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderBottomColor: '#22C55E',
  },
  pharmaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 6,
  },
  pharmaLetters: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  dividerLine: {
    width: 34,
    height: 1.5,
    backgroundColor: 'rgba(203, 213, 225, 0.7)',
  },
  pharmaText: {
    color: '#4ADE80',
    fontFamily: FONT_BOLD,
    fontSize: 15,
    includeFontPadding: false,
  },
  tagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  tagText: {
    color: '#E2E8F0',
    fontFamily: FONT_SEMIBOLD,
    fontSize: 11,
    letterSpacing: 2,
    includeFontPadding: false,
  },
  tagDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
});
