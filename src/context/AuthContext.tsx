import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { apiClient, registerAuthExpiredHandler } from '../api/client';

const USER_STORAGE_KEY = 'niyansh_user';
const TOKEN_SECURE_KEY = 'niyansh_token';

export interface AuthUser {
  _id: string;
  name: string;
  email: string;
  companyName?: string;
  shopName?: string;
  phone?: string;
  gstin?: string;
  pan?: string;
  drugLicense?: string;
  drugLicense1?: string;
  drugLicense2?: string;
  avatar?: string;
  gstinDoc?: string;
  panDoc?: string;
  drugLicense1Doc?: string;
  drugLicense2Doc?: string;
  documents?: {
    gstinDoc?: string;
    panDoc?: string;
    drugLicense1Doc?: string;
    drugLicense2Doc?: string;
  };
  address?: string;
  city?: string;
  state?: string;
  pincode?: string;
  role?: string;
  isActive?: boolean;
  isApproved?: boolean;
  status?: string;
  creditLimit?: number;
  billingHold?: boolean;
  token?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  signIn: (userData: AuthUser & { token?: string }) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  token: null,
  isAuthenticated: false,
  isLoading: true,
  signIn: async () => {},
  signOut: async () => {},
  refreshProfile: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const signOut = useCallback(async () => {
    setUser(null);
    setToken(null);
    await Promise.allSettled([
      SecureStore.deleteItemAsync(TOKEN_SECURE_KEY),
      AsyncStorage.removeItem(USER_STORAGE_KEY),
    ]);
  }, []);

  useEffect(() => {
    registerAuthExpiredHandler((msg) => {
      signOut();
      Alert.alert('Session Expired', msg);
    });
  }, [signOut]);

  const signIn = useCallback(async (userData: AuthUser & { token?: string }) => {
    const nextToken = userData.token || '';
    const cleanUser: AuthUser = { ...userData };
    setUser(cleanUser);
    if (nextToken) {
      setToken(nextToken);
      await SecureStore.setItemAsync(TOKEN_SECURE_KEY, nextToken).catch(() => {});
    }
    await AsyncStorage.setItem(USER_STORAGE_KEY, JSON.stringify(cleanUser)).catch(() => {});
    if (nextToken) {
      try {
        const profRes = await apiClient.get('/users/profile', {
          headers: { Authorization: `Bearer ${nextToken}` },
        });
        if (profRes.data && profRes.data._id) {
          const mergedUser: AuthUser = { ...cleanUser, ...profRes.data, token: nextToken };
          setUser(mergedUser);
          await AsyncStorage.setItem(USER_STORAGE_KEY, JSON.stringify(mergedUser)).catch(() => {});
        }
      } catch {
        // Non-blocking: login already succeeded
      }
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    try {
      const storedToken = await SecureStore.getItemAsync(TOKEN_SECURE_KEY);
      if (!storedToken) return;
      const res = await apiClient.get('/users/profile', {
        headers: { Authorization: `Bearer ${storedToken}` },
      });
      if (res.data && res.data._id) {
        let mergedToSave: AuthUser | null = null;
        setUser((prev) => {
          mergedToSave = { ...(prev || {}), ...res.data, token: storedToken } as AuthUser;
          return mergedToSave;
        });
        if (mergedToSave) {
          await AsyncStorage.setItem(USER_STORAGE_KEY, JSON.stringify(mergedToSave)).catch(() => {});
        }
      }
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 401 || status === 403) {
        await signOut();
      }
    }
  }, [signOut]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [savedToken, savedUserRaw] = await Promise.all([
          SecureStore.getItemAsync(TOKEN_SECURE_KEY).catch(() => null),
          AsyncStorage.getItem(USER_STORAGE_KEY).catch(() => null),
        ]);
        if (!mounted) return;
        if (savedToken && savedUserRaw) {
          setToken(savedToken);
          try {
            setUser(JSON.parse(savedUserRaw) as AuthUser);
          } catch {
            // ignore corrupt cache
          }
          // Validate session silently against live backend
          try {
            const valRes = await apiClient.get('/users/validate-session', {
              headers: { Authorization: `Bearer ${savedToken}` },
            });
            if (mounted && valRes.data?.success) {
              const profRes = await apiClient
                .get('/users/profile', { headers: { Authorization: `Bearer ${savedToken}` } })
                .catch(() => null);
              if (mounted && profRes?.data?._id) {
                const merged = { ...profRes.data, token: savedToken };
                setUser(merged);
                await AsyncStorage.setItem(USER_STORAGE_KEY, JSON.stringify(merged)).catch(() => {});
              }
            }
          } catch (err: unknown) {
            const status = (err as { response?: { status?: number } })?.response?.status;
            if (mounted && (status === 401 || status === 403)) {
              await signOut();
            }
          }
        }
      } finally {
        if (mounted) setIsLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [signOut]);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: Boolean(user && token),
        isLoading,
        signIn,
        signOut,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
