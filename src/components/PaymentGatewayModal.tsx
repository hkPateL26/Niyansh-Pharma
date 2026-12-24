import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
  Linking,
  KeyboardAvoidingView,
  Platform,
  Keyboard,
} from 'react-native';
import Toast from 'react-native-toast-message';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { Image } from 'expo-image';
import QRCode from 'react-native-qrcode-svg';
import {
  X,
  ShieldCheck,
  QrCode,
  Landmark,
  Copy,
  Check,
  ExternalLink,
  Upload,
  Camera,
  Image as ImageIcon,
  Trash2,
  Clock,
  CheckCircle2,
} from 'lucide-react-native';
import { FieldError } from './FieldError';
import { apiClient, resolveMediaUrl } from '../api/client';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { formatCurrency } from '../shared/formatters';
import { triggerLightHaptic, triggerSelectionHaptic, triggerSuccessHaptic } from '../utils/haptics';

const FONT_REGULAR = 'PlusJakartaSans_400Regular';
const FONT_SEMIBOLD = 'PlusJakartaSans_600SemiBold';
const FONT_BOLD = 'PlusJakartaSans_700Bold';

export interface CheckoutPaymentReceipt {
  paymentId: string;
  amount: number;
  method: 'UPI' | 'NEFT';
  status: 'Pending Verification';
  transactionRef: string;
  bankName: string;
  ifscCode: string;
  chequeDate: string | null;
  isPdc: boolean;
  proofUrl: string;
  date: string;
  shopName: string;
  retailerMobile: string;
  gstin: string;
  invoiceNumber: string;
}

interface PaymentSettings {
  merchantUpiId: string;
  accountNumber: string;
  ifscCode: string;
  accountName: string;
  bankName: string;
  paymentNotes: string;
}

interface PaymentGatewayModalProps {
  visible: boolean;
  onClose: () => void;
  dueAmount: number;
  retailerInfo: {
    shopName?: string;
    retailerMobile?: string;
    gstin?: string;
  };
  invoiceNumber?: string;
  onPaymentSuccess: (receipt: CheckoutPaymentReceipt) => void;
}

