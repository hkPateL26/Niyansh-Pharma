import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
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
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as Clipboard from 'expo-clipboard';
import { Surface } from 'react-native-paper';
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
} from 'lucide-react-native';
import { apiClient } from '../../src/api/client';
import { useTheme } from '../../src/context/ThemeContext';
import { useLanguage } from '../../src/context/LanguageContext';
import { useCartStore } from '../../src/store/useCartStore';
import { formatCurrency, formatDateTime } from '../../src/shared/formatters';
import { AnimatedButton } from '../../src/components/AnimatedPrimitives';
import { triggerLightHaptic, triggerSuccessHaptic } from '../../src/utils/haptics';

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

interface OrderRecord {
  _id: string;
  orderNumber: string;
  trackingId?: string;
  shopName?: string;
  retailerMobile?: string;
  gstin?: string;
  drugLicense?: string;
  deliveryAddress?: string;
  city?: string;
  pincode?: string;
  deliveryMethod?: string;
  deliveryCharge?: number;
  paymentMethod?: string;
  paymentStatus?: string;
  paymentRef?: string;
  orderStatus: string;
  subTotal?: number;
  gstAmount?: number;
  grandTotal?: number;
  finalTotal?: number;
  totalAmount?: number;
  createdAt?: string;
  courierName?: string;
  lrNumber?: string;
  estimatedDelivery?: string;
  dispatchDetails?: {
    mode?: string;
    courierName?: string;
    courierTrackingId?: string;
    transportName?: string;
    biltyNo?: string;
    personName?: string;
    contact?: string;
    dispatchDate?: string;
    estimatedDelivery?: string;
  };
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
    const base = Number(it.itemTotal ?? Number(it.unitPrice || 0) * Number(it.boxes || 1));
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

export default function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { colors } = useTheme();
  const { language, t } = useLanguage();
  const addToCart = useCartStore((s) => s.addToCart);

  const [cancelling, setCancelling] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [copiedTrack, setCopiedTrack] = useState(false);
  const [snackMsg, setSnackMsg] = useState('');

  const { data: order, isLoading, isError, refetch } = useQuery({
    queryKey: ['order-detail', id],
    queryFn: async () => {
      const res = await apiClient.get(`/orders/${encodeURIComponent(String(id))}`);
      return (res.data?.order || res.data) as OrderRecord;
    },
    enabled: Boolean(id),
  });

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

