import React from 'react';
import { StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import { AlertCircle } from 'lucide-react-native';

const FONT_SEMIBOLD = 'PlusJakartaSans_600SemiBold';

interface FieldErrorProps {
  text?: string | null;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
}

/**
 * Compact inline field-level error message (red icon + text directly beneath an input).
 * Mirrors the KYC Registration Step 2 validation style across light & dark themes.
 */
export function FieldError({ text, style, textStyle }: FieldErrorProps) {
  if (!text) return null;
  return (
    <View style={[styles.row, style]}>
      <AlertCircle color="#DC2626" size={13} />
      <Text allowFontScaling={false} style={[styles.text, textStyle]}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
    paddingHorizontal: 2,
  },
  text: {
    fontFamily: FONT_SEMIBOLD,
    fontSize: 11.5,
    lineHeight: 15,
    color: '#DC2626',
    flex: 1,
    minWidth: 0,
    includeFontPadding: false,
  },
});

export default FieldError;
