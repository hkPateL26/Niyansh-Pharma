import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Linking,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as WebBrowser from 'expo-web-browser';
import { Image } from 'expo-image';
import { Modal, Portal, Surface } from 'react-native-paper';
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
} from '@gorhom/bottom-sheet';
import {
  ArrowLeft,
  ShieldCheck,
  Lock,
  Mail,
  LogOut,
  CheckCircle2,
  XCircle,
  Send,
  Eye,
  Truck,
  Package,
  CreditCard,
  Building2,
  MessageCircle,
  Ban,
  RefreshCw,
} from 'lucide-react-native';
import { apiClient } from '../../src/api/client';
import { useTheme } from '../../src/context/ThemeContext';
import { formatCurrency, formatDate } from '../../src/shared/formatters';
import { AnimatedButton } from '../../src/components/AnimatedPrimitives';
import { triggerLightHaptic, triggerSelectionHaptic, triggerSuccessHaptic } from '../../src/utils/haptics';
import { triggerLocalAlert } from '../../src/utils/notifications';

const ADMIN_TOKEN_KEY = 'niyansh_admin_token';
const ADMIN_USER_KEY = 'niyansh_admin_user';

const FONT_REGULAR = 'PlusJakartaSans_400Regular';
const FONT_SEMIBOLD = 'PlusJakartaSans_600SemiBold';
const FONT_BOLD = 'PlusJakartaSans_700Bold';

type AdminTab = 'kyc' | 'orders' | 'payments';
type KycFilter = 'pending' | 'approved' | 'rejected';
type OrderStatusFilter = 'Booked' | 'Confirmed' | 'Dispatched' | 'Delivered';
type DispatchMode = 'in_person' | 'courier' | 'transport';

interface AdminUser {
  _id: string;
  name: string;
  email: string;
  role: 'admin' | 'superadmin' | string;
  permissions?: Record<string, boolean>;
}

interface ChemistItem {
  _id: string;
  name: string;
  companyName?: string;
  email: string;
  phone?: string;
  gstin?: string;
  pan?: string;
  drugLicense?: string;
  drugLicense1?: string;
  drugLicense2?: string;
  panDoc?: string;
  gstinDoc?: string;
  drugLicense1Doc?: string;
  drugLicense2Doc?: string;
  status?: string;
  isApproved?: boolean;
  rejectionReason?: string;
}

interface AdminOrderItem {
  _id: string;
  orderNumber: string;
  trackingId?: string;
  shopName?: string;
  retailerMobile?: string;
  totalAmount?: number;
  orderStatus: string;
  paymentStatus?: string;
  paymentMethod?: string;
  createdAt?: string;
  items?: Array<unknown>;
  dispatchDetails?: {
    mode?: DispatchMode;
    dispatchDate?: string;
    courierName?: string;
    courierTrackingId?: string;
    transportName?: string;
    biltyNo?: string;
    personName?: string;
    contact?: string;
  };
}

interface PendingPaymentItem {
  _id?: string;
  paymentId: string;
  retailerMobile: string;
  shopName?: string;
  amount: number;
  method?: string;
  transactionRef?: string;
  bankName?: string;
  status?: string;
  proofUrl?: string;
  date?: string;
  isBillingHold?: boolean;
}

