import 'react-native-gesture-handler';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, AppState, Platform, ActivityIndicator } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { WifiOff, RefreshCw } from 'lucide-react-native';
import { QueryClient, QueryClientProvider, focusManager } from '@tanstack/react-query';
import { MD3DarkTheme, MD3LightTheme, PaperProvider } from 'react-native-paper';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import Toast from 'react-native-toast-message';
import {
  useFonts,
  PlusJakartaSans_400Regular,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { ThemeProvider, useTheme } from '../src/context/ThemeContext';
import { LanguageProvider } from '../src/context/LanguageContext';
import { AuthProvider, useAuth } from '../src/context/AuthContext';
import { DialogProvider } from '../src/context/DialogContext';
import { LoadingProvider } from '../src/context/LoadingContext';
import { AnimatedSplash, SplashHandoffProvider } from '../src/components/AnimatedSplash';
import { createToastConfig } from '../src/components/ToastConfig';
import {
  checkServerReachability,
  getLastOfflineError,
  setAppHydrated,
  setNetworkOffline,
  subscribeNetworkState,
} from '../src/api/client';
import { ensureNotificationChannels, handleNotificationResponse } from '../src/utils/pushNotifications';

function SafeAreaToast() {
  const insets = useSafeAreaInsets();
  const { isDark } = useTheme();
  const toastConfig = useMemo(() => createToastConfig(isDark), [isDark]);
  return (
    <Toast
      config={toastConfig}
      topOffset={Math.max(insets.top, 20) + 8}
      visibilityTime={2600}
    />
  );
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 60 * 1000,
    },
  },
});

class GlobalErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; errorMsg: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMsg: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, errorMsg: error?.message || 'Unexpected error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <View style={{ flex: 1, backgroundColor: '#07223B', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <Text allowFontScaling={false} style={{ color: '#FFFFFF', fontFamily: 'PlusJakartaSans_700Bold', fontSize: 18, marginBottom: 8 }}>
            Something went wrong
          </Text>
          <Text allowFontScaling={false} style={{ color: '#94A3B8', fontFamily: 'PlusJakartaSans_400Regular', fontSize: 13, textAlign: 'center', marginBottom: 20 }}>
            {this.state.errorMsg}
          </Text>
          <TouchableOpacity
            onPress={() => this.setState({ hasError: false, errorMsg: '' })}
            style={{ backgroundColor: '#07223B', paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12 }}
          >
            <Text allowFontScaling={false} style={{ color: '#FFFFFF', fontFamily: 'PlusJakartaSans_700Bold', fontSize: 14 }}>
              Tap to Reload
            </Text>
          </TouchableOpacity>
        </View>
      );
    }
    return this.props.children;
  }
}

function GlobalOfflineBanner() {
  const insets = useSafeAreaInsets();
  const [isOffline, setIsOffline] = useState(false);
  const [offlineReason, setOfflineReason] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    return subscribeNetworkState((offline) => {
      setIsOffline(offline);
      setOfflineReason(offline ? getLastOfflineError() : null);
    });
  }, []);

  useEffect(() => {
    if (!isOffline || Platform.OS === 'web') return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void checkServerReachability(8000).then((ok) => {
          if (ok) {
            setOfflineReason(null);
            queryClient.refetchQueries({ type: 'active' });
          } else {
            setOfflineReason(getLastOfflineError());
          }
        });
      }
    });
    return () => {
      sub.remove();
    };
  }, [isOffline]);

  const handleRetry = useCallback(async () => {
    if (checking) return;
    setChecking(true);
    try {
      const reachable = await checkServerReachability(8000);
      if (reachable) {
        setOfflineReason(null);
        setNetworkOffline(false);
        await queryClient.refetchQueries({ type: 'active' });
      } else {
        setOfflineReason(getLastOfflineError());
      }
    } finally {
      setChecking(false);
    }
  }, [checking]);

  if (!isOffline) return null;

  return (
    <View style={[offlineStyles.bar, { paddingTop: insets.top + 6 }]}>
      <View style={offlineStyles.left}>
        <WifiOff color="#FFFFFF" size={14} />
        <View style={{ flexShrink: 1 }}>
          <Text allowFontScaling={false} style={offlineStyles.text}>
            No Internet Connection
          </Text>
          {offlineReason ? (
            <Text allowFontScaling={false} numberOfLines={2} style={offlineStyles.reason}>
              {offlineReason}
            </Text>
          ) : null}
        </View>
      </View>
      <TouchableOpacity
        disabled={checking}
        onPress={() => {
          void handleRetry();
        }}
        style={offlineStyles.retryBtn}
      >
        {checking ? (
          <ActivityIndicator size="small" color="#FFFFFF" style={{ transform: [{ scale: 0.7 }] }} />
        ) : (
          <RefreshCw color="#FFFFFF" size={12} />
        )}
        <Text allowFontScaling={false} style={offlineStyles.retryText}>
          {checking ? 'Checking...' : 'Retry'}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

function RootNavigator() {
  const { isDark, colors } = useTheme();

  const paperTheme = useMemo(() => {
    const base = isDark ? MD3DarkTheme : MD3LightTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: colors.teal,
        secondary: colors.corporateBlue,
        tertiary: colors.amber,
        background: colors.background,
        surface: colors.surface,
        surfaceVariant: colors.surfaceAlt,
        onSurface: colors.text,
        outline: colors.border,
      },
    };
  }, [isDark, colors]);

  return (
    <PaperProvider theme={paperTheme}>
      <BottomSheetModalProvider>
        <StatusBar style="light" />
        <GlobalOfflineBanner />
        <Stack
          screenOptions={{
            headerShown: false,
            animation: 'slide_from_right',
            animationDuration: 220,
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false, animation: 'fade' }} />
          <Stack.Screen name="product/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="cart" options={{ headerShown: false, animation: 'fade_from_bottom' }} />
          <Stack.Screen name="checkout" options={{ headerShown: false }} />
          <Stack.Screen name="order-confirmation/[orderNumber]" options={{ headerShown: false, animation: 'fade' }} />
          <Stack.Screen name="order/[id]" options={{ headerShown: false }} />
          <Stack.Screen name="admin/index" options={{ headerShown: false }} />
          <Stack.Screen name="ai-assistant" options={{ headerShown: false, animation: 'fade_from_bottom' }} />
          <Stack.Screen name="auth" options={{ headerShown: false, animation: 'fade' }} />
        </Stack>
      </BottomSheetModalProvider>
    </PaperProvider>
  );
}

