import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  Linking,
} from 'react-native';
import Animated, {
  FadeIn,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import { useFocusEffect, useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Surface } from 'react-native-paper';
import {
  ArrowLeft,
  MapPin,
  Truck,
  CreditCard,
  CheckCircle2,
  ExternalLink,
  ShieldCheck,
  Bookmark,
  Edit2,
  Trash2,
  AlertTriangle,
  AlertCircle,
  Building2,
  Plus,
  Minus,
  Gift,
  ChevronDown,
  ChevronUp,
  Lock,
  Check,
  UserCheck,
  Map as MapIcon,
} from 'lucide-react-native';
import { apiClient } from '../src/api/client';
import { useTheme } from '../src/context/ThemeContext';
import { useLanguage } from '../src/context/LanguageContext';
import { useAuth } from '../src/context/AuthContext';
import { useLoading } from '../src/context/LoadingContext';
import { useCartStore } from '../src/store/useCartStore';
import { computeCartSummary } from '../src/shared/cartPricing';
import { getStockBoxCount } from '../src/shared/pricing';
import { formatCurrency } from '../src/shared/formatters';
import { computeCreditStatus } from '../src/utils/creditStatus';
import { AnimatedButton } from '../src/components/AnimatedPrimitives';
import { SkeletonBox } from '../src/components/Skeleton';
import { FieldError } from '../src/components/FieldError';
import { NavyWaveHeader, useSafeHeaderTop } from '../src/components/NavyWaveHeader';
import {
  CheckoutPaymentReceipt,
  PaymentGatewayModal,
} from '../src/components/PaymentGatewayModal';
import { MapPinModal, MapPinResult } from '../src/components/MapPinModal';
import {
  triggerLightHaptic,
  triggerSelectionHaptic,
  triggerSuccessHaptic,
  triggerWarningHaptic,
} from '../src/utils/haptics';

const FONT_REGULAR = 'PlusJakartaSans_400Regular';
const FONT_SEMIBOLD = 'PlusJakartaSans_600SemiBold';
const FONT_BOLD = 'PlusJakartaSans_700Bold';

interface LocationPin {
  lat: number;
  lng: number;
  mapUrl: string;
}

interface SavedAddress {
  id: string;
  shopName: string;
  deliveryAddress: string;
  city: string;
  pincode: string;
  locationPin: LocationPin | null;
  savedAt: string;
}

interface LedgerInfo {
  creditLimit?: number;
  outstandingBalance?: number;
  isBillingHold?: boolean;
  holdReason?: string;
}

const DISPATCH_OPTIONS = [
  {
    id: 'Cold-Chain Wholesale Dispatch',
    title: 'Cold-Chain / Transport Route Dispatch',
    eta: '24–48 Hrs (2°C–8°C & ambient pharma transport)',
    badge: 'Recommended',
  },
  {
    id: 'Express Courier Dispatch',
    title: 'Express Courier / Same-Day Dispatch',
    eta: 'Same-Day Rajkot / 24–48 Hrs across Gujarat',
    badge: 'Fastest',
  },
  {
    id: 'Rajkot Hub Self-Pickup',
    title: 'Rajkot Central Hub Self-Pickup',
    eta: 'Ready in ~2 Hours from University Rd Hub',
    badge: 'Self-Pickup',
  },
];

type PaymentOptionType = 'credit' | 'online' | 'cod';
type CheckoutFieldErrorKey =
  | 'shopName'
  | 'retailerMobile'
  | 'deliveryAddress'
  | 'city'
  | 'pincode'
  | 'terms'
  | 'credit';

export default function CheckoutScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const { language, t } = useLanguage();
  const { user, refreshUserProfile } = useAuth();
  const headerTop = useSafeHeaderTop(10);
  const { showLoader, hideLoader } = useLoading();

  const items = useCartStore((s) => s.items);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const removeFromCart = useCartStore((s) => s.removeFromCart);
  const clearCart = useCartStore((s) => s.clearCart);

  const summary = useMemo(() => computeCartSummary(items, user), [items, user]);

  // Chemist Details (Compact Verified Card)
  const [chemistExpanded, setChemistExpanded] = useState(false);
  const [shopName, setShopName] = useState('');
  const [contactName, setContactName] = useState('');
  const [retailerMobile, setRetailerMobile] = useState('');
  const [retailerEmail, setRetailerEmail] = useState('');
  const [gstin, setGstin] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [drugLicense, setDrugLicense] = useState('');

  // Delivery Address & Map Pin State
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [city, setCity] = useState('Rajkot');
  const [pincode, setPincode] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [gpsPin, setGpsPin] = useState<LocationPin | null>(null);
  const [mapModalOpen, setMapModalOpen] = useState(false);
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [addressSavedToast, setAddressSavedToast] = useState('');

  // Dispatch & Terms State (UNSELECTED false by default)
  const [deliveryMethod, setDeliveryMethod] = useState(DISPATCH_OPTIONS[0].id);
  const [dispatchTermsAccepted, setDispatchTermsAccepted] = useState(false);

  // Payment & Ledger State
  const [paymentOption, setPaymentOption] = useState<PaymentOptionType>('credit');
  const [ledgerInfo, setLedgerInfo] = useState<LedgerInfo | null>(null);
  const [loadingLedger, setLoadingLedger] = useState(false);
  const [gatewayModalOpen, setGatewayModalOpen] = useState(false);

  // Order Review Expandable State
  const [reviewExpanded, setReviewExpanded] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Auto-Scroll + Shake Error Tracking
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const sectionY = useRef<{ chemist: number; address: number; terms: number; payment: number }>({
    chemist: 0,
    address: 0,
    terms: 0,
    payment: 0,
  });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<CheckoutFieldErrorKey, string>>>({});
  const clearFieldError = useCallback((key: CheckoutFieldErrorKey) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const chemistShake = useSharedValue(0);
  const addressShake = useSharedValue(0);
  const termsShake = useSharedValue(0);
  const paymentShake = useSharedValue(0);

  const chemistShakeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: chemistShake.value }],
  }));

  const addressShakeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: addressShake.value }],
  }));
  const termsShakeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: termsShake.value }],
  }));
  const paymentShakeStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: paymentShake.value }],
  }));

  const triggerShake = (sv: typeof addressShake) => {
    sv.value = withSequence(
      withTiming(-8, { duration: 55 }),
      withTiming(8, { duration: 55 }),
      withTiming(-6, { duration: 55 }),
      withTiming(6, { duration: 55 }),
      withSpring(0, { damping: 14, stiffness: 280 })
    );
  };

  // Hydrate Chemist Details + AsyncStorage Draft + Saved Addresses
  useEffect(() => {
    let active = true;
    (async () => {
      let savedDraft: Partial<
        SavedAddress & {
          mobile?: string;
          contactName?: string;
          email?: string;
          gstin?: string;
          panNumber?: string;
          drugLicense?: string;
        }
      > = {};
      try {
        const rawDraft = await AsyncStorage.getItem('niyansh_checkout_address');
        if (rawDraft) savedDraft = JSON.parse(rawDraft) || {};
      } catch {}

      if (!active) return;

      const mob = (savedDraft.mobile || user?.phone || '').replace(/\D/g, '').slice(-10);
      setShopName(savedDraft.shopName || user?.companyName || user?.shopName || user?.name || '');
      setContactName(savedDraft.contactName || user?.name || '');
      setRetailerMobile(mob);
      setRetailerEmail(savedDraft.email || user?.email || '');
      setGstin((savedDraft.gstin || user?.gstin || '').toUpperCase());
      setPanNumber((savedDraft.panNumber || user?.pan || '').toUpperCase());

      const dlCombined = [user?.drugLicense1 || user?.drugLicense, user?.drugLicense2]
        .filter(Boolean)
        .join(' / ');
      setDrugLicense((savedDraft.drugLicense || dlCombined || '').toUpperCase());
      setDeliveryAddress(savedDraft.deliveryAddress || user?.address || '');
      setCity(savedDraft.city || user?.city || 'Rajkot');
      setPincode(savedDraft.pincode || user?.pincode || '');
      if (savedDraft.locationPin?.lat && savedDraft.locationPin?.lng) {
        setGpsPin(savedDraft.locationPin);
      }

      try {
        const listRaw = await AsyncStorage.getItem(`niyansh_saved_addresses_${mob || 'guest'}`);
        const list = listRaw ? JSON.parse(listRaw) : [];
        if (active && Array.isArray(list)) setSavedAddresses(list);
      } catch {}
    })();

    return () => {
      active = false;
    };
  }, [user]);

  // Fetch Live Credit Line & Billing Hold from /api/ledger/:mobile
  useEffect(() => {
    const cleanMob = (retailerMobile || user?.phone || '').replace(/\D/g, '').slice(-10);
    if (cleanMob.length !== 10) return;

    let active = true;
    setLoadingLedger(true);
    apiClient
      .get(`/ledger/${cleanMob}`, {
        params: { shopName: shopName || user?.companyName || 'Chemist Store' },
        headers: { 'x-silent-request': 'true' },
      })
      .then((res) => {
        if (active && res.data?.success && res.data?.ledger) {
          setLedgerInfo(res.data.ledger);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingLedger(false);
      });

    return () => {
      active = false;
    };
  }, [retailerMobile, shopName, user]);

  useFocusEffect(
    useCallback(() => {
      if (user?._id) {
        void refreshUserProfile();
      }
    }, [user?._id, refreshUserProfile])
  );

  // Freight charge removed per Swiggy/Zomato checkout spec (deliveryCharge = 0)
  const deliveryCharge = 0;
  const finalOrderTotal = Math.round(summary.grandTotal * 100) / 100;

  const checkoutCredit = useMemo(
    () => computeCreditStatus(user, ledgerInfo),
    [user, ledgerInfo]
  );
  const creditLimit = checkoutCredit.creditLimit;
  const availableCredit = checkoutCredit.availableCredit;
  const exceedsCredit = creditLimit > 0 && finalOrderTotal > availableCredit;
  const isBillingHold = checkoutCredit.mode === 'HOLD_OR_OVERDUE';
  const isPrepaidOnly = checkoutCredit.mode === 'PREPAID' || checkoutCredit.mode === 'PREPAID_WITH_DUES';
  const creditDisabledReason = isPrepaidOnly
    ? 'Prepaid Only — Pay via UPI / COD'
    : isBillingHold
      ? `Overdue Hold: Clear ${formatCurrency(checkoutCredit.overdueAmount || checkoutCredit.outstanding, language)}`
      : checkoutCredit.mode === 'LIMIT_REACHED'
        ? 'Credit Limit Reached (100% Used)'
        : exceedsCredit
          ? `Order exceeds available credit (${formatCurrency(availableCredit, language)})`
          : '';
  const canSelectCredit = checkoutCredit.mode === 'ACTIVE' && !exceedsCredit;

  useEffect(() => {
    if (!canSelectCredit && paymentOption === 'credit') {
      setPaymentOption('online');
    }
  }, [canSelectCredit, paymentOption]);

  const persistCheckoutDraft = async () => {
    try {
      await AsyncStorage.setItem(
        'niyansh_checkout_address',
        JSON.stringify({
          shopName: shopName.trim(),
          contactName: contactName.trim(),
          mobile: retailerMobile.replace(/\D/g, '').slice(-10),
          email: retailerEmail.trim().toLowerCase(),
          gstin: gstin.trim().toUpperCase(),
          panNumber: panNumber.trim().toUpperCase(),
          drugLicense: drugLicense.trim().toUpperCase(),
          deliveryAddress: deliveryAddress.trim(),
          city: city.trim(),
          pincode: pincode.replace(/\D/g, '').slice(0, 6),
          locationPin: gpsPin || null,
        })
      );
    } catch {}
  };

  const handleMapConfirm = (res: MapPinResult) => {
    setMapModalOpen(false);
    setGpsPin({ lat: res.lat, lng: res.lng, mapUrl: res.mapUrl });
    if (res.formattedAddress) setDeliveryAddress(res.formattedAddress);
    if (res.city) setCity(res.city);
    if (res.pincode) setPincode(res.pincode);
    setFieldErrors((prev) => ({
      ...prev,
      deliveryAddress: res.formattedAddress ? undefined : prev.deliveryAddress,
      city: res.city ? undefined : prev.city,
      pincode: res.pincode ? undefined : prev.pincode,
    }));
  };

  const handleSaveAddress = async () => {
    triggerLightHaptic();
    const addrErrs: Partial<Record<CheckoutFieldErrorKey, string>> = {};
    if (!deliveryAddress.trim()) {
      addrErrs.deliveryAddress = 'Please enter your delivery address before saving.';
    }
    if (!city.trim()) {
      addrErrs.city = 'City is required.';
    }
    if (addrErrs.deliveryAddress || addrErrs.city) {
      triggerWarningHaptic();
      setFieldErrors((prev) => ({ ...prev, ...addrErrs }));
      triggerShake(addressShake);
      scrollRef.current?.scrollTo({ y: Math.max(0, sectionY.current.address - 12), animated: true });
      return;
    }
    const cleanMob = retailerMobile.replace(/\D/g, '').slice(-10) || 'guest';
    const key = `niyansh_saved_addresses_${cleanMob}`;
    const entry: SavedAddress = {
      id: editingAddressId || `addr_${Date.now()}`,
      shopName: shopName.trim(),
      deliveryAddress: deliveryAddress.trim(),
      city: city.trim(),
      pincode: pincode.replace(/\D/g, '').slice(0, 6),
      locationPin: gpsPin || null,
      savedAt: new Date().toISOString(),
    };
    const next = editingAddressId
      ? savedAddresses.map((a) => (a.id === editingAddressId ? entry : a))
      : [
          entry,
          ...savedAddresses.filter(
            (a) => !(a.deliveryAddress === entry.deliveryAddress && a.pincode === entry.pincode)
          ),
        ].slice(0, 6);

    setSavedAddresses(next);
    setEditingAddressId(null);
    try {
      await AsyncStorage.setItem(key, JSON.stringify(next));
      await persistCheckoutDraft();
    } catch {}
    triggerSuccessHaptic();
    setAddressSavedToast(editingAddressId ? 'Saved address updated!' : 'Delivery address & pin saved!');
    setTimeout(() => setAddressSavedToast(''), 2400);
  };

  const handleSelectSavedAddress = (addr: SavedAddress) => {
    triggerSelectionHaptic();
    if (addr.shopName) setShopName(addr.shopName);
    setDeliveryAddress(addr.deliveryAddress);
    setCity(addr.city);
    setPincode(addr.pincode);
    setGpsPin(addr.locationPin || null);
    setEditingAddressId(null);
    setFieldErrors((prev) => ({
      ...prev,
      shopName: addr.shopName ? undefined : prev.shopName,
      deliveryAddress: undefined,
      city: undefined,
      pincode: undefined,
    }));
  };

  const handleDeleteSavedAddress = async (id: string) => {
    triggerLightHaptic();
    const cleanMob = retailerMobile.replace(/\D/g, '').slice(-10) || 'guest';
    const next = savedAddresses.filter((a) => a.id !== id);
    setSavedAddresses(next);
    if (editingAddressId === id) setEditingAddressId(null);
    try {
      await AsyncStorage.setItem(`niyansh_saved_addresses_${cleanMob}`, JSON.stringify(next));
    } catch {}
  };

  const validateForm = () => {
    const nextErrors: Partial<Record<CheckoutFieldErrorKey, string>> = {};
    const cleanMob = retailerMobile.replace(/\D/g, '').slice(-10);

    if (!shopName.trim()) {
      nextErrors.shopName = 'Medical Store / Shop Name is required.';
    }
    if (cleanMob.length !== 10) {
      nextErrors.retailerMobile = 'Enter a valid 10-digit mobile number.';
    }
    if (deliveryMethod !== 'Rajkot Hub Self-Pickup' && !deliveryAddress.trim()) {
      nextErrors.deliveryAddress = 'Please enter or pin your shop delivery address.';
    }
    if (deliveryMethod !== 'Rajkot Hub Self-Pickup' && pincode.replace(/\D/g, '').length !== 6) {
      nextErrors.pincode = 'Please enter a valid 6-digit delivery pincode.';
    }
    if (!dispatchTermsAccepted) {
      nextErrors.terms = 'Please accept the Dispatch Terms & Conditions before placing your order.';
    }
    if (paymentOption === 'credit' && !canSelectCredit) {
      nextErrors.credit =
        creditDisabledReason || 'Credit line is not available. Please pay via UPI / NEFT.';
    }

    if (items.length === 0) {
      triggerWarningHaptic();
      Toast.show({
        type: 'error',
        text1: 'Cart is empty',
        text2: 'Add wholesale medicines before placing an order.',
        visibilityTime: 2500,
      });
      return false;
    }

    const outOfStockLines = summary.lineItems.filter((it) => {
      const cap = getStockBoxCount(it.productObj);
      return it.productObj?.inStock === false || (cap !== null && cap <= 0);
    });
    if (outOfStockLines.length > 0) {
      triggerWarningHaptic();
      Toast.show({
        type: 'error',
        text1: 'Out of stock item in cart',
        text2: `Remove ${outOfStockLines.map((it) => it.productName).slice(0, 2).join(', ')} before placing your order.`,
        visibilityTime: 3500,
      });
      return false;
    }

    const overStockLine = summary.lineItems.find((it) => {
      const cap = getStockBoxCount(it.productObj);
      return cap !== null && it.boxes > cap;
    });
    if (overStockLine) {
      triggerWarningHaptic();
      const cap = getStockBoxCount(overStockLine.productObj) ?? 0;
      Toast.show({
        type: 'error',
        text1: 'Stock limit exceeded',
        text2: `Only ${cap} box${cap === 1 ? '' : 'es'} in stock for ${overStockLine.productName}.`,
        visibilityTime: 3500,
      });
      return false;
    }

    if (summary.moqWarnings.length > 0) {
      triggerWarningHaptic();
      const first = summary.moqWarnings[0];
      Toast.show({
        type: 'error',
        text1: 'Below minimum order qty',
        text2: `Minimum order quantity for ${first.name || 'item'} is ${first.required} box${first.required === 1 ? '' : 'es'}.`,
        visibilityTime: 3500,
      });
      return false;
    }

    const unpricedLines = summary.lineItems.filter((it) => !(Number(it.unitPrice) > 0));
    if (unpricedLines.length > 0 || !(Number(summary.grandTotal) > 0)) {
      triggerWarningHaptic();
      const names = unpricedLines.map((it) => it.productName).slice(0, 3).join(', ');
      Toast.show({
        type: 'error',
        text1: 'Price unavailable in cart',
        text2: names
          ? `Remove or refresh ${names} before placing your order.`
          : 'Order total must be greater than ₹0.00.',
        visibilityTime: 3500,
      });
      return false;
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      triggerWarningHaptic();
      if (nextErrors.shopName || nextErrors.retailerMobile) {
        setChemistExpanded(true);
        scrollRef.current?.scrollTo({ y: Math.max(0, sectionY.current.chemist - 14), animated: true });
        triggerShake(chemistShake);
      } else if (nextErrors.deliveryAddress || nextErrors.pincode) {
        scrollRef.current?.scrollTo({ y: Math.max(0, sectionY.current.address - 14), animated: true });
        triggerShake(addressShake);
      } else if (nextErrors.terms) {
        scrollRef.current?.scrollTo({ y: Math.max(0, sectionY.current.terms - 14), animated: true });
        triggerShake(termsShake);
      } else if (nextErrors.credit) {
        scrollRef.current?.scrollTo({ y: Math.max(0, sectionY.current.payment - 14), animated: true });
        triggerShake(paymentShake);
      }
      return false;
    }

    setFieldErrors({});
    return true;
  };

  const submitOrderToServer = async ({
    paymentStatus,
    paymentMethod,
    paymentRef = '',
    paidAmount = 0,
    paymentProof,
  }: {
    paymentStatus: string;
    paymentMethod: string;
    paymentRef?: string;
    paidAmount?: number;
    paymentProof?: {
      paymentId: string;
      bankName: string;
      ifscCode: string;
      proofUrl: string;
      submittedAmount: number;
    };
  }) => {
    const outOfStockLines = summary.lineItems.filter((it) => {
      const cap = getStockBoxCount(it.productObj);
      return it.productObj?.inStock === false || (cap !== null && cap <= 0);
    });
    if (outOfStockLines.length > 0) {
      triggerWarningHaptic();
      Toast.show({
        type: 'error',
        text1: 'Out of stock item in cart',
        text2: `Remove ${outOfStockLines.map((it) => it.productName).slice(0, 2).join(', ')} before placing your order.`,
        visibilityTime: 3500,
      });
      return;
    }

    const overStockLine = summary.lineItems.find((it) => {
      const cap = getStockBoxCount(it.productObj);
      return cap !== null && it.boxes > cap;
    });
    if (overStockLine) {
      triggerWarningHaptic();
      const cap = getStockBoxCount(overStockLine.productObj) ?? 0;
      Toast.show({
        type: 'error',
        text1: 'Stock limit exceeded',
        text2: `Only ${cap} box${cap === 1 ? '' : 'es'} in stock for ${overStockLine.productName}.`,
        visibilityTime: 3500,
      });
      return;
    }

    if (summary.moqWarnings.length > 0) {
      triggerWarningHaptic();
      const first = summary.moqWarnings[0];
      Toast.show({
        type: 'error',
        text1: 'Below minimum order qty',
        text2: `Minimum order quantity for ${first.name || 'item'} is ${first.required} box${first.required === 1 ? '' : 'es'}.`,
        visibilityTime: 3500,
      });
      return;
    }

    const unpricedLines = summary.lineItems.filter((it) => !(Number(it.unitPrice) > 0));
    if (unpricedLines.length > 0 || !(Number(summary.grandTotal) > 0)) {
      triggerWarningHaptic();
      Toast.show({
        type: 'error',
        text1: 'Cannot submit ₹0 order',
        text2: 'One or more items have missing wholesale pricing. Please refresh your cart.',
        visibilityTime: 3500,
      });
      return;
    }

    const cleanMob = retailerMobile.replace(/\D/g, '').slice(-10);
    const pinNote = gpsPin?.mapUrl ? ` | Map Pin: ${gpsPin.mapUrl}` : '';

    const payload = {
      shopName: shopName.trim(),
      retailerMobile: cleanMob,
      retailerEmail: retailerEmail.trim().toLowerCase(),
      gstin: gstin.trim().toUpperCase(),
      drugLicense: drugLicense.trim().toUpperCase(),
      deliveryAddress: deliveryAddress.trim(),
      city: city.trim(),
      pincode: pincode.replace(/\D/g, '').slice(0, 6),
      deliveryMethod,
      deliveryCharge,
      paymentMethod,
      paymentRef,
      paidAmount,
      ...(paymentProof ? { paymentProof } : {}),
      orderNotes: `${orderNotes.trim()}${pinNote}`.trim(),
      paymentStatus,
      orderStatus: 'Booked',
      discountAmount: 0,
      items: summary.lineItems.map((it) => ({
        product: it.product,
        sku: it.sku || undefined,
        productName: it.productName,
        company: it.company,
        form: it.form,
        packing: it.packing,
        composition: it.composition,
        hsnCode: it.hsnCode,
        scheme: it.scheme,
        bonusUnits: it.bonusUnits,
        boxes: it.boxes,
        unitsPerBox: it.unitsPerBox || 1,
        totalUnits: it.totalUnits || it.boxes,
        unitPrice: it.unitPrice,
        gstRate: it.gstRate,
        itemTotal: it.lineSubtotal,
      })),
    };

    setSubmitting(true);
    showLoader('Placing wholesale order', 'Locking live stock & generating invoice');
    try {
      await persistCheckoutDraft();
      const res = await apiClient.post('/orders', payload);
      const created = res.data?.order;
      if (!created) throw new Error('Order creation failed');
      triggerSuccessHaptic();
      setGatewayModalOpen(false);
      clearCart();
      const orderNum = created.orderNumber || created._id;
      router.replace(`/order-confirmation/${encodeURIComponent(orderNum)}`);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string } }; message?: string };
      Toast.show({
        type: 'error',
        text1: 'Order could not be placed',
        text2: e?.response?.data?.message || e?.message || 'Unable to place wholesale order.',
        visibilityTime: 3500,
      });
    } finally {
      hideLoader();
      setSubmitting(false);
    }
  };

  const handlePlaceOrderPress = () => {
    if (!validateForm()) return;

    if (paymentOption === 'online') {
      triggerLightHaptic();
      setGatewayModalOpen(true);
      return;
    }

    const methodLabel =
      paymentOption === 'cod' ? 'Cash on Delivery' : 'Credit Terms (21 Days)';
    submitOrderToServer({
      paymentStatus: 'Pending',
      paymentMethod: methodLabel,
      paymentRef: '',
      paidAmount: 0,
    });
  };

  const handleGatewaySuccess = (receipt: CheckoutPaymentReceipt) => {
    setGatewayModalOpen(false);
    submitOrderToServer({
      paymentStatus: receipt.status || 'Pending Verification',
      paymentMethod: receipt.method || 'UPI',
      paymentRef: receipt.transactionRef || receipt.paymentId || '',
      paidAmount: 0,
      paymentProof: {
        paymentId: receipt.paymentId || '',
        bankName: receipt.bankName || '',
        ifscCode: receipt.ifscCode || '',
        proofUrl: receipt.proofUrl || '',
        submittedAmount: receipt.amount || finalOrderTotal,
      },
    });
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.screen, { backgroundColor: colors.background }]}
    >
      {/* Top Bar */}
      <View
        style={[
          styles.topBar,
          { backgroundColor: colors.primaryNavy, paddingTop: headerTop, overflow: 'hidden' },
        ]}
      >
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
            {t('mobile.checkout.title', 'Wholesale Checkout')}
          </Text>
          <Text allowFontScaling={false} style={styles.topSub}>
            {summary.totalItems} SKUs • {formatCurrency(finalOrderTotal, language)}
          </Text>
        </View>
      </View>

      {/* 3-Step Progress Header */}
      <View style={[styles.stepBar, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        <View style={styles.stepPillDone}>
          <Check color="#059669" size={12} strokeWidth={2.8} />
          <Text allowFontScaling={false} style={styles.stepDoneText}>1. Cart</Text>
        </View>
        <View style={[styles.stepConnector, { backgroundColor: colors.teal }]} />
        <View style={[styles.stepPillActive, { backgroundColor: colors.badgeTealBg, borderColor: colors.teal }]}>
          <Text allowFontScaling={false} style={[styles.stepActiveText, { color: colors.teal }]}>
            2. Delivery & Payment
          </Text>
        </View>
        <View style={[styles.stepConnector, { backgroundColor: colors.border }]} />
        <View style={styles.stepPillPending}>
          <Text allowFontScaling={false} style={[styles.stepPendingText, { color: colors.textMuted }]}>
            3. Confirmed
          </Text>
        </View>
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.body, { paddingBottom: Math.max(insets.bottom, 16) + 20 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Compact Verified Chemist Details Card */}
        <Animated.View
          onLayout={(e) => {
            sectionY.current.chemist = e.nativeEvent.layout.y;
          }}
          layout={LinearTransition.duration(200)}
          style={chemistShakeStyle}
        >
          <Surface elevation={1} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <TouchableOpacity
              activeOpacity={0.8}
              onPress={() => {
                triggerLightHaptic();
                setChemistExpanded((v) => !v);
              }}
              style={styles.chemistHeaderRow}
            >
              <View style={[styles.verifiedIconBox, { backgroundColor: colors.badgeTealBg }]}>
                <UserCheck color={colors.teal} size={17} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text allowFontScaling={false} style={[styles.chemistShopName, { color: colors.text }]} numberOfLines={1}>
                  {shopName || 'Chemist Store'}
                </Text>
                <Text allowFontScaling={false} style={[styles.chemistMetaLine, { color: colors.textMuted }]} numberOfLines={1}>
                  {contactName ? `${contactName} • ` : ''}{retailerMobile || 'No Mobile'}
                  {gstin ? ` • GSTIN: ${gstin}` : ''}
                </Text>
              </View>
              <View style={[styles.editChip, { backgroundColor: colors.surfaceAlt }]}>
                <Text allowFontScaling={false} style={[styles.editChipText, { color: colors.teal }]}>
                  {chemistExpanded ? 'Done' : 'Details'}
                </Text>
              </View>
            </TouchableOpacity>

            {/* Quick Verified Pills */}
            <View style={styles.chemistPillRow}>
              {panNumber ? (
                <View style={[styles.miniInfoPill, { backgroundColor: colors.surfaceAlt }]}>
                  <Text allowFontScaling={false} style={[styles.miniInfoText, { color: colors.textMedium }]}>
                    PAN: {panNumber}
                  </Text>
                </View>
              ) : null}
              {drugLicense ? (
                <View style={[styles.miniInfoPill, { backgroundColor: colors.surfaceAlt }]}>
                  <Text allowFontScaling={false} style={[styles.miniInfoText, { color: colors.textMedium }]} numberOfLines={1}>
                    DL: {drugLicense}
                  </Text>
                </View>
              ) : null}
            </View>

            {chemistExpanded ? (
              <Animated.View entering={FadeIn.duration(200)} style={{ gap: 9, marginTop: 4 }}>
                <View>
                  <TextInput
                    value={shopName}
                    onChangeText={(val) => {
                      setShopName(val);
                      clearFieldError('shopName');
                    }}
                    placeholder="Medical Store / Shop Name *"
                    placeholderTextColor={colors.textMuted}
                    style={[
                      styles.input,
                      { borderColor: fieldErrors.shopName ? '#DC2626' : colors.border, color: colors.text },
                    ]}
                  />
                  <FieldError text={fieldErrors.shopName} />
                </View>
                <View style={styles.row2}>
                  <TextInput
                    value={contactName}
                    onChangeText={setContactName}
                    placeholder="Contact Person"
                    placeholderTextColor={colors.textMuted}
                    style={[styles.input, styles.halfInput, { borderColor: colors.border, color: colors.text }]}
                  />
                  <View style={styles.halfInput}>
                    <TextInput
                      value={retailerMobile}
                      onChangeText={(val) => {
                        setRetailerMobile(val);
                        clearFieldError('retailerMobile');
                      }}
                      placeholder="10-Digit Mobile *"
                      keyboardType="phone-pad"
                      maxLength={10}
                      placeholderTextColor={colors.textMuted}
                      style={[
                        styles.input,
                        { borderColor: fieldErrors.retailerMobile ? '#DC2626' : colors.border, color: colors.text },
                      ]}
                    />
                    <FieldError text={fieldErrors.retailerMobile} />
                  </View>
                </View>
                <TextInput
                  value={retailerEmail}
                  onChangeText={setRetailerEmail}
                  placeholder="Email Address"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, { borderColor: colors.border, color: colors.text }]}
                />
                <View style={styles.row2}>
                  <TextInput
                    value={gstin}
                    onChangeText={setGstin}
                    placeholder="GSTIN"
                    autoCapitalize="characters"
                    placeholderTextColor={colors.textMuted}
                    style={[styles.input, styles.halfInput, { borderColor: colors.border, color: colors.text }]}
                  />
                  <TextInput
                    value={panNumber}
                    onChangeText={setPanNumber}
                    placeholder="PAN"
                    autoCapitalize="characters"
                    placeholderTextColor={colors.textMuted}
                    style={[styles.input, styles.halfInput, { borderColor: colors.border, color: colors.text }]}
                  />
                </View>
                <TextInput
                  value={drugLicense}
                  onChangeText={setDrugLicense}
                  placeholder="Drug License (Form 20 / 21)"
                  autoCapitalize="characters"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, { borderColor: colors.border, color: colors.text }]}
                />
              </Animated.View>
            ) : null}
          </Surface>
        </Animated.View>

        {/* Top Delivery Address Section (with Auto-Scroll + Shake on Error) */}
        <Animated.View
          onLayout={(e) => {
            sectionY.current.address = e.nativeEvent.layout.y;
          }}
          style={addressShakeStyle}
        >
          <Surface
            elevation={1}
            style={[
              styles.card,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                borderWidth: 1,
              },
            ]}
          >
            <View style={styles.addrSectionTop}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <MapPin color={colors.teal} size={17} />
                <Text allowFontScaling={false} style={[styles.cardTitle, { color: colors.text }]}>
                  {t('mobile.checkout.deliveryAddressTitle', '1. Delivery Address')}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  triggerLightHaptic();
                  setMapModalOpen(true);
                }}
                style={[styles.mapPickBtn, { backgroundColor: colors.badgeTealBg, borderColor: colors.teal }]}
              >
                <MapIcon color={colors.teal} size={13} />
                <Text allowFontScaling={false} style={[styles.mapPickText, { color: colors.teal }]}>
                  Pick on Map
                </Text>
              </TouchableOpacity>
            </View>

            {/* Saved Address Cards */}
            {savedAddresses.length > 0 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                {savedAddresses.map((addr) => {
                  const isSelected =
                    deliveryAddress.trim() === addr.deliveryAddress && pincode.trim() === addr.pincode;
                  return (
                    <TouchableOpacity
                      key={addr.id}
                      activeOpacity={0.85}
                      onPress={() => handleSelectSavedAddress(addr)}
                      style={[
                        styles.savedCard,
                        {
                          backgroundColor: isSelected ? colors.badgeTealBg : colors.surfaceAlt,
                          borderColor: isSelected ? colors.teal : colors.border,
                          borderWidth: isSelected ? 1.6 : 1,
                        },
                      ]}
                    >
                      <View style={styles.savedCardTop}>
                        <Text allowFontScaling={false} style={[styles.savedCity, { color: colors.text }]} numberOfLines={1}>
                          {addr.city}{addr.pincode ? ` - ${addr.pincode}` : ''}
                        </Text>
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                          <TouchableOpacity
                            onPress={() => {
                              handleSelectSavedAddress(addr);
                              setEditingAddressId(addr.id);
                            }}
                          >
                            <Edit2 color={colors.textMuted} size={13} />
                          </TouchableOpacity>
                          <TouchableOpacity onPress={() => handleDeleteSavedAddress(addr.id)}>
                            <Trash2 color={colors.danger} size={13} />
                          </TouchableOpacity>
                        </View>
                      </View>
                      <Text style={[styles.savedAddrLine, { color: colors.textMedium }]} numberOfLines={2}>
                        {addr.deliveryAddress}
                      </Text>
                      {addr.locationPin ? (
                        <View style={styles.pinnedBadge}>
                          <MapPin color={colors.teal} size={10} />
                          <Text allowFontScaling={false} style={[styles.pinnedBadgeText, { color: colors.teal }]}>
                            Map Pinned
                          </Text>
                        </View>
                      ) : null}
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            ) : null}

            <View>
              <TextInput
                value={deliveryAddress}
                onChangeText={(val) => {
                  setDeliveryAddress(val);
                  clearFieldError('deliveryAddress');
                }}
                placeholder="Shop No, Building, Street Address *"
                multiline
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  {
                    borderColor: fieldErrors.deliveryAddress ? '#DC2626' : colors.border,
                    color: colors.text,
                    minHeight: 56,
                  },
                ]}
              />
              <FieldError text={fieldErrors.deliveryAddress} />
            </View>
            <View style={styles.row2}>
              <View style={styles.halfInput}>
                <TextInput
                  value={city}
                  onChangeText={(val) => {
                    setCity(val);
                    clearFieldError('city');
                  }}
                  placeholder="City *"
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.input,
                    { borderColor: fieldErrors.city ? '#DC2626' : colors.border, color: colors.text },
                  ]}
                />
                <FieldError text={fieldErrors.city} />
              </View>
              <View style={styles.halfInput}>
                <TextInput
                  value={pincode}
                  onChangeText={(val) => {
                    setPincode(val);
                    clearFieldError('pincode');
                  }}
                  placeholder="6-Digit Pincode *"
                  keyboardType="number-pad"
                  maxLength={6}
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.input,
                    { borderColor: fieldErrors.pincode ? '#DC2626' : colors.border, color: colors.text },
                  ]}
                />
                <FieldError text={fieldErrors.pincode} />
              </View>
            </View>

            <View style={styles.gpsActionRow}>
              <TouchableOpacity
                onPress={handleSaveAddress}
                style={[styles.saveAddrBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
              >
                <Bookmark color={colors.text} size={14} />
                <Text allowFontScaling={false} style={[styles.saveAddrText, { color: colors.text }]}>
                  {editingAddressId ? 'Update Saved Address' : 'Save Address & Pin'}
                </Text>
              </TouchableOpacity>
            </View>

            {gpsPin ? (
              <View style={[styles.pinnedCoordsBar, { backgroundColor: colors.successBg, gap: 8 }]}>
                <TouchableOpacity
                  onPress={() => Linking.openURL(gpsPin.mapUrl)}
                  style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 }}
                >
                  <Text allowFontScaling={false} numberOfLines={1} style={[styles.pinnedCoordsText, { color: colors.success }]}>
                    📍 Pinned: {gpsPin.lat}, {gpsPin.lng}
                  </Text>
                  <ExternalLink color={colors.success} size={13} />
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    triggerLightHaptic();
                    setMapModalOpen(true);
                  }}
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 4,
                    borderRadius: 6,
                    borderWidth: 1,
                    borderColor: colors.success,
                  }}
                >
                  <Text allowFontScaling={false} style={{ color: colors.success, fontFamily: FONT_BOLD, fontSize: 10.5, includeFontPadding: false }}>
                    Change Pin
                  </Text>
                </TouchableOpacity>
              </View>
            ) : null}

            {addressSavedToast ? (
              <Text allowFontScaling={false} style={{ color: colors.success, fontFamily: FONT_BOLD, fontSize: 12 }}>
                ✓ {addressSavedToast}
              </Text>
            ) : null}
          </Surface>
        </Animated.View>

        {/* Section 2: Dispatch Mode (ZERO charges) + Unselected T&C */}
        <Animated.View
          onLayout={(e) => {
            sectionY.current.terms = e.nativeEvent.layout.y;
          }}
          style={termsShakeStyle}
        >
          <Surface
            elevation={1}
            style={[
              styles.card,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                borderWidth: 1,
              },
            ]}
          >
            <View style={styles.cardHeader}>
              <Truck color={colors.teal} size={17} />
              <Text allowFontScaling={false} style={[styles.cardTitle, { color: colors.text }]}>
                {t('mobile.checkout.dispatchModeTitle', '2. Dispatch Mode')}
              </Text>
            </View>

            {DISPATCH_OPTIONS.map((opt) => {
              const active = deliveryMethod === opt.id;
              return (
                <TouchableOpacity
                  key={opt.id}
                  activeOpacity={0.85}
                  onPress={() => {
                    triggerSelectionHaptic();
                    setDeliveryMethod(opt.id);
                  }}
                  style={[
                    styles.optCard,
                    {
                      backgroundColor: active ? colors.badgeTealBg : colors.surfaceAlt,
                      borderColor: active ? colors.teal : colors.border,
                      borderWidth: active ? 1.8 : 1,
                    },
                  ]}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <Text allowFontScaling={false} style={[styles.optTitle, { color: colors.text }]}>
                        {opt.title}
                      </Text>
                      <View style={[styles.optBadge, { backgroundColor: isDark ? '#1e3148' : '#E0F2FE' }]}>
                        <Text allowFontScaling={false} style={[styles.optBadgeText, { color: isDark ? '#38bdf8' : '#155E95' }]}>
                          {opt.badge}
                        </Text>
                      </View>
                    </View>
                    <Text allowFontScaling={false} style={[styles.optSub, { color: colors.textMuted }]}>
                      {opt.eta}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.radioCircle,
                      { borderColor: active ? colors.teal : colors.textMuted },
                    ]}
                  >
                    {active ? <View style={[styles.radioDot, { backgroundColor: colors.teal }]} /> : null}
                  </View>
                </TouchableOpacity>
              );
            })}

            {/* Unselected Mandatory Amber Dispatch Terms & Conditions */}
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => {
                triggerSelectionHaptic();
                const next = !dispatchTermsAccepted;
                setDispatchTermsAccepted(next);
                if (next) clearFieldError('terms');
              }}
              style={[
                styles.termsBox,
                {
                  backgroundColor: colors.amberBg,
                  borderColor: fieldErrors.terms ? '#DC2626' : colors.amber,
                },
              ]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                <AlertTriangle color={fieldErrors.terms ? '#DC2626' : colors.amber} size={14} />
                <Text allowFontScaling={false} style={[styles.termsHeading, { color: fieldErrors.terms ? '#DC2626' : colors.amber }]}>
                  Dispatch Terms & Conditions *
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                <View
                  style={[
                    styles.checkbox,
                    {
                      backgroundColor: dispatchTermsAccepted ? colors.btnPrimary : 'transparent',
                      borderColor: dispatchTermsAccepted ? colors.btnPrimary : fieldErrors.terms ? '#DC2626' : colors.amber,
                    },
                  ]}
                >
                  {dispatchTermsAccepted ? <Check color="#FFFFFF" size={12} strokeWidth={3} /> : null}
                </View>
                <Text style={[styles.termsText, { color: isDark ? '#FDE68A' : '#78350F' }]}>
                  I understand & accept that the selected dispatch option cannot be changed after order confirmation.
                </Text>
              </View>
            </TouchableOpacity>

            <FieldError text={fieldErrors.terms} />
          </Surface>
        </Animated.View>

        {/* Section 3: Wholesale Payment Method + Dynamic Credit & Billing Hold */}
        <Animated.View
          onLayout={(e) => {
            sectionY.current.payment = e.nativeEvent.layout.y;
          }}
          style={paymentShakeStyle}
        >
          <Surface
            elevation={1}
            style={[
              styles.card,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                borderWidth: 1,
              },
            ]}
          >
            <View style={styles.paymentHeaderRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <CreditCard color={colors.teal} size={17} />
                <Text allowFontScaling={false} style={[styles.cardTitle, { color: colors.text }]}>
                  {t('mobile.checkout.paymentMethodTitle', '3. Payment Method')}
                </Text>
              </View>

              {loadingLedger ? (
                <SkeletonBox width={96} height={24} borderRadius={999} />
              ) : (
                <View
                  style={[
                    styles.creditPill,
                    {
                      backgroundColor: !canSelectCredit ? colors.dangerBg : colors.successBg,
                      borderColor: !canSelectCredit ? colors.danger : colors.success,
                    },
                  ]}
                >
                  <Text
                    allowFontScaling={false}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.8}
                    style={[
                      styles.creditPillText,
                      { color: !canSelectCredit ? colors.danger : colors.success },
                    ]}
                  >
                    {isPrepaidOnly
                      ? 'Prepaid Only'
                      : isBillingHold
                        ? 'Billing Hold'
                        : `Available Credit: ${formatCurrency(availableCredit, language)}`}
                  </Text>
                </View>
              )}
            </View>

            {/* Option 1: 21-Day Credit Line */}
            <TouchableOpacity
              activeOpacity={canSelectCredit ? 0.85 : 1}
              disabled={!canSelectCredit}
              onPress={() => {
                if (!canSelectCredit) return;
                triggerSelectionHaptic();
                setPaymentOption('credit');
                clearFieldError('credit');
              }}
              style={[
                styles.payCard,
                {
                  backgroundColor: paymentOption === 'credit' && canSelectCredit ? colors.badgeTealBg : colors.surfaceAlt,
                  borderColor: paymentOption === 'credit' && canSelectCredit ? colors.teal : colors.border,
                  borderWidth: paymentOption === 'credit' && canSelectCredit ? 1.8 : 1,
                  opacity: canSelectCredit ? 1 : 0.72,
                },
              ]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Building2 color={canSelectCredit ? colors.teal : colors.textMuted} size={15} />
                <Text allowFontScaling={false} style={[styles.optTitle, { color: colors.text }]}>
                  {checkoutCredit.creditDays}-Day Wholesale Credit Line (Ledger)
                </Text>
              </View>
              <Text style={[styles.optSub, { color: colors.textMuted, marginTop: 3 }]}>
                {canSelectCredit
                  ? `Invoice added to your Chemist Ledger with ${checkoutCredit.creditDays}-day settlement window.`
                  : creditDisabledReason}
              </Text>

              {!canSelectCredit ? (
                <View style={[styles.holdAlert, { backgroundColor: colors.dangerBg, borderColor: colors.danger }]}>
                  <AlertCircle color={colors.danger} size={14} />
                  <Text style={[styles.holdAlertText, { color: colors.danger }]}>
                    {creditDisabledReason}. Please pay via UPI / NEFT below.
                  </Text>
                </View>
              ) : null}
            </TouchableOpacity>
            <FieldError text={fieldErrors.credit} />

            {/* Option 2: Pay via UPI QR / NEFT / RTGS */}
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => {
                triggerSelectionHaptic();
                setPaymentOption('online');
                clearFieldError('credit');
              }}
              style={[
                styles.payCard,
                {
                  backgroundColor: paymentOption === 'online' ? colors.successBg : colors.surfaceAlt,
                  borderColor: paymentOption === 'online' ? colors.success : colors.border,
                  borderWidth: paymentOption === 'online' ? 1.8 : 1,
                },
              ]}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <Text allowFontScaling={false} style={[styles.optTitle, { color: colors.text }]}>
                  Pay via UPI QR / NEFT / RTGS
                </Text>
                <View style={[styles.optBadge, { backgroundColor: colors.successBg }]}>
                  <Text allowFontScaling={false} style={[styles.optBadgeText, { color: colors.success }]}>
                    Zero-Fee Priority
                  </Text>
                </View>
              </View>
              <Text style={[styles.optSub, { color: colors.textMuted, marginTop: 3 }]}>
                Instant QR / GPay / PhonePe / NEFT settlement with UTR verification.
              </Text>
            </TouchableOpacity>

            {/* Option 3: Pay on Delivery */}
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => {
                triggerSelectionHaptic();
                setPaymentOption('cod');
                clearFieldError('credit');
              }}
              style={[
                styles.payCard,
                {
                  backgroundColor: paymentOption === 'cod' ? colors.badgeTealBg : colors.surfaceAlt,
                  borderColor: paymentOption === 'cod' ? colors.teal : colors.border,
                  borderWidth: paymentOption === 'cod' ? 1.8 : 1,
                },
              ]}
            >
              <Text allowFontScaling={false} style={[styles.optTitle, { color: colors.text }]}>
                Pay on Delivery (Cash / UPI to Route Driver)
              </Text>
              <Text style={[styles.optSub, { color: colors.textMuted, marginTop: 3 }]}>
                Settle invoice directly upon batch inspection at your medical store.
              </Text>
            </TouchableOpacity>

            <TextInput
              value={orderNotes}
              onChangeText={setOrderNotes}
              placeholder="Order / Transport Notes (optional)"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { borderColor: colors.border, color: colors.text, marginTop: 4 }]}
            />
          </Surface>
        </Animated.View>

        {/* Section 4: Order Review & Financial Breakdown */}
        <Surface elevation={1} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <TouchableOpacity
            onPress={() => {
              triggerLightHaptic();
              setReviewExpanded((v) => !v);
            }}
            style={styles.reviewHeaderBtn}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <ShieldCheck color={colors.teal} size={17} />
              <Text allowFontScaling={false} style={[styles.cardTitle, { color: colors.text }]}>
                Order Review ({summary.lineItems.length} Items)
              </Text>
            </View>
            {reviewExpanded ? (
              <ChevronUp color={colors.textMuted} size={18} />
            ) : (
              <ChevronDown color={colors.textMuted} size={18} />
            )}
          </TouchableOpacity>

          {reviewExpanded ? (
            <View style={{ gap: 10, marginTop: 4 }}>
              {summary.lineItems.map((line) => (
                <View
                  key={String(line.product || line.productName)}
                  style={[styles.reviewItemRow, { borderBottomColor: colors.border }]}
                >
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Text allowFontScaling={false} style={[styles.reviewItemName, { color: colors.text }]} numberOfLines={1}>
                      {line.productName}
                    </Text>
                    <Text allowFontScaling={false} style={[styles.reviewItemMeta, { color: colors.textMuted }]}>
                      PTR {formatCurrency(line.unitPrice, language)} × {line.boxes} Box • GST {line.gstRate}%
                    </Text>
                    {line.bonusUnits > 0 ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <Gift color={colors.success} size={11} />
                        <Text allowFontScaling={false} style={{ color: colors.success, fontFamily: FONT_BOLD, fontSize: 10.5 }}>
                          +{line.bonusUnits} Free ({line.scheme})
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  <View style={{ alignItems: 'flex-end', gap: 4 }}>
                    <Text allowFontScaling={false} style={[styles.reviewItemTotal, { color: colors.text }]}>
                      {formatCurrency(line.lineSubtotal, language)}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <View style={[styles.miniStepper, { borderColor: colors.border, backgroundColor: colors.surfaceAlt }]}>
                        <TouchableOpacity
                          onPress={() => {
                            triggerSelectionHaptic();
                            if (line.product) updateQuantity(line.product, line.boxes - 1);
                          }}
                          style={styles.miniStepBtn}
                        >
                          <Minus color={colors.text} size={11} />
                        </TouchableOpacity>
                        <Text allowFontScaling={false} style={[styles.miniStepQty, { color: colors.text }]}>
                          {line.boxes}
                        </Text>
                        <TouchableOpacity
                          onPress={() => {
                            triggerSelectionHaptic();
                            if (line.product) updateQuantity(line.product, line.boxes + 1);
                          }}
                          style={styles.miniStepBtn}
                        >
                          <Plus color={colors.text} size={11} />
                        </TouchableOpacity>
                      </View>
                      <TouchableOpacity
                        onPress={() => {
                          triggerLightHaptic();
                          if (line.product) removeFromCart(line.product);
                        }}
                      >
                        <Trash2 color={colors.danger} size={14} />
                      </TouchableOpacity>
                    </View>
                  </View>
                </View>
              ))}
            </View>
          ) : null}

          <View style={[styles.totalsBox, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
            <View style={styles.sumRow}>
              <Text style={[styles.sumKey, { color: colors.textMedium }]}>Taxable PTR Subtotal</Text>
              <Text allowFontScaling={false} style={[styles.sumVal, { color: colors.text }]}>
                {formatCurrency(summary.taxableSubtotal, language)}
              </Text>
            </View>
            <View style={styles.sumRow}>
              <Text style={[styles.sumKey, { color: colors.textMuted }]}>CGST + SGST</Text>
              <Text allowFontScaling={false} style={[styles.sumVal, { color: colors.text }]}>
                +{formatCurrency(summary.totalGstAmount, language)}
              </Text>
            </View>
            {summary.totalBonusUnits > 0 ? (
              <View style={styles.sumRow}>
                <Text style={[styles.sumKey, { color: colors.teal, fontFamily: FONT_BOLD }]}>Free Scheme Bonus</Text>
                <Text allowFontScaling={false} style={[styles.sumVal, { color: colors.teal }]}>
                  +{summary.totalBonusUnits} Units (~{formatCurrency(summary.totalSchemeSavings, language)})
                </Text>
              </View>
            ) : null}
            {summary.savings > 0 ? (
              <View style={styles.sumRow}>
                <Text style={[styles.sumKey, { color: colors.success, fontFamily: FONT_BOLD }]}>Chemist Margin vs MRP</Text>
                <Text allowFontScaling={false} style={[styles.sumVal, { color: colors.success }]}>
                  {formatCurrency(summary.savings, language)}
                </Text>
              </View>
            ) : null}
            {summary.discountAmount > 0 ? (
              <View style={styles.sumRow}>
                <Text style={[styles.sumKey, { color: colors.success }]}>Discount</Text>
                <Text allowFontScaling={false} style={[styles.sumVal, { color: colors.success }]}>
                  -{formatCurrency(summary.discountAmount, language)}
                </Text>
              </View>
            ) : null}
            <View style={[styles.sumDivider, { backgroundColor: colors.border }]} />
            <View style={styles.sumRow}>
              <Text allowFontScaling={false} style={[styles.grandKey, { color: colors.text }]}>Grand Total</Text>
              <Text allowFontScaling={false} style={[styles.grandVal, { color: colors.teal }]}>
                {formatCurrency(finalOrderTotal, language)}
              </Text>
            </View>
          </View>
        </Surface>

        <AnimatedButton
          onPress={handlePlaceOrderPress}
          disabled={submitting}
          style={[
            styles.placeBtn,
            { backgroundColor: colors.btnPrimary },
          ]}
        >
          {submitting ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <>
              {paymentOption === 'online' ? <Lock color="#FFFFFF" size={17} /> : <CheckCircle2 color="#FFFFFF" size={18} />}
              <Text
                allowFontScaling={false}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.76}
                style={[styles.placeBtnText, { flexShrink: 1 }]}
              >
                {paymentOption === 'online'
                  ? `Pay ${formatCurrency(finalOrderTotal, language)} & Place Order`
                  : `Confirm & Place Order • ${formatCurrency(finalOrderTotal, language)}`}
              </Text>
            </>
          )}
        </AnimatedButton>
      </ScrollView>

      {/* Free OpenStreetMap Pin Modal */}
      <MapPinModal
        visible={mapModalOpen}
        initialPin={gpsPin}
        onClose={() => setMapModalOpen(false)}
        onConfirm={handleMapConfirm}
      />

      {/* Zero-Fake-Pay B2B Payment Gateway Modal */}
      <PaymentGatewayModal
        visible={gatewayModalOpen}
        onClose={() => setGatewayModalOpen(false)}
        dueAmount={finalOrderTotal}
        retailerInfo={{
          shopName,
          retailerMobile,
          gstin,
        }}
        onPaymentSuccess={handleGatewaySuccess}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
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
  topSub: { color: '#99F6E4', fontFamily: FONT_SEMIBOLD, fontSize: 11.5 },
  stepBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 6,
  },
  stepPillDone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(5, 150, 105, 0.12)',
  },
  stepDoneText: { color: '#059669', fontFamily: FONT_BOLD, fontSize: 10.5, includeFontPadding: false },
  stepConnector: { width: 16, height: 1.5 },
  stepPillActive: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  stepActiveText: { fontFamily: FONT_BOLD, fontSize: 10.5, includeFontPadding: false },
  stepPillPending: { paddingHorizontal: 6, paddingVertical: 4 },
  stepPendingText: { fontFamily: FONT_SEMIBOLD, fontSize: 10.5, includeFontPadding: false },
  body: { padding: 14, gap: 14 },
  card: { borderRadius: 14, borderWidth: 1, padding: 14, gap: 10 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitle: { fontFamily: FONT_BOLD, fontSize: 14.5 },
  chemistHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  verifiedIconBox: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  chemistShopName: { fontFamily: FONT_BOLD, fontSize: 14 },
  chemistMetaLine: { fontFamily: FONT_REGULAR, fontSize: 11.5, marginTop: 1 },
  editChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
  editChipText: { fontFamily: FONT_BOLD, fontSize: 11.5, includeFontPadding: false },
  chemistPillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  miniInfoPill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  miniInfoText: { fontFamily: FONT_SEMIBOLD, fontSize: 10.5, includeFontPadding: false },
  addrSectionTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  mapPickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    flexShrink: 0,
  },
  mapPickText: { fontFamily: FONT_BOLD, fontSize: 11.5, includeFontPadding: false },
  savedCard: { width: 205, padding: 11, borderRadius: 12, gap: 5 },
  savedCardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  savedCity: { fontFamily: FONT_BOLD, fontSize: 12.5, flex: 1 },
  savedAddrLine: { fontFamily: FONT_REGULAR, fontSize: 11, lineHeight: 15 },
  pinnedBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  pinnedBadgeText: { fontFamily: FONT_BOLD, fontSize: 10, includeFontPadding: false },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: FONT_REGULAR,
    fontSize: 13,
  },
  row2: { flexDirection: 'row', gap: 10 },
  halfInput: { flex: 1 },
  gpsActionRow: { flexDirection: 'row', gap: 10 },
  saveAddrBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  saveAddrText: { fontFamily: FONT_BOLD, fontSize: 12, includeFontPadding: false },
  pinnedCoordsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
  },
  pinnedCoordsText: { fontFamily: FONT_BOLD, fontSize: 11, flex: 1 },
  optCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 11 },
  optTitle: { fontFamily: FONT_BOLD, fontSize: 13 },
  optSub: { fontFamily: FONT_REGULAR, fontSize: 11, lineHeight: 16 },
  optBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
  optBadgeText: { fontFamily: FONT_BOLD, fontSize: 9.5, includeFontPadding: false },
  radioCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 9, height: 9, borderRadius: 4.5 },
  termsBox: { borderRadius: 11, borderWidth: 1, padding: 11, marginTop: 2 },
  termsHeading: { fontFamily: FONT_BOLD, fontSize: 12 },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  termsText: { flex: 1, fontFamily: FONT_SEMIBOLD, fontSize: 11.5, lineHeight: 16 },
  paymentHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  creditPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    maxWidth: '100%',
    flexShrink: 1,
  },
  creditPillText: { fontFamily: FONT_BOLD, fontSize: 11, includeFontPadding: false, flexShrink: 1 },
  payCard: { padding: 12, borderRadius: 11 },
  holdAlert: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 8,
  },
  holdAlertText: { flex: 1, fontFamily: FONT_BOLD, fontSize: 11, lineHeight: 15 },
  reviewHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  reviewItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  reviewItemName: { fontFamily: FONT_BOLD, fontSize: 12.5 },
  reviewItemMeta: { fontFamily: FONT_REGULAR, fontSize: 11 },
  reviewItemTotal: { fontFamily: FONT_BOLD, fontSize: 13 },
  miniStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 6,
  },
  miniStepBtn: { paddingHorizontal: 7, paddingVertical: 4 },
  miniStepQty: { fontFamily: FONT_BOLD, fontSize: 11.5, minWidth: 18, textAlign: 'center' },
  totalsBox: {
    borderRadius: 11,
    borderWidth: 1,
    padding: 12,
    gap: 6,
    marginTop: 4,
  },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sumKey: { fontFamily: FONT_REGULAR, fontSize: 12.5 },
  sumVal: { fontFamily: FONT_BOLD, fontSize: 12.5 },
  sumDivider: { height: 1, marginVertical: 4 },
  grandKey: { fontFamily: FONT_BOLD, fontSize: 15 },
  grandVal: { fontFamily: FONT_BOLD, fontSize: 17 },
  placeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 15,
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  placeBtnText: { color: '#FFFFFF', fontFamily: FONT_BOLD, fontSize: 14, includeFontPadding: false },
});
