import React, { useCallback, useEffect, useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  ActivityIndicator,
  Platform,
  Linking,
  Modal,
  TextInput,
  KeyboardAvoidingView,
} from 'react-native';
import Animated, {
  Easing,
  FadeInUp,
  FadeOutDown,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Toast from 'react-native-toast-message';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as Clipboard from 'expo-clipboard';
import * as FileSystem from 'expo-file-system';
import {
  documentDirectory,
  StorageAccessFramework,
  readAsStringAsync,
  writeAsStringAsync,
  EncodingType,
} from 'expo-file-system/legacy';
import { Surface } from 'react-native-paper';
import { WebView } from 'react-native-webview';
import {
  ArrowLeft,
  CheckCircle2,
  Truck,
  Package,
  Clock,
  XCircle,
  RotateCcw,
  FileDown,
  CreditCard,
  Copy,
  Check,
  ShieldCheck,
  FileText,
  Share2,
  Phone,
  Copy as CopyIcon,
  ExternalLink,
  Download,
  X,
} from 'lucide-react-native';
import { apiClient } from '../../src/api/client';
import { useTheme } from '../../src/context/ThemeContext';
import { useLanguage } from '../../src/context/LanguageContext';
import { useDialog } from '../../src/context/DialogContext';
import { useLoading } from '../../src/context/LoadingContext';
import { useCartStore } from '../../src/store/useCartStore';
import { formatCurrency, formatDateTime } from '../../src/shared/formatters';
import { AnimatedButton, AnimatedPressCard } from '../../src/components/AnimatedPrimitives';
import { OrderDetailSkeleton } from '../../src/components/Skeleton';
import { NavyWaveHeader } from '../../src/components/NavyWaveHeader';
import { triggerLightHaptic, triggerSuccessHaptic } from '../../src/utils/haptics';
import { buildWholesaleInvoiceHtml, generateWholesaleInvoiceCsv } from '../../src/utils/invoiceTemplate';
import { getTabDockBottomMargin } from '../../src/utils/tabDock';

const FONT_REGULAR = 'PlusJakartaSans_400Regular';
const FONT_SEMIBOLD = 'PlusJakartaSans_600SemiBold';
const FONT_BOLD = 'PlusJakartaSans_700Bold';

const ORDER_STAGES = [
  { key: 'Booked', subtitle: 'Order received at Rajkot Hub' },
  { key: 'Confirmed', subtitle: 'Stock & batch verified by Accounts & Dispatch' },
  { key: 'Dispatched', subtitle: 'In transit via Cold-Chain / Courier' },
  { key: 'Delivered', subtitle: 'Delivered to your medical store' },
] as const;

interface OrderItem {
  product?: string;
  productName: string;
  company?: string;
  form?: string;
  packing?: string;
  hsnCode?: string;
  scheme?: string;
  bonusUnits?: number;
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
  dispatchedAt?: string;
  dispatchedBy?: string;
}

interface OrderRecord {
  _id: string;
  orderNumber: string;
  trackingId?: string;
  shopName?: string;
  retailerMobile?: string;
  gstin?: string;
  drugLicense?: string;
  drugLicense1?: string;
  drugLicense2?: string;
  deliveryAddress?: string;
  city?: string;
  pincode?: string;
  deliveryMethod?: string;
  deliveryCharge?: number;
  paymentMethod?: string;
  paymentStatus?: string;
  paymentRef?: string;
  paidAmount?: number;
  orderStatus: string;
  cancelledBy?: string;
  cancelledByName?: string;
  cancelledAt?: string;
  cancellationReason?: string;
  subTotal?: number;
  gstAmount?: number;
  grandTotal?: number;
  finalTotal?: number;
  totalAmount?: number;
  createdAt?: string;
  courierName?: string;
  lrNumber?: string;
  estimatedDelivery?: string;
  dispatchDetails?: DispatchDetails;
  items?: OrderItem[];
}

function getOrderGrandTotal(order: OrderRecord): number {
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

function PulsingStageHalo({ color }: { color: string }) {
  const scale = useSharedValue(1);
  const opacity = useSharedValue(0.65);

  useEffect(() => {
    scale.value = withRepeat(
      withSequence(
        withTiming(1.75, { duration: 950, easing: Easing.out(Easing.ease) }),
        withTiming(1, { duration: 950, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    );
    opacity.value = withRepeat(
      withSequence(
        withTiming(0, { duration: 950, easing: Easing.out(Easing.ease) }),
        withTiming(0.65, { duration: 950, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    );
  }, [opacity, scale]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: opacity.value,
  }));

  return <Animated.View style={[styles.pulseHalo, { backgroundColor: color }, animStyle]} />;
}

function AnimatedTimelineConnector({ active, activeColor, trackColor }: { active: boolean; activeColor: string; trackColor: string }) {
  const fill = useSharedValue(active ? 1 : 0);

  useEffect(() => {
    fill.value = withTiming(active ? 1 : 0, { duration: 600, easing: Easing.out(Easing.cubic) });
  }, [active, fill]);

  const fillStyle = useAnimatedStyle(() => ({
    height: `${fill.value * 100}%`,
  }));

  return (
    <View style={[styles.stageLine, { backgroundColor: trackColor, overflow: 'hidden' }]}>
      <Animated.View style={[{ width: '100%', backgroundColor: activeColor }, fillStyle]} />
    </View>
  );
}

function LiveTransitBadge() {
  const pulse = useSharedValue(0.45);

  useEffect(() => {
    pulse.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 750, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.45, { duration: 750, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    );
  }, [pulse]);

  const dotStyle = useAnimatedStyle(() => ({ opacity: pulse.value }));
  const { isDark } = useTheme();

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: isDark ? 'rgba(16,185,129,0.2)' : '#DCFCE7', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 }}>
      <Animated.View style={[{ width: 7, height: 7, borderRadius: 4, backgroundColor: isDark ? '#34D399' : '#059669' }, dotStyle]} />
      <Text allowFontScaling={false} style={{ color: isDark ? '#6EE7B7' : '#059669', fontFamily: FONT_BOLD, fontSize: 10 }}>
        Live in Transit
      </Text>
    </View>
  );
}

function ModeBadge({ mode }: { mode: string }) {
  const configs: Record<string, { label: string; icon: any; bg: string; fg: string }> = {
    transport: { label: 'Transport', icon: Truck, bg: '#1E3A5F', fg: '#38BDF8' },
    courier: { label: 'Courier', icon: Package, bg: '#1E4D3A', fg: '#34D399' },
    in_person: { label: 'In-Person', icon: ShieldCheck, bg: '#4D3A1E', fg: '#FBBF24' },
  };
  const config = configs[mode] || configs.transport;
  const Icon = config.icon;
  return (
    <View style={[styles.modeBadge, { backgroundColor: config.bg }]}>
      <Icon color={config.fg} size={11} />
      <Text allowFontScaling={false} style={[styles.modeBadgeText, { color: config.fg }]}>
        {config.label}
      </Text>
    </View>
  );
}

function CopyableField({ label, value, onCopy, copied }: { label: string; value: string; onCopy: () => void; copied: boolean }) {
  const { colors, isDark } = useTheme();
  return (
    <View style={[styles.copyableRow, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
      <View style={{ flex: 1 }}>
        <Text allowFontScaling={false} style={[styles.copyableLabel, { color: colors.textMuted }]}>{label}</Text>
        <Text allowFontScaling={false} style={[styles.copyableValue, { color: colors.text }]} numberOfLines={1}>{value}</Text>
      </View>
      <TouchableOpacity
        onPress={onCopy}
        style={[
          styles.copyBtn,
          {
            backgroundColor: copied
              ? isDark
                ? 'rgba(16,185,129,0.2)'
                : '#D1FAE5'
              : isDark
                ? 'rgba(56,189,248,0.16)'
                : '#E0F2FE',
          },
        ]}
      >
        {copied ? (
          <Check color={isDark ? '#6EE7B7' : '#059669'} size={13} />
        ) : (
          <CopyIcon color={isDark ? '#7DD3FC' : '#155E95'} size={13} />
        )}
        <Text
          allowFontScaling={false}
          style={{
            color: copied ? (isDark ? '#6EE7B7' : '#059669') : isDark ? '#7DD3FC' : '#155E95',
            fontFamily: FONT_BOLD,
            fontSize: 11,
          }}
        >
          {copied ? 'Copied' : 'Copy'}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

function CallableField({ label, value, onCall }: { label: string; value: string; onCall: () => void }) {
  const { colors, isDark } = useTheme();
  return (
    <View style={[styles.copyableRow, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
      <View style={{ flex: 1 }}>
        <Text allowFontScaling={false} style={[styles.copyableLabel, { color: colors.textMuted }]}>{label}</Text>
        <Text allowFontScaling={false} style={[styles.copyableValue, { color: colors.text }]} numberOfLines={1}>{value}</Text>
      </View>
      <TouchableOpacity onPress={onCall} style={[styles.callBtn, { backgroundColor: isDark ? 'rgba(16,185,129,0.2)' : '#D1FAE5' }]}>
        <Phone color={isDark ? '#6EE7B7' : '#059669'} size={13} />
        <Text allowFontScaling={false} style={{ color: isDark ? '#6EE7B7' : '#059669', fontFamily: FONT_BOLD, fontSize: 11 }}>
          Call
        </Text>
      </TouchableOpacity>
    </View>
  );
}

export default function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { colors, isDark } = useTheme();
  const { language, t } = useLanguage();
  const { showDialog } = useDialog();
  const { showLoader, hideLoader } = useLoading();
  const addToCart = useCartStore((s) => s.addToCart);

  const [cancelling, setCancelling] = useState(false);
  const [cancelModalVisible, setCancelModalVisible] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [pdfLoading, setPdfLoading] = useState(false);
  const [copiedTrack, setCopiedTrack] = useState(false);
  const [copiedBilty, setCopiedBilty] = useState(false);
  const [snackMsg, setSnackMsg] = useState('');
  const [invoiceModalVisible, setInvoiceModalVisible] = useState(false);
  const [invoiceHtml, setInvoiceHtml] = useState('');
  const [invoiceCsv, setInvoiceCsv] = useState('');
  const [isScreenFocused, setIsScreenFocused] = useState(true);

  const { data: order, isLoading, isError, isRefetching, refetch } = useQuery({
    queryKey: ['order-detail', id],
    queryFn: async () => {
      const res = await apiClient.get(`/orders/${encodeURIComponent(String(id))}`);
      return (res.data?.order || res.data) as OrderRecord;
    },
    enabled: Boolean(id),
    refetchInterval: false,
  });

  useFocusEffect(
    useCallback(() => {
      setIsScreenFocused(true);
      if (id) {
        void refetch();
      }
      return () => {
        setIsScreenFocused(false);
      };
    }, [id, refetch])
  );

  useEffect(() => {
    if (!snackMsg) return;
    const tmr = setTimeout(() => setSnackMsg(''), 2800);
    return () => clearTimeout(tmr);
  }, [snackMsg]);

  const handleCopyTracking = async (trackStr: string) => {
    triggerLightHaptic();
    await Clipboard.setStringAsync(trackStr);
    setCopiedTrack(true);
    setTimeout(() => setCopiedTrack(false), 2200);
  };

  const handleCopyBilty = async (biltyStr: string) => {
    triggerLightHaptic();
    await Clipboard.setStringAsync(biltyStr);
    setCopiedBilty(true);
    setTimeout(() => setCopiedBilty(false), 2200);
  };

  const handleCall = (phone: string) => {
    triggerLightHaptic();
    const cleaned = phone.replace(/\D/g, '');
    if (!cleaned) return;
    Linking.openURL(`tel:${cleaned}`).catch(() =>
      Toast.show({
        type: 'error',
        text1: 'Call Failed',
        text2: 'Could not open phone dialer.',
        visibilityTime: 2500,
      })
    );
  };

  const buildInvoiceHtml = (ord: OrderRecord): string => {
    const dd = ord.dispatchDetails;
    const isDisp = ['Dispatched', 'Delivered'].includes(ord.orderStatus);
    const hasRealDispatch = Boolean(
      dd?.mode || dd?.transportName || dd?.courierName || dd?.personName || dd?.biltyNo || dd?.courierTrackingId || ord.courierName || ord.lrNumber || ord.trackingId
    );
    const dMode = isDisp && hasRealDispatch
      ? (dd?.mode === 'transport' ? 'Transport' : dd?.mode === 'courier' ? 'Courier' : dd?.mode === 'in_person' ? 'In-Person' : ord.deliveryMethod || '')
      : '';
    const tName = isDisp && hasRealDispatch ? (dd?.transportName || dd?.courierName || dd?.personName || ord.courierName || '') : '';
    const lrNo = isDisp && hasRealDispatch ? (dd?.biltyNo || dd?.courierTrackingId || ord.lrNumber || ord.trackingId || '') : '';
    const rawDispDate = isDisp && hasRealDispatch ? (dd?.dispatchDate || dd?.dispatchedAt || '') : '';
    const dDate = rawDispDate ? formatDateTime(rawDispDate) : '';
    const payload = {
      invoiceNumber: ord.orderNumber,
      orderNumber: ord.orderNumber,
      createdAt: ord.createdAt,
      shopName: ord.shopName || 'Chemist Store',
      retailerMobile: ord.retailerMobile || 'N/A',
      deliveryAddress: ord.deliveryAddress || '',
      city: ord.city || '',
      pincode: ord.pincode || '',
      gstin: ord.gstin || '',
      drugLicense1: ord.drugLicense1 || ord.drugLicense || '',
      drugLicense2: ord.drugLicense2 || '',
      items: ord.items || [],
      subTotal: ord.subTotal || 0,
      gstAmount: ord.gstAmount || 0,
      grandTotal: getOrderGrandTotal(ord),
      deliveryCharge: ord.deliveryCharge || 0,
      paymentStatus: ord.paymentStatus || 'Pending',
      billType: ord.paymentMethod || 'Credit',
      orderStatus: ord.orderStatus,
      cancelledBy: ord.cancelledBy || '',
      cancelledByName: ord.cancelledByName || '',
      cancelledAt: ord.cancelledAt || '',
      cancellationReason: ord.cancellationReason || '',
      dispatchMode: dMode,
      transportName: tName,
      lrOrTrackingNo: lrNo,
      dispatchDate: dDate,
      language,
    };
    return buildWholesaleInvoiceHtml(payload);
  };

  const generateCsv = (ord: OrderRecord): string => {
    const payload = {
      orderNumber: ord.orderNumber,
      createdAt: ord.createdAt,
      shopName: ord.shopName || 'Chemist Store',
      retailerMobile: ord.retailerMobile || 'N/A',
      gstin: ord.gstin || '',
      items: ord.items || [],
      subTotal: ord.subTotal || 0,
      gstAmount: ord.gstAmount || 0,
      grandTotal: getOrderGrandTotal(ord),
    };
    return generateWholesaleInvoiceCsv(payload);
  };

  const openInvoiceModal = () => {
    if (!order) return;
    triggerLightHaptic();
    const html = buildInvoiceHtml(order);
    const csv = generateCsv(order);
    setInvoiceHtml(html);
    setInvoiceCsv(csv);
    setInvoiceModalVisible(true);
  };

  const saveFileViaSAF = async (content: string, filename: string, mimeType: string): Promise<boolean> => {
    if (Platform.OS !== 'android') return false;
    try {
      const uri = documentDirectory + filename;
      await FileSystem.writeAsStringAsync(uri, content, { encoding: FileSystem.EncodingType.UTF8 });
      const permission = await StorageAccessFramework.requestDirectoryPermissionsAsync();
      if (permission.granted) {
        const fileUri = await StorageAccessFramework.createFileAsync(
          permission.directoryUri,
          filename,
          mimeType
        );
        await FileSystem.writeAsStringAsync(fileUri, content, { encoding: FileSystem.EncodingType.UTF8 });
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const saveBinaryFileViaSAF = async (sourceUri: string, filename: string, mimeType: string): Promise<boolean> => {
    if (Platform.OS !== 'android') return false;
    try {
      const permission = await StorageAccessFramework.requestDirectoryPermissionsAsync();
      if (!permission.granted) return false;
      const base64Data = await readAsStringAsync(sourceUri, { encoding: EncodingType.Base64 });
      const fileUri = await StorageAccessFramework.createFileAsync(
        permission.directoryUri,
        filename,
        mimeType
      );
      await writeAsStringAsync(fileUri, base64Data, { encoding: EncodingType.Base64 });
      return true;
    } catch {
      return false;
    }
  };

  const handleDownloadPdf = async () => {
    if (!invoiceHtml) return;
    triggerLightHaptic();
    setPdfLoading(true);
    try {
      const { uri } = await Print.printToFileAsync({ html: invoiceHtml, base64: false });
      const filename = `Invoice_${order?.orderNumber?.replace(/[^a-zA-Z0-9]/g, '_')}_${Date.now()}.pdf`;
      const saved = await saveBinaryFileViaSAF(uri, filename, 'application/pdf');
      if (!saved && (await Sharing.isAvailableAsync())) {
        await Sharing.shareAsync(uri, {
          mimeType: 'application/pdf',
          UTI: 'com.adobe.pdf',
          dialogTitle: `Invoice ${order?.orderNumber}`,
        });
      }
      setSnackMsg(saved ? 'PDF saved to Downloads' : 'PDF ready to share');
    } catch {
      Toast.show({
        type: 'error',
        text1: 'PDF Error',
        text2: 'Could not generate GST invoice PDF.',
        visibilityTime: 3000,
      });
    } finally {
      setPdfLoading(false);
    }
  };

  const handleDownloadCsv = async () => {
    if (!invoiceCsv) return;
    triggerLightHaptic();
    try {
      const filename = `Invoice_${order?.orderNumber?.replace(/[^a-zA-Z0-9]/g, '_')}_${Date.now()}.csv`;
      const saved = await saveFileViaSAF(invoiceCsv, filename, 'text/csv');
      if (!saved && (await Sharing.isAvailableAsync())) {
        const uri = documentDirectory + filename;
        await FileSystem.writeAsStringAsync(uri, invoiceCsv, { encoding: FileSystem.EncodingType.UTF8 });
        await Sharing.shareAsync(uri, {
          mimeType: 'text/csv',
          UTI: 'public.comma-separated-values-text',
          dialogTitle: `Invoice CSV ${order?.orderNumber}`,
        });
      }
      setSnackMsg(saved ? 'CSV saved to Downloads' : 'CSV ready to share');
    } catch {
      Toast.show({
        type: 'error',
        text1: 'CSV Error',
        text2: 'Could not generate CSV file.',
        visibilityTime: 3000,
      });
    }
  };

  const handlePrint = async () => {
    if (!invoiceHtml) return;
    triggerLightHaptic();
    try {
      await Print.printAsync({ html: invoiceHtml });
    } catch {
      Toast.show({
        type: 'error',
        text1: 'Print Error',
        text2: 'Could not open print dialog.',
        visibilityTime: 3000,
      });
    }
  };

  const handleShare = async () => {
    if (!order || !invoiceHtml || !invoiceCsv) return;
    triggerLightHaptic();
    try {
      const pdfUri = (await Print.printToFileAsync({ html: invoiceHtml })).uri;
      const csvUri = documentDirectory + `Invoice_${order.orderNumber.replace(/[^a-zA-Z0-9]/g, '_')}_${Date.now()}.csv`;
      await FileSystem.writeAsStringAsync(csvUri, invoiceCsv, { encoding: FileSystem.EncodingType.UTF8 });

      const waLines = [
        `*NIYANSH PHARMA - Order Summary*`,
        `Order #: ${order.orderNumber}`,
        `Date: ${formatDateTime(order.createdAt, 'en')}`,
        `Status: ${order.orderStatus}`,
        `Grand Total: ${formatCurrency(getOrderGrandTotal(order), language)}`,
        `Payment: ${order.paymentMethod || 'Credit'} • ${order.paymentStatus}`,
        ``,
        `UPI ID: 9909923130@kotak`,
        `KOTAK BANK | A/C: 99099 23130 | IFSC: KKBK0002805`,
      ];
      const waUrl = `https://wa.me/?text=${encodeURIComponent(waLines.join('\n'))}`;

      const action = await new Promise<string>((resolve) => {
        showDialog({
          variant: 'picker',
          icon: 'share',
          title: 'Share Invoice',
          message: 'Choose a format to share this wholesale GST invoice',
          cancelText: 'Cancel',
          onCancel: () => resolve('cancel'),
          options: [
            {
              label: 'PDF Invoice',
              subtitle: 'Formatted A4 GST tax invoice',
              icon: 'pdf',
              onPress: () => resolve('pdf'),
            },
            {
              label: 'CSV (Excel)',
              subtitle: 'Spreadsheet itemized breakdown',
              icon: 'csv',
              onPress: () => resolve('csv'),
            },
            {
              label: 'WhatsApp Summary',
              subtitle: 'Send concise order summary text',
              icon: 'whatsapp',
              onPress: () => resolve('whatsapp'),
            },
          ],
        });
      });

      if (action === 'pdf') {
        await Sharing.shareAsync(pdfUri, {
          mimeType: 'application/pdf',
          UTI: 'com.adobe.pdf',
          dialogTitle: `Invoice ${order.orderNumber}`,
        });
      } else if (action === 'csv') {
        await Sharing.shareAsync(csvUri, {
          mimeType: 'text/csv',
          UTI: 'public.comma-separated-values-text',
          dialogTitle: `Invoice CSV ${order.orderNumber}`,
        });
      } else if (action === 'whatsapp') {
        await Linking.openURL(waUrl).catch(() =>
          Toast.show({
            type: 'error',
            text1: 'WhatsApp',
            text2: 'Could not open WhatsApp.',
            visibilityTime: 2500,
          })
        );
      }
    } catch {
      Toast.show({
        type: 'error',
        text1: 'Share Error',
        text2: 'Could not share invoice.',
        visibilityTime: 3000,
      });
    }
  };

  const handleCancelOrder = () => {
    if (!order) return;
    triggerLightHaptic();
    setCancelReason('');
    setCancelModalVisible(true);
  };

  const handleConfirmCancelOrder = async () => {
    if (!order) return;
    const trimmedReason = cancelReason.trim();
    if (!trimmedReason) {
      triggerLightHaptic();
      return;
    }
    setCancelling(true);
    showLoader('Cancelling order', 'Restoring stock & updating ledger');
    try {
      await apiClient.put(`/orders/${encodeURIComponent(order._id || order.orderNumber)}/cancel`, {
        cancellationReason: trimmedReason,
      });
      setCancelModalVisible(false);
      setCancelReason('');
      triggerSuccessHaptic();
      setSnackMsg('Order cancelled successfully.');
      queryClient.invalidateQueries({ queryKey: ['order-detail', id] });
      queryClient.invalidateQueries({ queryKey: ['chemist-orders'] });
      queryClient.invalidateQueries({ queryKey: ['chemist-ledger'] });
      refetch();
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } }; message?: string };
      Toast.show({
        type: 'error',
        text1: 'Cannot Cancel',
        text2: e?.response?.data?.message || e?.message || 'Cancel failed.',
        visibilityTime: 3000,
      });
    } finally {
      hideLoader();
      setCancelling(false);
    }
  };

  const handleReorder = () => {
    if (!order?.items?.length) return;
    triggerSuccessHaptic();
    order.items.forEach((it) => {
      const prodId = it.product || `reorder-${it.productName}`;
      addToCart(
        {
          _id: prodId,
          name: it.productName,
          company: it.company || 'Niyansh Pharma',
          form: it.form || 'Tablet',
          packing: it.packing || 'Standard Pack',
          hsnCode: it.hsnCode || '3004',
          scheme: it.scheme || '',
          price: it.unitPrice || 0,
          gstRate: it.gstRate ?? 12,
          unitsPerBox: it.unitsPerBox || 10,
          inStock: true,
        },
        Math.max(1, Number(it.boxes) || 1),
        true
      );
    });
    setSnackMsg(`Added ${order.items.length} item(s) to Wholesale Cart`);
  };

  if (isLoading) {
    return <OrderDetailSkeleton />;
  }

  if (isError || !order) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background, padding: 24 }]}>
        <Text style={{ fontFamily: FONT_BOLD, fontSize: 15, color: colors.text }}>Could not load order details</Text>
        <TouchableOpacity onPress={() => refetch()} style={[styles.retryBtn, { backgroundColor: colors.teal }]}>
          <Text allowFontScaling={false} style={{ color: '#FFFFFF', fontFamily: FONT_BOLD }}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const isCancelled = String(order.orderStatus || '').trim().toLowerCase() === 'cancelled';
  const isDelivered = order.orderStatus === 'Delivered';
  const isDispatchedOrDelivered = ['Dispatched', 'Delivered'].includes(order.orderStatus);
  const cancelActor = String(order.cancelledByName || order.cancelledBy || '').trim();
  const cancelReasonText = String(order.cancellationReason || '').trim();
  const cancelDateLabel = order.cancelledAt ? formatDateTime(order.cancelledAt, language) : '';
  const wasPaidBeforeCancel =
    Number(order.paidAmount || 0) > 0 ||
    String(order.paymentStatus || '').toLowerCase().includes('paid');
  const stageIdx = Math.max(0, ORDER_STAGES.findIndex((s) => s.key === order.orderStatus));
  const dispatch = order.dispatchDetails || {};
  const mode = dispatch.mode || (order.courierName ? 'courier' : order.lrNumber ? 'transport' : '');
  const trackingCode = order.trackingId || dispatch.courierTrackingId || '';
  const courier = order.courierName || dispatch.courierName || dispatch.transportName || '';
  const lrNo = order.lrNumber || dispatch.biltyNo || '';
  const eta = order.estimatedDelivery || dispatch.estimatedDelivery || '';
  const grandTotal = getOrderGrandTotal(order);
  const subTotal = Number(order.subTotal || 0);
  const gstAmount = Number(order.gstAmount || 0);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={[styles.topBar, { backgroundColor: colors.primaryNavy, paddingTop: Math.max(insets.top, 10) + 10, overflow: 'hidden' }]}>
        <NavyWaveHeader compact />
        <TouchableOpacity
          onPress={() => {
            triggerLightHaptic();
            router.back();
          }}
          style={styles.backBtn}
        >
          <ArrowLeft color="#FFFFFF" size={20} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text allowFontScaling={false} style={styles.topTitle}>
            Order #{order.orderNumber}
          </Text>
          <Text allowFontScaling={false} style={styles.topSub}>
            {formatDateTime(order.createdAt, language)}
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: getTabDockBottomMargin(insets.bottom) + 78 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={isRefetching} onRefresh={() => { void refetch(); }} tintColor={colors.teal} />
        }
      >
        {/* Animated Live Dispatch Timeline */}
        <Surface elevation={1} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text allowFontScaling={false} style={[styles.cardTitle, { color: colors.text }]}>
              {t('mobile.order.liveTimeline', 'Live Dispatch Timeline')}
            </Text>
            <View style={[styles.livePill, { backgroundColor: isCancelled ? colors.dangerBg : isDelivered ? colors.successBg : colors.badgeTealBg }]}>
              <Text allowFontScaling={false} style={{ color: isCancelled ? colors.danger : isDelivered ? colors.success : colors.teal, fontFamily: FONT_BOLD, fontSize: 10.5 }}>
                {isDelivered ? 'Delivered • Completed' : order.orderStatus}
              </Text>
            </View>
          </View>

          {isCancelled ? (
            <View style={[styles.cancelBanner, { backgroundColor: colors.dangerBg, flexDirection: 'column', alignItems: 'flex-start', gap: 6 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <XCircle color={colors.danger} size={18} />
                <Text allowFontScaling={false} style={{ color: colors.danger, fontFamily: FONT_BOLD, fontSize: 13 }}>
                  This wholesale order was cancelled.
                </Text>
              </View>
              {cancelReasonText ? (
                <Text allowFontScaling={false} style={{ color: colors.danger, fontFamily: FONT_SEMIBOLD, fontSize: 12, paddingLeft: 26 }}>
                  Reason: {cancelReasonText}
                </Text>
              ) : null}
              {(cancelActor || cancelDateLabel) ? (
                <Text allowFontScaling={false} style={{ color: colors.textMedium, fontFamily: FONT_REGULAR, fontSize: 11.5, paddingLeft: 26 }}>
                  {[cancelActor ? `Cancelled by ${cancelActor}` : '', cancelDateLabel].filter(Boolean).join(' • ')}
                </Text>
              ) : null}
            </View>
          ) : (
            <View style={styles.timeline}>
              {ORDER_STAGES.map((stage, idx) => {
                const done = idx <= stageIdx;
                const active = !isDelivered && idx === stageIdx;
                const stageCompletedFinal = isDelivered && stage.key === 'Delivered';
                return (
                  <View key={stage.key} style={styles.stageRow}>
                    <View style={styles.stageIndicatorCol}>
                      <View style={styles.dotStageWrap}>
                        {active ? <PulsingStageHalo color={colors.teal} /> : null}
                        <View
                          style={[
                            styles.stageDot,
                            {
                              backgroundColor: stageCompletedFinal ? colors.success : done ? colors.teal : colors.surfaceAlt,
                              borderColor: stageCompletedFinal ? colors.success : done ? colors.teal : colors.border,
                            },
                          ]}
                        >
                          {done ? <CheckCircle2 color="#FFFFFF" size={14} /> : <Clock color={colors.textMuted} size={12} />}
                        </View>
                      </View>
                      {idx < ORDER_STAGES.length - 1 ? (
                        <AnimatedTimelineConnector
                          active={idx < stageIdx}
                          activeColor={isDelivered ? colors.success : colors.teal}
                          trackColor={colors.border}
                        />
                      ) : null}
                    </View>
                    <View style={{ flex: 1, paddingBottom: idx < ORDER_STAGES.length - 1 ? 18 : 2 }}>
                      <Text
                        allowFontScaling={false}
                        style={[
                          styles.stageTitle,
                          {
                            color: stageCompletedFinal ? colors.success : active ? colors.teal : done ? colors.text : colors.textMuted,
                            fontFamily: stageCompletedFinal || active ? FONT_BOLD : FONT_SEMIBOLD,
                          },
                        ]}
                      >
                        {stage.key} {stageCompletedFinal ? '• Completed' : active ? '• Active' : ''}
                      </Text>
                      <Text allowFontScaling={false} style={[styles.stageSub, { color: colors.textMuted }]}>
                        {stage.subtitle}
                      </Text>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </Surface>

        {/* Logistics & Transport Card - Show for Dispatched AND Delivered, and for Booked/Confirmed show awaiting note */}
        <Surface elevation={1} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Truck color={colors.teal} size={17} />
              <Text allowFontScaling={false} style={[styles.cardTitle, { color: colors.text }]}>
                {t('mobile.order.dispatchTracking', 'Dispatch & Tracking Details')}
              </Text>
            </View>
            {order.orderStatus === 'Dispatched' ? <LiveTransitBadge /> : null}
          </View>

          {isCancelled ? (
            <View
              style={[
                styles.awaitingNote,
                {
                  backgroundColor: colors.dangerBg,
                  borderColor: isDark ? 'rgba(239,68,68,0.4)' : '#FECACA',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  gap: 5,
                },
              ]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <XCircle color={colors.danger} size={16} />
                <Text allowFontScaling={false} style={{ color: colors.danger, fontFamily: FONT_BOLD, fontSize: 12.5, flex: 1 }}>
                  Dispatch Cancelled — Order was not shipped from Rajkot Hub
                </Text>
              </View>
              {(cancelReasonText || cancelActor || cancelDateLabel) ? (
                <Text allowFontScaling={false} style={{ color: colors.textMedium, fontFamily: FONT_REGULAR, fontSize: 11.5, paddingLeft: 24 }}>
                  {[cancelReasonText ? `Reason: ${cancelReasonText}` : '', cancelActor ? `By ${cancelActor}` : '', cancelDateLabel]
                    .filter(Boolean)
                    .join(' • ')}
                </Text>
              ) : null}
            </View>
          ) : isDispatchedOrDelivered && mode ? (
            <>
              <ModeBadge mode={mode} />
              {mode === 'transport' && (
                <>
                  {dispatch.transportName && (
                    <View style={[styles.detailRow, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                      <Text allowFontScaling={false} style={[styles.detailLabel, { color: colors.textMuted }]}>Transport</Text>
                      <Text allowFontScaling={false} style={[styles.detailValue, { color: colors.text }]}>{dispatch.transportName}</Text>
                    </View>
                  )}
                  {lrNo && <CopyableField label="LR / Bilty No" value={lrNo} onCopy={() => handleCopyBilty(lrNo)} copied={copiedBilty} />}
                  {dispatch.vehicleNumber && (
                    <View style={[styles.detailRow, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                      <Text allowFontScaling={false} style={[styles.detailLabel, { color: colors.textMuted }]}>Vehicle</Text>
                      <Text allowFontScaling={false} style={[styles.detailValue, { color: colors.text }]}>{dispatch.vehicleNumber}</Text>
                    </View>
                  )}
                  {dispatch.driverPhone && <CallableField label="Driver" value={dispatch.driverPhone} onCall={() => handleCall(dispatch.driverPhone!)} />}
                </>
              )}
              {mode === 'courier' && (
                <>
                  {courier && (
                    <View style={[styles.detailRow, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                      <Text allowFontScaling={false} style={[styles.detailLabel, { color: colors.textMuted }]}>Courier</Text>
                      <Text allowFontScaling={false} style={[styles.detailValue, { color: colors.text }]}>{courier}</Text>
                    </View>
                  )}
                  {trackingCode && <CopyableField label="Tracking ID" value={trackingCode} onCopy={() => handleCopyTracking(trackingCode)} copied={copiedTrack} />}
                </>
              )}
              {mode === 'in_person' && (
                <>
                  {dispatch.personName && (
                    <View style={[styles.detailRow, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                      <Text allowFontScaling={false} style={[styles.detailLabel, { color: colors.textMuted }]}>Delivered By</Text>
                      <Text allowFontScaling={false} style={[styles.detailValue, { color: colors.text }]}>{dispatch.personName}</Text>
                    </View>
                  )}
                  {dispatch.contact && <CallableField label="Contact" value={dispatch.contact} onCall={() => handleCall(dispatch.contact!)} />}
                </>
              )}
              {(dispatch.dispatchDate || dispatch.dispatchedAt) && (
                <View style={[styles.detailRow, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                  <Text allowFontScaling={false} style={[styles.detailLabel, { color: colors.textMuted }]}>Dispatch Date</Text>
                  <Text allowFontScaling={false} style={[styles.detailValue, { color: colors.text }]}>
                    {dispatch.dispatchDate || dispatch.dispatchedAt?.split('T')[0] || ''}
                  </Text>
                </View>
              )}
              {eta && (
                <View
                  style={[
                    styles.detailRow,
                    {
                      backgroundColor: isDark ? 'rgba(56,189,248,0.14)' : '#EFF6FF',
                      borderColor: isDark ? 'rgba(56,189,248,0.35)' : '#BFDBFE',
                    },
                  ]}
                >
                  <Text allowFontScaling={false} style={[styles.detailLabel, { color: isDark ? '#7DD3FC' : '#1E40AF' }]}>ETA</Text>
                  <Text allowFontScaling={false} style={[styles.detailValue, { color: isDark ? '#BAE6FD' : '#1E40AF', fontFamily: FONT_BOLD }]}>{eta}</Text>
                </View>
              )}
            </>
          ) : (
            <View
              style={[
                styles.awaitingNote,
                {
                  backgroundColor: isDark ? colors.amberBg : '#FEF3C7',
                  borderColor: isDark ? 'rgba(245,158,11,0.4)' : '#FDE68A',
                },
              ]}
            >
              <Clock color={isDark ? '#FBBF24' : '#D97706'} size={16} />
              <Text allowFontScaling={false} style={{ color: isDark ? '#FDE68A' : '#92400E', fontFamily: FONT_REGULAR, fontSize: 12.5 }}>
                Awaiting dispatch assignment from Rajkot Hub
              </Text>
            </View>
          )}
        </Surface>

        {/* Itemized Bill Card */}
        <Surface elevation={1} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Package color={colors.teal} size={17} />
            <Text allowFontScaling={false} style={[styles.cardTitle, { color: colors.text }]}>
              Itemized Bill ({order.items?.length || 0} Items)
            </Text>
          </View>

          {(order.items || []).map((it, idx) => {
            const unitsCount = Number(it.totalUnits || (Number(it.boxes) || 1) * (Number(it.unitsPerBox) || 1));
            const lineSub = Number(it.itemTotal ?? Number(it.unitPrice || 0) * unitsCount);
            return (
              <View key={idx} style={[styles.itemRow, { borderBottomColor: colors.border }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.itemName, { color: colors.text }]}>{it.productName}</Text>
                  <Text allowFontScaling={false} style={[styles.itemMeta, { color: colors.textMuted }]}>
                    {it.boxes || 1} Box × {formatCurrency(it.unitPrice || 0, language)} • GST {it.gstRate ?? 12}%
                    {it.bonusUnits ? ` • +${it.bonusUnits} Free` : ''}
                  </Text>
                </View>
                <Text allowFontScaling={false} style={[styles.itemTotal, { color: colors.text }]}>
                  {formatCurrency(lineSub, language)}
                </Text>
              </View>
            );
          })}

          <View style={[styles.billSummaryBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
            <View style={styles.billRow}>
              <Text style={[styles.billKey, { color: colors.textMedium }]}>Taxable Subtotal</Text>
              <Text allowFontScaling={false} style={[styles.billVal, { color: colors.text }]}>
                {formatCurrency(subTotal, language)}
              </Text>
            </View>
            <View style={styles.billRow}>
              <Text style={[styles.billKey, { color: colors.textMuted }]}>CGST + SGST</Text>
              <Text allowFontScaling={false} style={[styles.billVal, { color: colors.text }]}>
                +{formatCurrency(gstAmount, language)}
              </Text>
            </View>
            <View style={[styles.billDivider, { backgroundColor: colors.border }]} />
            <View style={styles.billRow}>
              <Text allowFontScaling={false} style={[styles.grandKey, { color: colors.text }]}>
                Grand Total (incl. GST)
              </Text>
              <Text allowFontScaling={false} style={[styles.grandVal, { color: colors.teal }]}>
                {formatCurrency(grandTotal, language)}
              </Text>
            </View>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <CreditCard color={isCancelled ? colors.danger : colors.textMuted} size={14} />
              <Text
                allowFontScaling={false}
                style={{
                  fontFamily: FONT_SEMIBOLD,
                  fontSize: 12,
                  color: isCancelled ? (wasPaidBeforeCancel ? '#D97706' : colors.danger) : colors.textMuted,
                }}
              >
                {isCancelled
                  ? wasPaidBeforeCancel
                    ? 'Paid • Refund Review'
                    : 'Cancelled • Reversed from Ledger'
                  : `${order.paymentMethod || 'Credit'} • ${order.paymentStatus}`}
              </Text>
            </View>
            <ShieldCheck color={colors.teal} size={14} />
          </View>
        </Surface>

        {order.orderStatus === 'Booked' ? (
          <View style={styles.cancelBtnContainer}>
            <TouchableOpacity
              onPress={handleCancelOrder}
              disabled={cancelling}
              style={[styles.cancelBtn, { borderColor: colors.danger, backgroundColor: colors.dangerBg }]}
            >
              {cancelling ? (
                <ActivityIndicator color={colors.danger} />
              ) : (
                <Text allowFontScaling={false} style={{ color: colors.danger, fontFamily: FONT_BOLD, fontSize: 13.5 }}>
                  Cancel Order
                </Text>
              )}
            </TouchableOpacity>
          </View>
        ) : null}
      </ScrollView>

      {/* Sticky Bottom Action Bar (Single Full-Width Tax Invoice Button) */}
      <View
        style={[
          styles.stickyActionBar,
          {
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
            paddingBottom: getTabDockBottomMargin(insets.bottom),
          },
        ]}
      >
        <AnimatedButton
          onPress={openInvoiceModal}
          disabled={pdfLoading}
          containerStyle={{ flex: 1 }}
          style={[styles.stickyBtnPrimary, { backgroundColor: colors.btnPrimary }]}
        >
          {pdfLoading ? <ActivityIndicator color="#FFFFFF" size="small" /> : <FileText color="#FFFFFF" size={16} />}
          <Text
            allowFontScaling={false}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.8}
            style={styles.stickyBtnText}
          >
            View &amp; Export Tax Invoice
          </Text>
        </AnimatedButton>
      </View>

      {/* Clean Full-Screen Invoice Modal (Single Header + Single Bottom Export Bar) */}
      <Modal
        visible={invoiceModalVisible && Boolean(invoiceHtml)}
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setInvoiceModalVisible(false)}
      >
        <View style={{ flex: 1, backgroundColor: colors.surface }}>
          {/* Top Modal Header (Navy #07223B) */}
          <View style={[styles.invoiceModalHeader, { paddingTop: Math.max(insets.top, 12) + 8, overflow: 'hidden' }]}>
            <NavyWaveHeader compact />
            <Text allowFontScaling={false} numberOfLines={1} style={styles.invoiceModalTitle}>
              Tax Invoice • #{order.orderNumber}
            </Text>
            <TouchableOpacity
              onPress={() => setInvoiceModalVisible(false)}
              activeOpacity={0.8}
              style={styles.invoiceModalCloseBtn}
            >
              <X color="#FFFFFF" size={20} />
            </TouchableOpacity>
          </View>

          {/* WebView for Printable Invoice HTML (intentionally white printable sheet) */}
          <WebView
            originWhitelist={['*']}
            source={{ html: invoiceHtml }}
            style={styles.invoiceWebView}
            scalesPageToFit={true}
            allowFileAccess={true}
            mixedContentMode="always"
            javaScriptEnabled={true}
            domStorageEnabled={true}
          />

          {/* Bottom Export Bar (4 Equal-Width Actions) */}
          <View
            style={[
              styles.invoiceExportBar,
              {
                backgroundColor: colors.surface,
                borderTopColor: colors.border,
                paddingBottom: Math.max(insets.bottom, 12) + 8,
              },
            ]}
          >
            <TouchableOpacity
              onPress={handleDownloadPdf}
              disabled={pdfLoading}
              activeOpacity={0.85}
              style={[styles.invoiceModalActionBtn, { backgroundColor: colors.btnPrimary }]}
            >
              <Download color="#FFFFFF" size={16} />
              <Text allowFontScaling={false} numberOfLines={1} style={[styles.invoiceActionText, { color: '#FFFFFF' }]}>
                PDF
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleDownloadCsv}
              activeOpacity={0.85}
              style={[styles.invoiceModalActionBtn, { backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border }]}
            >
              <FileText color={colors.text} size={16} />
              <Text allowFontScaling={false} numberOfLines={1} style={[styles.invoiceActionText, { color: colors.text }]}>
                CSV
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handlePrint}
              activeOpacity={0.85}
              style={[styles.invoiceModalActionBtn, { backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border }]}
            >
              <ExternalLink color={colors.text} size={16} />
              <Text allowFontScaling={false} numberOfLines={1} style={[styles.invoiceActionText, { color: colors.text }]}>
                Print
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleShare}
              activeOpacity={0.85}
              style={[styles.invoiceModalActionBtn, { backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border }]}
            >
              <Share2 color={colors.text} size={16} />
              <Text allowFontScaling={false} numberOfLines={1} style={[styles.invoiceActionText, { color: colors.text }]}>
                Share
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Mandatory Reason Order Cancellation Modal */}
      <Modal
        visible={cancelModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!cancelling) setCancelModalVisible(false);
        }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{
            flex: 1,
            backgroundColor: 'rgba(7,34,59,0.58)',
            justifyContent: 'center',
            padding: 20,
          }}
        >
          <View
            style={{
              backgroundColor: colors.card,
              borderRadius: 18,
              borderWidth: 1,
              borderColor: colors.border,
              padding: 18,
              gap: 12,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <Text allowFontScaling={false} style={{ color: colors.text, fontFamily: FONT_BOLD, fontSize: 16 }}>
                Cancel Order #{order.orderNumber}
              </Text>
              <TouchableOpacity
                disabled={cancelling}
                onPress={() => setCancelModalVisible(false)}
                style={{ padding: 4 }}
              >
                <X color={colors.textMuted} size={18} />
              </TouchableOpacity>
            </View>
            <Text allowFontScaling={false} style={{ color: colors.textMuted, fontFamily: FONT_REGULAR, fontSize: 12.5, lineHeight: 18 }}>
              Please tell us why you are cancelling this booked order. Unpaid ledger balance and box stock will be reversed automatically.
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {['Ordered by mistake', 'Quantity change', 'Delayed dispatch', 'Price query'].map((preset) => (
                <TouchableOpacity
                  key={preset}
                  onPress={() => {
                    triggerLightHaptic();
                    setCancelReason(preset);
                  }}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 5,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: cancelReason === preset ? colors.danger : colors.border,
                    backgroundColor: cancelReason === preset ? colors.dangerBg : colors.surfaceAlt,
                  }}
                >
                  <Text
                    allowFontScaling={false}
                    style={{
                      fontFamily: FONT_SEMIBOLD,
                      fontSize: 11,
                      color: cancelReason === preset ? colors.danger : colors.textMedium,
                    }}
                  >
                    {preset}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              value={cancelReason}
              onChangeText={setCancelReason}
              placeholder="Enter mandatory cancellation reason..."
              placeholderTextColor={colors.textMuted}
              multiline
              maxLength={300}
              style={{
                minHeight: 84,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: cancelReason.trim() ? colors.border : isDark ? 'rgba(248,113,113,0.4)' : '#FECACA',
                backgroundColor: colors.surfaceAlt,
                color: colors.text,
                fontFamily: FONT_REGULAR,
                fontSize: 13,
                padding: 12,
                textAlignVertical: 'top',
              }}
            />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 2 }}>
              <TouchableOpacity
                disabled={cancelling}
                onPress={() => setCancelModalVisible(false)}
                style={{
                  flex: 1,
                  height: 44,
                  borderRadius: 11,
                  borderWidth: 1,
                  borderColor: colors.border,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text allowFontScaling={false} style={{ color: colors.text, fontFamily: FONT_BOLD, fontSize: 13 }}>
                  Keep Order
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                disabled={!cancelReason.trim() || cancelling}
                onPress={handleConfirmCancelOrder}
                style={{
                  flex: 1,
                  height: 44,
                  borderRadius: 11,
                  backgroundColor: !cancelReason.trim() || cancelling ? colors.border : colors.danger,
                  opacity: !cancelReason.trim() || cancelling ? 0.65 : 1,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text allowFontScaling={false} style={{ color: '#FFFFFF', fontFamily: FONT_BOLD, fontSize: 13 }}>
                  {cancelling ? 'Cancelling...' : 'Confirm Cancel'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {snackMsg ? (
        <Animated.View
          entering={FadeInUp.duration(220)}
          exiting={FadeOutDown.duration(180)}
          style={[styles.toastPill, { bottom: Math.max(insets.bottom + 80, 94) }]}
        >
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <CheckCircle2 color="#FFFFFF" size={16} />
            <Text allowFontScaling={false} style={styles.toastText} numberOfLines={1}>
              {snackMsg}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => {
              setSnackMsg('');
              router.push('/(tabs)/cart');
            }}
            style={styles.toastBtn}
          >
            <Text allowFontScaling={false} style={styles.toastBtnText}>
              Cart →
            </Text>
          </TouchableOpacity>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  retryBtn: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10 },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingBottom: 12 },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitle: { color: '#FFFFFF', fontFamily: FONT_BOLD, fontSize: 16 },
  topSub: { color: '#99F6E4', fontFamily: FONT_REGULAR, fontSize: 11.5 },
  body: { padding: 14, paddingBottom: 100, gap: 14 },
  card: { borderRadius: 14, borderWidth: 1, padding: 14, gap: 10 },
  cardTitle: { fontFamily: FONT_BOLD, fontSize: 14.5 },
  livePill: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999 },
  cancelBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12, borderRadius: 10 },
  timeline: { marginTop: 6 },
  stageRow: { flexDirection: 'row', gap: 12 },
  stageIndicatorCol: { alignItems: 'center', width: 30 },
  dotStageWrap: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  pulseHalo: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderRadius: 12,
  },
  stageDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageLine: { width: 2.5, flex: 1, minHeight: 24, marginVertical: 2 },
  stageTitle: { fontSize: 13.5, includeFontPadding: false },
  stageSub: { fontFamily: FONT_REGULAR, fontSize: 11, marginTop: 2 },
  modeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    alignSelf: 'flex-start',
    marginBottom: 8,
  },
  modeBadgeText: { fontFamily: FONT_BOLD, fontSize: 11, includeFontPadding: false },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    gap: 8,
  },
  detailLabel: { fontFamily: FONT_SEMIBOLD, fontSize: 11.5 },
  detailValue: { fontFamily: FONT_BOLD, fontSize: 12.5 },
  copyableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    gap: 8,
  },
  copyableLabel: { fontFamily: FONT_SEMIBOLD, fontSize: 11.5 },
  copyableValue: { fontFamily: FONT_BOLD, fontSize: 12.5 },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  callBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  awaitingNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  itemName: { fontFamily: FONT_BOLD, fontSize: 13 },
  itemMeta: { fontFamily: FONT_REGULAR, fontSize: 11, marginTop: 2 },
  itemTotal: { fontFamily: FONT_BOLD, fontSize: 13.5 },
  billSummaryBox: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
    gap: 6,
  },
  billRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  billKey: { fontFamily: FONT_REGULAR, fontSize: 12.5 },
  billVal: { fontFamily: FONT_BOLD, fontSize: 12.5 },
  billDivider: { height: 1, marginVertical: 4 },
  grandKey: { fontFamily: FONT_BOLD, fontSize: 14 },
  grandVal: { fontFamily: FONT_BOLD, fontSize: 17 },
  stickyActionBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
    flexDirection: 'row',
    gap: 12,
    borderTopWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 8,
  },
  stickyBtnPrimary: {
    width: '100%',
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 14,
    borderRadius: 14,
  },
  stickyBtnSecondary: {
    flex: 1,
    height: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  stickyBtnText: { color: '#FFFFFF', fontFamily: FONT_BOLD, fontSize: 13.5, includeFontPadding: false },
  stickyBtnTextSecondary: { fontFamily: FONT_BOLD, fontSize: 13.5, includeFontPadding: false },
  cancelBtnContainer: { paddingTop: 2, paddingBottom: 6 },
  cancelBtn: {
    paddingVertical: 13,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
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
  invoiceModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: '#07223B',
  },
  invoiceModalTitle: {
    flex: 1,
    color: '#FFFFFF',
    fontFamily: FONT_BOLD,
    fontSize: 15.5,
  },
  invoiceModalCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  invoiceExportBar: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 14,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  invoiceModalActionBtn: {
    flex: 1,
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderRadius: 12,
    paddingHorizontal: 8,
  },
  invoiceActionText: {
    fontFamily: FONT_BOLD,
    fontSize: 12,
    includeFontPadding: false,
  },
  invoiceWebView: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
});