export default function AdminConsoleScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { colors } = useTheme();

  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);
  const [booting, setBooting] = useState(true);

  // Login State
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState('');

  // Console State
  const [activeTab, setActiveTab] = useState<AdminTab>('kyc');
  const [kycFilter, setKycFilter] = useState<KycFilter>('pending');
  const [orderFilter, setOrderFilter] = useState<OrderStatusFilter>('Booked');

  const [chemists, setChemists] = useState<ChemistItem[]>([]);
  const [orders, setOrders] = useState<AdminOrderItem[]>([]);
  const [pendingPayments, setPendingPayments] = useState<PendingPaymentItem[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [actionBusyId, setActionBusyId] = useState('');

  // Preview & Reject Modals
  const [docPreview, setDocPreview] = useState<{ title: string; url: string } | null>(null);
  const [rejectTarget, setRejectTarget] = useState<{ type: 'kyc' | 'payment'; item: ChemistItem | PendingPaymentItem } | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Dispatch BottomSheet
  const dispatchSheetRef = useRef<BottomSheetModal>(null);
  const dispatchSnap = useMemo(() => ['74%'], []);
  const [dispatchOrder, setDispatchOrder] = useState<AdminOrderItem | null>(null);
  const [dispatchMode, setDispatchMode] = useState<DispatchMode>('courier');
  const [dispatchDate, setDispatchDate] = useState(new Date().toISOString().slice(0, 10));
  const [courierName, setCourierName] = useState('');
  const [courierTrackingId, setCourierTrackingId] = useState('');
  const [transportName, setTransportName] = useState('');
  const [biltyNo, setBiltyNo] = useState('');
  const [personName, setPersonName] = useState('');
  const [contact, setContact] = useState('');

  const isSuperAdmin = adminUser?.role === 'superadmin';
  const hasPerm = (key: string) => isSuperAdmin || Boolean(adminUser?.permissions?.[key]);

  const authHeaders = useCallback(
    (tok?: string | null) => ({
      Authorization: `Bearer ${tok || adminToken}`,
    }),
    [adminToken]
  );

  // Hydrate separate admin session
  useEffect(() => {
    (async () => {
      try {
        const [tok, usrRaw] = await Promise.all([
          SecureStore.getItemAsync(ADMIN_TOKEN_KEY).catch(() => null),
          AsyncStorage.getItem(ADMIN_USER_KEY).catch(() => null),
        ]);
        if (tok && usrRaw) {
          setAdminToken(tok);
          setAdminUser(JSON.parse(usrRaw) as AdminUser);
        }
      } finally {
        setBooting(false);
      }
    })();
  }, []);

  const fetchTabData = useCallback(
    async (tab: AdminTab, tok?: string | null) => {
      const tokenToUse = tok || adminToken;
      if (!tokenToUse) return;
      setLoadingData(true);
      try {
        if (tab === 'kyc') {
          const res = await apiClient.get('/users/chemists', { headers: authHeaders(tokenToUse) });
          setChemists((res.data?.chemists || res.data?.users || []) as ChemistItem[]);
        } else if (tab === 'orders') {
          const res = await apiClient.get('/orders', { headers: authHeaders(tokenToUse) });
          setOrders((res.data?.orders || res.data?.data || []) as AdminOrderItem[]);
        } else if (tab === 'payments') {
          const res = await apiClient.get('/ledger/pending-payments', { headers: authHeaders(tokenToUse) });
          setPendingPayments((res.data?.items || res.data?.pendingPayments || []) as PendingPaymentItem[]);
        }
      } catch (err: unknown) {
        const e = err as { response?: { status?: number; data?: { message?: string } } };
        if (e?.response?.status === 401 || e?.response?.status === 403) {
          Alert.alert('Access / Session', e?.response?.data?.message || 'Admin session expired or lacks permission.');
        }
      } finally {
        setLoadingData(false);
      }
    },
    [adminToken, authHeaders]
  );

  useEffect(() => {
    if (adminToken) {
      fetchTabData(activeTab, adminToken);
    }
  }, [adminToken, activeTab, fetchTabData]);

  const handleAdminLogin = async () => {
    setLoginError('');
    if (!loginEmail.trim() || !loginPassword) {
      setLoginError('Admin email and password are required.');
      return;
    }
    setLoginLoading(true);
    try {
      const res = await apiClient.post('/users/login', {
        email: loginEmail.trim(),
        password: loginPassword,
        portal: 'admin',
      });
      const data = res.data as AdminUser & { token?: string };
      if (!data?.token || (data.role !== 'admin' && data.role !== 'superadmin')) {
        setLoginError('This account does not have Admin Console privileges.');
        return;
      }
      triggerSuccessHaptic();
      setAdminToken(data.token);
      setAdminUser(data);
      await Promise.all([
        SecureStore.setItemAsync(ADMIN_TOKEN_KEY, data.token),
        AsyncStorage.setItem(ADMIN_USER_KEY, JSON.stringify(data)),
      ]);
      setLoginPassword('');
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } }; message?: string };
      setLoginError(e?.response?.data?.message || e?.message || 'Admin login failed.');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleAdminLogout = async () => {
    triggerLightHaptic();
    setAdminToken(null);
    setAdminUser(null);
    await Promise.allSettled([
      SecureStore.deleteItemAsync(ADMIN_TOKEN_KEY),
      AsyncStorage.removeItem(ADMIN_USER_KEY),
    ]);
  };

  // --- KYC ACTIONS ---
  const handleApproveChemist = async (chem: ChemistItem) => {
    triggerLightHaptic();
    setActionBusyId(chem._id);
    try {
      const res = await apiClient.post(
        `/users/chemists/${chem._id}/approve`,
        {},
        { headers: authHeaders() }
      );
      triggerSuccessHaptic();
      triggerLocalAlert('Chemist Approved', `${chem.companyName || chem.name} is now active.`);
      Alert.alert('Approved', res.data?.message || 'Chemist approved and activation email sent.');
      fetchTabData('kyc');
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      Alert.alert('Error', e?.response?.data?.message || 'Failed to approve chemist.');
    } finally {
      setActionBusyId('');
    }
  };

  const handleResendCredentials = async (chem: ChemistItem) => {
    triggerLightHaptic();
    setActionBusyId(chem._id);
    try {
      const res = await apiClient.post(
        `/users/chemists/${chem._id}/resend-credentials`,
        { email: chem.email },
        { headers: authHeaders() }
      );
      triggerSuccessHaptic();
      Alert.alert('Sent', res.data?.message || 'Credentials email resent.');
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      Alert.alert('Error', e?.response?.data?.message || 'Failed to resend credentials.');
    } finally {
      setActionBusyId('');
    }
  };

  const handleOpenDoc = async (title: string, url?: string) => {
    if (!url) {
      Alert.alert('No Document', `${title} was not uploaded.`);
      return;
    }
    triggerLightHaptic();
    if (url.startsWith('data:application/pdf') || url.toLowerCase().endsWith('.pdf')) {
      await WebBrowser.openBrowserAsync(url).catch(() => Linking.openURL(url));
      return;
    }
    setDocPreview({ title, url });
  };

  // --- ORDER & DISPATCH ACTIONS ---
  const handleConfirmOrder = async (ord: AdminOrderItem) => {
    triggerLightHaptic();
    setActionBusyId(ord._id);
    try {
      await apiClient.put(
        `/orders/${ord._id}/status`,
        { orderStatus: 'Confirmed' },
        { headers: authHeaders() }
      );
      triggerSuccessHaptic();
      fetchTabData('orders');
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      Alert.alert('Error', e?.response?.data?.message || 'Could not confirm order.');
    } finally {
      setActionBusyId('');
    }
  };

  const openDispatchSheet = (ord: AdminOrderItem) => {
    triggerLightHaptic();
    setDispatchOrder(ord);
    const dd = ord.dispatchDetails || {};
    setDispatchMode(dd.mode || 'courier');
    setDispatchDate(dd.dispatchDate || new Date().toISOString().slice(0, 10));
    setCourierName(dd.courierName || '');
    setCourierTrackingId(dd.courierTrackingId || ord.trackingId || '');
    setTransportName(dd.transportName || '');
    setBiltyNo(dd.biltyNo || '');
    setPersonName(dd.personName || '');
    setContact(dd.contact || '');
    dispatchSheetRef.current?.present();
  };

  const handleGenerateTracking = async () => {
    if (!dispatchOrder) return;
    triggerLightHaptic();
    try {
      const res = await apiClient.post(
        `/orders/${dispatchOrder._id}/generate-tracking`,
        {},
        { headers: authHeaders() }
      );
      if (res.data?.trackingId) {
        triggerSuccessHaptic();
        setCourierTrackingId(res.data.trackingId);
      }
    } catch {
      Alert.alert('Error', 'Could not generate tracking ID.');
    }
  };

  const handleSaveDispatch = async () => {
    if (!dispatchOrder) return;
    setActionBusyId(dispatchOrder._id);
    try {
      await apiClient.put(
        `/orders/${dispatchOrder._id}/status`,
        {
          orderStatus: 'Dispatched',
          dispatchDetails: {
            mode: dispatchMode,
            dispatchDate,
            ...(dispatchMode === 'courier' ? { courierName, courierTrackingId } : {}),
            ...(dispatchMode === 'transport' ? { transportName, biltyNo } : {}),
            ...(dispatchMode === 'in_person' ? { personName, contact } : {}),
          },
        },
        { headers: authHeaders() }
      );
      triggerSuccessHaptic();
      dispatchSheetRef.current?.dismiss();
      fetchTabData('orders');
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      Alert.alert('Dispatch Error', e?.response?.data?.message || 'Failed to mark Dispatched.');
    } finally {
      setActionBusyId('');
    }
  };

  const handleSendWhatsApp = async (ord: AdminOrderItem) => {
    triggerLightHaptic();
    setActionBusyId(ord._id);
    try {
      const res = await apiClient.post(
        `/orders/${ord._id}/send-whatsapp`,
        {},
        { headers: authHeaders() }
      );
      if (res.data?.whatsappUrl) {
        await Linking.openURL(res.data.whatsappUrl);
      } else {
        Alert.alert('WhatsApp Sent', 'WhatsApp update dispatched.');
      }
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      Alert.alert('WhatsApp Error', e?.response?.data?.message || 'Could not send WhatsApp update.');
    } finally {
      setActionBusyId('');
    }
  };

  // --- PAYMENT VERIFICATION ACTIONS ---
  const handleVerifyPayment = async (
    item: PendingPaymentItem,
    action: 'clear' | 'bounce' | 'reject',
    reason = ''
  ) => {
    triggerLightHaptic();
    setActionBusyId(item.paymentId);
    try {
      await apiClient.put(
        `/ledger/${item.retailerMobile}/payments/${item.paymentId}/verify`,
        { action, ...(reason ? { rejectionReason: reason } : {}) },
        { headers: authHeaders() }
      );
      triggerSuccessHaptic();
      if (action === 'clear') {
        triggerLocalAlert('Payment Cleared', `₹${item.amount} cleared for ${item.shopName || item.retailerMobile}.`);
      }
      fetchTabData('payments');
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      Alert.alert('Verification Error', e?.response?.data?.message || 'Action failed.');
    } finally {
      setActionBusyId('');
    }
  };

  const handleToggleHold = async (item: PendingPaymentItem) => {
    triggerLightHaptic();
    const nextHold = !item.isBillingHold;
    try {
      await apiClient.put(
        `/ledger/${item.retailerMobile}/hold`,
        { isBillingHold: nextHold, holdReason: nextHold ? 'Hold enabled via Mobile Admin' : '' },
        { headers: authHeaders() }
      );
      triggerSuccessHaptic();
      Alert.alert('Billing Hold Updated', nextHold ? 'Account placed on Billing Hold.' : 'Billing Hold released.');
      fetchTabData('payments');
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } } };
      Alert.alert('Error', e?.response?.data?.message || 'Could not update billing hold.');
    }
  };

  const handleConfirmRejectModal = async () => {
    if (!rejectTarget) return;
    if (rejectTarget.type === 'kyc') {
      const chem = rejectTarget.item as ChemistItem;
      setActionBusyId(chem._id);
      try {
        await apiClient.post(
          `/users/chemists/${chem._id}/reject`,
          { reason: rejectReason.trim() || 'KYC verification failed' },
          { headers: authHeaders() }
        );
        triggerSuccessHaptic();
        setRejectTarget(null);
        fetchTabData('kyc');
      } catch (err: unknown) {
        const e = err as { response?: { data?: { message?: string } } };
        Alert.alert('Error', e?.response?.data?.message || 'Reject failed.');
      } finally {
        setActionBusyId('');
      }
    } else {
      const pay = rejectTarget.item as PendingPaymentItem;
      setRejectTarget(null);
      await handleVerifyPayment(pay, 'reject', rejectReason.trim() || 'UTR not matched in bank statement');
    }
  };

  const renderBackdrop = useCallback(
    (props: React.ComponentProps<typeof BottomSheetBackdrop>) => (
      <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} opacity={0.45} />
    ),
    []
  );

  if (booting) {
    return (
      <View style={[styles.centerScreen, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.teal} />
      </View>
    );
  }

  // --- SEPARATE ADMIN LOGIN SCREEN ---
  if (!adminToken || !adminUser) {
    return (
      <KeyboardAvoidingView
        style={[styles.screen, { backgroundColor: colors.background }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={[styles.topBar, { backgroundColor: colors.primaryNavy, paddingTop: insets.top + 10 }]}>
          <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
            <ArrowLeft color="#FFFFFF" size={20} />
          </TouchableOpacity>
          <Text allowFontScaling={false} style={styles.topTitle}>
            Admin Console Login
          </Text>
          <View style={{ width: 38 }} />
        </View>

        <ScrollView contentContainerStyle={styles.loginWrap} keyboardShouldPersistTaps="handled">
          <Surface elevation={1} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={{ alignItems: 'center', gap: 8 }}>
              <View style={[styles.shieldBox, { backgroundColor: colors.badgeTealBg }]}>
                <ShieldCheck color={colors.teal} size={28} />
              </View>
              <Text allowFontScaling={false} style={[styles.loginTitle, { color: colors.text }]}>
                Niyansh Admin Portal
              </Text>
              <Text style={[styles.loginSub, { color: colors.textMuted }]}>
                Separate Admin / SuperAdmin session (does not affect Chemist login)
              </Text>
            </View>

            {loginError ? (
              <View style={[styles.errorBanner, { backgroundColor: colors.dangerBg }]}>
                <Text style={{ color: colors.danger, fontFamily: FONT_SEMIBOLD, fontSize: 12 }}>{loginError}</Text>
              </View>
            ) : null}

            <View style={[styles.inputWrap, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
              <Mail color={colors.textMuted} size={17} />
              <TextInput
                value={loginEmail}
                onChangeText={setLoginEmail}
                placeholder="Admin Email or Username"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
                keyboardType="email-address"
                style={[styles.input, { color: colors.text }]}
              />
            </View>

            <View style={[styles.inputWrap, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
              <Lock color={colors.textMuted} size={17} />
              <TextInput
                value={loginPassword}
                onChangeText={setLoginPassword}
                placeholder="Admin Password"
                placeholderTextColor={colors.textMuted}
                secureTextEntry
                style={[styles.input, { color: colors.text }]}
              />
            </View>

            <AnimatedButton
              disabled={loginLoading}
              onPress={handleAdminLogin}
              style={[styles.primaryBtn, { backgroundColor: colors.teal }]}
            >
              {loginLoading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text allowFontScaling={false} style={styles.primaryBtnText}>
                  Sign In to Admin Console
                </Text>
              )}
            </AnimatedButton>
          </Surface>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  const filteredChemists = chemists.filter((c) => {
    const st = c.status || (c.isApproved ? 'approved' : 'pending');
    return st === kycFilter;
  });

  const filteredOrders = orders.filter((o) => o.orderStatus === orderFilter);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      {/* Admin Header + 3 Tabs */}
      <View style={[styles.adminHeader, { backgroundColor: colors.primaryNavy, paddingTop: insets.top + 10 }]}>
        <View style={styles.headerRow}>
          <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
            <ArrowLeft color="#FFFFFF" size={19} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text allowFontScaling={false} style={styles.topTitle}>
              Admin Console
            </Text>
            <Text allowFontScaling={false} style={styles.topSub} numberOfLines={1}>
              {adminUser.name} • {isSuperAdmin ? 'SuperAdmin' : 'Staff Admin'}
            </Text>
          </View>
          <TouchableOpacity onPress={() => fetchTabData(activeTab)} style={styles.iconBtn}>
            <RefreshCw color="#2dd4bf" size={17} />
          </TouchableOpacity>
          <TouchableOpacity onPress={handleAdminLogout} style={styles.iconBtn}>
            <LogOut color="#FCA5A5" size={17} />
          </TouchableOpacity>
        </View>

        <View style={styles.segBar}>
          {(
            [
              { key: 'kyc', label: 'KYC', Icon: Building2 },
              { key: 'orders', label: 'Orders', Icon: Package },
              { key: 'payments', label: 'Payments', Icon: CreditCard },
            ] as const
          ).map(({ key, label, Icon }) => {
            const active = activeTab === key;
            return (
              <TouchableOpacity
                key={key}
                onPress={() => {
                  triggerSelectionHaptic();
                  setActiveTab(key);
                }}
                style={[styles.segBtn, active && { backgroundColor: '#0F766E' }]}
              >
                <Icon color={active ? '#FFFFFF' : '#94A3B8'} size={14} />
                <Text allowFontScaling={false} style={[styles.segText, { color: active ? '#FFFFFF' : '#CBD5E1' }]}>
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* TAB 1: KYC APPROVALS */}
      {activeTab === 'kyc' ? (
        <View style={{ flex: 1 }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll} contentContainerStyle={styles.filterRow}>
            {(['pending', 'approved', 'rejected'] as const).map((f) => {
              const active = kycFilter === f;
              return (
                <TouchableOpacity
                  key={f}
                  onPress={() => {
                    triggerSelectionHaptic();
                    setKycFilter(f);
                  }}
                  style={[styles.filterChip, { backgroundColor: active ? colors.teal : colors.card, borderColor: active ? colors.teal : colors.border }]}
                >
                  <Text allowFontScaling={false} style={[styles.filterChipText, { color: active ? '#FFFFFF' : colors.text }]}>
                    {f.charAt(0).toUpperCase() + f.slice(1)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <ScrollView
            contentContainerStyle={styles.scrollBody}
            refreshControl={<RefreshControl refreshing={loadingData} onRefresh={() => fetchTabData('kyc')} tintColor={colors.teal} />}
          >
            {filteredChemists.length === 0 ? (
              <Surface elevation={1} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, alignItems: 'center' }]}>
                <Text style={{ color: colors.textMuted, fontFamily: FONT_REGULAR }}>No {kycFilter} chemists.</Text>
              </Surface>
            ) : (
              filteredChemists.map((chem) => (
                <Surface key={chem._id} elevation={1} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <View>
                    <Text style={[styles.itemTitle, { color: colors.text }]}>{chem.companyName || chem.name}</Text>
                    <Text style={[styles.itemSub, { color: colors.textMuted }]}>
                      {chem.name} • {chem.phone} • {chem.email}
                    </Text>
                    <Text style={[styles.itemMeta, { color: colors.textMedium }]}>
                      PAN: {chem.pan || 'N/A'} | GSTIN: {chem.gstin || 'N/A'}
                    </Text>
                    <Text style={[styles.itemMeta, { color: colors.textMedium }]}>
                      DL1: {chem.drugLicense1 || chem.drugLicense || 'N/A'} | DL2: {chem.drugLicense2 || 'N/A'}
                    </Text>
                  </View>

                  {/* KYC Document Preview Chips */}
                  <View style={styles.docChipRow}>
                    {(
                      [
                        { label: 'PAN', url: chem.panDoc },
                        { label: 'Form 20', url: chem.drugLicense1Doc },
                        { label: 'Form 21', url: chem.drugLicense2Doc },
                        { label: 'GSTIN', url: chem.gstinDoc },
                      ] as const
                    ).map((d) => (
                      <TouchableOpacity
                        key={d.label}
                        onPress={() => handleOpenDoc(d.label, d.url)}
                        style={[styles.docChip, { backgroundColor: d.url ? colors.badgeTealBg : colors.surfaceAlt, borderColor: d.url ? colors.teal : colors.border }]}
                      >
                        <Eye color={d.url ? colors.teal : colors.textMuted} size={12} />
                        <Text allowFontScaling={false} style={[styles.docChipText, { color: d.url ? colors.teal : colors.textMuted }]}>
                          {d.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <View style={styles.actionRow}>
                    {kycFilter !== 'approved' ? (
                      <TouchableOpacity
                        disabled={actionBusyId === chem._id}
                        onPress={() => handleApproveChemist(chem)}
                        style={[styles.actBtn, { backgroundColor: colors.success }]}
                      >
                        <CheckCircle2 color="#FFFFFF" size={14} />
                        <Text allowFontScaling={false} style={styles.actBtnText}>Approve</Text>
                      </TouchableOpacity>
                    ) : null}

                    {kycFilter !== 'rejected' ? (
                      <TouchableOpacity
                        disabled={actionBusyId === chem._id}
                        onPress={() => {
                          setRejectReason('Drug License or PAN document scan is unclear.');
                          setRejectTarget({ type: 'kyc', item: chem });
                        }}
                        style={[styles.actBtn, { backgroundColor: colors.danger }]}
                      >
                        <XCircle color="#FFFFFF" size={14} />
                        <Text allowFontScaling={false} style={styles.actBtnText}>Reject</Text>
                      </TouchableOpacity>
                    ) : null}

                    {kycFilter === 'approved' ? (
                      <TouchableOpacity
                        disabled={actionBusyId === chem._id}
                        onPress={() => handleResendCredentials(chem)}
                        style={[styles.actBtn, { backgroundColor: colors.primaryNavy }]}
                      >
                        <Send color="#2dd4bf" size={13} />
                        <Text allowFontScaling={false} style={styles.actBtnText}>Resend Email</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </Surface>
              ))
            )}
          </ScrollView>
        </View>
      ) : null}

      {/* TAB 2: ORDERS & DISPATCH */}
      {activeTab === 'orders' ? (
        <View style={{ flex: 1 }}>
          {!hasPerm('canManageOrders') ? (
            <View style={styles.centerScreen}>
              <Text style={{ color: colors.danger, fontFamily: FONT_BOLD }}>Requires canManageOrders permission</Text>
            </View>
          ) : (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll} contentContainerStyle={styles.filterRow}>
                {(['Booked', 'Confirmed', 'Dispatched', 'Delivered'] as const).map((f) => {
                  const active = orderFilter === f;
                  return (
                    <TouchableOpacity
                      key={f}
                      onPress={() => {
                        triggerSelectionHaptic();
                        setOrderFilter(f);
                      }}
                      style={[styles.filterChip, { backgroundColor: active ? colors.teal : colors.card, borderColor: active ? colors.teal : colors.border }]}
                    >
                      <Text allowFontScaling={false} style={[styles.filterChipText, { color: active ? '#FFFFFF' : colors.text }]}>
                        {f}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <ScrollView
                contentContainerStyle={styles.scrollBody}
                refreshControl={<RefreshControl refreshing={loadingData} onRefresh={() => fetchTabData('orders')} tintColor={colors.teal} />}
              >
                {filteredOrders.length === 0 ? (
                  <Surface elevation={1} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, alignItems: 'center' }]}>
                    <Text style={{ color: colors.textMuted, fontFamily: FONT_REGULAR }}>No {orderFilter} orders.</Text>
                  </Surface>
                ) : (
                  filteredOrders.map((ord) => (
                    <Surface key={ord._id} elevation={1} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                      <View style={styles.rowBetween}>
                        <Text allowFontScaling={false} style={[styles.itemTitle, { color: colors.text }]}>
                          #{ord.orderNumber}
                        </Text>
                        <Text allowFontScaling={false} style={[styles.itemTitle, { color: colors.teal }]}>
                          {formatCurrency(ord.totalAmount || 0, 'en')}
                        </Text>
                      </View>
                      <Text style={[styles.itemSub, { color: colors.textMuted }]}>
                        {ord.shopName} • {ord.retailerMobile} • {formatDate(ord.createdAt, 'en')}
                      </Text>
                      <Text style={[styles.itemMeta, { color: colors.textMedium }]}>
                        Pay: {ord.paymentMethod} ({ord.paymentStatus})
                      </Text>

                      <View style={styles.actionRow}>
                        {ord.orderStatus === 'Booked' ? (
                          <TouchableOpacity
                            disabled={actionBusyId === ord._id}
                            onPress={() => handleConfirmOrder(ord)}
                            style={[styles.actBtn, { backgroundColor: colors.success }]}
                          >
                            <CheckCircle2 color="#FFFFFF" size={14} />
                            <Text allowFontScaling={false} style={styles.actBtnText}>Confirm</Text>
                          </TouchableOpacity>
                        ) : null}

                        {ord.orderStatus === 'Confirmed' || ord.orderStatus === 'Dispatched' ? (
                          <TouchableOpacity
                            onPress={() => openDispatchSheet(ord)}
                            style={[styles.actBtn, { backgroundColor: colors.teal }]}
                          >
                            <Truck color="#FFFFFF" size={14} />
                            <Text allowFontScaling={false} style={styles.actBtnText}>Dispatch</Text>
                          </TouchableOpacity>
                        ) : null}

                        <TouchableOpacity
                          disabled={actionBusyId === ord._id}
                          onPress={() => handleSendWhatsApp(ord)}
                          style={[styles.actBtn, { backgroundColor: '#059669' }]}
                        >
                          <MessageCircle color="#FFFFFF" size={14} />
                          <Text allowFontScaling={false} style={styles.actBtnText}>WhatsApp</Text>
                        </TouchableOpacity>
                      </View>
                    </Surface>
                  ))
                )}
              </ScrollView>
            </>
          )}
        </View>
      ) : null}

      {/* TAB 3: PAYMENT VERIFICATION */}
      {activeTab === 'payments' ? (
        <View style={{ flex: 1 }}>
          {!hasPerm('canManageLedgers') ? (
            <View style={styles.centerScreen}>
              <Text style={{ color: colors.danger, fontFamily: FONT_BOLD }}>Requires canManageLedgers permission</Text>
            </View>
          ) : (
            <ScrollView
              contentContainerStyle={styles.scrollBody}
              refreshControl={<RefreshControl refreshing={loadingData} onRefresh={() => fetchTabData('payments')} tintColor={colors.teal} />}
            >
              {pendingPayments.length === 0 ? (
                <Surface elevation={1} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, alignItems: 'center' }]}>
                  <Text style={{ color: colors.textMuted, fontFamily: FONT_REGULAR }}>No pending payment proofs.</Text>
                </Surface>
              ) : (
                pendingPayments.map((p) => (
                  <Surface key={p.paymentId} elevation={1} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <View style={styles.rowBetween}>
                      <Text style={[styles.itemTitle, { color: colors.text }]}>{p.shopName || p.retailerMobile}</Text>
                      <Text allowFontScaling={false} style={[styles.itemTitle, { color: colors.teal }]}>
                        {formatCurrency(p.amount || 0, 'en')}
                      </Text>
                    </View>
                    <Text style={[styles.itemSub, { color: colors.textMuted }]}>
                      {p.method || 'UPI'} • Ref: {p.transactionRef || 'N/A'} • {p.retailerMobile}
                    </Text>

                    <View style={styles.actionRow}>
                      {p.proofUrl ? (
                        <TouchableOpacity
                          onPress={() => handleOpenDoc('Payment Proof', p.proofUrl)}
                          style={[styles.actBtn, { backgroundColor: colors.primaryNavy }]}
                        >
                          <Eye color="#2dd4bf" size={14} />
                          <Text allowFontScaling={false} style={styles.actBtnText}>Proof</Text>
                        </TouchableOpacity>
                      ) : null}

                      <TouchableOpacity
                        disabled={actionBusyId === p.paymentId}
                        onPress={() => handleVerifyPayment(p, 'clear')}
                        style={[styles.actBtn, { backgroundColor: colors.success }]}
                      >
                        <CheckCircle2 color="#FFFFFF" size={14} />
                        <Text allowFontScaling={false} style={styles.actBtnText}>Clear</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        disabled={actionBusyId === p.paymentId}
                        onPress={() => handleVerifyPayment(p, 'bounce', 'Cheque dishonoured / bounced')}
                        style={[styles.actBtn, { backgroundColor: colors.amber }]}
                      >
                        <Text allowFontScaling={false} style={styles.actBtnText}>Bounce</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        disabled={actionBusyId === p.paymentId}
                        onPress={() => {
                          setRejectReason('UTR not matched in bank statement');
                          setRejectTarget({ type: 'payment', item: p });
                        }}
                        style={[styles.actBtn, { backgroundColor: colors.danger }]}
                      >
                        <XCircle color="#FFFFFF" size={14} />
                        <Text allowFontScaling={false} style={styles.actBtnText}>Reject</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        onPress={() => handleToggleHold(p)}
                        style={[styles.actBtn, { backgroundColor: colors.surfaceAlt, borderWidth: 1, borderColor: colors.border }]}
                      >
                        <Ban color={colors.danger} size={13} />
                        <Text allowFontScaling={false} style={[styles.actBtnText, { color: colors.text }]}>Hold</Text>
                      </TouchableOpacity>
                    </View>
                  </Surface>
                ))
              )}
            </ScrollView>
          )}
        </View>
      ) : null}

      {/* Dispatch Bottom Sheet */}
      <BottomSheetModal
        ref={dispatchSheetRef}
        index={0}
        snapPoints={dispatchSnap}
        backdropComponent={renderBackdrop}
        backgroundStyle={{ backgroundColor: colors.surface }}
        handleIndicatorStyle={{ backgroundColor: colors.border }}
      >
        <BottomSheetScrollView contentContainerStyle={styles.sheetBody} keyboardShouldPersistTaps="handled">
          <Text allowFontScaling={false} style={[styles.sheetTitle, { color: colors.text }]}>
            Dispatch Order #{dispatchOrder?.orderNumber}
          </Text>

          <View style={styles.modeRow}>
            {(['courier', 'transport', 'in_person'] as const).map((m) => {
              const active = dispatchMode === m;
              return (
                <TouchableOpacity
                  key={m}
                  onPress={() => setDispatchMode(m)}
                  style={[styles.modeChip, { backgroundColor: active ? colors.badgeTealBg : colors.surfaceAlt, borderColor: active ? colors.teal : colors.border }]}
                >
                  <Text allowFontScaling={false} style={[styles.modeChipText, { color: active ? colors.teal : colors.text }]}>
                    {m === 'in_person' ? 'In Person' : m.charAt(0).toUpperCase() + m.slice(1)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <TextInput
            value={dispatchDate}
            onChangeText={setDispatchDate}
            placeholder="Dispatch Date (YYYY-MM-DD)"
            placeholderTextColor={colors.textMuted}
            style={[styles.sheetInput, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }]}
          />

          {dispatchMode === 'courier' ? (
            <>
              <TextInput
                value={courierName}
                onChangeText={setCourierName}
                placeholder="Courier Name (e.g. Shree Maruti / BlueDart) *"
                placeholderTextColor={colors.textMuted}
                style={[styles.sheetInput, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }]}
              />
              <View style={styles.rowGap}>
                <TextInput
                  value={courierTrackingId}
                  onChangeText={setCourierTrackingId}
                  placeholder="Tracking ID *"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.sheetInput, { flex: 1, backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }]}
                />
                <TouchableOpacity onPress={handleGenerateTracking} style={[styles.genBtn, { backgroundColor: colors.primaryNavy }]}>
                  <Text allowFontScaling={false} style={styles.genBtnText}>Generate</Text>
                </TouchableOpacity>
              </View>
            </>
          ) : null}

          {dispatchMode === 'transport' ? (
            <>
              <TextInput
                value={transportName}
                onChangeText={setTransportName}
                placeholder="Transport / Travels Name *"
                placeholderTextColor={colors.textMuted}
                style={[styles.sheetInput, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }]}
              />
              <TextInput
                value={biltyNo}
                onChangeText={setBiltyNo}
                placeholder="LR / Bilty Number *"
                placeholderTextColor={colors.textMuted}
                style={[styles.sheetInput, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }]}
              />
            </>
          ) : null}

          {dispatchMode === 'in_person' ? (
            <>
              <TextInput
                value={personName}
                onChangeText={setPersonName}
                placeholder="Receiver / Delivery Person Name *"
                placeholderTextColor={colors.textMuted}
                style={[styles.sheetInput, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }]}
              />
              <TextInput
                value={contact}
                onChangeText={setContact}
                placeholder="Contact Number *"
                keyboardType="phone-pad"
                placeholderTextColor={colors.textMuted}
                style={[styles.sheetInput, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }]}
              />
            </>
          ) : null}

          <TouchableOpacity
            onPress={handleSaveDispatch}
            style={[styles.primaryBtn, { backgroundColor: colors.teal }]}
          >
            <Text allowFontScaling={false} style={styles.primaryBtnText}>
              Save & Mark Dispatched
            </Text>
          </TouchableOpacity>
        </BottomSheetScrollView>
      </BottomSheetModal>

      {/* Modals: Document Preview & Rejection Reason */}
      <Portal>
        <Modal
          visible={Boolean(docPreview)}
          onDismiss={() => setDocPreview(null)}
          contentContainerStyle={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Text allowFontScaling={false} style={[styles.sheetTitle, { color: colors.text }]}>
            {docPreview?.title}
          </Text>
          {docPreview?.url ? (
            <Image source={{ uri: docPreview.url }} style={{ width: '100%', height: 320, borderRadius: 10 }} contentFit="contain" />
          ) : null}
          <TouchableOpacity onPress={() => setDocPreview(null)} style={[styles.primaryBtn, { backgroundColor: colors.teal }]}>
            <Text allowFontScaling={false} style={styles.primaryBtnText}>Close Preview</Text>
          </TouchableOpacity>
        </Modal>

        <Modal
          visible={Boolean(rejectTarget)}
          onDismiss={() => setRejectTarget(null)}
          contentContainerStyle={[styles.modalCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Text allowFontScaling={false} style={[styles.sheetTitle, { color: colors.text }]}>
            Rejection Reason
          </Text>
          <TextInput
            value={rejectReason}
            onChangeText={setRejectReason}
            multiline
            placeholder="Enter reason..."
            placeholderTextColor={colors.textMuted}
            style={[styles.sheetInput, { minHeight: 72, backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }]}
          />
          <View style={styles.rowGap}>
            <TouchableOpacity onPress={() => setRejectTarget(null)} style={[styles.cancelBtn, { borderColor: colors.border }]}>
              <Text allowFontScaling={false} style={{ color: colors.text, fontFamily: FONT_BOLD }}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={handleConfirmRejectModal} style={[styles.primaryBtn, { flex: 1, backgroundColor: colors.danger }]}>
              <Text allowFontScaling={false} style={styles.primaryBtnText}>Confirm Reject</Text>
            </TouchableOpacity>
          </View>
        </Modal>
      </Portal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  centerScreen: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingBottom: 12 },
  adminHeader: { paddingHorizontal: 14, paddingBottom: 12, borderBottomLeftRadius: 18, borderBottomRightRadius: 18, gap: 10 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' },
  topTitle: { color: '#FFFFFF', fontFamily: FONT_BOLD, fontSize: 16 },
  topSub: { color: '#99F6E4', fontFamily: FONT_REGULAR, fontSize: 11 },
  loginWrap: { padding: 16, justifyContent: 'center', flexGrow: 1 },
  shieldBox: { width: 58, height: 58, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  loginTitle: { fontFamily: FONT_BOLD, fontSize: 18 },
  loginSub: { fontFamily: FONT_REGULAR, fontSize: 12, textAlign: 'center' },
  card: { borderRadius: 14, borderWidth: 1, padding: 14, gap: 10 },
  errorBanner: { padding: 10, borderRadius: 10 },
  inputWrap: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, borderWidth: 1 },
  input: { flex: 1, fontFamily: FONT_REGULAR, fontSize: 13 },
  primaryBtn: { paddingVertical: 13, paddingHorizontal: 16, borderRadius: 12, alignItems: 'center' },
  primaryBtnText: { color: '#FFFFFF', fontFamily: FONT_BOLD, fontSize: 13.5, includeFontPadding: false },
  segBar: { flexDirection: 'row', backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 12, padding: 4, gap: 4 },
  segBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 9, borderRadius: 9 },
  segText: { fontFamily: FONT_BOLD, fontSize: 12, includeFontPadding: false },
  filterScroll: { maxHeight: 50 },
  filterRow: { paddingHorizontal: 14, paddingVertical: 10, gap: 8, alignItems: 'center' },
  filterChip: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  filterChipText: { fontFamily: FONT_SEMIBOLD, fontSize: 12, includeFontPadding: false },
  scrollBody: { padding: 14, paddingBottom: 28, gap: 12 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  itemTitle: { fontFamily: FONT_BOLD, fontSize: 14.5 },
  itemSub: { fontFamily: FONT_REGULAR, fontSize: 11.5, marginTop: 2 },
  itemMeta: { fontFamily: FONT_SEMIBOLD, fontSize: 11.5, marginTop: 2 },
  docChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  docChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 7, borderWidth: 1 },
  docChipText: { fontFamily: FONT_BOLD, fontSize: 10.5, includeFontPadding: false },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
  actBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 9 },
  actBtnText: { color: '#FFFFFF', fontFamily: FONT_BOLD, fontSize: 11.5, includeFontPadding: false },
  sheetBody: { padding: 20, paddingBottom: 36, gap: 12 },
  sheetTitle: { fontFamily: FONT_BOLD, fontSize: 16 },
  modeRow: { flexDirection: 'row', gap: 8 },
  modeChip: { flex: 1, paddingVertical: 9, borderRadius: 9, borderWidth: 1, alignItems: 'center' },
  modeChipText: { fontFamily: FONT_BOLD, fontSize: 12, includeFontPadding: false },
  sheetInput: { borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 10, fontFamily: FONT_REGULAR, fontSize: 13 },
  rowGap: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  genBtn: { paddingHorizontal: 14, paddingVertical: 11, borderRadius: 10 },
  genBtnText: { color: '#2dd4bf', fontFamily: FONT_BOLD, fontSize: 12, includeFontPadding: false },
  modalCard: { marginHorizontal: 18, padding: 18, borderRadius: 16, borderWidth: 1, gap: 12 },
  cancelBtn: { paddingHorizontal: 16, paddingVertical: 12, borderRadius: 10, borderWidth: 1 },
});
