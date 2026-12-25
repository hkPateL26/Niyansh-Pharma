import React, { useEffect, useMemo, useState } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Constants from 'expo-constants';
import { Image } from 'expo-image';
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import {
  ArrowLeft,
  Award,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Globe,
  HeartHandshake,
  Mail,
  MapPin,
  MessageSquare,
  PhoneCall,
  ShieldCheck,
  Target,
  Truck,
} from 'lucide-react-native';
import { apiClient } from '../src/api/client';
import { NavyWaveHeader, useSafeHeaderTop } from '../src/components/NavyWaveHeader';
import { useLanguage } from '../src/context/LanguageContext';
import { useTheme } from '../src/context/ThemeContext';
import { triggerLightHaptic, triggerSuccessHaptic } from '../src/utils/haptics';

const FONT_REGULAR = 'PlusJakartaSans_400Regular';
const FONT_SEMIBOLD = 'PlusJakartaSans_600SemiBold';
const FONT_BOLD = 'PlusJakartaSans_700Bold';

const SEEDED_BRANDS = [
  'Abbott',
  'Alkem',
  'Aristo',
  'Biochem',
  'Cipla',
  'Daxia Healthcare',
  'Dr. Morepen',
  'Glenmark',
  'Healing Pharma',
  'Intas',
  'Ipca',
  'Leeford Healthcare',
  'Lupin',
  'Macleods',
  'Mankind',
  'Sun Pharma',
  'Torrent',
  'Troikaa Pharmaceuticals',
  'Zydus Cadila',
];

const DEFAULT_CONTACT = {
  hubAddress:
    'Block no. 52B, Panchayat Nagar-3, Ram Park Main Road, University Rd, Rajkot, Gujarat - 360005.',
  primaryPhone: '+91 99099 23130',
  secondaryPhone: '+91 93165 66894',
  email: 'info@niyanshpharma.com',
  workingHours: '9:00 AM – 9:00 PM',
  workingDays: 'Monday – Saturday',
  sundayStatus: 'Sunday: Holiday',
  lunchBreak: '2:00 PM – 4:00 PM',
};

const STATUTORY_LICENSES = [
  { key: 'dl20b', label: 'Drug License (Form 20B)', value: 'GJ-RJT-264618', copyValue: '20B GJ-RJT-264618' },
  { key: 'dl21b', label: 'Drug License (Form 21B)', value: 'GJ-RJT-264619', copyValue: '21B GJ-RJT-264619' },
  { key: 'gstin', label: 'GSTIN', value: '24BVXPP6108F2Z7', copyValue: '24BVXPP6108F2Z7' },
  { key: 'fssai', label: 'FSSAI License', value: '20726030000567', copyValue: '20726030000567' },
] as const;

