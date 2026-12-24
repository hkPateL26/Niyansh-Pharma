import React, { useEffect } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useTheme } from '../src/context/ThemeContext';

WebBrowser.maybeCompleteAuthSession();

export default function GoogleAuthRedirectScreen() {
  const { colors, isDark } = useTheme();

  useEffect(() => {
    try {
      WebBrowser.maybeCompleteAuthSession();
    } catch {
      // Ignore if session already closed
    }

    const timer = setTimeout(() => {
      router.replace('/(tabs)/profile');
    }, 800);

    return () => clearTimeout(timer);
  }, []);

  return (
    <View style={[styles.container, { backgroundColor: isDark ? '#07111E' : '#07223B' }]}>
      <View
        style={[
          styles.card,
          {
            backgroundColor: isDark ? colors.surface : '#FFFFFF',
            borderColor: isDark ? colors.border : '#DCE3EC',
          },
        ]}
      >
        <View
          style={{
            width: 84,
            height: 84,
            borderRadius: 20,
            backgroundColor: '#FFFFFF',
            padding: 12,
            borderWidth: 1,
            borderColor: isDark ? colors.border : '#E2E8F0',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: 18,
          }}
        >
          <Image
            source={require('../assets/np-mark.png')}
            style={{ width: '100%', height: '100%' }}
            resizeMode="contain"
          />
        </View>
        <ActivityIndicator size="large" color={colors.teal} style={styles.spinner} />
        <Text allowFontScaling={false} style={[styles.title, { color: colors.text }]}>
          Completing Google Sign-In...
        </Text>
        <Text allowFontScaling={false} style={[styles.subtitle, { color: colors.textMuted }]}>
          Redirecting you back to your Chemist Profile
        </Text>

        <Pressable
          onPress={() => router.replace('/(tabs)/profile')}
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: colors.teal, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <Text allowFontScaling={false} style={styles.buttonText}>
            Go Back to Profile
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 18,
    borderWidth: 1,
    padding: 28,
    alignItems: 'center',
  },
  logo: {
    width: 76,
    height: 76,
    marginBottom: 18,
  },
  spinner: {
    marginBottom: 16,
  },
  title: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 16,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: 'PlusJakartaSans_400Regular',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 22,
  },
  button: {
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 12,
  },
  buttonText: {
    fontFamily: 'PlusJakartaSans_600SemiBold',
    fontSize: 14,
    color: '#FFFFFF',
  },
});
