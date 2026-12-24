import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Surface } from 'react-native-paper';
import {
  CheckCircle2,
  Package,
  Truck,
  CreditCard,
  FileText,
  Home,
} from 'lucide-react-native';
import { apiClient } from '../../src/api/client';
import { useTheme } from '../../src/context/ThemeContext';
import { useLanguage } from '../../src/context/LanguageContext';
import { formatCurrency } from '../../src/shared/formatters';
import { AnimatedButton } from '../../src/components/AnimatedPrimitives';
import { OrderDetailSkeleton } from '../../src/components/Skeleton';
import { NavyWaveHeader, useSafeHeaderTop } from '../../src/components/NavyWaveHeader';
import { triggerLightHaptic } from '../../src/utils/haptics';

const FONT_REGULAR = 'PlusJakartaSans_400Regular';
const FONT_SEMIBOLD = 'PlusJakartaSans_600SemiBold';
const FONT_BOLD = 'PlusJakartaSans_700Bold';

export default function OrderConfirmationScreen() {
  const { orderNumber } = useLocalSearchParams<{ orderNumber: string }>();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { colors } = useTheme();
  const { language } = useLanguage();

  const { data: order, isLoading } = useQuery({
    queryKey: ['order-confirmation', orderNumber],
    queryFn: async () => {
      const res = await apiClient.get(`/orders/${encodeURIComponent(String(orderNumber))}`);
      return res.data?.order || res.data;
    },
    enabled: Boolean(orderNumber),
  });

  const headerTop = useSafeHeaderTop(16);
  if (isLoading) {
    return <OrderDetailSkeleton />;
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.header,
          { backgroundColor: colors.primaryNavy, paddingTop: headerTop, overflow: 'hidden' },
        ]}
      >
        <NavyWaveHeader compact />
        <View style={[styles.checkCircle, { backgroundColor: 'rgba(45, 212, 191, 0.2)' }]}>
          <CheckCircle2 color="#2dd4bf" size={34} />
        </View>
        <Text allowFontScaling={false} style={styles.headerTitle}>
          Order Confirmed!
        </Text>
        <Text allowFontScaling={false} style={styles.orderNum}>
          #{order?.orderNumber || orderNumber}
        </Text>
        <View style={styles.statusPill}>
          <Text allowFontScaling={false} style={styles.statusPillText}>
            Status: {order?.orderStatus || 'Booked'}
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollBody, { paddingBottom: Math.max(insets.bottom, 16) + 20 }]}
        showsVerticalScrollIndicator={false}
      >
        <Surface elevation={1} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.infoRow}>
            <Package color={colors.teal} size={16} />
            <Text style={[styles.infoText, { color: colors.text }]}>
              Tracking ID: {order?.trackingId || 'Assigned upon dispatch'}
            </Text>
          </View>
          <View style={styles.infoRow}>
            <Truck color={colors.teal} size={16} />
            <Text style={[styles.infoText, { color: colors.text }]}>
              Dispatch: {order?.deliveryMethod || 'Cold-Chain Wholesale Dispatch'}
            </Text>
          </View>
          <View style={styles.infoRow}>
            <CreditCard color={colors.teal} size={16} />
            <Text style={[styles.infoText, { color: colors.text }]}>
              Payment: {order?.paymentMethod || 'Credit Terms'} ({order?.paymentStatus || 'Pending'})
            </Text>
          </View>
        </Surface>

        <Surface elevation={1} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text allowFontScaling={false} style={[styles.cardTitle, { color: colors.text }]}>
            GST Billing Summary
          </Text>
          <View style={styles.sumRow}>
            <Text style={[styles.sumKey, { color: colors.textMuted }]}>Taxable Subtotal</Text>
            <Text allowFontScaling={false} style={[styles.sumVal, { color: colors.text }]}>
              {formatCurrency(order?.subTotal || 0, language)}
            </Text>
          </View>
          <View style={styles.sumRow}>
            <Text style={[styles.sumKey, { color: colors.textMuted }]}>Total GST</Text>
            <Text allowFontScaling={false} style={[styles.sumVal, { color: colors.text }]}>
              {formatCurrency(order?.gstAmount || 0, language)}
            </Text>
          </View>
          <View style={styles.sumRow}>
            <Text style={[styles.sumKey, { color: colors.textMuted }]}>Freight</Text>
            <Text allowFontScaling={false} style={[styles.sumVal, { color: colors.text }]}>
              {formatCurrency(order?.deliveryCharge || 0, language)}
            </Text>
          </View>
          <View style={[styles.divider, { backgroundColor: colors.border }]} />
          <View style={styles.sumRow}>
            <Text allowFontScaling={false} style={[styles.grandKey, { color: colors.text }]}>
              Grand Total
            </Text>
            <Text allowFontScaling={false} style={[styles.grandVal, { color: colors.teal }]}>
              {formatCurrency(order?.totalAmount || 0, language)}
            </Text>
          </View>
        </Surface>

        <AnimatedButton
          onPress={() => router.replace('/(tabs)/ledger')}
          style={[styles.primaryBtn, { backgroundColor: colors.teal }]}
        >
          <FileText color="#FFFFFF" size={17} />
          <Text allowFontScaling={false} style={styles.primaryBtnText}>
            View Orders / Ledger
          </Text>
        </AnimatedButton>

        <TouchableOpacity
          onPress={() => {
            triggerLightHaptic();
            router.replace('/(tabs)');
          }}
          style={[styles.secondaryBtn, { borderColor: colors.border }]}
        >
          <Home color={colors.text} size={16} />
          <Text allowFontScaling={false} style={[styles.secondaryBtnText, { color: colors.text }]}>
            Back to Home
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  centerScreen: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: {
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 22,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    gap: 8,
  },
  checkCircle: {
    width: 60,
    height: 60,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { color: '#FFFFFF', fontFamily: FONT_BOLD, fontSize: 20 },
  orderNum: { color: '#99F6E4', fontFamily: FONT_BOLD, fontSize: 14 },
  statusPill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  statusPillText: { color: '#FFFFFF', fontFamily: FONT_SEMIBOLD, fontSize: 12, includeFontPadding: false },
  scrollBody: { padding: 16, gap: 12 },
  card: { borderRadius: 14, borderWidth: 1, padding: 14, gap: 10 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  infoText: { fontFamily: FONT_SEMIBOLD, fontSize: 13, flex: 1 },
  cardTitle: { fontFamily: FONT_BOLD, fontSize: 14 },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between' },
  sumKey: { fontFamily: FONT_REGULAR, fontSize: 13 },
  sumVal: { fontFamily: FONT_SEMIBOLD, fontSize: 13 },
  divider: { height: 1, marginVertical: 4 },
  grandKey: { fontFamily: FONT_BOLD, fontSize: 15 },
  grandVal: { fontFamily: FONT_BOLD, fontSize: 17 },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 12,
    marginTop: 4,
  },
  primaryBtnText: { color: '#FFFFFF', fontFamily: FONT_BOLD, fontSize: 14, includeFontPadding: false },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  secondaryBtnText: { fontFamily: FONT_BOLD, fontSize: 13.5, includeFontPadding: false },
});
