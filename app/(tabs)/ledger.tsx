import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  Switch,
} from 'react-native';
import Toast from 'react-native-toast-message';
import Animated, {
  Easing,
  FadeIn,
  SharedValue,
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getTabDockTotalHeight } from '../../src/utils/tabDock';
import { useFocusEffect, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { Surface } from 'react-native-paper';
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
} from '@gorhom/bottom-sheet';
import {
  Lock,
  Package,
  FileText,
  CreditCard,
  AlertTriangle,
  Plus,
  Upload,
  CheckCircle2,
  RefreshCw,
  RotateCcw,
  Navigation,
  Wallet,
  ArrowUpRight,
  Truck,
  Copy,
  Check,
  ChevronRight,
} from 'lucide-react-native';
import { apiClient } from '../../src/api/client';
import { useTheme } from '../../src/context/ThemeContext';
import { useLanguage } from '../../src/context/LanguageContext';
import { useAuth } from '../../src/context/AuthContext';
import { useLoading } from '../../src/context/LoadingContext';
import { useCartStore } from '../../src/store/useCartStore';
import { formatCurrency, formatDate, formatDateTime } from '../../src/shared/formatters';
import { AnimatedButton, AnimatedPressCard } from '../../src/components/AnimatedPrimitives';
import { LedgerSkeleton } from '../../src/components/Skeleton';
import { CreditLimitBar } from '../../src/components/CreditLimitBar';
import { NavyWaveHeader } from '../../src/components/NavyWaveHeader';
import { FieldError } from '../../src/components/FieldError';
import { reorderItems } from '../../src/utils/reorder';
import { computeCreditStatus } from '../../src/utils/creditStatus';
import {
  CheckoutPaymentReceipt,
  PaymentGatewayModal,
} from '../../src/components/PaymentGatewayModal';
import {
  triggerLightHaptic,
  triggerSelectionHaptic,
  triggerSuccessHaptic,
} from '../../src/utils/haptics';
import * as Clipboard from 'expo-clipboard';

const FONT_REGULAR = 'PlusJakartaSans_400Regular';
const FONT_SEMIBOLD = 'PlusJakartaSans_600SemiBold';
const FONT_BOLD = 'PlusJakartaSans_700Bold';

type SegmentTab = 'orders' | 'ledger' | 'payments';
const ORDER_FILTERS = ['All', 'Booked', 'Confirmed', 'Dispatched', 'Delivered', 'Cancelled'] as const;
const ORDER_STAGES = ['Booked', 'Confirmed', 'Dispatched', 'Delivered'] as const;
const PAYMENT_METHODS = ['UPI', 'NEFT', 'RTGS', 'Bank Transfer', 'Cheque'] as const;

interface OrderItemSummary {
  product?: string;
  productName: string;
  company?: string;
  form?: string;
  packing?: string;
  hsnCode?: string;
  scheme?: string;
  boxes?: number;
  unitsPerBox?: number;
  totalUnits?: number;
  unitPrice?: number;
  gstRate?: number;
  itemTotal?: number;
}

interface DispatchDetails {
  mode?: 'in_person' | 'courier' | 'transport';
  courierName?: string;
  courierTrackingId?: string;
  transportName?: string;
  biltyNo?: string;
  personName?: string;
  contact?: string;
  dispatchDate?: string;
  estimatedDelivery?: string;
  vehicleNumber?: string;
  driverPhone?: string;
}

interface OrderSummary {
  _id: string;
  orderNumber: string;
  orderStatus: string;
  paymentStatus: string;
  paymentMethod?: string;
  subTotal?: number;
  gstAmount?: number;
  deliveryCharge?: number;
  grandTotal?: number;
  finalTotal?: number;
  totalAmount?: number;
  items?: OrderItemSummary[];
  createdAt?: string;
  courierName?: string;
  lrNumber?: string;
  estimatedDelivery?: string;
  dispatchDetails?: DispatchDetails;
}

interface InvoiceItem {
  invoiceNumber: string;
  date?: string;
  amount?: number;
  paidAmount?: number;
  balance?: number;
  status?: string;
}

interface PaymentEntry {
  _id?: string;
  paymentId?: string;
  amount?: number;
  method?: string;
  transactionRef?: string;
  status?: string;
  date?: string;
  invoiceNumber?: string;
  rejectionReason?: string;
}

interface LedgerRecord {
  retailerMobile: string;
  shopName?: string;
  totalBilled: number;
  totalPaid: number;
  outstandingBalance: number;
  creditLimit: number;
  isBillingHold?: boolean;
  holdReason?: string;
  invoices?: InvoiceItem[];
  payments?: PaymentEntry[];
  pendingPayments?: PaymentEntry[];
}

function getOrderGrandTotal(order: OrderSummary): number {
  const direct = Number(order.grandTotal ?? order.finalTotal ?? order.totalAmount ?? 0);
  if (direct > 0) return direct;
  const sub = Number(order.subTotal || 0);
  const gst = Number(order.gstAmount || 0);
  const freight = Number(order.deliveryCharge || 0);
  if (sub + gst + freight > 0) return Math.round((sub + gst + freight) * 100) / 100;
  const itemsTotal = (order.items || []).reduce((acc, it) => {
    const unitsCount = Number(it.totalUnits || (Number(it.boxes) || 1) * (Number(it.unitsPerBox) || 1));
    const base = Number(it.itemTotal ?? Number(it.unitPrice || 0) * unitsCount);
    const rate = Number(it.gstRate ?? 12);
    return acc + base + (base * rate) / 100;
  }, 0);
  return Math.round((itemsTotal + freight) * 100) / 100;
}

function LedgerSegmentLabel({
  label,
  index,
  progress,
}: {
  label: string;
  index: number;
  progress: SharedValue<number>;
}) {
  const textStyle = useAnimatedStyle(() => {
    const distance = Math.min(1, Math.abs(progress.value - index));
    return {
      color: interpolateColor(distance, [0, 1], ['#FFFFFF', '#CBD5E1']),
    };
  });
  return (
    <Animated.Text allowFontScaling={false} numberOfLines={1} style={[styles.segmentText, textStyle]}>
      {label}
    </Animated.Text>
  );
}