function SplashGate({
  splashDone,
  onExitStart,
  onFinish,
}: {
  splashDone: boolean;
  onExitStart: () => void;
  onFinish: () => void;
}) {
  const { isLoading: authLoading, isAuthenticated } = useAuth();
  const router = useRouter();
  const didInitialRedirectRef = useRef(false);

  useEffect(() => {
    if (didInitialRedirectRef.current || authLoading) return;
    didInitialRedirectRef.current = true;
    // Route unauthenticated users straight to Login BEFORE splash fades out (zero Home flash)
    if (!isAuthenticated) {
      router.replace('/(tabs)/profile');
      // Wait briefly for redirect mount before enabling offline banner verification
      setTimeout(() => setAppHydrated(true), 600);
    } else {
      setAppHydrated(true);
    }
  }, [authLoading, isAuthenticated, router]);

  if (splashDone) return null;
  return (
    <AnimatedSplash
      isReady={!authLoading}
      isAuthenticated={isAuthenticated}
      onExitStart={onExitStart}
      onFinish={onFinish}
    />
  );
}

export default function RootLayout() {
  const [splashDone, setSplashDone] = useState(false);
  const [splashExiting, setSplashExiting] = useState(false);
  const [fontsLoaded] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
  });

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const subscription = AppState.addEventListener('change', (status) => {
      focusManager.setFocused(status === 'active');
    });
    return () => {
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    void ensureNotificationChannels();
    const responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
      handleNotificationResponse(response);
    });
    return () => {
      responseSub.remove();
    };
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web' || !fontsLoaded) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    Notifications.getLastNotificationResponseAsync()
      .then((lastResp) => {
        if (!lastResp) return;
        timer = setTimeout(() => handleNotificationResponse(lastResp), 400);
      })
      .catch(() => {});
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [fontsLoaded]);

  const handleSplashExitStart = useCallback(() => {
    setSplashExiting(true);
  }, []);

  const handleSplashFinish = useCallback(async () => {
    setSplashExiting(true);
    setSplashDone(true);
    try {
      const asked = await AsyncStorage.getItem('niyansh_permissions_asked');
      if (asked !== 'true') {
        await AsyncStorage.setItem('niyansh_permissions_asked', 'true');
        await ImagePicker.requestCameraPermissionsAsync();
        await ImagePicker.requestMediaLibraryPermissionsAsync();
        await Location.requestForegroundPermissionsAsync();
      }
    } catch {
      // Non-blocking first-launch permission request
    }
  }, []);

  if (!fontsLoaded) {
    return (
      <View style={{ flex: 1, backgroundColor: '#021528' }}>
        <StatusBar style="light" />
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            <LoadingProvider>
              <LanguageProvider>
                <AuthProvider>
                  <DialogProvider>
                    <GlobalErrorBoundary>
                      <SplashHandoffProvider splashExiting={splashExiting}>
                        <View style={{ flex: 1 }}>
                          <RootNavigator />
                          <SplashGate
                            splashDone={splashDone}
                            onExitStart={handleSplashExitStart}
                            onFinish={handleSplashFinish}
                          />
                          <SafeAreaToast />
                        </View>
                      </SplashHandoffProvider>
                    </GlobalErrorBoundary>
                  </DialogProvider>
                </AuthProvider>
              </LanguageProvider>
            </LoadingProvider>
          </ThemeProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const offlineStyles = StyleSheet.create({
  bar: {
    backgroundColor: '#DC2626',
    paddingHorizontal: 14,
    paddingBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  left: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  text: {
    color: '#FFFFFF',
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 12,
  },
  reason: {
    color: 'rgba(255,255,255,0.86)',
    fontFamily: 'PlusJakartaSans_400Regular',
    fontSize: 10,
    marginTop: 1,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 7,
  },
  retryText: {
    color: '#FFFFFF',
    fontFamily: 'PlusJakartaSans_700Bold',
    fontSize: 11.5,
  },
});
