import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

export const BIO_ENABLED_KEY = 'niyansh_bio_enabled';
export const BIO_TOKEN_KEY = 'niyansh_bio_token';
export const BIO_EMAIL_KEY = 'niyansh_bio_email';
export const BIO_SECRET_KEY = 'niyansh_bio_secret';
export const BIO_PROVIDER_KEY = 'niyansh_bio_provider';

export type BiometricProvider = 'password' | 'google' | 'apple';

const SECURE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

async function setSecureItem(key: string, value: string): Promise<void> {
  try {
    await SecureStore.setItemAsync(key, value, SECURE_OPTIONS);
  } catch {
    await SecureStore.setItemAsync(key, value);
  }
}

async function getSecureItem(key: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(key, SECURE_OPTIONS);
  } catch {
    try {
      return await SecureStore.getItemAsync(key);
    } catch {
      return null;
    }
  }
}

export type BiometricLabel = 'Fingerprint' | 'Face ID' | 'Biometric';

export interface BiometricAvailability {
  available: boolean;
  hasHardware: boolean;
  isEnrolled: boolean;
  label: BiometricLabel;
  biometryType: string;
  error?: string;
}

export interface BiometricSavedSession {
  enabled: boolean;
  token: string | null;
  email: string | null;
  secret: string | null;
  provider: BiometricProvider;
}

export async function checkBiometricAvailability(): Promise<BiometricAvailability> {
  const errors: string[] = [];
  let hasHardware = false;
  let isEnrolled = false;
  let label: BiometricLabel = 'Fingerprint';

  try {
    hasHardware = await LocalAuthentication.hasHardwareAsync();
  } catch (err: unknown) {
    errors.push(`hasHardware: ${(err as Error)?.message || 'failed'}`);
  }

  if (hasHardware) {
    try {
      isEnrolled = await LocalAuthentication.isEnrolledAsync();
    } catch (err: unknown) {
      errors.push(`isEnrolled: ${(err as Error)?.message || 'failed'}`);
    }

    try {
      const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
      const hasFingerprint = types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT);
      const hasFace = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION);
      const hasIris = types.includes(LocalAuthentication.AuthenticationType.IRIS);
      if (hasFingerprint) {
        label = 'Fingerprint';
      } else if (hasFace) {
        label = 'Face ID';
      } else if (hasIris || types.length > 0) {
        label = 'Biometric';
      } else {
        label = 'Fingerprint';
      }
    } catch (err: unknown) {
      // Do not hide biometric availability if only type detection fails on a vendor ROM
      label = 'Biometric';
      errors.push(`types: ${(err as Error)?.message || 'failed'}`);
    }
  } else if (errors.length > 0) {
    label = 'Biometric';
  }

  return {
    available: hasHardware && isEnrolled,
    hasHardware,
    isEnrolled,
    label,
    biometryType: label,
    error: errors.length > 0 ? errors.join('; ') : undefined,
  };
}

export async function isBiometricLoginEnabled(): Promise<boolean> {
  try {
    const [enabled, token, secret, email] = await Promise.all([
      getSecureItem(BIO_ENABLED_KEY),
      getSecureItem(BIO_TOKEN_KEY),
      getSecureItem(BIO_SECRET_KEY),
      getSecureItem(BIO_EMAIL_KEY),
    ]);
    return (
      enabled === 'true' &&
      Boolean((token && token.trim()) || (secret && email && email.trim()))
    );
  } catch {
    return false;
  }
}

export async function getBiometricSavedSession(): Promise<BiometricSavedSession> {
  try {
    const [enabled, token, email, secret, provider] = await Promise.all([
      getSecureItem(BIO_ENABLED_KEY),
      getSecureItem(BIO_TOKEN_KEY),
      getSecureItem(BIO_EMAIL_KEY),
      getSecureItem(BIO_SECRET_KEY),
      getSecureItem(BIO_PROVIDER_KEY),
    ]);
    const hasToken = Boolean(token && token.trim());
    const hasPendingCreds = Boolean(secret && email && email.trim());
    const isSocialPending = (provider === 'google' || provider === 'apple') && Boolean(email && email.trim());
    return {
      enabled: enabled === 'true' && (hasToken || hasPendingCreds || isSocialPending),
      token: token || null,
      email: email || null,
      secret: secret || null,
      provider: provider === 'google' ? 'google' : provider === 'apple' ? 'apple' : 'password',
    };
  } catch {
    return {
      enabled: false,
      token: null,
      email: null,
      secret: null,
      provider: 'password',
    };
  }
}

export async function saveBiometricSession(
  token: string,
  email: string,
  provider: BiometricProvider = 'password'
): Promise<void> {
  if (!token) return;
  await Promise.all([
    setSecureItem(BIO_ENABLED_KEY, 'true'),
    setSecureItem(BIO_TOKEN_KEY, token),
    setSecureItem(BIO_EMAIL_KEY, String(email || '').trim()),
    setSecureItem(BIO_PROVIDER_KEY, provider),
    SecureStore.deleteItemAsync(BIO_SECRET_KEY).catch(() => undefined),
  ]);
}

export async function saveBiometricPendingCredentials(params: {
  email: string;
  secret?: string;
  provider?: BiometricProvider;
}): Promise<void> {
  const email = String(params.email || '').trim();
  if (!email) return;
  const provider: BiometricProvider = params.provider || 'password';
  const ops: Promise<unknown>[] = [
    setSecureItem(BIO_ENABLED_KEY, 'true'),
    setSecureItem(BIO_EMAIL_KEY, email),
    setSecureItem(BIO_PROVIDER_KEY, provider),
    SecureStore.deleteItemAsync(BIO_TOKEN_KEY).catch(() => undefined),
  ];
  if (params.secret) {
    ops.push(setSecureItem(BIO_SECRET_KEY, params.secret));
  } else {
    ops.push(SecureStore.deleteItemAsync(BIO_SECRET_KEY).catch(() => undefined));
  }
  await Promise.all(ops);
}

export async function clearBiometricSecret(): Promise<void> {
  await SecureStore.deleteItemAsync(BIO_SECRET_KEY).catch(() => undefined);
}

export async function authenticateWithBiometrics(
  reason = 'Verify your identity to sign in to Niyansh Pharma'
): Promise<{ success: boolean; error?: string }> {
  try {
    const res = await LocalAuthentication.authenticateAsync({
      promptMessage: reason,
      cancelLabel: 'Use Password',
      disableDeviceFallback: false,
    });
    if (res.success) {
      return { success: true };
    }
    return { success: false, error: res.error || 'Biometric authentication cancelled' };
  } catch (err: unknown) {
    return { success: false, error: (err as Error)?.message || 'Biometric authentication failed' };
  }
}

export async function clearBiometricSession(): Promise<void> {
  await Promise.allSettled([
    SecureStore.deleteItemAsync(BIO_ENABLED_KEY),
    SecureStore.deleteItemAsync(BIO_TOKEN_KEY),
    SecureStore.deleteItemAsync(BIO_EMAIL_KEY),
    SecureStore.deleteItemAsync(BIO_SECRET_KEY),
    SecureStore.deleteItemAsync(BIO_PROVIDER_KEY),
  ]);
}
