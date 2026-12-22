import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { apiClient, registerAuthExpiredHandler } from '../api/client';
import { computeCreditStatus, CreditLedgerInput, CreditStatus } from '../utils/creditStatus';
import { clearBiometricSession } from '../utils/biometricAuth';
import {
  registerForPushNotificationsAsync,
  retryPushRegistrationIfNeeded,
  unregisterPushTokenAsync,
} from '../utils/pushNotifications';
import { showGlobalDialog } from './DialogContext';

const USER_STORAGE_KEY = 'niyansh_user';
const TOKEN_SECURE_KEY = 'niyansh_token';
const HAS_LOGGED_IN_KEY = 'niyansh_has_logged_in_before';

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
  creditDays?: number;
  billingHold?: boolean;
  isBillingHold?: boolean;
  isManualHold?: boolean;
  holdReason?: string;
  outstanding?: number;
  availableCredit?: number;
  overdueAmount?: number;
  overdueCount?: number;
  totalBilled?: number;
  totalPaid?: number;
  token?: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  hasLoggedInBefore: boolean;
  creditStatus: CreditStatus;
  signIn: (userData: AuthUser & { token?: string }) => Promise<void>;
  signOut: () => Promise<void>;
  markHasLoggedInBefore: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  refreshUserProfile: () => Promise<AuthUser | null>;
}

const DEFAULT_CREDIT_STATUS = computeCreditStatus(null, null);

