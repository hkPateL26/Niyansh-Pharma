import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  TextInput,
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
  ExternalLink,
  Undo,
  Menu,
  MessageSquare,
  Globe,
  X,
  Share2,
} from 'lucide-react-native';
import { apiClient } from '../../src/api/client';
import { AuthUser, useAuth } from '../../src/context/AuthContext';
import { useTheme } from '../../src/context/ThemeContext';
import { SUPPORTED_LANGUAGES, useLanguage } from '../../src/context/LanguageContext';
import type { SupportedLanguage } from '../../src/shared/formatters';
import { formatCurrency } from '../../src/shared/formatters';
import { triggerLightHaptic, triggerSelectionHaptic, triggerSuccessHaptic } from '../../src/utils/haptics';
import { CreditLimitBar } from '../../src/components/CreditLimitBar';
import { resolveMediaUrl } from '../../src/shared/utils';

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

const IS_GOOGLE_CONFIGURED = HAS_WEB_CLIENT || HAS_ANDROID_CLIENT;

const MOBILE_OAUTH_CALLBACK = 'https://niyanshpharma.com/api/users/google-mobile-callback';
const redirectUri = MOBILE_OAUTH_CALLBACK;

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { user, token, isAuthenticated, isLoading: authLoading, signIn, signOut, refreshProfile } = useAuth();
  const { colors, isDark } = useTheme();
  const { language, t, setLanguage } = useLanguage();

  // --- State ---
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
  const [forgotStep, setForgotStep] = useState(1);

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
  const [regStep, setRegStep] = useState(1);

  const [docs, setDocs] = useState<Record<DocKey, UploadedDocState>>({
    gstinDoc: { url: '', filename: '', uploading: false },
    panDoc: { url: '', filename: '', uploading: false },
    drugLicense1Doc: { url: '', filename: '', uploading: false },
    drugLicense2Doc: { url: '', filename: '', uploading: false },
  });

  const [pendingInfo, setPendingInfo] = useState<{ shopName?: string; email?: string }>({});
  const [rejectionReason, setRejectionReason] = useState('');
  const handledOAuthUrlRef = useRef<string>('');

  const extractApiError = (err: unknown, fallback: string) => {
    const e = err as { response?: { data?: { message?: string } }; message?: string };
    return e?.response?.data?.message || e?.message || fallback;
  };

  // --- Google OAuth ---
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
      formData.append('file', { uri, name, type: mimeType || 'image/jpeg' } as unknown as Blob);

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
            await uploadFileToServer(docKey, asset.uri, asset.fileName || `${docKey}.jpg`, asset.mimeType || 'image/jpeg');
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
            await uploadFileToServer(docKey, asset.uri, asset.fileName || `${docKey}.jpg`, asset.mimeType || 'image/jpeg');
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
            await uploadFileToServer(docKey, asset.uri, asset.name || `${docKey}.pdf`, asset.mimeType || 'application/pdf');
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

  // --- HANDLE DELETE ACCOUNT ---
  const handleDeleteAccount = async () => {
    triggerLightHaptic();
    Alert.alert(
      t('mobile.profile.deleteAccountTitle', 'Delete Account?'),
      t(
        'mobile.profile.deleteAccountMsg',
        'This will permanently delete your chemist profile and pending data. This action cannot be undone.'
      ),
      [
        { text: t('mobile.common.cancel', 'Cancel'), style: 'cancel', onPress: () => {} },
        {
          text: t('mobile.profile.confirmDelete', 'Delete Forever'),
          style: 'destructive',
          onPress: async () => {
            try {
              await apiClient.delete('/users/me', token ? { headers: { Authorization: `Bearer ${token}` } } : undefined);
              await signOut();
              await AsyncStorage.clear().catch(() => {});
              triggerSuccessHaptic();
              Alert.alert('Account Deleted', 'Your account and profile data have been permanently removed.');
            } catch (err: unknown) {
              const msg = (err as { response?: { data?: { message?: string } }; message?: string })?.response?.data?.message || (err as Error)?.message || 'Unable to delete account right now. Please email info@niyanshpharma.com.';
              Alert.alert('Delete Failed', msg);
            }
          },
        },
      ]
    );
  };

  const openEditProfileModal = () => {
    triggerLightHaptic();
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
      const msg = (err as { response?: { data?: { message?: string } }; message?: string })?.response?.data?.message || (err as Error)?.message || 'Unable to update profile.';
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
      const msg = (err as { response?: { data?: { message?: string } }; message?: string })?.response?.data?.message || (err as Error)?.message || 'Unable to update password.';
      Alert.alert('Error', msg);
    } finally {
      setSavingPassword(false);
    }
  };

  // --- KYC DOCUMENTS LIST ---
  const kycDocsList = [
    { key: 'panDoc', label: 'PAN Card', url: user?.panDoc || user?.documents?.panDoc || '' },
    { key: 'drugLicense1Doc', label: 'DL Form 20', url: user?.drugLicense1Doc || user?.documents?.drugLicense1Doc || '' },
    { key: 'drugLicense2Doc', label: 'DL Form 21', url: user?.drugLicense2Doc || user?.documents?.drugLicense2Doc || '' },
    { key: 'gstinDoc', label: 'GSTIN Doc', url: user?.gstinDoc || user?.documents?.gstinDoc || '' },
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
    <View style={[styles.inputWrap, { backgroundColor: '#F1F5F9', borderColor: '#CBD5E1' }]}>
      {icon}
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#64748B"
        secureTextEntry={opts?.secure && !showPassword}
        editable={opts?.editable !== false}
        keyboardType={opts?.keyboardType || 'default'}
        autoCapitalize={opts?.autoCapitalize || 'none'}
        style={[styles.input, { color: opts?.editable === false ? '#64748B' : '#0F172A' }]}
      />
      {opts?.secure ? (
        <TouchableOpacity onPress={() => setShowPassword((s) => !s)}>
          {showPassword ? <EyeOff color="#64748B" size={17} /> : <Eye color="#64748B" size={17} />}
        </TouchableOpacity>
      ) : null}
    </View>
  ), [showPassword]);

  const renderDocUploader = (docKey: DocKey, label: string, required = true) => {
    const doc = docs[docKey];
    return (
      <View style={[styles.docBox, { backgroundColor: doc.url ? '#E0F2FE' : '#F1F5F9', borderColor: doc.url ? '#0369A1' : '#CBD5E1' }]}>
        <View style={{ flex: 1 }}>
          <Text allowFontScaling={false} style={[styles.docLabel, { color: '#0F172A' }]}>
            {label} {required ? '*' : '(Optional)'}
          </Text>
          <Text allowFontScaling={false} style={[styles.docSub, { color: doc.url ? '#059669' : '#64748B' }]} numberOfLines={1}>
            {doc.uploading ? 'Uploading...' : doc.url ? `Uploaded: ${doc.filename}` : 'Camera, Gallery, or PDF (Max 5 MB)'}
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => pickDocSource(docKey)}
          disabled={doc.uploading}
          style={[styles.uploadBtn, { backgroundColor: doc.url ? '#0369A1' : '#3B82F6' }]}
        >
          {doc.uploading ? (
            <ActivityIndicator size="small" color="#0F766E" />
          ) : doc.url ? (
            <CheckCircle2 color="#059669" size={16} />
          ) : (
            <FileUp color="#FFFFFF" size={16} />
          )}
          <Text
            allowFontScaling={false}
            style={[styles.uploadBtnText, { color: doc.url ? '#059669' : '#FFFFFF' }]}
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
      style={[styles.googleBtn, { backgroundColor: '#F1F5F9', borderColor: '#CBD5E1' }]}
    >
      {googleLoading ? (
        <ActivityIndicator size="small" color="#0F766E" />
      ) : (
        <Text allowFontScaling={false} style={[styles.googleG, { color: '#0F766E' }]}>
          G
        </Text>
      )}
      <Text allowFontScaling={false} style={[styles.googleBtnText, { color: '#0F172A' }]}>
        Continue with Google
      </Text>
    </TouchableOpacity>
  );

  // --- AUTH MODE ---
  const [authMode, setAuthMode] = useState<AuthMode>('login');

  // --- MAIN RENDER ---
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

    // --- HEROIN HEADER CARD ---
    const heroHeader = (
      <Surface elevation={1} style={[styles.heroHeaderCard, { backgroundColor: '#FFFFFF' }]}>
        <View style={styles.heroHeaderGradient}>
          <View style={styles.avatarEditWrap}>
            {avatarUri ? (
              <Image source={{ uri: avatarUri }} style={styles.heroAvatarImg} contentFit="cover" />
            ) : (
              <View style={styles.heroAvatarPlaceholder}>
                <User color="#FFFFFF" size={28} />
              </View>
            )}
            {isApproved && (
              <View style={styles.verifiedPill}>
                <ShieldCheck color="#059669" size={12} />
                <Text allowFontScaling={false} style={[styles.verifiedText, { color: '#059669' }]}>
                  Verified Chemist
                </Text>
              </View>
            )}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text allowFontScaling={false} style={styles.heroShopTitle}>
              {user.companyName || user.shopName || 'Chemist Store'}
            </Text>
            <Text allowFontScaling={false} style={styles.heroContact}>
              {user.name} • {user.email}
            </Text>
            <Text allowFontScaling={false} style={styles.heroPhone}>
              Phone: {user.phone || 'N/A'}
            </Text>
          </View>
          <TouchableOpacity
            onPress={openEditProfileModal}
            style={styles.heroEditBtn}
          >
            <Pencil color={colors.teal} size={16} />
            <Text allowFontScaling={false} style={[styles.heroEditText, { color: colors.teal }]}>
              Edit
            </Text>
          </TouchableOpacity>
        </View>
      </Surface>
    );

    // --- SMART CREDIT CARD ---
    const renderCreditCard = () => {
      if (creditLimit > 0) {
        return (
          <Surface elevation={1} style={[styles.creditCard, { backgroundColor: '#FFFFFF', borderColor: '#E2E8F0' }]}>
            <View style={styles.creditTopRow}>
              <View>
                <Text allowFontScaling={false} style={[styles.creditLabel, { color: '#64748B' }]}>
                  Credit Limit
                </Text>
                <Text allowFontScaling={false} style={[styles.creditVal, { color: '#0F766E' }]}>
                  {formatCurrency(creditLimit, language)}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text allowFontScaling={false} style={[styles.creditLabel, { color: '#64748B' }]}>
                  Billing Status
                </Text>
                <Text
                  allowFontScaling={false}
                  style={[
                    styles.creditVal,
                    { color: user.billingHold ? '#DC2626' : '#059669' },
                  ]}
                >
                  {user.billingHold ? t('mobile.profile.onHold', 'On Hold') : t('mobile.profile.active', 'Active')}
                </Text>
              </View>
            </View>
            <CreditLimitBar
              creditLimit={creditLimit}
              usedAmount={0}
              isDark={isDark}
              trackColor="#E2E8F0"
              textMutedColor="#64748B"
            />
          </Surface>
        );
      } else {
        return (
          <Surface elevation={1} style={[styles.cashPrepaidCard, { backgroundColor: '#F8FAFC', borderColor: '#E2E8F0' }]}>
            <View style={styles.cashPrepaidHeader}>
              <Text allowFontScaling={false} style={styles.cashPrepaidTitle}>
                Cash / UPI Prepaid Mode
              </Text>
            </View>
            <View style={styles.cashPrepaidBody}>
              <Text allowFontScaling={false} style={styles.cashPrepaidDesc}>
                No active credit line. Orders will be Cash / UPI Prepaid.
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => {
                triggerLightHaptic();
                const waUrl = 'https://wa.me/919909923130?text=I%27d%20like%20to%20request%20a%20credit%20line';
                window.open(waUrl, '_system');
              }}
            >
              <View style={styles.whatsappBtn}>
                <Share2 color="#25D366" size={16} />
                <Text allowFontScaling={false} style={[styles.whatsappText, { color: '#25D366' }]}>
                  Request Credit Line on WhatsApp
                </Text>
              </View>
            </TouchableOpacity>
          </Surface>
        );
      }
    };

    // --- MAIN PROFILE SCROLL ---
    return (
      <KeyboardAvoidingView
        style={[styles.screen, { backgroundColor: colors.background }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* ===== HERO HEADER ===== */}
        {heroHeader}

        <ScrollView contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
          {/* ===== CARD 1: Smart Credit / Prepaid Card ===== */}
          {renderCreditCard()}

          {/* ===== CARD 2: KYC Numbers & Documents (2x2 GRID) ===== */}
          <Surface elevation={1} style={[styles.card, { backgroundColor: '#FFFFFF', borderColor: '#E2E8F0' }]}> 
            <Text allowFontScaling={false} style={[styles.sectionTitle, { color: '#0F172A' }]}>
              {t('mobile.profile.kycNumbersDocs', 'KYC Numbers & Documents')}
            </Text>

            <View style={styles.kycGrid}>
              {kycDocsList.map((doc, idx) => {
                const resolved = resolveMediaUrl(doc.url);
                const hasDoc = Boolean(resolved);
                const status = hasDoc ? (isApproved ? 'Verified' : 'Uploaded') : 'Not uploaded';
                const statusColor = hasDoc ? '#059669' : '#64748B';
                const statusBg = hasDoc ? 'rgba(5,150,105,0.14)' : 'rgba(100,116,139,0.08)';

                return (
                  <View
                    key={doc.key}
                    style={[
                      styles.kycGridItem,
                      { backgroundColor: statusBg, borderColor: '#CBD5E1' },
                    ]}
                  >
                    <View style={styles.kycItemContent}>
                      <Text allowFontScaling={false} style={[styles.kycItemLabel, { color: '#64748B' }]}>
                        {doc.label}
                      </Text>
                      <Text allowFontScaling={false} style={[styles.kycItemValue, { color: '#0F172A' }]}>
                        {(user as unknown as Record<string, string | undefined>)[doc.key] || 'N/A'}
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
          <Surface elevation={1} style={[styles.card, { backgroundColor: '#FFFFFF', borderColor: '#E2E8F0' }]}> 
            <Text allowFontScaling={false} style={[styles.sectionTitle, { color: '#0F172A' }]}>
              {t('mobile.profile.accountActions', 'Account Actions')}
            </Text>

            <View style={styles.actionGroup}>
              {/* Edit Profile */}
              <TouchableOpacity
                onPress={openEditProfileModal}
                style={styles.actionRowBtn}
              >
                <View style={styles.prefLeft}>
                  <Pencil color={colors.teal} size={18} />
                  <Text allowFontScaling={false} style={[styles.prefText, { color: '#0F172A' }]}>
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
                  setPasswordModalVisible(true);
                }}
                style={styles.actionRowBtn}
              >
                <View style={styles.prefLeft}>
                  <KeyRound color="#F59E0B" size={18} />
                  <Text allowFontScaling={false} style={[styles.prefText, { color: '#0F172A' }]}>
                    {t('mobile.profile.changePassword', 'Change Password')}
                  </Text>
                </View>
                <Text allowFontScaling={false} style={[styles.prefAction, { color: '#F59E0B' }]}>
                  {t('mobile.profile.update', 'Update')}
                </Text>
              </TouchableOpacity>

              {/* Language */}
              <TouchableOpacity
                onPress={() => {
                  triggerLightHaptic();
                  const codes: SupportedLanguage[] = ['en', 'gu', 'hi'];
                  const currentIndex = codes.indexOf(language);
                  const nextIndex = (currentIndex + 1) % codes.length;
                  setLanguage(codes[nextIndex]);
                }}
                style={styles.actionRowBtn}
              >
                <View style={styles.prefLeft}>
                  <Globe color={colors.teal} size={18} />
                  <Text allowFontScaling={false} style={[styles.prefText, { color: '#0F172A' }]}>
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
                  window.open(waUrl, '_system');
                }}
                style={styles.actionRowBtn}
              >
                <View style={styles.prefLeft}>
                  <MessageSquare color="#075985" size={18} />
                  <Text allowFontScaling={false} style={[styles.prefText, { color: '#075985' }]}>
                    {t('mobile.profile.whatsappSupport', 'WhatsApp Support')}
                  </Text>
                </View>
                <Text allowFontScaling={false} style={[styles.prefAction, { color: '#075985' }]}>
                  Chat
                </Text>
              </TouchableOpacity>

              {/* Privacy Policy */}
              <TouchableOpacity
                onPress={() => {
                  triggerLightHaptic();
                  router.push('/privacy-policy');
                }}
                style={styles.actionRowBtn}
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

              {/* Delete Account */}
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
            </View>
          </Surface>

          {/* ===== CARD 4: DOCUMENT PREVIEW MODAL ===== */}
          <Portal>
            <Modal
              visible={Boolean(previewDoc)}
              onDismiss={() => setPreviewDoc(null)}
              contentContainerStyle={[styles.previewModalCard, { backgroundColor: '#FFFFFF', borderColor: '#E2E8F0' }]}
            >
              <View style={styles.previewHeader}>
                <Text allowFontScaling={false} style={[styles.modalTitle, { color: '#0F172A' }]}>
                  {previewDoc?.label || 'Document'}
                </Text>
                <TouchableOpacity onPress={() => setPreviewDoc(null)} style={styles.closeBtn}>
                  <X color={colors.textMuted} size={20} />
                </TouchableOpacity>
              </View>
              {previewDoc?.url && previewDoc.url.toLowerCase().includes('.pdf') ? (
                <View style={styles.pdfPreviewBox}>
                  <FileText color="#059669" size={42} />
                  <Text allowFontScaling={false} style={[styles.modalBody, { color: '#64748B', textAlign: 'center' }]}>
                    PDF documents open externally in your device viewer.
                  </Text>
                  <TouchableOpacity
                    onPress={() => Linking.openURL(previewDoc.url)}
                    style={[styles.primaryBtn, { backgroundColor: '#0F766E', paddingHorizontal: 20 }]}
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
        </ScrollView>

        {/* ===== MODALS ===== */}
        {/* Edit Profile Modal */}
        <Modal visible={editModalVisible} onDismiss={() => setEditModalVisible(false)}>
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <View style={styles.modalCardHeader}>
                <Text style={styles.modalCardTitle}>{t('mobile.profile.editProfile', 'Edit Profile')}</Text>
                <TouchableOpacity onPress={() => setEditModalVisible(false)} style={styles.modalCloseBtn}>
                  <X color={colors.textMuted} size={22} />
                </TouchableOpacity>
              </View>
              <ScrollView contentContainerStyle={styles.modalCardBody}>
                <Text style={styles.formLabel}>{t('mobile.profile.contactName', 'Contact Person Name *')}</Text>
                <TextInput
                  value={editForm.name}
                  onChangeText={(v) => setEditForm({ ...editForm, name: v })}
                  style={styles.formInput}
                  placeholder={t('mobile.profile.contactName', 'Contact Person Name')}
                />
                <Text style={styles.formLabel}>{t('mobile.profile.mobile', '10-Digit Mobile Number *')}</Text>
                <TextInput
                  value={editForm.phone}
                  onChangeText={(v) => setEditForm({ ...editForm, phone: v })}
                  style={styles.formInput}
                  keyboardType="phone-pad"
                  placeholder={t('mobile.profile.mobile', '10-Digit Mobile Number')}
                />
                <Text style={styles.formLabel}>{t('mobile.profile.shopAddress', 'Shop Address')}</Text>
                <TextInput
                  value={editForm.address}
                  onChangeText={(v) => setEditForm({ ...editForm, address: v })}
                  style={styles.formInput}
                  placeholder={t('mobile.profile.shopAddress', 'Shop/Godown Address')}
                />
                <View style={styles.row2}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.formLabel}>{t('mobile.profile.city', 'City')}</Text>
                    <TextInput
                      value={editForm.city}
                      onChangeText={(v) => setEditForm({ ...editForm, city: v })}
                      style={styles.formInput}
                      placeholder={t('mobile.profile.city', 'City')}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.formLabel}>{t('mobile.profile.pincode', 'Pincode')}</Text>
                    <TextInput
                      value={editForm.pincode}
                      onChangeText={(v) => setEditForm({ ...editForm, pincode: v })}
                      style={styles.formInput}
                      keyboardType="numeric"
                      placeholder={t('mobile.profile.pincode', 'Pincode')}
                    />
                  </View>
                </View>
                <View style={styles.modalBtnRow}>
                  <TouchableOpacity
                    onPress={() => setEditModalVisible(false)}
                    style={[styles.secondaryBtn, { flex: 1 }]}
                  >
                    <Text style={styles.secondaryBtnText}>{t('mobile.common.cancel', 'Cancel')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    disabled={savingProfile}
                    onPress={handleSaveProfile}
                    style={[styles.primaryBtn, { flex: 1 }]}
                  >
                    {savingProfile ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <Text style={styles.primaryBtnText}>{t('mobile.common.save', 'Save Changes')}</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </ScrollView>
            </View>
          </View>
        </Modal>

        {/* Change Password Modal */}
        <Modal visible={passwordModalVisible} onDismiss={() => setPasswordModalVisible(false)}>
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <View style={styles.modalCardHeader}>
                <Text style={styles.modalCardTitle}>{t('mobile.profile.changePassword', 'Change Password')}</Text>
                <TouchableOpacity onPress={() => setPasswordModalVisible(false)} style={styles.modalCloseBtn}>
                  <X color={colors.textMuted} size={22} />
                </TouchableOpacity>
              </View>
              <View style={styles.modalCardBody}>
                <Text style={styles.formLabel}>{t('mobile.profile.newPassword', 'New Password (min 6 chars) *')}</Text>
                <TextInput
                  value={pwdNew}
                  onChangeText={setPwdNew}
                  style={styles.formInput}
                  secureTextEntry={!showPassword}
                  placeholder={t('mobile.profile.newPassword', 'New Password')}
                />
                <Text style={styles.formLabel}>{t('mobile.profile.confirmPassword', 'Confirm New Password *')}</Text>
                <TextInput
                  value={pwdConfirm}
                  onChangeText={setPwdConfirm}
                  style={styles.formInput}
                  secureTextEntry={!showPassword}
                  placeholder={t('mobile.profile.confirmPassword', 'Confirm New Password')}
                />
                <View style={styles.modalBtnRow}>
                  <TouchableOpacity
                    onPress={() => setPasswordModalVisible(false)}
                    style={[styles.secondaryBtn, { flex: 1 }]}
                  >
                    <Text style={styles.secondaryBtnText}>{t('mobile.common.cancel', 'Cancel')}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    disabled={savingPassword}
                    onPress={handleChangePassword}
                    style={[styles.primaryBtn, { flex: 1 }]}
                  >
                    {savingPassword ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <Text style={styles.primaryBtnText}>{t('mobile.profile.update', 'Update Password')}</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </View>
        </Modal>

        {/* Terms & Conditions Modal */}
        <Modal visible={termsModalVisible} onDismiss={() => setTermsModalVisible(false)}>
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <View style={styles.modalCardHeader}>
                <Text style={styles.modalCardTitle}>{t('mobile.profile.termsTitle', 'Terms & Conditions')}</Text>
                <TouchableOpacity onPress={() => setTermsModalVisible(false)} style={styles.modalCloseBtn}>
                  <X color={colors.textMuted} size={22} />
                </TouchableOpacity>
              </View>
              <ScrollView contentContainerStyle={styles.modalCardBody}>
                <Text style={styles.modalBody}>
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

For the full policy, visit niyanshpharma.com/privacy-policy

Last updated: `) + new Date().toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric' })}
                </Text>
              </ScrollView>
              <TouchableOpacity
                onPress={() => setTermsModalVisible(false)}
                style={[styles.primaryBtn, { backgroundColor: '#0F766E' }]}
              >
                <Text style={styles.primaryBtnText}>{t('mobile.common.close', 'Close')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        {/* 24-Hour Approval Popup */}
        <Modal visible={approvalPopupVisible} onDismiss={() => setApprovalPopupVisible(false)}>
          <View style={styles.modalOverlay}>
            <View style={styles.modalCard}>
              <View style={[styles.avatarCircle, { backgroundColor: '#FEF3C7' }]}>
                <Clock color="#F59E0B" size={28} />
              </View>
              <Text style={styles.shopTitle}>KYC Submitted Successfully</Text>
              <Text style={styles.contactSub}>
                Your Drug Licenses (Form 20 & 21) and KYC documents are under verification.
                Our Admin team will approve your account within 24 hours and send confirmation to your email.
              </Text>
              <TouchableOpacity
                onPress={() => {
                  setApprovalPopupVisible(false);
                  setAuthMode('login');
                  setRegStep(1);
                }}
                style={[styles.primaryBtn, { backgroundColor: '#0F766E', width: '100%' }]}
              >
                <Text style={styles.primaryBtnText}>Back to Login</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

      </KeyboardAvoidingView>
    );
  }

  // --- LOGGED OUT: LOGIN / REGISTER / FORGOT PASSWORD ---
  return (
    <KeyboardAvoidingView
      style={[styles.screen, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[styles.header, { backgroundColor: '#0F766E', paddingTop: insets.top + 12 }]}>
        <View style={styles.headerRow}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View
              style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: '#FFFFFF', padding: 4, alignItems: 'center', justifyContent: 'center' }}
            >
              <Image source={require('../../assets/np-mark.png')} style={{ width: '100%', height: '100%' }} contentFit="contain" />
            </View>
            <View>
              <Text allowFontScaling={false} style={styles.headerTitle}>
                Chemist Portal
              </Text>
              <Text allowFontScaling={false} style={styles.headerSub}>
                B2B Wholesale Access &amp; KYC
              </Text>
            </View>
          </View>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollBody} keyboardShouldPersistTaps="handled">
        {authMode === 'pending-approval' ? (
          <Surface elevation={1} style={[styles.card, { backgroundColor: '#FFFFFF', borderColor: '#CBD5E1' }]}> 
            <View style={[styles.avatarCircle, { backgroundColor: '#FEF3C7' }]}>
              <Clock color="#F59E0B" size={28} />
            </View>
            <Text allowFontScaling={false} style={styles.shopTitle}>
              KYC Under 24-Hour Review
            </Text>
            <Text allowFontScaling={false} style={[styles.contactSub, { color: '#64748B', textAlign: 'center', lineHeight: 20 }]}>
              {pendingInfo.shopName ? `${pendingInfo.shopName}'s ` : 'Your '}Drug Licenses (Form 20 &amp; 21) and KYC documents are under verification. Our Admin team will approve your account within 24 hours and send confirmation to {pendingInfo.email || 'your email'}.
            </Text>
            <TouchableOpacity
              onPress={() => {
                setAuthMode('login');
                setRegStep(1);
              }}
              style={[styles.primaryBtn, { backgroundColor: '#0F766E', width: '100%' }]}
            >
              <Text allowFontScaling={false} style={styles.primaryBtnText}>
                Back to Login
              </Text>
            </TouchableOpacity>
          </Surface>
        ) : authMode === 'rejected' ? (
          <Surface elevation={1} style={[styles.card, { backgroundColor: '#FFFFFF', borderColor: '#CBD5E1' }]}> 
            <View style={[styles.avatarCircle, { backgroundColor: '#FEE2E2' }]}>
              <AlertTriangle color="#DC2626" size={28} />
            </View>
            <Text allowFontScaling={false} style={styles.shopTitle}>
              Registration Not Approved
            </Text>
            <Text allowFontScaling={false} style={[styles.contactSub, { color: '#64748B', textAlign: 'center', lineHeight: 20 }]}>
              {rejectionReason}
            </Text>
            <TouchableOpacity
              onPress={() => {
                setAuthMode('register');
                setRegStep(1);
                setErrorMsg('');
              }}
              style={[styles.primaryBtn, { backgroundColor: '#0F766E', width: '100%' }]}
            >
              <Text allowFontScaling={false} style={styles.primaryBtnText}>
                Re-Register / Update KYC
              </Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setAuthMode('login')}>
              <Text allowFontScaling={false} style={[styles.forgotLink, { color: '#0F766E' }]}>
                Back to Login
              </Text>
            </TouchableOpacity>
          </Surface>
        ) : (
          <>
            <View style={styles.authModeSwitch}>
              {authMode !== 'forgot' ? (
                <View style={styles.modeSwitch}>
                  <TouchableOpacity
                    onPress={() => {
                      triggerSelectionHaptic();
                      setAuthMode('login');
                      setErrorMsg('');
                    }}
                    style={[styles.modeTab, authMode === 'login' && { backgroundColor: '#0F766E' }]}
                  >
                    <Text allowFontScaling={false} style={[styles.modeTabText, { color: authMode === 'login' ? '#FFFFFF' : '#64748B' }]}>
                      Login
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => {
                      triggerSelectionHaptic();
                      setAuthMode('register');
                      setErrorMsg('');
                    }}
                    style={[styles.modeTab, authMode === 'register' && { backgroundColor: '#0F766E' }]}
                  >
                    <Text allowFontScaling={false} style={[styles.modeTabText, { color: authMode === 'register' ? '#FFFFFF' : '#64748B' }]}>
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
                  <ArrowLeft color="#0F7669" size={16} />
                  <Text allowFontScaling={false} style={[styles.backLinkText, { color: '#0F7669' }]}>
                    Back to Login
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            {errorMsg ? (
              <View style={styles.errorBanner}>
                <Text style={styles.errorBannerText}>{errorMsg}</Text>
              </View>
            ) : null}

            {infoMsg ? (
              <View style={[styles.infoBanner, { backgroundColor: '#0F766E' }]}>
                <Text style={[styles.infoBannerText, { color: '#FFFFFF' }]}>{infoMsg}</Text>
              </View>
            ) : null}

            {/* LOGIN FORM */}
            {authMode === 'login' && (
              <View style={styles.formGap}>
                <label style={styles.formLabel}>
                  {t('mobile.profile.emailMobile', 'Email or 10-digit Mobile')}
                </label>
                <TextInput
                  value={loginEmail}
                  onChangeText={setLoginEmail}
                  placeholder={t('mobile.profile.emailPlaceholder', 'Enter email or mobile')}
                  keyboardType="email-address"
                  placeholderTextColor="#64748B"
                  style={[styles.formInput, { backgroundColor: '#F1F5F9', borderColor: '#CBD5E1', color: '#0F172A' }]}
                />
                <label style={styles.formLabel}>
                  {t('mobile.profile.password', 'Password')}
                </label>
                <TextInput
                  value={loginPassword}
                  onChangeText={setLoginPassword}
                  placeholder="••••••••••"
                  secureTextEntry={!showPassword}
                  placeholderTextColor="#64748B"
                  style={[styles.formInput, { backgroundColor: '#F1F5F9', borderColor: '#CBD5E1', color: '#0F172A' }]}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword((s) => !s)}
                  style={[styles.togglePassword, { marginTop: 4 }]}
                >
                  {showPassword ? <EyeOff color="#64748B" size={17} /> : <Eye color="#64748B" size={17} />}
                </TouchableOpacity>

                <TouchableOpacity
                  disabled={loading}
                  onPress={handleLogin}
                  style={[styles.primaryBtn, { backgroundColor: '#0F766E' }]}
                >
                  {loading ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text allowFontScaling={false} style={styles.primaryBtnText}>
                      {t('mobile.profile.signIn', 'Sign In to Chemist Portal')}
                    </Text>
                  )}
                </TouchableOpacity>

                <View style={styles.dividerRow}>
                  <View style={[styles.dividerLine, { backgroundColor: '#CBD5E1' }]} />
                  <Text allowFontScaling={false} style={[styles.dividerText, { color: '#64748B' }]}>
                    OR
                  </Text>
                  <View style={[styles.dividerLine, { backgroundColor: '#CBD5E1' }]} />
                </View>

                {IS_GOOGLE_CONFIGURED ? (
                  renderGoogleButton()
                ) : (
                  <Text allowFontScaling={false} style={[styles.googleDisabled, { color: '#94A3B8' }]}>
                    Google Sign-In not configured
                  </Text>
                )}

                <View style={styles.dividerRow}>
                  <View style={[styles.dividerLine, { backgroundColor: '#CBD5E1' }]} />
                  <Text allowFontScaling={false} style={[styles.dividerText, { color: '#64748B' }]}>
                    OR
                  </Text>
                  <View style={[styles.dividerLine, { backgroundColor: '#CBD5E1' }]} />
                </View>
              </View>
            )}

            {/* FORGOT PASSWORD */}
            {authMode === 'forgot' && (
              <View style={styles.formGap}>
                <Text style={[styles.stepHeading, { color: '#0F172A' }]}>
                  Password Reset — Step {forgotStep} of 3
                </Text>
                {forgotStep === 1 && (
                  <>
                    <label style={styles.formLabel}>
                      {t('mobile.profile.registerEmail', 'Registered Email Address')}
                    </label>
                    <TextInput
                      value={forgotEmail}
                      onChangeText={setForgotEmail}
                      placeholder={t('mobile.profile.emailPlaceholder', 'Enter email')}
                      keyboardType="email-address"
                      placeholderTextColor="#64748B"
                      style={[styles.formInput, { backgroundColor: '#F1F5F9', borderColor: '#CBD5E1', color: '#0F172A' }]}
                    />
                    <TouchableOpacity
                      disabled={loading}
                      onPress={handleForgotSendOtp}
                      style={[styles.primaryBtn, { backgroundColor: '#0F766E' }]}
                    >
                      {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text allowFontScaling={false} style={styles.primaryBtnText}>Send Email OTP</Text>}
                    </TouchableOpacity>
                  </>
                )}
                {forgotStep === 2 && (
                  <>
                    <label style={styles.formLabel}>
                      {t('mobile.profile.enterOtp', 'Enter 6-digit OTP')}
                    </label>
                    <TextInput
                      value={forgotOtp}
                      onChangeText={setForgotOtp}
                      placeholder="••••••"
                      keyboardType="number-pad"
                      placeholderTextColor="#64748B"
                      style={[styles.formInput, { backgroundColor: '#F1F5F9', borderColor: '#CBD5E1', color: '#0F172A' }]}
                    />
                    <TouchableOpacity
                      disabled={loading}
                      onPress={handleForgotVerifyOtp}
                      style={[styles.primaryBtn, { backgroundColor: '#0F766E' }]}
                    >
                      {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text allowFontScaling={false} style={styles.primaryBtnText}>Verify OTP</Text>}
                    </TouchableOpacity>
                  </>
                )}
                {forgotStep === 3 && (
                  <>
                    <label style={styles.formLabel}>
                      {t('mobile.profile.newPassword', 'New Password (min 6 chars)')}
                    </label>
                    <TextInput
                      value={newPassword}
                      onChangeText={setNewPassword}
                      placeholder="••••••••••"
                      secureTextEntry={true}
                      placeholderTextColor="#64748B"
                      style={[styles.formInput, { backgroundColor: '#F1F5F9', borderColor: '#CBD5E1', color: '#0F172A' }]}
                    />
                    <TouchableOpacity
                      disabled={loading}
                      onPress={handleForgotResetPassword}
                      style={[styles.primaryBtn, { backgroundColor: '#0F766E' }]}
                    >
                      {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text allowFontScaling={false} style={styles.primaryBtnText}>Reset &amp; Sign In</Text>}
                    </TouchableOpacity>
                  </>
                )}
              </View>
            )}

            {/* 2-STEP KYC REGISTRATION */}
            {authMode === 'register' && (
              <View style={styles.formGap}>
                <Text allowFontScaling={false} style={[styles.stepHeading, { color: '#0F172A' }]}>
                  Step {regStep} of 2: {regStep === 1 ? 'Store & Contact Info' : 'Licenses & KYC Documents'}
                </Text>

                {regStep === 1 ? (
                  <>
                    {!googleId ? (
                      <>
                        <TouchableOpacity
                          onPress={handleGooglePress}
                          activeOpacity={0.85}
                          style={[styles.googleBtnReg, { backgroundColor: '#F1F5F9', borderColor: '#CBD5E1' }]}
                        >
                          {googleLoading ? (
                            <ActivityIndicator size="small" color="#0F766E" />
                          ) : (
                            <Text allowFontScaling={false} style={[styles.googleGReg, { color: '#0F766E' }]}>
                              G
                            </Text>
                          )}
                          <Text allowFontScaling={false} style={[styles.googleBtnTextReg, { color: '#0F172A' }]}>
                            Continue with Google
                          </Text>
                        </TouchableOpacity>
                        <View style={styles.dividerRowReg}>
                          <View style={[styles.dividerLine, { backgroundColor: '#CBD5E1' }]} />
                          <Text allowFontScaling={false} style={[styles.dividerTextReg, { color: '#64748B' }]}>
                            OR FILL MANUALLY
                          </Text>
                          <View style={[styles.dividerLine, { backgroundColor: '#CBD5E1' }]} />
                        </View>
                      </>
                    ) : (
                      <View style={[styles.googleVerifiedPillReg, { backgroundColor: '#0F766E' }]}>
                        <CheckCircle2 color="#FFFFFF" size={15} />
                        <Text allowFontScaling={false} style={[styles.googleVerifiedTextReg, { color: '#FFFFFF' }]}>
                          Google Account Verified ({regForm.email})
                        </Text>
                      </View>
                    )}

                    <label style={styles.formLabel}>
                      {t('mobile.profile.storeName', 'Chemist / Medical Store Name *')}
                    </label>
                    <TextInput
                      value={regForm.companyName}
                      onChangeText={(v) => setRegForm({ ...regForm, companyName: v })}
                      placeholder="e.g. Aariv Medical Store"
                      placeholderTextColor="#64748B"
                      autoCapitalize="words"
                      style={styles.formInput}
                    />
                    <label style={styles.formLabel}>
                      {t('mobile.profile.contactName', 'Contact Person Name *')}
                    </label>
                    <TextInput
                      value={regForm.name}
                      onChangeText={(v) => setRegForm({ ...regForm, name: v })}
                      placeholder="e.g. Rajesh Patel"
                      placeholderTextColor="#64748B"
                      autoCapitalize="words"
                      style={styles.formInput}
                    />
                    <label style={styles.formLabel}>
                      {t('mobile.profile.mobile', '10-Digit Mobile Number *')}
                    </label>
                    <TextInput
                      value={regForm.phone}
                      onChangeText={(v) => setRegForm({ ...regForm, phone: v })}
                      placeholder="••••••••••"
                      keyboardType="phone-pad"
                      placeholderTextColor="#64748B"
                      autoCapitalize="none"
                      style={styles.formInput}
                    />
                    <label style={styles.formLabel}>
                      {t('mobile.profile.email', 'Email Address *')}
                    </label>
                    <TextInput
                      value={regForm.email}
                      onChangeText={(v) => setRegForm({ ...regForm, email: v })}
                      placeholder="example@store.com"
                      placeholderTextColor="#64748B"
                      autoCapitalize="none"
                      style={styles.formInput}
                    />
                    {!googleId && (
                      <>
                        <label style={styles.formLabel}>
                          {t('mobile.profile.password', 'Password (min 6 chars) *')}
                        </label>
                        <TextInput
                          value={regForm.password}
                          onChangeText={(v) => setRegForm({ ...regForm, password: v })}
                          placeholder="••••••"
                          secureTextEntry={true}
                          placeholderTextColor="#64748B"
                          autoCapitalize="none"
                      style={styles.formInput}
                        />
                      </>
                    )}
                    <label style={styles.formLabel}>
                      {t('mobile.profile.shopAddress', 'Shop Address')}
                    </label>
                    <TextInput
                      value={regForm.address}
                      onChangeText={(v) => setRegForm({ ...regForm, address: v })}
                      placeholder="Shop/Godown address"
                      placeholderTextColor="#64748B"
                      autoCapitalize="words"
                      style={styles.formInput}
                    />
                    <View style={styles.row2}>
                      <View style={{ flex: 1 }}>
                        <label style={styles.formLabel}>
                          {t('mobile.profile.city', 'City')}
                        </label>
                        <TextInput
                          value={regForm.city}
                          onChangeText={(v) => setRegForm({ ...regForm, city: v })}
                          placeholder="City"
                          placeholderTextColor="#64748B"
                          autoCapitalize="words"
                      style={styles.formInput}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <label style={styles.formLabel}>
                          {t('mobile.profile.pincode', 'Pincode')}
                        </label>
                        <TextInput
                          value={regForm.pincode}
                          onChangeText={(v) => setRegForm({ ...regForm, pincode: v })}
                          placeholder="e.g. 360001"
                          keyboardType="numeric"
                          placeholderTextColor="#64748B"
                          autoCapitalize="none"
                      style={styles.formInput}
                        />
                      </View>
                    </View>

                    <TouchableOpacity
                      onPress={handleNextRegStep}
                      style={[styles.primaryBtn, { backgroundColor: '#0F766E' }]}
                    >
                      <Text allowFontScaling={false} style={styles.primaryBtnText}>
                        Continue to Step 2 (KYC Docs)
                      </Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  <>
                    <label style={styles.formLabel}>
                      {t('mobile.profile.gstin', 'GSTIN (15 chars, Optional — auto-fills PAN)')}
                    </label>
                    <TextInput
                      value={regForm.gstin}
                      onChangeText={handleGstinChange}
                      placeholder="Optional"
                      placeholderTextColor="#64748B"
                      autoCapitalize="characters"
                      style={styles.formInput}
                    />
                    {docs.gstinDoc.url ? (
                      <Text allowFontScaling={false} style={[styles.formSub, { color: '#059669' }]}>
                        Uploaded
                      </Text>
                    ) : (
                      <TouchableOpacity onPress={() => pickDocSource('gstinDoc')}>
                        <Text allowFontScaling={false} style={[styles.formSub, { color: '#3B82F6' }]}>
                          Upload GST Certificate
                        </Text>
                      </TouchableOpacity>
                    )}

                    <label style={styles.formLabel}>
                      {t('mobile.profile.pan', 'PAN Number (10 chars) *')}
                    </label>
                    <TextInput
                      value={regForm.pan}
                      onChangeText={(v) => setRegForm({ ...regForm, pan: v.toUpperCase() })}
                      placeholder="ABCPP1234C"
                      placeholderTextColor="#64748B"
                      autoCapitalize="characters"
                      style={styles.formInput}
                    />
                    {docs.panDoc.url ? (
                      <Text allowFontScaling={false} style={[styles.formSub, { color: '#059669' }]}>
                        Uploaded
                      </Text>
                    ) : (
                      <TouchableOpacity onPress={() => pickDocSource('panDoc')}>
                        <Text allowFontScaling={false} style={[styles.formSub, { color: '#3B82F6' }]}>
                          Upload PAN Card
                        </Text>
                      </TouchableOpacity>
                    )}

                    <label style={styles.formLabel}>
                      {t('mobile.profile.dl20', 'Drug License 1 (Form 20) *')}
                    </label>
                    <TextInput
                      value={regForm.drugLicense1}
                      onChangeText={(v) => setRegForm({ ...regForm, drugLicense1: v })}
                      placeholder="DL Form 20 number"
                      placeholderTextColor="#64748B"
                      autoCapitalize="characters"
                      style={styles.formInput}
                    />
                    {docs.drugLicense1Doc.url ? (
                      <Text allowFontScaling={false} style={[styles.formSub, { color: '#059669' }]}>
                        Uploaded
                      </Text>
                    ) : (
                      <TouchableOpacity onPress={() => pickDocSource('drugLicense1Doc')}>
                        <Text allowFontScaling={false} style={[styles.formSub, { color: '#3B82F6' }]}>
                          Upload Form 20
                        </Text>
                      </TouchableOpacity>
                    )}

                    <label style={styles.formLabel}>
                      {t('mobile.profile.dl21', 'Drug License 2 (Form 21) *')}
                    </label>
                    <TextInput
                      value={regForm.drugLicense2}
                      onChangeText={(v) => setRegForm({ ...regForm, drugLicense2: v })}
                      placeholder="DL Form 21 number"
                      placeholderTextColor="#64748B"
                      autoCapitalize="characters"
                      style={styles.formInput}
                    />
                    {docs.drugLicense2Doc.url ? (
                      <Text allowFontScaling={false} style={[styles.formSub, { color: '#059669' }]}>
                        Uploaded
                      </Text>
                    ) : (
                      <TouchableOpacity onPress={() => pickDocSource('drugLicense2Doc')}>
                        <Text allowFontScaling={false} style={[styles.formSub, { color: '#3B82F6' }]}>
                          Upload Form 21
                        </Text>
                      </TouchableOpacity>
                    )}

                    {/* Terms & Conditions */}
                    <View style={styles.termsRow}>
                      <TouchableOpacity
                        onPress={() => {
                          triggerSelectionHaptic();
                          setAcceptedTerms((v) => !v);
                        }}
                        style={styles.termsCheckBtn}
                      >
                        {acceptedTerms ? (
                          <CheckSquare color="#0F766E" size={20} />
                        ) : (
                          <Square color="#64748B" size={20} />
                        )}
                      </TouchableOpacity>
                      <Text style={[styles.termsText, { color: '#64748B' }]}>
                        I agree to{' '}
                        <Text
                          onPress={() => setTermsModalVisible(true)}
                          style={{ color: '#0F766E', fontFamily: FONT_BOLD, textDecorationLine: 'underline' }}
                        >
                          Niyansh Pharma B2B Terms & Conditions and Privacy Policy
                        </Text>
                      </Text>
                    </View>

                    <View style={styles.row2}>
                      <TouchableOpacity
                        onPress={() => setRegStep(1)}
                        style={[styles.secondaryBtn, { borderColor: '#CBD5E1' }]}
                      >
                        <Text allowFontScaling={false} style={[styles.secondaryBtnText, { color: '#64748B' }]}>
                          Back
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        disabled={loading || !acceptedTerms}
                        onPress={handleRegisterSubmit}
                        style={[
                          styles.primaryBtn,
                          {
                            backgroundColor: acceptedTerms ? '#0F766E' : '#CBD5E1',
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
          </>
        )}
      </ScrollView>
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

  /* ===== AUTH MODE SWITCH (logged out) ===== */
  authModeSwitch: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  modeSwitch: {
    flexDirection: 'row',
    borderRadius: 12,
    padding: 4,
    gap: 4,
    backgroundColor: '#F1F5F9',
  },
  modeTab: { flex: 1, paddingVertical: 10, borderRadius: 9, alignItems: 'center' },
  modeTabText: { fontFamily: FONT_BOLD, fontSize: 13, includeFontPadding: false },
  backLink: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backLinkText: { fontFamily: FONT_BOLD, fontSize: 13 },

  /* ===== LOGIN / REGISTER / FORGOT FORM ===== */
  formGap: { gap: 12 },
  stepHeading: { fontFamily: FONT_BOLD, fontSize: 14, color: '#0F172A' },
  formLabel: { fontFamily: FONT_SEMIBOLD, fontSize: 11.5, marginBottom: 4, color: '#64748B' },
  formInput: {
    flex: 1,
    fontFamily: FONT_REGULAR,
    fontSize: 13,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    backgroundColor: '#FFFFFF',
    color: '#0F172A',
  },
  togglePassword: { padding: 6 },
  errorBanner: { backgroundColor: 'rgba(220,38,38,0.12)', borderRadius: 10, padding: 10 },
  errorBannerText: { color: '#DC2626', fontFamily: FONT_SEMIBOLD, fontSize: 12 },
  infoBanner: { borderRadius: 10, padding: 10 },
  infoBannerText: { fontFamily: FONT_SEMIBOLD, fontSize: 12, color: '#FFFFFF' },

  /* ===== DIVIDER ===== */
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 2 },
  dividerLine: { flex: 1, height: 1 },
  dividerText: { fontFamily: FONT_BOLD, fontSize: 10, includeFontPadding: false, color: '#64748B' },
  dividerRowReg: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 8 },
  dividerTextReg: { fontFamily: FONT_BOLD, fontSize: 10, includeFontPadding: false, color: '#64748B' },

  /* ===== GOOGLE BTN ===== */
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    backgroundColor: '#F1F5F9',
    borderColor: '#CBD5E1',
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
    backgroundColor: '#F1F5F9',
    borderColor: '#CBD5E1',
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

  /* ===== LOGGED-IN USER ===== */
  /* Hero Header */
  heroHeaderCard: {
    borderRadius: 24,
    overflow: 'hidden',
    marginBottom: 16,
    marginHorizontal: 16,
  },
  heroHeaderGradient: {
    height: 180,
    backgroundColor: '#07223B',
    position: 'relative',
  },
  avatarEditWrap: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#0F766E',
  },
  heroAvatarImg: {
    width: 128,
    height: 128,
    borderRadius: 16,
    borderWidth: 3,
    borderColor: '#FFFFFF',
    marginTop: 20,
    marginLeft: 16,
  },
  heroAvatarPlaceholder: {
    width: 128,
    height: 128,
    borderRadius: 16,
    backgroundColor: 'rgba(7,34,59,0.16)',
    borderWidth: 1.5,
    borderColor: '#07223B',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
    marginLeft: 16,
  },
  verifiedPill: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    backgroundColor: 'rgba(5,150,105,0.14)',
    borderRadius: 999,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  verifiedText: { color: '#059669', fontFamily: FONT_SEMIBOLD, fontSize: 10 },
  heroShopTitle: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 20,
    lineHeight: 24,
    includeFontPadding: false,
    marginLeft: 16,
    marginTop: 24,
  },
  heroContact: {
    color: '#94A3B8',
    fontFamily: FONT_REGULAR,
    fontSize: 12,
    marginTop: 4,
    marginLeft: 16,
  },
  heroPhone: {
    color: '#FFFFFF',
    fontFamily: FONT_SEMIBOLD,
    fontSize: 13,
    marginLeft: 16,
    marginTop: 2,
  },
  heroEditBtn: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  heroEditText: { color: '#0F766E', fontFamily: FONT_SEMIBOLD, fontSize: 10 },

  /* Credit Card */
  creditCard: {
    borderRadius: 16,
    padding: 16,
    marginHorizontal: 16,
    marginBottom: 16,
  },
  creditTopRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  creditLabel: { fontFamily: FONT_SEMIBOLD, fontSize: 11, color: '#64748B' },
  creditVal: { fontFamily: FONT_BOLD, fontSize: 16, marginTop: 2 },

  cashPrepaidCard: {
    borderRadius: 16,
    padding: 20,
    marginHorizontal: 16,
    marginBottom: 16,
    backgroundColor: '#F8FAFC',
  },
  cashPrepaidHeader: { marginBottom: 12 },
  cashPrepaidTitle: { fontFamily: FONT_BOLD, fontSize: 16, color: '#0F172A' },
  cashPrepaidDesc: { color: '#64748B', fontFamily: FONT_REGULAR, fontSize: 12 },
  cashPrepaidBody: { marginBottom: 16 },

  whatsappBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#25D366',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignSelf: 'flex-start',
  },
  whatsappText: { color: '#FFFFFF', fontFamily: FONT_BOLD, fontSize: 11 },

  /* KYC Grid */
  kycGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  kycGridItem: {
    width: '48%',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  kycItemContent: {
    flexDirection: 'column',
    gap: 4,
  },
  kycItemLabel: { fontFamily: FONT_SEMIBOLD, fontSize: 10, textTransform: 'uppercase', color: '#64748B' },
  kycItemValue: { fontFamily: FONT_BOLD, fontSize: 13, color: '#0F172A' },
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
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: '#E2E8F0',
  },
  prefLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  prefText: { fontFamily: FONT_SEMIBOLD, fontSize: 13, color: '#0F172A' },
  prefAction: { fontFamily: FONT_BOLD, fontSize: 13, color: '#0F766E' },

  /* Modal */
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  modalCard: {
    backgroundColor: '#FFFFFF',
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
    borderColor: '#E2E8F0',
  },
  modalCardTitle: { fontFamily: FONT_BOLD, fontSize: 16, color: '#0F172A' },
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
  modalTitle: { fontFamily: FONT_BOLD, fontSize: 17, color: '#0F172A' },
  modalBody: { fontFamily: FONT_REGULAR, fontSize: 13, lineHeight: 20, color: '#64748B' },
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
    backgroundColor: '#0B1626',
  },

  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: '#E2E8F0',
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
  input: { flex: 1, fontFamily: FONT_REGULAR, fontSize: 13, color: '#0F172A' },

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
  shopTitle: { fontFamily: FONT_BOLD, fontSize: 16, color: '#0F172A', textAlign: 'center' },
  contactSub: { fontFamily: FONT_REGULAR, fontSize: 12, color: '#64748B', textAlign: 'center', marginTop: 4 },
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
  sectionTitle: { fontFamily: FONT_BOLD, fontSize: 15, paddingHorizontal: 16, marginBottom: 8, color: '#0F172A' },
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
  scrollBody: { paddingBottom: 24 },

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