import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { CheckCircle2, Circle } from 'lucide-react-native';
import { getPasswordRules } from '../shared/passwordValidation';
import { useTheme } from '../context/ThemeContext';

export function PasswordChecklist({
  password,
  isAdmin = false,
}: {
  password: string;
  isAdmin?: boolean;
}) {
  const { colors, isDark } = useTheme();
  const rules = getPasswordRules(password, isAdmin);
  const okColor = isDark ? '#34D399' : '#059669';

  return (
    <View style={[styles.wrap, { backgroundColor: colors.surfaceAlt, borderColor: colors.borderSubtle }]}>
      {rules.map((rule) => (
        <View key={rule.key} style={styles.row}>
          {rule.met ? (
            <CheckCircle2 color={okColor} size={13.5} />
          ) : (
            <Circle color={colors.textMuted} size={13.5} />
          )}
          <Text
            allowFontScaling={false}
            style={[
              styles.text,
              {
                color: rule.met ? okColor : colors.textMuted,
                fontFamily: rule.met ? 'PlusJakartaSans_600SemiBold' : 'PlusJakartaSans_400Regular',
              },
            ]}
          >
            {rule.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 7,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    gap: 5,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  text: {
    fontSize: 11.5,
    lineHeight: 15,
    includeFontPadding: false,
  },
});
