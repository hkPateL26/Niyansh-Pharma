import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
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
  X,
  ExternalLink,
} from 'lucide-react-native';
import { apiClient } from '../../src/api/client';
import { AuthUser, useAuth } from '../../src/context/AuthContext';
import { useTheme } from '../../src/context/ThemeContext';
import { SUPPORTED_LANGUAGES, useLanguage } from '../../src/context/LanguageContext';
import { formatCurrency } from '../../src/shared/formatters';
import { triggerLightHaptic, triggerSelectionHaptic, triggerSuccessHaptic } from '../../src/utils/haptics';
import { CreditLimitBar } from '../../src/components/CreditLimitBar';

WebBrowser.maybeCompleteAuthSession();

const FONT_REGULAR = 'PlusJakartaSans_400Regular';
const FONT_SEMIBOLD = 'PlusJakartaSans_600SemiBold';
const FONT_BOLD = 'PlusJakartaSans_700Bold';

type AuthMode = 'login' | 'register' | 'forgot' | 'pending-approval' | 'rejected';
type DocKey = 'gstinDoc' | 'panDoc' | 'drugLicense1Doc' | 'drugLicense2Doc';

interface UploadedDocState {
  url: string;
  filename: string;
  uploading: boolean;
}

const GOOGLE_WEB_CLIENT_ID = (process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '').trim();
const GOOGLE_ANDROID_CLIENT_ID = (process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || '').trim();
const HAS_WEB_CLIENT = Boolean(GOOGLE_WEB_CLIENT_ID && !GOOGLE_WEB_CLIENT_ID.includes('your-web-client-id'));
const HAS_ANDROID_CLIENT = Boolean(
  GOOGLE_ANDROID_CLIENT_ID && !GOOGLE_ANDROID_CLIENT_ID.includes('your-android-client-id')
);

