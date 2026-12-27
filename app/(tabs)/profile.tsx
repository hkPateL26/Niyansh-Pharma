import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  TextInput,
  Modal as RNModal,
  Switch,
  useWindowDimensions,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Constants from 'expo-constants';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getTabDockTotalHeight } from '../../src/utils/tabDock';
import { useFocusEffect, useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as Linking from 'expo-linking';
import * as AppleAuthentication from 'expo-apple-authentication';
import Toast from 'react-native-toast-message';
import {
  GoogleSignin,
  isCancelledResponse,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from '@react-native-google-signin/google-signin';
import { Modal, Portal, Surface } from 'react-native-paper';
import {
  ShieldCheck,
  Mail,
  Lock,
  User,
  Building2,
  Phone,
  MapPin,
  FileText,
  FileUp,
  CheckCircle2,
  Clock,
  LogOut,
  Eye,
  EyeOff,
  ArrowLeft,
  Sun,
  Moon,
  RefreshCw,
  AlertTriangle,
  Square,
  CheckSquare,
  Camera,
  Pencil,
  Trash2,
  KeyRound,
  ExternalLink,
  Undo,
  Menu,
  MessageSquare,
  Globe,
  X,
  Share2,
  Fingerprint,
  Info,
  ChevronRight,
} from 'lucide-react-native';
import { apiClient } from '../../src/api/client';
import { AuthUser, useAuth } from '../../src/context/AuthContext';
import { useDialog } from '../../src/context/DialogContext';
import { useLoading } from '../../src/context/LoadingContext';
import { useTheme } from '../../src/context/ThemeContext';
import { SUPPORTED_LANGUAGES, useLanguage } from '../../src/context/LanguageContext';
import type { SupportedLanguage } from '../../src/shared/formatters';
import { formatCurrency } from '../../src/shared/formatters';
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { triggerLightHaptic, triggerSelectionHaptic, triggerSuccessHaptic, triggerWarningHaptic } from '../../src/utils/haptics';
import { AuthHeroShell } from '../../src/components/AuthHeroShell';
import { PasswordChecklist } from '../../src/components/PasswordChecklist';
import { IOS_PASSWORD_RULES, validatePassword } from '../../src/shared/passwordValidation';
import { NavyWaveHeader } from '../../src/components/NavyWaveHeader';
import { AnimatedButton } from '../../src/components/AnimatedPrimitives';
import { CreditLimitBar } from '../../src/components/CreditLimitBar';
import { ProfileSkeleton } from '../../src/components/Skeleton';
import { resolveMediaUrl } from '../../src/shared/utils';
import {
  authenticateWithBiometrics,
  BiometricAvailability,
  checkBiometricAvailability,
  clearBiometricSecret,
  clearBiometricSession,
  getBiometricSavedSession,
  saveBiometricPendingCredentials,
  saveBiometricSession,
} from '../../src/utils/biometricAuth';
import { sanitizePincode, usePincodeLookup } from '../../src/utils/pincodeLookup';
import { KycDocState, KycDocUploadCard } from '../../src/components/KycDocUploadCard';
import { FieldError } from '../../src/components/FieldError';

const FONT_REGULAR = 'PlusJakartaSans_400Regular';
const FONT_SEMIBOLD = 'PlusJakartaSans_600SemiBold';
const FONT_BOLD = 'PlusJakartaSans_700Bold';

type AuthMode = 'login' | 'register' | 'forgot' | 'pending-approval' | 'rejected';
type DocKey = 'gstinDoc' | 'panDoc' | 'drugLicense1Doc' | 'drugLicense2Doc';
type Step2ErrorKey = 'gstin' | 'pan' | 'panDoc' | 'dl20' | 'dl20Doc' | 'dl21' | 'dl21Doc' | 'terms';
type Step2AnchorKey = 'gstin' | 'pan' | 'dl20' | 'dl21' | 'terms';
type RegStep1ErrorKey = 'companyName' | 'name' | 'email' | 'phone' | 'password';

const EMPTY_DOC_STATE: KycDocState = {
  status: 'idle',
  progress: 0,
  indeterminate: false,
  fileName: '',
  fileSize: undefined,
  uri: '',
  url: '',
  mimeType: '',
  errorMessage: '',
};

const GOOGLE_WEB_CLIENT_ID =
  (process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '').trim() ||
  '501693234114-63ap97lk8op6p12tioarj0nsqnv7b6ir.apps.googleusercontent.com';
const HAS_WEB_CLIENT = Boolean(GOOGLE_WEB_CLIENT_ID && !GOOGLE_WEB_CLIENT_ID.includes('your-web-client-id'));
const IS_GOOGLE_CONFIGURED = HAS_WEB_CLIENT;

function GoogleColorLogo({ size = 26 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        fill="#4285F4"
        d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.58-5.15 3.58-8.83z"
      />
      <Path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.87-3c-1.07.72-2.44 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.1A12 12 0 0 0 12 24z"
      />
      <Path
        fill="#FBBC05"
        d="M5.27 14.29a7.2 7.2 0 0 1 0-4.58V6.61H1.27a12 12 0 0 0 0 10.78l4-3.1z"
      />
      <Path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.61l4 3.1C6.22 6.86 8.87 4.75 12 4.75z"
      />
    </Svg>
  );
}

function AppleLogoMark({ size = 18, color = '#FFFFFF' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        fill={color}
        d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z"
      />
    </Svg>
  );
}

const ALLOWED_KYC_MIME = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'application/pdf',
]);
const ALLOWED_KYC_EXT = /\.(jpe?g|png|pdf)$/i;
const BLOCKED_VIDEO_EXT = /\.(mp4|mov|m4v|avi|mkv|webm|3gp|wmv|flv|mpeg|mpg)$/i;

function isAllowedKycFile(mimeType?: string | null, fileName?: string | null): boolean {
  const mime = String(mimeType || '').trim().toLowerCase();
  const name = String(fileName || '').trim().toLowerCase();
  if (mime.startsWith('video/') || BLOCKED_VIDEO_EXT.test(name)) {
    return false;
  }
  if (mime && ALLOWED_KYC_MIME.has(mime)) {
    return true;
  }
  if (name && ALLOWED_KYC_EXT.test(name)) {
    return true;
  }
  return false;
}

function classifyLoginIdentifier(raw: string): 'empty' | 'mobile' | 'email' | 'invalid' {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return 'empty';
  const strippedPhone = trimmed.replace(/[\s\-()]/g, '').replace(/^\+91/, '');
  if (/^\d{10}$/.test(strippedPhone)) return 'mobile';
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return 'email';
  return 'invalid';
}

function AuthModeSwitch({
  mode,
  isDark,
  onSelect,
}: {
  mode: 'login' | 'register';
  isDark: boolean;
  onSelect: (next: 'login' | 'register') => void;
}) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const [trackWidth, setTrackWidth] = useState(0);
  const pillIndex = useSharedValue(mode === 'register' ? 1 : 0);
  const colorProgress = useSharedValue(mode === 'register' ? 1 : 0);

  useEffect(() => {
    const target = mode === 'register' ? 1 : 0;
    if (reducedMotion) {
      pillIndex.value = target;
      colorProgress.value = target;
      return;
    }
    pillIndex.value = withTiming(target, {
      duration: 220,
      easing: Easing.out(Easing.cubic),
    });
    colorProgress.value = withTiming(target, {
      duration: 220,
      easing: Easing.out(Easing.cubic),
    });
  }, [colorProgress, mode, pillIndex, reducedMotion]);

  const tabWidth = trackWidth > 6 ? (trackWidth - 6) / 2 : 0;
  const inactiveHex = isDark ? colors.textMedium : '#475569';

  const pillAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pillIndex.value * tabWidth }],
  }));

  const loginTextStyle = useAnimatedStyle(() => ({
    color: interpolateColor(colorProgress.value, [0, 1], ['#FFFFFF', inactiveHex]),
  }));

  const registerTextStyle = useAnimatedStyle(() => ({
    color: interpolateColor(colorProgress.value, [0, 1], [inactiveHex, '#FFFFFF']),
  }));

  return (
    <View
      onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
      style={[styles.modeSwitch, { backgroundColor: isDark ? colors.surfaceAlt : '#EEF2F7' }]}
    >
      {tabWidth > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.slidingModePill,
            {
              width: tabWidth,
              backgroundColor: colors.btnPrimary,
              opacity: 1,
            },
            pillAnimStyle,
          ]}
        />
      ) : null}
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => onSelect('login')}
        style={styles.modeTab}
      >
        <Animated.Text
          allowFontScaling={false}
          numberOfLines={1}
          style={[styles.modeTabText, loginTextStyle]}
        >
          Login
        </Animated.Text>
      </TouchableOpacity>
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => onSelect('register')}
        style={styles.modeTab}
      >
        <Animated.Text
          allowFontScaling={false}
          numberOfLines={1}
          style={[styles.modeTabText, registerTextStyle]}
        >
          KYC Register
        </Animated.Text>
      </TouchableOpacity>
    </View>
  );
}