export function PaymentGatewayModal({
  visible,
  onClose,
  dueAmount,
  retailerInfo,
  invoiceNumber = '',
  onPaymentSuccess,
}: PaymentGatewayModalProps) {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const { language, t } = useLanguage();

  const [activeTab, setActiveTab] = useState<'upi' | 'neft'>('upi');
  const [paymentSettings, setPaymentSettings] = useState<PaymentSettings>({
    merchantUpiId: '9909923130@kotak',
    accountNumber: '924020012345678',
    ifscCode: 'UTIB0000123',
    accountName: 'NIYANSH PHARMA',
    bankName: 'Kotak Mahindra Bank (UPI) / Wholesale Account',
    paymentNotes:
      'Please mention your Chemist / Pharmacy Name & Order ID in UPI or NEFT transaction remarks.',
  });

  // UPI state
  const [upiUtrNumber, setUpiUtrNumber] = useState('');
  const [copiedField, setCopiedField] = useState<'upi' | 'account' | 'ifsc' | null>(null);
  const [qrSecondsLeft, setQrSecondsLeft] = useState(600);

  // NEFT state
  const todayStr = new Date().toISOString().split('T')[0];
  const [neftUtrNumber, setNeftUtrNumber] = useState('');
  const [neftTransferDate, setNeftTransferDate] = useState(todayStr);
  const [neftBankName, setNeftBankName] = useState('');

  // Proof upload state
  const [proofUrl, setProofUrl] = useState('');
  const [proofName, setProofName] = useState('');
  const [uploadingProof, setUploadingProof] = useState(false);
  const [upiUtrError, setUpiUtrError] = useState('');
  const [neftUtrError, setNeftUtrError] = useState('');
  const [proofError, setProofError] = useState('');
  const [kbHeight, setKbHeight] = useState(0);

  useEffect(() => {
    const showSub = Keyboard.addListener('keyboardDidShow', (e) => {
      setKbHeight(e.endCoordinates?.height || 0);
    });
    const hideSub = Keyboard.addListener('keyboardDidHide', () => setKbHeight(0));
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  useEffect(() => {
    apiClient
      .get('/settings/payment')
      .then((res) => {
        if (res.data?.success && res.data?.payment) {
          setPaymentSettings((prev) => ({ ...prev, ...res.data.payment }));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (visible) {
      setActiveTab('upi');
      setUpiUtrNumber('');
      setNeftUtrNumber('');
      setNeftTransferDate(new Date().toISOString().split('T')[0]);
      setNeftBankName('');
      setProofUrl('');
      setProofName('');
      setUpiUtrError('');
      setNeftUtrError('');
      setProofError('');
      setQrSecondsLeft(600);
    }
  }, [visible, dueAmount]);

  useEffect(() => {
    if (!visible || activeTab !== 'upi') return;
    setQrSecondsLeft(600);
    const timer = setInterval(() => {
      setQrSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [visible, activeTab, dueAmount]);

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const amount = Math.max(0, Number(dueAmount) || 0);
  const merchantUpiId = paymentSettings.merchantUpiId || '9909923130@kotak';
  const accountName = paymentSettings.accountName || 'NIYANSH PHARMA';
  const note = invoiceNumber
    ? `Inv ${invoiceNumber}`
    : `Niyansh Pharma ${retailerInfo.shopName || 'Order'}`.trim().slice(0, 50);

  const upiDeepLink = `upi://pay?pa=${encodeURIComponent(merchantUpiId)}&pn=${encodeURIComponent(
    accountName
  )}${amount > 0 ? `&am=${amount.toFixed(2)}` : ''}&cu=INR&tn=${encodeURIComponent(note)}`;

  const handleCopy = async (text: string, field: 'upi' | 'account' | 'ifsc') => {
    triggerLightHaptic();
    await Clipboard.setStringAsync(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2200);
  };

  const handleOpenUpiApp = async () => {
    triggerLightHaptic();
    try {
      const supported = await Linking.canOpenURL(upiDeepLink);
      if (!supported) {
        Toast.show({
          type: 'info',
          text1: 'UPI App unavailable',
          text2: `No UPI app detected. Please pay to ${merchantUpiId}.`,
          visibilityTime: 3500,
        });
        return;
      }
      await Linking.openURL(upiDeepLink);
    } catch {
      Toast.show({
        type: 'info',
        text1: 'UPI App unavailable',
        text2: `Could not launch UPI app directly. Please pay to ${merchantUpiId}.`,
        visibilityTime: 3500,
      });
    }
  };

  const pickAndUploadProof = async (source: 'camera' | 'gallery') => {
    triggerLightHaptic();
    setProofError('');
    try {
      const perm =
        source === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!perm.granted) {
        Toast.show({
          type: 'error',
          text1: 'Permission Required',
          text2: 'Please allow Camera/Photo access to attach payment proof.',
          visibilityTime: 3000,
        });
        return;
      }

      const result =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync({
              mediaTypes: ['images'],
              quality: 0.9,
            })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ['images'],
              quality: 0.9,
            });

      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      setUploadingProof(true);

      // Compress to max 1400px, quality 0.78, <= 500 KB
      const manipOps =
        asset.width > 1400 || asset.height > 1400
          ? [
              {
                resize:
                  asset.width >= asset.height ? { width: 1400 } : { height: 1400 },
              },
            ]
          : [];

      const compressed = await ImageManipulator.manipulateAsync(asset.uri, manipOps, {
        compress: 0.78,
        format: ImageManipulator.SaveFormat.JPEG,
      });

      try {
        const blob = await fetch(compressed.uri).then((r) => r.blob());
        if (blob.size > 500 * 1024) {
          const secondPass = await ImageManipulator.manipulateAsync(
            compressed.uri,
            [{ resize: { width: 1000 } }],
            { compress: 0.65, format: ImageManipulator.SaveFormat.JPEG }
          );
          compressed.uri = secondPass.uri;
        }
      } catch {
        // fallback if blob size check fails
      }

      const formData = new FormData();
      formData.append('file', {
        uri: compressed.uri,
        name: `payment-proof-${Date.now()}.jpg`,
        type: 'image/jpeg',
      } as unknown as Blob);

      const uploadRes = await apiClient.post('/users/upload-doc', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      if (uploadRes.data?.success && uploadRes.data?.url) {
        triggerSuccessHaptic();
        setProofUrl(uploadRes.data.url);
        setProofName(asset.fileName || `payment-proof-${Date.now()}.jpg`);
        setProofError('');
      } else {
        const msg = uploadRes.data?.message || 'Could not upload payment proof photo.';
        setProofError(msg);
        Toast.show({ type: 'error', text1: 'Upload failed', text2: msg, visibilityTime: 3000 });
      }
    } catch {
      const msg = 'Network error while uploading payment proof.';
      setProofError(msg);
      Toast.show({ type: 'error', text1: 'Upload failed', text2: msg, visibilityTime: 3000 });
    } finally {
      setUploadingProof(false);
    }
  };

  const handleSubmit = () => {
    if (uploadingProof) {
      const msg = 'Please wait for proof image upload to complete.';
      setProofError(msg);
      Toast.show({ type: 'info', text1: 'Upload in progress', text2: msg, visibilityTime: 2500 });
      return;
    }
    if (amount <= 0) {
      Toast.show({
        type: 'error',
        text1: 'Invalid amount',
        text2: 'Payable amount must be greater than ₹0.',
        visibilityTime: 3000,
      });
      return;
    }

    let cleanRef = '';
    if (activeTab === 'upi') {
      cleanRef = upiUtrNumber.trim().toUpperCase();
      if (cleanRef.length < 8) {
        setUpiUtrError(
          'Please enter the 12-digit UPI Transaction ID / UTR from GPay, PhonePe, or Paytm (min 8 chars).'
        );
        triggerLightHaptic();
        return;
      }
      setUpiUtrError('');
    } else {
      cleanRef = neftUtrNumber.trim().toUpperCase();
      if (cleanRef.length < 6) {
        setNeftUtrError('Please enter a valid NEFT / RTGS / IMPS UTR Reference Number (min 6 chars).');
        triggerLightHaptic();
        return;
      }
      setNeftUtrError('');
    }

    triggerSuccessHaptic();
    setProofError('');

    const paymentId = `PMT-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
    const cleanMob = (retailerInfo.retailerMobile || '').replace(/\D/g, '').slice(-10) || '9825012345';

    onPaymentSuccess({
      paymentId,
      amount,
      method: activeTab === 'upi' ? 'UPI' : 'NEFT',
      status: 'Pending Verification',
      transactionRef: cleanRef,
      bankName: activeTab === 'neft' ? neftBankName.trim() : '',
      ifscCode: '',
      chequeDate: activeTab === 'neft' ? neftTransferDate || todayStr : null,
      isPdc: false,
      proofUrl: proofUrl || '',
      date: new Date().toISOString(),
      shopName: retailerInfo.shopName || 'Retailer Account',
      retailerMobile: cleanMob,
      gstin: retailerInfo.gstin || '',
      invoiceNumber: invoiceNumber || 'ORDER-CHECKOUT',
    });
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.backdrop}
      >
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.background,
              paddingBottom: Math.max(insets.bottom, 14),
            },
          ]}
        >
          {/* Navy Header */}
          <View style={styles.header}>
            <View style={{ flex: 1, gap: 4 }}>
              <View style={styles.verifiedBadge}>
                <ShieldCheck color="#2DD4BF" size={12} />
                <Text allowFontScaling={false} style={styles.verifiedBadgeText}>
                  Zero-Fake-Pay Verified
                </Text>
              </View>
              <Text allowFontScaling={false} style={styles.headerTitle}>
                Niyansh Pharma B2B Payments
              </Text>
              <Text allowFontScaling={false} style={styles.headerSub} numberOfLines={1}>
                {retailerInfo.shopName || 'Chemist Checkout'} • Payable: {formatCurrency(amount, language)}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <X color="#FFFFFF" size={18} />
            </TouchableOpacity>
          </View>

          {/* Method Tabs */}
          <View style={[styles.tabsRow, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
            <TouchableOpacity
              onPress={() => {
                triggerSelectionHaptic();
                setActiveTab('upi');
                setNeftUtrError('');
                setProofError('');
              }}
              style={[
                styles.tabBtn,
                activeTab === 'upi' && { borderBottomColor: colors.teal, borderBottomWidth: 2.5 },
              ]}
            >
              <QrCode color={activeTab === 'upi' ? colors.teal : colors.textMuted} size={15} />
              <Text
                allowFontScaling={false}
                style={[styles.tabText, { color: activeTab === 'upi' ? colors.teal : colors.textMuted }]}
              >
                UPI / QR
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                triggerSelectionHaptic();
                setActiveTab('neft');
                setUpiUtrError('');
                setProofError('');
              }}
              style={[
                styles.tabBtn,
                activeTab === 'neft' && { borderBottomColor: colors.teal, borderBottomWidth: 2.5 },
              ]}
            >
              <Landmark color={activeTab === 'neft' ? colors.teal : colors.textMuted} size={15} />
              <Text
                allowFontScaling={false}
                style={[styles.tabText, { color: activeTab === 'neft' ? colors.teal : colors.textMuted }]}
              >
                NEFT / RTGS
              </Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            contentContainerStyle={[styles.body, kbHeight > 0 && { paddingBottom: kbHeight + 20 }]}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {activeTab === 'upi' ? (
              <>
                {/* QR + Timer Card */}
                <View style={[styles.qrCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <View style={[styles.timerRow, { backgroundColor: isDark ? colors.dangerBg : '#FEF2F2' }]}>
                    <Clock color="#DC2626" size={13} />
                    <Text allowFontScaling={false} style={styles.timerText}>
                      QR session active: {formatTimer(qrSecondsLeft)}
                    </Text>
                  </View>

                  <View style={styles.qrStage}>
                    <QRCode value={upiDeepLink} size={180} color="#000000" backgroundColor="#FFFFFF" />
                  </View>

                  <Text allowFontScaling={false} style={[styles.qrAmount, { color: colors.text }]}>
                    {formatCurrency(amount, language)}
                  </Text>

                  {/* UPI ID + Copy */}
                  <View style={[styles.upiCopyRow, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                    <Text allowFontScaling={false} style={[styles.upiIdText, { color: colors.text }]}>
                      {merchantUpiId}
                    </Text>
                    <TouchableOpacity
                      onPress={() => handleCopy(merchantUpiId, 'upi')}
                      style={[styles.copyPill, { backgroundColor: colors.badgeTealBg }]}
                    >
                      {copiedField === 'upi' ? (
                        <Check color={colors.teal} size={13} />
                      ) : (
                        <Copy color={colors.teal} size={13} />
                      )}
                      <Text allowFontScaling={false} style={[styles.copyPillText, { color: colors.teal }]}>
                        {copiedField === 'upi' ? 'Copied' : 'Copy'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* 1-Tap GPay & PhonePe Buttons */}
                  <View style={styles.upiAppsRow}>
                    {['Google Pay', 'PhonePe'].map((appLabel) => (
                      <TouchableOpacity
                        key={appLabel}
                        onPress={handleOpenUpiApp}
                        style={[styles.upiAppBtn, { borderColor: colors.teal, backgroundColor: colors.badgeTealBg }]}
                      >
                        <Text allowFontScaling={false} style={[styles.upiAppBtnText, { color: colors.teal }]}>
                          {appLabel}
                        </Text>
                        <ExternalLink color={colors.teal} size={13} />
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

                {/* Step 2: 12-Digit UTR Input */}
                <View style={[styles.inputCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Text allowFontScaling={false} style={[styles.inputLabel, { color: colors.text }]}>
                    12-Digit UPI Ref / UTR Number *
                  </Text>
                  <TextInput
                    value={upiUtrNumber}
                    onChangeText={(v) => {
                      setUpiUtrNumber(v);
                      if (upiUtrError) setUpiUtrError('');
                    }}
                    placeholder="e.g. 432198765432"
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="characters"
                    style={[
                      styles.input,
                      {
                        backgroundColor: isDark ? '#0e1a2b' : '#F8FAFC',
                        borderColor: upiUtrError ? '#DC2626' : colors.border,
                        color: colors.text,
                      },
                    ]}
                  />
                  <FieldError text={upiUtrError} />
                </View>
              </>
            ) : (
              <>
                {/* Bank Details Card */}
                <View style={[styles.inputCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Text allowFontScaling={false} style={[styles.sectionHeading, { color: colors.text }]}>
                    Wholesale Bank Account Details
                  </Text>

                  <View style={styles.bankRow}>
                    <Text style={[styles.bankKey, { color: colors.textMuted }]}>Account Name</Text>
                    <Text allowFontScaling={false} style={[styles.bankVal, { color: colors.text }]}>
                      {accountName}
                    </Text>
                  </View>

                  <View style={styles.bankRow}>
                    <Text style={[styles.bankKey, { color: colors.textMuted }]}>Account No.</Text>
                    <View style={styles.bankCopyWrap}>
                      <Text allowFontScaling={false} style={[styles.bankVal, { color: colors.text }]}>
                        {paymentSettings.accountNumber}
                      </Text>
                      <TouchableOpacity
                        onPress={() => handleCopy(paymentSettings.accountNumber, 'account')}
                        style={[styles.copyPill, { backgroundColor: colors.badgeTealBg }]}
                      >
                        {copiedField === 'account' ? (
                          <Check color={colors.teal} size={12} />
                        ) : (
                          <Copy color={colors.teal} size={12} />
                        )}
                        <Text allowFontScaling={false} style={[styles.copyPillText, { color: colors.teal }]}>
                          {copiedField === 'account' ? 'Copied' : 'Copy'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  <View style={styles.bankRow}>
                    <Text style={[styles.bankKey, { color: colors.textMuted }]}>IFSC Code</Text>
                    <View style={styles.bankCopyWrap}>
                      <Text allowFontScaling={false} style={[styles.bankVal, { color: colors.text }]}>
                        {paymentSettings.ifscCode}
                      </Text>
                      <TouchableOpacity
                        onPress={() => handleCopy(paymentSettings.ifscCode, 'ifsc')}
                        style={[styles.copyPill, { backgroundColor: colors.badgeTealBg }]}
                      >
                        {copiedField === 'ifsc' ? (
                          <Check color={colors.teal} size={12} />
                        ) : (
                          <Copy color={colors.teal} size={12} />
                        )}
                        <Text allowFontScaling={false} style={[styles.copyPillText, { color: colors.teal }]}>
                          {copiedField === 'ifsc' ? 'Copied' : 'Copy'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  <View style={styles.bankRow}>
                    <Text style={[styles.bankKey, { color: colors.textMuted }]}>Bank</Text>
                    <Text style={[styles.bankVal, { color: colors.text, flex: 1, textAlign: 'right' }]}>
                      {paymentSettings.bankName}
                    </Text>
                  </View>

                  {paymentSettings.paymentNotes ? (
                    <Text style={[styles.noteBox, { color: colors.textMedium, backgroundColor: colors.surfaceAlt }]}>
                      {paymentSettings.paymentNotes}
                    </Text>
                  ) : null}
                </View>

                {/* NEFT Inputs */}
                <View style={[styles.inputCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Text allowFontScaling={false} style={[styles.inputLabel, { color: colors.text }]}>
                    NEFT / RTGS / IMPS UTR Reference *
                  </Text>
                  <TextInput
                    value={neftUtrNumber}
                    onChangeText={(v) => {
                      setNeftUtrNumber(v);
                      if (neftUtrError) setNeftUtrError('');
                    }}
                    placeholder="Enter UTR / Reference (min 6 chars)"
                    placeholderTextColor={colors.textMuted}
                    autoCapitalize="characters"
                    style={[
                      styles.input,
                      {
                        backgroundColor: isDark ? '#0e1a2b' : '#F8FAFC',
                        borderColor: neftUtrError ? '#DC2626' : colors.border,
                        color: colors.text,
                      },
                    ]}
                  />
                  <FieldError text={neftUtrError} />

                  <Text allowFontScaling={false} style={[styles.inputLabel, { color: colors.text, marginTop: 6 }]}>
                    Transfer Date (YYYY-MM-DD)
                  </Text>
                  <TextInput
                    value={neftTransferDate}
                    onChangeText={setNeftTransferDate}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={colors.textMuted}
                    style={[
                      styles.input,
                      {
                        backgroundColor: isDark ? '#0e1a2b' : '#F8FAFC',
                        borderColor: colors.border,
                        color: colors.text,
                      },
                    ]}
                  />

                  <Text allowFontScaling={false} style={[styles.inputLabel, { color: colors.text, marginTop: 6 }]}>
                    Sender Bank Name (Optional)
                  </Text>
                  <TextInput
                    value={neftBankName}
                    onChangeText={setNeftBankName}
                    placeholder="e.g. HDFC Bank / SBI"
                    placeholderTextColor={colors.textMuted}
                    style={[
                      styles.input,
                      {
                        backgroundColor: isDark ? '#0e1a2b' : '#F8FAFC',
                        borderColor: colors.border,
                        color: colors.text,
                      },
                    ]}
                  />
                </View>
              </>
            )}

            {/* Proof Screenshot Upload (Both Tabs) */}
            <View
              style={[
                styles.inputCard,
                {
                  backgroundColor: colors.card,
                  borderColor: proofError ? '#DC2626' : colors.border,
                },
              ]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <ImageIcon color={colors.teal} size={15} />
                <Text allowFontScaling={false} style={[styles.inputLabel, { color: colors.text }]}>
                  Payment Screenshot / Receipt (Optional, max 500 KB)
                </Text>
              </View>

              {!proofUrl ? (
                <View style={styles.uploadBtnRow}>
                  <TouchableOpacity
                    disabled={uploadingProof}
                    onPress={() => pickAndUploadProof('camera')}
                    style={[styles.uploadChoiceBtn, { borderColor: colors.border, backgroundColor: colors.surfaceAlt }]}
                  >
                    {uploadingProof ? (
                      <ActivityIndicator size="small" color={colors.teal} />
                    ) : (
                      <Camera color={colors.teal} size={16} />
                    )}
                    <Text allowFontScaling={false} style={[styles.uploadChoiceText, { color: colors.text }]}>
                      Camera
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    disabled={uploadingProof}
                    onPress={() => pickAndUploadProof('gallery')}
                    style={[styles.uploadChoiceBtn, { borderColor: colors.border, backgroundColor: colors.surfaceAlt }]}
                  >
                    <Upload color={colors.teal} size={16} />
                    <Text allowFontScaling={false} style={[styles.uploadChoiceText, { color: colors.text }]}>
                      Gallery
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={[styles.proofPreviewBox, { backgroundColor: colors.successBg, borderColor: colors.success }]}>
                  <Image
                    source={{ uri: resolveMediaUrl(proofUrl) || undefined }}
                    style={styles.proofThumb}
                    contentFit="cover"
                  />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text allowFontScaling={false} style={[styles.proofTitle, { color: colors.success }]} numberOfLines={1}>
                      {proofName || 'Payment Proof Attached'}
                    </Text>
                    <Text allowFontScaling={false} style={{ fontFamily: FONT_REGULAR, fontSize: 11, color: colors.textMedium }}>
                      Ready to submit to Accounts Desk
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => {
                      setProofUrl('');
                      setProofName('');
                      setProofError('');
                    }}
                    style={styles.removeProofBtn}
                  >
                    <Trash2 color={colors.danger} size={15} />
                  </TouchableOpacity>
                </View>
              )}
              <FieldError text={proofError} />
            </View>

            <TouchableOpacity
              activeOpacity={0.85}
              disabled={uploadingProof}
              onPress={handleSubmit}
              style={[styles.submitBtn, { backgroundColor: colors.teal, opacity: uploadingProof ? 0.6 : 1 }]}
            >
              <CheckCircle2 color="#FFFFFF" size={18} />
              <Text allowFontScaling={false} style={styles.submitBtnText}>
                {t('mobile.payment.submitAndPlace', 'Submit UTR & Place Order')}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.65)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '92%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: 'hidden',
  },
  header: {
    backgroundColor: '#07223B',
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  verifiedBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(45, 212, 191, 0.16)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  verifiedBadgeText: {
    color: '#99F6E4',
    fontFamily: FONT_BOLD,
    fontSize: 10,
    includeFontPadding: false,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 16,
    includeFontPadding: false,
  },
  headerSub: {
    color: '#CBD5E1',
    fontFamily: FONT_SEMIBOLD,
    fontSize: 12,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabsRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 12,
  },
  tabText: {
    fontFamily: FONT_BOLD,
    fontSize: 13,
    includeFontPadding: false,
  },
  body: {
    padding: 14,
    gap: 12,
  },
  qrCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    alignItems: 'center',
    gap: 10,
  },
  timerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  timerText: {
    color: '#DC2626',
    fontFamily: FONT_BOLD,
    fontSize: 11.5,
    includeFontPadding: false,
  },
  qrStage: {
    backgroundColor: '#FFFFFF',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  qrAmount: {
    fontFamily: FONT_BOLD,
    fontSize: 18,
    includeFontPadding: false,
  },
  upiCopyRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  upiIdText: {
    fontFamily: FONT_BOLD,
    fontSize: 13,
    includeFontPadding: false,
  },
  copyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 7,
  },
  copyPillText: {
    fontFamily: FONT_BOLD,
    fontSize: 11,
    includeFontPadding: false,
  },
  upiAppsRow: {
    width: '100%',
    flexDirection: 'row',
    gap: 10,
  },
  upiAppBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  upiAppBtnText: {
    fontFamily: FONT_BOLD,
    fontSize: 12.5,
    includeFontPadding: false,
  },
  inputCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 8,
  },
  sectionHeading: {
    fontFamily: FONT_BOLD,
    fontSize: 14,
    marginBottom: 4,
  },
  bankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 4,
  },
  bankKey: {
    fontFamily: FONT_REGULAR,
    fontSize: 12,
  },
  bankVal: {
    fontFamily: FONT_BOLD,
    fontSize: 12.5,
  },
  bankCopyWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  noteBox: {
    fontFamily: FONT_REGULAR,
    fontSize: 11.5,
    lineHeight: 16,
    padding: 10,
    borderRadius: 8,
    marginTop: 4,
  },
  inputLabel: {
    fontFamily: FONT_BOLD,
    fontSize: 12,
    includeFontPadding: false,
  },
  input: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: FONT_SEMIBOLD,
    fontSize: 13.5,
  },
  uploadBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 2,
  },
  uploadChoiceBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
  },
  uploadChoiceText: {
    fontFamily: FONT_BOLD,
    fontSize: 12.5,
    includeFontPadding: false,
  },
  proofPreviewBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  proofThumb: {
    width: 42,
    height: 42,
    borderRadius: 7,
  },
  proofTitle: {
    fontFamily: FONT_BOLD,
    fontSize: 12.5,
  },
  removeProofBtn: {
    padding: 6,
  },
  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 12,
    marginTop: 2,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 14,
    includeFontPadding: false,
  },
});