function resolveMediaUrl(url?: string): string {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('file://') || url.startsWith('data:')) {
    return url;
  }
  return `https://niyanshpharma.com${url.startsWith('/') ? '' : '/'}${url}`;
}
const IS_GOOGLE_CONFIGURED = HAS_WEB_CLIENT || HAS_ANDROID_CLIENT;

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user, token, isAuthenticated, isLoading: authLoading, signIn, signOut, refreshProfile } = useAuth();
  const { colors, isDark } = useTheme();
  const { language, t } = useLanguage();

  useEffect(() => {
    if (isAuthenticated && user && !user.panDoc && !user.drugLicense1Doc) {
      refreshProfile();
    }
  }, [isAuthenticated, user?._id]);

  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [regStep, setRegStep] = useState<1 | 2>(1);
  const [forgotStep, setForgotStep] = useState<1 | 2 | 3>(1);

  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // T&C and 24-Hour Confirmation Popup Modals
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [termsModalVisible, setTermsModalVisible] = useState(false);
  const [approvalPopupVisible, setApprovalPopupVisible] = useState(false);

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

  // Login State
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Forgot Password State
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotOtp, setForgotOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // 2-Step Registration State
  const [googleId, setGoogleId] = useState('');
  const [regForm, setRegForm] = useState({
    name: '',
    companyName: '',
    email: '',
    phone: '',
    password: '',
    address: '',
    city: '',
    state: 'Gujarat',
    pincode: '',
    gstin: '',
    pan: '',
    drugLicense1: '',
    drugLicense2: '',
  });

  const [docs, setDocs] = useState<Record<DocKey, UploadedDocState>>({
    gstinDoc: { url: '', filename: '', uploading: false },
    panDoc: { url: '', filename: '', uploading: false },
    drugLicense1Doc: { url: '', filename: '', uploading: false },
    drugLicense2Doc: { url: '', filename: '', uploading: false },
  });

  const [pendingInfo, setPendingInfo] = useState<{ shopName?: string; email?: string }>({});
  const [rejectionReason, setRejectionReason] = useState('');
  const handledOAuthUrlRef = useRef<string>('');

  const MOBILE_OAUTH_CALLBACK = 'https://niyanshpharma.com/api/users/google-mobile-callback';
  const redirectUri = MOBILE_OAUTH_CALLBACK;

  const extractApiError = (err: unknown, fallback: string) => {
    const e = err as { response?: { data?: { message?: string } }; message?: string };
    return e?.response?.data?.message || e?.message || fallback;
  };

  const verifyGoogleWithBackend = async (idToken?: string, accessToken?: string) => {
    setGoogleLoading(true);
    setErrorMsg('');
    try {
      const res = await apiClient.post('/users/google-auth', { idToken, accessToken });
      if (res.data?.isNewUser && res.data?.googleProfile) {
        const gp = res.data.googleProfile as { name: string; email: string; googleId: string };
        triggerSuccessHaptic();
        setGoogleId(gp.googleId || 'google-oauth');
        setRegForm((prev) => ({
          ...prev,
          name: gp.name || prev.name,
          email: gp.email || prev.email,
        }));
        setAuthMode('register');
        setRegStep(1);
        setInfoMsg('Google verified! Complete your Store & KYC details below.');
      } else if (res.data?.token) {
        triggerSuccessHaptic();
        await signIn((res.data.user || res.data) as AuthUser);
      }
    } catch (err: unknown) {
      const resp = (err as { response?: { status?: number; data?: { status?: string; rejectionReason?: string; message?: string } } })?.response;
      if (resp?.status === 403 && resp.data?.status === 'pending') {
        setAuthMode('pending-approval');
      } else if (resp?.status === 403 && resp.data?.status === 'rejected') {
        setRejectionReason(resp.data?.rejectionReason || resp.data?.message || 'KYC Verification Failed');
        setAuthMode('rejected');
      } else {
        setErrorMsg(extractApiError(err, 'Google authentication failed.'));
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const parseOAuthTokensFromUrl = (url: string): { idToken?: string; accessToken?: string; error?: string } => {
    const queryPart = url.includes('?') ? url.split('?')[1].split('#')[0] : '';
    const hashPart = url.includes('#') ? url.split('#')[1] : '';
    const qParams = new URLSearchParams(queryPart);
    const hParams = new URLSearchParams(hashPart);
    return {
      idToken: hParams.get('id_token') || qParams.get('id_token') || undefined,
      accessToken: hParams.get('access_token') || qParams.get('access_token') || undefined,
      error: hParams.get('error_description') || hParams.get('error') || qParams.get('error_description') || qParams.get('error') || undefined,
    };
  };

  const handleOAuthRedirectUrl = async (url: string) => {
    if (!url || handledOAuthUrlRef.current === url) return;
    if (!url.includes('id_token=') && !url.includes('access_token=') && !url.includes('error=')) return;
    handledOAuthUrlRef.current = url;
    try {
      WebBrowser.dismissBrowser();
    } catch {
      // ignore
    }
    const { idToken, accessToken, error } = parseOAuthTokensFromUrl(url);
    if (error) {
      setGoogleLoading(false);
      setErrorMsg(`Google OAuth Error: ${error}`);
      Alert.alert('Google Sign-In Error', error);
      return;
    }
    if (idToken || accessToken) {
      await verifyGoogleWithBackend(idToken, accessToken);
    } else {
      setGoogleLoading(false);
      setErrorMsg('Google did not return an authentication token.');
    }
  };

  useEffect(() => {
    const sub = Linking.addEventListener('url', ({ url }) => {
      handleOAuthRedirectUrl(url);
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleGooglePress = async () => {
    triggerLightHaptic();
    setErrorMsg('');
    if (!HAS_WEB_CLIENT) {
      setErrorMsg(
        `Google Web Client ID is not set in .env. Redirect URI: ${redirectUri}`
      );
      return;
    }
    handledOAuthUrlRef.current = '';
    setGoogleLoading(true);
    try {
      const returnUrl = Linking.createURL('auth');
      const nonce = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const googleAuthUrl =
        `https://accounts.google.com/o/oauth2/v2/auth` +
        `?client_id=${encodeURIComponent(GOOGLE_WEB_CLIENT_ID)}` +
        `&redirect_uri=${encodeURIComponent(redirectUri)}` +
        `&response_type=${encodeURIComponent('token id_token')}` +
        `&scope=${encodeURIComponent('openid profile email')}` +
        `&state=${encodeURIComponent(returnUrl)}` +
        `&nonce=${encodeURIComponent(nonce)}` +
        `&prompt=select_account`;

      const res = await WebBrowser.openAuthSessionAsync(googleAuthUrl, returnUrl);
      if (res.type === 'success' && res.url) {
        await handleOAuthRedirectUrl(res.url);
      } else {
        setGoogleLoading(false);
        if (!handledOAuthUrlRef.current && res.type !== 'cancel' && res.type !== 'dismiss') {
          setInfoMsg(`Google Sign-In status: ${res.type}`);
        }
      }
    } catch (err: unknown) {
      setGoogleLoading(false);
      const msg = (err as Error)?.message || 'Failed to open Google Sign-In.';
      setErrorMsg(msg);
      Alert.alert('Google Auth Error', `${msg}\nRedirect URI: ${redirectUri}`);
    }
  };

  // --- LOGIN ---
  const handleLogin = async () => {
    setErrorMsg('');
    if (!loginEmail.trim() || !loginPassword) {
      setErrorMsg('Please enter email/mobile and password.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiClient.post('/users/login', {
        email: loginEmail.trim(),
        password: loginPassword,
        portal: 'chemist',
      });
      triggerSuccessHaptic();
      await signIn(res.data as AuthUser);
      setLoginPassword('');
    } catch (err: unknown) {
      const resp = (err as { response?: { status?: number; data?: { status?: string; message?: string } } })?.response;
      if (resp?.status === 403 && resp.data?.status === 'pending') {
        setPendingInfo({ email: loginEmail.trim() });
        setAuthMode('pending-approval');
      } else if (resp?.status === 403 && resp.data?.status === 'rejected') {
        setRejectionReason(resp.data?.message || 'Your chemist registration was rejected.');
        setAuthMode('rejected');
      } else {
        setErrorMsg(extractApiError(err, 'Login failed. Please check credentials.'));
      }
    } finally {
      setLoading(false);
    }
  };

  // --- FORGOT PASSWORD (3-STEP OTP) ---
  const handleForgotSendOtp = async () => {
    setErrorMsg('');
    setInfoMsg('');
    if (!forgotEmail.trim()) {
      setErrorMsg('Please enter your registered email address.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiClient.post('/users/forgot-password', { email: forgotEmail.trim() });
      triggerSuccessHaptic();
      setInfoMsg(res.data?.message || 'OTP sent to your registered email.');
      setForgotStep(2);
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Could not send reset OTP.'));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotVerifyOtp = async () => {
    setErrorMsg('');
    setInfoMsg('');
    if (!forgotOtp.trim()) {
      setErrorMsg('Please enter the verification code.');
      return;
    }
    setLoading(true);
    try {
      await apiClient.post('/users/verify-reset-code', {
        email: forgotEmail.trim(),
        otp: forgotOtp.trim(),
      });
      triggerSuccessHaptic();
      setInfoMsg('OTP verified. Enter your new password.');
      setForgotStep(3);
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Invalid or expired OTP code.'));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotResetPassword = async () => {
    setErrorMsg('');
    if (newPassword.length < 6) {
      setErrorMsg('New password must be at least 6 characters.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiClient.post('/users/reset-password', {
        email: forgotEmail.trim(),
        otp: forgotOtp.trim(),
        newPassword,
      });
      triggerSuccessHaptic();
      if (res.data?.token) {
        await signIn(res.data as AuthUser);
      } else {
        setAuthMode('login');
        setInfoMsg('Password updated. Please sign in.');
      }
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Failed to reset password.'));
    } finally {
      setLoading(false);
    }
  };

  // --- KYC DOCUMENT UPLOAD ---
  const uploadFileToServer = async (
    docKey: DocKey,
    uri: string,
    name: string,
    mimeType: string
  ) => {
    setDocs((prev) => ({ ...prev, [docKey]: { ...prev[docKey], uploading: true } }));
    setErrorMsg('');
    try {
      const formData = new FormData();
      formData.append('file', {
        uri,
        name,
        type: mimeType || 'image/jpeg',
      } as unknown as Blob);

      const res = await apiClient.post('/users/upload-doc', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 30000,
      });

      const uploadedUrl = res.data?.url || res.data?.dataUrl || '';
      if (!uploadedUrl) throw new Error('Upload succeeded without file URL');

      triggerSuccessHaptic();
      setDocs((prev) => ({
        ...prev,
        [docKey]: { url: uploadedUrl, filename: res.data?.filename || name, uploading: false },
      }));
    } catch (err) {
      setDocs((prev) => ({ ...prev, [docKey]: { ...prev[docKey], uploading: false } }));
      setErrorMsg(extractApiError(err, 'Document upload failed (max 5 MB JPG/PNG/PDF).'));
    }
  };

  const pickDocSource = (docKey: DocKey) => {
    triggerLightHaptic();
    Alert.alert('Upload KYC Document', 'Choose how to attach this document (Max 5 MB)', [
      {
        text: 'Take Photo (Camera)',
        onPress: async () => {
          const perm = await ImagePicker.requestCameraPermissionsAsync();
          if (!perm.granted) {
            setErrorMsg('Camera permission is required to capture KYC documents.');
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
              asset.mimeType || 'image/jpeg'
            );
          }
        },
      },
      {
        text: 'Photo Gallery',
        onPress: async () => {
          const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
          if (!perm.granted) {
            setErrorMsg('Gallery permission is required to select images.');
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
              asset.mimeType || 'image/jpeg'
            );
          }
        },
      },
      {
        text: 'Pick PDF / File',
        onPress: async () => {
          const result = await DocumentPicker.getDocumentAsync({
            type: ['application/pdf', 'image/*'],
            copyToCacheDirectory: true,
          });
          if (!result.canceled && result.assets[0]) {
            const asset = result.assets[0];
            await uploadFileToServer(
              docKey,
              asset.uri,
              asset.name || `${docKey}.pdf`,
              asset.mimeType || 'application/pdf'
            );
          }
        },
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const handleGstinChange = (val: string) => {
    const upper = val.toUpperCase();
    setRegForm((prev) => {
      const next = { ...prev, gstin: upper };
      if (upper.length >= 12 && (!prev.pan || prev.pan === prev.gstin.substring(2, 12))) {
        next.pan = upper.substring(2, 12);
      }
      return next;
    });
  };

  const handleNextRegStep = () => {
    setErrorMsg('');
    if (!regForm.companyName.trim() || !regForm.name.trim() || !regForm.email.trim()) {
      setErrorMsg('Store Name, Contact Name, and Email are required.');
      return;
    }
    const digits = regForm.phone.replace(/\D/g, '');
    if (digits.length !== 10) {
      setErrorMsg('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (!googleId && regForm.password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }
    triggerLightHaptic();
    setRegStep(2);
  };

  const handleRegisterSubmit = async () => {
    setErrorMsg('');
    if (!regForm.pan.trim() || regForm.pan.trim().length !== 10) {
      setErrorMsg('Valid 10-character PAN Number is required.');
      return;
    }
    if (!docs.panDoc.url) {
      setErrorMsg('Please upload your PAN Card document.');
      return;
    }
    if (!regForm.drugLicense1.trim() || !docs.drugLicense1Doc.url) {
      setErrorMsg('Drug License 1 (Form 20) number and document are required.');
      return;
    }
    if (!regForm.drugLicense2.trim() || !docs.drugLicense2Doc.url) {
      setErrorMsg('Drug License 2 (Form 21) number and document are required.');
      return;
    }
    if (!acceptedTerms) {
      setErrorMsg('Please accept the B2B Terms & Conditions and Privacy Policy.');
      return;
    }

    setLoading(true);
    try {
      await apiClient.post('/users/register', {
        name: regForm.name.trim(),
        companyName: regForm.companyName.trim(),
        email: regForm.email.trim(),
        phone: regForm.phone.replace(/\D/g, ''),
        ...(regForm.password ? { password: regForm.password } : {}),
        ...(googleId ? { googleId } : {}),
        address: regForm.address.trim(),
        city: regForm.city.trim(),
        state: regForm.state.trim(),
        pincode: regForm.pincode.trim(),
        gstin: regForm.gstin.trim().toUpperCase(),
        pan: regForm.pan.trim().toUpperCase(),
        drugLicense1: regForm.drugLicense1.trim(),
        drugLicense2: regForm.drugLicense2.trim(),
        gstinDoc: docs.gstinDoc.url,
        panDoc: docs.panDoc.url,
        drugLicense1Doc: docs.drugLicense1Doc.url,
        drugLicense2Doc: docs.drugLicense2Doc.url,
      });
      triggerSuccessHaptic();
      setPendingInfo({ shopName: regForm.companyName, email: regForm.email });
      setApprovalPopupVisible(true);
      setAuthMode('pending-approval');
    } catch (err) {
      setErrorMsg(extractApiError(err, 'Registration failed. Please check all fields.'));
    } finally {
      setLoading(false);
    }
  };

  if (authLoading) {
    return (
      <View style={[styles.centerScreen, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.teal} />
      </View>
    );
  }

  // --- LOGGED IN PROFILE VIEW ---
  if (isAuthenticated && user) {
    const isApproved = user.isApproved !== false && user.status !== 'pending';
    const creditLimit = Number(user.creditLimit || 0);
    const avatarUri = resolveMediaUrl(user.avatar);

    const handlePickAvatar = async (source: 'camera' | 'gallery') => {
      try {
        if (source === 'camera') {
          const perm = await ImagePicker.requestCameraPermissionsAsync();
          if (!perm.granted) {
            Alert.alert('Permission Required', 'Camera permission is needed to take a photo.');
            return;
          }
        } else {
          const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
          if (!perm.granted) {
            Alert.alert('Permission Required', 'Gallery permission is needed to select a photo.');
            return;
          }
        }
        const pickerRes =
          source === 'camera'
            ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7, allowsEditing: true, aspect: [1, 1] })
            : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, allowsEditing: true, aspect: [1, 1] });
        if (pickerRes.canceled || !pickerRes.assets?.[0]) return;
        const asset = pickerRes.assets[0];
        setAvatarUploading(true);
        const formData = new FormData();
        formData.append('file', {
          uri: asset.uri,
          name: asset.fileName || `avatar_${Date.now()}.jpg`,
          type: asset.mimeType || 'image/jpeg',
        } as unknown as Blob);
        const uploadRes = await apiClient.post('/users/upload-doc', formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        const uploadedUrl = uploadRes.data?.url || uploadRes.data?.fileUrl || uploadRes.data?.path;
        if (uploadedUrl) {
          await apiClient.put(
            '/users/profile',
            { avatar: uploadedUrl },
            token ? { headers: { Authorization: `Bearer ${token}` } } : undefined
          );
          await signIn({ ...user, token: token || user.token, avatar: uploadedUrl });
          triggerSuccessHaptic();
        }
      } catch (err: unknown) {
        const msg =
          (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          'Failed to update profile photo.';
        Alert.alert('Upload Failed', msg);
      } finally {
        setAvatarUploading(false);
      }
    };

    const promptAvatarSource = () => {
      triggerLightHaptic();
      Alert.alert('Update Shop / Profile Photo', 'Choose an image source', [
        { text: 'Camera', onPress: () => handlePickAvatar('camera') },
        { text: 'Gallery', onPress: () => handlePickAvatar('gallery') },
        { text: 'Cancel', style: 'cancel' },
      ]);
    };

    const handleConfirmLogout = () => {
      triggerLightHaptic();
      Alert.alert('Logout', 'Are you sure you want to sign out of your Chemist account?', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Logout',
          style: 'destructive',
          onPress: () => {
            signOut();
          },
        },
      ]);
    };

    const handleConfirmDeleteAccount = async () => {
      triggerLightHaptic();
      const { confirmed } = await new Promise<{ confirmed: boolean }>((resolve) => {
        Alert.alert(
          'Delete Account',
          'Are you sure you want to permanently delete your chemist account? This action cannot be undone. Your profile data will be anonymised and removed from our system.',
          [
            { text: 'Cancel', style: 'cancel', onPress: () => resolve({ confirmed: false }) },
            {
              text: 'Delete My Account',
              style: 'destructive',
              onPress: () => resolve({ confirmed: true }),
            },
          ]
        );
      });
      if (!confirmed) return;

      setLoading(true);
      try {
        await apiClient.delete('/users/me');
        await AsyncStorage.clear();
        await signOut();
        Alert.alert('Account Deleted', 'Your account has been permanently deleted. You will be logged out.', [
          { text: 'OK', onPress: () => {} },
        ]);
      } catch (err: any) {
        const msg = err?.response?.data?.message || err?.message || 'Failed to delete account';
        Alert.alert('Delete Failed', msg);
      } finally {
        setLoading(false);
      }
    };

    const openEditProfileModal = () => {
      triggerLightHaptic();
      setEditForm({
        name: user.name || '',
        phone: user.phone || '',
        address: user.address || '',
        city: user.city || '',
        pincode: user.pincode || '',
      });
      setEditModalVisible(true);
    };

    const handleSaveProfile = async () => {
      if (!editForm.name.trim()) {
        Alert.alert('Validation', 'Owner / Contact Name is required.');
        return;
      }
      const cleanPhone = editForm.phone.replace(/\D/g, '').slice(-10);
      if (cleanPhone && cleanPhone.length !== 10) {
        Alert.alert('Validation', 'Phone number must be exactly 10 digits.');
        return;
      }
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
        Alert.alert('Updated', 'Profile details saved successfully.');
      } catch (err: unknown) {
        const msg =
          (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          'Unable to update profile.';
        Alert.alert('Error', msg);
      } finally {
        setSavingProfile(false);
      }
    };

    const handleChangePassword = async () => {
      if (pwdNew.length < 6) {
        Alert.alert('Validation', 'New password must be at least 6 characters.');
        return;
      }
      if (pwdNew !== pwdConfirm) {
        Alert.alert('Validation', 'Passwords do not match.');
        return;
      }
      setSavingPassword(true);
      try {
        await apiClient.put(
          '/users/profile',
          { password: pwdNew },
          token ? { headers: { Authorization: `Bearer ${token}` } } : undefined
        );
        triggerSuccessHaptic();
        setPwdNew('');
        setPwdConfirm('');
        setPasswordModalVisible(false);
        Alert.alert('Success', 'Password updated successfully.');
      } catch (err: unknown) {
        const msg =
          (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
          'Unable to update password.';
        Alert.alert('Error', msg);
      } finally {
        setSavingPassword(false);
      }
    };

    const handleDeleteAccount = () => {
      triggerLightHaptic();
      Alert.alert(
        t('mobile.profile.deleteAccountTitle', 'Delete Account?'),
        t(
          'mobile.profile.deleteAccountMsg',
          'This will permanently delete your chemist profile and pending data. This action cannot be undone.'
        ),
        [
          { text: t('mobile.common.cancel', 'Cancel'), style: 'cancel' },
          {
            text: t('mobile.profile.confirmDelete', 'Delete Forever'),
            style: 'destructive',
            onPress: async () => {
              try {
                await apiClient.delete(
                  '/users/me',
                  token ? { headers: { Authorization: `Bearer ${token}` } } : undefined
                );
                await signOut();
                await AsyncStorage.clear().catch(() => {});
                triggerSuccessHaptic();
                Alert.alert('Account Deleted', 'Your account and profile data have been permanently removed.');
              } catch (err: unknown) {
                const msg =
                  (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
                  'Unable to delete account right now. Please email info@niyanshpharma.com.';
                Alert.alert('Delete Failed', msg);
              }
            },
          },
        ]
      );
    };

    const kycDocsList = [
      { key: 'panDoc', label: 'PAN Card', url: user.panDoc || user.documents?.panDoc || '' },
      { key: 'drugLicense1Doc', label: 'DL Form 20', url: user.drugLicense1Doc || user.documents?.drugLicense1Doc || '' },
      { key: 'drugLicense2Doc', label: 'DL Form 21', url: user.drugLicense2Doc || user.documents?.drugLicense2Doc || '' },
      { key: 'gstinDoc', label: 'GSTIN Doc', url: user.gstinDoc || user.documents?.gstinDoc || '' },
    ];

    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <View style={[styles.header, { backgroundColor: colors.primaryNavy, paddingTop: insets.top + 12 }]}>
          <View style={styles.headerRow}>
            <TouchableOpacity onPress={promptAvatarSource} style={styles.headerAvatarWrap} disabled={avatarUploading}>
              {avatarUri ? (
                <Image source={{ uri: avatarUri }} style={styles.headerAvatarImg} contentFit="cover" />
              ) : (
                <View style={styles.headerAvatarPlaceholder}>
                  <Building2 color="#2DD4BF" size={22} />
                </View>
              )}
              <View style={styles.headerCameraBadge}>
                {avatarUploading ? (
                  <ActivityIndicator size={10} color="#FFFFFF" />
                ) : (
                  <Camera color="#FFFFFF" size={10} />
                )}
              </View>
            </TouchableOpacity>

            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text allowFontScaling={false} style={styles.headerTitle}>
                {t('mobile.profile.chemistProfile', 'Chemist Profile')}
              </Text>
              <Text allowFontScaling={false} style={styles.headerSub} numberOfLines={1}>
                {user.companyName || user.shopName || user.name}
              </Text>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TouchableOpacity
                onPress={() => {
                  triggerLightHaptic();
                  refreshProfile();
                }}
                style={styles.iconCircle}
              >
                <RefreshCw color="#2DD4BF" size={17} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleConfirmLogout}
                style={[styles.iconCircle, { backgroundColor: 'rgba(220,38,38,0.2)' }]}
              >
                <LogOut color="#FCA5A5" size={17} />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
          {/* Card 1: Shop & Credit */}
          <Surface elevation={1} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.profileTop}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.shopTitle, { color: colors.text }]}>
                  {user.companyName || user.shopName || 'Chemist Store'}
                </Text>
                <Text style={[styles.contactSub, { color: colors.textMuted }]}>
                  {user.name} • {user.email}
                </Text>
                <Text style={[styles.contactSub, { color: colors.textMuted, marginTop: 2 }]}>
                  Phone: {user.phone || 'N/A'}
                </Text>
              </View>
              <View
                style={[
                  styles.statusBadge,
                  { backgroundColor: isApproved ? 'rgba(5,150,105,0.14)' : colors.amberBg },
                ]}
              >
                <Text
                  allowFontScaling={false}
                  style={[styles.statusBadgeText, { color: isApproved ? '#059669' : colors.amber }]}
                >
                  {isApproved ? t('mobile.profile.approved', 'Approved') : t('mobile.profile.pending', 'Pending')}
                </Text>
              </View>
            </View>

            <View style={[styles.creditBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <View>
                    <Text allowFontScaling={false} style={[styles.creditLabel, { color: colors.textMuted }]}>
                      {t('mobile.profile.creditLimit', 'Credit Limit')}
                    </Text>
                    <Text allowFontScaling={false} style={[styles.creditVal, { color: colors.teal }]}>
                      {formatCurrency(creditLimit, language)}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text allowFontScaling={false} style={[styles.creditLabel, { color: colors.textMuted }]}>
                      {t('mobile.profile.billingStatus', 'Billing Status')}
                    </Text>
                    <Text
                      allowFontScaling={false}
                      style={[styles.creditVal, { color: user.billingHold ? '#DC2626' : '#059669' }]}
                    >
                      {user.billingHold ? t('mobile.profile.onHold', 'On Hold') : t('mobile.profile.active', 'Active')}
                    </Text>
                  </View>
                </View>
                <CreditLimitBar
                  creditLimit={creditLimit}
                  usedAmount={0}
                  isDark={isDark}
                  trackColor={colors.border}
                  textMutedColor={colors.textMuted}
                />
              </View>
            </View>
          </Surface>

          {/* Card 2: KYC Numbers & Uploaded Documents */}
          <Surface elevation={1} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text allowFontScaling={false} style={[styles.sectionTitle, { color: colors.text }]}>
              {t('mobile.profile.kycNumbersDocs', 'KYC Numbers & Documents')}
            </Text>

            <View style={styles.kycNumbersGrid}>
              <View style={[styles.kycNumBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                <Text allowFontScaling={false} style={[styles.kycNumLabel, { color: colors.textMuted }]}>PAN</Text>
                <Text allowFontScaling={false} style={[styles.kycNumVal, { color: colors.text }]}>
                  {user.pan || 'N/A'}
                </Text>
              </View>
              <View style={[styles.kycNumBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                <Text allowFontScaling={false} style={[styles.kycNumLabel, { color: colors.textMuted }]}>GSTIN</Text>
                <Text allowFontScaling={false} style={[styles.kycNumVal, { color: colors.text }]}>
                  {user.gstin || 'Not provided'}
                </Text>
              </View>
              <View style={[styles.kycNumBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                <Text allowFontScaling={false} style={[styles.kycNumLabel, { color: colors.textMuted }]}>DL Form 20</Text>
                <Text allowFontScaling={false} style={[styles.kycNumVal, { color: colors.text }]}>
                  {user.drugLicense1 || user.drugLicense || 'N/A'}
                </Text>
              </View>
              <View style={[styles.kycNumBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                <Text allowFontScaling={false} style={[styles.kycNumLabel, { color: colors.textMuted }]}>DL Form 21</Text>
                <Text allowFontScaling={false} style={[styles.kycNumVal, { color: colors.text }]}>
                  {user.drugLicense2 || 'N/A'}
                </Text>
              </View>
            </View>

            <View style={{ gap: 8 }}>
              {kycDocsList.map((doc) => {
                const resolved = resolveMediaUrl(doc.url);
                const hasDoc = Boolean(resolved);
                return (
                  <View
                    key={doc.key}
                    style={[
                      styles.docRowCard,
                      { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text allowFontScaling={false} style={[styles.docLabel, { color: colors.text }]}>
                        {doc.label}
                      </Text>
                      <Text
                        allowFontScaling={false}
                        style={[styles.docSub, { color: hasDoc ? '#059669' : colors.textMuted }]}
                      >
                        {hasDoc ? (isApproved ? 'Uploaded • Verified' : 'Uploaded') : 'Not uploaded'}
                      </Text>
                    </View>
                    {hasDoc && (
                      <TouchableOpacity
                        onPress={() => {
                          triggerLightHaptic();
                          setPreviewDoc({ label: doc.label, url: resolved });
                        }}
                        style={[styles.viewDocBtn, { backgroundColor: colors.badgeTealBg }]}
                      >
                        <Eye color={colors.teal} size={14} />
                        <Text allowFontScaling={false} style={[styles.viewDocText, { color: colors.teal }]}>
                          View
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                );
              })}
            </View>
          </Surface>

          {/* Card 3: Account Actions */}
          <Surface elevation={1} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text allowFontScaling={false} style={[styles.sectionTitle, { color: colors.text }]}>
              {t('mobile.profile.accountActions', 'Account Actions')}
            </Text>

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

            <TouchableOpacity
              onPress={() => {
                triggerLightHaptic();
                setPwdNew('');
                setPwdConfirm('');
                setPasswordModalVisible(true);
              }}
              style={[styles.actionRowBtn, { borderColor: colors.border }]}
            >
              <View style={styles.prefLeft}>
                <KeyRound color={colors.amber} size={18} />
                <Text allowFontScaling={false} style={[styles.prefText, { color: colors.text }]}>
                  {t('mobile.profile.changePassword', 'Change Password')}
                </Text>
              </View>
              <Text allowFontScaling={false} style={[styles.prefAction, { color: colors.teal }]}>
                {t('mobile.profile.update', 'Update')}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleDeleteAccount}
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
          </Surface>
        </ScrollView>

        {/* Full-screen Document Preview Modal */}
        <Portal>
          <Modal
            visible={Boolean(previewDoc)}
            onDismiss={() => setPreviewDoc(null)}
            contentContainerStyle={[
              styles.previewModalCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.previewHeader}>
              <Text allowFontScaling={false} style={[styles.modalTitle, { color: colors.text }]}>
                {previewDoc?.label || 'Document'}
              </Text>
              <TouchableOpacity onPress={() => setPreviewDoc(null)} style={styles.closeBtn}>
                <X color={colors.text} size={20} />
              </TouchableOpacity>
            </View>
            {previewDoc?.url && previewDoc.url.toLowerCase().includes('.pdf') ? (
              <View style={styles.pdfPreviewBox}>
                <FileText color={colors.teal} size={42} />
                <Text allowFontScaling={false} style={[styles.modalBody, { color: colors.textMuted, textAlign: 'center' }]}>
                  PDF documents open externally in your device viewer.
                </Text>
                <TouchableOpacity
                  onPress={() => Linking.openURL(previewDoc.url)}
                  style={[styles.primaryBtn, { backgroundColor: colors.teal, paddingHorizontal: 20 }]}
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

        {/* Edit Profile Details Modal */}
        <Portal>
          <Modal
            visible={editModalVisible}
            onDismiss={() => setEditModalVisible(false)}
            contentContainerStyle={[
              styles.modalCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.previewHeader}>
              <Text allowFontScaling={false} style={[styles.modalTitle, { color: colors.text }]}>
                Edit Profile Details
              </Text>
              <TouchableOpacity onPress={() => setEditModalVisible(false)} style={styles.closeBtn}>
                <X color={colors.text} size={20} />
              </TouchableOpacity>
            </View>
            <View style={{ gap: 10 }}>
              <TextInput
                placeholder="Contact Person Name *"
                placeholderTextColor={colors.textMuted}
                value={editForm.name}
                onChangeText={(v) => setEditForm((p) => ({ ...p, name: v }))}
                style={[styles.modalInput, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }]}
              />
              <TextInput
                placeholder="10-Digit Phone"
                placeholderTextColor={colors.textMuted}
                value={editForm.phone}
                onChangeText={(v) => setEditForm((p) => ({ ...p, phone: v }))}
                keyboardType="phone-pad"
                style={[styles.modalInput, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }]}
              />
              <TextInput
                placeholder="Shop Address"
                placeholderTextColor={colors.textMuted}
                value={editForm.address}
                onChangeText={(v) => setEditForm((p) => ({ ...p, address: v }))}
                style={[styles.modalInput, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }]}
              />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <TextInput
                  placeholder="City"
                  placeholderTextColor={colors.textMuted}
                  value={editForm.city}
                  onChangeText={(v) => setEditForm((p) => ({ ...p, city: v }))}
                  style={[styles.modalInput, { flex: 1, backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }]}
                />
                <TextInput
                  placeholder="Pincode"
                  placeholderTextColor={colors.textMuted}
                  value={editForm.pincode}
                  onChangeText={(v) => setEditForm((p) => ({ ...p, pincode: v }))}
                  keyboardType="numeric"
                  style={[styles.modalInput, { flex: 1, backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }]}
                />
              </View>
            </View>
            <TouchableOpacity
              onPress={handleSaveProfile}
              disabled={savingProfile}
              style={[styles.primaryBtn, { backgroundColor: colors.teal }]}
            >
              {savingProfile ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text allowFontScaling={false} style={styles.primaryBtnText}>
                  Save Changes
                </Text>
              )}
            </TouchableOpacity>
          </Modal>
        </Portal>

        {/* Change Password Modal */}
        <Portal>
          <Modal
            visible={passwordModalVisible}
            onDismiss={() => setPasswordModalVisible(false)}
            contentContainerStyle={[
              styles.modalCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.previewHeader}>
              <Text allowFontScaling={false} style={[styles.modalTitle, { color: colors.text }]}>
                Change Password
              </Text>
              <TouchableOpacity onPress={() => setPasswordModalVisible(false)} style={styles.closeBtn}>
                <X color={colors.text} size={20} />
              </TouchableOpacity>
            </View>
            <View style={{ gap: 10 }}>
              <TextInput
                placeholder="New Password (min 6 chars)"
                placeholderTextColor={colors.textMuted}
                value={pwdNew}
                onChangeText={setPwdNew}
                secureTextEntry
                style={[styles.modalInput, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }]}
              />
              <TextInput
                placeholder="Confirm New Password"
                placeholderTextColor={colors.textMuted}
                value={pwdConfirm}
                onChangeText={setPwdConfirm}
                secureTextEntry
                style={[styles.modalInput, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }]}
              />
            </View>
            <TouchableOpacity
              onPress={handleChangePassword}
              disabled={savingPassword}
              style={[styles.primaryBtn, { backgroundColor: colors.teal }]}
            >
              {savingPassword ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text allowFontScaling={false} style={styles.primaryBtnText}>
                  Update Password
                </Text>
              )}
            </TouchableOpacity>
          </Modal>
        </Portal>
      </View>
    );
  }

  // --- LOGGED OUT: LOGIN / REGISTER / FORGOT PASSWORD ---
  const renderInput = (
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
  );

  const renderDocUploader = (docKey: DocKey, label: string, required = true) => {
    const doc = docs[docKey];
    return (
      <View style={[styles.docBox, { backgroundColor: colors.surfaceAlt, borderColor: doc.url ? colors.teal : colors.border }]}>
        <View style={{ flex: 1 }}>
          <Text allowFontScaling={false} style={[styles.docLabel, { color: colors.text }]}>
            {label} {required ? '*' : '(Optional)'}
          </Text>
          <Text allowFontScaling={false} style={[styles.docSub, { color: doc.url ? colors.teal : colors.textMuted }]} numberOfLines={1}>
            {doc.uploading ? 'Uploading...' : doc.url ? `Uploaded: ${doc.filename}` : 'Camera, Gallery, or PDF (Max 5 MB)'}
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => pickDocSource(docKey)}
          disabled={doc.uploading}
          style={[styles.uploadBtn, { backgroundColor: doc.url ? colors.badgeTealBg : colors.teal }]}
        >
          {doc.uploading ? (
            <ActivityIndicator size="small" color={colors.teal} />
          ) : doc.url ? (
            <CheckCircle2 color={colors.teal} size={16} />
          ) : (
            <FileUp color="#FFFFFF" size={16} />
          )}
          <Text
            allowFontScaling={false}
            style={[styles.uploadBtnText, { color: doc.url ? colors.teal : '#FFFFFF' }]}
          >
            {doc.url ? 'Change' : 'Upload'}
          </Text>
        </TouchableOpacity>
      </View>
    );
  };

  const renderGoogleButton = () => (
    <TouchableOpacity
      disabled={googleLoading}
      onPress={handleGooglePress}
      activeOpacity={0.85}
      style={[styles.googleBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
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

  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.header, { backgroundColor: colors.primaryNavy, paddingTop: insets.top + 12 }]}>
        <View style={styles.headerRow}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                backgroundColor: '#FFFFFF',
                padding: 4,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Image
                source={require('../../assets/np-mark.png')}
                style={{ width: '100%', height: '100%' }}
                contentFit="contain"
              />
            </View>
            <View>
              <Text allowFontScaling={false} style={styles.headerTitle}>
                Chemist Portal
              </Text>
              <Text allowFontScaling={false} style={styles.headerSub}>
                B2B Wholesale Access & KYC
              </Text>
            </View>
          </View>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollBody} keyboardShouldPersistTaps="handled">
        {authMode === 'pending-approval' ? (
          <Surface elevation={1} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, alignItems: 'center', gap: 12 }]}>
            <View style={[styles.avatarCircle, { backgroundColor: colors.amberBg }]}>
              <Clock color={colors.amber} size={28} />
            </View>
            <Text style={[styles.shopTitle, { color: colors.text, textAlign: 'center' }]}>
              KYC Under 24-Hour Review
            </Text>
            <Text style={[styles.contactSub, { color: colors.textMedium, textAlign: 'center', lineHeight: 20 }]}>
              {pendingInfo.shopName ? `${pendingInfo.shopName}'s ` : 'Your '}Drug Licenses (Form 20 & 21) and KYC documents are under verification. Our Admin team will approve your account within 24 hours and send confirmation to {pendingInfo.email || 'your email'}.
            </Text>
            <TouchableOpacity
              onPress={() => {
                setAuthMode('login');
                setRegStep(1);
              }}
              style={[styles.primaryBtn, { backgroundColor: colors.teal, width: '100%' }]}
            >
              <Text allowFontScaling={false} style={styles.primaryBtnText}>
                Back to Login
              </Text>
            </TouchableOpacity>
          </Surface>
        ) : authMode === 'rejected' ? (
          <Surface elevation={1} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, alignItems: 'center', gap: 12 }]}>
            <View style={[styles.avatarCircle, { backgroundColor: 'rgba(220,38,38,0.12)' }]}>
              <AlertTriangle color="#DC2626" size={28} />
            </View>
            <Text style={[styles.shopTitle, { color: colors.text, textAlign: 'center' }]}>
              Registration Not Approved
            </Text>
            <Text style={[styles.contactSub, { color: colors.textMedium, textAlign: 'center', lineHeight: 20 }]}>
              {rejectionReason}
            </Text>
            <TouchableOpacity
              onPress={() => {
                setAuthMode('register');
                setRegStep(1);
                setErrorMsg('');
              }}
              style={[styles.primaryBtn, { backgroundColor: colors.teal, width: '100%' }]}
            >
              <Text allowFontScaling={false} style={styles.primaryBtnText}>
                Re-Register / Update KYC
              </Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setAuthMode('login')}>
              <Text allowFontScaling={false} style={[styles.forgotLink, { color: colors.teal }]}>
                Back to Login
              </Text>
            </TouchableOpacity>
          </Surface>
        ) : (
          <Surface elevation={1} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {authMode !== 'forgot' ? (
              <View style={[styles.modeSwitch, { backgroundColor: colors.surfaceAlt }]}>
                <TouchableOpacity
                  onPress={() => {
                    triggerSelectionHaptic();
                    setAuthMode('login');
                    setErrorMsg('');
                  }}
                  style={[styles.modeTab, authMode === 'login' && { backgroundColor: colors.teal }]}
                >
                  <Text
                    allowFontScaling={false}
                    style={[styles.modeTabText, { color: authMode === 'login' ? '#FFFFFF' : colors.textMedium }]}
                  >
                    Login
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    triggerSelectionHaptic();
                    setAuthMode('register');
                    setErrorMsg('');
                  }}
                  style={[styles.modeTab, authMode === 'register' && { backgroundColor: colors.teal }]}
                >
                  <Text
                    allowFontScaling={false}
                    style={[styles.modeTabText, { color: authMode === 'register' ? '#FFFFFF' : colors.textMedium }]}
                  >
                    KYC Register
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                onPress={() => {
                  setAuthMode('login');
                  setForgotStep(1);
                  setErrorMsg('');
                }}
                style={styles.backLink}
              >
                <ArrowLeft color={colors.teal} size={16} />
                <Text allowFontScaling={false} style={[styles.backLinkText, { color: colors.teal }]}>
                  Back to Login
                </Text>
              </TouchableOpacity>
            )}

            {errorMsg ? (
              <View style={styles.errorBanner}>
                <Text style={styles.errorBannerText}>{errorMsg}</Text>
              </View>
            ) : null}

            {infoMsg ? (
              <View style={[styles.infoBanner, { backgroundColor: colors.badgeTealBg }]}>
                <Text style={[styles.infoBannerText, { color: colors.teal }]}>{infoMsg}</Text>
              </View>
            ) : null}

            {/* LOGIN FORM */}
            {authMode === 'login' && (
              <View style={styles.formGap}>
                {renderInput('Email or 10-digit Mobile', loginEmail, setLoginEmail, <Mail color={colors.textMuted} size={17} />, { keyboardType: 'email-address' })}
                {renderInput('Password', loginPassword, setLoginPassword, <Lock color={colors.textMuted} size={17} />, { secure: true })}

                <TouchableOpacity
                  onPress={() => {
                    setAuthMode('forgot');
                    setForgotStep(1);
                    setErrorMsg('');
                    setInfoMsg('');
                  }}
                  style={{ alignSelf: 'flex-end' }}
                >
                  <Text allowFontScaling={false} style={[styles.forgotLink, { color: colors.teal }]}>
                    Forgot Password?
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  disabled={loading}
                  onPress={handleLogin}
                  style={[styles.primaryBtn, { backgroundColor: colors.teal }]}
                >
                  {loading ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text allowFontScaling={false} style={styles.primaryBtnText}>
                      Sign In to Chemist Portal
                    </Text>
                  )}
                </TouchableOpacity>

                <View style={styles.dividerRow}>
                  <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
                  <Text allowFontScaling={false} style={[styles.dividerText, { color: colors.textMuted }]}>
                    OR
                  </Text>
                  <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
                </View>

                {renderGoogleButton()}
              </View>
            )}

            {/* FORGOT PASSWORD (3-STEP OTP) */}
            {authMode === 'forgot' && (
              <View style={styles.formGap}>
                <Text style={[styles.stepHeading, { color: colors.text }]}>
                  Password Reset — Step {forgotStep} of 3
                </Text>
                {forgotStep === 1 && (
                  <>
                    {renderInput('Registered Email Address', forgotEmail, setForgotEmail, <Mail color={colors.textMuted} size={17} />, { keyboardType: 'email-address' })}
                    <TouchableOpacity
                      disabled={loading}
                      onPress={handleForgotSendOtp}
                      style={[styles.primaryBtn, { backgroundColor: colors.teal }]}
                    >
                      {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text allowFontScaling={false} style={styles.primaryBtnText}>Send Email OTP</Text>}
                    </TouchableOpacity>
                  </>
                )}
                {forgotStep === 2 && (
                  <>
                    {renderInput('Enter 6-digit OTP', forgotOtp, setForgotOtp, <Lock color={colors.textMuted} size={17} />, { keyboardType: 'number-pad' })}
                    <TouchableOpacity
                      disabled={loading}
                      onPress={handleForgotVerifyOtp}
                      style={[styles.primaryBtn, { backgroundColor: colors.teal }]}
                    >
                      {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text allowFontScaling={false} style={styles.primaryBtnText}>Verify OTP</Text>}
                    </TouchableOpacity>
                  </>
                )}
                {forgotStep === 3 && (
                  <>
                    {renderInput('New Password (min 6 chars)', newPassword, setNewPassword, <Lock color={colors.textMuted} size={17} />, { secure: true })}
                    <TouchableOpacity
                      disabled={loading}
                      onPress={handleForgotResetPassword}
                      style={[styles.primaryBtn, { backgroundColor: colors.teal }]}
                    >
                      {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text allowFontScaling={false} style={styles.primaryBtnText}>Reset & Sign In</Text>}
                    </TouchableOpacity>
                  </>
                )}
              </View>
            )}

            {/* 2-STEP KYC REGISTRATION */}
            {authMode === 'register' && (
              <View style={styles.formGap}>
                <Text allowFontScaling={false} style={[styles.stepHeading, { color: colors.text }]}>
                  Step {regStep} of 2: {regStep === 1 ? 'Store & Contact Info' : 'Licenses & KYC Documents'}
                </Text>

                {regStep === 1 ? (
                  <>
                    {!googleId ? (
                      <>
                        {renderGoogleButton()}
                        <View style={styles.dividerRow}>
                          <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
                          <Text allowFontScaling={false} style={[styles.dividerText, { color: colors.textMuted }]}>
                            OR FILL MANUALLY
                          </Text>
                          <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
                        </View>
                      </>
                    ) : (
                      <View style={[styles.googleVerifiedPill, { backgroundColor: colors.badgeTealBg }]}>
                        <CheckCircle2 color={colors.teal} size={15} />
                        <Text allowFontScaling={false} style={[styles.googleVerifiedText, { color: colors.teal }]}>
                          Google Account Verified ({regForm.email})
                        </Text>
                      </View>
                    )}

                    {renderInput('Chemist / Medical Store Name *', regForm.companyName, (v) => setRegForm({ ...regForm, companyName: v }), <Building2 color={colors.textMuted} size={17} />, { autoCapitalize: 'words' })}
                    {renderInput('Contact Person Name *', regForm.name, (v) => setRegForm({ ...regForm, name: v }), <User color={colors.textMuted} size={17} />, { autoCapitalize: 'words' })}
                    {renderInput('10-Digit Mobile Number *', regForm.phone, (v) => setRegForm({ ...regForm, phone: v }), <Phone color={colors.textMuted} size={17} />, { keyboardType: 'phone-pad' })}
                    {renderInput('Email Address *', regForm.email, (v) => setRegForm({ ...regForm, email: v }), <Mail color={colors.textMuted} size={17} />, { keyboardType: 'email-address', editable: !googleId })}
                    {!googleId
                      ? renderInput('Password (min 6 chars) *', regForm.password, (v) => setRegForm({ ...regForm, password: v }), <Lock color={colors.textMuted} size={17} />, { secure: true })
                      : null}
                    {renderInput('Shop Address', regForm.address, (v) => setRegForm({ ...regForm, address: v }), <MapPin color={colors.textMuted} size={17} />, { autoCapitalize: 'words' })}
                    <View style={styles.row2}>
                      <View style={{ flex: 1 }}>
                        {renderInput('City', regForm.city, (v) => setRegForm({ ...regForm, city: v }), <MapPin color={colors.textMuted} size={15} />, { autoCapitalize: 'words' })}
                      </View>
                      <View style={{ flex: 1 }}>
                        {renderInput('Pincode', regForm.pincode, (v) => setRegForm({ ...regForm, pincode: v }), <MapPin color={colors.textMuted} size={15} />, { keyboardType: 'number-pad' })}
                      </View>
                    </View>
                    <TouchableOpacity
                      onPress={handleNextRegStep}
                      style={[styles.primaryBtn, { backgroundColor: colors.teal }]}
                    >
                      <Text allowFontScaling={false} style={styles.primaryBtnText}>
                        Continue to Step 2 (KYC Docs)
                      </Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  <>
                    {renderInput('GSTIN (15 chars, Optional — auto-fills PAN)', regForm.gstin, handleGstinChange, <FileText color={colors.textMuted} size={17} />, { autoCapitalize: 'characters' })}
                    {renderDocUploader('gstinDoc', 'GST Certificate', false)}

                    {renderInput('PAN Number (10 chars) *', regForm.pan, (v) => setRegForm({ ...regForm, pan: v.toUpperCase() }), <FileText color={colors.textMuted} size={17} />, { autoCapitalize: 'characters' })}
                    {renderDocUploader('panDoc', 'PAN Card Document', true)}

                    {renderInput('Drug License 1 (Form 20) *', regForm.drugLicense1, (v) => setRegForm({ ...regForm, drugLicense1: v }), <FileText color={colors.textMuted} size={17} />, { autoCapitalize: 'characters' })}
                    {renderDocUploader('drugLicense1Doc', 'Form 20 License Copy', true)}

                    {renderInput('Drug License 2 (Form 21) *', regForm.drugLicense2, (v) => setRegForm({ ...regForm, drugLicense2: v }), <FileText color={colors.textMuted} size={17} />, { autoCapitalize: 'characters' })}
                    {renderDocUploader('drugLicense2Doc', 'Form 21 License Copy', true)}

                    {/* Terms & Conditions Checkbox */}
                    <View style={styles.termsRow}>
                      <TouchableOpacity
                        onPress={() => {
                          triggerSelectionHaptic();
                          setAcceptedTerms((v) => !v);
                        }}
                        style={styles.termsCheckBtn}
                      >
                        {acceptedTerms ? (
                          <CheckSquare color={colors.teal} size={20} />
                        ) : (
                          <Square color={colors.textMuted} size={20} />
                        )}
                      </TouchableOpacity>
                      <Text style={[styles.termsText, { color: colors.textMedium }]}>
                        I agree to{' '}
                        <Text
                          onPress={() => setTermsModalVisible(true)}
                          style={{ color: colors.teal, fontFamily: FONT_BOLD, textDecorationLine: 'underline' }}
                        >
                          Niyansh Pharma B2B Terms & Conditions and Privacy Policy
                        </Text>
                      </Text>
                    </View>

                    <View style={styles.row2}>
                      <TouchableOpacity
                        onPress={() => setRegStep(1)}
                        style={[styles.secondaryBtn, { borderColor: colors.border }]}
                      >
                        <Text allowFontScaling={false} style={[styles.secondaryBtnText, { color: colors.text }]}>
                          Back
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        disabled={loading || !acceptedTerms}
                        onPress={handleRegisterSubmit}
                        style={[
                          styles.primaryBtn,
                          {
                            backgroundColor: acceptedTerms ? colors.teal : colors.border,
                            flex: 1,
                          },
                        ]}
                      >
                        {loading ? (
                          <ActivityIndicator color="#FFFFFF" />
                        ) : (
                          <Text allowFontScaling={false} style={styles.primaryBtnText}>
                            Submit KYC
                          </Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  </>
                )}
              </View>
            )}
          </Surface>
        )}

        {process.env.EXPO_PUBLIC_ENABLE_ADMIN === 'true' ? (
          <TouchableOpacity
            onPress={() => {
              triggerLightHaptic();
              router.push('/admin');
            }}
            style={styles.adminEntryLink}
          >
            <ShieldCheck color={colors.textMuted} size={14} />
            <Text allowFontScaling={false} style={[styles.adminEntryText, { color: colors.textMuted }]}>
              Admin Console
            </Text>
          </TouchableOpacity>
        ) : null}
      </ScrollView>

      {/* Terms & Conditions Modal */}
      <Portal>
        <Modal
          visible={termsModalVisible}
          onDismiss={() => setTermsModalVisible(false)}
          contentContainerStyle={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Text style={[styles.modalTitle, { color: colors.text }]}>
            B2B Terms & Privacy Policy
          </Text>
          <ScrollView style={{ maxHeight: 280 }}>
            <Text style={[styles.modalBody, { color: colors.textMedium }]}>
              1. Wholesale Eligibility: Only licensed retail/wholesale pharmacies with valid Drug Licenses (Form 20 & Form 21) and PAN/GSTIN may place wholesale orders on Niyansh Pharma.{'\n\n'}
              2. KYC Verification: All submitted licenses and identity documents are verified by our compliance team within 24 hours before account activation.{'\n\n'}
              3. Billing & Credit Terms: Wholesale PTR pricing, GST invoicing, and 21-day credit terms apply strictly to approved accounts in good standing.{'\n\n'}
              4. Data Privacy: Uploaded KYC documents are stored securely solely for regulatory compliance under the Drugs and Cosmetics Act.
            </Text>
          </ScrollView>
          <TouchableOpacity
            onPress={() => {
              setAcceptedTerms(true);
              setTermsModalVisible(false);
            }}
            style={[styles.primaryBtn, { backgroundColor: colors.teal }]}
          >
            <Text allowFontScaling={false} style={styles.primaryBtnText}>
              Accept & Close
            </Text>
          </TouchableOpacity>
        </Modal>

        {/* 24-Hour Approval Confirmation Popup Modal */}
        <Modal
          visible={approvalPopupVisible}
          onDismiss={() => setApprovalPopupVisible(false)}
          contentContainerStyle={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border, alignItems: 'center' }]}
        >
          <View style={[styles.avatarCircle, { backgroundColor: colors.badgeTealBg }]}>
            <CheckCircle2 color={colors.teal} size={30} />
          </View>
          <Text style={[styles.modalTitle, { color: colors.text, textAlign: 'center' }]}>
            KYC Registration Submitted!
          </Text>
          <Text style={[styles.modalBody, { color: colors.textMedium, textAlign: 'center' }]}>
            Our Admin team will verify your documents and approve your account within 24 hours. You will receive an email once approved.
          </Text>
          <TouchableOpacity
            onPress={() => setApprovalPopupVisible(false)}
            style={[styles.primaryBtn, { backgroundColor: colors.teal, width: '100%' }]}
          >
            <Text allowFontScaling={false} style={styles.primaryBtnText}>
              Got It
            </Text>
          </TouchableOpacity>
        </Modal>
      </Portal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  centerScreen: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerTitle: { color: '#FFFFFF', fontFamily: FONT_BOLD, fontSize: 18 },
  headerSub: { color: '#94A3B8', fontFamily: FONT_REGULAR, fontSize: 12, marginTop: 2 },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollBody: { padding: 16, paddingBottom: 32, gap: 14 },
  card: { borderRadius: 16, borderWidth: 1, padding: 16, gap: 14 },
  modeSwitch: { flexDirection: 'row', borderRadius: 12, padding: 4, gap: 4 },
  modeTab: { flex: 1, paddingVertical: 10, borderRadius: 9, alignItems: 'center' },
  modeTabText: { fontFamily: FONT_BOLD, fontSize: 13, includeFontPadding: false },
  formGap: { gap: 12 },
  stepHeading: { fontFamily: FONT_BOLD, fontSize: 14 },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  input: { flex: 1, fontFamily: FONT_REGULAR, fontSize: 13, paddingVertical: 2 },
  row2: { flexDirection: 'row', gap: 10 },
  forgotLink: { fontFamily: FONT_BOLD, fontSize: 12 },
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
  backLink: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backLinkText: { fontFamily: FONT_BOLD, fontSize: 13 },
  errorBanner: { backgroundColor: 'rgba(220,38,38,0.12)', borderRadius: 10, padding: 10 },
  errorBannerText: { color: '#DC2626', fontFamily: FONT_SEMIBOLD, fontSize: 12 },
  infoBanner: { borderRadius: 10, padding: 10 },
  infoBannerText: { fontFamily: FONT_SEMIBOLD, fontSize: 12 },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 2 },
  dividerLine: { flex: 1, height: 1 },
  dividerText: { fontFamily: FONT_BOLD, fontSize: 10, includeFontPadding: false },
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
  googleVerifiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  googleVerifiedText: { fontFamily: FONT_BOLD, fontSize: 12, flex: 1 },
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
  termsRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginTop: 2 },
  termsCheckBtn: { paddingTop: 2 },
  termsText: { flex: 1, fontFamily: FONT_REGULAR, fontSize: 12, lineHeight: 18 },
  profileTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatarCircle: { width: 52, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  shopTitle: { fontFamily: FONT_BOLD, fontSize: 16 },
  contactSub: { fontFamily: FONT_REGULAR, fontSize: 12, marginTop: 2 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  statusBadgeText: { fontFamily: FONT_BOLD, fontSize: 11, includeFontPadding: false },
  creditBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  creditLabel: { fontFamily: FONT_SEMIBOLD, fontSize: 11 },
  creditVal: { fontFamily: FONT_BOLD, fontSize: 16, marginTop: 2 },
  metaList: { gap: 5 },
  metaRow: { fontFamily: FONT_REGULAR, fontSize: 12 },
  sectionTitle: { fontFamily: FONT_BOLD, fontSize: 15 },
  prefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  prefLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  prefText: { fontFamily: FONT_SEMIBOLD, fontSize: 13 },
  prefAction: { fontFamily: FONT_BOLD, fontSize: 13 },
  langWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  langChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1 },
  langChipText: { fontFamily: FONT_BOLD, fontSize: 12, includeFontPadding: false },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
    backgroundColor: 'rgba(220,38,38,0.1)',
  },
  logoutText: { color: '#DC2626', fontFamily: FONT_BOLD, fontSize: 14 },
  adminEntryLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    opacity: 0.75,
  },
  adminEntryText: { fontFamily: FONT_SEMIBOLD, fontSize: 12, includeFontPadding: false },
  modalCard: {
    marginHorizontal: 20,
    padding: 20,
    borderRadius: 18,
    borderWidth: 1,
    gap: 14,
  },
  modalTitle: { fontFamily: FONT_BOLD, fontSize: 17 },
  modalBody: { fontFamily: FONT_REGULAR, fontSize: 13, lineHeight: 20 },
  headerAvatarWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    position: 'relative',
  },
  headerAvatarImg: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: '#2DD4BF',
  },
  headerAvatarPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(45,212,191,0.16)',
    borderWidth: 1.5,
    borderColor: '#2DD4BF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCameraBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#0F766E',
    borderWidth: 1.5,
    borderColor: '#07223B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    marginTop: 10,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  kycNumbersGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  kycNumBox: {
    width: '48%',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  kycNumLabel: {
    fontFamily: FONT_SEMIBOLD,
    fontSize: 10,
    textTransform: 'uppercase',
  },
  kycNumVal: {
    fontFamily: FONT_BOLD,
    fontSize: 12,
    marginTop: 3,
  },
  docRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  viewDocBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  viewDocText: {
    fontFamily: FONT_BOLD,
    fontSize: 12,
    includeFontPadding: false,
  },
  actionRowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  previewModalCard: {
    marginHorizontal: 16,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    gap: 12,
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  closeBtn: {
    padding: 4,
  },
  previewImage: {
    width: '100%',
    height: 360,
    borderRadius: 12,
    backgroundColor: '#0B1626',
  },
  pdfPreviewBox: {
    height: 220,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
    paddingHorizontal: 16,
  },
  modalInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: FONT_REGULAR,
    fontSize: 13,
  },
});
