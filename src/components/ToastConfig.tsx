import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react-native';
import type { ToastConfig, ToastConfigParams } from 'react-native-toast-message';

const FONT_REGULAR = 'PlusJakartaSans_400Regular';
const FONT_BOLD = 'PlusJakartaSans_700Bold';

type ToastVariant = 'success' | 'info' | 'error';

const VARIANT_META: Record<
  ToastVariant,
  {
    accent: string;
    tintLight: string;
    tintDark: string;
    Icon: typeof CheckCircle2;
  }
> = {
  success: {
    accent: '#10B981',
    tintLight: 'rgba(16, 185, 129, 0.14)',
    tintDark: 'rgba(16, 185, 129, 0.22)',
    Icon: CheckCircle2,
  },
  info: {
    accent: '#0D9488',
    tintLight: 'rgba(13, 148, 136, 0.14)',
    tintDark: 'rgba(45, 212, 191, 0.2)',
    Icon: Info,
  },
  error: {
    accent: '#DC2626',
    tintLight: 'rgba(220, 38, 38, 0.12)',
    tintDark: 'rgba(239, 68, 68, 0.22)',
    Icon: AlertCircle,
  },
};

function BrandedToastCard({
  variant,
  isDark,
  text1,
  text2,
  onPress,
}: {
  variant: ToastVariant;
  isDark: boolean;
  text1?: string;
  text2?: string;
  onPress?: () => void;
}) {
  const { accent, tintLight, tintDark, Icon } = VARIANT_META[variant];
  const cardBg = isDark ? '#1E293B' : '#FFFFFF';
  const borderColor = isDark ? '#334155' : '#E2E8F0';
  const titleColor = isDark ? '#F8FAFC' : '#0F172A';
  const subColor = isDark ? '#CBD5E1' : '#475569';

  return (
    <TouchableOpacity
      activeOpacity={onPress ? 0.9 : 1}
      disabled={!onPress}
      onPress={onPress}
      style={[
        styles.container,
        {
          backgroundColor: cardBg,
          borderColor,
        },
      ]}
    >
      <View style={[styles.accentBar, { backgroundColor: accent }]} />
      <View
        style={[
          styles.iconCircle,
          { backgroundColor: isDark ? tintDark : tintLight },
        ]}
      >
        <Icon color={accent} size={18} strokeWidth={2.3} />
      </View>
      <View style={styles.textWrap}>
        {text1 ? (
          <Text
            allowFontScaling={false}
            numberOfLines={2}
            style={[styles.title, { color: titleColor }]}
          >
            {text1}
          </Text>
        ) : null}
        {text2 ? (
          <Text
            allowFontScaling={false}
            numberOfLines={3}
            style={[styles.subtitle, { color: subColor }]}
          >
            {text2}
          </Text>
        ) : null}
      </View>
    </TouchableOpacity>
  );
}

/**
 * High-contrast floating Toast configuration so notifications stand out crisply
 * against Niyansh Pharma's deep Navy (#07223B) headers in both Light and Dark mode.
 */
export function createToastConfig(isDark: boolean): ToastConfig {
  const make = (variant: ToastVariant) => (props: ToastConfigParams<unknown>) => (
    <BrandedToastCard
      variant={variant}
      isDark={isDark}
      text1={props.text1}
      text2={props.text2}
      onPress={props.onPress}
    />
  );

  return {
    success: make('success'),
    info: make('info'),
    error: make('error'),
  };
}

const styles = StyleSheet.create({
  container: {
    width: '92%',
    maxWidth: 420,
    minHeight: 58,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'hidden',
    paddingRight: 14,
    paddingVertical: 11,
    gap: 11,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 14,
    elevation: 8,
  },
  accentBar: {
    width: 4,
    alignSelf: 'stretch',
    marginVertical: -11,
  },
  iconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  textWrap: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  title: {
    fontFamily: FONT_BOLD,
    fontSize: 13.5,
    lineHeight: 18,
    includeFontPadding: false,
  },
  subtitle: {
    fontFamily: FONT_REGULAR,
    fontSize: 12,
    lineHeight: 16.5,
    includeFontPadding: false,
  },
});
