import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { 
  X, Lock, Mail, User, ShieldAlert, FileText, Phone, Building, 
  KeyRound, CheckCircle2, ArrowLeft, Eye, EyeOff, MessageCircle, RotateCcw,
  Upload, Check, Paperclip, ExternalLink
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { openOrFocusChemistPortalTab } from '../utils/portalTab';
import TurnstileWidget from './TurnstileWidget';
import PasswordChecklist from './PasswordChecklist';
import { validatePassword } from '../utils/passwordValidation';
import { sanitizePincode, usePincodeLookup } from '../utils/pincodeLookup';

const MAX_DOC_SIZE_MB = 5; // Maximum document upload size in MB
const MAX_DOC_SIZE_BYTES = MAX_DOC_SIZE_MB * 1024 * 1024;
const GOOGLE_CLIENT_ID =
  import.meta.env.VITE_GOOGLE_CLIENT_ID ||
  '501693234114-63ap97lk8op6p12tioarj0nsqnv7b6ir.apps.googleusercontent.com';

function AuthModal({ isOpen, onClose, onSuccess }) {
  const { t } = useLanguage();
  const navigate = useNavigate();
  // Modes: 'login' | 'register' | 'forgot-request' | 'forgot-verify' | 'forgot-success'
  const [authMode, setAuthMode] = useState('login');
  const [registerStep, setRegisterStep] = useState(1); // Step 1: Store & Contact Info, Step 2: Licenses & KYC
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  // Form State for Login / Register
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    googleId: '',
    companyName: '',
    gstin: '',
    pan: '',
    drugLicense: '',
    drugLicense1: '',
    drugLicense2: '',
    phone: '',
    gstinDoc: '',
    panDoc: '',
    drugLicense1Doc: '',
    drugLicense2Doc: '',
    address: '',
    pincode: '',
    city: '',
    state: '',
  });

  const {
    status: pinStatus,
    loading: pinLoading,
    resolvedLabel: pinLabel,
    triggerLookup: triggerPinLookup,
    reset: resetPinLookup,
  } = usePincodeLookup((result) => {
    setFormData((prev) => ({
      ...prev,
      city: result.city || prev.city,
      state: result.state || prev.state,
    }));
  });

  // Uploaded Document Files State
  const [docFiles, setDocFiles] = useState({
    gstin: null,
    pan: null,
    drugLicense1: null,
    drugLicense2: null,
  });

  // Chemist Registration Pending Approval State
  const [registrationSuccessData, setRegistrationSuccessData] = useState(null);

  // Forgot Password & Reset State
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetData, setResetData] = useState({
    otp: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [serverOtp, setServerOtp] = useState('');
  const [countdown, setCountdown] = useState(0);

  // Exponential Backoff countdown for login/verify (429 retry-after)
  const [retryCountdown, setRetryCountdown] = useState(0);

  // Password Visibility Toggles
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Resend Countdown Timer
  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setInterval(() => {
      setCountdown((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [countdown]);

  // Exponential Backoff retry countdown (for 429 responses)
  useEffect(() => {
    if (retryCountdown <= 0) return;
    const timer = setInterval(() => {
      setRetryCountdown((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [retryCountdown]);

  // Turnstile token state
  const [turnstileToken, setTurnstileToken] = useState('');
  const turnstileRef = useRef(null);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [turnstileWarning, setTurnstileWarning] = useState('');

  // Turnstile tokens are single-use. After any failed submit or step change,
  // clear the token and remount the widget (via key bump) for a fresh one.
  const refreshTurnstile = () => {
    setTurnstileToken('');
    setTurnstileResetKey((k) => k + 1);
  };

  const resetAllFields = () => {
    setFormData({
      name: '',
      email: '',
      password: '',
      googleId: '',
      companyName: '',
      gstin: '',
      pan: '',
      drugLicense: '',
      drugLicense1: '',
      drugLicense2: '',
      phone: '',
      gstinDoc: '',
      panDoc: '',
      drugLicense1Doc: '',
      drugLicense2Doc: '',
      address: '',
      pincode: '',
      city: '',
      state: '',
    });
    resetPinLookup();
    setDocFiles({
      gstin: null,
      pan: null,
      drugLicense1: null,
      drugLicense2: null,
    });
    setForgotEmail('');
    setResetData({
      otp: '',
      newPassword: '',
      confirmPassword: '',
    });
    setServerOtp('');
    setCountdown(0);
    setError('');
    setInfoMessage('');
    setRegisterStep(1);
    setRegistrationSuccessData(null);
    setShowLoginPassword(false);
    setShowNewPassword(false);
    setShowConfirmPassword(false);
    setAuthMode('login');
  };

  const handleModalClose = () => {
    resetAllFields();
    if (onClose) onClose();
  };

  // Lock background page scroll (iOS Safari safe) and listen for Escape key
  useBodyScrollLock(isOpen);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') handleModalClose();
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  // Clean all fields completely every time modal opens or closes
  useEffect(() => {
    if (!isOpen) {
      resetAllFields();
    } else {
      setError('');
      setInfoMessage('');
      setRegisterStep(1);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const isLogin = authMode === 'login';
  const isRegister = authMode === 'register';

  const handleChange = (e) => {
    const { name, value } = e.target;
    let val = value;

    if (name === 'email') {
      val = val.toLowerCase();
      setFormData(prev => ({ ...prev, [name]: val }));
    } else if (name === 'phone') {
      val = val.replace(/\D/g, '').slice(0, 10);
      setFormData(prev => ({ ...prev, [name]: val }));
    } else if (name === 'pincode') {
      val = sanitizePincode(val);
      setFormData(prev => ({ ...prev, pincode: val }));
      void triggerPinLookup(val);
    } else if (name === 'gstin') {
      val = val.toUpperCase().trim();
      let derivedPan = formData.pan;
      if (val.length >= 12) {
        const panCandidate = val.substring(2, 12).replace(/[^A-Z0-9]/g, '');
        if (panCandidate.length === 10 && !formData.pan) {
          derivedPan = panCandidate;
        }
      }
      setFormData(prev => ({ ...prev, gstin: val, pan: derivedPan }));
    } else if (name === 'pan') {
      val = val.toUpperCase().trim().slice(0, 10);
      setFormData(prev => ({ ...prev, [name]: val }));
    } else if (name === 'drugLicense1') {
      val = val.toUpperCase();
      setFormData(prev => ({ ...prev, drugLicense1: val, drugLicense: val }));
    } else if (name === 'drugLicense2') {
      val = val.toUpperCase();
      setFormData(prev => ({ ...prev, [name]: val }));
    } else if (name === 'password') {
      setFormData(prev => ({ ...prev, [name]: val }));
    } else {
      if (typeof val === 'string' && isRegister) {
        val = val.toUpperCase();
      }
      setFormData(prev => ({ ...prev, [name]: val }));
    }
  };

  const compressDocImage = (file) => {
    if (!file || !String(file.type || '').startsWith('image/')) {
      return Promise.resolve(file);
    }
    return new Promise((resolve) => {
      const objectUrl = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 1400;
          let width = img.naturalWidth || img.width || 1000;
          let height = img.naturalHeight || img.height || 1000;
          if (width > maxDim || height > maxDim) {
            if (width >= height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, width);
          canvas.height = Math.max(1, height);
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            URL.revokeObjectURL(objectUrl);
            return resolve(file);
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          canvas.toBlob(
            (blob) => {
              URL.revokeObjectURL(objectUrl);
              if (blob && blob.size > 0 && blob.size < file.size) {
                const baseName = (file.name || 'document').replace(/\.[^.]+$/, '');
                resolve(new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' }));
              } else {
                resolve(file);
              }
            },
            'image/jpeg',
            0.82
          );
        } catch (_) {
          URL.revokeObjectURL(objectUrl);
          resolve(file);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      };
      img.src = objectUrl;
    });
  };

  const handleFileUpload = async (e, field) => {
    const rawFile = e.target.files && e.target.files[0];
    if (!rawFile) return;

    const rawSizeInKB = Math.round(rawFile.size / 1024);
    const rawSizeInMB = (rawFile.size / (1024 * 1024)).toFixed(2);
    const rawFormattedSize = rawFile.size > 1024 * 1024 ? `${rawSizeInMB} MB` : `${rawSizeInKB} KB`;
    const fileName = rawFile.name || '';
    const fileExt = fileName.slice((fileName.lastIndexOf('.') - 1 >>> 0) + 2).toLowerCase();
    const allowedExtensions = ['pdf', 'jpg', 'jpeg', 'png', 'webp'];

    // 1. Validate file extension / MIME type
    if (!allowedExtensions.includes(fileExt) && !rawFile.type.match(/^(image\/(jpeg|png|webp)|application\/pdf)$/)) {
      setError(t('auth.errFileType', { name: fileName }));
      e.target.value = '';
      return;
    }

    // 2. Enforce 5 MB limit
    if (rawFile.size > MAX_DOC_SIZE_BYTES) {
      setError(t('auth.errFileSize', { name: fileName, size: rawFormattedSize, max: MAX_DOC_SIZE_MB }));
      e.target.value = '';
      return;
    }

    setError('');

    // Fast client-side image compression so WhatsApp/camera photos upload in <1s
    const file = await compressDocImage(rawFile);
    const sizeInKB = Math.max(1, Math.round(file.size / 1024));
    const sizeInMB = (file.size / (1024 * 1024)).toFixed(2);
    const formattedSize = file.size > 1024 * 1024 ? `${sizeInMB} MB` : `${sizeInKB} KB`;

    // Instant local Base64 preview & Cloud persistence Data URL
    const reader = new FileReader();
    reader.onload = async (loadEvt) => {
      const dataUrl = loadEvt.target.result;
      setDocFiles(prev => ({
        ...prev,
        [field]: { name: rawFile.name, sizeStr: formattedSize, sizeKB: sizeInKB, url: dataUrl, uploading: true }
      }));
      // Default to compressed Data URL so it is stored cleanly even on fallback
      setFormData(prev => ({ ...prev, [`${field}Doc`]: dataUrl }));

      // Also upload compressed file to server to get Cloudinary URL
      try {
        const uploadData = new FormData();
        uploadData.append('file', file);
        const res = await fetch('/api/users/upload-doc', {
          method: 'POST',
          body: uploadData,
        });
        const result = await res.json();
        if (res.ok) {
          const finalUrl = result.dataUrl || result.url || dataUrl;
          setDocFiles(prev => ({
            ...prev,
            [field]: { name: rawFile.name, sizeStr: formattedSize, sizeKB: result.sizeKB || sizeInKB, url: finalUrl, uploading: false }
          }));
          setFormData(prev => ({ ...prev, [`${field}Doc`]: finalUrl }));
        } else {
          if (result.message) {
            setError(result.message);
          }
          setDocFiles(prev => ({
            ...prev,
            [field]: { ...(prev[field] || {}), uploading: false }
          }));
        }
      } catch (err) {
        // Offline / serverless fallback: retain compressed base64 dataUrl
        setDocFiles(prev => ({
          ...prev,
          [field]: { ...(prev[field] || {}), uploading: false }
        }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveFile = (field) => {
    setDocFiles(prev => ({ ...prev, [field]: null }));
    setFormData(prev => ({ ...prev, [`${field}Doc`]: '' }));
  };

  const handleResetChange = (e) => {
    setResetData({ ...resetData, [e.target.name]: e.target.value });
  };

  const openForgotPassword = () => {
    setForgotEmail(formData.email || '');
    setAuthMode('forgot-request');
    setError('');
    setInfoMessage('');
  };

  const handleProceedToStep2 = (e) => {
    if (e) e.preventDefault();
    setError('');
    if (!formData.companyName || !formData.companyName.trim()) {
      setError(t('auth.errStoreRequired', 'Chemist / Store Name is required.'));
      return;
    }
    if (!formData.name || !formData.name.trim()) {
      setError(t('auth.errContactRequired', 'Contact Person Name is required.'));
      return;
    }
    const cleanPhone = (formData.phone || '').replace(/\D/g, '');
    if (cleanPhone.length !== 10) {
      setError(t('auth.errPhone10', 'Phone number is required and must contain exactly 10 digits.'));
      return;
    }
    const cleanEmail = (formData.email || '').trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      setError(t('auth.errEmailValid', 'A valid business email address is required.'));
      return;
    }
    if (!formData.googleId) {
      const pwdCheck = validatePassword(formData.password || '', false);
      if (!pwdCheck.valid) {
        setError(pwdCheck.message);
        return;
      }
    }
    setRegisterStep(2);
    setError('');
  };

  const loadGoogleGsiScript = () => {
    return new Promise((resolve, reject) => {
      if (window.google?.accounts?.oauth2) {
        resolve();
        return;
      }
      const existing = document.getElementById('google-gsi-client-script');
      if (existing) {
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener('error', () => reject(new Error('Failed to load Google Sign-In')), { once: true });
        return;
      }
      const script = document.createElement('script');
      script.id = 'google-gsi-client-script';
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Failed to load Google Sign-In'));
      document.head.appendChild(script);
    });
  };

  const handleGoogleContinue = async () => {
    setError('');
    setInfoMessage('');
    setGoogleLoading(true);
    try {
      await loadGoogleGsiScript();
      if (!window.google?.accounts?.oauth2) {
        throw new Error('Google Sign-In is unavailable in this browser.');
      }
      const tokenClient = window.google.accounts.oauth2.initTokenClient({
        client_id: GOOGLE_CLIENT_ID,
        scope: 'openid email profile',
        callback: async (tokenResp) => {
          if (!tokenResp || tokenResp.error || !tokenResp.access_token) {
            setGoogleLoading(false);
            if (tokenResp?.error !== 'popup_closed_by_user') {
              setError(tokenResp?.error_description || 'Google Sign-In was cancelled or failed.');
            }
            return;
          }
          try {
            const res = await fetch('/api/users/google-auth', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ accessToken: tokenResp.access_token }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
              setError(data.message || `Google authentication failed (HTTP ${res.status}). Please try again.`);
              setGoogleLoading(false);
              return;
            }
            if (data.isNewUser && data.googleProfile) {
              setAuthMode('register');
              setRegisterStep(1);
              setFormData((prev) => ({
                ...prev,
                name: data.googleProfile.name || prev.name || '',
                email: data.googleProfile.email || prev.email || '',
                googleId: data.googleProfile.googleId || '',
                password: '',
              }));
              setInfoMessage(
                'Google account verified! Enter your Store Name, Mobile, and upload PAN & Drug Licenses (Form 20 & 21) to complete registration.'
              );
              setGoogleLoading(false);
              return;
            }
            setGoogleLoading(false);
            onSuccess(data.user || data);
            handleModalClose();
            openOrFocusChemistPortalTab({
              navigate,
              targetPath: '/dashboard',
              navigateIfAlreadyOpen: true,
            });
          } catch (err) {
            setError(err.message || 'Failed to verify Google account.');
            setGoogleLoading(false);
          }
        },
        error_callback: () => {
          setGoogleLoading(false);
        },
      });
      tokenClient.requestAccessToken({ prompt: 'select_account' });
    } catch (err) {
      setError(err.message || 'Could not initialize Google Sign-In.');
      setGoogleLoading(false);
    }
  };

  // 1. Submit Login or Register
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    setLoading(true);

    // Turnstile token validation - show inline message if missing
    if (!turnstileToken || !turnstileToken.trim()) {
      setTurnstileWarning('Please complete the security verification below.');
      setLoading(false);
      return;
    }
    setTurnstileWarning('');

    if (isRegister) {
      // Step 1 Validation
      if (!formData.companyName || !formData.companyName.trim()) {
        setError(t('auth.errStoreRequired', 'Chemist / Store Name is required.'));
        setRegisterStep(1);
        setLoading(false);
        return;
      }
      if (!formData.name || !formData.name.trim()) {
        setError(t('auth.errContactRequired', 'Contact Person Name is required.'));
        setRegisterStep(1);
        setLoading(false);
        return;
      }
      const cleanPhone = (formData.phone || '').replace(/\D/g, '');
      if (cleanPhone.length !== 10) {
        setError(t('auth.errPhone10', 'Phone number is required and must contain exactly 10 digits.'));
        setRegisterStep(1);
        setLoading(false);
        return;
      }
      const cleanEmail = (formData.email || '').trim().toLowerCase();
      if (!cleanEmail || !cleanEmail.includes('@') || !cleanEmail.includes('.')) {
        setError(t('auth.errEmailValid', 'A valid business email address is required.'));
        setRegisterStep(1);
        setLoading(false);
        return;
      }
      if (!formData.googleId) {
        const pwdCheck = validatePassword(formData.password || '', false);
        if (!pwdCheck.valid) {
          setError(pwdCheck.message);
          setRegisterStep(1);
          setLoading(false);
          return;
        }
      }

      // If user somehow triggers submit while on Step 1, advance to Step 2
      if (registerStep === 1) {
        setRegisterStep(2);
        setLoading(false);
        return;
      }

      // Step 2 Validation (KYC)
      const cleanGstin = (formData.gstin || '').trim().toUpperCase();
      let cleanPan = (formData.pan || '').trim().toUpperCase();

      // 1. PAN Number & PAN Document are STRICTLY REQUIRED
      if (!cleanPan) {
        if (cleanGstin && cleanGstin.length >= 12) {
          cleanPan = cleanGstin.substring(2, 12);
        } else {
          setError(t('auth.errPanRequired', 'PAN Number is required for chemist retail registration.'));
          setLoading(false);
          return;
        }
      }
      if (cleanPan.length !== 10) {
        setError(t('auth.errPan10', 'PAN Number must contain exactly 10 alphanumeric characters (e.g. ABCDE1234F).'));
        setLoading(false);
        return;
      }
      if (!formData.panDoc) {
        setError(t('auth.errPanDoc', 'Please upload your PAN Card document (PDF, JPG, or PNG, Max 5 MB).'));
        setLoading(false);
        return;
      }

      // 2. Both Drug Licenses (Form 20 and Form 21) are STRICTLY REQUIRED
      const dl1 = (formData.drugLicense1 || formData.drugLicense || '').trim();
      const dl2 = (formData.drugLicense2 || '').trim();

      if (!dl1) {
        setError(t('auth.errDl1Required', 'Drug License 1 (Form 20) number is required.'));
        setLoading(false);
        return;
      }
      if (!formData.drugLicense1Doc) {
        setError(t('auth.errDl1Doc', 'Please upload your Drug License 1 (Form 20) document (PDF, JPG, or PNG, Max 5 MB).'));
        setLoading(false);
        return;
      }

      if (!dl2) {
        setError(t('auth.errDl2Required', 'Drug License 2 (Form 21) number is required.'));
        setLoading(false);
        return;
      }
      if (!formData.drugLicense2Doc) {
        setError(t('auth.errDl2Doc', 'Please upload your Drug License 2 (Form 21) document (PDF, JPG, or PNG, Max 5 MB).'));
        setLoading(false);
        return;
      }
    }

    const url = isLogin ? '/api/users/login' : '/api/users/register';
    const cleanEmail = formData.email.toLowerCase().trim();
    const body = isLogin 
      ? { email: cleanEmail, password: formData.password, portal: 'chemist', turnstileToken }
      : { 
          ...formData, 
          email: cleanEmail,
          drugLicense: formData.drugLicense1 || formData.drugLicense,
          turnstileToken
        };

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const data = await response.json();

      if (response.status === 429 && data.retryAfterSeconds) {
        setRetryCountdown(data.retryAfterSeconds);
        setError(data.message || 'Too many failed attempts. Please wait before trying again.');
        // Token may have been consumed by a failed attempt — remount widget.
        refreshTurnstile();
        setLoading(false);
        return;
      }

      if (!response.ok) {
        throw new Error(data.message || 'Authentication failed');
      }

      // If registered chemist is pending verification, do NOT auto-login; display confirmation view
      if (!isLogin && (data.isApproved === false || data.status === 'pending')) {
        setRegistrationSuccessData({
          companyName: formData.companyName || 'Retail Pharmacy',
          name: formData.name,
          email: cleanEmail,
          phone: formData.phone,
          drugLicense1: formData.drugLicense1 || formData.drugLicense,
          drugLicense2: formData.drugLicense2,
          pan: formData.pan,
          gstin: formData.gstin,
          emailStatus: data.emailStatus || null,
          message: data.message
        });
        return;
      }

      onSuccess(data);
      handleModalClose();

      // Open (or focus) the single Chemist B2B Wholesale Portal tab
      openOrFocusChemistPortalTab({
        navigate,
        targetPath: '/dashboard',
        navigateIfAlreadyOpen: true,
      });
    } catch (err) {
      setError(err.message);
      // Login/Register failed — the token may have been consumed; get a fresh one.
      refreshTurnstile();
    } finally {
      setLoading(false);
    }
  };

  // 2. Request Password Reset OTP
  const handleRequestResetOtp = async (e) => {
    if (e) e.preventDefault();

    // Turnstile token validation - show inline message if missing
    if (!turnstileToken || !turnstileToken.trim()) {
      setTurnstileWarning('Please complete the security verification below.');
      return;
    }
    setTurnstileWarning('');

    const identifier = (forgotEmail || formData.email || '').trim();
    if (!identifier) {
      setError(t('auth.errForgotEmailPhone', 'Please enter your registered email address or phone number'));
      return;
    }
    if (identifier.includes('@')) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier)) {
        setError(t('auth.errEmailValid', 'Please enter a valid email address.'));
        return;
      }
    } else {
      const cleanP = identifier.replace(/[\s\-()]/g, '').replace(/^\+91/, '');
      if (!/^\d{10}$/.test(cleanP)) {
        setError(t('auth.errForgotPhone10', 'Phone number must contain exactly 10 numeric digits.'));
        return;
      }
    }

    setError('');
    setInfoMessage('');
    setLoading(true);

    try {
      const res = await fetch('/api/users/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: identifier, turnstileToken }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.message || 'Failed to request reset code');
      }

      setForgotEmail(data.email || identifier);
      if (data.otp) {
        setServerOtp(data.otp);
      }
      // Reset turnstile token and increment key before advancing to next step
      setTurnstileToken('');
      setTurnstileResetKey((k) => k + 1);
      setInfoMessage(data.message || 'Verification code sent.');
      setCountdown(30);
      setAuthMode('forgot-verify');
    } catch (err) {
      setError(err.message);
      // Token may have been consumed by the failed request — get a fresh one.
      refreshTurnstile();
    } finally {
      setLoading(false);
    }
  };

  // 3. Submit Reset Password with OTP
  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');

    // Turnstile token validation (single-use tokens need a fresh one each step)
    if (!turnstileToken || !turnstileToken.trim()) {
      setTurnstileWarning('Please complete the security verification below.');
      return;
    }
    setTurnstileWarning('');

    if (!resetData.otp || resetData.otp.trim().length !== 6) {
      setError(t('auth.errOtp6', 'Please enter the complete 6-digit verification code'));
      return;
    }

    const resetPwdCheck = validatePassword(resetData.newPassword || '', false);
    if (!resetPwdCheck.valid) {
      setError(resetPwdCheck.message);
      return;
    }

    if (resetData.newPassword !== resetData.confirmPassword) {
      setError(t('auth.errPassMismatch', 'New password and confirm password do not match'));
      return;
    }

    setLoading(true);

    try {
      const res = await fetch('/api/users/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: forgotEmail.toLowerCase().trim(),
          otp: resetData.otp.trim(),
          newPassword: resetData.newPassword,
          turnstileToken,
        }),
      });

      const data = await res.json();
      if (res.status === 429 && data.retryAfterSeconds) {
        setRetryCountdown(data.retryAfterSeconds);
        setError(data.message || 'Too many failed attempts. Please wait before trying again.');
        setLoading(false);
        return;
      }

      if (!res.ok) {
        throw new Error(data.message || 'Failed to reset password');
      }

      setResetData({ otp: '', newPassword: '', confirmPassword: '' });
      setShowNewPassword(false);
      setShowConfirmPassword(false);
      setFormData((prev) => ({ ...prev, email: forgotEmail.toLowerCase().trim(), password: '' }));
      setAuthMode('login');
      setInfoMessage('Password updated — please log in with your new password.');
      setError('');
      refreshTurnstile();

    } catch (err) {
      setError(err.message);
      // Token may have been consumed — remount widget for a fresh one.
      refreshTurnstile();
    } finally {
      setLoading(false);
    }
  };

  const authModalNode = (
    <div 
      data-lenis-prevent
      data-modal-lock="true"
      onClick={(e) => { if (e.target === e.currentTarget) handleModalClose(); }}
      style={{
        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, width: '100%', height: '100dvh',
        backgroundColor: 'rgba(15, 23, 42, 0.78)', backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
        zIndex: 10050, display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 'max(10px, env(safe-area-inset-top, 10px)) 10px max(10px, env(safe-area-inset-bottom, 10px))',
        overflow: 'hidden', overscrollBehavior: 'contain'
      }}
    >
      <div 
        role="dialog"
        aria-modal="true"
        data-lenis-prevent
        aria-label={
          isLogin 
            ? 'Retailer Account Login' 
            : isRegister 
            ? 'Chemist Wholesale Registration' 
            : 'Reset Account Password'
        }
        className="card animate-fade-in np-modal-shell np-auth-card" 
        style={{
          width: '100%', 
          maxWidth: isRegister ? '640px' : '440px', 
          padding: 'clamp(16px, 4vw, 26px)',
          position: 'relative', 
          backgroundColor: 'var(--bg-card, #ffffff)', 
          maxHeight: 'min(92dvh, calc(100dvh - 20px))', 
          overflowY: 'auto',
          overflowX: 'hidden',
          WebkitOverflowScrolling: 'touch',
          borderRadius: '18px',
          boxShadow: '0 25px 50px -12px rgba(12, 61, 108, 0.25)',
          overscrollBehavior: 'contain',
          boxSizing: 'border-box'
        }}
      >
        {/* Close Button */}
        <button 
          onClick={handleModalClose}
          style={{ 
            position: 'absolute', top: '16px', right: '16px', 
            color: 'var(--text-light)', background: 'var(--bg-main, #f8fafc)', 
            border: '1px solid var(--border-light, #e2e8f0)', 
            borderRadius: '50%', cursor: 'pointer', padding: '6px',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            transition: 'var(--transition-smooth)',
            zIndex: 10
          }}
          aria-label={t('auth.closeDialog', 'Close dialog')}
        >
          <X size={18} />
        </button>

        {/* CHEMIST REGISTRATION PENDING CONFIRMATION VIEW */}
        {registrationSuccessData ? (
          <div style={{ textAlign: 'center', padding: '20px 10px' }} className="animate-fade-in">
            <div style={{
              width: '68px',
              height: '68px',
              borderRadius: '50%',
              backgroundColor: 'rgba(34, 197, 94, 0.14)',
              color: '#16a34a',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: '16px',
              border: '2px solid rgba(34, 197, 94, 0.3)'
            }}>
              <CheckCircle2 size={38} />
            </div>

            <h3 style={{ fontSize: '1.35rem', fontWeight: '800', color: 'var(--text-dark, #0f172a)', margin: '0 0 8px 0' }}>
              Registration Submitted Successfully!
            </h3>

            <div style={{
              display: 'inline-block',
              backgroundColor: '#fef3c7',
              border: '1px solid #f59e0b',
              color: '#b45309',
              padding: '6px 14px',
              borderRadius: '8px',
              fontSize: '0.82rem',
              fontWeight: '700',
              marginBottom: '18px'
            }}>
              Status: KYC &amp; Drug Licenses Under Review (Within 24 Hours)
            </div>

            <div style={{
              backgroundColor: 'var(--bg-main, #f8fafc)',
              border: '1px solid var(--border-light, #e2e8f0)',
              borderRadius: '12px',
              padding: '16px',
              textAlign: 'left',
              marginBottom: '16px',
              fontSize: '0.88rem',
              lineHeight: '1.6'
            }}>
              <div style={{ marginBottom: '6px' }}>
                <strong style={{ color: 'var(--primary-blue, #0c3d6c)' }}>{t('auth.summaryStore', 'Pharmacy / Store:')}</strong> {registrationSuccessData.companyName}
              </div>
              <div style={{ marginBottom: '6px' }}>
                <strong style={{ color: 'var(--text-dark, #0f172a)' }}>{t('auth.summaryContact', 'Contact Person:')}</strong> {registrationSuccessData.name}
              </div>
              <div style={{ marginBottom: '6px' }}>
                <strong style={{ color: 'var(--text-dark, #0f172a)' }}>{t('auth.summaryEmail', 'Registered Email:')}</strong> {registrationSuccessData.email}
              </div>
              <div style={{ marginBottom: '6px' }}>
                <strong style={{ color: 'var(--text-dark, #0f172a)' }}>{t('auth.summaryMobile', 'Mobile Number:')}</strong> +91 {registrationSuccessData.phone}
              </div>
              <div style={{ marginBottom: '6px' }}>
                <strong style={{ color: 'var(--text-dark, #0f172a)' }}>{t('auth.summaryDl1', 'Drug License 1 (Form 20):')}</strong> <span style={{ color: '#047857', fontWeight: '700' }}>{registrationSuccessData.drugLicense1 || t('auth.submittedBadge', 'Submitted')}</span>
              </div>
              <div style={{ marginBottom: '6px' }}>
                <strong style={{ color: 'var(--text-dark, #0f172a)' }}>{t('auth.summaryDl2', 'Drug License 2 (Form 21):')}</strong> <span style={{ color: '#047857', fontWeight: '700' }}>{registrationSuccessData.drugLicense2 || t('auth.submittedBadge', 'Submitted')}</span>
              </div>
              <div>
                <strong style={{ color: 'var(--text-dark, #0f172a)' }}>{t('auth.summaryPan', 'PAN Number:')}</strong> <span style={{ color: '#0c3d6c', fontWeight: '700' }}>{registrationSuccessData.pan || t('auth.submittedBadge', 'Submitted')}</span>
                {registrationSuccessData.gstin && (
                  <span style={{ marginLeft: '12px', color: '#64748b' }}>• GSTIN: {registrationSuccessData.gstin}</span>
                )}
              </div>
            </div>

            {/* Document Security Guarantee */}
            <div style={{
              backgroundColor: '#f0fdfa',
              border: '1px solid #99f6e4',
              borderRadius: '8px',
              padding: '10px 14px',
              textAlign: 'left',
              fontSize: '0.8rem',
              color: '#0f766e',
              lineHeight: '1.5',
              marginBottom: '16px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}>
              <Lock size={16} style={{ flexShrink: 0 }} />
              <span><strong>{t('auth.docSecurityTitle', 'Document Security Guarantee:')}</strong> {t('auth.docSecurityBody', 'Your uploaded Form 20, Form 21, and PAN documents are 256-Bit SSL encrypted and stored in our secure compliance vault. Documents are strictly used for FDCA wholesale authorization and never shared with external parties.')}</span>
            </div>

            <div style={{
              backgroundColor: 'rgba(10, 54, 92, 0.05)',
              border: '1px solid rgba(10, 54, 92, 0.22)',
              borderRadius: '8px',
              padding: '14px',
              textAlign: 'left',
              fontSize: '0.84rem',
              color: 'var(--primary-blue, #0a365c)',
              lineHeight: '1.55',
              marginBottom: '22px'
            }}>
              <strong>{t('auth.nextStepsTitle', 'Next Steps:')}</strong> {t('auth.nextStepsBody', 'Our regulatory compliance team is verifying your Form 20, Form 21, and PAN credentials. Upon SuperAdmin approval within 24 hours, an official activation email containing your Wholesale B2B Username & Password will be dispatched to your registered email address.')}
            </div>

            <button
              onClick={handleModalClose}
              style={{
                width: '100%',
                padding: '13px',
                borderRadius: '10px',
                backgroundColor: 'var(--primary-blue, #0c3d6c)',
                color: '#ffffff',
                border: 'none',
                fontWeight: '700',
                fontSize: '0.95rem',
                cursor: 'pointer',
                boxShadow: '0 4px 14px rgba(12, 61, 108, 0.25)'
              }}
            >
              Understood (Close)
            </button>
          </div>
        ) : (
        <>

        {/* Top Header: Clean Header in Sign In mode, Back Link in Register mode */}
        {isLogin && (
          <div style={{ marginBottom: '18px', textAlign: 'left', paddingRight: '36px' }}>
            <h3 style={{
              fontSize: '1.22rem',
              fontWeight: '800',
              color: 'var(--text-dark, #0f172a)',
              margin: '0 0 4px 0',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}>
              <Lock size={19} style={{ color: 'var(--primary-blue, #0a365c)' }} />
              <span>{t('auth.loginTitle', 'Chemist & Hospital Sign In')}</span>
            </h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-medium, #64748b)', margin: 0, lineHeight: '1.4' }}>
              Access live wholesale PTR rates, stock availability, and your pharmacy ledger.
            </p>
          </div>
        )}

        {isRegister && (
          <div style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            marginBottom: '14px',
            paddingBottom: '10px',
            borderBottom: '1px solid var(--border-light, #e2e8f0)',
            paddingRight: '36px'
          }}>
            <button
              type="button"
              onClick={() => { setAuthMode('login'); setError(''); setInfoMessage(''); }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                background: 'none',
                border: 'none',
                color: 'var(--primary-blue, #0a365c)',
                fontSize: '0.85rem',
                fontWeight: '700',
                cursor: 'pointer',
                padding: 0
              }}
            >
              <ArrowLeft size={16} />
              <span>← Back to Sign In</span>
            </button>
            <span style={{ fontSize: '0.88rem', fontWeight: '800', color: 'var(--text-dark)' }}>
              Register Medical Store
            </span>
          </div>
        )}

        {/* Back Button for Forgot Password Flow */}
        {(authMode === 'forgot-request' || authMode === 'forgot-verify') && (
          <div style={{ marginBottom: '18px' }}>
            <button
              type="button"
              onClick={() => {
                if (authMode === 'forgot-verify') {
                  setAuthMode('forgot-request');
                } else {
                  setAuthMode('login');
                }
                setError('');
                setInfoMessage('');
              }}
              style={{
                display: 'inline-flex', alignItems: 'center', gap: '6px',
                color: 'var(--primary-blue, #0a365c)', fontSize: '0.85rem', fontWeight: '600',
                background: 'none', border: 'none', cursor: 'pointer', padding: '4px 0'
              }}
            >
              <ArrowLeft size={16} />
              <span>{authMode === 'forgot-verify' ? 'Change Email / Phone' : 'Back to Log In'}</span>
            </button>
          </div>
        )}

        {/* Error Alert */}
        {error && (
          <div style={{
            display: 'flex', gap: '10px', alignItems: 'center', backgroundColor: '#fef2f2',
            color: '#b91c1c', padding: '12px 14px', borderRadius: '8px', marginBottom: '16px',
            fontSize: '0.85rem', border: '1px solid #fee2e2', lineHeight: '1.4'
          }}>
            <ShieldAlert size={17} style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}

        {/* Info Banner */}
        {infoMessage && (
          <div style={{
            display: 'flex', gap: '10px', alignItems: 'flex-start', backgroundColor: '#eff6ff',
            color: '#1d4ed8', padding: '12px 14px', borderRadius: '8px', marginBottom: '16px',
            fontSize: '0.85rem', border: '1px solid #dbeafe', lineHeight: '1.4'
          }}>
            <CheckCircle2 size={17} style={{ flexShrink: 0, marginTop: '2px', color: 'var(--primary-blue, #0a365c)' }} />
            <span>{infoMessage}</span>
          </div>
        )}

        {/* ======================================================== */}
        {/* VIEW 1: CHEMIST SIGN IN                                  */}
        {/* ======================================================== */}
        {isLogin && (
          <form onSubmit={handleSubmit} className="login-form" data-auth-mode="login" style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
              <label style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-dark)' }}>
                {t('auth.emailLabel', 'Email Address or Mobile')} <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <div style={{ position: 'relative' }}>
                <Mail size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-light)' }} />
                <input 
                  type="email" 
                  name="email" 
                  required 
                  autoComplete="email"
                  inputMode="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  className="login-input"
                  data-no-uppercase="true"
                  value={formData.email || ''} 
                  onChange={handleChange}
                  placeholder={t('auth.emailPlaceholder', 'example@mail.com')}
                  style={{ width: '100%', minHeight: '44px', padding: '10px 12px 10px 38px', borderRadius: '8px', border: '1px solid var(--border-light)', fontSize: '16px', boxSizing: 'border-box' }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
              <label style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-dark)' }}>
                {t('auth.passwordLabel', 'Password')} <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <div style={{ position: 'relative' }}>
                <Lock size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-light)' }} />
                <input 
                  type={showLoginPassword ? 'text' : 'password'} 
                  name="password" 
                  required 
                  autoComplete="current-password"
                  className="login-input"
                  data-no-uppercase="true"
                  value={formData.password || ''} 
                  onChange={handleChange}
                  placeholder="••••••••"
                  style={{ width: '100%', minHeight: '44px', padding: '10px 44px 10px 38px', borderRadius: '8px', border: '1px solid var(--border-light)', fontSize: '16px', boxSizing: 'border-box' }}
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPassword(!showLoginPassword)}
                  style={{
                    position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)',
                    background: 'none', border: 'none', color: 'var(--text-light)', cursor: 'pointer', padding: '2px',
                    display: 'flex', alignItems: 'center'
                  }}
                  title={showLoginPassword ? t('auth.hidePassword', 'Hide password') : t('auth.showPassword', 'Show password')}
                  aria-label={showLoginPassword ? t('auth.hidePassword', 'Hide password') : t('auth.showPassword', 'Show password')}
                >
                  {showLoginPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>

              {/* Forgot Password Link */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '4px' }}>
                <button
                  type="button"
                  onClick={openForgotPassword}
                  style={{
                    background: 'none', border: 'none', color: 'var(--primary-blue)',
                    fontSize: '0.82rem', fontWeight: '700', cursor: 'pointer', padding: '2px 0',
                    textDecoration: 'underline'
                  }}
                >
                  {t('auth.forgotPassword', 'Forgot Password?')}
                </button>
              </div>
            </div>

            {/* Turnstile Widget - only required for web browser requests */}
            <TurnstileWidget key={turnstileResetKey}
              ref={turnstileRef}
              onVerify={setTurnstileToken}
              onExpire={() => setTurnstileToken('')}
              onError={() => setTurnstileToken('')}
            />

            {turnstileWarning && (
              <div style={{ fontSize: '0.85rem', color: '#ef4444', fontWeight: 600, marginBottom: '4px' }}>
                {turnstileWarning}
              </div>
            )}

            <button 
              type="submit" 
              disabled={loading || retryCountdown > 0 || !turnstileToken}
              className="btn btn-primary"
              style={{ width: '100%', padding: '11px', marginTop: '4px', borderRadius: '8px', fontWeight: '700', fontSize: '0.92rem' }}
            >
              {loading 
                ? t('auth.authenticating', 'Signing In...') 
                : retryCountdown > 0 
                  ? `Retry in ${retryCountdown}s...`
                  : t('auth.loginBtn', 'Sign In to Account')}
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', margin: '4px 0' }}>
              <div style={{ flex: 1, height: '1px', backgroundColor: 'var(--border-light, #e2e8f0)' }} />
              <span style={{ fontSize: '0.74rem', fontWeight: '700', color: 'var(--text-light, #94a3b8)', textTransform: 'uppercase' }}>or</span>
              <div style={{ flex: 1, height: '1px', backgroundColor: 'var(--border-light, #e2e8f0)' }} />
            </div>

            <button
              type="button"
              onClick={handleGoogleContinue}
              disabled={googleLoading || loading}
              style={{
                width: '100%',
                padding: '10px 14px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#ffffff',
                color: '#0f172a',
                fontWeight: '700',
                fontSize: '0.88rem',
                cursor: googleLoading ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '10px',
                boxShadow: '0 1px 3px rgba(15, 23, 42, 0.06)'
              }}
            >
              <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
                <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
              </svg>
              <span>{googleLoading ? 'Connecting Google...' : 'Continue with Google'}</span>
            </button>

            {/* B2B Onboarding Welcome Card (Replaces redundant register link) */}
            <div style={{
              marginTop: '16px',
              padding: '14px 16px',
              borderRadius: '12px',
              backgroundColor: 'var(--bg-main, #f8fafc)',
              border: '1px solid var(--border-light, #e2e8f0)',
              textAlign: 'center'
            }}>
              <div style={{ fontSize: '0.86rem', fontWeight: '800', color: 'var(--text-dark)', marginBottom: '3px' }}>
                New Retail Chemist or Hospital?
              </div>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-medium, #64748b)', margin: '0 0 10px 0', lineHeight: '1.4' }}>
                Join Niyansh Pharma's B2B distribution network for live PTR pricing, 10+1 bonus schemes, credit billing, and same-day delivery across Gujarat.
              </p>
              <button
                type="button"
                onClick={() => { setAuthMode('register'); setRegisterStep(1); setError(''); setInfoMessage(''); }}
                style={{
                  width: '100%',
                  padding: '9px 14px',
                  borderRadius: '7px',
                  fontSize: '0.82rem',
                  fontWeight: '700',
                  backgroundColor: '#ffffff',
                  color: 'var(--primary-blue, #0a365c)',
                  border: '1.5px solid var(--primary-blue, #0a365c)',
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px'
                }}
              >
                <span>{t('auth.registerNewStoreBtn', 'Register New Medical Store ➔')}</span>
              </button>
            </div>
          </form>
        )}

        {/* ======================================================== */}
        {/* VIEW 2: SMART 2-STEP CHEMIST REGISTRATION                */}
        {/* ======================================================== */}
        {isRegister && (
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            
            {/* Step Progress Stepper Header */}
            <div style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              marginBottom: '10px',
              paddingBottom: '12px',
              borderBottom: '1px solid var(--border-light, #e2e8f0)'
            }}>
              <div 
                onClick={() => { if (registerStep === 2) setRegisterStep(1); }}
                style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: registerStep === 2 ? 'pointer' : 'default' }}
              >
                <span style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '24px',
                  height: '24px',
                  borderRadius: '50%',
                  backgroundColor: registerStep === 1 ? 'var(--primary-blue, #0a365c)' : '#0f766e',
                  color: '#ffffff',
                  fontSize: '0.76rem',
                  fontWeight: '800'
                }}>
                  {registerStep === 2 ? '✓' : '1'}
                </span>
                <span style={{ fontSize: '0.84rem', fontWeight: '700', color: registerStep === 1 ? 'var(--primary-blue, #0a365c)' : '#0f766e' }}>
                  1. Store & Contact Info
                </span>
              </div>

              <span style={{ color: 'var(--border-light, #cbd5e1)', fontWeight: 'bold' }}>➔</span>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '24px',
                  height: '24px',
                  borderRadius: '50%',
                  backgroundColor: registerStep === 2 ? 'var(--primary-blue, #0a365c)' : '#94a3b8',
                  color: '#ffffff',
                  fontSize: '0.76rem',
                  fontWeight: '800'
                }}>
                  2
                </span>
                <span style={{ fontSize: '0.84rem', fontWeight: '700', color: registerStep === 2 ? 'var(--primary-blue, #0a365c)' : 'var(--text-light, #94a3b8)' }}>
                  2. Licenses & KYC
                </span>
              </div>
            </div>

            {/* STEP 1: STORE & CONTACT DETAILS */}
            {registerStep === 1 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {!formData.googleId ? (
                  <button
                    type="button"
                    onClick={handleGoogleContinue}
                    disabled={googleLoading || loading}
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: '#f8fafc',
                      color: '#0f172a',
                      fontWeight: '700',
                      fontSize: '0.84rem',
                      cursor: googleLoading ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '9px'
                    }}
                  >
                    <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true">
                      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
                      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
                      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
                      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
                    </svg>
                    <span>{googleLoading ? 'Connecting Google...' : 'Auto-fill Name & Email with Google'}</span>
                  </button>
                ) : (
                  <div style={{
                    padding: '8px 12px',
                    borderRadius: '8px',
                    backgroundColor: '#ecfdf5',
                    border: '1px solid #a7f3d0',
                    color: '#065f46',
                    fontSize: '0.8rem',
                    fontWeight: '700',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '8px'
                  }}>
                    <span>✓ Google Account Linked ({formData.email}) — Password not required</span>
                    <button
                      type="button"
                      onClick={() => setFormData((prev) => ({ ...prev, googleId: '' }))}
                      style={{ background: 'none', border: 'none', color: '#047857', fontSize: '0.75rem', fontWeight: '700', cursor: 'pointer', textDecoration: 'underline' }}
                    >
                      Change
                    </button>
                  </div>
                )}
                {/* Store Name & Contact Name */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 250px), 1fr))', gap: '12px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <label style={{ fontSize: '0.82rem', fontWeight: '700', color: 'var(--text-dark)' }}>
                      {t('auth.companyLabel', 'Chemist / Store Name')} <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <div style={{ position: 'relative' }}>
                      <Building size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-light)' }} />
                      <input 
                        type="text" 
                        name="companyName" 
                        required
                        value={formData.companyName || ''} 
                        onChange={handleChange}
                        placeholder={t('auth.companyPlaceholder', 'e.g. Niyansh Medical Store')}
                        style={{ width: '100%', padding: '9px 10px 9px 36px', borderRadius: '7px', border: '1px solid var(--border-light)', fontSize: '0.86rem' }}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <label style={{ fontSize: '0.82rem', fontWeight: '700', color: 'var(--text-dark)' }}>
                      {t('auth.nameLabel', 'Contact Person Name')} <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <div style={{ position: 'relative' }}>
                      <User size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-light)' }} />
                      <input 
                        type="text" 
                        name="name" 
                        required 
                        value={formData.name || ''} 
                        onChange={handleChange}
                        placeholder={t('auth.namePlaceholder', 'e.g. John Doe')}
                        style={{ width: '100%', padding: '9px 10px 9px 36px', borderRadius: '7px', border: '1px solid var(--border-light)', fontSize: '0.86rem' }}
                      />
                    </div>
                  </div>
                </div>

                {/* Mobile Phone & Business Email */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 250px), 1fr))', gap: '12px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <label style={{ fontSize: '0.82rem', fontWeight: '700', color: 'var(--text-dark)' }}>
                      {t('auth.phoneLabel', '10-Digit Mobile Number')} <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <div style={{ position: 'relative' }}>
                      <Phone size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-light)' }} />
                      <input 
                        type="tel" 
                        inputMode="numeric"
                        autoComplete="tel"
                        name="phone" 
                        required
                        maxLength={10}
                        value={formData.phone || ''} 
                        onChange={handleChange}
                        placeholder={t('auth.phonePlaceholder', '10-digit mobile number')}
                        style={{ width: '100%', padding: '9px 10px 9px 36px', borderRadius: '7px', border: '1px solid var(--border-light)', fontSize: '0.86rem' }}
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <label style={{ fontSize: '0.82rem', fontWeight: '700', color: 'var(--text-dark)' }}>
                      {t('auth.emailLabel', 'Business Email Address')} <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <div style={{ position: 'relative' }}>
                      <Mail size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-light)' }} />
                      <input 
                        type="email" 
                        inputMode="email"
                        autoCapitalize="none"
                        autoCorrect="off"
                        autoComplete="email"
                        name="email" 
                        required 
                        readOnly={Boolean(formData.googleId)}
                        value={formData.email || ''} 
                        onChange={handleChange}
                        placeholder={t('auth.emailPlaceholder', 'pharmacy@example.com')}
                        style={{
                          width: '100%',
                          padding: '9px 10px 9px 36px',
                          borderRadius: '7px',
                          border: '1px solid var(--border-light)',
                          fontSize: '0.86rem',
                          backgroundColor: formData.googleId ? '#f1f5f9' : '#ffffff'
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Password Field (optional / hidden when Google Linked) */}
                {!formData.googleId && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <label style={{ fontSize: '0.82rem', fontWeight: '700', color: 'var(--text-dark)' }}>
                    {t('auth.passwordLabel', 'Account Password')} <span style={{ color: '#ef4444' }}>* (Min 8 chars, strong)</span>
                  </label>
                  <div style={{ position: 'relative' }}>
                    <Lock size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-light)' }} />
                    <input 
                      type={showLoginPassword ? 'text' : 'password'} 
                      autoComplete="new-password"
                      name="password" 
                      required 
                      minLength={8}
                      value={formData.password || ''} 
                      onChange={handleChange}
                      placeholder="Strong password (min 8 chars)"
                      style={{
                        width: '100%',
                        padding: '9px 40px 9px 36px',
                        borderRadius: '7px',
                        border: `1px solid ${validatePassword(formData.password || '', false).valid ? '#059669' : 'var(--border-light)'}`,
                        fontSize: '0.86rem',
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPassword(!showLoginPassword)}
                      style={{
                        position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)',
                        background: 'none', border: 'none', color: 'var(--text-light)', cursor: 'pointer', padding: '2px',
                        display: 'flex', alignItems: 'center'
                      }}
                      title={showLoginPassword ? 'Hide password' : 'Show password'}
                    >
                      {showLoginPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  <PasswordChecklist password={formData.password || ''} />
                </div>
                )}

                {/* Shop Address, Pincode Auto-fill, City & State */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <label style={{ fontSize: '0.82rem', fontWeight: '700', color: 'var(--text-dark)' }}>
                    Shop / Godown Address
                  </label>
                  <input
                    type="text"
                    name="address"
                    value={formData.address || ''}
                    onChange={handleChange}
                    placeholder="Building / Street / Area"
                    style={{ width: '100%', padding: '9px 12px', borderRadius: '7px', border: '1px solid var(--border-light)', fontSize: '0.86rem' }}
                  />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  <label style={{ fontSize: '0.82rem', fontWeight: '700', color: 'var(--text-dark)' }}>
                    Pincode
                  </label>
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                    <input
                      type="text"
                      name="pincode"
                      inputMode="numeric"
                      maxLength={6}
                      value={formData.pincode || ''}
                      onChange={handleChange}
                      placeholder="e.g. 360001"
                      style={{
                        width: '100%',
                        padding: '9px 12px',
                        paddingRight: pinLoading ? '34px' : '12px',
                        borderRadius: '7px',
                        border: '1px solid var(--border-light)',
                        fontSize: '0.86rem',
                      }}
                    />
                    {pinLoading && (
                      <span
                        aria-label="Looking up pincode"
                        style={{
                          position: 'absolute',
                          right: '10px',
                          width: '14px',
                          height: '14px',
                          border: '2px solid #cbd5e1',
                          borderTopColor: '#0f766e',
                          borderRadius: '50%',
                          animation: 'spin 0.7s linear infinite',
                        }}
                      />
                    )}
                  </div>
                  {pinStatus === 'success' && pinLabel && (
                    <span style={{ fontSize: '0.75rem', color: '#0f766e', fontWeight: '600' }}>
                      ✓ {pinLabel}
                    </span>
                  )}
                  {pinStatus === 'not_found' && (
                    <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                      Pincode not found — please enter City &amp; State manually.
                    </span>
                  )}
                  {pinStatus === 'error' && (
                    <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                      Could not look up pincode — enter City &amp; State manually.
                    </span>
                  )}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <label style={{ fontSize: '0.82rem', fontWeight: '700', color: 'var(--text-dark)' }}>
                      City / District
                    </label>
                    <input
                      type="text"
                      name="city"
                      value={formData.city || ''}
                      onChange={handleChange}
                      placeholder="City / District"
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '7px', border: '1px solid var(--border-light)', fontSize: '0.86rem' }}
                    />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <label style={{ fontSize: '0.82rem', fontWeight: '700', color: 'var(--text-dark)' }}>
                      State
                    </label>
                    <input
                      type="text"
                      name="state"
                      value={formData.state || ''}
                      onChange={handleChange}
                      placeholder="State"
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '7px', border: '1px solid var(--border-light)', fontSize: '0.86rem' }}
                    />
                  </div>
                </div>

                {/* Continue to Step 2 Button */}
                <button 
                  type="button" 
                  onClick={handleProceedToStep2}
                  disabled={!formData.googleId && !validatePassword(formData.password || '', false).valid}
                  className="btn btn-primary"
                  style={{
                    width: '100%',
                    padding: '11px',
                    marginTop: '8px',
                    borderRadius: '8px',
                    fontWeight: '700',
                    fontSize: '0.92rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    opacity: !formData.googleId && !validatePassword(formData.password || '', false).valid ? 0.55 : 1,
                    cursor: !formData.googleId && !validatePassword(formData.password || '', false).valid ? 'not-allowed' : 'pointer',
                  }}
                >
                  <span>Continue to Licenses & KYC ➔</span>
                </button>
              </div>
            )}

            {/* STEP 2: LICENSES & KYC DOCUMENT UPLOADS */}
            {registerStep === 2 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                
                {/* Back button link */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <button
                    type="button"
                    onClick={() => { setRegisterStep(1); setError(''); }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      background: 'none',
                      border: 'none',
                      color: 'var(--primary-blue, #0a365c)',
                      fontSize: '0.82rem',
                      fontWeight: '700',
                      cursor: 'pointer',
                      padding: '2px 0'
                    }}
                  >
                    <ArrowLeft size={15} />
                    <span>← Edit Store & Contact Info</span>
                  </button>
                  <span style={{ fontSize: '0.74rem', color: '#0f766e', backgroundColor: '#f0fdfa', padding: '3px 8px', borderRadius: '6px', fontWeight: '700' }}>
                    Step 2 of 2
                  </span>
                </div>

                {/* Section 1: Tax Credentials (PAN Required, GSTIN Optional) */}
                <div style={{
                  backgroundColor: 'var(--bg-main, #f8fafc)',
                  padding: '12px 14px',
                  borderRadius: '10px',
                  border: '1px solid var(--border-light, #e2e8f0)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px' }}>
                    <span style={{ fontSize: '0.84rem', fontWeight: '800', color: 'var(--primary-blue, #0a365c)' }}>
                      1. Tax Identity (PAN & GSTIN)
                    </span>
                    <span style={{ fontSize: '0.72rem', color: '#0f766e', backgroundColor: '#f0fdfa', padding: '2px 8px', borderRadius: '6px', fontWeight: '700' }}>
                      PAN Required • GSTIN Optional
                    </span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 250px), 1fr))', gap: '12px' }}>
                    {/* PAN Card - FIRST (Required) */}
                    <div style={{ backgroundColor: '#ffffff', border: '1.5px solid #93c5fd', borderRadius: '8px', padding: '10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '0.8rem', fontWeight: '800', color: '#0c3d6c' }}>
                          PAN Number <span style={{ color: '#ef4444' }}>*</span>
                        </span>
                        <span style={{ fontSize: '0.7rem', color: '#ef4444', fontWeight: '700' }}>(Required)</span>
                      </div>
                      <input 
                        type="text" 
                        name="pan" 
                        required
                        maxLength={10}
                        value={formData.pan || ''} 
                        onChange={handleChange}
                        placeholder="e.g. ABCDE1234F"
                        style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.82rem', fontWeight: '600' }}
                      />
                      {docFiles.pan ? (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.74rem', backgroundColor: '#ecfdf5', color: '#065f46', padding: '4px 8px', borderRadius: '5px', border: '1px solid #a7f3d0' }}>
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '170px', fontWeight: '600' }}>
                            ✓ {docFiles.pan.name} ({docFiles.pan.sizeStr || `${docFiles.pan.sizeKB} KB`})
                          </span>
                          <button type="button" onClick={() => handleRemoveFile('pan')} style={{ background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer', fontWeight: '800' }}>✕</button>
                        </div>
                      ) : (
                        <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px', fontSize: '0.74rem', fontWeight: '700', color: '#ffffff', backgroundColor: '#0284c7', padding: '6px 8px', borderRadius: '5px', cursor: 'pointer' }}>
                          <Upload size={12} />
                          <span>Attach PAN Card Photo * (Required)</span>
                          <input type="file" accept=".pdf, .jpg, .jpeg, .png, .webp" style={{ display: 'none' }} onChange={(e) => handleFileUpload(e, 'pan')} />
                        </label>
                      )}
                    </div>

                    {/* GSTIN Card - SECOND (Optional) */}
                    <div style={{ backgroundColor: '#ffffff', border: '1px solid var(--border-light, #cbd5e1)', borderRadius: '8px', padding: '10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '0.8rem', fontWeight: '700', color: 'var(--text-dark)' }}>GSTIN Number</span>
                        <span style={{ fontSize: '0.7rem', color: '#64748b' }}>(Optional)</span>
                      </div>
                      <input 
                        type="text" 
                        name="gstin" 
                        maxLength={15}
                        value={formData.gstin || ''} 
                        onChange={handleChange}
                        placeholder="e.g. 24AAAAA0000A1Z"
                        style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.82rem' }}
                      />
                      {docFiles.gstin ? (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.74rem', backgroundColor: '#ecfdf5', color: '#065f46', padding: '4px 8px', borderRadius: '5px', border: '1px solid #a7f3d0' }}>
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '170px', fontWeight: '600' }}>
                            ✓ {docFiles.gstin.name} ({docFiles.gstin.sizeStr || `${docFiles.gstin.sizeKB} KB`})
                          </span>
                          <button type="button" onClick={() => handleRemoveFile('gstin')} style={{ background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer', fontWeight: '800' }}>✕</button>
                        </div>
                      ) : (
                        <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px', fontSize: '0.74rem', fontWeight: '700', color: '#0284c7', backgroundColor: '#e0f2fe', padding: '6px 8px', borderRadius: '5px', cursor: 'pointer' }}>
                          <Upload size={12} />
                          <span>Attach GST Certificate (Optional)</span>
                          <input type="file" accept=".pdf, .jpg, .jpeg, .png, .webp" style={{ display: 'none' }} onChange={(e) => handleFileUpload(e, 'gstin')} />
                        </label>
                      )}
                    </div>
                  </div>
                </div>

                {/* Section 2: Drug Licenses (Form 20 & 21 BOTH REQUIRED) */}
                <div style={{
                  backgroundColor: 'var(--bg-main, #f8fafc)',
                  padding: '12px 14px',
                  borderRadius: '10px',
                  border: '1px solid var(--border-light, #e2e8f0)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px' }}>
                    <span style={{ fontSize: '0.84rem', fontWeight: '800', color: 'var(--primary-blue, #0a365c)' }}>
                      2. Drug Licenses (Form 20 & 21)
                    </span>
                    <span style={{ fontSize: '0.72rem', color: '#b91c1c', backgroundColor: '#fee2e2', padding: '2px 8px', borderRadius: '10px', fontWeight: '800' }}>
                      Both Form 20 & Form 21 Required
                    </span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 250px), 1fr))', gap: '12px' }}>
                    {/* Drug License 1 (Form 20) - REQUIRED */}
                    <div style={{ backgroundColor: '#ffffff', border: '1.5px solid #93c5fd', borderRadius: '8px', padding: '10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '0.8rem', fontWeight: '800', color: '#0c3d6c' }}>
                          Drug License 1 (Form 20) <span style={{ color: '#ef4444' }}>*</span>
                        </span>
                        <span style={{ fontSize: '0.7rem', color: '#ef4444', fontWeight: '800' }}>(Required)</span>
                      </div>
                      <input 
                        type="text" 
                        name="drugLicense1" 
                        required
                        value={formData.drugLicense1 || ''} 
                        onChange={handleChange}
                        placeholder="e.g. 20B/1234 or G/20/1234"
                        style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.82rem', fontWeight: '600' }}
                      />
                      {docFiles.drugLicense1 ? (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.74rem', backgroundColor: '#ecfdf5', color: '#065f46', padding: '4px 8px', borderRadius: '5px', border: '1px solid #a7f3d0' }}>
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '170px', fontWeight: '600' }}>
                            ✓ {docFiles.drugLicense1.name} ({docFiles.drugLicense1.sizeStr || `${docFiles.drugLicense1.sizeKB} KB`})
                          </span>
                          <button type="button" onClick={() => handleRemoveFile('drugLicense1')} style={{ background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer', fontWeight: '800' }}>✕</button>
                        </div>
                      ) : (
                        <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px', fontSize: '0.74rem', fontWeight: '700', color: '#ffffff', backgroundColor: '#0284c7', padding: '6px 8px', borderRadius: '5px', cursor: 'pointer' }}>
                          <Upload size={12} />
                          <span>Attach Form 20 License * (Required)</span>
                          <input type="file" accept=".pdf, .jpg, .jpeg, .png, .webp" style={{ display: 'none' }} onChange={(e) => handleFileUpload(e, 'drugLicense1')} />
                        </label>
                      )}
                    </div>

                    {/* Drug License 2 (Form 21) - REQUIRED */}
                    <div style={{ backgroundColor: '#ffffff', border: '1.5px solid #93c5fd', borderRadius: '8px', padding: '10px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '0.8rem', fontWeight: '800', color: '#0c3d6c' }}>
                          Drug License 2 (Form 21) <span style={{ color: '#ef4444' }}>*</span>
                        </span>
                        <span style={{ fontSize: '0.7rem', color: '#ef4444', fontWeight: '800' }}>(Required)</span>
                      </div>
                      <input 
                        type="text" 
                        name="drugLicense2" 
                        required
                        value={formData.drugLicense2 || ''} 
                        onChange={handleChange}
                        placeholder="e.g. 21B/5678 or G/21/5678"
                        style={{ width: '100%', padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.82rem', fontWeight: '600' }}
                      />
                      {docFiles.drugLicense2 ? (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.74rem', backgroundColor: '#ecfdf5', color: '#065f46', padding: '4px 8px', borderRadius: '5px', border: '1px solid #a7f3d0' }}>
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '170px', fontWeight: '600' }}>
                            ✓ {docFiles.drugLicense2.name} ({docFiles.drugLicense2.sizeStr || `${docFiles.drugLicense2.sizeKB} KB`})
                          </span>
                          <button type="button" onClick={() => handleRemoveFile('drugLicense2')} style={{ background: 'none', border: 'none', color: '#dc2626', cursor: 'pointer', fontWeight: '800' }}>✕</button>
                        </div>
                      ) : (
                        <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px', fontSize: '0.74rem', fontWeight: '700', color: '#ffffff', backgroundColor: '#0284c7', padding: '6px 8px', borderRadius: '5px', cursor: 'pointer' }}>
                          <Upload size={12} />
                          <span>Attach Form 21 License * (Required)</span>
                          <input type="file" accept=".pdf, .jpg, .jpeg, .png, .webp" style={{ display: 'none' }} onChange={(e) => handleFileUpload(e, 'drugLicense2')} />
                        </label>
                      )}
                    </div>
                  </div>
                </div>

                {/* Document Format & Max Size Info Strip */}
                <div style={{
                  padding: '10px 14px',
                  borderRadius: '8px',
                  backgroundColor: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '8px'
                }}>
                  <div style={{ fontSize: '0.78rem', color: '#166534', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '600' }}>
                    <ShieldAlert size={15} style={{ color: '#16a34a', flexShrink: 0 }} />
                    <span>Max 5 MB per file • Supported: PDF, JPG, JPEG, PNG, WEBP • 256-Bit SSL Encrypted</span>
                  </div>
                  <div style={{ display: 'flex', gap: '10px' }}>
                    <a href="https://www.iloveimg.com/compress-image" target="_blank" rel="noopener noreferrer" style={{ fontSize: '0.74rem', color: '#0284c7', fontWeight: '700', textDecoration: 'underline' }}>Compress Image ↗</a>
                    <a href="https://www.ilovepdf.com/compress_pdf" target="_blank" rel="noopener noreferrer" style={{ fontSize: '0.74rem', color: '#0284c7', fontWeight: '700', textDecoration: 'underline' }}>Compress PDF ↗</a>
                  </div>
                </div>

                {/* Turnstile Widget */}
                <TurnstileWidget
                  key={turnstileResetKey}
                  ref={turnstileRef}
                  onVerify={setTurnstileToken}
                  onExpire={() => setTurnstileToken('')}
                  onError={() => setTurnstileToken('')}
                />
                
                {/* Turnstile Status Warning */}
                {turnstileWarning && (
                  <div style={{ fontSize: '0.85rem', color: '#ef4444', fontWeight: 600, marginBottom: '4px' }}>
                    {turnstileWarning}
                  </div>
                )}

                {/* Action Buttons: Back & Complete Registration */}
                <div style={{ display: 'flex', gap: '10px', marginTop: '4px' }}>
                  <button 
                    type="button" 
                    onClick={() => { setRegisterStep(1); setError(''); }}
                    className="btn btn-outline"
                    style={{ flex: 1, padding: '11px', borderRadius: '8px', fontWeight: '700', fontSize: '0.88rem' }}
                  >
                    ← Back
                  </button>
                  <button 
                    type="submit" 
                    disabled={loading || Object.values(docFiles).some((d) => d && d.uploading)}
                    className="btn btn-primary"
                    style={{ flex: 2, padding: '11px', borderRadius: '8px', fontWeight: '700', fontSize: '0.88rem' }}
                  >
                    {loading
                      ? 'Submitting Application...'
                      : Object.values(docFiles).some((d) => d && d.uploading)
                        ? 'Uploading Documents...'
                        : 'Complete Registration ✓'}
                  </button>
                </div>
              </div>
            )}

            {/* Bottom Switch back to Sign In */}
            <div style={{ textAlign: 'center', marginTop: '10px', fontSize: '0.84rem', color: 'var(--text-medium)' }}>
              <span>Already have an approved account? </span>
              <button 
                type="button"
                onClick={() => { setAuthMode('login'); setError(''); setInfoMessage(''); }}
                style={{ color: 'var(--primary-blue)', fontWeight: '700', textDecoration: 'underline', background: 'none', border: 'none', cursor: 'pointer' }}
              >
                Sign In ➔
              </button>
            </div>
          </form>
        )}

        {/* ======================================================== */}
        {/* VIEW 3: FORGOT PASSWORD - STEP 1 (REQUEST OTP)          */}
        {/* ======================================================== */}
        {authMode === 'forgot-request' && (
          <div>
            <div style={{ textAlign: 'center', marginBottom: '22px' }}>
              <div style={{
                width: '54px', height: '54px', borderRadius: '50%', backgroundColor: '#eff6ff',
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: '12px',
                color: 'var(--primary-blue)', border: '1px solid #bfdbfe'
              }}>
                <KeyRound size={26} />
              </div>
              <h3 style={{ fontSize: '1.25rem', color: 'var(--primary-blue)', marginBottom: '6px', fontWeight: '700' }}>
                Forgot Password?
              </h3>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-medium)', lineHeight: '1.5' }}>
                Enter your registered wholesale email address or mobile number. We will generate a 6-digit verification code to reset your password.
              </p>
            </div>

            <form onSubmit={handleRequestResetOtp} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                <label style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-dark)' }}>
                  Registered Email or Phone <span className="required-star">*</span>
                </label>
                <div style={{ position: 'relative' }}>
                  <Mail size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-light)' }} />
                  <input 
                    type="text" 
                    required 
                    value={forgotEmail} 
                    onChange={(e) => {
                      setForgotEmail(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="e.g. store@gmail.com or 98250xxxxx"
                    style={{
                      width: '100%',
                      padding: '10px 36px 10px 38px',
                      borderRadius: '6px',
                      border: `1px solid ${
                        (() => {
                          const v = (forgotEmail || '').trim();
                          if (!v) return 'var(--border-light)';
                          if (v.includes('@')) return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? '#059669' : '#dc2626';
                          return /^\d{10}$/.test(v.replace(/[\s\-()]/g, '').replace(/^\+91/, '')) ? '#059669' : '#dc2626';
                        })()
                      }`,
                      fontSize: '0.9rem',
                    }}
                  />
                  {(() => {
                    const v = (forgotEmail || '').trim();
                    const ok = v && (v.includes('@')
                      ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
                      : /^\d{10}$/.test(v.replace(/[\s\-()]/g, '').replace(/^\+91/, '')));
                    return ok ? (
                      <CheckCircle2 size={16} color="#059669" style={{ position: 'absolute', right: '11px', top: '50%', transform: 'translateY(-50%)' }} />
                    ) : null;
                  })()}
                </div>
                {(() => {
                  const v = (forgotEmail || '').trim();
                  if (!v) return null;
                  const ok = v.includes('@')
                    ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)
                    : /^\d{10}$/.test(v.replace(/[\s\-()]/g, '').replace(/^\+91/, ''));
                  return ok ? null : (
                    <span style={{ fontSize: '0.76rem', color: '#dc2626', fontWeight: 500 }}>
                      Enter a valid email address or 10-digit mobile number.
                    </span>
                  );
                })()}
              </div>

              {/* Turnstile Widget for forgot-password (single-use token) */}
              <TurnstileWidget
                key={turnstileResetKey}
                ref={turnstileRef}
                onVerify={setTurnstileToken}
                onExpire={() => setTurnstileToken('')}
                onError={() => setTurnstileToken('')}
              />

              {turnstileWarning && (
                <div style={{ fontSize: '0.85rem', color: '#ef4444', fontWeight: 600 }}>
                  {turnstileWarning}
                </div>
              )}

              <button
                type="submit"
                disabled={loading || !turnstileToken}
                className="btn btn-primary"
                style={{ width: '100%', padding: '12px', borderRadius: '6px', fontWeight: '700', marginTop: '6px' }}
              >
                {loading ? 'Sending Code...' : 'Send Verification Code'}
              </button>
            </form>

            {/* Wholesale WhatsApp Help Banner */}
            <div style={{
              marginTop: '22px', padding: '14px', borderRadius: '8px',
              backgroundColor: '#f8fafc', border: '1px solid var(--border-light)',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <MessageCircle size={20} color="#16a34a" />
                <div style={{ fontSize: '0.8rem', color: 'var(--text-medium)' }}>
                  Need urgent help? <br />
                  <strong style={{ color: 'var(--text-dark)' }}>Wholesale Desk Support</strong>
                </div>
              </div>
              <a
                href={`https://wa.me/919316566894?text=${encodeURIComponent(`Hello Niyansh Pharma, I need help resetting password for account: ${forgotEmail || ''}`)}`}
                target="_blank"
                rel="noreferrer"
                style={{
                  fontSize: '0.78rem', fontWeight: '700', color: '#16a34a',
                  backgroundColor: '#dcfce7', padding: '6px 12px', borderRadius: '6px',
                  textDecoration: 'none', whiteSpace: 'nowrap'
                }}
              >
                WhatsApp Desk
              </a>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* VIEW 4: FORGOT PASSWORD - STEP 2 (ENTER CODE & RESET)    */}
        {/* ======================================================== */}
        {authMode === 'forgot-verify' && (
          <div>
            <div style={{ textAlign: 'center', marginBottom: '20px' }}>
              <div style={{
                width: '54px', height: '54px', borderRadius: '50%', backgroundColor: '#eff6ff',
                display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: '10px',
                color: 'var(--primary-blue)', border: '1px solid #bfdbfe'
              }}>
                <Lock size={26} />
              </div>
              <h3 style={{ fontSize: '1.25rem', color: 'var(--primary-blue)', marginBottom: '4px', fontWeight: '700' }}>
                Reset Your Password
              </h3>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-medium)' }}>
                Code generated for <strong style={{ color: 'var(--text-dark)' }}>{forgotEmail}</strong>
              </p>
            </div>

            {/* Fallback OTP Auto-fill Box if Server has no SMTP configured */}
            {serverOtp && (
              <div style={{
                backgroundColor: '#fefce8', border: '1px solid #fef08a', borderRadius: '8px',
                padding: '10px 14px', marginBottom: '16px', display: 'flex', alignItems: 'center',
                justifyContent: 'space-between', fontSize: '0.85rem', color: '#854d0e'
              }}>
                <div>
                  <span style={{ fontWeight: '600' }}>Reset Code: </span>
                  <span style={{ fontFamily: 'monospace', fontWeight: '800', fontSize: '1rem', letterSpacing: '2px', color: '#713f12' }}>
                    {serverOtp}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setResetData({ ...resetData, otp: serverOtp })}
                  style={{
                    backgroundColor: '#ca8a04', color: '#ffffff', fontSize: '0.75rem',
                    fontWeight: '700', padding: '4px 10px', borderRadius: '5px', border: 'none', cursor: 'pointer'
                  }}
                >
                  Fill Code
                </button>
              </div>
            )}

            <form onSubmit={handleResetPassword} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              
              {/* 6-Digit Verification Code */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-dark)' }}>
                    6-Digit Verification Code <span className="required-star">*</span>
                  </label>
                  <button
                    type="button"
                    disabled={countdown > 0 || loading}
                    onClick={() => handleRequestResetOtp()}
                    style={{
                      background: 'none', border: 'none', 
                      color: countdown > 0 ? 'var(--text-light)' : 'var(--primary-blue)',
                      fontSize: '0.78rem', fontWeight: '700', cursor: countdown > 0 ? 'default' : 'pointer',
                      display: 'inline-flex', alignItems: 'center', gap: '4px'
                    }}
                  >
                    <RotateCcw size={12} />
                    {countdown > 0 ? `Resend in ${countdown}s` : 'Resend Code'}
                  </button>
                </div>
                <div style={{ position: 'relative' }}>
                  <KeyRound size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-light)' }} />
                  <input 
                    type="text" 
                    name="otp" 
                    required 
                    maxLength={6}
                    value={resetData.otp} 
                    onChange={handleResetChange}
                    placeholder="Enter 6-digit code"
                    style={{ 
                      width: '100%', padding: '10px 10px 10px 38px', borderRadius: '6px', 
                      border: '1px solid var(--border-light)', fontSize: '1rem',
                      letterSpacing: '3px', fontWeight: '700', color: 'var(--text-dark)' 
                    }}
                  />
                </div>
              </div>

              {/* New Password */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                <label style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-dark)' }}>
                  New Password <span className="required-star">*</span>
                </label>
                <div style={{ position: 'relative' }}>
                  <Lock size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-light)' }} />
                  <input 
                    type={showNewPassword ? 'text' : 'password'} 
                    name="newPassword" 
                    autoComplete="new-password"
                    required 
                    minLength={8}
                    value={resetData.newPassword} 
                    onChange={handleResetChange}
                    placeholder="Strong password (min 8 chars)"
                    style={{
                      width: '100%',
                      padding: '10px 40px 10px 38px',
                      borderRadius: '6px',
                      border: `1px solid ${validatePassword(resetData.newPassword || '', false).valid ? '#059669' : 'var(--border-light)'}`,
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    style={{
                      position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)',
                      background: 'none', border: 'none', color: 'var(--text-light)', cursor: 'pointer', padding: '2px',
                      display: 'flex', alignItems: 'center'
                    }}
                    title={showNewPassword ? 'Hide password' : 'Show password'}
                    aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                  >
                    {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                <PasswordChecklist password={resetData.newPassword || ''} />
              </div>

              {/* Confirm New Password */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                <label style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-dark)' }}>
                  Confirm New Password <span className="required-star">*</span>
                </label>
                <div style={{ position: 'relative' }}>
                  <Lock size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-light)' }} />
                  <input 
                    type={showConfirmPassword ? 'text' : 'password'} 
                    name="confirmPassword" 
                    autoComplete="new-password"
                    required 
                    minLength={8}
                    value={resetData.confirmPassword} 
                    onChange={handleResetChange}
                    placeholder="Re-enter new password"
                    style={{
                      width: '100%',
                      padding: '10px 40px 10px 38px',
                      borderRadius: '6px',
                      border: `1px solid ${
                        resetData.confirmPassword
                          ? resetData.newPassword === resetData.confirmPassword
                            ? '#059669'
                            : '#dc2626'
                          : 'var(--border-light)'
                      }`,
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    style={{
                      position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)',
                      background: 'none', border: 'none', color: 'var(--text-light)', cursor: 'pointer', padding: '2px',
                      display: 'flex', alignItems: 'center'
                    }}
                    title={showConfirmPassword ? 'Hide password' : 'Show password'}
                    aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                  >
                    {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {/* Turnstile Widget for password reset verification */}
              <TurnstileWidget
                key={turnstileResetKey}
                ref={turnstileRef}
                onVerify={setTurnstileToken}
                onExpire={() => setTurnstileToken('')}
                onError={() => setTurnstileToken('')}
              />

              {turnstileWarning && (
                <div style={{ fontSize: '0.85rem', color: '#ef4444', fontWeight: 600 }}>
                  {turnstileWarning}
                </div>
              )}

              <button 
                type="submit" 
                disabled={
                  loading ||
                  retryCountdown > 0 ||
                  !validatePassword(resetData.newPassword || '', false).valid ||
                  resetData.newPassword !== resetData.confirmPassword
                }
                className="btn btn-primary"
                style={{ width: '100%', padding: '12px', borderRadius: '6px', fontWeight: '700', marginTop: '6px' }}
              >
                {loading 
                  ? 'Updating Password...' 
                  : retryCountdown > 0 
                  ? `Retry in ${retryCountdown}s...`
                  : 'Reset Password'}
              </button>
            </form>
          </div>
        )}

        {/* ======================================================== */}
        {/* VIEW 5: FORGOT PASSWORD - SUCCESS CONFIRMATION           */}
        {/* ======================================================== */}
        {authMode === 'forgot-success' && (
          <div style={{ textAlign: 'center', padding: '20px 10px' }}>
            <div style={{
              width: '64px', height: '64px', borderRadius: '50%', backgroundColor: '#dcfce7',
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center', marginBottom: '16px',
              color: '#16a34a'
            }}>
              <CheckCircle2 size={36} />
            </div>
            <h3 style={{ fontSize: '1.3rem', color: 'var(--primary-blue)', marginBottom: '8px', fontWeight: '800' }}>
              Password Reset Successful!
            </h3>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-medium)', lineHeight: '1.5', marginBottom: '20px' }}>
              Your account password has been updated successfully. Please log in with your new password.
            </p>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-light)' }}>
              Redirecting to login...
            </div>
          </div>
        )}
        </>
        )}

      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(authModalNode, document.body) : authModalNode;
}

export default AuthModal;