  const handleCancelOrder = () => {
    if (!order) return;
    triggerLightHaptic();
    Alert.alert(
      'Cancel Wholesale Order?',
      `Are you sure you want to cancel order #${order.orderNumber}? Unpaid ledger balance will be reversed.`,
      [
        { text: 'Keep Order', style: 'cancel' },
        {
          text: 'Yes, Cancel Order',
          style: 'destructive',
          onPress: async () => {
            setCancelling(true);
            try {
              await apiClient.put(`/orders/${encodeURIComponent(order._id || order.orderNumber)}/cancel`);
              triggerSuccessHaptic();
              setSnackMsg('Order cancelled successfully.');
              queryClient.invalidateQueries({ queryKey: ['order-detail', id] });
              queryClient.invalidateQueries({ queryKey: ['chemist-orders'] });
              queryClient.invalidateQueries({ queryKey: ['chemist-ledger'] });
              refetch();
            } catch (err: unknown) {
              const e = err as { response?: { data?: { message?: string } }; message?: string };
              Alert.alert('Cannot Cancel', e?.response?.data?.message || e?.message || 'Cancel failed.');
            } finally {
              setCancelling(false);
            }
          },
        },
      ]
    );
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

  const handleDownloadPdfInvoice = async () => {
    if (!order) return;
    triggerLightHaptic();
    setPdfLoading(true);
    try {
      const sub = Number(order.subTotal || 0);
      const gst = Number(order.gstAmount || 0);
      const cgst = (gst / 2).toFixed(2);
      const sgst = (gst - gst / 2).toFixed(2);
      const freight = Number(order.deliveryCharge || 0).toFixed(2);
      const grand = getOrderGrandTotal(order).toFixed(2);

      const rowsHtml = (order.items || [])
        .map(
          (it, idx) => `
          <tr>
            <td>${idx + 1}</td>
            <td><strong>${it.productName}</strong><br/><small>${it.company || ''} ${it.packing || ''}</small></td>
            <td>${it.hsnCode || '3004'}</td>
            <td>${it.boxes || 1}</td>
            <td>₹${Number(it.unitPrice || 0).toFixed(2)}</td>
            <td>${it.gstRate ?? 12}%</td>
            <td>₹${Number(it.itemTotal || 0).toFixed(2)}</td>
          </tr>`
        )
        .join('');

      const html = `
        <html>
          <head>
            <style>
              body { font-family: Helvetica, Arial, sans-serif; color: #0F172A; padding: 24px; font-size: 12px; }
              .hdr { background: #07223B; color: #fff; padding: 16px; border-radius: 8px; display: flex; justify-content: space-between; }
              .meta { margin: 16px 0; padding: 12px; background: #F6F8FA; border: 1px solid #DCE3EC; border-radius: 6px; }
              table { width: 100%; border-collapse: collapse; margin-top: 12px; }
              th, td { border: 1px solid #DCE3EC; padding: 8px; text-align: left; }
              th { background: #EEF2F7; font-size: 11px; text-transform: uppercase; }
              .totals { margin-top: 16px; width: 280px; margin-left: auto; }
              .totals td { border: none; padding: 4px 6px; }
              .grand { font-size: 15px; font-weight: bold; color: #0F766E; border-top: 2px solid #07223B !important; }
            </style>
          </head>
          <body>
            <div class="hdr">
              <div>
                <h2 style="margin:0;">NIYANSH PHARMA</h2>
                <p style="margin:4px 0 0;font-size:11px;">Rajkot Wholesale Hub • B2B GST Estimate</p>
              </div>
              <div style="text-align:right;">
                <div><strong>Order #${order.orderNumber}</strong></div>
                <div style="font-size:11px;">Date: ${formatDateTime(order.createdAt, 'en')}</div>
              </div>
            </div>
            <div class="meta">
              <strong>Billed To:</strong> ${order.shopName || 'Chemist Store'}<br/>
              <strong>Mobile:</strong> ${order.retailerMobile || 'N/A'} | <strong>GSTIN:</strong> ${order.gstin || 'N/A'} | <strong>Drug License:</strong> ${order.drugLicense || 'N/A'}<br/>
              <strong>Address:</strong> ${order.deliveryAddress || ''} ${order.city || ''} ${order.pincode || ''}
            </div>
            <table>
              <thead>
                <tr><th>#</th><th>Product</th><th>HSN</th><th>Boxes</th><th>PTR</th><th>GST</th><th>Taxable</th></tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
            <table class="totals">
              <tr><td>Taxable Subtotal:</td><td style="text-align:right;">₹${sub.toFixed(2)}</td></tr>
              <tr><td>CGST:</td><td style="text-align:right;">₹${cgst}</td></tr>
              <tr><td>SGST:</td><td style="text-align:right;">₹${sgst}</td></tr>
              <tr><td>Freight:</td><td style="text-align:right;">₹${freight}</td></tr>
              <tr class="grand"><td>Grand Total:</td><td style="text-align:right;">₹${grand}</td></tr>
            </table>
          </body>
        </html>`;

      const { uri } = await Print.printToFileAsync({ html });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: `Invoice ${order.orderNumber}` });
      } else {
        setSnackMsg('PDF saved to device.');
      }
    } catch {
      Alert.alert('PDF Error', 'Could not generate GST invoice PDF.');
    } finally {
      setPdfLoading(false);
    }
  };

  if (isLoading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.teal} />
      </View>
    );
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

  const isCancelled = order.orderStatus === 'Cancelled';
  const stageIdx = Math.max(0, ORDER_STAGES.findIndex((s) => s.key === order.orderStatus));
  const trackingCode = order.trackingId || order.dispatchDetails?.courierTrackingId || '';
  const courier = order.courierName || order.dispatchDetails?.courierName || order.dispatchDetails?.transportName || '';
  const lrNo = order.lrNumber || order.dispatchDetails?.biltyNo || '';
  const eta = order.estimatedDelivery || order.dispatchDetails?.estimatedDelivery || '';
  const grandTotal = getOrderGrandTotal(order);
  const subTotal = Number(order.subTotal || 0);
  const gstAmount = Number(order.gstAmount || 0);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={[styles.topBar, { backgroundColor: colors.primaryNavy, paddingTop: insets.top + 10 }]}>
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

      <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
        {/* Animated Live Dispatch Timeline */}
        <Surface elevation={1} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text allowFontScaling={false} style={[styles.cardTitle, { color: colors.text }]}>
              {t('mobile.order.liveTimeline', 'Live Dispatch Timeline')}
            </Text>
            <View style={[styles.livePill, { backgroundColor: isCancelled ? colors.dangerBg : colors.badgeTealBg }]}>
              <Text allowFontScaling={false} style={{ color: isCancelled ? colors.danger : colors.teal, fontFamily: FONT_BOLD, fontSize: 10.5 }}>
                {order.orderStatus}
              </Text>
            </View>
          </View>

          {isCancelled ? (
            <View style={[styles.cancelBanner, { backgroundColor: colors.dangerBg }]}>
              <XCircle color={colors.danger} size={18} />
              <Text allowFontScaling={false} style={{ color: colors.danger, fontFamily: FONT_BOLD, fontSize: 13 }}>
                This wholesale order was cancelled.
              </Text>
            </View>
          ) : (
            <View style={styles.timeline}>
              {ORDER_STAGES.map((stage, idx) => {
                const done = idx <= stageIdx;
                const active = idx === stageIdx;
                return (
                  <View key={stage.key} style={styles.stageRow}>
                    <View style={styles.stageIndicatorCol}>
                      <View style={styles.dotStageWrap}>
                        {active ? <PulsingStageHalo color={colors.teal} /> : null}
                        <View
                          style={[
                            styles.stageDot,
                            {
                              backgroundColor: done ? colors.teal : colors.surfaceAlt,
                              borderColor: done ? colors.teal : colors.border,
                            },
                          ]}
                        >
                          {done ? <CheckCircle2 color="#FFFFFF" size={14} /> : <Clock color={colors.textMuted} size={12} />}
                        </View>
                      </View>
                      {idx < ORDER_STAGES.length - 1 ? (
                        <View
                          style={[
                            styles.stageLine,
                            { backgroundColor: idx < stageIdx ? colors.teal : colors.border },
                          ]}
                        />
                      ) : null}
                    </View>
                    <View style={{ flex: 1, paddingBottom: idx < ORDER_STAGES.length - 1 ? 18 : 2 }}>
                      <Text
                        allowFontScaling={false}
                        style={[
                          styles.stageTitle,
                          {
                            color: active ? colors.teal : done ? colors.text : colors.textMuted,
                            fontFamily: active ? FONT_BOLD : FONT_SEMIBOLD,
                          },
                        ]}
                      >
                        {stage.key} {active ? '• Active' : ''}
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

        {/* Tracking & Dispatch Card */}
        {(trackingCode || courier || lrNo || eta || order.deliveryMethod) ? (
          <Surface elevation={1} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Truck color={colors.teal} size={17} />
              <Text allowFontScaling={false} style={[styles.cardTitle, { color: colors.text }]}>
                {t('mobile.order.dispatchTracking', 'Dispatch & Tracking Details')}
              </Text>
            </View>

            {trackingCode ? (
              <View style={[styles.trackCopyRow, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                <View style={{ flex: 1 }}>
                  <Text allowFontScaling={false} style={{ color: colors.textMuted, fontFamily: FONT_REGULAR, fontSize: 10.5 }}>
                    Tracking ID
                  </Text>
                  <Text allowFontScaling={false} style={{ color: colors.text, fontFamily: FONT_BOLD, fontSize: 13.5 }}>
                    {trackingCode}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => handleCopyTracking(trackingCode)}
                  style={[styles.copyBtn, { backgroundColor: colors.badgeTealBg }]}
                >
                  {copiedTrack ? <Check color={colors.teal} size={13} /> : <Copy color={colors.teal} size={13} />}
                  <Text allowFontScaling={false} style={{ color: colors.teal, fontFamily: FONT_BOLD, fontSize: 11 }}>
                    {copiedTrack ? 'Copied' : 'Copy'}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : null}

            <Text style={[styles.metaLine, { color: colors.textMedium }]}>
              Method: {order.deliveryMethod || 'Cold-Chain Wholesale Dispatch'}
            </Text>
            {courier ? <Text style={[styles.metaLine, { color: colors.textMedium }]}>Courier / Transport: {courier}</Text> : null}
            {lrNo ? <Text style={[styles.metaLine, { color: colors.textMedium }]}>LR / Bilty No: {lrNo}</Text> : null}
            {eta ? <Text style={[styles.metaLine, { color: colors.teal, fontFamily: FONT_BOLD }]}>ETA: {eta}</Text> : null}
          </Surface>
        ) : null}

        {/* Itemized Bill Card */}
        <Surface elevation={1} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Package color={colors.teal} size={17} />
            <Text allowFontScaling={false} style={[styles.cardTitle, { color: colors.text }]}>
              Itemized Bill ({order.items?.length || 0} Items)
            </Text>
          </View>

          {(order.items || []).map((it, idx) => {
            const lineSub = Number(it.itemTotal ?? Number(it.unitPrice || 0) * Number(it.boxes || 1));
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
              <CreditCard color={colors.textMuted} size={14} />
              <Text allowFontScaling={false} style={{ fontFamily: FONT_SEMIBOLD, fontSize: 12, color: colors.textMuted }}>
                {order.paymentMethod || 'Credit'} • {order.paymentStatus}
              </Text>
            </View>
            <ShieldCheck color={colors.teal} size={14} />
          </View>
        </Surface>

        {/* Clean Action Buttons */}
        <View style={styles.actionsRow}>
          <AnimatedButton
            onPress={handleDownloadPdfInvoice}
            disabled={pdfLoading}
            style={[styles.actionBtn, { backgroundColor: colors.primaryNavy }]}
          >
            {pdfLoading ? <ActivityIndicator color="#FFFFFF" size="small" /> : <FileDown color="#FFFFFF" size={16} />}
            <Text allowFontScaling={false} style={styles.actionText}>
              {t('mobile.order.invoicePdf', 'Invoice PDF')}
            </Text>
          </AnimatedButton>

          <AnimatedButton
            onPress={handleReorder}
            style={[styles.actionBtn, { backgroundColor: colors.teal }]}
          >
            <RotateCcw color="#FFFFFF" size={16} />
            <Text allowFontScaling={false} style={styles.actionText}>
              {t('mobile.order.reorder', '1-Click Reorder')}
            </Text>
          </AnimatedButton>
        </View>

        {order.orderStatus === 'Booked' ? (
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
        ) : null}
      </ScrollView>

      {snackMsg ? (
        <Animated.View
          entering={FadeInUp.duration(220)}
          exiting={FadeOutDown.duration(180)}
          style={[styles.toastPill, { bottom: Math.max(insets.bottom, 14) }]}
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
  body: { padding: 14, paddingBottom: 34, gap: 14 },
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
  trackCopyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    gap: 8,
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  metaLine: { fontFamily: FONT_SEMIBOLD, fontSize: 12.5 },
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
  actionsRow: { flexDirection: 'row', gap: 10 },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 13,
    borderRadius: 12,
  },
  actionText: { color: '#FFFFFF', fontFamily: FONT_BOLD, fontSize: 13, includeFontPadding: false },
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
});