function AuthFormTransition({
  modeKey,
  children,
}: {
  modeKey: string;
  children: React.ReactNode;
}) {
  const reducedMotion = useReducedMotion();
  const opacity = useSharedValue(1);
  const translateY = useSharedValue(0);

  useEffect(() => {
    if (reducedMotion) {
      opacity.value = 1;
      translateY.value = 0;
      return;
    }
    opacity.value = 0;
    translateY.value = 4;
    opacity.value = withTiming(1, { duration: 180, easing: Easing.out(Easing.cubic) });
    translateY.value = withTiming(0, { duration: 180, easing: Easing.out(Easing.cubic) });
  }, [modeKey, opacity, reducedMotion, translateY]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));

  return <Animated.View style={animStyle}>{children}</Animated.View>;
}

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const {
    user,
    token,
    isAuthenticated,
    isLoading: authLoading,
    hasLoggedInBefore,
    creditStatus,
    signIn,
    signOut,
    markHasLoggedInBefore,
    refreshProfile,
    refreshUserProfile,
  } = useAuth();
  const { colors, isDark } = useTheme();
  const { language, t, setLanguage } = useLanguage();
  const { showDialog } = useDialog();
  const { showLoader, hideLoader } = useLoading();
  const { width: screenWidth } = useWindowDimensions();
  const isCompactAuth = screenWidth < 380;

  // --- State ---
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [appleLoading, setAppleLoading] = useState(false);
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [showForgotConfirmPassword, setShowForgotConfirmPassword] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [showChangeConfirmPassword, setShowChangeConfirmPassword] = useState(false);
  const [focusedLoginField, setFocusedLoginField] = useState<'email' | 'password' | null>(null);
  const [loginTouched, setLoginTouched] = useState<{ email?: boolean; password?: boolean }>({});
  const [forgotTouched, setForgotTouched] = useState<{ email?: boolean; otp?: boolean; newPassword?: boolean; confirmPassword?: boolean }>({});
  const [regStep1Touched, setRegStep1Touched] = useState<Partial<Record<RegStep1ErrorKey, boolean>>>({});
  const [loginErrors, setLoginErrors] = useState<{ email?: string; password?: string }>({});
  const [forgotErrors, setForgotErrors] = useState<{ email?: string; otp?: string; newPassword?: string; confirmPassword?: string }>({});
  const [regStep1Errors, setRegStep1Errors] = useState<Partial<Record<RegStep1ErrorKey, string>>>({});
  const [editProfileErrors, setEditProfileErrors] = useState<{ name?: string; phone?: string }>({});
  const [changePwdErrors, setChangePwdErrors] = useState<{ newPwd?: string; confirmPwd?: string }>({});

  // T&C and 24-Hour Confirmation Popup Modals
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [termsModalVisible, setTermsModalVisible] = useState(false);

  // Logged-in Profile Actions State
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<{ label: string; url: string } | null>(null);
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [editForm, setEditForm] = useState({
    name: '',
    phone: '',
    address: '',
    city: '',
    pincode: '',
  });
  const [passwordModalVisible, setPasswordModalVisible] = useState(false);
  const [pwdNew, setPwdNew] = useState('');
  const [pwdConfirm, setPwdConfirm] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  // In-App Privacy Policy & 3-Step Delete Account Modals
  const [privacyModalVisible, setPrivacyModalVisible] = useState(false);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletePhoneInput, setDeletePhoneInput] = useState('');
  const [deleteHumanChallenge, setDeleteHumanChallenge] = useState('4927');
  const [deleteHumanInput, setDeleteHumanInput] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);

  // Login State
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [retryCountdown, setRetryCountdown] = useState(0);

  // Forgot Password State
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotResolvedEmail, setForgotResolvedEmail] = useState('');
  const [forgotOtp, setForgotOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');
  const [forgotStep, setForgotStep] = useState(1);
  const [otpRetryCountdown, setOtpRetryCountdown] = useState(0);

  // 2-Step Registration State
  const [googleId, setGoogleId] = useState('');
  const [appleId, setAppleId] = useState('');
  const googleSourceRef = useRef<'login' | 'register'>('login');
  const appleSourceRef = useRef<'login' | 'register'>('login');
  const [bioStatus, setBioStatus] = useState<BiometricAvailability>({
    available: false,
    hasHardware: false,
    isEnrolled: false,
    label: 'Fingerprint',
    biometryType: 'Fingerprint',
  });
  const [bioAvailable, setBioAvailable] = useState(false);
  const [bioType, setBioType] = useState('Fingerprint');
  const [bioEnabled, setBioEnabled] = useState(false);
  const [bioLoading, setBioLoading] = useState(false);
  const [regForm, setRegForm] = useState({
    name: '',
    companyName: '',
    email: '',
    phone: '',
    password: '',
    avatar: '',
    address: '',
    city: '',
    state: 'Gujarat',
    pincode: '',
    gstin: '',
    pan: '',
    drugLicense1: '',
    drugLicense2: '',
  });
  const [regStep, setRegStep] = useState(1);

  const [docs, setDocs] = useState<Record<DocKey, KycDocState>>({
    gstinDoc: { ...EMPTY_DOC_STATE },
    panDoc: { ...EMPTY_DOC_STATE },
    drugLicense1Doc: { ...EMPTY_DOC_STATE },
    drugLicense2Doc: { ...EMPTY_DOC_STATE },
  });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<Step2ErrorKey, string>>>({});
  const authScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const regSectionYRef = useRef<number>(0);
  const step2AnchorYRef = useRef<Partial<Record<Step2AnchorKey, number>>>({});
  const step1AnchorYRef = useRef<Partial<Record<RegStep1ErrorKey, number>>>({});
  const step1ExtraYRef = useRef<{ address?: number; pincode?: number; cityState?: number }>({});
  const [keyboardHeight, setKeyboardHeight] = useState(0);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, (e) => {
      setKeyboardHeight(e.endCoordinates?.height || 0);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const scrollAuthFieldIntoView = useCallback((localY?: number) => {
    if (localY === undefined) return;
    setTimeout(() => {
      const targetY = Math.max(0, regSectionYRef.current + localY - 36);
      authScrollRef.current?.scrollTo({ y: targetY, animated: true });
    }, 120);
  }, []);

  const clearRegStep1Error = useCallback((key: RegStep1ErrorKey) => {
    setRegStep1Errors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const clearFieldError = useCallback((key: Step2ErrorKey) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const [pendingInfo, setPendingInfo] = useState<{
    shopName?: string;
    ownerName?: string;
    email?: string;
    password?: string;
    provider?: 'password' | 'google' | 'apple';
  }>({});
  const [bioPendingReady, setBioPendingReady] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');

  const {
    status: regPinStatus,
    loading: regPinLoading,
    resolvedLabel: regPinLabel,
    triggerLookup: triggerRegPinLookup,
  } = usePincodeLookup(
    useCallback((result) => {
      setRegForm((prev) => ({
        ...prev,
        city: result.city || prev.city,
        state: result.state || prev.state,
      }));
    }, [])
  );

  useEffect(() => {
    GoogleSignin.configure({
      webClientId: GOOGLE_WEB_CLIENT_ID,
      iosClientId:
        process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ||
        '501693234114-ct6nqta4onbchrva331ki5ata23hpbbc.apps.googleusercontent.com',
      offlineAccess: false,
    });
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let mounted = true;
    AppleAuthentication.isAvailableAsync()
      .then((available) => {
        if (mounted) setAppleAvailable(Boolean(available));
      })
      .catch(() => {
        if (mounted) setAppleAvailable(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const appVersion = Constants.expoConfig?.version || '1.0.0';
  const appBuildCode =
    Platform.OS === 'ios'
      ? Constants.expoConfig?.ios?.buildNumber || '1'
      : Constants.expoConfig?.android?.versionCode || 1;

  const syncBiometricState = useCallback(async () => {
    const [avail, saved] = await Promise.all([
      checkBiometricAvailability(),
      getBiometricSavedSession(),
    ]);
    setBioStatus(avail);
    setBioAvailable(avail.available);
    setBioType(avail.label || 'Fingerprint');
    setBioEnabled(saved.enabled);
    setBioPendingReady(saved.enabled);
  }, []);

  useEffect(() => {
    void syncBiometricState();
  }, [syncBiometricState, isAuthenticated]);

  // Countdown timers for 429 retry-after
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;
    if (retryCountdown > 0) {
      interval = setInterval(() => {
        setRetryCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [retryCountdown]);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;
    if (otpRetryCountdown > 0) {
      interval = setInterval(() => {
        setOtpRetryCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [otpRetryCountdown]);

  useFocusEffect(
    useCallback(() => {
      void syncBiometricState();
    }, [syncBiometricState])
  );

  const extractApiError = (err: unknown, fallback: string) => {
    const e = err as { response?: { data?: { message?: string } }; message?: string };
    return e?.response?.data?.message || e?.message || fallback;
  };

  // --- Google Native Sign-In ---
  const verifyGoogleWithBackend = async (idToken?: string) => {
    setGoogleLoading(true);
    showLoader('Signing you in with Google', 'Verifying your chemist account');
    const sourceTab = googleSourceRef.current;
    try {
      const res = await apiClient.post('/users/google-auth', { idToken });
      if (res.data?.isNewUser && res.data?.googleProfile) {
        const gp = res.data.googleProfile as { name: string; email: string; googleId: string; picture?: string };
        triggerSuccessHaptic();
        setGoogleId(gp.googleId || 'google-oauth');
        setAppleId('');
        setRegForm((prev) => ({
          ...prev,
          name: gp.name || prev.name,
          email: gp.email || prev.email,
          avatar: gp.picture || prev.avatar,
        }));
        setAuthMode('register');
        setRegStep(1);
        Toast.show({
          type: 'success',
          text1: 'Google account verified',
          text2: 'Complete your Store & KYC details below.',
          visibilityTime: 2500,
        });
      } else if (res.data?.token) {
        const existingEmail = String(res.data?.user?.email || res.data?.email || '').trim();
        if (sourceTab === 'register') {
          if (existingEmail) setLoginEmail(existingEmail);
          setAuthMode('login');
          Toast.show({
            type: 'info',
            text1: 'Account already registered',
            text2: 'Redirected to Login with your Google email.',
            visibilityTime: 2500,
          });
          return;
        }
        triggerSuccessHaptic();
        await signIn((res.data.user || res.data) as AuthUser);
        router.replace('/(tabs)');
      }
    } catch (err: unknown) {
      const resp = (err as { response?: { status?: number; data?: { status?: string; rejectionReason?: string; message?: string; email?: string; companyName?: string } } })?.response;
      if (resp?.status === 403 && (resp.data?.status === 'pending' || resp.data?.status === 'rejected')) {
        if (resp.data?.email || resp.data?.companyName) {
          setPendingInfo({
            email: resp.data.email || '',
            shopName: resp.data.companyName || '',
          });
        }
        if (sourceTab === 'register') {
          if (resp.data?.email) setLoginEmail(resp.data.email);
          setAuthMode('login');
          Toast.show({
            type: 'info',
            text1: 'Account already registered',
            text2: 'Redirected to Login with your Google email.',
            visibilityTime: 2500,
          });
          return;
        }
        if (resp.data.status === 'pending') {
          setAuthMode('pending-approval');
        } else {
          setRejectionReason(resp.data?.rejectionReason || resp.data?.message || 'KYC Verification Failed');
          setAuthMode('rejected');
        }
      } else {
        const msg = extractApiError(err, 'Google authentication failed.');
        const statusCode = resp?.status ? ` (HTTP ${resp.status})` : '';
        Toast.show({
          type: 'error',
          text1: 'Google Sign-In Failed',
          text2: `${msg}${statusCode}`,
          visibilityTime: 3000,
        });
      }
    } finally {
      hideLoader();
      setGoogleLoading(false);
    }
  };

  const handleGooglePress = async (source: 'login' | 'register' = 'login') => {
    googleSourceRef.current = source;
    triggerLightHaptic();

    setGoogleLoading(true);
    showLoader(
      'Opening Google Sign-In',
      Platform.OS === 'ios' ? 'Connecting to Google Sign-In' : 'Connecting to Google Play Services'
    );
    try {
      await new Promise((resolve) => setTimeout(resolve, 240));
      if (Platform.OS === 'android') {
        await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
      }
      try {
        if (GoogleSignin.hasPreviousSignIn()) {
          await GoogleSignin.signOut();
        }
      } catch {
        // Ignore signOut failure before fresh signIn
      }
      // Hide loader cleanly BEFORE native Google Account Picker opens so nothing ghosts behind it
      hideLoader();
      const response = await GoogleSignin.signIn();
      if (isCancelledResponse(response)) {
        setGoogleLoading(false);
        Toast.show({
          type: 'info',
          text1: 'Sign-in cancelled',
          visibilityTime: 2500,
        });
        return;
      }
      if (isSuccessResponse(response)) {
        const idToken = response.data.idToken;
        if (!idToken) {
          setGoogleLoading(false);
          triggerWarningHaptic();
          Toast.show({
            type: 'error',
            text1: 'Google Sign-In Failed',
            text2:
              Platform.OS === 'ios'
                ? 'No ID token returned by Google Sign-In.'
                : 'No ID token returned by Google Play Services.',
            visibilityTime: 3000,
          });
          return;
        }
        await verifyGoogleWithBackend(idToken);
      } else {
        setGoogleLoading(false);
      }
    } catch (err: unknown) {
      hideLoader();
      setGoogleLoading(false);
      if (isErrorWithCode(err)) {
        if (err.code === statusCodes.SIGN_IN_CANCELLED) {
          Toast.show({
            type: 'info',
            text1: 'Sign-in cancelled',
            visibilityTime: 2500,
          });
          return;
        }
        if (err.code === statusCodes.IN_PROGRESS) {
          Toast.show({
            type: 'info',
            text1: 'Sign-in already in progress',
            visibilityTime: 2500,
          });
          return;
        }
        if (err.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
          Toast.show({
            type: 'error',
            text1:
              Platform.OS === 'ios'
                ? 'Google Sign-In unavailable'
                : 'Google Play Services unavailable',
            text2:
              Platform.OS === 'ios'
                ? `Google Sign-In is unavailable right now (${err.code}).`
                : `Please update Google Play Services (${err.code}).`,
            visibilityTime: 3000,
          });
          return;
        }
        Toast.show({
          type: 'error',
          text1: 'Google Sign-In Failed',
          text2: `${err.message || 'Authentication error'} (${err.code})`,
          visibilityTime: 3500,
        });
        return;
      }
      Toast.show({
        type: 'error',
        text1: 'Google Sign-In Failed',
        text2: (err as Error)?.message || 'Unexpected error',
        visibilityTime: 3000,
      });
    }
  };

  // --- Apple Native Sign-In (iOS only, Guideline 4.8) ---
  const handleApplePress = async (source: 'login' | 'register' = 'login') => {
    if (Platform.OS !== 'ios') return;
    appleSourceRef.current = source;
    triggerLightHaptic();
    setAppleLoading(true);
    try {
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });
      const identityToken = credential.identityToken;
      if (!identityToken) {
        triggerWarningHaptic();
        Toast.show({
          type: 'error',
          text1: 'Apple Sign-In Failed',
          text2: 'No identity token returned by Apple.',
          visibilityTime: 3000,
        });
        return;
      }

      const fullNameParts = [
        credential.fullName?.givenName,
        credential.fullName?.familyName,
      ]
        .map((s) => String(s || '').trim())
        .filter(Boolean);
      const fullName = fullNameParts.length > 0 ? fullNameParts.join(' ') : undefined;

      showLoader('Signing you in with Apple', 'Verifying your chemist account');
      const res = await apiClient.post('/users/apple-auth', {
        identityToken,
        ...(fullName ? { fullName } : {}),
        ...(credential.email ? { email: credential.email } : {}),
      });

      const sourceTab = appleSourceRef.current;
      if (res.data?.isNewUser && res.data?.appleProfile) {
        const ap = res.data.appleProfile as {
          name?: string;
          email?: string;
          appleId: string;
        };
        triggerSuccessHaptic();
        setAppleId(ap.appleId || credential.user);
        setGoogleId('');
        setRegForm((prev) => ({
          ...prev,
          name: ap.name && ap.name !== 'Chemist' ? ap.name : prev.name,
          email: ap.email || prev.email,
        }));
        setAuthMode('register');
        setRegStep(1);
        Toast.show({
          type: 'success',
          text1: 'Apple account verified',
          text2: 'Complete your Store & KYC details below.',
          visibilityTime: 2500,
        });
      } else if (res.data?.token) {
        const existingEmail = String(res.data?.user?.email || res.data?.email || '').trim();
        if (sourceTab === 'register') {
          if (existingEmail) setLoginEmail(existingEmail);
          setAuthMode('login');
          Toast.show({
            type: 'info',
            text1: 'Account already registered',
            text2: 'Redirected to Login with your Apple account.',
            visibilityTime: 2500,
          });
          return;
        }
        triggerSuccessHaptic();
        await signIn((res.data.user || res.data) as AuthUser);
        router.replace('/(tabs)');
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code === 'ERR_REQUEST_CANCELED' || code === 'ERR_CANCELED') {
        Toast.show({
          type: 'info',
          text1: 'Sign-in cancelled',
          visibilityTime: 2500,
        });
        return;
      }
      const resp = (err as {
        response?: {
          status?: number;
          data?: {
            status?: string;
            rejectionReason?: string;
            message?: string;
            email?: string;
            companyName?: string;
          };
        };
      })?.response;
      const sourceTab = appleSourceRef.current;
      if (resp?.status === 403 && (resp.data?.status === 'pending' || resp.data?.status === 'rejected')) {
        if (resp.data?.email || resp.data?.companyName) {
          setPendingInfo({
            email: resp.data.email || '',
            shopName: resp.data.companyName || '',
          });
        }
        if (sourceTab === 'register') {
          if (resp.data?.email) setLoginEmail(resp.data.email);
          setAuthMode('login');
          Toast.show({
            type: 'info',
            text1: 'Account already registered',
            text2: 'Redirected to Login with your Apple account.',
            visibilityTime: 2500,
          });
          return;
        }
        if (resp.data.status === 'pending') {
          setAuthMode('pending-approval');
        } else {
          setRejectionReason(resp.data?.rejectionReason || resp.data?.message || 'KYC Verification Failed');
          setAuthMode('rejected');
        }
      } else {
        const msg = extractApiError(err, 'Apple authentication failed.');
        const statusCode = resp?.status ? ` (HTTP ${resp.status})` : '';
        Toast.show({
          type: 'error',
          text1: 'Apple Sign-In Failed',
          text2: `${msg}${statusCode}`,
          visibilityTime: 3000,
        });
      }
    } finally {
      hideLoader();
      setAppleLoading(false);
    }
  };

  // --- LOGIN ---
  const loginIdKind = classifyLoginIdentifier(loginEmail);
  const isLoginIdValid = loginIdKind === 'mobile' || loginIdKind === 'email';
  const isLoginPwdValid = loginPassword.length >= 8;
  const liveLoginEmailError =
    loginErrors.email ||
    (loginEmail.trim().length > 0 && loginIdKind === 'invalid'
      ? 'Enter a valid email address or 10-digit mobile number.'
      : loginTouched.email && loginIdKind === 'empty'
        ? 'Please enter your email or 10-digit mobile number.'
        : undefined);
  const liveLoginPasswordError =
    loginErrors.password ||
    (loginTouched.password && loginPassword.length > 0 && loginPassword.length < 8
      ? 'Password must be at least 8 characters.'
      : undefined);
  const validIconColor = isDark ? '#34D399' : '#059669';
  const validBorderColor = isDark ? 'rgba(52,211,153,0.6)' : '#059669';

  const handleLogin = async () => {
    if (retryCountdown > 0) return;
    const nextErrors: { email?: string; password?: string } = {};
    const idTrim = loginEmail.trim();
    const idType = classifyLoginIdentifier(idTrim);
    if (idType === 'empty') {
      nextErrors.email = 'Please enter your email or 10-digit mobile number.';
    } else if (idType === 'invalid') {
      nextErrors.email = 'Enter a valid email address or 10-digit mobile number.';
    }
    if (!loginPassword) {
      nextErrors.password = 'Please enter your password.';
    } else if (loginPassword.length < 8) {
      nextErrors.password = 'Password must be at least 8 characters.';
    }
    if (nextErrors.email || nextErrors.password) {
      setLoginErrors(nextErrors);
      triggerWarningHaptic();
      return;
    }
    const normalizedIdentifier =
      idType === 'mobile'
        ? idTrim.replace(/[\s\-()]/g, '').replace(/^\+91/, '')
        : idTrim;
    setLoginErrors({});
    setLoading(true);
    showLoader('Logging you in', 'Getting your wholesale desk ready');
    try {
      const res = await apiClient.post('/users/login', {
        email: normalizedIdentifier,
        password: loginPassword,
        portal: 'chemist',
      });
      triggerSuccessHaptic();
      await signIn(res.data as AuthUser);
      setLoginPassword('');
      router.replace('/(tabs)');
    } catch (err: unknown) {
      const resp = (err as { response?: { status?: number; data?: { status?: string; message?: string; retryAfterSeconds?: number } } })?.response;
      if (resp?.status === 429 && resp.data?.retryAfterSeconds) {
        setRetryCountdown(resp.data.retryAfterSeconds);
        Toast.show({
          type: 'error',
          text1: 'Too many failed attempts',
          text2: `Please wait ${resp.data.retryAfterSeconds}s before trying again.`,
          visibilityTime: 3000,
        });
      } else if (resp?.status === 403 && resp.data?.status === 'pending') {
        setPendingInfo({ email: loginEmail.trim() });
        setAuthMode('pending-approval');
      } else if (resp?.status === 403 && resp.data?.status === 'rejected') {
        setRejectionReason(resp.data?.message || 'Your chemist registration was rejected.');
        setAuthMode('rejected');
      } else {
        Toast.show({
          type: 'error',
          text1: 'Login failed',
          text2: extractApiError(err, 'Please check your credentials and try again.'),
          visibilityTime: 3000,
        });
      }
    } finally {
      hideLoader();
      setLoading(false);
    }
  };

  // --- FORGOT PASSWORD (3-STEP OTP) ---
  const forgotIdKind = classifyLoginIdentifier(forgotEmail);
  const isForgotIdValid = forgotIdKind === 'mobile' || forgotIdKind === 'email';
  const liveForgotEmailError =
    forgotErrors.email ||
    (forgotEmail.trim().length > 0 && forgotIdKind === 'invalid'
      ? 'Enter a valid email address or 10-digit mobile number.'
      : forgotTouched.email && forgotIdKind === 'empty'
        ? 'Please enter your registered email or 10-digit mobile number.'
        : undefined);
  const forgotOtpDigits = forgotOtp.replace(/\D/g, '');
  const isForgotOtpValid = forgotOtpDigits.length === 6;
  const liveForgotOtpError =
    forgotErrors.otp ||
    (forgotOtpDigits.length > 0 && forgotOtpDigits.length < 6
      ? 'Enter all 6 digits of the verification code.'
      : forgotTouched.otp && forgotOtpDigits.length === 0
        ? 'Please enter the 6-digit verification code.'
        : undefined);
  const forgotPwdCheck = validatePassword(newPassword, false);
  const isForgotPwdValid = forgotPwdCheck.valid;
  const isForgotConfirmValid =
    forgotConfirmPassword.length > 0 && newPassword === forgotConfirmPassword;
  const liveForgotPwdError =
    forgotErrors.newPassword ||
    (forgotTouched.newPassword && newPassword.length > 0 && !forgotPwdCheck.valid
      ? forgotPwdCheck.message
      : undefined);
  const liveForgotConfirmError =
    forgotErrors.confirmPassword ||
    (forgotConfirmPassword.length > 0 && newPassword !== forgotConfirmPassword
      ? 'Passwords do not match.'
      : forgotTouched.confirmPassword && forgotConfirmPassword.length === 0
        ? 'Please confirm your new password.'
        : undefined);

  const handleForgotSendOtp = async () => {
    const idTrim = forgotEmail.trim();
    const idType = classifyLoginIdentifier(idTrim);
    if (idType === 'empty') {
      setForgotErrors((prev) => ({
        ...prev,
        email: 'Please enter your registered email or 10-digit mobile number.',
      }));
      triggerLightHaptic();
      return;
    }
    if (idType === 'invalid') {
      setForgotErrors((prev) => ({
        ...prev,
        email: 'Enter a valid email address or 10-digit mobile number.',
      }));
      triggerLightHaptic();
      return;
    }
    const normalizedIdentifier =
      idType === 'mobile'
        ? idTrim.replace(/[\s\-()]/g, '').replace(/^\+91/, '')
        : idTrim.toLowerCase();
    setForgotErrors((prev) => ({ ...prev, email: undefined }));
    setLoading(true);
    try {
      const res = await apiClient.post('/users/forgot-password', { email: normalizedIdentifier });
      const resolvedEmail = String(res.data?.email || normalizedIdentifier).trim().toLowerCase();
      setForgotResolvedEmail(resolvedEmail);
      triggerSuccessHaptic();
      Toast.show({
        type: 'success',
        text1: 'OTP sent',
        text2: res.data?.message || 'Check your registered email for the verification code.',
        visibilityTime: 3000,
      });
      setForgotStep(2);
    } catch (err) {
      Toast.show({
        type: 'error',
        text1: 'Could not send OTP',
        text2: extractApiError(err, 'Please check your email or mobile and try again.'),
        visibilityTime: 3000,
      });
    } finally {
      setLoading(false);
    }
  };

  const handleForgotVerifyOtp = async () => {
    if (otpRetryCountdown > 0) return;
    const cleanOtp = forgotOtp.replace(/\D/g, '');
    if (cleanOtp.length !== 6) {
      setForgotErrors((prev) => ({ ...prev, otp: 'Please enter the 6-digit verification code.' }));
      triggerLightHaptic();
      return;
    }
    const targetEmail = (forgotResolvedEmail || forgotEmail).trim().toLowerCase();
    setForgotErrors((prev) => ({ ...prev, otp: undefined }));
    setLoading(true);
    try {
      await apiClient.post('/users/verify-reset-code', {
        email: targetEmail,
        otp: cleanOtp,
      });
      triggerSuccessHaptic();
      Toast.show({
        type: 'success',
        text1: 'OTP verified',
        text2: 'Create your new password below.',
        visibilityTime: 2500,
      });
      setForgotStep(3);
    } catch (err) {
      const resp = (err as { response?: { status?: number; data?: { message?: string; retryAfterSeconds?: number } } })?.response;
      if (resp?.status === 429 && resp.data?.retryAfterSeconds) {
        setOtpRetryCountdown(resp.data.retryAfterSeconds);
        Toast.show({
          type: 'error',
          text1: 'Too many failed attempts',
          text2: `Please wait ${resp.data.retryAfterSeconds}s before trying again.`,
          visibilityTime: 3000,
        });
      } else {
        const msg = extractApiError(err, 'Invalid or expired OTP code.');
        setForgotErrors((prev) => ({ ...prev, otp: msg }));
        Toast.show({
          type: 'error',
          text1: 'Invalid OTP',
          text2: msg,
          visibilityTime: 3000,
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForgotResetPassword = async () => {
    const pwdCheck = validatePassword(newPassword, false);
    const nextErrs: { newPassword?: string; confirmPassword?: string } = {};
    if (!pwdCheck.valid) {
      nextErrs.newPassword = pwdCheck.message;
    }
    if (newPassword !== forgotConfirmPassword) {
      nextErrs.confirmPassword = 'Passwords do not match.';
    }
    if (nextErrs.newPassword || nextErrs.confirmPassword) {
      setForgotErrors((prev) => ({ ...prev, ...nextErrs }));
      triggerLightHaptic();
      return;
    }
    const targetEmail = (forgotResolvedEmail || forgotEmail).trim().toLowerCase();
    const cleanOtp = forgotOtp.replace(/\D/g, '');
    setForgotErrors({});
    setLoading(true);
    try {
      await apiClient.post('/users/reset-password', {
        email: targetEmail,
        otp: cleanOtp,
        newPassword,
      });
      triggerSuccessHaptic();
      setLoginEmail(targetEmail);
      setLoginPassword('');
      setForgotOtp('');
      setNewPassword('');
      setForgotConfirmPassword('');
      setForgotResolvedEmail('');
      setForgotTouched({});
      setForgotErrors({});
      setForgotStep(1);
      setAuthMode('login');
      Toast.show({
        type: 'success',
        text1: 'Password updated — please log in',
        text2: 'Sign in using your new password.',
        visibilityTime: 3500,
      });
    } catch (err) {
      Toast.show({
        type: 'error',
        text1: 'Reset failed',
        text2: extractApiError(err, 'Failed to reset password.'),
        visibilityTime: 3000,
      });
    } finally {
      setLoading(false);
    }
  };

  // --- KYC DOCUMENT UPLOAD (REAL AXIOS PROGRESS) ---
  const getDocErrorKey = (docKey: DocKey): Step2ErrorKey | null => {
    if (docKey === 'panDoc') return 'panDoc';
    if (docKey === 'drugLicense1Doc') return 'dl20Doc';
    if (docKey === 'drugLicense2Doc') return 'dl21Doc';
    return null;
  };

  const handleDeleteDoc = (docKey: DocKey) => {
    triggerLightHaptic();
    setDocs((prev) => ({
      ...prev,
      [docKey]: { ...EMPTY_DOC_STATE },
    }));
  };

  const uploadFileToServer = async (
    docKey: DocKey,
    uri: string,
    name: string,
    mimeType: string,
    fileSize?: number
  ) => {
    const errKey = getDocErrorKey(docKey);
    if (errKey) clearFieldError(errKey);

    if (fileSize && fileSize > 5 * 1024 * 1024) {
      setDocs((prev) => ({
        ...prev,
        [docKey]: {
          ...EMPTY_DOC_STATE,
          status: 'error',
          fileName: name,
          fileSize,
          uri,
          mimeType,
          errorMessage: 'File exceeds the 5 MB limit.',
        },
      }));
      Toast.show({
        type: 'error',
        text1: 'File too large',
        text2: 'Please choose a JPG, PNG, or PDF under 5 MB.',
        visibilityTime: 2500,
      });
      return;
    }

    if (!isAllowedKycFile(mimeType, name)) {
      triggerWarningHaptic();
      Toast.show({
        type: 'error',
        text1: 'Unsupported file type',
        text2: 'Please upload only JPG, PNG images or PDF files (no videos).',
        visibilityTime: 3000,
      });
      return;
    }

    setDocs((prev) => ({
      ...prev,
      [docKey]: {
        status: 'uploading',
        progress: 0,
        indeterminate: true,
        fileName: name,
        fileSize,
        uri,
        url: '',
        mimeType,
        errorMessage: '',
      },
    }));

    try {
      const formData = new FormData();
      formData.append('file', { uri, name, type: mimeType || 'image/jpeg' } as unknown as Blob);

      const res = await apiClient.post('/users/upload-doc', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 45000,
        onUploadProgress: (progressEvent) => {
          const total = progressEvent.total || 0;
          const loaded = progressEvent.loaded || 0;
          if (total > 0) {
            const pct = Math.min(99, Math.max(1, Math.round((loaded / total) * 100)));
            setDocs((prev) => {
              if (prev[docKey].status !== 'uploading') return prev;
              return {
                ...prev,
                [docKey]: {
                  ...prev[docKey],
                  indeterminate: false,
                  progress: pct,
                },
              };
            });
          }
        },
      });

      const uploadedUrl = res.data?.url || res.data?.dataUrl || '';
      if (!uploadedUrl) throw new Error('Upload succeeded without file URL');

      triggerSuccessHaptic();
      setDocs((prev) => ({
        ...prev,
        [docKey]: {
          status: 'uploaded',
          progress: 100,
          indeterminate: false,
          fileName: res.data?.filename || name,
          fileSize: fileSize || (typeof res.data?.size === 'number' ? res.data.size : undefined),
          uri,
          url: uploadedUrl,
          mimeType,
          errorMessage: '',
        },
      }));
      if (errKey) clearFieldError(errKey);
    } catch (err) {
      const msg = extractApiError(err, 'Upload failed (max 5 MB JPG/PNG/PDF).');
      setDocs((prev) => ({
        ...prev,
        [docKey]: {
          status: 'error',
          progress: 0,
          indeterminate: false,
          fileName: name,
          fileSize,
          uri,
          url: '',
          mimeType,
          errorMessage: msg,
        },
      }));
      Toast.show({
        type: 'error',
        text1: 'Upload failed',
        text2: msg,
        visibilityTime: 2500,
      });
    }
  };

  const pickDocSource = (docKey: DocKey) => {
    triggerLightHaptic();
    showDialog({
      variant: 'picker',
      icon: 'upload',
      title: 'Upload KYC Document',
      message: 'Choose how to attach this document (Max 5 MB)',
      cancelText: 'Cancel',
      options: [
        {
          label: 'Take Photo (Camera)',
          subtitle: 'Capture directly with camera',
          icon: 'camera',
          onPress: async () => {
            const perm = await ImagePicker.requestCameraPermissionsAsync();
            if (!perm.granted) {
              Toast.show({
                type: 'error',
                text1: 'Camera permission required',
                text2: 'Allow camera access to capture KYC documents.',
                visibilityTime: 2500,
              });
              return;
            }
            const result = await ImagePicker.launchCameraAsync({
              mediaTypes: ['images'],
              quality: 0.75,
            });
            if (!result.canceled && result.assets[0]) {
              const asset = result.assets[0];
              await uploadFileToServer(
                docKey,
                asset.uri,
                asset.fileName || `${docKey}.jpg`,
                asset.mimeType || 'image/jpeg',
                asset.fileSize
              );
            }
          },
        },
        {
          label: 'Photo Gallery',
          subtitle: 'Select JPG or PNG from photos',
          icon: 'gallery',
          onPress: async () => {
            const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
            if (!perm.granted) {
              Toast.show({
                type: 'error',
                text1: 'Gallery permission required',
                text2: 'Allow gallery access to select images.',
                visibilityTime: 2500,
              });
              return;
            }
            const result = await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ['images'],
              quality: 0.75,
            });
            if (!result.canceled && result.assets[0]) {
              const asset = result.assets[0];
              await uploadFileToServer(
                docKey,
                asset.uri,
                asset.fileName || `${docKey}.jpg`,
                asset.mimeType || 'image/jpeg',
                asset.fileSize
              );
            }
          },
        },
        {
          label: 'Pick PDF / File',
          subtitle: 'Browse saved PDF, JPG, or PNG files',
          icon: 'pdf',
          onPress: async () => {
            const result = await DocumentPicker.getDocumentAsync({
              type: ['application/pdf', 'image/jpeg', 'image/png'],
              copyToCacheDirectory: true,
            });
            if (!result.canceled && result.assets[0]) {
              const asset = result.assets[0];
              if (!isAllowedKycFile(asset.mimeType, asset.name)) {
                triggerWarningHaptic();
                Toast.show({
                  type: 'error',
                  text1: 'Unsupported file type',
                  text2: 'Only JPG, PNG images and PDF documents are allowed.',
                  visibilityTime: 3000,
                });
                return;
              }
              await uploadFileToServer(
                docKey,
                asset.uri,
                asset.name || `${docKey}.pdf`,
                asset.mimeType || 'application/pdf',
                asset.size
              );
            }
          },
        },
      ],
    });
  };

  const handleGstinChange = (val: string) => {
    const upper = val.toUpperCase();
    clearFieldError('gstin');
    setRegForm((prev) => {
      const next = { ...prev, gstin: upper };
      if (upper.length >= 12 && (!prev.pan || prev.pan === prev.gstin.substring(2, 12))) {
        next.pan = upper.substring(2, 12);
        clearFieldError('pan');
      }
      return next;
    });
  };

  const isRegCompanyValid = regForm.companyName.trim().length > 0;
  const isRegNameValid = regForm.name.trim().length > 0;
  const regPhoneDigits = regForm.phone.replace(/\D/g, '');
  const isRegPhoneValid = regPhoneDigits.length === 10;
  const regEmailTrim = regForm.email.trim();
  const isRegEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(regEmailTrim);
  const regPwdCheck = validatePassword(regForm.password, false);
  const isRegPwdValid = regPwdCheck.valid;
  const isRegStep1AllValid =
    isRegCompanyValid &&
    isRegNameValid &&
    isRegPhoneValid &&
    isRegEmailValid &&
    (Boolean(googleId || appleId) || isRegPwdValid);
  const isRegAddressValid = regForm.address.trim().length > 0;
  const isRegCityValid = regForm.city.trim().length > 0;
  const isRegStateValid = regForm.state.trim().length > 0;

  const liveRegCompanyError =
    regStep1Errors.companyName ||
    (regStep1Touched.companyName && !isRegCompanyValid
      ? 'Chemist / Medical Store Name is required.'
      : undefined);
  const liveRegNameError =
    regStep1Errors.name ||
    (regStep1Touched.name && !isRegNameValid
      ? 'Contact Person Name is required.'
      : undefined);
  const liveRegPhoneError =
    regStep1Errors.phone ||
    (regPhoneDigits.length > 0 && regPhoneDigits.length < 10
      ? 'Enter all 10 digits of your mobile number.'
      : regStep1Touched.phone && regPhoneDigits.length === 0
        ? 'Please enter a valid 10-digit mobile number.'
        : undefined);
  const liveRegEmailError =
    regStep1Errors.email ||
    (regEmailTrim.length > 0 && !isRegEmailValid
      ? 'Please enter a valid email address.'
      : regStep1Touched.email && regEmailTrim.length === 0
        ? 'Email address is required.'
        : undefined);
  const liveRegPwdError =
    regStep1Errors.password ||
    (regForm.password.length > 0 && !regPwdCheck.valid
      ? regPwdCheck.message
      : regStep1Touched.password && regForm.password.length === 0
        ? 'Password is required.'
        : undefined);

  const handleNextRegStep = () => {
    const nextErrors: Partial<Record<RegStep1ErrorKey, string>> = {};
    if (!regForm.companyName.trim()) {
      nextErrors.companyName = 'Chemist / Medical Store Name is required.';
    }
    if (!regForm.name.trim()) {
      nextErrors.name = 'Contact Person Name is required.';
    }
    const digits = regForm.phone.replace(/\D/g, '');
    if (digits.length !== 10) {
      nextErrors.phone = 'Please enter a valid 10-digit mobile number.';
    }
    const emailTrim = regForm.email.trim();
    if (!emailTrim) {
      nextErrors.email = 'Email address is required.';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrim)) {
      nextErrors.email = 'Please enter a valid email address.';
    }
    if (!googleId && !appleId) {
      const regCheck = validatePassword(regForm.password, false);
      if (!regCheck.valid) {
        nextErrors.password = regCheck.message;
      }
    }

    if (Object.keys(nextErrors).length > 0) {
      setRegStep1Errors(nextErrors);
      triggerLightHaptic();
      const order: RegStep1ErrorKey[] = ['companyName', 'name', 'phone', 'email', 'password'];
      const firstKey = order.find((k) => Boolean(nextErrors[k]));
      if (firstKey) {
        const localY = step1AnchorYRef.current[firstKey] ?? 0;
        const targetY = Math.max(0, regSectionYRef.current + localY - 16);
        authScrollRef.current?.scrollTo({ y: targetY, animated: true });
      }
      return;
    }

    setRegStep1Errors({});
    triggerLightHaptic();
    setRegStep(2);
    setTimeout(() => {
      authScrollRef.current?.scrollTo({ y: 0, animated: true });
    }, 60);
  };

  const handleRegisterSubmit = async () => {
    const anyUploading = Object.values(docs).some((d) => d.status === 'uploading');
    if (anyUploading) {
      Toast.show({
        type: 'info',
        text1: 'Upload in progress',
        text2: 'Please wait until your KYC document finishes uploading.',
        visibilityTime: 2500,
      });
      return;
    }

    const nextErrors: Partial<Record<Step2ErrorKey, string>> = {};
    const gstTrim = regForm.gstin.trim().toUpperCase();
    const panTrim = regForm.pan.trim().toUpperCase();

    if (gstTrim && gstTrim.length !== 15) {
      nextErrors.gstin = 'GSTIN must be exactly 15 characters (or leave optional).';
    }
    if (!panTrim || panTrim.length !== 10) {
      nextErrors.pan = 'Valid 10-character PAN number is required.';
    }
    if (!docs.panDoc.url) {
      nextErrors.panDoc = 'Please upload your PAN Card photo or PDF.';
    }
    if (!regForm.drugLicense1.trim()) {
      nextErrors.dl20 = 'Drug License 1 (Form 20) number is required.';
    }
    if (!docs.drugLicense1Doc.url) {
      nextErrors.dl20Doc = 'Please upload your Form 20 document.';
    }
    if (!regForm.drugLicense2.trim()) {
      nextErrors.dl21 = 'Drug License 2 (Form 21) number is required.';
    }
    if (!docs.drugLicense2Doc.url) {
      nextErrors.dl21Doc = 'Please upload your Form 21 document.';
    }
    if (!acceptedTerms) {
      nextErrors.terms = 'Please accept the B2B Terms & Conditions and Privacy Policy.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      triggerWarningHaptic();
      Toast.show({
        type: 'error',
        text1: 'Please complete required KYC fields',
        text2: 'Review the highlighted fields below.',
        visibilityTime: 2500,
      });

      const scrollOrder: Array<{ anchor: Step2AnchorKey; keys: Step2ErrorKey[] }> = [
        { anchor: 'gstin', keys: ['gstin'] },
        { anchor: 'pan', keys: ['pan', 'panDoc'] },
        { anchor: 'dl20', keys: ['dl20', 'dl20Doc'] },
        { anchor: 'dl21', keys: ['dl21', 'dl21Doc'] },
        { anchor: 'terms', keys: ['terms'] },
      ];
      const firstInvalid = scrollOrder.find((entry) => entry.keys.some((k) => Boolean(nextErrors[k])));
      if (firstInvalid) {
        const localY = step2AnchorYRef.current[firstInvalid.anchor] ?? 0;
        const targetY = Math.max(0, regSectionYRef.current + localY - 16);
        authScrollRef.current?.scrollTo({ y: targetY, animated: true });
      }
      return;
    }

    setFieldErrors({});
    setLoading(true);
    showLoader('Submitting KYC', 'Uploading documents securely');
    try {
      await apiClient.post('/users/register', {
        name: regForm.name.trim(),
        companyName: regForm.companyName.trim(),
        email: regForm.email.trim(),
        phone: regForm.phone.replace(/\D/g, ''),
        ...(regForm.password ? { password: regForm.password } : {}),
        ...(googleId ? { googleId } : {}),
        ...(appleId ? { appleId } : {}),
        ...(regForm.avatar ? { avatar: regForm.avatar } : {}),
        address: regForm.address.trim(),
        city: regForm.city.trim(),
        state: regForm.state.trim(),
        pincode: regForm.pincode.trim(),
        gstin: gstTrim,
        pan: panTrim,
        drugLicense1: regForm.drugLicense1.trim(),
        drugLicense2: regForm.drugLicense2.trim(),
        gstinDoc: docs.gstinDoc.url || '',
        panDoc: docs.panDoc.url || '',
        drugLicense1Doc: docs.drugLicense1Doc.url || '',
        drugLicense2Doc: docs.drugLicense2Doc.url || '',
      });
      triggerSuccessHaptic();
      void markHasLoggedInBefore();
      setPendingInfo({
        shopName: regForm.companyName.trim(),
        ownerName: regForm.name.trim(),
        email: regForm.email.trim(),
        password: regForm.password || undefined,
        provider: googleId ? 'google' : appleId ? 'apple' : 'password',
      });
      setBioPendingReady(false);
      setAuthMode('pending-approval');
      setTimeout(() => {
        authScrollRef.current?.scrollTo({ y: 0, animated: true });
      }, 60);
    } catch (err) {
      const msg = extractApiError(err, 'Registration failed. Please check all fields.');
      Toast.show({
        type: 'error',
        text1: 'Registration failed',
        text2: msg,
        visibilityTime: 3000,
      });
    } finally {
      hideLoader();
      setLoading(false);
    }
  };

  // --- HANDLE 3-STEP ANTI-BOT DELETE ACCOUNT ---
  const openDeleteModal = () => {
    triggerLightHaptic();
    const randomCode = String(Math.floor(1000 + Math.random() * 9000));
    setDeleteHumanChallenge(randomCode);
    setDeleteConfirmText('');
    setDeletePhoneInput('');
    setDeleteHumanInput('');
    setDeleteModalVisible(true);
  };

  const registeredPhoneDigits = String(user?.phone || '').replace(/\D/g, '').slice(-10);
  const enteredDeletePhoneDigits = deletePhoneInput.replace(/\D/g, '').slice(-10);
  const isDeletePhoneValid =
    registeredPhoneDigits.length === 10
      ? enteredDeletePhoneDigits === registeredPhoneDigits
      : enteredDeletePhoneDigits.length === 10;
  const isDeleteReady =
    deleteConfirmText.trim() === 'DELETE' &&
    isDeletePhoneValid &&
    deleteHumanInput.trim() === deleteHumanChallenge;

  const executeSecureDeleteAccount = async () => {
    if (!isDeleteReady || deletingAccount) return;
    setDeletingAccount(true);
    try {
      await apiClient.delete('/users/me', {
        ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
        data: {
          confirmText: 'DELETE',
          phone: enteredDeletePhoneDigits,
        },
      });
      setDeleteModalVisible(false);
      await clearBiometricSession();
      setBioEnabled(false);
      await signOut();
      await AsyncStorage.clear().catch(() => {});
      triggerSuccessHaptic();
      Toast.show({
        type: 'success',
        text1: 'Account Deleted',
        text2: 'Your account and profile data have been permanently removed.',
        visibilityTime: 3000,
      });
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { message?: string } }; message?: string })?.response?.data?.message ||
        (err as Error)?.message ||
        'Unable to delete account right now. Please email info@niyanshpharma.com.';
      Toast.show({
        type: 'error',
        text1: 'Delete Failed',
        text2: msg,
        visibilityTime: 3500,
      });
    } finally {
      setDeletingAccount(false);
    }
  };

  const openEditProfileModal = () => {
    triggerLightHaptic();
    setEditProfileErrors({});
    setEditForm({
      name: user?.name || '',
      phone: user?.phone || '',
      address: user?.address || '',
      city: user?.city || '',
      pincode: user?.pincode || '',
    });
    setEditModalVisible(true);
  };

  const handleSaveProfile = async () => {
    const nextErrors: { name?: string; phone?: string } = {};
    if (!editForm.name.trim()) {
      nextErrors.name = 'Owner / Contact Name is required.';
    }
    const cleanPhone = editForm.phone.replace(/\D/g, '').slice(-10);
    if (cleanPhone && cleanPhone.length !== 10) {
      nextErrors.phone = 'Phone number must be exactly 10 digits.';
    }
    if (nextErrors.name || nextErrors.phone) {
      setEditProfileErrors(nextErrors);
      triggerLightHaptic();
      return;
    }
    setEditProfileErrors({});
    setSavingProfile(true);
    try {
      await apiClient.put(
        '/users/profile',
        {
          name: editForm.name.trim(),
          phone: cleanPhone,
          address: editForm.address.trim(),
          city: editForm.city.trim(),
          pincode: editForm.pincode.trim(),
        },
        token ? { headers: { Authorization: `Bearer ${token}` } } : undefined
      );
      await refreshProfile();
      triggerSuccessHaptic();
      setEditModalVisible(false);
      Toast.show({
        type: 'success',
        text1: 'Profile updated',
        text2: 'Your profile details were saved successfully.',
        visibilityTime: 2500,
      });
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } }; message?: string })?.response?.data?.message || (err as Error)?.message || 'Unable to update profile.';
      Toast.show({
        type: 'error',
        text1: 'Update failed',
        text2: msg,
        visibilityTime: 3000,
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const changePwdCheck = validatePassword(pwdNew, false);
  const isChangePwdReady = changePwdCheck.valid && pwdNew === pwdConfirm;

  const handleChangePassword = async () => {
    const nextErrors: { newPwd?: string; confirmPwd?: string } = {};
    if (!changePwdCheck.valid) {
      nextErrors.newPwd = changePwdCheck.message;
    }
    if (pwdNew !== pwdConfirm) {
      nextErrors.confirmPwd = 'Passwords do not match.';
    }
    if (nextErrors.newPwd || nextErrors.confirmPwd) {
      setChangePwdErrors(nextErrors);
      triggerLightHaptic();
      return;
    }
    setChangePwdErrors({});
    setSavingPassword(true);
    try {
      await apiClient.put(
        '/users/profile',
        { password: pwdNew },
        token ? { headers: { Authorization: `Bearer ${token}` } } : undefined
      );
      triggerSuccessHaptic();
      await clearBiometricSession();
      setBioEnabled(false);
      setPwdNew('');
      setPwdConfirm('');
      setPasswordModalVisible(false);
      Toast.show({
        type: 'success',
        text1: 'Password updated',
        text2: 'Your password was changed successfully.',
        visibilityTime: 2500,
      });
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } }; message?: string })?.response?.data?.message || (err as Error)?.message || 'Unable to update password.';
      Toast.show({
        type: 'error',
        text1: 'Password update failed',
        text2: msg,
        visibilityTime: 3000,
      });
    } finally {
      setSavingPassword(false);
    }
  };

  // --- KYC DOCUMENTS LIST ---
  const kycDocsList = [
    { key: 'panDoc', numKey: 'pan', label: 'PAN Card', url: user?.panDoc || user?.documents?.panDoc || '' },
    { key: 'drugLicense1Doc', numKey: 'drugLicense1', label: 'DL Form 20', url: user?.drugLicense1Doc || user?.documents?.drugLicense1Doc || '' },
    { key: 'drugLicense2Doc', numKey: 'drugLicense2', label: 'DL Form 21', url: user?.drugLicense2Doc || user?.documents?.drugLicense2Doc || '' },
    { key: 'gstinDoc', numKey: 'gstin', label: 'GSTIN Doc', url: user?.gstinDoc || user?.documents?.gstinDoc || '' },
  ];

  // --- SHARED RENDER HELPERS ---
  const renderInput = useCallback((
    placeholder: string,
    value: string,
    onChangeText: (v: string) => void,
    icon: React.ReactNode,
    opts?: {
      secure?: boolean;
      editable?: boolean;
      keyboardType?: 'default' | 'email-address' | 'phone-pad' | 'number-pad';
      autoCapitalize?: 'none' | 'characters' | 'words';
    }
  ) => (
    <View style={[styles.inputWrap, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
      {icon}
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        secureTextEntry={opts?.secure && !showPassword}
        editable={opts?.editable !== false}
        keyboardType={opts?.keyboardType || 'default'}
        autoCapitalize={opts?.autoCapitalize || 'none'}
        style={[styles.input, { color: opts?.editable === false ? colors.textMuted : colors.text }]}
      />
      {opts?.secure ? (
        <TouchableOpacity onPress={() => setShowPassword((s) => !s)}>
          {showPassword ? <EyeOff color={colors.textMuted} size={17} /> : <Eye color={colors.textMuted} size={17} />}
        </TouchableOpacity>
      ) : null}
    </View>
  ), [showPassword, colors.surfaceAlt, colors.border, colors.textMuted, colors.text]);

  const handleToggleBiometric = async (nextVal: boolean) => {
    triggerLightHaptic();
    if (!nextVal) {
      await clearBiometricSession();
      setBioEnabled(false);
      return;
    }
    if (!token || !user?.email) {
      Toast.show({
        type: 'info',
        text1: 'Sign in required',
        text2: 'Please sign in with your account first.',
        visibilityTime: 2500,
      });
      return;
    }
    const authRes = await authenticateWithBiometrics(`Enable ${bioType} Login for Niyansh Pharma`);
    if (!authRes.success) {
      if (authRes.error && !authRes.error.toLowerCase().includes('cancel')) {
        Toast.show({
          type: 'error',
          text1: 'Biometric Verification Failed',
          text2: authRes.error,
          visibilityTime: 3000,
        });
      }
      return;
    }
    try {
      await saveBiometricSession(token, user.email);
      setBioEnabled(true);
      triggerSuccessHaptic();
    } catch {
      Toast.show({
        type: 'error',
        text1: 'Biometric Setup Failed',
        text2: 'Could not save biometric credentials securely on this device.',
        visibilityTime: 3000,
      });
    }
  };

  const handleSetupBiometricOnPending = async () => {
    triggerLightHaptic();
    if (!bioAvailable) {
      Toast.show({
        type: 'info',
        text1: 'Biometric Unavailable',
        text2: 'Please enroll Fingerprint or Face ID in your device Settings first.',
        visibilityTime: 3000,
      });
      return;
    }
    const email = String(pendingInfo.email || regForm.email || '').trim();
    if (!email) {
      Toast.show({
        type: 'error',
        text1: 'Setup Unavailable',
        text2: 'Registered email is missing.',
        visibilityTime: 2500,
      });
      return;
    }
    const authRes = await authenticateWithBiometrics(`Verify ${bioType} for faster Niyansh Pharma login`);
    if (!authRes.success) {
      if (authRes.error && !authRes.error.toLowerCase().includes('cancel')) {
        Toast.show({
          type: 'error',
          text1: 'Biometric Verification Failed',
          text2: authRes.error,
          visibilityTime: 3000,
        });
      }
      return;
    }
    const provider = pendingInfo.provider || (googleId ? 'google' : appleId ? 'apple' : 'password');
    try {
      await saveBiometricPendingCredentials({
        email,
        secret: provider === 'password' ? (pendingInfo.password || regForm.password || undefined) : undefined,
        provider,
      });
      setBioEnabled(true);
      setBioPendingReady(true);
      setPendingInfo((prev) => ({ ...prev, password: undefined }));
      triggerSuccessHaptic();
    } catch {
      Toast.show({
        type: 'error',
        text1: 'Biometric Setup Failed',
        text2: 'Could not store encrypted biometric setup on this device.',
        visibilityTime: 3000,
      });
    }
  };

  const handleBiometricSignIn = async () => {
    triggerLightHaptic();
    setBioLoading(true);
    try {
      const liveAvail = await checkBiometricAvailability();
      setBioStatus(liveAvail);
      setBioAvailable(liveAvail.available);
      setBioType(liveAvail.label || 'Fingerprint');

      if (!liveAvail.hasHardware) {
        Toast.show({
          type: 'info',
          text1: 'Biometric Login Unavailable',
          text2: liveAvail.error
            ? `Biometric hardware unavailable (${liveAvail.error}). Use Email or Google.`
            : 'This device does not support Fingerprint or Face ID. Use Email or Google.',
          visibilityTime: 3500,
        });
        return;
      }

      if (!liveAvail.isEnrolled) {
        Toast.show({
          type: 'info',
          text1: `Set Up ${liveAvail.label} Lock`,
          text2:
            Platform.OS === 'ios'
              ? `Enroll ${liveAvail.label} in Settings → Face ID & Passcode, then try again.`
              : 'Enroll Fingerprint or Face Lock in Android Settings, then try again.',
          visibilityTime: 3500,
        });
        return;
      }

      const saved = await getBiometricSavedSession();
      const hasToken = Boolean(saved.token);
      const hasPendingCreds = Boolean(saved.secret && saved.email);
      const hasPendingGoogle = saved.provider === 'google' && Boolean(saved.email);

      if (!saved.enabled || (!hasToken && !hasPendingCreds && !hasPendingGoogle)) {
        setBioEnabled(false);
        Toast.show({
          type: 'info',
          text1: `${liveAvail.label} login not enabled yet`,
          text2: 'Log in once with Email or Google, then enable it in Profile.',
          visibilityTime: 3000,
        });
        return;
      }

      const authRes = await authenticateWithBiometrics(`Sign in as ${saved.email || 'Chemist'}`);
      if (!authRes.success) return;

      showLoader(
        liveAvail.label === 'Face ID' ? 'Verifying Face ID' : 'Verifying fingerprint',
        'Unlocking your chemist portal'
      );

      if (saved.token) {
        const valRes = await apiClient.get('/users/validate-session', {
          headers: { Authorization: `Bearer ${saved.token}` },
        });
        if (!valRes.data?.success) {
          throw { response: { status: 401 } };
        }

        const profRes = await apiClient.get('/users/profile', {
          headers: { Authorization: `Bearer ${saved.token}` },
        });
        if (profRes.data && profRes.data._id) {
          triggerSuccessHaptic();
          await signIn({ ...(profRes.data as AuthUser), token: saved.token });
          router.replace('/(tabs)');
        } else {
          throw new Error('Could not load chemist profile');
        }
        return;
      }

      if (saved.secret && saved.email) {
        const loginRes = await apiClient.post('/users/login', {
          email: saved.email,
          password: saved.secret,
        });
        const data = loginRes.data as AuthUser;
        if (data?.token) {
          await saveBiometricSession(data.token, data.email || saved.email, 'password');
          await clearBiometricSecret();
          setBioEnabled(true);
          triggerSuccessHaptic();
          await signIn(data);
          router.replace('/(tabs)');
        } else {
          throw new Error('Could not complete biometric login');
        }
        return;
      }

      if (saved.provider === 'google') {
        hideLoader();
        if (IS_GOOGLE_CONFIGURED) {
          await handleGooglePress('login');
        } else {
          Toast.show({
            type: 'info',
            text1: 'Biometric Verified',
            text2: 'Please sign in with Google to finish activating your account.',
            visibilityTime: 3000,
          });
        }
      } else if (saved.provider === 'apple') {
        hideLoader();
        if (Platform.OS === 'ios' && appleAvailable) {
          await handleApplePress('login');
        } else {
          Toast.show({
            type: 'info',
            text1: 'Biometric Verified',
            text2: 'Please sign in with Apple to finish activating your account.',
            visibilityTime: 3000,
          });
        }
      }
    } catch (err: unknown) {
      const e = err as { response?: { status?: number; data?: { status?: string; message?: string; companyName?: string } } };
      const status = e?.response?.status;
      const errData = e?.response?.data;
      const msgLower = String(errData?.message || '').toLowerCase();

      if (status === 403 && (errData?.status === 'pending' || msgLower.includes('pending') || msgLower.includes('approval') || msgLower.includes('review'))) {
        setPendingInfo((prev) => ({
          ...prev,
          shopName: errData?.companyName || prev.shopName,
        }));
        setAuthMode('pending-approval');
      } else if (status === 403 && errData?.status === 'rejected') {
        await clearBiometricSession();
        setBioEnabled(false);
        setRejectionReason(errData?.message || 'Your chemist registration was not approved.');
        setAuthMode('rejected');
      } else if (status === 401 || status === 403) {
        await clearBiometricSession();
        setBioEnabled(false);
        Toast.show({
          type: 'error',
          text1: 'Biometric session expired',
          text2: `Please sign in with your password to re-enable ${bioStatus.label} Login.`,
          visibilityTime: 3000,
        });
      } else {
        Toast.show({
          type: 'error',
          text1: 'Biometric sign-in failed',
          text2: extractApiError(err, 'Please sign in using your password or Google.'),
          visibilityTime: 3000,
        });
      }
    } finally {
      hideLoader();
      setBioLoading(false);
    }
  };

  const handlePickRegAvatar = async () => {
    triggerLightHaptic();
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Toast.show({
        type: 'error',
        text1: 'Gallery permission required',
        text2: 'Allow gallery access to choose a profile photo.',
        visibilityTime: 2500,
      });
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
      base64: true,
    });
    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      if (String(asset.mimeType || '').toLowerCase().startsWith('video/') || BLOCKED_VIDEO_EXT.test(asset.fileName || asset.uri || '')) {
        triggerWarningHaptic();
        Toast.show({
          type: 'error',
          text1: 'Images only',
          text2: 'Please choose a JPG or PNG photo (videos are not allowed).',
          visibilityTime: 2500,
        });
        return;
      }
      if (asset.base64) {
        const mime = asset.mimeType || 'image/jpeg';
        setRegForm((prev) => ({ ...prev, avatar: `data:${mime};base64,${asset.base64}` }));
        triggerSuccessHaptic();
      } else if (asset.uri) {
        setRegForm((prev) => ({ ...prev, avatar: asset.uri }));
      }
    }
  };

  const renderGoogleButton = () => (
    <TouchableOpacity
      disabled={googleLoading}
      onPress={() => handleGooglePress('login')}
      activeOpacity={0.85}
      style={[styles.googleBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
    >
      {googleLoading ? (
        <ActivityIndicator size="small" color={colors.teal} />
      ) : (
        <Text allowFontScaling={false} style={[styles.googleG, { color: colors.teal }]}>
          G
        </Text>
      )}
      <Text allowFontScaling={false} style={[styles.googleBtnText, { color: colors.text }]}>
        Continue with Google
      </Text>
    </TouchableOpacity>
  );

  useFocusEffect(
    useCallback(() => {
      if (isAuthenticated) {
        void refreshUserProfile();
      }
    }, [isAuthenticated, refreshUserProfile])
  );
  const [authMode, setAuthMode] = useState<AuthMode>('login');

  // --- MAIN RENDER ---
  if (authLoading) {
    return <ProfileSkeleton />;
  }

  // --- LOGGED IN PROFILE VIEW ---
  if (isAuthenticated && user) {
    const isApproved = user.isApproved !== false && user.status !== 'pending';
    const creditLimit = Number(user.creditLimit || 0);
    const avatarUri = resolveMediaUrl(user.avatar);

    // --- HERO HEADER CARD ---
    const heroHeader = (
      <View
        style={[
          styles.heroHeaderGradient,
          {
            backgroundColor: colors.primaryNavy,
            paddingTop: Math.max(insets.top, 10) + 14,
            overflow: 'hidden',
          },
        ]}
      >
        <NavyWaveHeader />
        <View style={styles.heroHeaderRow}>
          <View style={styles.heroAvatarBox}>
            {avatarUri ? (
              <Image source={{ uri: avatarUri }} style={styles.heroAvatarImg} contentFit="cover" />
            ) : (
              <View style={styles.heroAvatarPlaceholder}>
                <User color="#FFFFFF" size={26} />
              </View>
            )}
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text allowFontScaling={false} style={styles.heroShopTitle} numberOfLines={2}>
              {user.companyName || user.shopName || 'Chemist Store'}
            </Text>
            {user.name ? (
              <Text allowFontScaling={false} style={styles.heroContact} numberOfLines={1}>
                {user.name}
              </Text>
            ) : null}
            {user.email ? (
              <Text
                allowFontScaling={false}
                style={[styles.heroContact, { marginTop: 0, color: '#E2E8F0', fontSize: 11.5 }]}
                numberOfLines={2}
              >
                {user.email}
              </Text>
            ) : null}
            <View style={styles.heroMetaRow}>
              <Text allowFontScaling={false} style={styles.heroPhone}>
                {user.phone || 'N/A'}
              </Text>
              {isApproved ? (
                <View style={styles.verifiedPill}>
                  <ShieldCheck color="#6EE7B7" size={11} />
                  <Text allowFontScaling={false} style={styles.verifiedText}>
                    Verified Chemist
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        </View>
      </View>
    );

    // --- SMART CREDIT CARD (Unified CreditStatus) ---
    const renderCreditCard = () => {
      if (creditStatus.mode === 'HOLD_OR_OVERDUE') {
        const hasRealDues = creditStatus.outstanding > 0 || creditStatus.overdueCount > 0;
        if (!hasRealDues && !creditStatus.isManualHold) {
          return null;
        }
        if (!hasRealDues && creditStatus.isManualHold) {
          return (
            <Surface
              elevation={1}
              style={[
                styles.creditCard,
                {
                  backgroundColor: isDark ? colors.amberBg : '#FFFBEB',
                  borderColor: isDark ? 'rgba(245,158,11,0.45)' : '#FDE68A',
                  borderWidth: 1,
                },
              ]}
            >
              <View style={styles.creditTopRow}>
                <View style={{ flex: 1 }}>
                  <Text allowFontScaling={false} style={[styles.creditLabel, { color: isDark ? '#FCD34D' : '#92400E' }]}>
                    Account Hold (Manual)
                  </Text>
                  <Text allowFontScaling={false} style={[styles.creditVal, { color: isDark ? '#FBBF24' : '#B45309', fontSize: 15 }]}>
                    Credit Ordering Paused
                  </Text>
                </View>
                <View
                  style={{
                    backgroundColor: isDark ? 'rgba(245,158,11,0.24)' : '#FEF3C7',
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                    borderRadius: 999,
                    alignSelf: 'flex-start',
                  }}
                >
                  <Text allowFontScaling={false} style={{ color: isDark ? '#FEF3C7' : '#92400E', fontFamily: FONT_BOLD, fontSize: 11 }}>
                    Manual Hold
                  </Text>
                </View>
              </View>
              <Text allowFontScaling={false} style={[styles.cashPrepaidDesc, { color: isDark ? '#FDE68A' : '#78350F', marginBottom: 0 }]}>
                {creditStatus.holdReason || 'Your account has been placed on manual hold by Accounts Desk.'}
              </Text>
            </Surface>
          );
        }
        return (
          <Surface
            elevation={1}
            style={[
              styles.creditCard,
              {
                backgroundColor: isDark ? colors.dangerBg : '#FEF2F2',
                borderColor: isDark ? 'rgba(248,113,113,0.45)' : '#FECACA',
                borderWidth: 1,
              },
            ]}
          >
            <View style={styles.creditTopRow}>
              <View style={{ flex: 1 }}>
                <Text allowFontScaling={false} style={[styles.creditLabel, { color: isDark ? '#FCA5A5' : '#991B1B' }]}>
                  Billing Hold / Overdue
                </Text>
                <Text allowFontScaling={false} style={[styles.creditVal, { color: isDark ? '#F87171' : '#DC2626' }]}>
                  {creditStatus.overdueAmount > 0
                    ? `Overdue: ${formatCurrency(creditStatus.overdueAmount, language)}`
                    : `Outstanding: ${formatCurrency(creditStatus.outstanding, language)}`}
                </Text>
              </View>
              <View
                style={{
                  backgroundColor: isDark ? 'rgba(239,68,68,0.24)' : '#FEE2E2',
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                  borderRadius: 999,
                  alignSelf: 'flex-start',
                }}
              >
                <Text allowFontScaling={false} style={{ color: isDark ? '#FEE2E2' : '#B91C1C', fontFamily: FONT_BOLD, fontSize: 11 }}>
                  {creditStatus.overdueCount > 0 ? `${creditStatus.overdueCount} Overdue` : 'On Hold'}
                </Text>
              </View>
            </View>
            <Text allowFontScaling={false} style={[styles.cashPrepaidDesc, { color: isDark ? '#FECACA' : '#7F1D1D', marginBottom: 12 }]}>
              {creditStatus.holdReason || 'Clear overdue invoices on Ledger to unlock credit ordering.'}
            </Text>
            <TouchableOpacity
              onPress={() => {
                triggerLightHaptic();
                router.push({ pathname: '/(tabs)/ledger', params: { segment: 'ledger' } });
              }}
              style={[styles.whatsappBtn, { backgroundColor: '#DC2626' }]}
            >
              <Text allowFontScaling={false} style={styles.whatsappText}>
                Clear Overdue
              </Text>
            </TouchableOpacity>
          </Surface>
        );
      }

      if (creditStatus.mode === 'LIMIT_REACHED') {
        return (
          <Surface
            elevation={1}
            style={[
              styles.creditCard,
              {
                backgroundColor: isDark ? colors.amberBg : '#FFFBEB',
                borderColor: isDark ? 'rgba(245,158,11,0.45)' : '#FDE68A',
                borderWidth: 1,
              },
            ]}
          >
            <View style={styles.creditTopRow}>
              <View>
                <Text allowFontScaling={false} style={[styles.creditLabel, { color: isDark ? '#FCD34D' : '#92400E' }]}>
                  Credit Limit ({creditStatus.creditDays}-Day)
                </Text>
                <Text allowFontScaling={false} style={[styles.creditVal, { color: isDark ? '#FBBF24' : '#B45309' }]}>
                  {formatCurrency(creditStatus.creditLimit, language)}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text allowFontScaling={false} style={[styles.creditLabel, { color: isDark ? '#FCD34D' : '#92400E' }]}>
                  Status
                </Text>
                <Text allowFontScaling={false} style={[styles.creditVal, { color: isDark ? '#F87171' : '#DC2626', fontSize: 13 }]}>
                  Limit Reached (100% Used)
                </Text>
              </View>
            </View>
            <CreditLimitBar
              creditLimit={creditStatus.creditLimit}
              usedAmount={creditStatus.outstanding}
              isDark={isDark}
              trackColor={isDark ? 'rgba(245,158,11,0.25)' : '#FDE68A'}
              textMutedColor={isDark ? '#FDE68A' : '#92400E'}
            />
            <TouchableOpacity
              onPress={() => {
                triggerLightHaptic();
                router.push({ pathname: '/(tabs)/ledger', params: { segment: 'ledger' } });
              }}
              style={[styles.whatsappBtn, { backgroundColor: '#B45309', marginTop: 12 }]}
            >
              <Text allowFontScaling={false} style={styles.whatsappText}>
                Pay to Unlock
              </Text>
            </TouchableOpacity>
          </Surface>
        );
      }

      if (creditStatus.mode === 'ACTIVE') {
        return (
          <Surface elevation={1} style={[styles.creditCard, { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }]}>
            <View style={[styles.creditTopRow, { gap: 8, alignItems: 'flex-start' }]}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text allowFontScaling={false} numberOfLines={1} style={[styles.creditLabel, { color: colors.textMuted }]}>
                  Credit Limit ({creditStatus.creditDays}-Day)
                </Text>
                <Text
                  allowFontScaling={false}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                  style={[styles.creditVal, { color: isDark ? '#2DD4BF' : '#0F766E' }]}
                >
                  {formatCurrency(creditStatus.creditLimit, language)}
                </Text>
              </View>
              <View style={{ flex: 1, minWidth: 0, alignItems: 'center' }}>
                <Text allowFontScaling={false} numberOfLines={1} style={[styles.creditLabel, { color: colors.textMuted }]}>
                  Available Credit
                </Text>
                <Text
                  allowFontScaling={false}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.75}
                  style={[styles.creditVal, { color: '#059669' }]}
                >
                  {formatCurrency(creditStatus.availableCredit, language)}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end', flexShrink: 0 }}>
                <Text allowFontScaling={false} numberOfLines={1} style={[styles.creditLabel, { color: colors.textMuted }]}>
                  Status
                </Text>
                <View style={{ backgroundColor: isDark ? 'rgba(5,150,105,0.2)' : '#DCFCE7', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, marginTop: 2 }}>
                  <Text allowFontScaling={false} style={{ color: '#059669', fontFamily: FONT_BOLD, fontSize: 11 }}>
                    {t('mobile.profile.active', 'Active')}
                  </Text>
                </View>
              </View>
            </View>
            <CreditLimitBar
              creditLimit={creditStatus.creditLimit}
              usedAmount={creditStatus.outstanding}
              isDark={isDark}
              trackColor={isDark ? '#1E3148' : '#E2E8F0'}
              textMutedColor={colors.textMuted}
            />
          </Surface>
        );
      }

      if (creditStatus.mode === 'PREPAID_WITH_DUES') {
        return (
          <Surface
            elevation={1}
            style={[
              styles.cashPrepaidCard,
              {
                backgroundColor: isDark ? colors.amberBg : '#FFFBEB',
                borderColor: isDark ? 'rgba(245,158,11,0.4)' : '#FDE68A',
                borderWidth: 1,
              },
            ]}
          >
            <View style={styles.cashPrepaidHeader}>
              <Text allowFontScaling={false} style={[styles.cashPrepaidTitle, { color: isDark ? '#FCD34D' : '#92400E' }]}>
                Prepaid Account • Pending Dues: {formatCurrency(creditStatus.outstanding, language)}
              </Text>
            </View>
            <View style={styles.cashPrepaidBody}>
              <Text allowFontScaling={false} style={[styles.cashPrepaidDesc, { color: isDark ? '#FDE68A' : '#78350F' }]}>
                No active credit line. Clear your pending balance on the Ledger tab.
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => {
                triggerLightHaptic();
                router.push({ pathname: '/(tabs)/ledger', params: { segment: 'ledger' } });
              }}
              style={[styles.whatsappBtn, { backgroundColor: '#B45309' }]}
            >
              <Text allowFontScaling={false} style={styles.whatsappText}>
                Pay Dues
              </Text>
            </TouchableOpacity>
          </Surface>
        );
      }

      // PREPAID
      return (
        <Surface elevation={1} style={[styles.cashPrepaidCard, { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1 }]}>
          <View style={styles.cashPrepaidHeader}>
            <Text allowFontScaling={false} style={[styles.cashPrepaidTitle, { color: colors.text }]}>
              Cash / UPI Prepaid Mode
            </Text>
          </View>
          <View style={styles.cashPrepaidBody}>
            <Text allowFontScaling={false} style={[styles.cashPrepaidDesc, { color: colors.textMuted }]}>
              No active credit line. Orders will be Cash / UPI Prepaid.
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => {
              triggerLightHaptic();
              const waUrl = 'https://wa.me/919909923130?text=I%27d%20like%20to%20request%20a%20credit%20line';
              Linking.openURL(waUrl).catch(() =>
                Toast.show({ type: 'error', text1: 'WhatsApp', text2: 'Could not open WhatsApp.', visibilityTime: 2500 })
              );
            }}
          >
            <View style={[styles.whatsappBtn, { backgroundColor: colors.btnPrimary }]}>
              <Share2 color="#FFFFFF" size={16} />
              <Text allowFontScaling={false} style={styles.whatsappText}>
                Request Credit Line on WhatsApp
              </Text>
            </View>
          </TouchableOpacity>
        </Surface>
      );
    };

    // --- MAIN PROFILE SCROLL ---
    return (
      <KeyboardAvoidingView
        style={[styles.screen, { backgroundColor: colors.background }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* ===== HERO HEADER ===== */}
        {heroHeader}

        <ScrollView
          contentContainerStyle={[
            styles.scrollBody,
            { paddingBottom: getTabDockTotalHeight(insets.bottom) + 16 },
          ]}
          showsVerticalScrollIndicator={false}
        >
          {/* ===== CARD 1: Smart Credit / Prepaid Card ===== */}
          {renderCreditCard()}

          {/* ===== CARD 2: KYC Numbers & Documents (2x2 GRID) ===== */}
          <Surface
            elevation={1}
            style={[
              styles.card,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                borderWidth: 1,
                paddingTop: 18,
                paddingBottom: 16,
              },
            ]}
          > 
            <Text allowFontScaling={false} style={[styles.sectionTitle, { color: colors.text }]}>
              {t('mobile.profile.kycNumbersDocs', 'KYC Numbers & Documents')}
            </Text>

            <View style={styles.kycGrid}>
              {kycDocsList.map((doc, idx) => {
                const resolved = resolveMediaUrl(doc.url);
                const hasDoc = Boolean(resolved);
                const status = hasDoc ? (isApproved ? 'Verified' : 'Uploaded') : 'Not uploaded';
                const statusColor = hasDoc ? '#059669' : colors.textMuted;
                const statusBg = hasDoc ? 'rgba(5,150,105,0.14)' : 'rgba(100,116,139,0.08)';

                return (
                  <View
                    key={doc.key}
                    style={[
                      styles.kycGridItem,
                      { backgroundColor: statusBg, borderColor: isDark ? colors.border : '#CBD5E1' },
                    ]}
                  >
                    <View style={styles.kycItemContent}>
                      <Text allowFontScaling={false} style={[styles.kycItemLabel, { color: colors.textMuted }]}>
                        {doc.label}
                      </Text>
                      <Text allowFontScaling={false} style={[styles.kycItemValue, { color: colors.text }]} numberOfLines={1}>
                        {(user as unknown as Record<string, string | undefined>)[doc.numKey] || 'N/A'}
                      </Text>
                      <Text allowFontScaling={false} style={[styles.kycItemStatus, { color: statusColor }]}>
                        {status}
                      </Text>
                    </View>
                    {hasDoc && (
                      <TouchableOpacity
                        onPress={() => {
                          triggerLightHaptic();
                          setPreviewDoc({ label: doc.label, url: resolved });
                        }}
                        style={styles.viewDocBtn}
                      >
                        <Eye color="#059669" size={14} />
                        <Text allowFontScaling={false} style={[styles.viewDocText, { color: '#059669' }]}>
                          View
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                );
              })}
            </View>
          </Surface>

          {/* ===== CARD 3: ACCOUNT ACTIONS (GROUPED) ===== */}
          <Surface
            elevation={1}
            style={[
              styles.card,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                borderWidth: 1,
                paddingTop: 18,
                paddingBottom: 12,
              },
            ]}
          > 
            <Text allowFontScaling={false} style={[styles.sectionTitle, { color: colors.text }]}>
              {t('mobile.profile.accountActions', 'Account Actions')}
            </Text>

            <View style={styles.actionGroup}>
              {/* Edit Profile */}
              <TouchableOpacity
                onPress={openEditProfileModal}
                style={[styles.actionRowBtn, { borderColor: colors.border }]}
              >
                <View style={styles.prefLeft}>
                  <Pencil color={colors.teal} size={18} />
                  <Text allowFontScaling={false} style={[styles.prefText, { color: colors.text }]}>
                    {t('mobile.profile.editProfile', 'Edit Profile Details')}
                  </Text>
                </View>
                <Text allowFontScaling={false} style={[styles.prefAction, { color: colors.teal }]}>
                  {t('mobile.profile.edit', 'Edit')}
                </Text>
              </TouchableOpacity>

              {/* Change Password */}
              <TouchableOpacity
                onPress={() => {
                  triggerLightHaptic();
                  setPwdNew('');
                  setPwdConfirm('');
                  setChangePwdErrors({});
                  setPasswordModalVisible(true);
                }}
                style={[styles.actionRowBtn, { borderColor: colors.border }]}
              >
                <View style={styles.prefLeft}>
                  <KeyRound color="#F59E0B" size={18} />
                  <Text allowFontScaling={false} style={[styles.prefText, { color: colors.text }]}>
                    {t('mobile.profile.changePassword', 'Change Password')}
                  </Text>
                </View>
                <Text allowFontScaling={false} style={[styles.prefAction, { color: '#F59E0B' }]}>
                  {t('mobile.profile.update', 'Update')}
                </Text>
              </TouchableOpacity>

              {/* Fingerprint / Face ID Login Row (always visible right below Change Password) */}
              <View style={[styles.actionRowBtn, { borderColor: colors.border }]}>
                <View style={styles.prefLeft}>
                  <Fingerprint color={isDark ? '#E2E8F0' : '#07223B'} size={18} />
                  <Text allowFontScaling={false} style={[styles.prefText, { color: colors.text }]}>
                    {bioStatus.label === 'Face ID' ? 'Face ID Login' : 'Fingerprint / Face ID Login'}
                  </Text>
                </View>
                {bioStatus.hasHardware && bioStatus.isEnrolled ? (
                  <Switch
                    value={bioEnabled}
                    onValueChange={handleToggleBiometric}
                    trackColor={{ false: isDark ? '#334155' : '#CBD5E1', true: isDark ? '#0D9488' : '#07223B' }}
                    thumbColor="#FFFFFF"
                  />
                ) : bioStatus.hasHardware && !bioStatus.isEnrolled ? (
                  <TouchableOpacity
                    onPress={() => {
                      triggerLightHaptic();
                      Toast.show({
                        type: 'info',
                        text1: `Set Up ${bioStatus.label} Lock`,
                        text2:
                          Platform.OS === 'ios'
                            ? `Enroll ${bioStatus.label} in Settings → Face ID & Passcode.`
                            : 'Enroll Fingerprint or Face Lock in Android Settings → Security.',
                        visibilityTime: 3500,
                      });
                    }}
                    style={{
                      paddingHorizontal: 9,
                      paddingVertical: 4,
                      borderRadius: 999,
                      backgroundColor: isDark ? colors.amberBg : '#FEF3C7',
                      borderWidth: 1,
                      borderColor: isDark ? 'rgba(245,158,11,0.45)' : '#FDE68A',
                    }}
                  >
                    <Text allowFontScaling={false} style={{ fontFamily: FONT_BOLD, fontSize: 10.5, color: isDark ? '#FCD34D' : '#92400E', includeFontPadding: false }}>
                      Set up in Phone Settings
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    disabled={!bioStatus.error}
                    onPress={() => {
                      if (bioStatus.error) {
                        Toast.show({ type: 'info', text1: 'Biometric Status', text2: bioStatus.error, visibilityTime: 3000 });
                      }
                    }}
                  >
                    <Text allowFontScaling={false} style={{ fontFamily: FONT_SEMIBOLD, fontSize: 11, color: '#94A3B8', includeFontPadding: false }}>
                      Not available on device
                    </Text>
                  </TouchableOpacity>
                )}
              </View>

              {/* Language */}
              <TouchableOpacity
                onPress={() => {
                  triggerLightHaptic();
                  const codes: SupportedLanguage[] = ['en', 'gu', 'hi'];
                  const currentIndex = codes.indexOf(language);
                  const nextIndex = (currentIndex + 1) % codes.length;
                  setLanguage(codes[nextIndex]);
                }}
                style={[styles.actionRowBtn, { borderColor: colors.border }]}
              >
                <View style={styles.prefLeft}>
                  <Globe color={colors.teal} size={18} />
                  <Text allowFontScaling={false} style={[styles.prefText, { color: colors.text }]}>
                    {t('mobile.profile.language', 'Language')}
                  </Text>
                </View>
                <Text allowFontScaling={false} style={[styles.prefAction, { color: colors.teal }]}>
                  {language}
                </Text>
              </TouchableOpacity>

              {/* WhatsApp Support */}
              <TouchableOpacity
                onPress={() => {
                  triggerLightHaptic();
                  const waUrl = 'https://wa.me/919909923130?text=Hi%20team%2C%20I%20need%20support%20with%20my%20chemist%20account';
                  Linking.openURL(waUrl).catch(() =>
                    Toast.show({ type: 'error', text1: 'WhatsApp', text2: 'Could not open WhatsApp.', visibilityTime: 2500 })
                  );
                }}
                style={[styles.actionRowBtn, { borderColor: colors.border }]}
              >
                <View style={styles.prefLeft}>
                  <MessageSquare color={isDark ? '#38BDF8' : '#075985'} size={18} />
                  <Text allowFontScaling={false} style={[styles.prefText, { color: isDark ? '#38BDF8' : '#075985' }]}>
                    {t('mobile.profile.whatsappSupport', 'WhatsApp Support')}
                  </Text>
                </View>
                <Text allowFontScaling={false} style={[styles.prefAction, { color: isDark ? '#38BDF8' : '#075985' }]}>
                  Chat
                </Text>
              </TouchableOpacity>

              {/* About Niyansh Pharma */}
              <TouchableOpacity
                onPress={() => {
                  triggerLightHaptic();
                  router.push('/about');
                }}
                style={[styles.actionRowBtn, { borderColor: colors.border }]}
              >
                <View style={styles.prefLeft}>
                  <Info color={colors.teal} size={18} />
                  <Text allowFontScaling={false} style={[styles.prefText, { color: colors.text }]}>
                    {t('mobile.profile.aboutUs', 'About Niyansh Pharma')}
                  </Text>
                </View>
                <ChevronRight color={colors.textMuted} size={18} />
              </TouchableOpacity>

              {/* Privacy Policy (In-App Modal) */}
              <TouchableOpacity
                onPress={() => {
                  triggerLightHaptic();
                  setPrivacyModalVisible(true);
                }}
                style={[styles.actionRowBtn, { borderColor: colors.border }]}
              >
                <View style={styles.prefLeft}>
                  <EyeOff color={colors.textMuted} size={18} />
                  <Text allowFontScaling={false} style={[styles.prefText, { color: colors.textMuted }]}>
                    {t('mobile.profile.privacyPolicy', 'Privacy Policy')}
                  </Text>
                </View>
                <Text allowFontScaling={false} style={[styles.prefAction, { color: colors.textMuted }]}>
                  {t('mobile.profile.view', 'View')}
                </Text>
              </TouchableOpacity>

              {/* Log Out */}
              <TouchableOpacity
                onPress={() => {
                  triggerLightHaptic();
                  showDialog({
                    variant: 'logout',
                    icon: 'logout',
                    title: t('mobile.profile.logoutTitle', 'Log Out?'),
                    message: t('mobile.profile.logoutMsg', 'You will need to sign in again to place orders.'),
                    cancelText: t('mobile.common.cancel', 'Cancel'),
                    confirmText: t('mobile.profile.logout', 'Log Out'),
                    confirmDestructive: true,
                    onConfirm: async () => {
                      showLoader('Signing out', 'Clearing session securely');
                      try {
                        await signOut();
                      } finally {
                        hideLoader();
                      }
                    },
                  });
                }}
                style={[styles.actionRowBtn, { borderColor: colors.border }]}
              >
                <View style={styles.prefLeft}>
                  <LogOut color="#F59E0B" size={18} />
                  <Text allowFontScaling={false} style={[styles.prefText, { color: colors.text }]}>
                    {t('mobile.profile.logout', 'Log Out')}
                  </Text>
                </View>
                <Text allowFontScaling={false} style={[styles.prefAction, { color: '#F59E0B' }]}>
                  Sign Out
                </Text>
              </TouchableOpacity>

              {/* Delete Account */}
              <TouchableOpacity
                onPress={openDeleteModal}
                style={[styles.actionRowBtn, { borderBottomWidth: 0 }]}
              >
                <View style={styles.prefLeft}>
                  <Trash2 color={colors.danger} size={18} />
                  <Text allowFontScaling={false} style={[styles.prefText, { color: colors.danger }]}>
                    {t('mobile.profile.deleteAccount', 'Delete Account')}
                  </Text>
                </View>
                <Text allowFontScaling={false} style={[styles.prefAction, { color: colors.danger }]}>
                  {t('mobile.profile.delete', 'Delete')}
                </Text>
              </TouchableOpacity>
            </View>
          </Surface>

          {/* ===== CARD 4: DOCUMENT PREVIEW MODAL ===== */}
          <Portal>
            <Modal
              visible={Boolean(previewDoc)}
              onDismiss={() => setPreviewDoc(null)}
              contentContainerStyle={[styles.previewModalCard, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <View style={[styles.previewHeader, { borderColor: colors.border }]}>
                <Text allowFontScaling={false} style={[styles.modalTitle, { color: colors.text }]}>
                  {previewDoc?.label || 'Document'}
                </Text>
                <TouchableOpacity onPress={() => setPreviewDoc(null)} style={styles.closeBtn}>
                  <X color={colors.textMuted} size={20} />
                </TouchableOpacity>
              </View>
              {previewDoc?.url && previewDoc.url.toLowerCase().includes('.pdf') ? (
                <View style={styles.pdfPreviewBox}>
                  <FileText color="#059669" size={42} />
                  <Text allowFontScaling={false} style={[styles.modalBody, { color: colors.textMuted, textAlign: 'center' }]}>
                    PDF documents open externally in your device viewer.
                  </Text>
                  <TouchableOpacity
                    onPress={() => Linking.openURL(previewDoc.url)}
                    style={[styles.primaryBtn, { backgroundColor: colors.btnPrimary, paddingHorizontal: 20 }]}
                  >
                    <ExternalLink color="#FFFFFF" size={16} />
                    <Text allowFontScaling={false} style={styles.primaryBtnText}>
                      Open PDF
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : previewDoc?.url ? (
                <Image
                  source={{ uri: previewDoc.url }}
                  style={styles.previewImage}
                  contentFit="contain"
                />
              ) : null}
            </Modal>
          </Portal>

          {/* ===== ADMIN ENTRY (if enabled) ===== */}
          {process.env.EXPO_PUBLIC_ENABLE_ADMIN === 'true' ? (
            <TouchableOpacity
              onPress={() => {
                triggerLightHaptic();
                router.push('/admin');
              }}
              style={styles.adminEntryLink}
            >
              <ShieldCheck color="#647489" size={14} />
              <Text allowFontScaling={false} style={[styles.adminEntryText, { color: '#647489' }]}>
                Admin Console
              </Text>
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            onPress={() => {
              triggerLightHaptic();
              router.push('/about');
            }}
            activeOpacity={0.7}
            accessibilityLabel="Open About Niyansh Pharma"
          >
            <Text allowFontScaling={false} style={[styles.versionFooterText, { color: colors.textMuted }]}>
              Niyansh Pharma • v{appVersion} (Build {appBuildCode})
            </Text>
          </TouchableOpacity>
        </ScrollView>

        {/* ===== FULL-SCREEN SHEET MODALS (Above Tab Bar) ===== */}
        {/* Edit Profile Modal */}
        <RNModal
          visible={editModalVisible}
          transparent
          animationType="fade"
          statusBarTranslucent
          onRequestClose={() => setEditModalVisible(false)}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.rnModalOverlay}
          >
            <View style={[styles.rnModalSheet, { backgroundColor: colors.surface }]}>
              <View style={[styles.modalCardHeader, { borderColor: colors.border }]}>
                <Text allowFontScaling={false} style={[styles.modalCardTitle, { color: colors.text }]}>
                  {t('mobile.profile.editProfile', 'Edit Profile Details')}
                </Text>
                <TouchableOpacity onPress={() => setEditModalVisible(false)} style={styles.modalCloseBtn}>
                  <X color={colors.textMuted} size={22} />
                </TouchableOpacity>
              </View>
              <ScrollView
                style={styles.rnModalScroll}
                contentContainerStyle={styles.modalCardBody}
                keyboardShouldPersistTaps="handled"
              >
                <View>
                  <Text allowFontScaling={false} style={[styles.formLabel, { color: colors.textMedium }]}>
                    {t('mobile.profile.contactName', 'Contact Person Name *')}
                  </Text>
                  <TextInput
                    value={editForm.name}
                    onChangeText={(v) => {
                      setEditForm({ ...editForm, name: v });
                      if (editProfileErrors.name) setEditProfileErrors((prev) => ({ ...prev, name: undefined }));
                    }}
                    style={[
                      styles.formInput,
                      { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text },
                      editProfileErrors.name ? { borderColor: '#DC2626' } : null,
                    ]}
                    placeholder={t('mobile.profile.contactName', 'Contact Person Name')}
                    placeholderTextColor={colors.textMuted}
                  />
                  <FieldError text={editProfileErrors.name} />
                </View>
                <View>
                  <Text allowFontScaling={false} style={[styles.formLabel, { color: colors.textMedium }]}>
                    {t('mobile.profile.mobile', '10-Digit Mobile Number *')}
                  </Text>
                  <TextInput
                    value={editForm.phone}
                    onChangeText={(v) => {
                      setEditForm({ ...editForm, phone: v });
                      if (editProfileErrors.phone) setEditProfileErrors((prev) => ({ ...prev, phone: undefined }));
                    }}
                    style={[
                      styles.formInput,
                      { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text },
                      editProfileErrors.phone ? { borderColor: '#DC2626' } : null,
                    ]}
                    keyboardType="phone-pad"
                    placeholder={t('mobile.profile.mobile', '10-Digit Mobile Number')}
                    placeholderTextColor={colors.textMuted}
                  />
                  <FieldError text={editProfileErrors.phone} />
                </View>
                <Text allowFontScaling={false} style={[styles.formLabel, { color: colors.textMedium }]}>
                  {t('mobile.profile.shopAddress', 'Shop Address')}
                </Text>
                <TextInput
                  value={editForm.address}
                  onChangeText={(v) => setEditForm({ ...editForm, address: v })}
                  style={[styles.formInput, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }]}
                  placeholder={t('mobile.profile.shopAddress', 'Shop/Godown Address')}
                  placeholderTextColor={colors.textMuted}
                />
                <View style={styles.row2}>
                  <View style={{ flex: 1 }}>
                    <Text allowFontScaling={false} style={[styles.formLabel, { color: colors.textMedium }]}>
                      {t('mobile.profile.city', 'City')}
                    </Text>
                    <TextInput
                      value={editForm.city}
                      onChangeText={(v) => setEditForm({ ...editForm, city: v })}
                      style={[styles.formInput, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }]}
                      placeholder={t('mobile.profile.city', 'City')}
                      placeholderTextColor={colors.textMuted}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text allowFontScaling={false} style={[styles.formLabel, { color: colors.textMedium }]}>
                      {t('mobile.profile.pincode', 'Pincode')}
                    </Text>
                    <TextInput
                      value={editForm.pincode}
                      onChangeText={(v) => setEditForm({ ...editForm, pincode: v })}
                      style={[styles.formInput, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }]}
                      keyboardType="numeric"
                      placeholder={t('mobile.profile.pincode', 'Pincode')}
                      placeholderTextColor={colors.textMuted}
                    />
                  </View>
                </View>
              </ScrollView>
              <View style={[styles.rnModalFooter, { backgroundColor: colors.surface, borderTopColor: colors.border, paddingBottom: Math.max(insets.bottom, 12) + 12 }]}>
                <TouchableOpacity
                  onPress={() => setEditModalVisible(false)}
                  style={[styles.secondaryBtn, { flex: 1, borderColor: colors.border, backgroundColor: colors.card }]}
                >
                  <Text allowFontScaling={false} style={[styles.secondaryBtnText, { color: colors.textMedium }]}>
                    {t('mobile.common.cancel', 'Cancel')}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  disabled={savingProfile}
                  onPress={handleSaveProfile}
                  style={[styles.primaryBtn, { flex: 1, backgroundColor: colors.btnPrimary }]}
                >
                  {savingProfile ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text allowFontScaling={false} style={styles.primaryBtnText}>
                      {t('mobile.common.save', 'Save Changes')}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </RNModal>

        {/* Change Password Modal */}
        <RNModal
          visible={passwordModalVisible}
          transparent
          animationType="fade"
          statusBarTranslucent
          onRequestClose={() => setPasswordModalVisible(false)}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.rnModalOverlay}
          >
            <View style={[styles.rnModalSheet, { backgroundColor: colors.surface }]}>
              <View style={[styles.modalCardHeader, { borderColor: colors.border }]}>
                <Text allowFontScaling={false} style={[styles.modalCardTitle, { color: colors.text }]}>
                  {t('mobile.profile.changePassword', 'Change Password')}
                </Text>
                <TouchableOpacity onPress={() => setPasswordModalVisible(false)} style={styles.modalCloseBtn}>
                  <X color={colors.textMuted} size={22} />
                </TouchableOpacity>
              </View>
              <ScrollView
                style={styles.rnModalScroll}
                contentContainerStyle={styles.modalCardBody}
                keyboardShouldPersistTaps="handled"
              >
                <View>
                  <Text allowFontScaling={false} style={[styles.formLabel, { color: colors.textMedium }]}>
                    {`${t('mobile.profile.newPassword', 'New Password')} *`}
                  </Text>
                  <View style={{ position: 'relative', justifyContent: 'center' }}>
                    <TextInput
                      value={pwdNew}
                      onChangeText={(v) => {
                        setPwdNew(v);
                        if (changePwdErrors.newPwd || changePwdErrors.confirmPwd) {
                          setChangePwdErrors((prev) => ({
                            ...prev,
                            newPwd: undefined,
                            confirmPwd: v === pwdConfirm ? undefined : prev.confirmPwd,
                          }));
                        }
                      }}
                      style={[
                        styles.formInput,
                        {
                          backgroundColor: colors.surfaceAlt,
                          borderColor: changePwdErrors.newPwd
                            ? '#DC2626'
                            : changePwdCheck.valid
                              ? validBorderColor
                              : colors.border,
                          color: colors.text,
                          paddingRight: changePwdCheck.valid ? 68 : 44,
                        },
                      ]}
                      secureTextEntry={!showChangePassword}
                      textContentType="newPassword"
                      autoComplete="new-password"
                      autoCapitalize="none"
                      autoCorrect={false}
                      passwordRules={IOS_PASSWORD_RULES}
                      placeholder="Strong password (min 8 chars)"
                      placeholderTextColor={colors.textMuted}
                    />
                    <View style={{ position: 'absolute', right: 12, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      {changePwdCheck.valid ? (
                        <CheckCircle2 color={validIconColor} size={17} />
                      ) : null}
                      <TouchableOpacity
                        hitSlop={8}
                        onPress={() => {
                          triggerSelectionHaptic();
                          setShowChangePassword((s) => !s);
                        }}
                        style={{ padding: 2 }}
                      >
                        {showChangePassword ? <EyeOff color={colors.textMedium} size={18} /> : <Eye color={colors.textMedium} size={18} />}
                      </TouchableOpacity>
                    </View>
                  </View>
                  <PasswordChecklist password={pwdNew} />
                  <FieldError text={changePwdErrors.newPwd} />
                </View>
                <View>
                  <Text allowFontScaling={false} style={[styles.formLabel, { color: colors.textMedium }]}>
                    {t('mobile.profile.confirmPassword', 'Confirm New Password *')}
                  </Text>
                  <View style={{ position: 'relative', justifyContent: 'center' }}>
                    <TextInput
                      value={pwdConfirm}
                      onChangeText={(v) => {
                        setPwdConfirm(v);
                        if (changePwdErrors.confirmPwd) setChangePwdErrors((prev) => ({ ...prev, confirmPwd: undefined }));
                      }}
                      style={[
                        styles.formInput,
                        {
                          backgroundColor: colors.surfaceAlt,
                          borderColor: changePwdErrors.confirmPwd
                            ? '#DC2626'
                            : pwdConfirm.length > 0 && pwdNew === pwdConfirm
                              ? validBorderColor
                              : colors.border,
                          color: colors.text,
                          paddingRight: pwdConfirm.length > 0 && pwdNew === pwdConfirm ? 68 : 44,
                        },
                      ]}
                      secureTextEntry={!showChangeConfirmPassword}
                      textContentType="newPassword"
                      autoComplete="new-password"
                      autoCapitalize="none"
                      autoCorrect={false}
                      passwordRules={IOS_PASSWORD_RULES}
                      placeholder={t('mobile.profile.confirmPassword', 'Confirm New Password')}
                      placeholderTextColor={colors.textMuted}
                    />
                    <View style={{ position: 'absolute', right: 12, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      {pwdConfirm.length > 0 && pwdNew === pwdConfirm ? (
                        <CheckCircle2 color={validIconColor} size={17} />
                      ) : null}
                      <TouchableOpacity
                        hitSlop={8}
                        onPress={() => {
                          triggerSelectionHaptic();
                          setShowChangeConfirmPassword((s) => !s);
                        }}
                        style={{ padding: 2 }}
                      >
                        {showChangeConfirmPassword ? <EyeOff color={colors.textMedium} size={18} /> : <Eye color={colors.textMedium} size={18} />}
                      </TouchableOpacity>
                    </View>
                  </View>
                  <FieldError text={changePwdErrors.confirmPwd} />
                </View>
              </ScrollView>
              <View style={[styles.rnModalFooter, { backgroundColor: colors.surface, borderTopColor: colors.border, paddingBottom: Math.max(insets.bottom, 12) + 12 }]}>
                <TouchableOpacity
                  onPress={() => setPasswordModalVisible(false)}
                  style={[styles.secondaryBtn, { flex: 1, borderColor: colors.border, backgroundColor: colors.card }]}
                >
                  <Text allowFontScaling={false} style={[styles.secondaryBtnText, { color: colors.textMedium }]}>
                    {t('mobile.common.cancel', 'Cancel')}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  disabled={savingPassword || !isChangePwdReady}
                  onPress={handleChangePassword}
                  style={[
                    styles.primaryBtn,
                    {
                      flex: 1,
                      backgroundColor: colors.btnPrimary,
                      opacity: savingPassword || !isChangePwdReady ? 0.55 : 1,
                    },
                  ]}
                >
                  {savingPassword ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text allowFontScaling={false} style={styles.primaryBtnText}>
                      {t('mobile.profile.update', 'Update Password')}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </RNModal>

        {/* In-App Privacy Policy Modal */}
        <RNModal
          visible={privacyModalVisible}
          transparent
          animationType="fade"
          statusBarTranslucent
          onRequestClose={() => setPrivacyModalVisible(false)}
        >
          <View style={styles.rnModalOverlay}>
            <View style={[styles.rnModalSheet, { maxHeight: '88%', backgroundColor: colors.surface }]}>
              <View style={[styles.modalCardHeader, { borderColor: colors.border }]}>
                <Text allowFontScaling={false} style={[styles.modalCardTitle, { color: colors.text }]}>
                  Niyansh Pharma Privacy Policy
                </Text>
                <TouchableOpacity onPress={() => setPrivacyModalVisible(false)} style={styles.modalCloseBtn}>
                  <X color={colors.textMuted} size={22} />
                </TouchableOpacity>
              </View>
              <ScrollView style={styles.rnModalScroll} contentContainerStyle={styles.modalCardBody}>
                <Text allowFontScaling={false} style={[styles.policySectionTitle, { color: isDark ? colors.teal : '#07223B' }]}>1. Information We Collect</Text>
                <Text allowFontScaling={false} style={[styles.modalBody, { color: colors.textMedium }]}>
                  To verify B2B pharmacy accounts and fulfill wholesale medicine orders, Niyansh Pharma collects: Contact Name, Registered 10-digit Mobile Number, Email Address, Pharmacy/Store Name, PAN, GSTIN, Drug License Numbers &amp; Documents (Form 20 / Form 21), and Delivery Address / GPS Location Pin.
                </Text>

                <Text allowFontScaling={false} style={[styles.policySectionTitle, { color: isDark ? colors.teal : '#07223B' }]}>2. Purpose of Data Use</Text>
                <Text allowFontScaling={false} style={[styles.modalBody, { color: colors.textMedium }]}>
                  Your data is used strictly for KYC compliance under Indian Drugs &amp; Cosmetics regulations, GST invoicing, dispatch &amp; transport tracking, credit ledger settlement, and order support. We never sell or rent your personal or business data to third parties.
                </Text>

                <Text allowFontScaling={false} style={[styles.policySectionTitle, { color: isDark ? colors.teal : '#07223B' }]}>3. Data Security &amp; Retention</Text>
                <Text allowFontScaling={false} style={[styles.modalBody, { color: colors.textMedium }]}>
                  Authentication tokens are stored in encrypted device storage (`SecureStore`), and all API traffic uses HTTPS/TLS. Profile and KYC records are retained while your account is active; GST tax invoices and ledger audit records are retained as mandated by Indian tax law.
                </Text>

                <Text allowFontScaling={false} style={[styles.policySectionTitle, { color: isDark ? colors.teal : '#07223B' }]}>4. How to Delete Your Account In-App</Text>
                <Text allowFontScaling={false} style={[styles.modalBody, { color: colors.textMedium }]}>
                  Open the Profile tab &rarr; Account Actions &rarr; tap &quot;Delete Account&quot; &rarr; complete the 3-step verification (type DELETE, enter your registered 10-digit mobile number, and enter the 4-digit human verification code) &rarr; tap &quot;Permanently Delete Account&quot;.
                </Text>

                <Text allowFontScaling={false} style={[styles.policySectionTitle, { color: isDark ? colors.teal : '#07223B' }]}>5. Grievance &amp; Support Contact</Text>
                <Text allowFontScaling={false} style={[styles.modalBody, { color: colors.textMedium }]}>
                  Niyansh Pharma Wholesale Distribution, Rajkot, Gujarat{'\n'}
                  Phone / WhatsApp: +91 99099 23130{'\n'}
                  Email: info@niyanshpharma.com
                </Text>
              </ScrollView>
              <View style={[styles.rnModalFooter, { backgroundColor: colors.surface, borderTopColor: colors.border, paddingBottom: Math.max(insets.bottom, 12) + 12 }]}>
                <TouchableOpacity
                  onPress={() => setPrivacyModalVisible(false)}
                  style={[styles.primaryBtn, { flex: 1, backgroundColor: colors.btnPrimary }]}
                >
                  <Text allowFontScaling={false} style={styles.primaryBtnText}>Close</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </RNModal>

        {/* 3-Step Anti-Bot Delete Account Modal */}
        <RNModal
          visible={deleteModalVisible}
          transparent
          animationType="fade"
          statusBarTranslucent
          onRequestClose={() => setDeleteModalVisible(false)}
        >
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.rnModalOverlay}
          >
            <View style={[styles.rnModalSheet, { maxHeight: '90%', backgroundColor: colors.surface }]}>
              <View style={[styles.modalCardHeader, { borderColor: colors.border }]}>
                <Text allowFontScaling={false} style={[styles.modalCardTitle, { color: '#DC2626' }]}>
                  Permanently Delete Account
                </Text>
                <TouchableOpacity onPress={() => setDeleteModalVisible(false)} style={styles.modalCloseBtn}>
                  <X color={colors.textMuted} size={22} />
                </TouchableOpacity>
              </View>
              <ScrollView
                style={styles.rnModalScroll}
                contentContainerStyle={styles.modalCardBody}
                keyboardShouldPersistTaps="handled"
              >
                <View
                  style={{
                    backgroundColor: isDark ? colors.dangerBg : '#FEF2F2',
                    borderColor: isDark ? 'rgba(248,113,113,0.4)' : '#FECACA',
                    borderWidth: 1,
                    borderRadius: 12,
                    padding: 12,
                    gap: 6,
                  }}
                >
                  <Text allowFontScaling={false} style={{ fontFamily: FONT_BOLD, fontSize: 12.5, color: isDark ? '#FCA5A5' : '#991B1B' }}>
                    Step 1: What happens when you delete
                  </Text>
                  <Text allowFontScaling={false} style={{ fontFamily: FONT_REGULAR, fontSize: 12, lineHeight: 17, color: isDark ? '#FECACA' : '#7F1D1D' }}>
                    • Permanently deleted: Your chemist login, saved addresses, cart, and profile preferences.{'\n'}
                    • Legally retained: Past GST tax invoices and financial ledger records required under Indian tax compliance.
                  </Text>
                </View>

                <View>
                  <Text allowFontScaling={false} style={[styles.formLabel, { color: colors.textMedium }]}>
                    Step 2: Type &quot;DELETE&quot; exactly to confirm *
                  </Text>
                  <TextInput
                    value={deleteConfirmText}
                    onChangeText={setDeleteConfirmText}
                    placeholder="Type DELETE"
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="characters"
                    style={[
                      styles.formInput,
                      { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text },
                      deleteConfirmText.length > 0 && deleteConfirmText.trim() !== 'DELETE'
                        ? { borderColor: '#DC2626' }
                        : null,
                    ]}
                  />
                  <FieldError
                    text={
                      deleteConfirmText.length > 0 && deleteConfirmText.trim() !== 'DELETE'
                        ? 'Please type DELETE in uppercase exactly.'
                        : null
                    }
                  />
                </View>

                <View>
                  <Text allowFontScaling={false} style={[styles.formLabel, { color: colors.textMedium }]}>
                    Step 3a: Enter Registered 10-Digit Mobile Number *
                  </Text>
                  <TextInput
                    value={deletePhoneInput}
                    onChangeText={setDeletePhoneInput}
                    placeholder="10-digit mobile number"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="phone-pad"
                    maxLength={13}
                    style={[
                      styles.formInput,
                      { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text },
                      deletePhoneInput.length > 0 && !isDeletePhoneValid
                        ? { borderColor: '#DC2626' }
                        : null,
                    ]}
                  />
                  <FieldError
                    text={
                      deletePhoneInput.length > 0 && !isDeletePhoneValid
                        ? registeredPhoneDigits.length === 10
                          ? 'Entered number does not match your registered mobile number.'
                          : 'Please enter a valid 10-digit mobile number.'
                        : null
                    }
                  />
                </View>

                <View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                    <Text allowFontScaling={false} style={[styles.formLabel, { marginBottom: 0, color: colors.textMedium }]}>
                      Step 3b: Human Verification Code *
                    </Text>
                    <View style={{ backgroundColor: colors.btnPrimaryBlue, paddingHorizontal: 10, paddingVertical: 3, borderRadius: 6 }}>
                      <Text allowFontScaling={false} style={{ color: '#FFFFFF', fontFamily: FONT_BOLD, fontSize: 13, letterSpacing: 2 }}>
                        Enter code: {deleteHumanChallenge}
                      </Text>
                    </View>
                  </View>
                  <TextInput
                    value={deleteHumanInput}
                    onChangeText={setDeleteHumanInput}
                    placeholder={`Enter ${deleteHumanChallenge}`}
                    placeholderTextColor={colors.textMuted}
                    keyboardType="number-pad"
                    maxLength={4}
                    style={[
                      styles.formInput,
                      { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text },
                      deleteHumanInput.length > 0 && deleteHumanInput.trim() !== deleteHumanChallenge
                        ? { borderColor: '#DC2626' }
                        : null,
                    ]}
                  />
                  <FieldError
                    text={
                      deleteHumanInput.length > 0 && deleteHumanInput.trim() !== deleteHumanChallenge
                        ? `Code does not match ${deleteHumanChallenge}.`
                        : null
                    }
                  />
                </View>
              </ScrollView>

              <View style={[styles.rnModalFooter, { backgroundColor: colors.surface, borderTopColor: colors.border, paddingBottom: Math.max(insets.bottom, 12) + 12 }]}>
                <TouchableOpacity
                  onPress={() => setDeleteModalVisible(false)}
                  style={[styles.secondaryBtn, { flex: 1, borderColor: colors.border, backgroundColor: colors.card }]}
                >
                  <Text allowFontScaling={false} style={[styles.secondaryBtnText, { color: colors.textMedium }]}>
                    Cancel
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  disabled={!isDeleteReady || deletingAccount}
                  onPress={executeSecureDeleteAccount}
                  style={[
                    styles.primaryBtn,
                    {
                      flex: 1.4,
                      backgroundColor: isDeleteReady ? '#DC2626' : colors.border,
                    },
                  ]}
                >
                  {deletingAccount ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text allowFontScaling={false} style={styles.primaryBtnText}>
                      Permanently Delete Account
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </RNModal>

      </KeyboardAvoidingView>
    );
  }

  // --- LOGGED OUT: LOGIN / REGISTER / FORGOT PASSWORD ---
  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: colors.surface }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <AuthHeroShell mode={authMode} hasLoggedInBefore={hasLoggedInBefore}>
      <ScrollView
        ref={authScrollRef}
        keyboardDismissMode="interactive"
        contentContainerStyle={{
          flexGrow: keyboardHeight > 0 ? 0 : 1,
          justifyContent: keyboardHeight > 0 ? 'flex-start' : 'space-between',
          paddingTop: 0,
          paddingBottom:
            Platform.OS === 'ios'
              ? keyboardHeight > 0
                ? 24
                : Math.max(insets.bottom, 24)
              : keyboardHeight > 0
                ? keyboardHeight + 24
                : Math.max(insets.bottom, 24),
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View>
        {authMode === 'pending-approval' ? (
          <View
            style={{
              marginHorizontal: 16,
              marginTop: 18,
              borderRadius: 18,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.card,
              paddingHorizontal: 20,
              paddingVertical: 24,
              alignItems: 'center',
              gap: 14,
              shadowColor: '#0F172A',
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: isDark ? 0.25 : 0.06,
              shadowRadius: 12,
              elevation: 2,
            }}
          >
            {/* Centered Icon Badge */}
            <View
              style={{
                width: 64,
                height: 64,
                borderRadius: 32,
                backgroundColor: isDark ? colors.amberBg : '#FEF3C7',
                borderWidth: 1,
                borderColor: isDark ? 'rgba(245,158,11,0.4)' : '#FDE68A',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Clock color={isDark ? '#FBBF24' : '#D97706'} size={30} strokeWidth={2.2} />
            </View>

            {/* Status Pill */}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                paddingHorizontal: 12,
                paddingVertical: 5,
                borderRadius: 999,
                backgroundColor: isDark ? colors.amberBg : '#FFFBEB',
                borderWidth: 1,
                borderColor: isDark ? 'rgba(245,158,11,0.45)' : '#FCD34D',
              }}
            >
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: isDark ? '#FBBF24' : '#D97706' }} />
              <Text
                allowFontScaling={false}
                style={{
                  fontFamily: FONT_BOLD,
                  fontSize: 11.5,
                  color: isDark ? '#FCD34D' : '#92400E',
                  includeFontPadding: false,
                }}
              >
                Verification Pending
              </Text>
            </View>

            {/* Title */}
            <Text
              allowFontScaling={false}
              style={{
                fontFamily: FONT_BOLD,
                fontSize: 19,
                color: colors.text,
                textAlign: 'center',
                includeFontPadding: false,
              }}
            >
              KYC Submitted Successfully
            </Text>

            {/* Personalized High-Contrast Subtitle */}
            <Text
              allowFontScaling={false}
              style={{
                fontFamily: FONT_REGULAR,
                fontSize: 13.5,
                lineHeight: 20,
                color: colors.textMedium,
                textAlign: 'center',
              }}
            >
              {"We've received "}
              <Text style={{ fontFamily: FONT_BOLD, color: colors.text }}>
                {pendingInfo.shopName || pendingInfo.ownerName
                  ? `${pendingInfo.shopName || pendingInfo.ownerName}'s`
                  : 'your'}
              </Text>
              {' Drug Licenses and KYC documents. Confirmation will be sent to '}
              <Text style={{ fontFamily: FONT_BOLD, color: colors.text }}>
                {pendingInfo.email || 'your registered email'}
              </Text>
              {' once approved.'}
            </Text>

            {/* Compact 3-Step Status Timeline */}
            <View
              style={{
                width: '100%',
                borderRadius: 14,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surfaceAlt,
                paddingHorizontal: 14,
                paddingVertical: 14,
                marginTop: 2,
              }}
            >
              {[
                {
                  key: 'submitted',
                  state: 'done' as const,
                  title: 'Documents Submitted',
                  subtitle: 'Received',
                },
                {
                  key: 'verification',
                  state: 'active' as const,
                  title: 'Admin Verification',
                  subtitle: 'Usually within 24 hours',
                },
                {
                  key: 'activated',
                  state: 'upcoming' as const,
                  title: 'Account Activated',
                  subtitle: 'Access wholesale PTR rates',
                },
              ].map((step, idx, arr) => {
                const isLast = idx === arr.length - 1;
                const dotColor =
                  step.state === 'done'
                    ? colors.teal
                    : step.state === 'active'
                      ? isDark ? '#FBBF24' : '#D97706'
                      : colors.border;
                return (
                  <View key={step.key} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
                    <View style={{ alignItems: 'center', width: 22 }}>
                      <View
                        style={{
                          width: 22,
                          height: 22,
                          borderRadius: 11,
                          backgroundColor:
                            step.state === 'done'
                              ? isDark ? '#0D9488' : '#0F766E'
                              : step.state === 'active'
                                ? isDark ? colors.amberBg : '#FEF3C7'
                                : 'transparent',
                          borderWidth: step.state === 'done' ? 0 : 2,
                          borderColor: dotColor,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {step.state === 'done' ? (
                          <CheckCircle2 color="#FFFFFF" size={14} strokeWidth={2.5} />
                        ) : step.state === 'active' ? (
                          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: isDark ? '#FBBF24' : '#D97706' }} />
                        ) : null}
                      </View>
                      {!isLast ? (
                        <View
                          style={{
                            width: 2,
                            height: 24,
                            backgroundColor: step.state === 'done' ? colors.teal : colors.border,
                            marginVertical: 2,
                          }}
                        />
                      ) : null}
                    </View>
                    <View style={{ flex: 1, paddingBottom: isLast ? 0 : 12 }}>
                      <Text
                        allowFontScaling={false}
                        style={{
                          fontFamily: FONT_BOLD,
                          fontSize: 13,
                          color: step.state === 'upcoming' ? colors.textMuted : colors.text,
                          includeFontPadding: false,
                        }}
                      >
                        {step.title}
                      </Text>
                      <Text
                        allowFontScaling={false}
                        style={{
                          fontFamily: FONT_REGULAR,
                          fontSize: 11.5,
                          color: colors.textMuted,
                          marginTop: 2,
                          includeFontPadding: false,
                        }}
                      >
                        {step.subtitle}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>

            {/* Optional Compact Biometric Setup Prompt */}
            {bioAvailable ? (
              bioPendingReady ? (
                <View
                  style={{
                    width: '100%',
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    backgroundColor: isDark ? colors.successBg : '#F0FDF4',
                    borderWidth: 1,
                    borderColor: isDark ? 'rgba(52,211,153,0.4)' : '#86EFAC',
                    paddingVertical: 10,
                    paddingHorizontal: 14,
                    borderRadius: 12,
                  }}
                >
                  <CheckCircle2 color={isDark ? '#34D399' : '#059669'} size={16} />
                  <Text
                    allowFontScaling={false}
                    style={{
                      fontFamily: FONT_BOLD,
                      fontSize: 12.5,
                      color: isDark ? '#A7F3D0' : '#0F766E',
                      includeFontPadding: false,
                    }}
                  >
                    Biometric Login Ready ({bioType})
                  </Text>
                </View>
              ) : (
                <TouchableOpacity
                  onPress={handleSetupBiometricOnPending}
                  activeOpacity={0.82}
                  style={{
                    width: '100%',
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 10,
                    backgroundColor: isDark ? 'rgba(56,189,248,0.12)' : '#F0F6FC',
                    borderWidth: 1,
                    borderColor: isDark ? 'rgba(56,189,248,0.35)' : '#BFDBFE',
                    paddingVertical: 11,
                    paddingHorizontal: 12,
                    borderRadius: 12,
                  }}
                >
                  <View
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 10,
                      backgroundColor: colors.btnPrimary,
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Fingerprint color="#FFFFFF" size={18} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text
                      allowFontScaling={false}
                      style={{
                        fontFamily: FONT_BOLD,
                        fontSize: 12.5,
                        color: colors.text,
                        includeFontPadding: false,
                      }}
                    >
                      Enable {bioType} for Faster Login
                    </Text>
                    <Text
                      allowFontScaling={false}
                      style={{
                        fontFamily: FONT_REGULAR,
                        fontSize: 11,
                        color: colors.textMuted,
                        marginTop: 2,
                        includeFontPadding: false,
                      }}
                    >
                      Tap to verify once — works after approval
                    </Text>
                  </View>
                </TouchableOpacity>
              )
            ) : null}

            {/* Bottom Actions with Generous Spacing */}
            <View style={{ width: '100%', gap: 10, marginTop: 6 }}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => {
                  triggerLightHaptic();
                  setPendingInfo((prev) => ({ ...prev, password: undefined }));
                  setAuthMode('login');
                  setRegStep(1);
                  authScrollRef.current?.scrollTo({ y: 0, animated: false });
                }}
                style={{
                  width: '100%',
                  height: 48,
                  borderRadius: 12,
                  backgroundColor: colors.btnPrimary,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text allowFontScaling={false} style={{ fontFamily: FONT_BOLD, fontSize: 14, color: '#FFFFFF', includeFontPadding: false }}>
                  Back to Login
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.82}
                onPress={() => {
                  triggerLightHaptic();
                  const storeLabel = pendingInfo.shopName || pendingInfo.ownerName || 'my pharmacy';
                  const msg = `Hi Niyansh Pharma, I submitted KYC for ${storeLabel} (${pendingInfo.email || ''}). Could you help with verification status?`;
                  const waUrl = `https://wa.me/919909923130?text=${encodeURIComponent(msg)}`;
                  Linking.openURL(waUrl).catch(() =>
                    Toast.show({ type: 'info', text1: 'Support Desk', text2: 'Call or WhatsApp Niyansh Pharma: +91 99099 23130', visibilityTime: 3500 })
                  );
                }}
                style={{
                  width: '100%',
                  height: 44,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: 'transparent',
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                }}
              >
                <MessageSquare color={colors.teal} size={16} />
                <Text
                  allowFontScaling={false}
                  style={{
                    fontFamily: FONT_SEMIBOLD,
                    fontSize: 13,
                    color: colors.teal,
                    includeFontPadding: false,
                  }}
                >
                  Need help? WhatsApp Support
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : authMode === 'rejected' ? (
          <Surface elevation={1} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, borderWidth: 1, padding: 20, gap: 12, alignItems: 'center' }]}> 
            <View style={[styles.avatarCircle, { backgroundColor: isDark ? colors.dangerBg : '#FEE2E2' }]}>
              <AlertTriangle color="#DC2626" size={28} />
            </View>
            <Text allowFontScaling={false} style={[styles.shopTitle, { color: colors.text }]}>
              Registration Not Approved
            </Text>
            <Text allowFontScaling={false} style={[styles.contactSub, { color: colors.textMedium, textAlign: 'center', lineHeight: 20 }]}>
              {rejectionReason}
            </Text>
            <TouchableOpacity
              onPress={() => {
                setAuthMode('register');
                setRegStep(1);
                setRegStep1Errors({});
                authScrollRef.current?.scrollTo({ y: 0, animated: false });
              }}
              style={[styles.primaryBtn, { backgroundColor: colors.btnPrimary, width: '100%' }]}
            >
              <Text allowFontScaling={false} style={styles.primaryBtnText}>
                Re-Register / Update KYC
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                setAuthMode('login');
                authScrollRef.current?.scrollTo({ y: 0, animated: false });
              }}
            >
              <Text allowFontScaling={false} style={[styles.forgotLink, { color: colors.teal }]}>
                Back to Login
              </Text>
            </TouchableOpacity>
          </Surface>
        ) : (
          <>
            <View style={styles.authModeSwitch}>
              {authMode !== 'forgot' ? (
                <AuthModeSwitch
                  mode={authMode === 'register' ? 'register' : 'login'}
                  isDark={isDark}
                  onSelect={(next) => {
                    triggerSelectionHaptic();
                    setAuthMode(next);
                    setLoginErrors({});
                    setRegStep1Errors({});
                    setForgotErrors({});
                    authScrollRef.current?.scrollTo({ y: 0, animated: false });
                  }}
                />
              ) : (
                <TouchableOpacity
                  onPress={() => {
                    setAuthMode('login');
                    setForgotStep(1);
                    setForgotErrors({});
                    setLoginErrors({});
                    authScrollRef.current?.scrollTo({ y: 0, animated: false });
                  }}
                  style={styles.backLink}
                >
                  <ArrowLeft color={colors.teal} size={16} />
                  <Text allowFontScaling={false} style={[styles.backLinkText, { color: colors.teal }]}>
                    Back to Login
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            <AuthFormTransition modeKey={authMode}>
            {/* LOGIN FORM */}
            {authMode === 'login' && (
              <View style={[styles.formGap, { paddingHorizontal: 24, gap: 14 }]}>
                <View>
                  <View
                    style={[
                      styles.iconPillInputWrap,
                      {
                        backgroundColor: focusedLoginField === 'email' ? (isDark ? colors.elevated : '#FFFFFF') : (isDark ? colors.surfaceAlt : '#F4F7FA'),
                        borderRadius: 14,
                        height: 52,
                        paddingHorizontal: 16,
                        borderWidth: focusedLoginField === 'email' ? 1.5 : 1,
                        borderColor: liveLoginEmailError
                          ? '#DC2626'
                          : isLoginIdValid
                            ? validBorderColor
                            : focusedLoginField === 'email'
                              ? isDark ? colors.teal : '#0A365C'
                              : colors.border,
                      },
                    ]}
                  >
                    <Mail
                      color={focusedLoginField === 'email' ? (isDark ? colors.teal : '#0A365C') : colors.textMedium}
                      size={18}
                    />
                    <TextInput
                      value={loginEmail}
                      onFocus={() => setFocusedLoginField('email')}
                      onBlur={() => {
                        setFocusedLoginField((curr) => (curr === 'email' ? null : curr));
                        setLoginTouched((prev) => (prev.email ? prev : { ...prev, email: true }));
                      }}
                      onChangeText={(v) => {
                        setLoginEmail(v);
                        if (loginErrors.email) setLoginErrors((prev) => ({ ...prev, email: undefined }));
                      }}
                      placeholder={t('mobile.profile.emailPlaceholder', 'Email or 10-digit Mobile')}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      autoComplete="username"
                      textContentType="username"
                      placeholderTextColor={colors.textMuted}
                      style={[styles.iconPillInput, { color: colors.text }]}
                    />
                    {isLoginIdValid ? (
                      <CheckCircle2 color={validIconColor} size={18} />
                    ) : null}
                  </View>
                  <FieldError text={liveLoginEmailError} />
                </View>
                <View>
                  <View
                    style={[
                      styles.iconPillInputWrap,
                      {
                        backgroundColor: focusedLoginField === 'password' ? (isDark ? colors.elevated : '#FFFFFF') : (isDark ? colors.surfaceAlt : '#F4F7FA'),
                        borderRadius: 14,
                        height: 52,
                        paddingHorizontal: 16,
                        borderWidth: focusedLoginField === 'password' ? 1.5 : 1,
                        borderColor: liveLoginPasswordError
                          ? '#DC2626'
                          : isLoginPwdValid
                            ? validBorderColor
                            : focusedLoginField === 'password'
                              ? isDark ? colors.teal : '#0A365C'
                              : colors.border,
                      },
                    ]}
                  >
                    <Lock
                      color={focusedLoginField === 'password' ? (isDark ? colors.teal : '#0A365C') : colors.textMedium}
                      size={18}
                    />
                    <TextInput
                      value={loginPassword}
                      onFocus={() => setFocusedLoginField('password')}
                      onBlur={() => {
                        setFocusedLoginField((curr) => (curr === 'password' ? null : curr));
                        setLoginTouched((prev) => (prev.password ? prev : { ...prev, password: true }));
                      }}
                      onChangeText={(v) => {
                        setLoginPassword(v);
                        if (loginErrors.password) setLoginErrors((prev) => ({ ...prev, password: undefined }));
                      }}
                      placeholder="Password (min 8 chars)"
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      autoComplete="password"
                      textContentType="password"
                      placeholderTextColor={colors.textMuted}
                      style={[styles.iconPillInput, { color: colors.text }]}
                    />
                    {isLoginPwdValid ? (
                      <CheckCircle2 color={validIconColor} size={18} />
                    ) : null}
                    <TouchableOpacity
                      onPress={() => {
                        triggerSelectionHaptic();
                        setShowPassword((s) => !s);
                      }}
                      style={{ padding: 4 }}
                    >
                      {showPassword ? <EyeOff color={colors.textMedium} size={18} /> : <Eye color={colors.textMedium} size={18} />}
                    </TouchableOpacity>
                  </View>
                  <FieldError text={liveLoginPasswordError} />
                </View>

                <TouchableOpacity
                  onPress={() => {
                    triggerSelectionHaptic();
                    setLoginErrors({});
                    setForgotErrors({});
                    setAuthMode('forgot');
                    setForgotStep(1);
                    authScrollRef.current?.scrollTo({ y: 0, animated: false });
                  }}
                  style={{ alignSelf: 'flex-end', marginTop: -2, paddingVertical: 2 }}
                >
                  <Text allowFontScaling={false} style={{ color: isDark ? colors.primary : '#0A365C', fontFamily: FONT_BOLD, fontSize: 12.5 }}>
                    Forgot Password?
                  </Text>
                </TouchableOpacity>

                <AnimatedButton
                  disabled={loading || retryCountdown > 0}
                  onPress={handleLogin}
                  style={[
                    styles.primaryBtn,
                    {
                      height: 52,
                      borderRadius: 14,
                      backgroundColor: retryCountdown > 0 ? colors.border : colors.btnPrimary,
                      marginTop: 2,
                    },
                  ]}
                >
                  {loading ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : retryCountdown > 0 ? (
                    <Text allowFontScaling={false} style={styles.primaryBtnText}>
                      Retry in {retryCountdown}s
                    </Text>
                  ) : (
                    <Text allowFontScaling={false} style={styles.primaryBtnText}>
                      {t('mobile.profile.signIn', 'Sign In')}
                    </Text>
                  )}
                </AnimatedButton>

                <View style={[styles.dividerRow, { marginTop: 6, marginBottom: 2 }]}>
                  <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
                  <Text
                    allowFontScaling={false}
                    style={[
                      styles.dividerText,
                      {
                        color: colors.textMuted,
                        fontSize: 10.5,
                        letterSpacing: 0.7,
                      },
                    ]}
                  >
                    OR CONTINUE WITH
                  </Text>
                  <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
                </View>

                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity
                    disabled={googleLoading || !IS_GOOGLE_CONFIGURED}
                    onPress={() => handleGooglePress('login')}
                    activeOpacity={0.82}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      height: 46,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: colors.border,
                      backgroundColor: colors.card,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: isCompactAuth ? 5 : 6,
                      paddingHorizontal: 8,
                      opacity: IS_GOOGLE_CONFIGURED ? (googleLoading ? 0.7 : 1) : 0.5,
                    }}
                  >
                    {googleLoading ? (
                      <ActivityIndicator size="small" color={colors.teal} />
                    ) : (
                      <GoogleColorLogo size={17} />
                    )}
                    <Text
                      allowFontScaling={false}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.78}
                      style={{
                        fontFamily: FONT_BOLD,
                        fontSize: isCompactAuth ? 11.5 : 12.5,
                        color: colors.text,
                        includeFontPadding: false,
                        flexShrink: 1,
                      }}
                    >
                      Google
                    </Text>
                  </TouchableOpacity>

                  {Platform.OS === 'ios' && appleAvailable ? (
                    <TouchableOpacity
                      disabled={appleLoading}
                      onPress={() => {
                        if (!appleLoading) void handleApplePress('login');
                      }}
                      activeOpacity={0.82}
                      accessibilityLabel="Sign in with Apple"
                      style={{
                        flex: 1,
                        minWidth: 0,
                        height: 46,
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: isDark ? '#FFFFFF' : '#000000',
                        backgroundColor: isDark ? '#FFFFFF' : '#000000',
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: isCompactAuth ? 4 : 6,
                        paddingHorizontal: 8,
                        opacity: appleLoading ? 0.7 : 1,
                      }}
                    >
                      {appleLoading ? (
                        <ActivityIndicator size="small" color={isDark ? '#07223B' : '#FFFFFF'} />
                      ) : (
                        <AppleLogoMark size={16} color={isDark ? '#07223B' : '#FFFFFF'} />
                      )}
                      <Text
                        allowFontScaling={false}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.78}
                        style={{
                          fontFamily: FONT_BOLD,
                          fontSize: isCompactAuth ? 11.5 : 12.5,
                          color: isDark ? '#07223B' : '#FFFFFF',
                          includeFontPadding: false,
                          flexShrink: 1,
                        }}
                      >
                        Apple
                      </Text>
                    </TouchableOpacity>
                  ) : null}

                  <TouchableOpacity
                    disabled={bioLoading}
                    onPress={handleBiometricSignIn}
                    activeOpacity={0.82}
                    accessibilityLabel={`${bioStatus.label} Sign In`}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      height: 46,
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: colors.border,
                      backgroundColor: colors.card,
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: isCompactAuth ? 4 : 6,
                      paddingHorizontal: 8,
                      opacity: bioLoading ? 0.7 : bioStatus.available ? 1 : 0.68,
                    }}
                  >
                    {bioLoading ? (
                      <ActivityIndicator size="small" color={colors.teal} />
                    ) : (
                      <Fingerprint color={isDark ? colors.teal : '#07223B'} size={17} strokeWidth={2} />
                    )}
                    <Text
                      allowFontScaling={false}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.78}
                      style={{
                        fontFamily: FONT_BOLD,
                        fontSize: isCompactAuth ? 11.5 : 12.5,
                        color: colors.text,
                        includeFontPadding: false,
                        flexShrink: 1,
                      }}
                    >
                      {bioStatus.label}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* FORGOT PASSWORD */}
            {authMode === 'forgot' && (
              <View style={[styles.formGap, { paddingHorizontal: 16 }]}>
                <Text style={[styles.stepHeading, { color: colors.text }]}>
                  Password Reset — Step {forgotStep} of 3
                </Text>
                {forgotStep === 1 && (
                  <>
                    <View>
                      <Text allowFontScaling={false} style={[styles.formLabel, { color: colors.textMedium }]}>
                        {t('mobile.profile.registerEmail', 'Registered Email or 10-digit Mobile')}
                      </Text>
                      <View style={{ position: 'relative', justifyContent: 'center' }}>
                        <TextInput
                          value={forgotEmail}
                          onBlur={() => setForgotTouched((prev) => (prev.email ? prev : { ...prev, email: true }))}
                          onChangeText={(v) => {
                            setForgotEmail(v);
                            if (forgotErrors.email) setForgotErrors((prev) => ({ ...prev, email: undefined }));
                          }}
                          placeholder="Email or 10-digit Mobile"
                          keyboardType="email-address"
                          autoCapitalize="none"
                          autoCorrect={false}
                          placeholderTextColor={colors.textMuted}
                          style={[
                            styles.formInput,
                            {
                              backgroundColor: colors.surfaceAlt,
                              borderColor: liveForgotEmailError
                                ? '#DC2626'
                                : isForgotIdValid
                                  ? validBorderColor
                                  : colors.border,
                              color: colors.text,
                              paddingRight: isForgotIdValid ? 40 : 14,
                            },
                          ]}
                        />
                        {isForgotIdValid ? (
                          <CheckCircle2 color={validIconColor} size={17} style={{ position: 'absolute', right: 12 }} />
                        ) : null}
                      </View>
                      <FieldError text={liveForgotEmailError} />
                    </View>
                    <TouchableOpacity
                      disabled={loading || !isForgotIdValid}
                      onPress={handleForgotSendOtp}
                      style={[
                        styles.primaryBtn,
                        {
                          backgroundColor: colors.btnPrimary,
                          opacity: loading || !isForgotIdValid ? 0.55 : 1,
                        },
                      ]}
                    >
                      {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text allowFontScaling={false} style={styles.primaryBtnText}>Send Email OTP</Text>}
                    </TouchableOpacity>
                  </>
                )}
                {forgotStep === 2 && (
                  <>
                    <View>
                      <Text allowFontScaling={false} style={[styles.formLabel, { color: colors.textMedium }]}>
                        {t('mobile.profile.enterOtp', 'Enter 6-digit OTP')}
                      </Text>
                      <View style={{ position: 'relative', justifyContent: 'center' }}>
                        <TextInput
                          value={forgotOtp}
                          onBlur={() => setForgotTouched((prev) => (prev.otp ? prev : { ...prev, otp: true }))}
                          onChangeText={(v) => {
                            const digitsOnly = v.replace(/\D/g, '').slice(0, 6);
                            setForgotOtp(digitsOnly);
                            if (forgotErrors.otp) setForgotErrors((prev) => ({ ...prev, otp: undefined }));
                          }}
                          placeholder="6-digit code"
                          keyboardType="number-pad"
                          maxLength={6}
                          textContentType="oneTimeCode"
                          autoComplete="one-time-code"
                          placeholderTextColor={colors.textMuted}
                          style={[
                            styles.formInput,
                            {
                              backgroundColor: colors.surfaceAlt,
                              borderColor: liveForgotOtpError
                                ? '#DC2626'
                                : isForgotOtpValid
                                  ? validBorderColor
                                  : colors.border,
                              color: colors.text,
                              paddingRight: isForgotOtpValid ? 40 : 14,
                              letterSpacing: forgotOtp.length > 0 ? 4 : 0,
                              fontFamily: forgotOtp.length > 0 ? FONT_BOLD : FONT_REGULAR,
                            },
                          ]}
                        />
                        {isForgotOtpValid ? (
                          <CheckCircle2 color={validIconColor} size={17} style={{ position: 'absolute', right: 12 }} />
                        ) : null}
                      </View>
                      <FieldError text={liveForgotOtpError} />
                    </View>
                    <TouchableOpacity
                      disabled={loading || otpRetryCountdown > 0 || !isForgotOtpValid}
                      onPress={handleForgotVerifyOtp}
                      style={[
                        styles.primaryBtn,
                        {
                          backgroundColor: otpRetryCountdown > 0 ? colors.border : colors.btnPrimary,
                          opacity: loading || !isForgotOtpValid ? 0.55 : 1,
                        },
                      ]}
                    >
                      {loading ? <ActivityIndicator color="#FFFFFF" /> : otpRetryCountdown > 0 ? (
                        <Text allowFontScaling={false} style={styles.primaryBtnText}>
                          Retry in {otpRetryCountdown}s
                        </Text>
                      ) : (
                        <Text allowFontScaling={false} style={styles.primaryBtnText}>Verify OTP</Text>
                      )}
                    </TouchableOpacity>
                  </>
                )}
                {forgotStep === 3 && (
                  <>
                    <View>
                      <Text allowFontScaling={false} style={[styles.formLabel, { color: colors.textMedium }]}>
                        {`${t('mobile.profile.newPassword', 'New Password')} *`}
                      </Text>
                      <View style={{ position: 'relative', justifyContent: 'center' }}>
                        <TextInput
                          value={newPassword}
                          onBlur={() => setForgotTouched((prev) => (prev.newPassword ? prev : { ...prev, newPassword: true }))}
                          onChangeText={(v) => {
                            setNewPassword(v);
                            if (forgotErrors.newPassword || forgotErrors.confirmPassword) {
                              setForgotErrors((prev) => ({
                                ...prev,
                                newPassword: undefined,
                                confirmPassword: v === forgotConfirmPassword ? undefined : prev.confirmPassword,
                              }));
                            }
                          }}
                          placeholder="Strong password (min 8 chars)"
                          secureTextEntry={!showForgotPassword}
                          textContentType="newPassword"
                          autoComplete="new-password"
                          autoCapitalize="none"
                          autoCorrect={false}
                          passwordRules={IOS_PASSWORD_RULES}
                          placeholderTextColor={colors.textMuted}
                          style={[
                            styles.formInput,
                            {
                              backgroundColor: colors.surfaceAlt,
                              borderColor: liveForgotPwdError
                                ? '#DC2626'
                                : isForgotPwdValid
                                  ? validBorderColor
                                  : colors.border,
                              color: colors.text,
                              paddingRight: isForgotPwdValid ? 68 : 44,
                            },
                          ]}
                        />
                        <View style={{ position: 'absolute', right: 12, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          {isForgotPwdValid ? (
                            <CheckCircle2 color={validIconColor} size={17} />
                          ) : null}
                          <TouchableOpacity
                            hitSlop={8}
                            onPress={() => {
                              triggerSelectionHaptic();
                              setShowForgotPassword((s) => !s);
                            }}
                            style={{ padding: 2 }}
                          >
                            {showForgotPassword ? <EyeOff color={colors.textMedium} size={18} /> : <Eye color={colors.textMedium} size={18} />}
                          </TouchableOpacity>
                        </View>
                      </View>
                      <PasswordChecklist password={newPassword} />
                      <FieldError text={liveForgotPwdError} />
                    </View>
                    <View>
                      <Text allowFontScaling={false} style={[styles.formLabel, { color: colors.textMedium }]}>
                        {t('mobile.profile.confirmPassword', 'Confirm New Password *')}
                      </Text>
                      <View style={{ position: 'relative', justifyContent: 'center' }}>
                        <TextInput
                          value={forgotConfirmPassword}
                          onBlur={() => setForgotTouched((prev) => (prev.confirmPassword ? prev : { ...prev, confirmPassword: true }))}
                          onChangeText={(v) => {
                            setForgotConfirmPassword(v);
                            if (forgotErrors.confirmPassword) {
                              setForgotErrors((prev) => ({ ...prev, confirmPassword: undefined }));
                            }
                          }}
                          placeholder="Re-enter new password"
                          secureTextEntry={!showForgotConfirmPassword}
                          textContentType="newPassword"
                          autoComplete="new-password"
                          autoCapitalize="none"
                          autoCorrect={false}
                          passwordRules={IOS_PASSWORD_RULES}
                          placeholderTextColor={colors.textMuted}
                          style={[
                            styles.formInput,
                            {
                              backgroundColor: colors.surfaceAlt,
                              borderColor: liveForgotConfirmError
                                ? '#DC2626'
                                : isForgotConfirmValid
                                  ? validBorderColor
                                  : colors.border,
                              color: colors.text,
                              paddingRight: isForgotConfirmValid ? 68 : 44,
                            },
                          ]}
                        />
                        <View style={{ position: 'absolute', right: 12, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          {isForgotConfirmValid ? (
                            <CheckCircle2 color={validIconColor} size={17} />
                          ) : null}
                          <TouchableOpacity
                            hitSlop={8}
                            onPress={() => {
                              triggerSelectionHaptic();
                              setShowForgotConfirmPassword((s) => !s);
                            }}
                            style={{ padding: 2 }}
                          >
                            {showForgotConfirmPassword ? <EyeOff color={colors.textMedium} size={18} /> : <Eye color={colors.textMedium} size={18} />}
                          </TouchableOpacity>
                        </View>
                      </View>
                      <FieldError text={liveForgotConfirmError} />
                    </View>
                    <TouchableOpacity
                      disabled={loading || !isForgotPwdValid || !isForgotConfirmValid}
                      onPress={handleForgotResetPassword}
                      style={[
                        styles.primaryBtn,
                        {
                          backgroundColor: colors.btnPrimary,
                          opacity: loading || !isForgotPwdValid || !isForgotConfirmValid ? 0.55 : 1,
                        },
                      ]}
                    >
                      {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text allowFontScaling={false} style={styles.primaryBtnText}>Reset Password</Text>}
                    </TouchableOpacity>
                  </>
                )}
              </View>
            )}

            {/* 2-STEP KYC REGISTRATION */}
            {authMode === 'register' && (
              <View
                onLayout={(e) => {
                  regSectionYRef.current = e.nativeEvent.layout.y;
                }}
                style={[styles.formGap, { paddingHorizontal: 22 }]}
              >
                {/* Polished 2-Step Progress Indicator */}
                <View
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 8,
                    paddingVertical: 10,
                    paddingHorizontal: 12,
                    borderRadius: 12,
                    backgroundColor: colors.surfaceAlt,
                    borderWidth: 1,
                    borderColor: colors.border,
                  }}
                >
                  <TouchableOpacity
                    activeOpacity={regStep === 2 ? 0.75 : 1}
                    onPress={() => {
                      if (regStep === 2) {
                        triggerLightHaptic();
                        setRegStep(1);
                        authScrollRef.current?.scrollTo({ y: 0, animated: false });
                      }
                    }}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}
                  >
                    <View
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: 11,
                        backgroundColor: regStep === 2 ? (isDark ? '#059669' : '#0F766E') : colors.btnPrimary,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {regStep === 2 ? (
                        <CheckCircle2 color="#FFFFFF" size={13} />
                      ) : (
                        <Text allowFontScaling={false} style={{ fontFamily: FONT_BOLD, fontSize: 11, color: '#FFFFFF', includeFontPadding: false }}>
                          1
                        </Text>
                      )}
                    </View>
                    <Text
                      allowFontScaling={false}
                      numberOfLines={1}
                      style={{
                        fontFamily: FONT_BOLD,
                        fontSize: 11.5,
                        color: regStep === 2 ? (isDark ? '#34D399' : '#0F766E') : colors.text,
                        includeFontPadding: false,
                      }}
                    >
                      1. Store Details
                    </Text>
                  </TouchableOpacity>

                  <View
                    style={{
                      flex: 1,
                      height: 2,
                      borderRadius: 2,
                      backgroundColor: regStep === 2 ? colors.btnPrimary : colors.border,
                    }}
                  />

                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}>
                    <View
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: 11,
                        backgroundColor: regStep === 2 ? colors.btnPrimary : isDark ? '#1E3148' : '#E2E8F0',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Text
                        allowFontScaling={false}
                        style={{
                          fontFamily: FONT_BOLD,
                          fontSize: 11,
                          color: regStep === 2 ? '#FFFFFF' : colors.textMuted,
                          includeFontPadding: false,
                        }}
                      >
                        2
                      </Text>
                    </View>
                    <Text
                      allowFontScaling={false}
                      numberOfLines={1}
                      style={{
                        fontFamily: FONT_BOLD,
                        fontSize: 11.5,
                        color: regStep === 2 ? colors.text : colors.textMuted,
                        includeFontPadding: false,
                      }}
                    >
                      2. Licenses &amp; KYC
                    </Text>
                  </View>
                </View>

                <AuthFormTransition modeKey={`reg-${regStep}`}>
                {regStep === 1 ? (
                  <>
                    {!googleId && !appleId ? (
                      <>
                        <View style={{ flexDirection: 'row', gap: 10 }}>
                          <TouchableOpacity
                            disabled={googleLoading}
                            onPress={() => handleGooglePress('register')}
                            activeOpacity={0.82}
                            accessibilityLabel="Register with Google"
                            style={{
                              flex: 1,
                              minWidth: 0,
                              height: 46,
                              borderRadius: 12,
                              borderWidth: 1,
                              borderColor: colors.border,
                              backgroundColor: colors.card,
                              flexDirection: 'row',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: 6,
                              paddingHorizontal: 8,
                              opacity: googleLoading ? 0.7 : 1,
                            }}
                          >
                            {googleLoading ? (
                              <ActivityIndicator size="small" color={colors.teal} />
                            ) : (
                              <GoogleColorLogo size={17} />
                            )}
                            <Text
                              allowFontScaling={false}
                              numberOfLines={1}
                              adjustsFontSizeToFit
                              minimumFontScale={0.78}
                              style={{
                                fontFamily: FONT_BOLD,
                                fontSize: isCompactAuth ? 12 : 13,
                                color: colors.text,
                                includeFontPadding: false,
                                flexShrink: 1,
                              }}
                            >
                              Google
                            </Text>
                          </TouchableOpacity>
                          {Platform.OS === 'ios' && appleAvailable ? (
                            <TouchableOpacity
                              disabled={appleLoading}
                              onPress={() => {
                                if (!appleLoading) {
                                  void handleApplePress('register');
                                }
                              }}
                              activeOpacity={0.82}
                              accessibilityLabel="Sign up with Apple"
                              style={{
                                flex: 1,
                                minWidth: 0,
                                height: 46,
                                borderRadius: 12,
                                borderWidth: 1,
                                borderColor: isDark ? '#FFFFFF' : '#000000',
                                backgroundColor: isDark ? '#FFFFFF' : '#000000',
                                flexDirection: 'row',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 6,
                                paddingHorizontal: 8,
                                opacity: appleLoading ? 0.7 : 1,
                              }}
                            >
                              {appleLoading ? (
                                <ActivityIndicator size="small" color={isDark ? '#07223B' : '#FFFFFF'} />
                              ) : (
                                <AppleLogoMark size={16} color={isDark ? '#07223B' : '#FFFFFF'} />
                              )}
                              <Text
                                allowFontScaling={false}
                                numberOfLines={1}
                                adjustsFontSizeToFit
                                minimumFontScale={0.78}
                                style={{
                                  fontFamily: FONT_BOLD,
                                  fontSize: isCompactAuth ? 12 : 13,
                                  color: isDark ? '#07223B' : '#FFFFFF',
                                  includeFontPadding: false,
                                  flexShrink: 1,
                                }}
                              >
                                Apple
                              </Text>
                            </TouchableOpacity>
                          ) : null}
                        </View>
                        <View style={styles.dividerRowReg}>
                          <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
                          <Text allowFontScaling={false} style={[styles.dividerTextReg, { color: colors.textMuted }]}>
                            OR FILL MANUALLY
                          </Text>
                          <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
                        </View>
                      </>
                    ) : (
                      <View style={{ gap: 10 }}>
                        <View style={[styles.googleVerifiedPillReg, { backgroundColor: colors.btnPrimary }]}>
                          <CheckCircle2 color="#FFFFFF" size={15} />
                          <Text allowFontScaling={false} style={[styles.googleVerifiedTextReg, { color: '#FFFFFF' }]}>
                            {appleId
                              ? regForm.email
                                ? `Apple Account Verified (${regForm.email})`
                                : 'Apple Account Verified'
                              : `Google Account Verified (${regForm.email})`}
                          </Text>
                        </View>
                        <View style={[styles.regAvatarCard, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                          {regForm.avatar ? (
                            <Image source={{ uri: regForm.avatar }} style={styles.regAvatarImg} contentFit="cover" />
                          ) : (
                            <View style={[styles.regAvatarPlaceholder, { backgroundColor: isDark ? '#1E3148' : '#E2E8F0' }]}>
                              <User color={isDark ? colors.teal : '#07223B'} size={22} />
                            </View>
                          )}
                          <View style={{ flex: 1, gap: 4 }}>
                            <View
                              style={[
                                styles.regAvatarSyncBadge,
                                {
                                  backgroundColor: isDark ? colors.successBg : '#ECFDF5',
                                  borderColor: isDark ? 'rgba(52,211,153,0.4)' : '#A7F3D0',
                                },
                              ]}
                            >
                              <CheckCircle2 color={isDark ? '#34D399' : '#0F766E'} size={12} />
                              <Text allowFontScaling={false} style={[styles.regAvatarSyncText, { color: isDark ? '#A7F3D0' : '#0F766E' }]}>
                                {googleId
                                  ? regForm.avatar
                                    ? 'Synced from Google'
                                    : 'No Google Photo'
                                  : regForm.avatar
                                    ? 'Photo Selected'
                                    : 'Optional Photo'}
                              </Text>
                            </View>
                            <Text allowFontScaling={false} style={{ fontFamily: FONT_REGULAR, fontSize: 11, color: colors.textMuted }}>
                              Profile photo for your Chemist account
                            </Text>
                          </View>
                          <TouchableOpacity
                            onPress={handlePickRegAvatar}
                            style={[styles.regAvatarChangeBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
                          >
                            <Camera color={colors.text} size={14} />
                            <Text allowFontScaling={false} style={[styles.regAvatarChangeText, { color: colors.text }]}>
                              Change
                            </Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    )}

                    <View
                      onLayout={(e) => {
                        step1AnchorYRef.current.companyName = e.nativeEvent.layout.y;
                      }}
                    >
                      <Text allowFontScaling={false} style={[styles.formLabel, { color: colors.textMedium }]}>
                        {t('mobile.profile.storeName', 'Chemist / Medical Store Name *')}
                      </Text>
                      <View style={{ position: 'relative', justifyContent: 'center' }}>
                        <TextInput
                          value={regForm.companyName}
                          onFocus={() => scrollAuthFieldIntoView(step1AnchorYRef.current.companyName)}
                          onBlur={() => setRegStep1Touched((prev) => (prev.companyName ? prev : { ...prev, companyName: true }))}
                          onChangeText={(v) => {
                            setRegForm({ ...regForm, companyName: v });
                            clearRegStep1Error('companyName');
                          }}
                          placeholder="e.g. Aariv Medical Store"
                          placeholderTextColor={colors.textMuted}
                          autoCapitalize="words"
                          style={[
                            styles.formInput,
                            {
                              backgroundColor: colors.surfaceAlt,
                              borderColor: liveRegCompanyError
                                ? '#DC2626'
                                : isRegCompanyValid
                                  ? validBorderColor
                                  : colors.border,
                              color: colors.text,
                              paddingRight: isRegCompanyValid ? 40 : 14,
                            },
                          ]}
                        />
                        {isRegCompanyValid ? (
                          <CheckCircle2 color={validIconColor} size={17} style={{ position: 'absolute', right: 12 }} />
                        ) : null}
                      </View>
                      <FieldError text={liveRegCompanyError} />
                    </View>
                    <View
                      onLayout={(e) => {
                        step1AnchorYRef.current.name = e.nativeEvent.layout.y;
                      }}
                    >
                      <Text allowFontScaling={false} style={[styles.formLabel, { color: colors.textMedium }]}>
                        {t('mobile.profile.contactName', 'Contact Person Name *')}
                      </Text>
                      <View style={{ position: 'relative', justifyContent: 'center' }}>
                        <TextInput
                          value={regForm.name}
                          onFocus={() => scrollAuthFieldIntoView(step1AnchorYRef.current.name)}
                          onBlur={() => setRegStep1Touched((prev) => (prev.name ? prev : { ...prev, name: true }))}
                          onChangeText={(v) => {
                            setRegForm({ ...regForm, name: v });
                            clearRegStep1Error('name');
                          }}
                          placeholder="e.g. Rajesh Patel"
                          placeholderTextColor={colors.textMuted}
                          autoCapitalize="words"
                          style={[
                            styles.formInput,
                            {
                              backgroundColor: colors.surfaceAlt,
                              borderColor: liveRegNameError
                                ? '#DC2626'
                                : isRegNameValid
                                  ? validBorderColor
                                  : colors.border,
                              color: colors.text,
                              paddingRight: isRegNameValid ? 40 : 14,
                            },
                          ]}
                        />
                        {isRegNameValid ? (
                          <CheckCircle2 color={validIconColor} size={17} style={{ position: 'absolute', right: 12 }} />
                        ) : null}
                      </View>
                      <FieldError text={liveRegNameError} />
                    </View>
                    <View
                      onLayout={(e) => {
                        step1AnchorYRef.current.phone = e.nativeEvent.layout.y;
                      }}
                    >
                      <Text allowFontScaling={false} style={[styles.formLabel, { color: colors.textMedium }]}>
                        {t('mobile.profile.mobile', '10-Digit Mobile Number *')}
                      </Text>
                      <View style={{ position: 'relative', justifyContent: 'center' }}>
                        <TextInput
                          value={regForm.phone}
                          onFocus={() => scrollAuthFieldIntoView(step1AnchorYRef.current.phone)}
                          onBlur={() => setRegStep1Touched((prev) => (prev.phone ? prev : { ...prev, phone: true }))}
                          onChangeText={(v) => {
                            const digitsOnly = v.replace(/\D/g, '').slice(0, 10);
                            setRegForm({ ...regForm, phone: digitsOnly });
                            clearRegStep1Error('phone');
                          }}
                          placeholder="98XXXXXXXX"
                          keyboardType="phone-pad"
                          maxLength={10}
                          placeholderTextColor={colors.textMuted}
                          autoCapitalize="none"
                          style={[
                            styles.formInput,
                            {
                              backgroundColor: colors.surfaceAlt,
                              borderColor: liveRegPhoneError
                                ? '#DC2626'
                                : isRegPhoneValid
                                  ? validBorderColor
                                  : colors.border,
                              color: colors.text,
                              paddingRight: isRegPhoneValid ? 40 : 14,
                            },
                          ]}
                        />
                        {isRegPhoneValid ? (
                          <CheckCircle2 color={validIconColor} size={17} style={{ position: 'absolute', right: 12 }} />
                        ) : null}
                      </View>
                      <FieldError text={liveRegPhoneError} />
                    </View>
                    <View
                      onLayout={(e) => {
                        step1AnchorYRef.current.email = e.nativeEvent.layout.y;
                      }}
                    >
                      <Text allowFontScaling={false} style={[styles.formLabel, { color: colors.textMedium }]}>
                        {t('mobile.profile.email', 'Email Address *')}
                      </Text>
                      <View style={{ position: 'relative', justifyContent: 'center' }}>
                        <TextInput
                          value={regForm.email}
                          onFocus={() => scrollAuthFieldIntoView(step1AnchorYRef.current.email)}
                          onBlur={() => setRegStep1Touched((prev) => (prev.email ? prev : { ...prev, email: true }))}
                          onChangeText={(v) => {
                            setRegForm({ ...regForm, email: v });
                            clearRegStep1Error('email');
                          }}
                          placeholder="example@store.com"
                          keyboardType="email-address"
                          autoCorrect={false}
                          placeholderTextColor={colors.textMuted}
                          autoCapitalize="none"
                          style={[
                            styles.formInput,
                            {
                              backgroundColor: colors.surfaceAlt,
                              borderColor: liveRegEmailError
                                ? '#DC2626'
                                : isRegEmailValid
                                  ? validBorderColor
                                  : colors.border,
                              color: colors.text,
                              paddingRight: isRegEmailValid ? 40 : 14,
                            },
                          ]}
                        />
                        {isRegEmailValid ? (
                          <CheckCircle2 color={validIconColor} size={17} style={{ position: 'absolute', right: 12 }} />
                        ) : null}
                      </View>
                      <FieldError text={liveRegEmailError} />
                    </View>
                    {!googleId && !appleId && (
                      <View
                        onLayout={(e) => {
                          step1AnchorYRef.current.password = e.nativeEvent.layout.y;
                        }}
                      >
                        <Text allowFontScaling={false} style={[styles.formLabel, { color: colors.textMedium }]}>
                          {`${t('mobile.profile.password', 'Password')} *`}
                        </Text>
                        <View style={{ position: 'relative', justifyContent: 'center' }}>
                          <TextInput
                            value={regForm.password}
                            onFocus={() => scrollAuthFieldIntoView(step1AnchorYRef.current.password)}
                            onBlur={() => setRegStep1Touched((prev) => (prev.password ? prev : { ...prev, password: true }))}
                            onChangeText={(v) => {
                              setRegForm({ ...regForm, password: v });
                              clearRegStep1Error('password');
                            }}
                            placeholder="Strong password (min 8 chars)"
                            secureTextEntry={!showRegPassword}
                            textContentType="newPassword"
                            autoComplete="new-password"
                            autoCorrect={false}
                            passwordRules={IOS_PASSWORD_RULES}
                            placeholderTextColor={colors.textMuted}
                            autoCapitalize="none"
                            style={[
                              styles.formInput,
                              {
                                backgroundColor: colors.surfaceAlt,
                                borderColor: liveRegPwdError
                                  ? '#DC2626'
                                  : isRegPwdValid
                                    ? validBorderColor
                                    : colors.border,
                                color: colors.text,
                                paddingRight: isRegPwdValid ? 68 : 44,
                              },
                            ]}
                          />
                          <View style={{ position: 'absolute', right: 12, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            {isRegPwdValid ? (
                              <CheckCircle2 color={validIconColor} size={17} />
                            ) : null}
                            <TouchableOpacity
                              hitSlop={8}
                              onPress={() => {
                                triggerSelectionHaptic();
                                setShowRegPassword((s) => !s);
                              }}
                              style={{ padding: 2 }}
                            >
                              {showRegPassword ? <EyeOff color={colors.textMedium} size={18} /> : <Eye color={colors.textMedium} size={18} />}
                            </TouchableOpacity>
                          </View>
                        </View>
                        <PasswordChecklist password={regForm.password} />
                        <FieldError text={liveRegPwdError} />
                      </View>
                    )}
                    <View
                      onLayout={(e) => {
                        step1ExtraYRef.current.address = e.nativeEvent.layout.y;
                      }}
                    >
                      <Text allowFontScaling={false} style={[styles.formLabel, { color: colors.textMedium }]}>
                        {t('mobile.profile.shopAddress', 'Shop Address')}
                      </Text>
                      <View style={{ position: 'relative', justifyContent: 'center' }}>
                        <TextInput
                          value={regForm.address}
                          onFocus={() => scrollAuthFieldIntoView(step1ExtraYRef.current.address)}
                          onChangeText={(v) => setRegForm({ ...regForm, address: v })}
                          placeholder="Shop / Godown address"
                          placeholderTextColor={colors.textMuted}
                          autoCapitalize="words"
                          style={[
                            styles.formInput,
                            {
                              backgroundColor: colors.surfaceAlt,
                              borderColor: colors.border,
                              color: colors.text,
                              paddingRight: isRegAddressValid ? 40 : 14,
                            },
                          ]}
                        />
                        {isRegAddressValid ? (
                          <CheckCircle2 color={validIconColor} size={16} style={{ position: 'absolute', right: 12, opacity: 0.85 }} />
                        ) : null}
                      </View>
                    </View>
                    <View
                      onLayout={(e) => {
                        step1ExtraYRef.current.pincode = e.nativeEvent.layout.y;
                      }}
                    >
                      <Text allowFontScaling={false} style={[styles.formLabel, { color: colors.textMedium }]}>
                        {t('mobile.profile.pincode', 'Pincode')}
                      </Text>
                      <View style={{ position: 'relative', justifyContent: 'center' }}>
                        <TextInput
                          value={regForm.pincode}
                          onFocus={() => scrollAuthFieldIntoView(step1ExtraYRef.current.pincode)}
                          onChangeText={(v) => {
                            const clean = sanitizePincode(v);
                            setRegForm((prev) => ({ ...prev, pincode: clean }));
                            void triggerRegPinLookup(clean);
                          }}
                          placeholder="e.g. 360001"
                          keyboardType="number-pad"
                          maxLength={6}
                          placeholderTextColor={colors.textMuted}
                          autoCapitalize="none"
                          style={[
                            styles.formInput,
                            {
                              backgroundColor: colors.surfaceAlt,
                              borderColor: regPinStatus === 'success' ? validBorderColor : colors.border,
                              color: colors.text,
                              paddingRight: regPinLoading || regPinStatus === 'success' ? 38 : 14,
                            },
                          ]}
                        />
                        {regPinLoading ? (
                          <ActivityIndicator
                            size="small"
                            color={colors.teal}
                            style={{ position: 'absolute', right: 12 }}
                          />
                        ) : regPinStatus === 'success' ? (
                          <CheckCircle2
                            color={validIconColor}
                            size={17}
                            style={{ position: 'absolute', right: 12 }}
                          />
                        ) : null}
                      </View>
                      {regPinStatus === 'success' && regPinLabel ? (
                        <Text
                          allowFontScaling={false}
                          style={{
                            fontFamily: FONT_SEMIBOLD,
                            fontSize: 11.5,
                            color: colors.teal,
                            marginTop: 5,
                          }}
                        >
                          ✓ {regPinLabel}
                        </Text>
                      ) : regPinStatus === 'not_found' ? (
                        <Text
                          allowFontScaling={false}
                          style={{
                            fontFamily: FONT_REGULAR,
                            fontSize: 11.5,
                            color: colors.textMuted,
                            marginTop: 5,
                          }}
                        >
                          Pincode not found — please enter City &amp; State manually.
                        </Text>
                      ) : regPinStatus === 'error' ? (
                        <Text
                          allowFontScaling={false}
                          style={{
                            fontFamily: FONT_REGULAR,
                            fontSize: 11.5,
                            color: colors.textMuted,
                            marginTop: 5,
                          }}
                        >
                          Could not look up pincode — please enter City &amp; State manually.
                        </Text>
                      ) : null}
                    </View>
                    <View
                      onLayout={(e) => {
                        step1ExtraYRef.current.cityState = e.nativeEvent.layout.y;
                      }}
                      style={styles.row2}
                    >
                      <View style={{ flex: 1 }}>
                        <Text allowFontScaling={false} style={[styles.formLabel, { color: colors.textMedium }]}>
                          {t('mobile.profile.city', 'City / District')}
                        </Text>
                        <View style={{ position: 'relative', justifyContent: 'center' }}>
                          <TextInput
                            value={regForm.city}
                            onFocus={() => scrollAuthFieldIntoView(step1ExtraYRef.current.cityState)}
                            onChangeText={(v) => setRegForm((prev) => ({ ...prev, city: v }))}
                            placeholder="City / District"
                            placeholderTextColor={colors.textMuted}
                            autoCapitalize="words"
                            style={[
                              styles.formInput,
                              {
                                backgroundColor: colors.surfaceAlt,
                                borderColor: colors.border,
                                color: colors.text,
                                paddingRight: isRegCityValid ? 34 : 14,
                              },
                            ]}
                          />
                          {isRegCityValid ? (
                            <CheckCircle2 color={validIconColor} size={15} style={{ position: 'absolute', right: 10, opacity: 0.85 }} />
                          ) : null}
                        </View>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text allowFontScaling={false} style={[styles.formLabel, { color: colors.textMedium }]}>
                          {t('mobile.profile.state', 'State')}
                        </Text>
                        <View style={{ position: 'relative', justifyContent: 'center' }}>
                          <TextInput
                            value={regForm.state}
                            onFocus={() => scrollAuthFieldIntoView(step1ExtraYRef.current.cityState)}
                            onChangeText={(v) => setRegForm((prev) => ({ ...prev, state: v }))}
                            placeholder="State"
                            placeholderTextColor={colors.textMuted}
                            autoCapitalize="words"
                            style={[
                              styles.formInput,
                              {
                                backgroundColor: colors.surfaceAlt,
                                borderColor: colors.border,
                                color: colors.text,
                                paddingRight: isRegStateValid ? 34 : 14,
                              },
                            ]}
                          />
                          {isRegStateValid ? (
                            <CheckCircle2 color={validIconColor} size={15} style={{ position: 'absolute', right: 10, opacity: 0.85 }} />
                          ) : null}
                        </View>
                      </View>
                    </View>

                    <TouchableOpacity
                      disabled={!isRegStep1AllValid}
                      onPress={handleNextRegStep}
                      activeOpacity={0.86}
                      style={[
                        styles.primaryBtn,
                        {
                          backgroundColor: colors.btnPrimary,
                          height: 52,
                          borderRadius: 14,
                          marginTop: 12,
                          marginBottom: 4,
                          opacity: isRegStep1AllValid ? 1 : 0.55,
                        },
                      ]}
                    >
                      <Text allowFontScaling={false} style={styles.primaryBtnText}>
                        Continue to Step 2 (KYC Docs)
                      </Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  <View style={{ gap: 12 }}>
                    <KycDocUploadCard
                      title="GSTIN"
                      required={false}
                      inputLabel="GSTIN Number (15 characters)"
                      value={regForm.gstin}
                      onChangeText={handleGstinChange}
                      placeholder="24ABCDE1234F1Z5"
                      maxLength={15}
                      helperText="Optional — auto-fills PAN after 12 characters."
                      inputError={fieldErrors.gstin}
                      docState={docs.gstinDoc}
                      uploadLabel="Tap to upload GST certificate (optional)"
                      onPick={() => pickDocSource('gstinDoc')}
                      onDelete={() => handleDeleteDoc('gstinDoc')}
                      onLayout={(e) => {
                        step2AnchorYRef.current.gstin = e.nativeEvent.layout.y;
                      }}
                    />

                    <KycDocUploadCard
                      title="PAN Card"
                      required
                      inputLabel="PAN Number (10 characters)"
                      value={regForm.pan}
                      onChangeText={(v) => {
                        setRegForm((prev) => ({ ...prev, pan: v.toUpperCase() }));
                        clearFieldError('pan');
                      }}
                      placeholder="ABCDE1234F"
                      maxLength={10}
                      inputError={fieldErrors.pan}
                      docState={docs.panDoc}
                      docError={fieldErrors.panDoc}
                      uploadLabel="Tap to upload PAN Card photo or PDF"
                      onPick={() => pickDocSource('panDoc')}
                      onDelete={() => handleDeleteDoc('panDoc')}
                      onLayout={(e) => {
                        step2AnchorYRef.current.pan = e.nativeEvent.layout.y;
                      }}
                    />

                    <KycDocUploadCard
                      title="DL Form 20"
                      required
                      inputLabel="Drug License 1 (Form 20) Number"
                      value={regForm.drugLicense1}
                      onChangeText={(v) => {
                        setRegForm((prev) => ({ ...prev, drugLicense1: v.toUpperCase() }));
                        clearFieldError('dl20');
                      }}
                      placeholder="e.g. GJ-RAJ-123456"
                      inputError={fieldErrors.dl20}
                      docState={docs.drugLicense1Doc}
                      docError={fieldErrors.dl20Doc}
                      uploadLabel="Tap to upload Form 20 photo or PDF"
                      onPick={() => pickDocSource('drugLicense1Doc')}
                      onDelete={() => handleDeleteDoc('drugLicense1Doc')}
                      onLayout={(e) => {
                        step2AnchorYRef.current.dl20 = e.nativeEvent.layout.y;
                      }}
                    />

                    <KycDocUploadCard
                      title="DL Form 21"
                      required
                      inputLabel="Drug License 2 (Form 21) Number"
                      value={regForm.drugLicense2}
                      onChangeText={(v) => {
                        setRegForm((prev) => ({ ...prev, drugLicense2: v.toUpperCase() }));
                        clearFieldError('dl21');
                      }}
                      placeholder="e.g. GJ-RAJ-123457"
                      inputError={fieldErrors.dl21}
                      docState={docs.drugLicense2Doc}
                      docError={fieldErrors.dl21Doc}
                      uploadLabel="Tap to upload Form 21 photo or PDF"
                      onPick={() => pickDocSource('drugLicense2Doc')}
                      onDelete={() => handleDeleteDoc('drugLicense2Doc')}
                      onLayout={(e) => {
                        step2AnchorYRef.current.dl21 = e.nativeEvent.layout.y;
                      }}
                    />

                    {/* Terms & Privacy Card */}
                    <View
                      onLayout={(e) => {
                        step2AnchorYRef.current.terms = e.nativeEvent.layout.y;
                      }}
                    >
                      <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={() => {
                          triggerSelectionHaptic();
                          setAcceptedTerms((v) => {
                            const next = !v;
                            if (next) clearFieldError('terms');
                            return next;
                          });
                        }}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'flex-start',
                          gap: 10,
                          padding: 12,
                          borderRadius: 12,
                          borderWidth: 1,
                          backgroundColor: fieldErrors.terms ? (isDark ? colors.dangerBg : '#FEF2F2') : colors.surfaceAlt,
                          borderColor: fieldErrors.terms ? '#DC2626' : colors.border,
                        }}
                      >
                        <View style={{ paddingTop: 1 }}>
                          {acceptedTerms ? (
                            <CheckSquare color={colors.teal} size={20} />
                          ) : (
                            <Square color={fieldErrors.terms ? '#DC2626' : colors.textMuted} size={20} />
                          )}
                        </View>
                        <Text
                          style={[
                            styles.termsText,
                            { color: colors.textMedium, flex: 1 },
                          ]}
                        >
                          I agree to{' '}
                          <Text
                            onPress={() => setTermsModalVisible(true)}
                            style={{ color: colors.teal, fontFamily: FONT_BOLD, textDecorationLine: 'underline' }}
                          >
                            Niyansh Pharma B2B Terms &amp; Conditions and Privacy Policy
                          </Text>
                        </Text>
                      </TouchableOpacity>
                      {fieldErrors.terms ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 5, paddingHorizontal: 2 }}>
                          <AlertTriangle color="#DC2626" size={13} />
                          <Text allowFontScaling={false} style={{ fontFamily: FONT_SEMIBOLD, fontSize: 11.5, color: '#DC2626', flex: 1 }}>
                            {fieldErrors.terms}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    {/* Clean Back + Submit KYC Row */}
                    <View style={[styles.row2, { marginTop: 14, gap: 12 }]}>
                      <TouchableOpacity
                        disabled={loading}
                        onPress={() => {
                          triggerLightHaptic();
                          setRegStep(1);
                          authScrollRef.current?.scrollTo({ y: 0, animated: false });
                        }}
                        style={[
                          styles.secondaryBtn,
                          {
                            height: 52,
                            borderColor: colors.border,
                            backgroundColor: colors.card,
                            paddingHorizontal: 22,
                            borderRadius: 14,
                          },
                        ]}
                      >
                        <Text
                          allowFontScaling={false}
                          style={[styles.secondaryBtnText, { color: colors.text }]}
                        >
                          Back
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        disabled={loading}
                        onPress={handleRegisterSubmit}
                        activeOpacity={0.85}
                        style={[
                          styles.primaryBtn,
                          {
                            height: 52,
                            backgroundColor: colors.btnPrimary,
                            flex: 1,
                            borderRadius: 14,
                            flexDirection: 'row',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: 8,
                            opacity: loading ? 0.85 : 1,
                          },
                        ]}
                      >
                        {loading ? (
                          <>
                            <ActivityIndicator size="small" color="#FFFFFF" />
                            <Text allowFontScaling={false} style={styles.primaryBtnText}>
                              Submitting...
                            </Text>
                          </>
                        ) : (
                          <Text allowFontScaling={false} style={styles.primaryBtnText}>
                            Submit KYC
                          </Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  </View>
                )}
                </AuthFormTransition>
              </View>
            )}
            </AuthFormTransition>
          </>
        )}

        </View>
        <View style={{ alignItems: 'center', paddingTop: 28, paddingBottom: 4, gap: 4 }}>
          <Text
            allowFontScaling={false}
            style={{
              fontFamily: FONT_SEMIBOLD,
              fontSize: 11.5,
              color: colors.textMedium,
              textAlign: 'center',
              includeFontPadding: false,
            }}
          >
            Niyansh Pharma • v{appVersion} (Build {appBuildCode})
          </Text>
          <Text
            allowFontScaling={false}
            style={{
              fontFamily: FONT_REGULAR,
              fontSize: 11,
              color: colors.textMuted,
              letterSpacing: 0.2,
              textAlign: 'center',
              includeFontPadding: false,
            }}
          >
            Authorized B2B Wholesale Portal • Rajkot Hub
          </Text>
        </View>
      </ScrollView>
      </AuthHeroShell>

      {/* Shared Terms & Approval Modals for Logged-Out Flows */}
      <Portal>
        <Modal
          visible={termsModalVisible}
          onDismiss={() => setTermsModalVisible(false)}
          contentContainerStyle={styles.paperModalSheetWrap}
        >
          <View style={[styles.modalCard, { backgroundColor: colors.surface }]}>
            <View style={[styles.modalCardHeader, { borderColor: colors.border }]}>
              <Text allowFontScaling={false} style={[styles.modalCardTitle, { color: colors.text }]}>{t('mobile.profile.termsTitle', 'Terms & Conditions')}</Text>
              <TouchableOpacity onPress={() => setTermsModalVisible(false)} style={styles.modalCloseBtn}>
                <X color={colors.textMuted} size={22} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={styles.modalCardBody}>
              <Text allowFontScaling={false} style={[styles.modalBody, { color: colors.textMedium }]}>
                {t('mobile.profile.termsContent', `Niyansh Pharma B2B Terms & Conditions and Privacy Policy

By registering as a chemist/medical store on Niyansh Pharma, you agree to:

1. ACCOUNT & KYC
- Provide accurate and current information about your pharmacy/store
- Maintain valid drug licenses (Form 20 & 21) and GST registration
- Keep contact details (phone, email, address) up to date

2. ORDERING & PAYMENT
- Orders are subject to stock availability and price confirmation
- Credit terms (if approved) must be honored within agreed period
- Late payments may result in credit hold or account suspension

3. DELIVERY & RETURNS
- Delivery timelines are estimates; force majeure excluded
- Returns only for damaged/expired/incorrect items within 7 days
- Cold-chain items non-returnable once dispatched

4. DATA & PRIVACY
- Your data is used solely for order processing and compliance
- We do not sell your data to third parties
- You may request data deletion at any time

5. GOVERNING LAW
- Subject to Rajkot, Gujarat jurisdiction
- Disputes resolved through arbitration per Indian law

For the full policy, visit niyanshpharma.com/privacy-policy`)}
              </Text>
            </ScrollView>
            <View style={{ padding: 16 }}>
              <TouchableOpacity
                onPress={() => setTermsModalVisible(false)}
                style={[styles.primaryBtn, { backgroundColor: '#0F766E' }]}
              >
                <Text allowFontScaling={false} style={styles.primaryBtnText}>{t('mobile.common.close', 'Close')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      </Portal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  centerScreen: { flex: 1, alignItems: 'center', justifyContent: 'center' },

  /* ===== HEADER ===== */
  header: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerTitle: { color: '#FFFFFF', fontFamily: FONT_BOLD, fontSize: 18 },
  headerSub: { color: '#94A3B8', fontFamily: FONT_REGULAR, fontSize: 12, marginTop: 2 },

  /* ===== AUTH MODE SWITCH (logged out — zero Android elevation z-order bug!) ===== */
  authModeSwitch: {
    paddingHorizontal: 24,
    paddingTop: 16,
    paddingBottom: 20,
    alignItems: 'center',
  },
  modeSwitch: {
    flexDirection: 'row',
    width: '100%',
    height: 44,
    borderRadius: 12,
    padding: 3,
    alignItems: 'center',
    position: 'relative',
  },
  slidingModePill: {
    position: 'absolute',
    top: 3,
    bottom: 3,
    left: 3,
    borderRadius: 9,
    zIndex: 0,
  },
  modeTab: {
    flex: 1,
    height: 38,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  modeTabText: { fontFamily: FONT_BOLD, fontSize: 13, includeFontPadding: false },
  backLink: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backLinkText: { fontFamily: FONT_BOLD, fontSize: 13 },

  /* ===== LOGIN / REGISTER / FORGOT FORM ===== */
  formGap: { gap: 15 },
  stepHeading: { fontFamily: FONT_BOLD, fontSize: 14 },
  formLabel: { fontFamily: FONT_SEMIBOLD, fontSize: 12, marginBottom: 6 },
  formInput: {
    minHeight: 48,
    fontFamily: FONT_REGULAR,
    fontSize: 13.5,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  passwordInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  paperModalSheetWrap: {
    justifyContent: 'flex-end',
    margin: 0,
    flex: 1,
  },
  rnModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(7, 34, 59, 0.55)',
    justifyContent: 'flex-end',
  },
  rnModalSheet: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    maxHeight: '86%',
    overflow: 'hidden',
  },
  rnModalScroll: {
    flexGrow: 0,
  },
  rnModalFooter: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  policySectionTitle: {
    fontFamily: FONT_BOLD,
    fontSize: 13.5,
    marginTop: 4,
  },
  togglePassword: { padding: 6 },

  /* ===== DIVIDER ===== */
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 2 },
  dividerLine: { flex: 1, height: 1 },
  dividerText: { fontFamily: FONT_BOLD, fontSize: 10, includeFontPadding: false },
  dividerRowReg: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 8 },
  dividerTextReg: { fontFamily: FONT_BOLD, fontSize: 10, includeFontPadding: false },

  /* ===== GOOGLE BTN ===== */
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  googleG: { fontFamily: FONT_BOLD, fontSize: 16, includeFontPadding: false },
  googleBtnText: { fontFamily: FONT_BOLD, fontSize: 13, includeFontPadding: false },
  googleDisabled: { color: '#94A3B8', fontFamily: FONT_REGULAR, fontSize: 12 },

  /* Register-specific Google btn */
  googleBtnReg: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  googleGReg: { fontFamily: FONT_BOLD, fontSize: 16, includeFontPadding: false },
  googleBtnTextReg: { fontFamily: FONT_BOLD, fontSize: 13, includeFontPadding: false },
  googleVerifiedPillReg: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#0F766E',
  },
  googleVerifiedTextReg: { fontFamily: FONT_BOLD, fontSize: 12, flex: 1, color: '#FFFFFF' },

  bioLoginBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1.5,
  },
  bioLoginBtnText: {
    fontFamily: FONT_BOLD,
    fontSize: 13,
    includeFontPadding: false,
  },
  regAvatarCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  regAvatarImg: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: '#0F766E',
  },
  regAvatarPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  regAvatarSyncBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  regAvatarSyncText: {
    fontFamily: FONT_BOLD,
    fontSize: 10,
  },
  regAvatarChangeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  regAvatarChangeText: {
    fontFamily: FONT_SEMIBOLD,
    fontSize: 12,
  },
  versionFooterText: {
    textAlign: 'center',
    fontFamily: FONT_REGULAR,
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 16,
    marginBottom: 8,
  },

  /* ===== LOGGED-IN USER ===== */
  /* Hero Header */
  heroHeaderGradient: {
    paddingHorizontal: 16,
    paddingBottom: 18,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    marginBottom: 14,
  },
  heroHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  heroAvatarBox: {
    width: 56,
    height: 56,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroAvatarImg: {
    width: 56,
    height: 56,
    borderRadius: 16,
  },
  heroAvatarPlaceholder: {
    width: 56,
    height: 56,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  verifiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16,185,129,0.2)',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  verifiedText: { color: '#6EE7B7', fontFamily: FONT_SEMIBOLD, fontSize: 10 },
  heroShopTitle: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 17,
    lineHeight: 22,
    includeFontPadding: false,
  },
  heroContact: {
    color: '#CBD5E1',
    fontFamily: FONT_REGULAR,
    fontSize: 12,
    marginTop: 2,
  },
  heroPhone: {
    color: '#E2E8F0',
    fontFamily: FONT_SEMIBOLD,
    fontSize: 12,
  },
  heroEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  heroEditText: { color: '#FFFFFF', fontFamily: FONT_SEMIBOLD, fontSize: 11 },

  /* Credit Card */
  creditCard: {
    borderRadius: 16,
    padding: 16,
    marginHorizontal: 16,
    marginBottom: 16,
  },
  creditTopRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  creditLabel: { fontFamily: FONT_SEMIBOLD, fontSize: 11 },
  creditVal: { fontFamily: FONT_BOLD, fontSize: 16, marginTop: 2 },

  cashPrepaidCard: {
    borderRadius: 16,
    padding: 20,
    marginHorizontal: 16,
    marginBottom: 16,
  },
  cashPrepaidHeader: { marginBottom: 12 },
  cashPrepaidTitle: { fontFamily: FONT_BOLD, fontSize: 16 },
  cashPrepaidDesc: { fontFamily: FONT_REGULAR, fontSize: 12 },
  cashPrepaidBody: { marginBottom: 16 },

  whatsappBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0D9488',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignSelf: 'flex-start',
  },
  whatsappText: { color: '#FFFFFF', fontFamily: FONT_BOLD, fontSize: 11 },

  /* KYC Grid */
  kycGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 16,
    paddingBottom: 6,
  },
  kycGridItem: {
    width: '48.2%',
    padding: 14,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(15, 23, 42, 0.08)',
    shadowColor: '#07223B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  kycItemContent: {
    flexDirection: 'column',
    gap: 4,
  },
  kycItemLabel: { fontFamily: FONT_SEMIBOLD, fontSize: 10, textTransform: 'uppercase' },
  kycItemValue: { fontFamily: FONT_BOLD, fontSize: 13 },
  kycItemStatus: { fontFamily: FONT_REGULAR, fontSize: 10, marginTop: 1 },

  /* View Doc Button */
  viewDocBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  viewDocText: { fontFamily: FONT_BOLD, fontSize: 12, color: '#059669' },

  /* Account Actions */
  actionGroup: {
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  actionRowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  prefLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  prefText: { fontFamily: FONT_SEMIBOLD, fontSize: 13 },
  prefAction: { fontFamily: FONT_BOLD, fontSize: 13, color: '#0F766E' },

  /* Modal */
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  modalCard: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '85%',
  },
  modalCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  modalCardTitle: { fontFamily: FONT_BOLD, fontSize: 16 },
  modalCloseBtn: { padding: 4 },
  modalCardBody: { padding: 16, gap: 14 },
  modalBtnRow: { flexDirection: 'row', gap: 10, marginTop: 8 },

  previewModalCard: {
    marginHorizontal: 20,
    padding: 20,
    borderRadius: 18,
    borderWidth: 1,
    gap: 14,
  },
  modalTitle: { fontFamily: FONT_BOLD, fontSize: 17 },
  modalBody: { fontFamily: FONT_REGULAR, fontSize: 13, lineHeight: 20 },
  closeBtn: { padding: 4 },

  pdfPreviewBox: {
    height: 220,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    paddingHorizontal: 16,
  },
  previewImage: {
    width: '100%',
    height: 360,
    borderRadius: 12,
    backgroundColor: '#07111E',
  },

  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginBottom: 8,
  },

  /* Input wrap */
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    minHeight: 48,
  },
  input: { flex: 1, fontFamily: FONT_REGULAR, fontSize: 13 },

  /* Doc uploader */
  docBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  docLabel: { fontFamily: FONT_BOLD, fontSize: 12 },
  docSub: { fontFamily: FONT_REGULAR, fontSize: 11, marginTop: 2 },
  uploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 9,
    flexShrink: 0,
  },
  uploadBtnText: { fontFamily: FONT_BOLD, fontSize: 11, includeFontPadding: false },

  /* Terms */
  termsRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginTop: 2 },
  termsCheckBtn: { paddingTop: 2 },
  termsText: { flex: 1, fontFamily: FONT_REGULAR, fontSize: 12, lineHeight: 18 },

  /* Profile Top */
  profileTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatarCircle: { width: 52, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  shopTitle: { fontFamily: FONT_BOLD, fontSize: 16, textAlign: 'center' },
  contactSub: { fontFamily: FONT_REGULAR, fontSize: 12, textAlign: 'center', marginTop: 4 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  statusBadgeText: { fontFamily: FONT_BOLD, fontSize: 11, includeFontPadding: false },
  creditBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  metaList: { gap: 5 },
  metaRow: { fontFamily: FONT_REGULAR, fontSize: 12 },
  sectionTitle: { fontFamily: FONT_BOLD, fontSize: 15, paddingHorizontal: 16, marginBottom: 12 },
  prefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },

  /* Card */
  card: {
    borderRadius: 16,
    marginHorizontal: 16,
    marginBottom: 16,
    overflow: 'hidden',
  },
  scrollBody: { paddingBottom: 112 },
  iconPillInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 50,
  },
  iconPillInput: {
    flex: 1,
    fontFamily: FONT_REGULAR,
    fontSize: 14,
    paddingVertical: 0,
  },

  /* Row 2 */
  row2: { flexDirection: 'row', gap: 10 },

  /* Action Buttons */
  primaryBtn: {
    paddingVertical: 13,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontFamily: FONT_BOLD, fontSize: 14, includeFontPadding: false },
  secondaryBtn: {
    paddingVertical: 13,
    paddingHorizontal: 18,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: { fontFamily: FONT_BOLD, fontSize: 14, includeFontPadding: false },

  toastPill: {
    position: 'absolute',
    left: 14,
    right: 14,
    backgroundColor: '#0F766E',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 6,
  },
  toastText: { color: '#FFFFFF', fontFamily: FONT_BOLD, fontSize: 12.5, flex: 1 },
  toastBtn: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  toastBtnText: { color: '#FFFFFF', fontFamily: FONT_BOLD, fontSize: 11.5 },

  adminEntryLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    marginHorizontal: 16,
  },
  adminEntryText: { fontFamily: FONT_BOLD, fontSize: 13 },

  forgotLink: { marginTop: 12, paddingVertical: 4 },
  formSub: { fontFamily: FONT_REGULAR, fontSize: 11, marginTop: 4 },
});