function LedgerSegmentSwitch({
  segment,
  tabs,
  onSelect,
}: {
  segment: SegmentTab;
  tabs: ReadonlyArray<{ key: SegmentTab; label: string }>;
  onSelect: (key: SegmentTab) => void;
}) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const [trackWidth, setTrackWidth] = useState(0);
  const activeIdx = Math.max(0, tabs.findIndex((tab) => tab.key === segment));
  const pillIndex = useSharedValue(activeIdx);

  React.useEffect(() => {
    if (reducedMotion) {
      pillIndex.value = activeIdx;
      return;
    }
    pillIndex.value = withTiming(activeIdx, {
      duration: 220,
      easing: Easing.out(Easing.cubic),
    });
  }, [activeIdx, pillIndex, reducedMotion]);

  const tabWidth = trackWidth > 6 ? (trackWidth - 6) / tabs.length : 0;
  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: pillIndex.value * tabWidth }],
  }));

  return (
    <View
      onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
      style={[styles.segmentTrack, { gap: 0 }]}
    >
      {tabWidth > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              left: 3,
              top: 3,
              bottom: 3,
              width: tabWidth,
              borderRadius: 8,
              backgroundColor: colors.btnPrimary,
            },
            pillStyle,
          ]}
        />
      ) : null}
      {tabs.map((tab, idx) => (
        <TouchableOpacity
          key={tab.key}
          activeOpacity={0.85}
          onPress={() => onSelect(tab.key)}
          style={styles.segmentBtn}
        >
          <LedgerSegmentLabel label={tab.label} index={idx} progress={pillIndex} />
        </TouchableOpacity>
      ))}
    </View>
  );
}