const AuthContext = createContext<AuthContextValue>({
  user: null,
  token: null,
  isAuthenticated: false,
  isLoading: true,
  hasLoggedInBefore: false,
  creditStatus: DEFAULT_CREDIT_STATUS,
  signIn: async () => {},
  signOut: async () => {},
  markHasLoggedInBefore: async () => {},
  refreshProfile: async () => {},
  refreshUserProfile: async () => null,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const userRef = useRef<AuthUser | null>(null);
  const [ledgerSnapshot, setLedgerSnapshot] = useState<CreditLedgerInput | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [hasLoggedInBefore, setHasLoggedInBefore] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const markHasLoggedInBefore = useCallback(async () => {
    setHasLoggedInBefore(true);
    await AsyncStorage.setItem(HAS_LOGGED_IN_KEY, 'true').catch(() => {});
  }, []);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && token) {
        void retryPushRegistrationIfNeeded(token);
      }
    });
    return () => {
      sub.remove();
    };
  }, [token]);

  const creditStatus = useMemo(
    () => computeCreditStatus(user, ledgerSnapshot),
    [user, ledgerSnapshot]
  );

  const signOut = useCallback(async (options?: { skipPushUnregister?: boolean }) => {
    const activeToken =
      token || (await SecureStore.getItemAsync(TOKEN_SECURE_KEY).catch(() => null)) || undefined;
    if (!options?.skipPushUnregister) {
      await unregisterPushTokenAsync(activeToken);
    } else {
      await unregisterPushTokenAsync(undefined, { skipServer: true });
    }
    userRef.current = null;
    setUser(null);
    setLedgerSnapshot(null);
    setToken(null);
    await Promise.allSettled([
      SecureStore.deleteItemAsync(TOKEN_SECURE_KEY),
      AsyncStorage.removeItem(USER_STORAGE_KEY),
    ]);
  }, [token]);

  useEffect(() => {
    registerAuthExpiredHandler((msg) => {
      clearBiometricSession().catch(() => {});
      void signOut({ skipPushUnregister: true });
      showGlobalDialog({
        variant: 'warning',
        title: 'Session Expired',
        message: msg || 'Please sign in again to continue.',
        confirmText: 'Sign In',
        hideCancel: true,
      });
    });
  }, [signOut]);

  const signIn = useCallback(async (userData: AuthUser & { token?: string }) => {
    const nextToken = userData.token || '';
    const cleanUser: AuthUser = { ...userData };
    userRef.current = cleanUser;
    setUser(cleanUser);
    if (nextToken) {
      setToken(nextToken);
      await SecureStore.setItemAsync(TOKEN_SECURE_KEY, nextToken).catch(() => {});
      void registerForPushNotificationsAsync(nextToken);
    }
    await Promise.all([
      AsyncStorage.setItem(USER_STORAGE_KEY, JSON.stringify(cleanUser)).catch(() => {}),
      markHasLoggedInBefore(),
    ]);
    if (nextToken) {
      try {
        const profRes = await apiClient.get('/users/profile', {
          headers: { Authorization: `Bearer ${nextToken}` },
        });
        if (profRes.data && profRes.data._id) {
          const mergedUser: AuthUser = { ...cleanUser, ...profRes.data, token: nextToken };
          userRef.current = mergedUser;
          setUser(mergedUser);
          await AsyncStorage.setItem(USER_STORAGE_KEY, JSON.stringify(mergedUser)).catch(() => {});
        }
      } catch {
        // Non-blocking: login already succeeded
      }
    }
  }, []);

  const refreshUserProfile = useCallback(async (): Promise<AuthUser | null> => {
    try {
      const storedToken = await SecureStore.getItemAsync(TOKEN_SECURE_KEY);
      if (!storedToken) return null;

      const res = await apiClient.get('/users/profile', {
        headers: { Authorization: `Bearer ${storedToken}` },
      });

      if (res.data && res.data._id) {
        const profileData = res.data as AuthUser;
        const cleanMob = String(profileData.phone || '').replace(/\D/g, '').slice(-10);

        // Fetch live ledger as well if phone exists so overdue & balance are always live even if backend is older
        let nextLedger: CreditLedgerInput | null = null;
        if (cleanMob.length === 10) {
          try {
            const ledRes = await apiClient.get(`/ledger/${cleanMob}`, {
              headers: { Authorization: `Bearer ${storedToken}` },
            });
            if (ledRes.data?.ledger) {
              nextLedger = ledRes.data.ledger as CreditLedgerInput;
              setLedgerSnapshot(nextLedger);
            }
          } catch {
            // non-blocking
          }
        }

        const computed = computeCreditStatus(profileData, nextLedger);
        const mergedUser: AuthUser = {
          ...(userRef.current || {}),
          ...profileData,
          creditLimit: computed.creditLimit,
          creditDays: computed.creditDays,
          billingHold: computed.isBillingHold,
          isBillingHold: computed.isBillingHold,
          isManualHold: computed.isManualHold,
          holdReason: computed.holdReason,
          outstanding: computed.outstanding,
          availableCredit: computed.availableCredit,
          overdueAmount: computed.overdueAmount,
          overdueCount: computed.overdueCount,
          token: storedToken,
        };
        userRef.current = mergedUser;
        setUser(mergedUser);
        await AsyncStorage.setItem(USER_STORAGE_KEY, JSON.stringify(mergedUser)).catch(() => {});
        return mergedUser;
      }
      return null;
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 401 || status === 403) {
        if (status === 401) {
          await clearBiometricSession().catch(() => {});
        }
        await signOut({ skipPushUnregister: true });
      }
      return null;
    }
  }, [signOut]);

  const refreshProfile = useCallback(async () => {
    await refreshUserProfile();
  }, [refreshUserProfile]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [savedToken, savedUserRaw, savedHasLoggedIn] = await Promise.all([
          SecureStore.getItemAsync(TOKEN_SECURE_KEY).catch(() => null),
          AsyncStorage.getItem(USER_STORAGE_KEY).catch(() => null),
          AsyncStorage.getItem(HAS_LOGGED_IN_KEY).catch(() => null),
        ]);
        if (!mounted) return;
        if (savedHasLoggedIn === 'true') {
          setHasLoggedInBefore(true);
        }
        if (savedToken && savedUserRaw) {
          setHasLoggedInBefore(true);
          setToken(savedToken);
          try {
            const parsedUser = JSON.parse(savedUserRaw) as AuthUser;
            userRef.current = parsedUser;
            setUser(parsedUser);
          } catch {
            // ignore corrupt cache
          }
          // Validate session silently against live backend
          try {
            const valRes = await apiClient.get('/users/validate-session', {
              headers: { Authorization: `Bearer ${savedToken}` },
            });
            if (mounted && valRes.data?.success) {
              await refreshUserProfile();
              void registerForPushNotificationsAsync(savedToken);
            }
          } catch (err: unknown) {
            const status = (err as { response?: { status?: number } })?.response?.status;
            if (mounted && (status === 401 || status === 403)) {
              if (status === 401) {
                await clearBiometricSession().catch(() => {});
              }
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
  }, [signOut, refreshUserProfile]);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: Boolean(user && token),
        isLoading,
        hasLoggedInBefore,
        creditStatus,
        signIn,
        signOut,
        markHasLoggedInBefore,
        refreshProfile,
        refreshUserProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
