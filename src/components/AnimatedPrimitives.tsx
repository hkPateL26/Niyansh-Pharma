import React, { useEffect } from 'react';
import { Pressable, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { triggerLightHaptic } from '../utils/haptics';

interface AnimatedPressProps {
  children: React.ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  haptic?: boolean;
}

/**
 * Clean, subtle 0.97 scale & opacity tap feedback (no bouncy springs).
 */
export function AnimatedPressCard({
  children,
  onPress,
  disabled = false,
  style,
  containerStyle,
  haptic = true,
}: AnimatedPressProps) {
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));

  return (
    <Pressable
      disabled={disabled}
      style={containerStyle}
      onPressIn={() => {
        scale.value = withTiming(0.97, { duration: 90 });
        opacity.value = withTiming(0.92, { duration: 90 });
      }}
      onPressOut={() => {
        scale.value = withTiming(1, { duration: 120 });
        opacity.value = withTiming(1, { duration: 120 });
      }}
      onPress={() => {
        if (haptic) triggerLightHaptic();
        onPress?.();
      }}
    >
      <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>
    </Pressable>
  );
}

export const AnimatedButton = AnimatedPressCard;

export function ShimmerSkeleton({
  cardBg,
  borderColor,
  shimmerBg,
  variant = 'horizontal',
}: {
  cardBg: string;
  borderColor: string;
  shimmerBg: string;
  variant?: 'horizontal' | 'grid';
}) {
  const opacity = useSharedValue(0.45);

  useEffect(() => {
    opacity.value = withRepeat(withTiming(0.88, { duration: 750 }), -1, true);
  }, [opacity]);

  const pulseStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <View
      style={[
        styles.skeletonCard,
        variant === 'horizontal' ? styles.skeletonHorizontal : styles.skeletonGrid,
        { backgroundColor: cardBg, borderColor },
      ]}
    >
      <Animated.View style={[styles.skeletonImg, { backgroundColor: shimmerBg }, pulseStyle]} />
      <View style={styles.skeletonBody}>
        <Animated.View style={[styles.lineShort, { backgroundColor: shimmerBg }, pulseStyle]} />
        <Animated.View style={[styles.lineLong, { backgroundColor: shimmerBg }, pulseStyle]} />
        <Animated.View style={[styles.lineMed, { backgroundColor: shimmerBg }, pulseStyle]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  skeletonCard: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  skeletonHorizontal: {
    width: 176,
    height: 236,
  },
  skeletonGrid: {
    flex: 1,
    height: 232,
    margin: 5,
  },
  skeletonImg: {
    height: 102,
    width: '100%',
  },
  skeletonBody: {
    padding: 10,
    gap: 8,
  },
  lineShort: {
    height: 10,
    width: '55%',
    borderRadius: 4,
  },
  lineLong: {
    height: 14,
    width: '88%',
    borderRadius: 4,
  },
  lineMed: {
    height: 14,
    width: '62%',
    borderRadius: 4,
  },
});