export default function LedgerScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { colors, isDark } = useTheme();
  const { language, t } = useLanguage();
  const { user, isAuthenticated, refreshUserProfile } = useAuth();
  const { showLoader, hideLoader } = useLoading();
  const addToCart = useCartStore((s) => s.addToCart);

  const [segment, setSegment] = useState<SegmentTab>('orders');
  const [orderFilter, setOrderFilter] = useState<string>('All');

  // UPI / NEFT Settlement Gateway Modal (Fintech Wallet)
  const [walletGatewayOpen, setWalletGatewayOpen] = useState(false);
  const [walletPayAmount, setWalletPayAmount] = useState(0);
  const [walletInvoiceNum, setWalletInvoiceNum] = useState('');

  // Manual Payment Submission BottomSheet State (Payments Tab)
  const paySheetRef = useRef<BottomSheetModal>(null);
  const paySnapPoints = useMemo(() => ['82%'], []);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<(typeof PAYMENT_METHODS)[number]>('UPI');
  const [txRef, setTxRef] = useState('');
  const [bankName, setBankName] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [chequeDate, setChequeDate] = useState('');
  const [isPdc, setIsPdc] = useState(false);
  const [invoiceNum, setInvoiceNum] = useState('');
  const [proofUrl, setProofUrl] = useState('');
  const [proofName, setProofName] = useState('');
  const [uploadingProof, setUploadingProof] = useState(false);
  const [submittingPay, setSubmittingPay] = useState(false);
  const [payFieldErrors, setPayFieldErrors] = useState<{
    amount?: string;
    txRef?: string;
    proof?: string;
  }>({});

  const mobileDigits = useMemo(
    () => (user?.phone || '').replace(/\D/g, '').slice(-10),
    [user?.phone]
  );

  const [isScreenFocused, setIsScreenFocused] = useState(true);

  const {
    data: orders = [],
    isLoading: ordersLoading,
    isRefetching: ordersRefetching,
    refetch: refetchOrders,
  } = useQuery({
    queryKey: ['chemist-orders', mobileDigits],
    queryFn: async () => {
      const res = await apiClient.get('/orders');
      return (res.data?.orders || res.data?.data || (Array.isArray(res.data) ? res.data : [])) as OrderSummary[];
    },
    enabled: isAuthenticated,
    refetchInterval: false,
  });

  const {
    data: ledger,
    isLoading: ledgerLoading,
    isRefetching: ledgerRefetching,
    refetch: refetchLedger,
  } = useQuery({
    queryKey: ['chemist-ledger', mobileDigits],
    queryFn: async () => {
      const res = await apiClient.get(`/ledger/${mobileDigits}`, {
        params: {
          shopName: user?.companyName || user?.name,
          email: user?.email,
          gstin: user?.gstin,
        },
      });
      return res.data?.ledger as LedgerRecord;
    },
    enabled: isAuthenticated && mobileDigits.length === 10,
    refetchInterval: false,
  });

  const filteredOrders = useMemo(() => {
    if (orderFilter === 'All') return orders;
    return orders.filter((o) => o.orderStatus === orderFilter);
  }, [orders, orderFilter]);

  const allPayments = useMemo(() => {
    const list = [...(ledger?.pendingPayments || []), ...(ledger?.payments || [])];
    const seen = new Set<string>();
    return list.filter((p) => {
      const k = String(p.paymentId || p._id || `${p.transactionRef}-${p.amount}`);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [ledger]);

  const showToast = (msg: string, type: 'success' | 'error' | 'info' = 'success') => {
    Toast.show({
      type,
      text1: msg,
      visibilityTime: 2600,
    });
  };

  const getStatusStyle = (status?: string) => {
    const s = String(status || '').toLowerCase();
    if (s === 'paid' || s === 'cleared' || s === 'delivered' || s === 'confirmed') {
      return { bg: colors.successBg, fg: colors.success };
    }
    if (s === 'cancelled' || s === 'bounced' || s === 'rejected') {
      return { bg: colors.dangerBg, fg: colors.danger };
    }
    if (s === 'dispatched') {
      return { bg: colors.badgeTealBg, fg: colors.teal };
    }
    return { bg: colors.amberBg, fg: colors.amber };
  };

  const getDispatchMode = (ord: OrderSummary): string => {
    const dispatch = ord.dispatchDetails || {};
    return dispatch.mode || (ord.courierName ? 'courier' : ord.lrNumber ? 'transport' : '');
  };

  const getDispatchDisplay = (ord: OrderSummary): string => {
    const dispatch = ord.dispatchDetails || {};
    const mode = getDispatchMode(ord);
    if (mode === 'transport') {
      return `Via ${dispatch.transportName || ord.courierName || 'Transport'} • LR #${ord.lrNumber || dispatch.biltyNo || ''}`;
    }
    if (mode === 'courier') {
      return `Via ${ord.courierName || dispatch.courierName || 'Courier'}`;
    }
    if (mode === 'in_person') {
      return `In-Person: ${dispatch.personName || 'Hand Delivery'}`;
    }
    return '';
  };

  const handleQuickReorder = (ord: OrderSummary) => {
    triggerLightHaptic();
    reorderItems(ord, addToCart);
  };

  const handleOpenInvoice = (ord: OrderSummary) => {
    triggerLightHaptic();
    router.push(`/order/${encodeURIComponent(ord._id || ord.orderNumber)}`);
  };

  const handleCopyTracking = async (trackStr: string) => {
    triggerLightHaptic();
    await Clipboard.setStringAsync(trackStr);
    showToast('Tracking ID copied');
  };

  const openWalletSettlement = (amount: number, invNumber = '') => {
    triggerLightHaptic();
    setWalletPayAmount(Math.max(0, amount));
    setWalletInvoiceNum(invNumber);
    setWalletGatewayOpen(true);
  };

  const handleWalletGatewaySuccess = async (receipt: CheckoutPaymentReceipt) => {
    setWalletGatewayOpen(false);
    try {
      await apiClient.post('/ledger/payment', {
        retailerMobile: mobileDigits,
        amount: receipt.amount,
        method: receipt.method,
        transactionRef: receipt.transactionRef,
        bankName: receipt.bankName,
        ifscCode: receipt.ifscCode,
        chequeDate: receipt.chequeDate,
        isPdc: receipt.isPdc,
        invoiceNumber: receipt.invoiceNumber !== 'ORDER-CHECKOUT' ? receipt.invoiceNumber : '',
        proofUrl: receipt.proofUrl,
        paymentId: receipt.paymentId,
        date: receipt.date,
      });
      triggerSuccessHaptic();
      showToast('Payment UTR submitted for Accounts verification!');
      queryClient.invalidateQueries({ queryKey: ['chemist-ledger', mobileDigits] });
      refetchLedger();
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } }; message?: string };
      Toast.show({
        type: 'error',
        text1: 'Payment Submit Failed',
        text2: e?.response?.data?.message || e?.message || 'Could not submit payment.',
        visibilityTime: 3000,
      });
    }
  };

  const renderBackdrop = useCallback(
    (props: React.ComponentProps<typeof BottomSheetBackdrop>) => (
      <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} opacity={0.45} />
    ),
    []
  );

  const handleUploadProof = async () => {
    triggerLightHaptic();
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Toast.show({
        type: 'error',
        text1: 'Permission Required',
        text2: 'Gallery permission is needed to attach payment proof.',
        visibilityTime: 3000,
      });
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.9,
    });
    if (picked.canceled || !picked.assets[0]) return;
    const pickedAsset = picked.assets[0];
    if (
      String(pickedAsset.mimeType || '').toLowerCase().startsWith('video/') ||
      /\.(mp4|mov|m4v|avi|mkv|webm|3gp)$/i.test(pickedAsset.fileName || pickedAsset.uri || '')
    ) {
      setPayFieldErrors((prev) => ({ ...prev, proof: 'Only JPG/PNG image screenshots are allowed (no videos).' }));
      showToast('Videos are not allowed. Choose a JPG/PNG screenshot.', 'error');
      return;
    }

    setUploadingProof(true);
    setPayFieldErrors((prev) => ({ ...prev, proof: undefined }));
    try {
      const manipulated = await ImageManipulator.manipulateAsync(
        picked.assets[0].uri,
        [{ resize: { width: 1200 } }],
        { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG }
      );
      const formData = new FormData();
      formData.append('file', {
        uri: manipulated.uri,
        name: `ledger-proof-${Date.now()}.jpg`,
        type: 'image/jpeg',
      } as unknown as Blob);

      const res = await apiClient.post('/users/upload-doc', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (res.data?.success && res.data?.url) {
        triggerSuccessHaptic();
        setProofUrl(res.data.url);
        setProofName(picked.assets[0].fileName || 'payment-proof.jpg');
        setPayFieldErrors((prev) => ({ ...prev, proof: undefined }));
      } else {
        const msg = 'Could not upload payment proof.';
        setPayFieldErrors((prev) => ({ ...prev, proof: msg }));
        showToast(msg, 'error');
      }
    } catch {
      const msg = 'Upload failed. Please ensure image is under 500 KB.';
      setPayFieldErrors((prev) => ({ ...prev, proof: msg }));
      showToast(msg, 'error');
    } finally {
      setUploadingProof(false);
    }
  };

  const handleSubmitPayment = async () => {
    const nextErrors: { amount?: string; txRef?: string; proof?: string } = {};
    const amt = Number(payAmount);
    const ref = txRef.trim();
    if (!amt || amt <= 0) {
      nextErrors.amount = 'Enter a valid payment amount greater than ₹0.';
    }
    const minRefLen = payMethod === 'Cheque' ? 5 : 6;
    if (ref.length < minRefLen) {
      nextErrors.txRef =
        payMethod === 'Cheque'
          ? 'Enter a valid Cheque Number (min 5 digits).'
          : 'Enter a valid UTR / Transaction Reference (min 6 chars).';
    }
    if (nextErrors.amount || nextErrors.txRef) {
      setPayFieldErrors((prev) => ({ ...prev, ...nextErrors }));
      triggerLightHaptic();
      return;
    }
    if (mobileDigits.length !== 10) {
      Toast.show({
        type: 'error',
        text1: 'Mobile number missing',
        text2: 'Valid 10-digit chemist mobile number is required in your Profile.',
        visibilityTime: 3000,
      });
      return;
    }

    setPayFieldErrors({});
    setSubmittingPay(true);
    showLoader('Submitting payment proof', 'Sending to Accounts Desk');
    try {
      await apiClient.post('/ledger/payment', {
        retailerMobile: mobileDigits,
        amount: amt,
        method: payMethod,
        transactionRef: ref,
        bankName: bankName.trim(),
        ifscCode: ifscCode.trim().toUpperCase(),
        chequeDate: chequeDate.trim() || undefined,
        isPdc,
        invoiceNumber: invoiceNum.trim(),
        proofUrl,
      });
      triggerSuccessHaptic();
      paySheetRef.current?.dismiss();
      setPayAmount('');
      setTxRef('');
      setBankName('');
      setIfscCode('');
      setChequeDate('');
      setIsPdc(false);
      setInvoiceNum('');
      setProofUrl('');
      setProofName('');
      queryClient.invalidateQueries({ queryKey: ['chemist-ledger', mobileDigits] });
      refetchLedger();
      showToast('Payment proof submitted for verification!');
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } }; message?: string };
      Toast.show({
        type: 'error',
        text1: 'Payment submit failed',
        text2: e?.response?.data?.message || e?.message || 'Unable to submit payment.',
        visibilityTime: 3000,
      });
    } finally {
      hideLoader();
      setSubmittingPay(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      setIsScreenFocused(true);
      if (isAuthenticated) {
        void refreshUserProfile();
        void refetchLedger();
        void refetchOrders();
      }
      return () => {
        setIsScreenFocused(false);
      };
    }, [isAuthenticated, refreshUserProfile, refetchLedger, refetchOrders])
  );

  if (!isAuthenticated) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <View
          style={[
            styles.header,
            {
              backgroundColor: colors.primaryNavy,
              paddingTop: Math.max(insets.top, 10) + 12,
              overflow: 'hidden',
            },
          ]}
        >
          <NavyWaveHeader compact />
          <Text allowFontScaling={false} style={styles.headerTitle}>
            {t('mobile.ledger.title', 'Orders & Ledger')}
          </Text>
          <Text allowFontScaling={false} style={styles.headerSub}>
            {t('mobile.ledger.chemistWorkstation', 'Chemist Workstation')}
          </Text>
        </View>
        <View style={styles.lockedWrap}>
          <View style={[styles.lockedIcon, { backgroundColor: colors.badgeTealBg }]}>
            <Lock color={colors.teal} size={32} />
          </View>
          <Text allowFontScaling={false} style={[styles.lockedTitle, { color: colors.text }]}>
            {t('mobile.ledger.lockedTitle', 'Sign In to Chemist Portal')}
          </Text>
          <Text style={[styles.lockedSub, { color: colors.textMuted }]}>
            {t(
              'mobile.ledger.lockedSub',
              'Track live dispatches, download GST tax invoices, check your 21-day credit limit, and submit UTR payment proofs.'
            )}
          </Text>
          <AnimatedButton
            onPress={() => router.push('/(tabs)/profile')}
            style={[styles.signInBtn, { backgroundColor: colors.teal }]}
          >
            <Text allowFontScaling={false} style={styles.signInBtnText}>
              {t('mobile.ledger.signInBtn', 'Sign In to Chemist Portal')}
            </Text>
          </AnimatedButton>
        </View>
      </View>
    );
  }

  const ledgerCredit = computeCreditStatus(user, ledger);
  const outstanding = ledgerCredit.outstanding;
  const creditLimit = ledgerCredit.creditLimit;
  const availableCredit = ledgerCredit.availableCredit;

  // Orders segment stats
  const totalOrders = orders.length;
  const inTransitOrders = orders.filter((o) => ['Dispatched', 'Confirmed'].includes(o.orderStatus)).length;
  const totalBilled = orders.reduce((sum, o) => sum + getOrderGrandTotal(o), 0);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      {/* Top Navy Header + Segmented Tabs */}
      <View
        style={[
          styles.header,
          {
            backgroundColor: colors.primaryNavy,
            paddingTop: Math.max(insets.top, 10) + 12,
            overflow: 'hidden',
          },
        ]}
      >
        <NavyWaveHeader compact />
        <View style={styles.headerTopRow}>
          <View>
            <Text allowFontScaling={false} style={styles.headerTitle}>
              {t('mobile.ledger.title', 'Orders & Ledger')}
            </Text>
            <Text allowFontScaling={false} style={styles.headerSub}>
              {user?.companyName || user?.name}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => {
              triggerLightHaptic();
              refetchOrders();
              refetchLedger();
            }}
            style={styles.refreshBtn}
          >
            <RefreshCw color="#99F6E4" size={16} />
          </TouchableOpacity>
        </View>

        <LedgerSegmentSwitch
          segment={segment}
          tabs={[
            { key: 'orders', label: t('mobile.ledger.tabOrders', 'Orders') },
            { key: 'ledger', label: t('mobile.ledger.tabLedger', 'Ledger') },
            { key: 'payments', label: t('mobile.ledger.tabPayments', 'Payments') },
          ]}
          onSelect={(next) => {
            triggerSelectionHaptic();
            setSegment(next);
          }}
        />
      </View>

      {/* SEGMENT 1: ENTERPRISE ORDERS */}
      {segment === 'orders' ? (
        <View style={{ flex: 1 }}>
          {/* 3-Stat Summary Strip */}
          <View style={[styles.statsStrip, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
            <View style={[styles.statItem, { flex: 0.8 }]}>
              <Text allowFontScaling={false} style={[styles.statValue, { color: colors.text }]} numberOfLines={1}>
                {totalOrders}
              </Text>
              <Text allowFontScaling={false} style={[styles.statLabel, { color: colors.textMuted }]} numberOfLines={1}>
                Total Orders
              </Text>
            </View>
            <View style={[styles.statItem, { flex: 0.8, borderLeftWidth: StyleSheet.hairlineWidth, borderRightWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.border, borderRightColor: colors.border }]}>
              <Text allowFontScaling={false} style={[styles.statValue, { color: colors.text }]} numberOfLines={1}>
                {inTransitOrders}
              </Text>
              <Text allowFontScaling={false} style={[styles.statLabel, { color: colors.textMuted }]} numberOfLines={1}>
                In Transit
              </Text>
            </View>
            <View style={[styles.statItem, { flex: 1.6 }]}>
              <Text
                allowFontScaling={false}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.75}
                style={[styles.statValue, { color: isDark ? '#38BDF8' : '#07223B' }]}
              >
                {formatCurrency(totalBilled, language)}
              </Text>
              <Text allowFontScaling={false} style={[styles.statLabel, { color: colors.textMuted }]} numberOfLines={1}>
                Total Billed
              </Text>
            </View>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ maxHeight: 50 }}
            contentContainerStyle={styles.filterRow}
          >
            {ORDER_FILTERS.map((f) => {
              const active = orderFilter === f;
              return (
                <TouchableOpacity
                  key={f}
                  onPress={() => {
                    triggerSelectionHaptic();
                    setOrderFilter(f);
                  }}
                  style={[
                    styles.filterChip,
                    active
                      ? { backgroundColor: colors.teal, borderColor: colors.teal }
                      : { backgroundColor: colors.card, borderColor: colors.border },
                  ]}
                >
                  <Text
                    allowFontScaling={false}
                    style={[styles.filterChipText, { color: active ? '#FFFFFF' : colors.text }]}
                  >
                    {f}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {ordersLoading && orders.length === 0 ? (
            <LedgerSkeleton variant="orders" rowCount={5} />
          ) : filteredOrders.length === 0 ? (
            <View style={styles.centerBox}>
              <Package color={colors.textMuted} size={36} />
              <Text allowFontScaling={false} style={[styles.emptyTitle, { color: colors.text }]}>
                {t('mobile.ledger.noOrders', 'No orders found')}
              </Text>
            </View>
          ) : (
            <ScrollView
              contentContainerStyle={[styles.listBody, { paddingBottom: getTabDockTotalHeight(insets.bottom) + 16 }]}
              refreshControl={
                <RefreshControl refreshing={ordersRefetching} onRefresh={() => { refetchOrders(); }} tintColor={colors.teal} />
              }
            >
              {filteredOrders.map((ord, idx) => {
                const st = getStatusStyle(ord.orderStatus);
                const paySt = getStatusStyle(ord.paymentStatus);
                const grandTotal = getOrderGrandTotal(ord);
                const firstItem = ord.items?.[0];
                const extraCount = Math.max(0, (ord.items?.length || 0) - 1);
                const isCancelled = ord.orderStatus === 'Cancelled';
                const isDispatchedOrDelivered = ['Dispatched', 'Delivered'].includes(ord.orderStatus);
                const stageIdx = Math.max(
                  0,
                  ORDER_STAGES.indexOf(ord.orderStatus as (typeof ORDER_STAGES)[number])
                );
                const dispatchDisplay = getDispatchDisplay(ord);

                return (
                  <Animated.View
                    key={String(ord._id || ord.orderNumber)}
                    entering={FadeIn.duration(160)}
                  >
                    <AnimatedPressCard
                      onPress={() => router.push(`/order/${encodeURIComponent(ord._id || ord.orderNumber)}`)}
                      style={[
                        styles.orderCard,
                        { backgroundColor: colors.card, borderColor: colors.border },
                        isCancelled && { borderLeftWidth: 4, borderLeftColor: colors.danger },
                        isDispatchedOrDelivered && { borderLeftWidth: 4, borderLeftColor: colors.teal },
                      ]}
                    >
                      {/* Top Row: Order # + Date + Status Pill */}
                      <View style={styles.orderTop}>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text allowFontScaling={false} style={[styles.orderNum, { color: colors.text }]}>
                            #{ord.orderNumber}
                          </Text>
                          <Text allowFontScaling={false} style={[styles.orderDate, { color: colors.textMuted }]}>
                            {formatDateTime(ord.createdAt, language)}
                          </Text>
                        </View>
                        <View style={[styles.pill, { backgroundColor: st.bg }]}>
                          <Text allowFontScaling={false} style={[styles.pillText, { color: st.fg }]}>
                            {ord.orderStatus}
                          </Text>
                        </View>
                      </View>

                      {/* Middle: Medicine Preview */}
                      {firstItem ? (
                        <Text allowFontScaling={false} style={[styles.itemPreviewText, { color: colors.textMedium }]} numberOfLines={1}>
                          {firstItem.productName} • {firstItem.boxes || 1} Box
                          {extraCount > 0 ? `  +${extraCount} more` : ''}
                        </Text>
                      ) : null}

                      {/* Mini 4-Step Progress Bar - HIDE for cancelled */}
                      {!isCancelled ? (
                        <View style={styles.miniProgressWrap}>
                          {ORDER_STAGES.map((stage, sIdx) => {
                            const done = sIdx <= stageIdx;
                            return (
                              <React.Fragment key={stage}>
                                <View style={styles.miniStageItem}>
                                  <View
                                    style={[
                                      styles.miniDot,
                                      { backgroundColor: done ? colors.teal : colors.border },
                                    ]}
                                  />
                                  <Text
                                    allowFontScaling={false}
                                    style={[
                                      styles.miniStageLabel,
                                      { color: done ? colors.teal : colors.textMuted },
                                    ]}
                                  >
                                    {stage}
                                  </Text>
                                </View>
                                {sIdx < ORDER_STAGES.length - 1 ? (
                                  <View
                                    style={[
                                      styles.miniLine,
                                      { backgroundColor: sIdx < stageIdx ? colors.teal : colors.border },
                                    ]}
                                  />
                                ) : null}
                              </React.Fragment>
                            );
                          })}
                        </View>
                      ) : null}

                      {/* Dispatch/Courier Pill for active/dispatched orders */}
                      {isDispatchedOrDelivered && dispatchDisplay && (
                        <View style={[styles.dispatchPill, { backgroundColor: colors.badgeTealBg }]}>
                          <Truck color={colors.teal} size={12} />
                          <Text allowFontScaling={false} style={[styles.dispatchPillText, { color: colors.teal }]}>
                            {dispatchDisplay}
                          </Text>
                        </View>
                      )}

                      {/* Bottom Row: Grand Total + Payment Pill + Bill/Track / Reorder */}
                      <View style={[styles.orderBottom, { borderTopColor: colors.borderSubtle }]}>
                        <View style={{ gap: 4 }}>
                          <Text allowFontScaling={false} style={[styles.orderAmount, { color: colors.teal }]}>
                            {formatCurrency(grandTotal, language)}
                          </Text>
                          <View style={[styles.pill, { backgroundColor: paySt.bg, alignSelf: 'flex-start' }]}>
                            <Text allowFontScaling={false} style={[styles.pillText, { color: paySt.fg }]}>
                              {ord.paymentMethod || 'Order'} • {ord.paymentStatus}
                            </Text>
                          </View>
                        </View>

                        <View style={styles.orderActionsRow}>
                          <TouchableOpacity
                            onPress={() => handleQuickReorder(ord)}
                            style={[styles.miniActionBtn, { backgroundColor: colors.btnPrimary }]}
                          >
                            <RotateCcw color="#FFFFFF" size={12} />
                            <Text allowFontScaling={false} style={[styles.miniActionText, { color: '#FFFFFF' }]}>
                              Reorder
                            </Text>
                          </TouchableOpacity>
                          <ChevronRight color={colors.textMuted} size={18} />
                        </View>
                      </View>
                    </AnimatedPressCard>
                  </Animated.View>
                );
              })}
            </ScrollView>
          )}
        </View>
      ) : null}

      {/* SEGMENT 2: FINTECH WALLET LEDGER */}
      {segment === 'ledger' ? (
        ledgerLoading && !ledger ? (
          <LedgerSkeleton variant="ledger" rowCount={4} />
        ) : (
          <ScrollView
            contentContainerStyle={[styles.listBody, { paddingBottom: getTabDockTotalHeight(insets.bottom) + 16 }]}
            refreshControl={
              <RefreshControl refreshing={ledgerRefetching} onRefresh={() => { void refreshUserProfile(); void refetchLedger(); }} tintColor={colors.teal} />
            }
          >
            {ledgerCredit.mode === 'HOLD_OR_OVERDUE' ? (
              <Surface elevation={1} style={[styles.holdBanner, { backgroundColor: colors.dangerBg, borderColor: colors.danger }]}>
                <AlertTriangle color={colors.danger} size={18} />
                <View style={{ flex: 1 }}>
                  <Text allowFontScaling={false} style={[styles.holdTitle, { color: colors.danger }]}>
                    {ledgerCredit.overdueCount > 0
                      ? `Billing Hold • ${ledgerCredit.overdueCount} Overdue Invoice(s) (${formatCurrency(ledgerCredit.overdueAmount, language)})`
                      : 'Account on Billing Hold'}
                  </Text>
                  <Text style={[styles.holdSub, { color: colors.danger }]}>
                    {ledgerCredit.holdReason || 'Please clear overdue balance or contact Rajkot Accounts Desk.'}
                  </Text>
                </View>
              </Surface>
            ) : null}

            {/* Hero Credit Wallet Card */}
            <LinearGradient
              colors={['#07223B', '#0A365C', '#0F766E']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.walletCard}
            >
              <View style={styles.walletTopRow}>
                <View style={styles.walletBadge}>
                  <Wallet color="#99F6E4" size={13} />
                  <Text allowFontScaling={false} style={styles.walletBadgeText}>
                    {creditLimit > 0
                      ? `${ledgerCredit.creditDays}-Day Credit Wallet`
                      : ledgerCredit.mode === 'PREPAID_WITH_DUES'
                        ? 'Pending Dues (No Credit Line)'
                        : 'Prepaid Account'}
                  </Text>
                </View>
                <Text allowFontScaling={false} style={styles.walletMobile}>
                  {mobileDigits}
                </Text>
              </View>

              <View style={styles.walletMainGrid}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text allowFontScaling={false} numberOfLines={1} style={styles.walletLabel}>
                    {t('mobile.ledger.outstandingBalance', 'Outstanding Balance')}
                  </Text>
                  <Text
                    allowFontScaling={false}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                    style={styles.walletBalanceVal}
                  >
                    {formatCurrency(outstanding, language)}
                  </Text>
                </View>
                <View style={{ flex: 1, minWidth: 0, alignItems: 'flex-end' }}>
                  <Text allowFontScaling={false} numberOfLines={1} style={styles.walletLabel}>
                    {creditLimit > 0 ? t('mobile.ledger.availableCredit', 'Available Credit') : 'Account Mode'}
                  </Text>
                  <Text
                    allowFontScaling={false}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.75}
                    style={[styles.walletAvailVal, { color: creditLimit > 0 ? '#6EE7B7' : '#FDE68A' }]}
                  >
                    {creditLimit > 0 ? formatCurrency(availableCredit, language) : 'Prepaid'}
                  </Text>
                </View>
              </View>

              <View style={styles.walletSubRow}>
                <Text allowFontScaling={false} style={styles.walletSubItem}>
                  Total Billed: {formatCurrency(ledger?.totalBilled || 0, language)}
                </Text>
                <Text allowFontScaling={false} style={styles.walletSubItem}>
                  Total Paid: {formatCurrency(ledger?.totalPaid || 0, language)}
                </Text>
              </View>

              {/* Reanimated Credit Utilization Progress Bar (only when creditLimit > 0) */}
              {creditLimit > 0 ? (
                <View style={styles.walletBarBox}>
                  <CreditLimitBar
                    creditLimit={creditLimit}
                    usedAmount={outstanding}
                    isDark={true}
                    trackColor="rgba(255,255,255,0.18)"
                    textMutedColor="#CBD5E1"
                  />
                </View>
              ) : null}

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => openWalletSettlement(outstanding > 0 ? outstanding : 1000)}
                style={styles.settleWalletBtn}
              >
                <CreditCard color="#07223B" size={16} />
                <Text allowFontScaling={false} style={styles.settleWalletText}>
                  {t('mobile.ledger.settleOutstanding', 'Settle / Pay Outstanding (UPI / NEFT)')}
                </Text>
                <ArrowUpRight color="#07223B" size={15} />
              </TouchableOpacity>
            </LinearGradient>

            {/* Invoice History */}
            <Text allowFontScaling={false} style={[styles.sectionTitle, { color: colors.text }]}>
              {t('mobile.ledger.invoiceHistory', 'Invoice History')} ({ledger?.invoices?.length || 0})
            </Text>
            {(ledger?.invoices || []).length === 0 ? (
              <Surface elevation={1} style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={{ fontFamily: FONT_REGULAR, fontSize: 13, color: colors.textMuted }}>
                  No wholesale invoices recorded yet.
                </Text>
              </Surface>
            ) : (
              (ledger?.invoices || []).map((inv, idx) => {
                const st = getStatusStyle(inv.status);
                const invBal = Number(inv.balance ?? inv.amount ?? 0);
                const isUnpaid = invBal > 0 && String(inv.status || '').toLowerCase() !== 'paid';
                return (
                  <Surface
                    key={`${inv.invoiceNumber}-${idx}`}
                    elevation={1}
                    style={[styles.invCard, { backgroundColor: colors.card, borderColor: colors.border }]}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text allowFontScaling={false} style={[styles.invNum, { color: colors.text }]}>
                        {inv.invoiceNumber}
                      </Text>
                      <Text allowFontScaling={false} style={[styles.invMeta, { color: colors.textMuted }]}>
                        {formatDate(inv.date, language)} • Total {formatCurrency(inv.amount || 0, language)}
                      </Text>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 5 }}>
                      <Text allowFontScaling={false} style={[styles.invBal, { color: colors.text }]}>
                        Bal: {formatCurrency(invBal, language)}
                      </Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <View style={[styles.pill, { backgroundColor: st.bg }]}>
                          <Text allowFontScaling={false} style={[styles.pillText, { color: st.fg }]}>
                            {inv.status || 'Unpaid'}
                          </Text>
                        </View>
                        {isUnpaid ? (
                          <TouchableOpacity
                            onPress={() => openWalletSettlement(invBal, inv.invoiceNumber)}
                            style={[styles.invPayBtn, { backgroundColor: colors.teal }]}
                          >
                            <Text allowFontScaling={false} style={styles.invPayBtnText}>
                              Pay
                            </Text>
                          </TouchableOpacity>
                        ) : null}
                      </View>
                    </View>
                  </Surface>
                );
              })
            )}
          </ScrollView>
        )
      ) : null}

      {/* SEGMENT 3: PAYMENTS & SUBMIT PROOF */}
      {segment === 'payments' ? (
        <View style={{ flex: 1 }}>
          <View style={styles.payTopAction}>
            <AnimatedButton
              onPress={() => {
                triggerLightHaptic();
                setPayAmount(outstanding > 0 ? String(outstanding) : '');
                paySheetRef.current?.present();
              }}
              style={[styles.submitPayCta, { backgroundColor: colors.teal }]}
            >
              <Plus color="#FFFFFF" size={16} />
              <Text allowFontScaling={false} style={styles.submitPayCtaText}>
                Submit Payment Proof (UTR / Cheque)
              </Text>
            </AnimatedButton>
          </View>

          <ScrollView
            contentContainerStyle={[styles.listBody, { paddingBottom: getTabDockTotalHeight(insets.bottom) + 16 }]}
            refreshControl={
              <RefreshControl refreshing={ledgerRefetching} onRefresh={() => { refetchLedger(); }} tintColor={colors.teal} />
            }
          >
            {allPayments.length === 0 ? (
              <View style={styles.centerBox}>
                <CreditCard color={colors.textMuted} size={36} />
                <Text allowFontScaling={false} style={[styles.emptyTitle, { color: colors.text }]}>
                  No payments submitted yet
                </Text>
              </View>
            ) : (
              allPayments.map((pmt, idx) => {
                const st = getStatusStyle(pmt.status);
                return (
                  <Surface
                    key={`${pmt.paymentId || pmt._id || idx}`}
                    elevation={1}
                    style={[styles.invCard, { backgroundColor: colors.card, borderColor: colors.border }]}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text allowFontScaling={false} style={[styles.invNum, { color: colors.text }]}>
                        {pmt.method || 'Payment'} • {formatCurrency(pmt.amount || 0, language)}
                      </Text>
                      <Text allowFontScaling={false} style={[styles.invMeta, { color: colors.textMuted }]}>
                        Ref: {pmt.transactionRef || 'N/A'} • {formatDate(pmt.date, language)}
                      </Text>
                      {pmt.rejectionReason ? (
                        <Text style={{ color: colors.danger, fontFamily: FONT_SEMIBOLD, fontSize: 11 }}>
                          Reason: {pmt.rejectionReason}
                        </Text>
                      ) : null}
                    </View>
                    <View style={[styles.pill, { backgroundColor: st.bg }]}>
                      <Text allowFontScaling={false} style={[styles.pillText, { color: st.fg }]}>
                        {pmt.status || 'Pending'}
                      </Text>
                    </View>
                  </Surface>
                );
              })
            )}
          </ScrollView>
        </View>
      ) : null}

      {/* Fintech Wallet UPI/NEFT Payment Gateway Modal */}
      <PaymentGatewayModal
        visible={walletGatewayOpen}
        onClose={() => setWalletGatewayOpen(false)}
        dueAmount={walletPayAmount}
        invoiceNumber={walletInvoiceNum}
        retailerInfo={{
          shopName: ledger?.shopName || user?.companyName || user?.name,
          retailerMobile: mobileDigits,
          gstin: user?.gstin,
        }}
        onPaymentSuccess={handleWalletGatewaySuccess}
      />

      {/* Submit Payment Proof BottomSheet */}
      <BottomSheetModal
        ref={paySheetRef}
        index={0}
        snapPoints={paySnapPoints}
        keyboardBehavior="interactive"
        keyboardBlurBehavior="restore"
        backdropComponent={renderBackdrop}
        backgroundStyle={{ backgroundColor: colors.surface }}
        handleIndicatorStyle={{ backgroundColor: colors.textMuted }}
      >
        <BottomSheetScrollView contentContainerStyle={styles.sheetBody}>
          <Text allowFontScaling={false} style={[styles.sheetTitle, { color: colors.text }]}>
            Submit Payment Proof
          </Text>

          <View>
            <Text allowFontScaling={false} style={[styles.fieldLabel, { color: colors.textMuted }]}>
              Amount (₹) *
            </Text>
            <TextInput
              value={payAmount}
              onChangeText={(v) => {
                setPayAmount(v);
                if (payFieldErrors.amount) setPayFieldErrors((prev) => ({ ...prev, amount: undefined }));
              }}
              placeholder="e.g. 12500"
              keyboardType="numeric"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { borderColor: payFieldErrors.amount ? '#DC2626' : colors.border, color: colors.text },
              ]}
            />
            <FieldError text={payFieldErrors.amount} />
          </View>

          <Text allowFontScaling={false} style={[styles.fieldLabel, { color: colors.textMuted }]}>
            Payment Method *
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {PAYMENT_METHODS.map((m) => {
              const active = payMethod === m;
              return (
                <TouchableOpacity
                  key={m}
                  onPress={() => {
                    triggerSelectionHaptic();
                    setPayMethod(m);
                    if (payFieldErrors.txRef) setPayFieldErrors((prev) => ({ ...prev, txRef: undefined }));
                  }}
                  style={[
                    styles.methodChip,
                    active
                      ? { backgroundColor: colors.teal, borderColor: colors.teal }
                      : { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                  ]}
                >
                  <Text allowFontScaling={false} style={{ color: active ? '#FFFFFF' : colors.text, fontFamily: FONT_BOLD, fontSize: 12 }}>
                    {m}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <View>
            <Text allowFontScaling={false} style={[styles.fieldLabel, { color: colors.textMuted }]}>
              {payMethod === 'Cheque' ? 'Cheque Number (min 5 digits) *' : 'UTR / Transaction Ref (min 6 chars) *'}
            </Text>
            <TextInput
              value={txRef}
              onChangeText={(v) => {
                setTxRef(v);
                if (payFieldErrors.txRef) setPayFieldErrors((prev) => ({ ...prev, txRef: undefined }));
              }}
              placeholder={payMethod === 'Cheque' ? 'e.g. 482910' : 'e.g. 432198765432'}
              autoCapitalize="characters"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { borderColor: payFieldErrors.txRef ? '#DC2626' : colors.border, color: colors.text },
              ]}
            />
            <FieldError text={payFieldErrors.txRef} />
          </View>

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TextInput
              value={bankName}
              onChangeText={setBankName}
              placeholder="Bank Name"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { flex: 1, borderColor: colors.border, color: colors.text }]}
            />
            <TextInput
              value={invoiceNum}
              onChangeText={setInvoiceNum}
              placeholder="Invoice # (optional)"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { flex: 1, borderColor: colors.border, color: colors.text }]}
            />
          </View>

          {payMethod === 'Cheque' ? (
            <>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <TextInput
                  value={ifscCode}
                  onChangeText={setIfscCode}
                  placeholder="IFSC Code"
                  autoCapitalize="characters"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, { flex: 1, borderColor: colors.border, color: colors.text }]}
                />
                <TextInput
                  value={chequeDate}
                  onChangeText={setChequeDate}
                  placeholder="Cheque Date (YYYY-MM-DD)"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, { flex: 1, borderColor: colors.border, color: colors.text }]}
                />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={{ fontFamily: FONT_SEMIBOLD, fontSize: 13, color: colors.text }}>
                  Post-Dated Cheque (PDC)
                </Text>
                <Switch value={isPdc} onValueChange={setIsPdc} trackColor={{ true: colors.teal }} />
              </View>
            </>
          ) : null}

          <View>
            <TouchableOpacity
              onPress={handleUploadProof}
              disabled={uploadingProof}
              style={[
                styles.uploadBox,
                {
                  borderColor: payFieldErrors.proof ? '#DC2626' : colors.teal,
                  backgroundColor: colors.badgeTealBg,
                },
              ]}
            >
              {uploadingProof ? (
                <ActivityIndicator color={colors.teal} />
              ) : proofUrl ? (
                <>
                  <CheckCircle2 color={colors.success} size={18} />
                  <Text allowFontScaling={false} style={{ color: colors.success, fontFamily: FONT_BOLD, fontSize: 12.5 }}>
                    Uploaded: {proofName}
                  </Text>
                </>
              ) : (
                <>
                  <Upload color={colors.teal} size={18} />
                  <Text allowFontScaling={false} style={{ color: colors.teal, fontFamily: FONT_BOLD, fontSize: 12.5 }}>
                    Attach Proof Screenshot (Auto-Compressed &lt;= 500 KB)
                  </Text>
                </>
              )}
            </TouchableOpacity>
            <FieldError text={payFieldErrors.proof} />
          </View>

          <AnimatedButton
            onPress={handleSubmitPayment}
            disabled={submittingPay}
            style={[styles.submitSheetBtn, { backgroundColor: colors.teal }]}
          >
            {submittingPay ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text allowFontScaling={false} style={{ color: '#FFFFFF', fontFamily: FONT_BOLD, fontSize: 14 }}>
                Submit for Accounts Verification
              </Text>
            )}
          </AnimatedButton>
        </BottomSheetScrollView>
      </BottomSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { paddingHorizontal: 16, paddingBottom: 12, gap: 12 },
  headerTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerTitle: { color: '#FFFFFF', fontFamily: FONT_BOLD, fontSize: 20, includeFontPadding: false },
  headerSub: { color: '#99F6E4', fontFamily: FONT_REGULAR, fontSize: 12, marginTop: 2 },
  refreshBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentTrack: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 11,
    padding: 3,
    gap: 4,
  },
  segmentBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  segmentText: { fontFamily: FONT_BOLD, fontSize: 12.5, includeFontPadding: false },
  lockedWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 26, gap: 12 },
  lockedIcon: { width: 64, height: 64, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  lockedTitle: { fontFamily: FONT_BOLD, fontSize: 18, textAlign: 'center' },
  lockedSub: { fontFamily: FONT_REGULAR, fontSize: 13, textAlign: 'center', lineHeight: 20 },
  signInBtn: { paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12, marginTop: 4 },
  signInBtnText: { color: '#FFFFFF', fontFamily: FONT_BOLD, fontSize: 13.5, includeFontPadding: false },
  filterRow: { paddingHorizontal: 14, paddingVertical: 8, gap: 8, alignItems: 'center' },
  filterChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  filterChipText: { fontFamily: FONT_BOLD, fontSize: 11.5, includeFontPadding: false },
  centerBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10 },
  emptyTitle: { fontFamily: FONT_BOLD, fontSize: 15 },
  listBody: { padding: 14, paddingBottom: 112, gap: 11 },
  orderCard: { borderRadius: 14, borderWidth: 1, padding: 14, gap: 10 },
  orderTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  orderNum: { fontFamily: FONT_BOLD, fontSize: 14.5 },
  orderDate: { fontFamily: FONT_REGULAR, fontSize: 11, marginTop: 2 },
  itemPreviewText: { fontFamily: FONT_SEMIBOLD, fontSize: 12 },
  miniProgressWrap: { flexDirection: 'row', alignItems: 'center', marginTop: 2 },
  miniStageItem: { alignItems: 'center', gap: 3 },
  miniDot: { width: 8, height: 8, borderRadius: 4 },
  miniStageLabel: { fontFamily: FONT_BOLD, fontSize: 9, includeFontPadding: false },
  miniLine: { flex: 1, height: 2, marginHorizontal: 4, marginBottom: 12 },
  orderBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  orderAmount: { fontFamily: FONT_BOLD, fontSize: 16, includeFontPadding: false },
  orderActionsRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  miniActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
  },
  miniActionText: { fontFamily: FONT_BOLD, fontSize: 11.5, includeFontPadding: false },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  pillText: { fontFamily: FONT_BOLD, fontSize: 10, includeFontPadding: false },
  holdBanner: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 12, borderRadius: 12, borderWidth: 1 },
  holdTitle: { fontFamily: FONT_BOLD, fontSize: 13 },
  holdSub: { fontFamily: FONT_REGULAR, fontSize: 11.5, marginTop: 2 },
  walletCard: { borderRadius: 16, padding: 16, gap: 12 },
  walletTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  walletBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  walletBadgeText: { color: '#99F6E4', fontFamily: FONT_BOLD, fontSize: 10.5, includeFontPadding: false },
  walletMobile: { color: '#CBD5E1', fontFamily: FONT_SEMIBOLD, fontSize: 11.5 },
  walletMainGrid: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  walletLabel: { color: '#CBD5E1', fontFamily: FONT_REGULAR, fontSize: 11 },
  walletBalanceVal: { color: '#FFFFFF', fontFamily: FONT_BOLD, fontSize: 22, marginTop: 2 },
  walletAvailVal: { fontFamily: FONT_BOLD, fontSize: 20, marginTop: 2 },
  walletSubRow: { flexDirection: 'row', justifyContent: 'space-between', opacity: 0.9 },
  walletSubItem: { color: '#E2E8F0', fontFamily: FONT_SEMIBOLD, fontSize: 11.5 },
  walletBarBox: { marginTop: 2 },
  settleWalletBtn: {
    backgroundColor: '#FFFFFF',
    borderRadius: 11,
    paddingVertical: 11,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    marginTop: 2,
  },
  settleWalletText: { color: '#07223B', fontFamily: FONT_BOLD, fontSize: 12.5, includeFontPadding: false },
  sectionTitle: { fontFamily: FONT_BOLD, fontSize: 14.5, marginTop: 4 },
  emptyCard: { borderRadius: 12, borderWidth: 1, padding: 16, alignItems: 'center' },
  invCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 13, borderRadius: 12, borderWidth: 1 },
  invNum: { fontFamily: FONT_BOLD, fontSize: 13.5 },
  invMeta: { fontFamily: FONT_REGULAR, fontSize: 11.5 },
  invBal: { fontFamily: FONT_BOLD, fontSize: 13 },
  invPayBtn: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 6 },
  invPayBtnText: { color: '#FFFFFF', fontFamily: FONT_BOLD, fontSize: 10.5, includeFontPadding: false },
  payTopAction: { paddingHorizontal: 14, paddingTop: 12 },
  submitPayCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 12,
    borderRadius: 12,
  },
  submitPayCtaText: { color: '#FFFFFF', fontFamily: FONT_BOLD, fontSize: 13, includeFontPadding: false },
  sheetBody: { padding: 20, paddingBottom: 36, gap: 10 },
  sheetTitle: { fontFamily: FONT_BOLD, fontSize: 18, marginBottom: 4 },
  fieldLabel: { fontFamily: FONT_BOLD, fontSize: 11.5, marginTop: 4 },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: FONT_REGULAR,
    fontSize: 13.5,
  },
  methodChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 9, borderWidth: 1 },
  uploadBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 13,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    marginTop: 4,
  },
  submitSheetBtn: { paddingVertical: 14, borderRadius: 12, alignItems: 'center', marginTop: 8 },
  // New styles
  statsStrip: {
    flexDirection: 'row',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 0,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  statValue: {
    fontFamily: FONT_BOLD,
    fontSize: 16,
    includeFontPadding: false,
  },
  statLabel: {
    fontFamily: FONT_REGULAR,
    fontSize: 10.5,
    marginTop: 4,
    includeFontPadding: false,
  },
  dispatchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  dispatchPillText: {
    fontFamily: FONT_SEMIBOLD,
    fontSize: 11,
    includeFontPadding: false,
  },
});