function isMedicineOrProduct(name: unknown): boolean {
  if (!name || typeof name !== 'string') return true;
  const clean = name.trim();
  if (clean.length < 2 || clean.length > 32) return true;
  if (
    /\b(tab|tablets?|cap|capsules?|inj|injection|syp|syrup|drop|drops|cream|gel|soap|susp|lotion|solution|powder|spray|wash|vial|amp|mouthwash|pads?|diaper|bandage)\b/i.test(
      clean
    )
  ) {
    return true;
  }
  if (/\b\d+\s*(ml|gm|mg|mcg|iu|dt|sr|er|cr|pr|xl|ds|od|md)\b/i.test(clean)) return true;
  if (/\d+\/\d+|\(\d+/i.test(clean)) return true;
  if (/\d/.test(clean)) return true;
  return false;
}

function mergeBrandList(companies: unknown[]): string[] {
  const brandMap = new Map<string, string>();
  const add = (raw: unknown) => {
    if (isMedicineOrProduct(raw)) return;
    const clean = String(raw).trim();
    const lower = clean.toLowerCase();
    if (!brandMap.has(lower)) {
      const formatted =
        clean === clean.toUpperCase() && clean.length > 3
          ? clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase()
          : clean;
      brandMap.set(lower, formatted);
    }
  };
  SEEDED_BRANDS.forEach(add);
  companies.forEach(add);
  return Array.from(brandMap.values()).filter(Boolean).sort((a, b) => a.localeCompare(b));
}

function phoneToDialUri(phone: string): string {
  const cleaned = phone.replace(/[^\d+]/g, '');
  return `tel:${cleaned}`;
}

function phoneToDigits(phone: string): string {
  return phone.replace(/\D/g, '');
}

export default function AboutScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const headerTop = useSafeHeaderTop(10);
  const { colors, isDark } = useTheme();
  const { language } = useLanguage();

  const [productsCount, setProductsCount] = useState(500);
  const [companiesCount, setCompaniesCount] = useState(15);
  const [brandsList, setBrandsList] = useState<string[]>(SEEDED_BRANDS);
  const [contact, setContact] = useState(DEFAULT_CONTACT);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const appVersion = Constants.expoConfig?.version || '1.0.0';
  const appBuildCode =
    Platform.OS === 'ios'
      ? Constants.expoConfig?.ios?.buildNumber || '1'
      : Constants.expoConfig?.android?.versionCode || 1;

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      apiClient.get('/products', { params: { limit: 1 } }),
      apiClient.get('/products/meta/filters'),
      apiClient.get('/settings/contact'),
    ]).then(([prodRes, filtersRes, contactRes]) => {
      if (!active) return;
      if (prodRes.status === 'fulfilled') {
        const total = prodRes.value?.data?.total;
        if (typeof total === 'number' && total > 0) {
          setProductsCount(total);
        }
      }
      if (filtersRes.status === 'fulfilled') {
        const companies = filtersRes.value?.data?.companies;
        if (Array.isArray(companies) && companies.length > 0) {
          setCompaniesCount(companies.length);
          const merged = mergeBrandList(companies);
          if (merged.length > 0) setBrandsList(merged);
        }
      }
      if (contactRes.status === 'fulfilled') {
        const remote = contactRes.value?.data?.contact;
        if (remote && typeof remote === 'object') {
          setContact((prev) => ({
            hubAddress: remote.hubAddress || prev.hubAddress,
            primaryPhone: remote.primaryPhone || prev.primaryPhone,
            secondaryPhone: remote.secondaryPhone || prev.secondaryPhone,
            email: remote.email || prev.email,
            workingHours: remote.workingHours || prev.workingHours,
            workingDays: remote.workingDays || prev.workingDays,
            sundayStatus: remote.sundayStatus || prev.sundayStatus,
            lunchBreak: remote.lunchBreak || prev.lunchBreak,
          }));
        }
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const stats = useMemo(
    () => [
      {
        value: `${productsCount}+`,
        label: 'Registered Formulations',
        desc: 'Tablets, Capsules, Syrups, Injectables & Surgicals',
      },
      {
        value: '1200+',
        label: 'Retail & Hospital Clients',
        desc: 'Medical stores and healthcare institutions across Gujarat',
      },
      {
        value: `${companiesCount}+`,
        label: 'Reputed Pharma Partners',
        desc: 'Cipla, Sun Pharma, Abbott, Zydus, Daxia & more',
      },
      {
        value: '100%',
        label: 'WHO-GMP Compliance',
        desc: 'Strict regulatory quality and batch compliance',
      },
    ],
    [productsCount, companiesCount]
  );

  const coreValues = useMemo(
    () => [
      {
        icon: <ShieldCheck size={20} color={colors.primaryBlue} />,
        bg: isDark ? 'rgba(56, 189, 248, 0.14)' : 'rgba(10, 54, 92, 0.08)',
        title: '100% Genuine Medicines',
        desc: 'We enforce stringent authenticity protocols. Every batch is directly sourced from licensed pharmaceutical corporations with verified drug master files and manufacturer warranties.',
      },
      {
        icon: <Award size={20} color={colors.teal} />,
        bg: colors.badgeTealBg,
        title: 'WHO-GMP Quality Standards',
        desc: 'All distributed medicines and contract manufactured formulations comply with World Health Organization Good Manufacturing Practices (WHO-GMP) and national pharmacopeia guidelines.',
      },
      {
        icon: <Truck size={20} color={colors.primaryBlue} />,
        bg: isDark ? 'rgba(56, 189, 248, 0.14)' : 'rgba(21, 94, 149, 0.09)',
        title: 'Fast & Temperature-Controlled Dispatch',
        desc: 'Our specialized warehousing and delivery routes guarantee timely delivery to retail pharmacies, clinics, and hospitals across Rajkot, Saurashtra, and PAN India.',
      },
      {
        icon: <HeartHandshake size={20} color={colors.teal} />,
        bg: colors.badgeTealBg,
        title: 'Ethical B2B Pricing & Trade Schemes',
        desc: 'We support independent pharmacy owners and institutions with transparent PTR wholesale rates, competitive margins, volume discounts, and attractive trade scheme bonuses.',
      },
    ],
    [colors.badgeTealBg, colors.primaryBlue, colors.teal, isDark]
  );

  const infrastructureHighlights = useMemo(
    () => [
      {
        title: 'Central Distribution Hub (Rajkot)',
        desc: 'Equipped with temperature-controlled zones, high-density storage, and computerized batch-tracking inventory software for prompt picking and packing.',
      },
      {
        title: 'Contract Manufacturing Network',
        desc: 'Collaborating with state-of-the-art third-party production facilities to formulate custom tablets, capsules, dry syrups, and injectables under private labels.',
      },
      {
        title: 'Omnichannel B2B Support',
        desc: 'Instant digital order booking through our online Quick Order portal, WhatsApp automated dispatch desk, and direct phone order coordination.',
      },
      {
        title: 'Regulatory & Quality Compliance',
        desc: 'Complete statutory compliance with licensed wholesale drug storage, valid GST invoicing, and verified batch tracking.',
      },
    ],
    []
  );

  const warehouseHighlights = useMemo(
    () => [
      'Licensed wholesale drug storage & cold-chain distribution',
      'Daily dispatch routes covering Saurashtra & Gujarat',
      'Dedicated B2B account support for pharmacies',
    ],
    []
  );

  const handleBack = () => {
    triggerLightHaptic();
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/profile');
    }
  };

  const handleCopyLicense = async (key: string, label: string, copyValue: string) => {
    try {
      await Clipboard.setStringAsync(copyValue);
      triggerSuccessHaptic();
      setCopiedKey(key);
      Toast.show({
        type: 'success',
        text1: 'Copied to Clipboard',
        text2: `${label}: ${copyValue}`,
        visibilityTime: 2200,
      });
      setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 1800);
    } catch {
      Toast.show({
        type: 'error',
        text1: 'Copy Failed',
        text2: 'Could not copy license number.',
        visibilityTime: 2200,
      });
    }
  };

  const openExternal = (url: string, errorLabel: string) => {
    triggerLightHaptic();
    Linking.openURL(url).catch(() => {
      Toast.show({
        type: 'error',
        text1: errorLabel,
        text2: `Could not open ${errorLabel}.`,
        visibilityTime: 2400,
      });
    });
  };

  const handleWhatsApp = () => {
    const msg =
      language === 'gu'
        ? 'નમસ્તે નિયાંશ ફાર્મા, મારે આપની હોલસેલ અને દવા વિતરણ સેવાઓ વિશે વધુ જાણવું છે.'
        : language === 'hi'
          ? 'नमस्ते नियांश फार्मा, मुझे आपकी थोक दवा वितरण सेवाओं के बारे में अधिक जानकारी चाहिए।'
          : 'Hello Niyansh Pharma team, I would like to know more about your pharmaceutical wholesale and distribution services.';
    const digits = phoneToDigits(contact.primaryPhone) || '919909923130';
    openExternal(`https://wa.me/${digits}?text=${encodeURIComponent(msg)}`, 'WhatsApp');
  };

  const handleOpenMap = () => {
    const query = encodeURIComponent(`Niyansh Pharma, ${contact.hubAddress}`);
    openExternal(`https://www.google.com/maps/search/?api=1&query=${query}`, 'Maps');
  };

  const iconTintBg = isDark ? 'rgba(45, 212, 191, 0.14)' : 'rgba(15, 118, 110, 0.10)';
  const blueTintBg = isDark ? 'rgba(56, 189, 248, 0.14)' : 'rgba(10, 54, 92, 0.08)';

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) + 28 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero Header */}
        <View style={[styles.heroWrap, { paddingTop: headerTop, backgroundColor: colors.primaryNavy }]}>
          <NavyWaveHeader compact animateSway fadeIn />

          <View style={styles.heroTopRow}>
            <TouchableOpacity
              onPress={handleBack}
              activeOpacity={0.8}
              accessibilityLabel="Go back"
              style={styles.backBtn}
            >
              <ArrowLeft color="#FFFFFF" size={20} />
            </TouchableOpacity>
            <Text allowFontScaling={false} style={styles.heroTopLabel}>
              {language === 'gu'
                ? 'અમારા વિશે'
                : language === 'hi'
                  ? 'हमारे बारे में'
                  : 'About Us'}
            </Text>
            <View style={{ width: 38 }} />
          </View>

          <View style={styles.heroBody}>
            <Image
              source={require('../assets/splash-logo.png')}
              style={styles.heroLogo}
              contentFit="contain"
            />
            <View style={styles.heroBadge}>
              <ShieldCheck color="#5EEAD4" size={13} />
              <Text allowFontScaling={false} style={styles.heroBadgeText}>
                WHO-GMP Certified Pharmaceutical Distributor
              </Text>
            </View>
            <Text allowFontScaling={false} style={styles.heroTitle}>
              About Niyansh Pharma
            </Text>
            <Text allowFontScaling={false} style={styles.heroSubtitle}>
              Niyansh Pharma is a premier pharmaceutical wholesale distributor and stockist based in
              Rajkot, Gujarat. We bridge top pharmaceutical manufacturers with retail chemists,
              dispensaries, nursing homes, and hospitals across Western India.
            </Text>
          </View>
        </View>

        <View style={styles.contentWrap}>
          {/* 2x2 Stats Grid */}
          <View style={styles.statsGrid}>
            {stats.map((item) => (
              <View
                key={item.label}
                style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <Text allowFontScaling={false} style={[styles.statNumber, { color: colors.primaryBlue }]}>
                  {item.value}
                </Text>
                <Text allowFontScaling={false} style={[styles.statLabel, { color: colors.text }]}>
                  {item.label}
                </Text>
                <Text allowFontScaling={false} style={[styles.statDesc, { color: colors.textMuted }]}>
                  {item.desc}
                </Text>
              </View>
            ))}
          </View>

          {/* Verified Statutory Licenses Card */}
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.cardHeaderRow}>
              <View style={[styles.cardIconBox, { backgroundColor: blueTintBg }]}>
                <ShieldCheck color={colors.primaryBlue} size={20} />
              </View>
              <View style={{ flex: 1 }}>
                <Text allowFontScaling={false} style={[styles.cardTitle, { color: colors.text }]}>
                  {language === 'gu'
                    ? 'ચકાસાયેલ લાયસન્સ અને નોંધણી'
                    : language === 'hi'
                      ? 'सत्यापित लाइसेंस एवं पंजीकरण'
                      : 'Verified Statutory Licenses'}
                </Text>
                <Text allowFontScaling={false} style={[styles.cardSubtitle, { color: colors.textMuted }]}>
                  Tap any registration to copy
                </Text>
              </View>
            </View>

            <View style={styles.licenseList}>
              {STATUTORY_LICENSES.map((lic, idx) => {
                const isCopied = copiedKey === lic.key;
                const isLast = idx === STATUTORY_LICENSES.length - 1;
                return (
                  <TouchableOpacity
                    key={lic.key}
                    onPress={() => void handleCopyLicense(lic.key, lic.label, lic.copyValue)}
                    activeOpacity={0.78}
                    accessibilityLabel={`Copy ${lic.label}`}
                    style={[
                      styles.licenseRow,
                      {
                        backgroundColor: colors.surfaceAlt,
                        borderColor: isCopied ? colors.teal : colors.borderSubtle,
                        marginBottom: isLast ? 0 : 8,
                      },
                    ]}
                  >
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text allowFontScaling={false} style={[styles.licenseLabel, { color: colors.textMuted }]}>
                        {lic.label}
                      </Text>
                      <Text allowFontScaling={false} style={[styles.licenseValue, { color: colors.text }]}>
                        {lic.value}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.copyPill,
                        {
                          backgroundColor: isCopied ? colors.badgeTealBg : colors.card,
                          borderColor: isCopied ? colors.teal : colors.border,
                        },
                      ]}
                    >
                      {isCopied ? (
                        <Check color={colors.teal} size={13} />
                      ) : (
                        <Copy color={colors.textMedium} size={13} />
                      )}
                      <Text
                        allowFontScaling={false}
                        style={[styles.copyPillText, { color: isCopied ? colors.teal : colors.textMedium }]}
                      >
                        {isCopied ? 'Copied' : 'Copy'}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Business Hours & Official Contact Card */}
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.cardHeaderRow}>
              <View style={[styles.cardIconBox, { backgroundColor: iconTintBg }]}>
                <Clock color={colors.teal} size={20} />
              </View>
              <View style={{ flex: 1 }}>
                <Text allowFontScaling={false} style={[styles.cardTitle, { color: colors.text }]}>
                  {language === 'gu'
                    ? 'કામકાજના કલાકો અને સંપર્ક'
                    : language === 'hi'
                      ? 'कार्य समय और संपर्क'
                      : 'Operating Hours & Contact'}
                </Text>
                <Text allowFontScaling={false} style={[styles.cardSubtitle, { color: colors.textMuted }]}>
                  Official wholesale dispatch desk
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.infoBox,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.borderSubtle },
              ]}
            >
              <View style={styles.infoRow}>
                <Clock color={colors.primaryBlue} size={15} />
                <View style={{ flex: 1 }}>
                  <Text allowFontScaling={false} style={[styles.infoMain, { color: colors.text }]}>
                    {contact.workingHours}{' '}
                    <Text style={{ fontFamily: FONT_REGULAR, color: colors.textMuted }}>
                      ({contact.workingDays})
                    </Text>
                  </Text>
                  <Text allowFontScaling={false} style={[styles.infoSub, { color: colors.textMedium }]}>
                    {language === 'gu' ? 'લંચ બ્રેક' : language === 'hi' ? 'लंच ब्रेक' : 'Lunch Break'}:{' '}
                    {contact.lunchBreak}
                  </Text>
                  <Text allowFontScaling={false} style={[styles.infoSub, { color: colors.danger, fontFamily: FONT_SEMIBOLD }]}>
                    • {contact.sundayStatus}
                  </Text>
                </View>
              </View>

              <View style={[styles.infoDivider, { backgroundColor: colors.border }]} />

              <View style={styles.infoRow}>
                <MapPin color={colors.teal} size={15} />
                <Text allowFontScaling={false} style={[styles.infoSub, { color: colors.textMedium, flex: 1 }]}>
                  {contact.hubAddress}
                </Text>
              </View>
            </View>

            <View style={styles.contactBtnGrid}>
              <TouchableOpacity
                onPress={() => openExternal(phoneToDialUri(contact.primaryPhone), 'Phone')}
                activeOpacity={0.82}
                style={[styles.contactBtn, { backgroundColor: colors.btnPrimary, borderColor: colors.btnPrimary }]}
              >
                <PhoneCall color="#FFFFFF" size={15} />
                <Text allowFontScaling={false} numberOfLines={1} style={[styles.contactBtnText, { color: '#FFFFFF' }]}>
                  {contact.primaryPhone}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => openExternal(phoneToDialUri(contact.secondaryPhone), 'Phone')}
                activeOpacity={0.82}
                style={[styles.contactBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
              >
                <PhoneCall color={colors.primaryBlue} size={15} />
                <Text allowFontScaling={false} numberOfLines={1} style={[styles.contactBtnText, { color: colors.text }]}>
                  {contact.secondaryPhone}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleWhatsApp}
                activeOpacity={0.82}
                style={[styles.contactBtn, { backgroundColor: colors.badgeTealBg, borderColor: colors.teal }]}
              >
                <MessageSquare color={colors.teal} size={15} />
                <Text allowFontScaling={false} numberOfLines={1} style={[styles.contactBtnText, { color: colors.teal }]}>
                  WhatsApp Desk
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleOpenMap}
                activeOpacity={0.82}
                style={[styles.contactBtn, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
              >
                <MapPin color={colors.primaryBlue} size={15} />
                <Text allowFontScaling={false} numberOfLines={1} style={[styles.contactBtnText, { color: colors.text }]}>
                  Open Map
                </Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              onPress={() => openExternal(`mailto:${contact.email}`, 'Email')}
              activeOpacity={0.82}
              style={[
                styles.emailBar,
                { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
              ]}
            >
              <Mail color={colors.primaryBlue} size={16} />
              <Text allowFontScaling={false} style={[styles.emailText, { color: colors.primaryBlue }]}>
                {contact.email}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Our Background + Mission & Vision */}
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={[styles.eyebrowPill, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
              <Text allowFontScaling={false} style={[styles.eyebrowText, { color: colors.primaryBlue }]}>
                OUR BACKGROUND
              </Text>
            </View>
            <Text allowFontScaling={false} style={[styles.sectionTitle, { color: colors.text }]}>
              A Trusted Partner for Healthcare Retailers &amp; Institutions
            </Text>
            <Text allowFontScaling={false} style={[styles.bodyText, { color: colors.textMedium }]}>
              Headquartered at University Road in Rajkot, Niyansh Pharma was established with a
              singular objective: to eliminate supply-chain bottlenecks in the pharmaceutical
              distribution network by providing immediate access to genuine formulations at
              wholesale rates.
            </Text>
            <Text allowFontScaling={false} style={[styles.bodyText, { color: colors.textMedium, marginTop: 10 }]}>
              Today, our catalogue comprises an extensive range of medicinal formulations ranging
              from essential antibiotics, cardiovascular and diabetic medications, dermatology
              topicals, and critical injectables to disposable medical supplies and wellness OTC
              brands.
            </Text>

            <View style={styles.mvStack}>
              <View style={[styles.mvCard, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                <View style={styles.mvTitleRow}>
                  <Target color={colors.primaryBlue} size={17} />
                  <Text allowFontScaling={false} style={[styles.mvTitle, { color: colors.text }]}>
                    Our Mission
                  </Text>
                </View>
                <Text allowFontScaling={false} style={[styles.mvBody, { color: colors.textMedium }]}>
                  To ensure that vital, high-quality, and affordable pharmaceutical products reach
                  every patient through an efficient, transparent, and technology-driven supply
                  ecosystem.
                </Text>
              </View>

              <View
                style={[
                  styles.mvCard,
                  {
                    backgroundColor: isDark ? 'rgba(45, 212, 191, 0.08)' : 'rgba(15, 118, 110, 0.05)',
                    borderColor: isDark ? 'rgba(45, 212, 191, 0.28)' : 'rgba(15, 118, 110, 0.22)',
                  },
                ]}
              >
                <View style={styles.mvTitleRow}>
                  <Globe color={colors.teal} size={17} />
                  <Text allowFontScaling={false} style={[styles.mvTitle, { color: colors.text }]}>
                    Our Vision
                  </Text>
                </View>
                <Text allowFontScaling={false} style={[styles.mvBody, { color: colors.textMedium }]}>
                  To become Gujarat&apos;s most dependable healthcare supply-chain partner by
                  continuously innovating our logistics, inventory availability, and customer
                  service.
                </Text>
              </View>
            </View>
          </View>

          {/* Central Warehouse & Operations */}
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.cardHeaderRow}>
              <View style={[styles.cardIconBox, { backgroundColor: blueTintBg }]}>
                <Building2 color={colors.primaryBlue} size={20} />
              </View>
              <View style={{ flex: 1 }}>
                <Text allowFontScaling={false} style={[styles.cardTitle, { color: colors.text }]}>
                  Central Warehouse &amp; Operations
                </Text>
                <Text allowFontScaling={false} style={[styles.cardSubtitle, { color: colors.textMuted }]}>
                  Rajkot, Gujarat – 360005
                </Text>
              </View>
            </View>
            <Text allowFontScaling={false} style={[styles.bodyText, { color: colors.textMedium }]}>
              Conveniently located at Panchayat Nagar-3, University Road, Rajkot. Our facility
              operates with strict sanitation and climate controls ensuring all medicines retain
              their pharmacopeial potency.
            </Text>
            <View style={[styles.pillCheckList, { borderTopColor: colors.borderSubtle }]}>
              {warehouseHighlights.map((line) => (
                <View key={line} style={styles.pillCheckRow}>
                  <CheckCircle2 color={colors.teal} size={15} />
                  <Text allowFontScaling={false} style={[styles.pillCheckText, { color: colors.textMedium }]}>
                    {line}
                  </Text>
                </View>
              ))}
            </View>
          </View>

          {/* 4 Core Values */}
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text allowFontScaling={false} style={[styles.sectionTitle, { color: colors.text }]}>
              Why Healthcare Providers Choose Us
            </Text>
            <Text allowFontScaling={false} style={[styles.cardSubtitle, { color: colors.textMuted, marginBottom: 14 }]}>
              We uphold the highest benchmarks in pharmaceutical distribution, trade terms, and
              client care.
            </Text>
            <View style={{ gap: 10 }}>
              {coreValues.map((val) => (
                <View
                  key={val.title}
                  style={[styles.valueRow, { backgroundColor: colors.surfaceAlt, borderColor: colors.borderSubtle }]}
                >
                  <View style={[styles.valueIconBox, { backgroundColor: val.bg }]}>
                    {val.icon}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text allowFontScaling={false} style={[styles.valueTitle, { color: colors.text }]}>
                      {val.title}
                    </Text>
                    <Text allowFontScaling={false} style={[styles.valueDesc, { color: colors.textMedium }]}>
                      {val.desc}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          </View>

          {/* 4 Infrastructure & Capabilities */}
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text allowFontScaling={false} style={[styles.sectionTitle, { color: colors.text }]}>
              Infrastructure &amp; Trade Capabilities
            </Text>
            <Text allowFontScaling={false} style={[styles.cardSubtitle, { color: colors.textMuted, marginBottom: 14 }]}>
              End-to-end supply solutions designed to support modern healthcare logistics.
            </Text>
            <View style={{ gap: 10 }}>
              {infrastructureHighlights.map((inf, idx) => (
                <View
                  key={inf.title}
                  style={[styles.infraRow, { backgroundColor: colors.surfaceAlt, borderColor: colors.borderSubtle }]}
                >
                  <View style={[styles.infraIndexBox, { backgroundColor: colors.badgeTealBg }]}>
                    <Text allowFontScaling={false} style={[styles.infraIndexText, { color: colors.teal }]}>
                      {idx + 1}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text allowFontScaling={false} style={[styles.valueTitle, { color: colors.primaryBlue }]}>
                      {inf.title}
                    </Text>
                    <Text allowFontScaling={false} style={[styles.valueDesc, { color: colors.textMedium }]}>
                      {inf.desc}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          </View>

          {/* Partner Brands Network */}
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text allowFontScaling={false} style={[styles.sectionTitle, { color: colors.text }]}>
              Our Brand Network
            </Text>
            <Text allowFontScaling={false} style={[styles.cardSubtitle, { color: colors.textMuted, marginBottom: 14 }]}>
              Authorised distribution partner for India&apos;s most trusted pharmaceutical
              manufacturers.
            </Text>
            <View style={styles.brandsWrap}>
              {brandsList.slice(0, 36).map((brand) => (
                <View
                  key={brand}
                  style={[
                    styles.brandPill,
                    { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                  ]}
                >
                  <Building2 color={colors.teal} size={12} />
                  <Text allowFontScaling={false} style={[styles.brandPillText, { color: colors.text }]}>
                    {brand}
                  </Text>
                </View>
              ))}
            </View>
          </View>

          {/* Footer */}
          <View style={styles.footer}>
            <Text allowFontScaling={false} style={[styles.footerLine, { color: colors.textMuted }]}>
              Niyansh Pharma • v{appVersion} (Build {appBuildCode})
            </Text>
            <Text allowFontScaling={false} style={[styles.footerSub, { color: colors.textMuted }]}>
              Care • Quality • Trust • Rajkot, Gujarat
            </Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  heroWrap: {
    overflow: 'hidden',
    paddingHorizontal: 16,
    paddingBottom: 26,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTopLabel: {
    fontFamily: FONT_SEMIBOLD,
    fontSize: 15,
    color: '#FFFFFF',
  },
  heroBody: {
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  heroLogo: {
    width: 148,
    height: 46,
    marginBottom: 12,
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: 'rgba(13, 148, 136, 0.24)',
    borderWidth: 1,
    borderColor: 'rgba(94, 234, 212, 0.35)',
    marginBottom: 12,
  },
  heroBadgeText: {
    fontFamily: FONT_BOLD,
    fontSize: 10.5,
    color: '#5EEAD4',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  heroTitle: {
    fontFamily: FONT_BOLD,
    fontSize: 22,
    color: '#FFFFFF',
    textAlign: 'center',
    marginBottom: 8,
  },
  heroSubtitle: {
    fontFamily: FONT_REGULAR,
    fontSize: 13,
    lineHeight: 20,
    color: '#E2E8F0',
    textAlign: 'center',
  },
  contentWrap: {
    paddingHorizontal: 14,
    paddingTop: 14,
    gap: 12,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  statCard: {
    width: '48.4%',
    flexGrow: 1,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    alignItems: 'center',
  },
  statNumber: {
    fontFamily: FONT_BOLD,
    fontSize: 24,
    lineHeight: 28,
  },
  statLabel: {
    fontFamily: FONT_BOLD,
    fontSize: 12.5,
    textAlign: 'center',
    marginTop: 4,
  },
  statDesc: {
    fontFamily: FONT_REGULAR,
    fontSize: 11,
    lineHeight: 15,
    textAlign: 'center',
    marginTop: 3,
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  cardIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: {
    fontFamily: FONT_BOLD,
    fontSize: 15,
  },
  cardSubtitle: {
    fontFamily: FONT_REGULAR,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2,
  },
  licenseList: {
    marginTop: 2,
  },
  licenseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  licenseLabel: {
    fontFamily: FONT_SEMIBOLD,
    fontSize: 11,
    marginBottom: 2,
  },
  licenseValue: {
    fontFamily: FONT_BOLD,
    fontSize: 13.5,
    letterSpacing: 0.3,
  },
  copyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  copyPillText: {
    fontFamily: FONT_SEMIBOLD,
    fontSize: 11.5,
  },
  infoBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginBottom: 12,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  infoMain: {
    fontFamily: FONT_BOLD,
    fontSize: 13,
    marginBottom: 2,
  },
  infoSub: {
    fontFamily: FONT_REGULAR,
    fontSize: 12,
    lineHeight: 18,
  },
  infoDivider: {
    height: 1,
    marginVertical: 10,
  },
  contactBtnGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  contactBtn: {
    width: '48.6%',
    flexGrow: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  contactBtnText: {
    fontFamily: FONT_BOLD,
    fontSize: 12,
  },
  emailBar: {
    marginTop: 8,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 12,
  },
  emailText: {
    fontFamily: FONT_BOLD,
    fontSize: 13,
  },
  eyebrowPill: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    marginBottom: 10,
  },
  eyebrowText: {
    fontFamily: FONT_BOLD,
    fontSize: 10,
    letterSpacing: 0.7,
  },
  sectionTitle: {
    fontFamily: FONT_BOLD,
    fontSize: 16.5,
    lineHeight: 22,
    marginBottom: 8,
  },
  bodyText: {
    fontFamily: FONT_REGULAR,
    fontSize: 13,
    lineHeight: 20,
  },
  mvStack: {
    gap: 10,
    marginTop: 14,
  },
  mvCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 13,
  },
  mvTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 6,
  },
  mvTitle: {
    fontFamily: FONT_BOLD,
    fontSize: 14,
  },
  mvBody: {
    fontFamily: FONT_REGULAR,
    fontSize: 12.5,
    lineHeight: 19,
  },
  pillCheckList: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    gap: 8,
  },
  pillCheckRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pillCheckText: {
    fontFamily: FONT_REGULAR,
    fontSize: 12.5,
    flex: 1,
    lineHeight: 18,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  valueIconBox: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  valueTitle: {
    fontFamily: FONT_BOLD,
    fontSize: 13.5,
    marginBottom: 3,
  },
  valueDesc: {
    fontFamily: FONT_REGULAR,
    fontSize: 12,
    lineHeight: 18,
  },
  infraRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  infraIndexBox: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infraIndexText: {
    fontFamily: FONT_BOLD,
    fontSize: 13.5,
  },
  brandsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  brandPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  brandPillText: {
    fontFamily: FONT_SEMIBOLD,
    fontSize: 11.5,
  },
  footer: {
    alignItems: 'center',
    paddingVertical: 14,
    gap: 3,
  },
  footerLine: {
    fontFamily: FONT_SEMIBOLD,
    fontSize: 12,
  },
  footerSub: {
    fontFamily: FONT_REGULAR,
    fontSize: 11.5,
  },
});
