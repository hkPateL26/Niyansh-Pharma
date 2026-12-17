import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { AlertTriangle } from 'lucide-react-native';

interface CreditLimitBarProps {
  creditLimit: number;
  usedAmount?: number;
  isDark?: boolean;
  trackColor: string;
  textMutedColor: string;
}

export function CreditLimitBar({
  creditLimit,
  usedAmount = 0,
  isDark = false,
  trackColor,
  textMutedColor,
}: CreditLimitBarProps) {
  const safeLimit = Number(creditLimit || 0);
  const safeUsed = Math.max(0, Number(usedAmount || 0));
  const usagePct =
    safeLimit > 0 && safeUsed > 0
      ? Math.min(100, Math.round((safeUsed / safeLimit) * 100))
      : 0;

  const isCritical = usagePct >= 90;
  const isNear = usagePct >= 70 && usagePct < 90;

  const barColor = isCritical
    ? isDark
      ? '#EF4444'
      : '#DC2626'
    : isNear
      ? isDark
        ? '#F59E0B'
        : '#B45309'
      : isDark
        ? '#2DD4BF'
        : '#0F766E';

  const badgeBg = isCritical
    ? isDark
      ? 'rgba(239, 68, 68, 0.28)'
      : 'rgba(220, 38, 38, 0.16)'
    : isNear
      ? isDark
        ? 'rgba(245, 158, 11, 0.28)'
        : 'rgba(180, 83, 9, 0.16)'
      : 'transparent';

  const badgeTextColor = isCritical
    ? isDark
      ? '#FEE2E2'
      : '#DC2626'
    : isNear
      ? isDark
        ? '#FEF3C7'
        : '#B45309'
      : barColor;

  const progressWidth = useSharedValue(0);
  const pulseOpacity = useSharedValue(1);

  useEffect(() => {
    progressWidth.value = withTiming(usagePct, {
      duration: 650,
      easing: Easing.out(Easing.cubic),
    });

    if (isCritical) {
      pulseOpacity.value = withRepeat(
        withSequence(
          withTiming(0.45, { duration: 550, easing: Easing.inOut(Easing.ease) }),
          withTiming(1, { duration: 550, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        true
      );
    } else {
      pulseOpacity.value = withTiming(1, { duration: 250 });
    }
  }, [isCritical, progressWidth, pulseOpacity, usagePct]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${progressWidth.value}%`,
    opacity: pulseOpacity.value,
  }));

  const warningPulseStyle = useAnimatedStyle(() => ({
    opacity: isCritical ? pulseOpacity.value : 1,
  }));

  return (
    <View style={styles.wrap}>
      <View style={styles.metaRow}>
        <Text allowFontScaling={false} style={[styles.pctText, { color: textMutedColor }]}>
          {usagePct}% used
        </Text>
        {(isNear || isCritical) && (
          <Animated.View
            style={[
              styles.warnBadge,
              { backgroundColor: badgeBg },
              warningPulseStyle,
            ]}
          >
            <AlertTriangle color={badgeTextColor} size={11} />
            <Text allowFontScaling={false} style={[styles.warnText, { color: badgeTextColor }]}>
              {isCritical ? 'Credit Limit Almost Exhausted' : 'Near Credit Limit'}
            </Text>
          </Animated.View>
        )}
      </View>

      <View style={[styles.track, { backgroundColor: trackColor }]}>
        <Animated.View
          style={[
            styles.fill,
            { backgroundColor: barColor },
            fillStyle,
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 10,
    gap: 6,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  pctText: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 11,
  },
  warnBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  warnText: {
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 10,
    includeFontPadding: false,
  },
  track: {
    height: 7,
    borderRadius: 4,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 4,
  },
});
