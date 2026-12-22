import React, { useEffect } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Circle } from 'react-native-svg';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

interface BrandedAuthLoaderProps {
  visible: boolean;
  title?: string;
  subtitle?: string;
}

const FONT_REGULAR = 'PlusJakartaSans_400Regular';
const FONT_BOLD = 'PlusJakartaSans_700Bold';

/**
 * Custom branded login/auth loader featuring a rotating Teal/Navy SVG arc orbiting the NP mark.
 */
export function BrandedAuthLoader({
  visible,
  title = 'Logging you in',
  subtitle = 'Getting your wholesale desk ready',
}: BrandedAuthLoaderProps) {
  const reducedMotion = useReducedMotion();
  const rotation = useSharedValue(0);
  const pulse = useSharedValue(1);
  const cardOpacity = useSharedValue(0);
  const cardScale = useSharedValue(0.95);

  useEffect(() => {
    if (!visible) {
      cancelAnimation(rotation);
      cancelAnimation(pulse);
      cardOpacity.value = 0;
      cardScale.value = 0.95;
      rotation.value = 0;
      pulse.value = 1;
      return;
    }

    cardOpacity.value = withTiming(1, { duration: 180, easing: Easing.out(Easing.cubic) });
    cardScale.value = withTiming(1, { duration: 200, easing: Easing.out(Easing.cubic) });

    if (reducedMotion) {
      pulse.value = withRepeat(
        withTiming(0.75, { duration: 700, easing: Easing.inOut(Easing.ease) }),
        -1,
        true
      );
      return () => {
        cancelAnimation(pulse);
      };
    }

    rotation.value = withRepeat(
      withTiming(360, { duration: 1050, easing: Easing.linear }),
      -1,
      false
    );
    return () => {
      cancelAnimation(rotation);
    };
  }, [cardOpacity, cardScale, pulse, reducedMotion, rotation, visible]);

  const cardStyle = useAnimatedStyle(() => ({
    opacity: cardOpacity.value,
    transform: [{ scale: cardScale.value }],
  }));

  const orbitStyle = useAnimatedStyle(() => ({
    opacity: pulse.value,
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  if (!visible) return null;

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent>
      <View style={styles.backdrop}>
        <Animated.View style={[styles.card, cardStyle]}>
          <View style={styles.ringWrap}>
            <Animated.View style={[StyleSheet.absoluteFill, orbitStyle]}>
              <Svg width={92} height={92} viewBox="0 0 92 92">
                <Circle
                  cx={46}
                  cy={46}
                  r={40}
                  stroke="rgba(7, 34, 59, 0.12)"
                  strokeWidth={4.5}
                  fill="none"
                />
                <Circle
                  cx={46}
                  cy={46}
                  r={40}
                  stroke="#0D9488"
                  strokeWidth={4.5}
                  strokeLinecap="round"
                  strokeDasharray="78 180"
                  fill="none"
                />
                <Circle
                  cx={46}
                  cy={46}
                  r={40}
                  stroke="#07223B"
                  strokeWidth={4.5}
                  strokeLinecap="round"
                  strokeDasharray="30 228"
                  strokeDashoffset={-112}
                  fill="none"
                />
              </Svg>
            </Animated.View>

            <View style={styles.markInner}>
              <Image
                source={require('../../assets/np-mark.png')}
                style={styles.markImg}
                contentFit="contain"
              />
            </View>
          </View>

          <Text allowFontScaling={false} style={styles.title}>
            {title}
          </Text>
          <Text allowFontScaling={false} style={styles.subtitle}>
            {subtitle}
          </Text>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(7, 34, 59, 0.56)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  card: {
    width: '100%',
    maxWidth: 280,
    backgroundColor: '#FFFFFF',
    borderRadius: 28,
    paddingVertical: 28,
    paddingHorizontal: 22,
    alignItems: 'center',
    shadowColor: '#07223B',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.25,
    shadowRadius: 28,
    elevation: 16,
  },
  ringWrap: {
    width: 92,
    height: 92,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  markInner: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: '#F4F7FA',
    padding: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markImg: {
    width: '100%',
    height: '100%',
  },
  title: {
    color: '#07223B',
    fontFamily: FONT_BOLD,
    fontSize: 17,
    textAlign: 'center',
    includeFontPadding: false,
  },
  subtitle: {
    color: '#64748B',
    fontFamily: FONT_REGULAR,
    fontSize: 12.5,
    textAlign: 'center',
    marginTop: 6,
    includeFontPadding: false,
  },
});
