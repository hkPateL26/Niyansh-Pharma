import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Keyboard,
  LayoutChangeEvent,
  Platform,
  Linking,
  Share,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Toast from 'react-native-toast-message';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NavyWaveHeader, useSafeHeaderTop } from '../src/components/NavyWaveHeader';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import * as DocumentPicker from 'expo-document-picker';
import * as Clipboard from 'expo-clipboard';
import * as Speech from 'expo-speech';
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition';
import { Modal, Portal, Surface } from 'react-native-paper';
import {
  ArrowLeft,
  Sparkles,
  Send,
  Plus,
  Package,
  Lock,
  History,
  RotateCcw,
  MessageCircle,
  Camera,
  Mic,
  MicOff,
  X,
  Volume2,
  VolumeX,
  ThumbsUp,
  ThumbsDown,
  ShoppingBag,
  Check,
  Minus,
  Receipt,
  Truck,
  FileText,
  Trash2,
  Copy,
  Share2,
  Square,
} from 'lucide-react-native';
import { apiClient, getApiBaseUrl, getClientIdentityHeaders } from '../src/api/client';
import { useTheme } from '../src/context/ThemeContext';
import { useLanguage } from '../src/context/LanguageContext';
import { useAuth } from '../src/context/AuthContext';
import { useDialog } from '../src/context/DialogContext';
import { useCartStore } from '../src/store/useCartStore';
import { formatCurrency } from '../src/shared/formatters';
import { getEffectiveMrp, getEffectivePtr, getStockBoxCount, ProductLike } from '../src/shared/pricing';
import { triggerLightHaptic, triggerSuccessHaptic, triggerWarningHaptic } from '../src/utils/haptics';

const FONT_REGULAR = 'PlusJakartaSans_400Regular';
const FONT_SEMIBOLD = 'PlusJakartaSans_600SemiBold';
const FONT_BOLD = 'PlusJakartaSans_700Bold';

const STORAGE_SESSIONS_KEY = 'niyanshu_chat_sessions_v1';
const WHATSAPP_SUPPORT_URL = 'https://wa.me/919909923130';

interface OrderSummaryItem {
  _id?: string;
  orderNumber: string;
  orderStatus: string;
  grandTotal: number;
  paymentStatus: string;
  trackingId?: string;
  itemsCount?: number;
  topItems?: string[];
}

interface LedgerSummaryItem {
  shopName?: string;
  isBillingHold?: boolean;
  outstandingBalance?: number;
  totalPaid?: number;
  creditLimit?: number;
}

interface SlipItemEntry {
  requestedName: string;
  quantity?: number;
  matchedProduct?: ProductLike & { _id?: string; inStock?: boolean; stockQuantity?: number };
}

interface CartActionItem {
  product: ProductLike & { _id?: string };
  quantity?: number;
}

interface ChatMsg {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  imageUri?: string;
  suggestedProducts?: (ProductLike & {
    _id?: string;
    company?: string;
    brand?: string;
    form?: string;
    packing?: string;
    inStock?: boolean;
    stockQuantity?: number;
  })[];
  orderSummaries?: OrderSummaryItem[];
  ledgerSummary?: LedgerSummaryItem | null;
  slipItems?: SlipItemEntry[];
  followUpSuggestions?: string[];
}

interface SavedSession {
  id: string;
  title: string;
  updatedAt: string;
  messages: ChatMsg[];
}

function createSessionId() {
  return `niyanshu_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

// --- Lightweight Markdown & Table Renderer (Gemini / ChatGPT style) ---
function renderInlineRichText(
  text: string,
  baseColor: string,
  accentBg: string,
  linkColor: string
) {
  const tokenRegex =
    /(\*\*.*?\*\*|`[^`]+`|https?:\/\/[^\s)]+|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}|\+91[\s-]?\d{5}[\s-]?\d{5}|\+91\d{10})/g;
  const parts = text.split(tokenRegex);
  return parts.map((part, idx) => {
    if (!part) return null;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <Text key={idx} style={{ fontFamily: FONT_BOLD, color: baseColor }}>
          {part.slice(2, -2)}
        </Text>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <Text
          key={idx}
          style={{
            fontFamily: FONT_SEMIBOLD,
            backgroundColor: accentBg,
            color: baseColor,
          }}
        >
          {` ${part.slice(1, -1)} `}
        </Text>
      );
    }
    if (/^https?:\/\//i.test(part)) {
      return (
        <Text
          key={idx}
          onPress={() => Linking.openURL(part).catch(() => {})}
          style={{ fontFamily: FONT_SEMIBOLD, color: linkColor, textDecorationLine: 'underline' }}
        >
          {part}
        </Text>
      );
    }
    if (/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(part)) {
      return (
        <Text
          key={idx}
          onPress={() => Linking.openURL(`mailto:${part}`).catch(() => {})}
          style={{ fontFamily: FONT_SEMIBOLD, color: linkColor }}
        >
          {part}
        </Text>
      );
    }
    if (/^\+91[\s-]?\d{5}[\s-]?\d{5}$/.test(part) || /^\+91\d{10}$/.test(part)) {
      const tel = part.replace(/[\s-]/g, '');
      return (
        <Text
          key={idx}
          onPress={() => Linking.openURL(`tel:${tel}`).catch(() => {})}
          style={{ fontFamily: FONT_SEMIBOLD, color: linkColor }}
        >
          {part}
        </Text>
      );
    }
    return (
      <Text key={idx} style={{ fontFamily: FONT_REGULAR, color: baseColor }}>
        {part}
      </Text>
    );
  });
}

function isTableSeparator(line: string) {
  const t = (line || '').trim();
  if (!t.includes('|') && !t.includes('-')) return false;
  const cells = t
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
  return cells.length >= 2 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function parseTableRow(line: string) {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}

function MarkdownMessage({
  text,
  textColor,
  borderColor,
  surfaceAlt,
  cardBg,
  linkColor,
}: {
  text: string;
  textColor: string;
  borderColor: string;
  surfaceAlt: string;
  cardBg: string;
  linkColor: string;
}) {
  const { colors } = useTheme();
  if (!text) return null;
  const lines = text.split('\n');
  const blocks: Array<
    | { type: 'table'; headers: string[]; rows: string[][] }
    | { type: 'heading'; text: string }
    | { type: 'bullet'; text: string }
    | { type: 'line'; text: string }
  > = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();
    if (line.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = parseTableRow(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') {
        rows.push(parseTableRow(lines[i]));
        i++;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }
    if (/^#{1,3}\s+/.test(trimmed)) {
      blocks.push({ type: 'heading', text: trimmed.replace(/^#{1,3}\s+/, '') });
      i++;
      continue;
    }
    if (/^[-*•]\s+/.test(trimmed)) {
      blocks.push({ type: 'bullet', text: trimmed.replace(/^[-*•]\s+/, '') });
      i++;
      continue;
    }
    blocks.push({ type: 'line', text: line });
    i++;
  }

  return (
    <View style={{ width: '100%', gap: 6 }}>
      {blocks.map((block, bIdx) => {
        if (block.type === 'table') {
          if (block.headers.length >= 4) {
            return (
              <View key={bIdx} style={{ width: '100%', gap: 8, marginVertical: 4 }}>
                {block.rows.map((row, rIdx) => (
                  <View
                    key={rIdx}
                    style={[styles.mobileTableCard, { borderColor, backgroundColor: cardBg }]}
                  >
                    <View style={[styles.mobileTableCardHeader, { backgroundColor: colors.btnPrimaryBlue }]}>
                      <Text allowFontScaling={false} style={styles.mobileTableCardTitle}>
                        {row[0] || `${block.headers[0]} #${rIdx + 1}`}
                      </Text>
                    </View>
                    <View style={{ padding: 10, gap: 5 }}>
                      {block.headers.slice(1).map((hdr, cIdx) => (
                        <View key={cIdx} style={styles.mobileTableKvRow}>
                          <Text allowFontScaling={false} style={[styles.mobileTableKey, { color: linkColor }]}>
                            {hdr}
                          </Text>
                          <Text style={[styles.mobileTableVal, { color: textColor }]}>
                            {row[cIdx + 1] || '-'}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>
                ))}
              </View>
            );
          }

          return (
            <ScrollView
              key={bIdx}
              horizontal
              showsHorizontalScrollIndicator={false}
              style={[styles.tableWrap, { borderColor, backgroundColor: cardBg }]}
            >
              <View>
                <View style={[styles.tableHeaderRow, { backgroundColor: colors.btnPrimaryBlue }]}>
                  {block.headers.map((h, hIdx) => (
                    <Text key={hIdx} allowFontScaling={false} style={styles.tableHeaderCell}>
                      {h}
                    </Text>
                  ))}
                </View>
                {block.rows.map((row, rIdx) => (
                  <View
                    key={rIdx}
                    style={[
                      styles.tableBodyRow,
                      {
                        borderTopColor: borderColor,
                        backgroundColor: rIdx % 2 === 1 ? surfaceAlt : cardBg,
                      },
                    ]}
                  >
                    {row.map((cell, cIdx) => (
                      <Text key={cIdx} style={[styles.tableBodyCell, { color: textColor }]}>
                        {cell}
                      </Text>
                    ))}
                  </View>
                ))}
              </View>
            </ScrollView>
          );
        }
        if (block.type === 'heading') {
          return (
            <Text key={bIdx} style={[styles.mdHeading, { color: textColor }]}>
              {block.text}
            </Text>
          );
        }
        if (block.type === 'bullet') {
          return (
            <View key={bIdx} style={styles.bulletRow}>
              <Text style={[styles.bulletDot, { color: linkColor }]}>•</Text>
              <Text style={[styles.aiBodyText, { flex: 1, color: textColor }]}>
                {renderInlineRichText(block.text, textColor, surfaceAlt, linkColor)}
              </Text>
            </View>
          );
        }
        if (!block.text.trim()) {
          return <View key={bIdx} style={{ height: 4 }} />;
        }
        return (
          <Text key={bIdx} style={[styles.aiBodyText, { color: textColor }]}>
            {renderInlineRichText(block.text, textColor, surfaceAlt, linkColor)}
          </Text>
        );
      })}
    </View>
  );
}

function detectQueryLanguageHint(query: string, appLang: string): 'gu' | 'hi' | 'auto' {
  const txt = (query || '').trim();
  if (/[\u0A80-\u0AFF]/.test(txt)) return 'gu';
  if (
    /\b(tav|dava|mate|mne|mane|su|shu|che|chhe|aave|nathi|nthi|kem|kyare|ketla|ketli|bhav|hoy|hoi|karo|aap|aapo|bhai|saru|dukhavo|sardi|khansi|pet|mathu|dawa|dawai|karvu|bnav|thay|tamne|maru|mara|kevi|rite|chho|cho|batavo|kaho|juo|levu|tamaro|tamaru|gujarati)\b/i.test(
      txt
    )
  ) {
    return 'gu';
  }
  if (/[\u0900-\u097F]/.test(txt)) return 'hi';
  if (
    /\b(bukhar|dawai|mujhe|kya|hai|hain|kaise|kitna|kitne|dard|batao|dikhao|chahiye|mera|meri|kab|aayega|nahi|hindi)\b/i.test(
      txt
    )
  ) {
    return 'hi';
  }
  if (appLang === 'gu') return 'gu';
  if (appLang === 'hi') return 'hi';
  return 'auto';
}

function localizeFallbackReply(rawReply: string, langHint: 'gu' | 'hi' | 'auto'): string {
  if (!rawReply) return rawReply;
  if (langHint === 'gu' && !/[\u0A80-\u0AFF]/.test(rawReply)) {
    let out = rawReply;
    out = out.replace(/### Fever \(Pyrexia\)/gi, '### તાવ (Fever)');
    out = out.replace(
      /\*\*Fever \(Pyrexia\)\*\* is a temporary rise in body temperature[^.]*\./gi,
      '**તાવ (Fever)** એ શરીરના તાપમાનમાં થતો વધારો છે, જે સામાન્ય રીતે વાયરલ કે બેક્ટેરિયલ ઇન્ફેક્શન સામે શરીરની પ્રતિક્રિયાને કારણે થાય છે.'
    );
    out = out.replace(
      /In pharmaceutical care, \*\*antipyretic\*\* formulations[^.]*\./gi,
      'ફાર્મા સારવારમાં તાવ અને દુખાવા માટે **Paracetamol (Acetaminophen)** જેવી એન્ટિપાયરેટિક દવાઓનો ઉપયોગ થાય છે.'
    );
    out = out.replace(
      /• \*\*Common Active Ingredients \/ Therapeutic Classes:\*\*/gi,
      '• **મુખ્ય સક્રિય ઘટકો / સોલ્ટ:**'
    );
    out = out.replace(
      /Here are \*\*(\d+) relevant formulations\*\* available in the \*\*Niyansh Pharma\*\* live catalog:/gi,
      '**નિયાંશ ફાર્મા (Niyansh Pharma)** ના લાઇવ કેટલોગમાંથી ઉપલબ્ધ **$1 સંબંધિત દવાઓ**:'
    );
    out = out.replace(
      /Here is a sample of \*\*(\d+) featured in-stock items\*\*[^:]*:/gi,
      'અમારા લાઇવ કેટલોગમાંથી **$1 ઉપલબ્ધ દવાઓ**:'
    );
    out = out.replace(
      /\*Note: Sign in with an approved Niyansh Pharma chemist account[^*]*\*/gi,
      '*નોંધ: હોલસેલ PTR ભાવ, ચોક્કસ સ્ટોક અને બેચ વિગતો જોવા માટે તમારા મંજૂર કેમિસ્ટ એકાઉન્ટથી લોગિન કરો (અથવા +91 99099 23130 / +91 93165 66894 પર સંપર્ક કરો).*'
    );
    out = out.replace(
      /\*\*Medical Safety Notice:\*\*[^*]*\*Niyanshu cannot prescribe[^*]*\*/gi,
      '**તબીબી સલાહ નોંધ:** *નિયાંશુ દવાઓ લખી શકતું નથી અથવા ડોઝ સૂચવી શકતું નથી — કોઈપણ દવા લેતા પહેલાં ડૉક્ટર અથવા રજિસ્ટર્ડ ફાર્માસિસ્ટની સલાહ લો.*'
    );
    out = out.replace(
      /I currently don't have verified information about this\. Please contact the Niyansh Pharma team for assistance\./gi,
      'હાલમાં આ વિષય પર ચકાસાયેલ માહિતી ઉપલબ્ધ નથી. કૃપા કરીને નિયાંશ ફાર્માની ટીમનો સંપર્ક કરો.'
    );
    out = out.replace(
      /I could not find an exact match for your query in Niyansh Pharma's live catalog[^.]*\./gi,
      'નિયાંશ ફાર્માના લાઇવ કેટલોગમાં તમારી શોધ મુજબ સીધી દવા મળી નથી.'
    );
    out = out.replace(
      /You can try searching by generic salt[^.]*\./gi,
      'તમે દવાના સોલ્ટ (જેમ કે *Paracetamol*, *Pantoprazole*, *Azithromycin*) અથવા લક્ષણ લખીને ફરી શોધી શકો છો, અથવા **+91 99099 23130** પર સંપર્ક કરો.'
    );
    return out;
  }
  if (langHint === 'hi' && !/[\u0900-\u097F]/.test(rawReply)) {
    let out = rawReply;
    out = out.replace(/### Fever \(Pyrexia\)/gi, '### बुखार (Fever)');
    out = out.replace(
      /Here are \*\*(\d+) relevant formulations\*\* available in the \*\*Niyansh Pharma\*\* live catalog:/gi,
      '**नियांश फार्मा (Niyansh Pharma)** के लाइव कैटलॉग में उपलब्ध **$1 संबंधित दवाइयाँ**:'
    );
    out = out.replace(
      /\*Note: Sign in with an approved Niyansh Pharma chemist account[^*]*\*/gi,
      '*नोट: होलसेल PTR मूल्य और सटीक स्टॉक देखने के लिए अपने स्वीकृत केमिस्ट खाते से लॉगिन करें (या +91 99099 23130 पर संपर्क करें)।*'
    );
    out = out.replace(
      /\*\*Medical Safety Notice:\*\*[^*]*\*Niyanshu cannot prescribe[^*]*\*/gi,
      '**चिकित्सा सुरक्षा सूचना:** *नियांशु दवाइयाँ नहीं लिख सकता — कोई भी दवा लेने से पहले डॉक्टर या पंजीकृत फार्मासिस्ट से सलाह लें।*'
    );
    return out;
  }
  return rawReply;
}

export default function AiAssistantScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const { language, t } = useLanguage();
  const { user, token, isAuthenticated } = useAuth();
  const { showDialog } = useDialog();
  const addItem = useCartStore((s) => s.addToCart);

  const isApprovedChemist = Boolean(
    isAuthenticated &&
      (user?.role === 'admin' ||
        user?.role === 'superadmin' ||
        user?.isApproved === true ||
        user?.status === 'approved')
  );

  const makeWelcomeMsg = useCallback((): ChatMsg => {
    return {
      id: `welcome_${Date.now()}`,
      role: 'assistant',
      text: isApprovedChemist
        ? 'Namaste! I am **Ask Niyansh (Niyanshu)**. Ask me about live wholesale PTR, trade schemes, order tracking, outstanding ledger, or scan a medicine slip.'
        : 'Namaste! I am **Ask Niyansh (Niyanshu)**. Ask me about Niyansh Pharma products, MRP, trade schemes, or scan a medicine slip. Sign in as an approved chemist for live PTR, orders, and ledger.',
    };
  }, [isApprovedChemist]);

  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);
  const userStoppedRef = useRef(false);
  const baseHeightRef = useRef<number>(0);

  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [needsManualKbOffset, setNeedsManualKbOffset] = useState(false);

  const [sessionId, setSessionId] = useState<string>(() => createSessionId());
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [statusLabel, setStatusLabel] = useState('');
  const [messages, setMessages] = useState<ChatMsg[]>(() => [makeWelcomeMsg()]);
  const [attachedImage, setAttachedImage] = useState<{ uri: string; base64: string; mime: string } | null>(null);
  const [attachedDoc, setAttachedDoc] = useState<{ name: string; url: string } | null>(null);
  const [uploadingAttach, setUploadingAttach] = useState(false);

  const [isRecording, setIsRecording] = useState(false);
  const [voiceLang, setVoiceLang] = useState<'gu-IN' | 'hi-IN' | 'en-IN'>(() =>
    language === 'gu' ? 'gu-IN' : language === 'hi' ? 'hi-IN' : 'en-IN'
  );

  useEffect(() => {
    const showSub = Keyboard.addListener('keyboardDidShow', (e) => {
      setKeyboardHeight(e.endCoordinates?.height || 0);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 90);
    });
    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      setKeyboardHeight(0);
      setNeedsManualKbOffset(false);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  const handleRootLayout = (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    if (keyboardHeight === 0) {
      if (h > baseHeightRef.current) baseHeightRef.current = h;
      setNeedsManualKbOffset(false);
    } else if (baseHeightRef.current > 0) {
      // If Android edge-to-edge did NOT shrink root height when keyboard opened, pad manually
      setNeedsManualKbOffset(h >= baseHeightRef.current - 60);
    }
  };

  useSpeechRecognitionEvent('result', (event) => {
    const transcript = event.results?.[0]?.transcript;
    if (transcript) {
      setInput(transcript);
    }
  });

  useSpeechRecognitionEvent('end', () => {
    setIsRecording(false);
  });

  useSpeechRecognitionEvent('error', () => {
    setIsRecording(false);
  });

  const [productQtys, setProductQtys] = useState<Record<string, number>>({});
  const [addedIds, setAddedIds] = useState<Record<string, boolean>>({});
  const [bulkAddedCounts, setBulkAddedCounts] = useState<Record<string, number>>({});
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [feedbackMap, setFeedbackMap] = useState<Record<string, 'up' | 'down'>>({});

  const [historyVisible, setHistoryVisible] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [savedSessions, setSavedSessions] = useState<SavedSession[]>([]);

  const quickChips = isApprovedChemist
    ? [
        'Check my recent orders',
        'Check my ledger balance',
        'Show products with trade schemes',
        'What products do you offer?',
        'How can I contact your company?',
      ]
    : [
        'What is Niyansh Pharma?',
        'What products do you offer?',
        'Show products with trade schemes',
        'How can I become a supplier?',
        'How can I contact your company?',
      ];

  // Persist sessions locally in AsyncStorage
  useEffect(() => {
    const hasUserTurn = messages.some((m) => m.role === 'user');
    if (!hasUserTurn) return;
    const firstUser = messages.find((m) => m.role === 'user');
    const title = (firstUser?.text || 'Conversation').slice(0, 48);
    const compactMsgs = messages.slice(-30).map((m) => ({ ...m, imageUri: undefined }));

    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_SESSIONS_KEY);
        const prev: SavedSession[] = raw ? JSON.parse(raw) : [];
        const filtered = Array.isArray(prev) ? prev.filter((s) => s.id !== sessionId) : [];
        const next = [{ id: sessionId, title, updatedAt: new Date().toISOString(), messages: compactMsgs }, ...filtered].slice(0, 15);
        await AsyncStorage.setItem(STORAGE_SESSIONS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
    })();
  }, [messages, sessionId]);

  useEffect(() => {
    return () => {
      xhrRef.current?.abort();
      Speech.stop();
    };
  }, []);

  const loadHistoryDrawer = async () => {
    triggerLightHaptic();
    setHistoryVisible(true);
    setHistoryLoading(true);
    try {
      const raw = await AsyncStorage.getItem(STORAGE_SESSIONS_KEY);
      const localList: SavedSession[] = raw ? JSON.parse(raw) : [];
      let merged = Array.isArray(localList) ? localList : [];

      if (isAuthenticated && token) {
        const res = await apiClient
          .get('/ai/history/my-sessions', { headers: { Authorization: `Bearer ${token}` } })
          .catch(() => null);
        const serverSessions = res?.data?.sessions;
        if (Array.isArray(serverSessions) && serverSessions.length > 0) {
          const mapped: SavedSession[] = serverSessions.map(
            (s: { id: string; title?: string; updatedAt?: string; messages?: Array<{ id?: string; sender?: string; text?: string; suggestedProducts?: ChatMsg['suggestedProducts']; orderSummaries?: OrderSummaryItem[]; ledgerSummary?: LedgerSummaryItem | null }> }) => ({
              id: s.id,
              title: s.title || 'Conversation',
              updatedAt: s.updatedAt || new Date().toISOString(),
              messages: (s.messages || []).map((m, idx) => ({
                id: m.id || `${s.id}_${idx}`,
                role: m.sender === 'user' ? 'user' : 'assistant',
                text: m.text || '',
                suggestedProducts: m.suggestedProducts || [],
                orderSummaries: m.orderSummaries || [],
                ledgerSummary: m.ledgerSummary || null,
              })),
            })
          );
          const mapById = new Map<string, SavedSession>();
          for (const item of [...mapped, ...merged]) {
            if (!mapById.has(item.id)) mapById.set(item.id, item);
          }
          merged = Array.from(mapById.values()).slice(0, 15);
        }
      }
      setSavedSessions(merged);
    } finally {
      setHistoryLoading(false);
    }
  };

  const handleDeleteSession = async (id: string) => {
    triggerLightHaptic();
    setSavedSessions((prev) => prev.filter((s) => s.id !== id));
    try {
      const raw = await AsyncStorage.getItem(STORAGE_SESSIONS_KEY);
      const prev: SavedSession[] = raw ? JSON.parse(raw) : [];
      const next = prev.filter((s) => s.id !== id);
      await AsyncStorage.setItem(STORAGE_SESSIONS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    apiClient
      .delete(`/ai/history/${encodeURIComponent(id)}`, token ? { headers: { Authorization: `Bearer ${token}` } } : undefined)
      .catch(() => {});
  };

  const handleNewChat = () => {
    triggerLightHaptic();
    xhrRef.current?.abort();
    setStreaming(false);
    setStatusLabel('');
    setAttachedImage(null);
    setSessionId(createSessionId());
    setMessages([makeWelcomeMsg()]);
  };

  const handleResetChat = () => {
    triggerLightHaptic();
    const oldId = sessionId;
    handleNewChat();
    apiClient
      .delete(`/ai/history/${encodeURIComponent(oldId)}`, token ? { headers: { Authorization: `Bearer ${token}` } } : undefined)
      .catch(() => {});
  };

  const handlePickAttachment = () => {
    triggerLightHaptic();
    showDialog({
      variant: 'picker',
      icon: 'upload',
      title: 'Attach Slip / Document',
      message: 'Choose what you want to scan or attach',
      cancelText: 'Cancel',
      options: [
        {
          label: 'Camera Photo',
          subtitle: 'Scan handwritten slip with camera',
          icon: 'camera',
          onPress: () => pickAndCompress('camera'),
        },
        {
          label: 'Gallery Image',
          subtitle: 'Choose slip photo from gallery',
          icon: 'gallery',
          onPress: () => pickAndCompress('gallery'),
        },
        {
          label: 'Document / PDF',
          subtitle: 'Attach PDF invoice or order sheet',
          icon: 'pdf',
          onPress: () => pickPdfDocument(),
        },
      ],
    });
  };

  const pickPdfDocument = async () => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/*'],
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets?.[0]) return;
      const asset = picked.assets[0];
      if (asset.mimeType?.startsWith('image/')) {
        const manipulated = await ImageManipulator.manipulateAsync(
          asset.uri,
          [{ resize: { width: 1280 } }],
          { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG, base64: true }
        );
        if (manipulated.base64) {
          setAttachedImage({ uri: manipulated.uri, base64: manipulated.base64, mime: 'image/jpeg' });
          setAttachedDoc(null);
        }
        return;
      }
      setUploadingAttach(true);
      const formData = new FormData();
      formData.append('file', {
        uri: asset.uri,
        name: asset.name || `slip_${Date.now()}.pdf`,
        type: asset.mimeType || 'application/pdf',
      } as unknown as Blob);
      const upRes = await apiClient.post('/users/upload-doc', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const url = upRes.data?.url || upRes.data?.fileUrl || upRes.data?.path || '';
      setAttachedDoc({ name: asset.name || 'Document.pdf', url });
      setAttachedImage(null);
      triggerSuccessHaptic();
    } catch {
      Toast.show({
        type: 'error',
        text1: 'Upload Error',
        text2: 'Could not attach document. Please try again.',
        visibilityTime: 3000,
      });
    } finally {
      setUploadingAttach(false);
    }
  };

  const toggleVoiceRecording = async () => {
    triggerLightHaptic();
    if (isRecording) {
      try {
        ExpoSpeechRecognitionModule.stop();
      } catch {
        // ignore
      }
      setIsRecording(false);
      return;
    }
    try {
      const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!perm.granted) {
        Toast.show({
          type: 'error',
          text1: 'Microphone Permission',
          text2: 'Please allow Microphone & Speech permission to use voice typing.',
          visibilityTime: 3000,
        });
        return;
      }
      setIsRecording(true);
      ExpoSpeechRecognitionModule.start({
        lang: voiceLang,
        interimResults: true,
        continuous: false,
      });
    } catch {
      setIsRecording(false);
      Toast.show({
        type: 'info',
        text1: 'Voice Typing',
        text2: 'Speech recognition is not available on this device.',
        visibilityTime: 3000,
      });
    }
  };

  const cycleVoiceLang = () => {
    triggerLightHaptic();
    setVoiceLang((prev) => (prev === 'gu-IN' ? 'hi-IN' : prev === 'hi-IN' ? 'en-IN' : 'gu-IN'));
  };

  const pickAndCompress = async (source: 'camera' | 'gallery') => {
    try {
      const perm =
        source === 'camera'
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        Toast.show({
          type: 'error',
          text1: 'Permission Required',
          text2: 'Please allow camera/gallery access to scan slips.',
          visibilityTime: 3000,
        });
        return;
      }
      const res =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 })
          : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
      if (res.canceled || !res.assets?.[0]) return;

      const manipulated = await ImageManipulator.manipulateAsync(
        res.assets[0].uri,
        [{ resize: { width: 1280 } }],
        { compress: 0.7, format: ImageManipulator.SaveFormat.JPEG, base64: true }
      );

      if (!manipulated.base64) return;
      if (manipulated.base64.length > 5.4 * 1024 * 1024) {
        Toast.show({
          type: 'error',
          text1: 'Image too large',
          text2: 'Please choose a smaller image (under 4 MB).',
          visibilityTime: 3000,
        });
        return;
      }
      setAttachedImage({
        uri: manipulated.uri,
        base64: manipulated.base64,
        mime: 'image/jpeg',
      });
    } catch {
      Toast.show({
        type: 'error',
        text1: 'Error',
        text2: 'Unable to process image.',
        visibilityTime: 2500,
      });
    }
  };

  const clampProductOrderQty = (prod: ProductLike, rawQty: number) => {
    const rawMin = Number((prod as ProductLike & { minReorderQty?: number }).minReorderQty);
    const minQty = Number.isFinite(rawMin) && rawMin > 1 ? Math.floor(rawMin) : 1;
    const stockCap = getStockBoxCount(prod);
    const maxQty = stockCap !== null ? Math.max(0, Math.floor(stockCap)) : 500;
    const effectiveMin = maxQty > 0 ? Math.min(minQty, maxQty) : minQty;
    const safeRaw = Math.floor(Number(rawQty) || effectiveMin);
    return {
      minQty: effectiveMin,
      maxQty,
      stockCap,
      qty: Math.max(effectiveMin, Math.min(Math.max(effectiveMin, maxQty), safeRaw)),
    };
  };

  const handleAddProductToCart = (prod: ProductLike & { _id?: string }, qty: number) => {
    if (!isApprovedChemist) {
      triggerLightHaptic();
      router.push('/(tabs)/profile');
      return;
    }
    const { qty: clampedQty } = clampProductOrderQty(prod, qty);
    const added = addItem(prod, clampedQty);
    if (!added) {
      triggerWarningHaptic();
      return;
    }
    triggerSuccessHaptic();
    if (prod._id) {
      setAddedIds((p) => ({ ...p, [prod._id as string]: true }));
      setTimeout(() => setAddedIds((p) => ({ ...p, [prod._id as string]: false })), 2200);
    }
  };

  const handleCopyMessage = async (msg: ChatMsg) => {
    triggerLightHaptic();
    try {
      await Clipboard.setStringAsync(msg.text || '');
      setCopiedMsgId(msg.id);
      Toast.show({ type: 'success', text1: 'Copied', text2: 'Response copied to clipboard.', visibilityTime: 1800 });
      setTimeout(() => setCopiedMsgId((prev) => (prev === msg.id ? null : prev)), 2000);
    } catch {
      Toast.show({ type: 'error', text1: 'Copy failed', text2: 'Could not copy text.', visibilityTime: 2000 });
    }
  };

  const handleShareMessage = async (msg: ChatMsg) => {
    triggerLightHaptic();
    const text = (msg.text || '').trim();
    if (!text) return;
    try {
      await Share.share({ message: text, title: 'Niyansh Pharma AI' });
    } catch {
      // user cancelled or unavailable
    }
  };

  const handleStopGenerating = () => {
    triggerLightHaptic();
    userStoppedRef.current = true;
    xhrRef.current?.abort();
    setStreaming(false);
    setStatusLabel('');
  };

  const handleRegenerateLast = () => {
    if (streaming) return;
    const revIdx = [...messages].reverse().findIndex((m) => m.role === 'user');
    if (revIdx === -1) return;
    const actualUserIdx = messages.length - 1 - revIdx;
    const lastUserMsg = messages[actualUserIdx];
    const historyBeforeUser = messages.slice(0, actualUserIdx);
    setMessages(historyBeforeUser);
    sendMessage(lastUserMsg.text, historyBeforeUser);
  };

  const handleSpeak = async (msg: ChatMsg) => {
    triggerLightHaptic();
    if (speakingMsgId === msg.id) {
      await Speech.stop();
      setSpeakingMsgId(null);
      return;
    }
    await Speech.stop();
    setSpeakingMsgId(msg.id);
    const cleanText = (msg.text || '').replace(/[*#`_>|]/g, ' ').replace(/\s+/g, ' ').trim();
    const speechLang = /[\u0A80-\u0AFF]/.test(cleanText)
      ? 'gu-IN'
      : /[\u0900-\u097F]/.test(cleanText)
        ? 'hi-IN'
        : language === 'gu'
          ? 'gu-IN'
          : language === 'hi'
            ? 'hi-IN'
            : 'en-IN';
    Speech.speak(cleanText, {
      language: speechLang,
      onDone: () => setSpeakingMsgId(null),
      onStopped: () => setSpeakingMsgId(null),
      onError: () => setSpeakingMsgId(null),
    });
  };

  const handleFeedback = async (msg: ChatMsg, rating: 'up' | 'down') => {
    triggerLightHaptic();
    setFeedbackMap((p) => ({ ...p, [msg.id]: rating }));
    const idx = messages.findIndex((m) => m.id === msg.id);
    const prevUser = idx > 0 ? [...messages.slice(0, idx)].reverse().find((m) => m.role === 'user') : null;
    apiClient
      .post(
        '/ai/feedback',
        { query: prevUser?.text || '', reply: msg.text, rating, sessionId },
        token ? { headers: { Authorization: `Bearer ${token}` } } : undefined
      )
      .catch(() => {});
  };

  const sendMessage = async (textOverride?: string, historyOverride?: ChatMsg[]) => {
    const query = (textOverride ?? input).trim();
    const img = attachedImage;
    const doc = attachedDoc;
    if ((!query && !img && !doc) || streaming) return;
    triggerLightHaptic();
    userStoppedRef.current = false;

    const displayUserText =
      query || (doc ? `Attached document: ${doc.name}` : 'Please scan this medicine slip');

    const userMsg: ChatMsg = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: displayUserText,
      imageUri: img?.uri,
    };
    const aiId = `a_${Date.now() + 1}`;
    const placeholderAi: ChatMsg = { id: aiId, role: 'assistant', text: '' };

    const sourceMessages = historyOverride ?? messages;
    const historyPayload = sourceMessages
      .filter((m) => m.id !== 'welcome' && !m.id.startsWith('welcome_'))
      .slice(-12)
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        text: m.text,
      }));

    const detectedLangHint = detectQueryLanguageHint(query, language);
    const preferredScript: 'gu' | 'hi' | 'auto' =
      detectedLangHint === 'gu' ? 'gu' : detectedLangHint === 'hi' ? 'hi' : 'auto';
    const outgoingMessage =
      doc && !query
        ? `User attached a PDF document (${doc.name}${doc.url ? `, URL: ${doc.url}` : ''}). Please assist them.`
        : doc && query
          ? `${query}\n(Attached PDF: ${doc.name}${doc.url ? ` - ${doc.url}` : ''})`
          : query || 'Scan this medicine slip';

    setMessages([...sourceMessages, userMsg, placeholderAi]);
    if (!textOverride) setInput('');
    setAttachedImage(null);
    setAttachedDoc(null);
    setStreaming(true);
    setStatusLabel(t('mobile.ai.thinking', 'Thinking...'));
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);

    const applyDonePayload = (doneData: Record<string, unknown>) => {
      const rawReply = typeof doneData.reply === 'string' ? doneData.reply : '';
      const reply = localizeFallbackReply(rawReply, detectedLangHint);
      const suggestedProducts = Array.isArray(doneData.suggestedProducts)
        ? (doneData.suggestedProducts as ChatMsg['suggestedProducts'])
        : [];
      const orderSummaries = Array.isArray(doneData.orderSummaries)
        ? (doneData.orderSummaries as OrderSummaryItem[])
        : [];
      const ledgerSummary = (doneData.ledgerSummary as LedgerSummaryItem) || null;
      const slipItems = Array.isArray(doneData.slipItems)
        ? (doneData.slipItems as SlipItemEntry[])
        : [];
      const followUpSuggestions = Array.isArray(doneData.followUpSuggestions)
        ? (doneData.followUpSuggestions as string[])
        : [];
      const cartActions = Array.isArray(doneData.cartActions)
        ? (doneData.cartActions as CartActionItem[])
        : [];

      if (isApprovedChemist && cartActions.length > 0) {
        let addedCount = 0;
        let skippedCount = 0;
        for (const act of cartActions) {
          if (act?.product?._id) {
            const { qty: clampedQty } = clampProductOrderQty(act.product, act.quantity || 1);
            const ok = addItem(act.product, clampedQty);
            if (ok) addedCount += 1;
            else skippedCount += 1;
          } else {
            skippedCount += 1;
          }
        }
        if (addedCount > 0) {
          triggerSuccessHaptic();
          if (skippedCount > 0) {
            Toast.show({
              type: 'info',
              text1: `Added ${addedCount} item${addedCount === 1 ? '' : 's'}`,
              text2: `${skippedCount} unavailable or unpriced item(s) skipped.`,
              visibilityTime: 2600,
            });
          }
        } else if (skippedCount > 0) {
          triggerWarningHaptic();
        }
      }

      setMessages((prev) =>
        prev.map((m) =>
          m.id === aiId
            ? {
                ...m,
                text: reply || m.text || 'Here is what I found.',
                suggestedProducts,
                orderSummaries,
                ledgerSummary,
                slipItems,
                followUpSuggestions,
              }
            : m
        )
      );
    };

    try {
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhrRef.current = xhr;
        let processedLength = 0;
        let sseBuffer = '';
        let currentEvent = 'message';
        let sawDone = false;

        const parseChunk = (chunkText: string) => {
          sseBuffer += chunkText;
          const lines = sseBuffer.split('\n');
          sseBuffer = lines.pop() ?? '';

          for (const rawLine of lines) {
            const line = rawLine.replace(/\r$/, '');
            if (line.startsWith('event:')) {
              currentEvent = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              const jsonStr = line.slice(5).trim();
              if (!jsonStr) continue;
              try {
                const payload = JSON.parse(jsonStr);
                if (currentEvent === 'status' && payload.label) {
                  setStatusLabel(String(payload.label));
                } else if (currentEvent === 'delta' && typeof payload.text === 'string') {
                  setMessages((prev) =>
                    prev.map((m) => (m.id === aiId ? { ...m, text: m.text + payload.text } : m))
                  );
                } else if (currentEvent === 'done') {
                  sawDone = true;
                  applyDonePayload(payload);
                } else if (currentEvent === 'error' && payload.message) {
                  setMessages((prev) =>
                    prev.map((m) => (m.id === aiId ? { ...m, text: String(payload.message) } : m))
                  );
                }
              } catch {
                // ignore partial json
              }
            } else if (line === '') {
              currentEvent = 'message';
            }
          }
        };

        xhr.open('POST', `${getApiBaseUrl()}/ai/chat-stream`);
        xhr.timeout = 30000;
        xhr.setRequestHeader('Content-Type', 'application/json');
        Object.entries(getClientIdentityHeaders()).forEach(([key, value]) => {
          xhr.setRequestHeader(key, value);
        });
        if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);

        xhr.onprogress = () => {
          const nextChunk = xhr.responseText.slice(processedLength);
          processedLength = xhr.responseText.length;
          if (nextChunk) parseChunk(nextChunk);
        };

        xhr.onload = () => {
          const remaining = xhr.responseText.slice(processedLength);
          if (remaining) parseChunk(remaining + '\n');
          if (xhr.status >= 200 && xhr.status < 300 && sawDone) {
            resolve();
          } else if (xhr.status >= 200 && xhr.status < 300) {
            try {
              const json = JSON.parse(xhr.responseText);
              applyDonePayload(json);
              resolve();
            } catch {
              reject(new Error('Stream incomplete'));
            }
          } else if (xhr.status >= 400 && xhr.status < 500) {
            let msg = `Request rejected (${xhr.status})`;
            try {
              const errJson = JSON.parse(xhr.responseText);
              msg = errJson.reply || errJson.message || msg;
            } catch {
              // ignore
            }
            const clientErr = new Error(msg) as Error & { noFallback?: boolean };
            clientErr.noFallback = true;
            reject(clientErr);
          } else {
            reject(new Error(`HTTP ${xhr.status}`));
          }
        };

        xhr.ontimeout = () => reject(new Error('Stream timeout'));
        xhr.onerror = () => reject(new Error('Network error'));
        xhr.onabort = () => resolve();

        xhr.send(
          JSON.stringify({
            message: outgoingMessage,
            sessionId,
            language: detectedLangHint,
            preferredScript,
            history: historyPayload,
            ...(img ? { imageBase64: img.base64, imageMimeType: img.mime } : {}),
          })
        );
      });
    } catch (streamErr) {
      if (userStoppedRef.current) {
        setMessages((prev) =>
          prev.map((m) => (m.id === aiId && !m.text ? { ...m, text: '_Generation stopped._' } : m))
        );
      } else if ((streamErr as { noFallback?: boolean })?.noFallback) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === aiId
              ? { ...m, text: (streamErr as Error).message || 'Please wait a moment and try again.' }
              : m
          )
        );
      } else {
        try {
          setStatusLabel(t('mobile.ai.reconnecting', 'Reconnecting...'));
          const res = await apiClient.post(
            '/ai/chat',
            {
              message: outgoingMessage,
              sessionId,
              language: detectedLangHint,
              preferredScript,
              history: historyPayload,
              ...(img ? { imageBase64: img.base64, imageMimeType: img.mime } : {}),
            },
            {
              timeout: 30000,
              ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
            }
          );
          applyDonePayload(res.data || {});
        } catch {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === aiId
                ? { ...m, text: 'Unable to reach Ask Niyansh right now. Please check your internet and try again.' }
                : m
            )
          );
        }
      }
    } finally {
      xhrRef.current = null;
      setStreaming(false);
      setStatusLabel('');
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
    }
  };

  return (
    <KeyboardAvoidingView
      onLayout={handleRootLayout}
      style={[
        styles.screen,
        {
          backgroundColor: colors.background,
          paddingBottom: Platform.OS === 'android' && needsManualKbOffset ? keyboardHeight : 0,
        },
      ]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Header */}
      <View style={[styles.header, { backgroundColor: colors.primaryNavy, paddingTop: Math.max(insets.top, 10) + 10, overflow: 'hidden' }]}>
        <NavyWaveHeader compact />
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <ArrowLeft color="#FFFFFF" size={20} />
        </TouchableOpacity>
        <View style={styles.aiBadge}>
          <Sparkles color="#38bdf8" size={16} />
          <View style={styles.liveDot} />
        </View>
        <View style={{ flex: 1 }}>
          <Text allowFontScaling={false} style={styles.headerTitle}>
            {t('mobile.ai.title', 'Ask Niyansh')}
          </Text>
          <Text allowFontScaling={false} style={styles.headerSub} numberOfLines={1}>
            {isApprovedChemist
              ? t('mobile.ai.subtitleChemist', 'Chemist AI • PTR & Orders')
              : t('mobile.ai.subtitleGuest', 'Niyanshu • Wholesale AI')}
          </Text>
        </View>

        <View style={styles.headerTools}>
          <TouchableOpacity onPress={loadHistoryDrawer} style={styles.toolIconBtn}>
            <History color="#CBD5E1" size={17} />
          </TouchableOpacity>
          <TouchableOpacity onPress={handleNewChat} style={styles.toolIconBtn}>
            <Plus color="#CBD5E1" size={18} />
          </TouchableOpacity>
          <TouchableOpacity onPress={handleResetChat} style={styles.toolIconBtn}>
            <RotateCcw color="#CBD5E1" size={16} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => {
              triggerLightHaptic();
              Linking.openURL(WHATSAPP_SUPPORT_URL);
            }}
            style={[styles.toolIconBtn, { backgroundColor: 'rgba(20,184,166,0.2)' }]}
          >
            <MessageCircle color="#2DD4BF" size={17} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Quick Prompts */}
      <View style={[styles.chipsBar, { borderBottomColor: colors.border, backgroundColor: colors.surface }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll}>
          {quickChips.map((chip) => (
            <TouchableOpacity
              key={chip}
              onPress={() => sendMessage(chip)}
              style={[styles.chip, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
            >
              <Text allowFontScaling={false} style={[styles.chipText, { color: colors.text }]}>
                {chip}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Messages */}
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.chatBody}
        showsVerticalScrollIndicator={false}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
      >
        {messages.map((msg, msgIdx) => {
          const isUser = msg.role === 'user';
          const isWelcome = msg.id.startsWith('welcome');
          const isLatestAssistant = !isUser && msgIdx === messages.length - 1;
          const hasUserBefore = messages.slice(0, msgIdx).some((m) => m.role === 'user');
          const availableSlipItems = (msg.slipItems || []).filter(
            (s) => s.matchedProduct && s.matchedProduct.inStock && s.matchedProduct.stockQuantity !== 0
          );
          const bulkCount = bulkAddedCounts[msg.id] || 0;

          return (
            <View key={msg.id} style={isUser ? styles.msgRightWrap : styles.msgLeftWrap}>
              {isUser ? (
                <View style={[styles.userPill, { backgroundColor: colors.teal }]}>
                  {msg.imageUri && (
                    <Image source={{ uri: msg.imageUri }} style={styles.attachedPreviewImg} contentFit="cover" />
                  )}
                  <Text style={styles.userPillText}>{msg.text}</Text>
                </View>
              ) : (
                <View style={styles.aiReplyContainer}>
                  <View style={styles.aiSenderRow}>
                    <View style={styles.aiSenderIcon}>
                      <Sparkles color={isDark ? '#38bdf8' : '#0F766E'} size={13} />
                    </View>
                    <Text allowFontScaling={false} style={[styles.aiSenderLabel, { color: colors.textMuted }]}>
                      Ask Niyansh
                    </Text>
                  </View>

                  {msg.text ? (
                    <MarkdownMessage
                      text={msg.text}
                      textColor={colors.text}
                      borderColor={colors.border}
                      surfaceAlt={colors.surfaceAlt}
                      cardBg={colors.card}
                      linkColor={isDark ? '#38bdf8' : '#0F766E'}
                    />
                  ) : (
                    <ActivityIndicator size="small" color={colors.teal} style={{ alignSelf: 'flex-start', marginVertical: 4 }} />
                  )}

                  {!isWelcome && Boolean(msg.text) && !(streaming && isLatestAssistant) && (
                    <View style={styles.msgActionBar}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
                        <TouchableOpacity onPress={() => handleCopyMessage(msg)} style={styles.msgActionBtn}>
                          {copiedMsgId === msg.id ? (
                            <Check color={colors.teal} size={14} />
                          ) : (
                            <Copy color={colors.textMuted} size={14} />
                          )}
                          <Text allowFontScaling={false} style={[styles.msgActionText, { color: colors.textMuted }]}>
                            {copiedMsgId === msg.id ? 'Copied' : 'Copy'}
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => handleShareMessage(msg)} style={styles.msgActionBtn}>
                          <Share2 color={colors.textMuted} size={14} />
                          <Text allowFontScaling={false} style={[styles.msgActionText, { color: colors.textMuted }]}>
                            Share
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => handleSpeak(msg)} style={styles.msgActionBtn}>
                          {speakingMsgId === msg.id ? (
                            <VolumeX color={colors.teal} size={14} />
                          ) : (
                            <Volume2 color={colors.textMuted} size={14} />
                          )}
                          <Text allowFontScaling={false} style={[styles.msgActionText, { color: colors.textMuted }]}>
                            {speakingMsgId === msg.id ? 'Stop' : 'Listen'}
                          </Text>
                        </TouchableOpacity>
                        {isLatestAssistant && hasUserBefore && !streaming && (
                          <TouchableOpacity onPress={handleRegenerateLast} style={styles.msgActionBtn}>
                            <RotateCcw color={colors.textMuted} size={14} />
                            <Text allowFontScaling={false} style={[styles.msgActionText, { color: colors.textMuted }]}>
                              Retry
                            </Text>
                          </TouchableOpacity>
                        )}
                      </View>
                      <View style={{ flexDirection: 'row', gap: 14 }}>
                        <TouchableOpacity onPress={() => handleFeedback(msg, 'up')} style={styles.msgActionBtn}>
                          <ThumbsUp color={feedbackMap[msg.id] === 'up' ? colors.teal : colors.textMuted} size={14} />
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => handleFeedback(msg, 'down')} style={styles.msgActionBtn}>
                          <ThumbsDown color={feedbackMap[msg.id] === 'down' ? '#DC2626' : colors.textMuted} size={14} />
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}
                </View>
              )}

              {/* Detected Slip Items Card */}
              {Array.isArray(msg.slipItems) && msg.slipItems.length > 0 && (
                <Surface elevation={1} style={[styles.richCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <View style={styles.richHeaderRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <FileText color={colors.teal} size={14} />
                      <Text allowFontScaling={false} style={[styles.richTitle, { color: colors.text }]}>
                        Detected Slip Items ({msg.slipItems.length})
                      </Text>
                    </View>
                    {availableSlipItems.length > 0 && (
                      <TouchableOpacity
                        onPress={() => {
                          if (!isApprovedChemist) {
                            router.push('/(tabs)/profile');
                            return;
                          }
                          let addedCount = 0;
                          let skippedCount = 0;
                          for (const item of availableSlipItems) {
                            if (item.matchedProduct) {
                              const { qty: clampedQty } = clampProductOrderQty(
                                item.matchedProduct,
                                item.quantity || 1
                              );
                              const ok = addItem(item.matchedProduct, clampedQty);
                              if (ok) addedCount += 1;
                              else skippedCount += 1;
                            }
                          }
                          if (addedCount > 0) {
                            triggerSuccessHaptic();
                            setBulkAddedCounts((p) => ({ ...p, [msg.id]: addedCount }));
                            Toast.show({
                              type: skippedCount > 0 ? 'info' : 'success',
                              text1: `Added ${addedCount} item${addedCount === 1 ? '' : 's'} to cart`,
                              text2:
                                skippedCount > 0
                                  ? `${skippedCount} unavailable or unpriced item(s) skipped.`
                                  : undefined,
                              visibilityTime: 2400,
                            });
                          } else {
                            triggerWarningHaptic();
                            Toast.show({
                              type: 'info',
                              text1: 'No items added',
                              text2: 'Matched items are out of stock, at stock limit, or missing wholesale pricing.',
                              visibilityTime: 2600,
                            });
                          }
                        }}
                        style={[
                          styles.bulkAddBtn,
                          { backgroundColor: bulkCount > 0 ? '#059669' : colors.btnPrimary },
                        ]}
                      >
                        {bulkCount > 0 ? <Check color="#FFFFFF" size={12} /> : <ShoppingBag color="#FFFFFF" size={12} />}
                        <Text allowFontScaling={false} style={styles.bulkAddText}>
                          {bulkCount > 0
                            ? bulkCount === availableSlipItems.length
                              ? `Added All (${bulkCount})`
                              : `Added ${bulkCount}`
                            : `Add All (${availableSlipItems.length})`}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  {msg.slipItems.map((si, idx) => (
                    <View key={idx} style={[styles.slipRow, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.prodName, { color: colors.text }]} numberOfLines={1}>
                          {si.matchedProduct?.name || si.requestedName}
                        </Text>
                        <Text style={[styles.prodMeta, { color: colors.textMuted }]}>
                          Requested: {si.requestedName} • Qty: {si.quantity || 1}
                        </Text>
                      </View>
                      <Text
                        allowFontScaling={false}
                        style={{
                          fontFamily: FONT_BOLD,
                          fontSize: 10.5,
                          color: si.matchedProduct?.inStock ? '#059669' : '#DC2626',
                        }}
                      >
                        {si.matchedProduct ? (si.matchedProduct.inStock ? 'In Stock' : 'Out') : 'Unmatched'}
                      </Text>
                    </View>
                  ))}
                </Surface>
              )}

              {/* Order Summaries */}
              {Array.isArray(msg.orderSummaries) && msg.orderSummaries.length > 0 && (
                <View style={styles.richList}>
                  {msg.orderSummaries.map((ord, idx) => (
                    <TouchableOpacity
                      key={ord.orderNumber || idx}
                      activeOpacity={0.85}
                      onPress={() => {
                        if (ord._id) router.push(`/order/${ord._id}`);
                      }}
                      style={[styles.richCard, { backgroundColor: colors.card, borderColor: colors.border }]}
                    >
                      <View style={styles.richHeaderRow}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Truck color={colors.teal} size={14} />
                          <Text allowFontScaling={false} style={[styles.prodName, { color: colors.text }]}>
                            #{ord.orderNumber}
                          </Text>
                        </View>
                        <View style={[styles.statusPill, { backgroundColor: colors.badgeTealBg }]}>
                          <Text allowFontScaling={false} style={[styles.statusPillText, { color: colors.teal }]}>
                            {ord.orderStatus}
                          </Text>
                        </View>
                      </View>
                      <Text style={[styles.prodMeta, { color: colors.textMuted }]}>
                        Total: {formatCurrency(ord.grandTotal || 0, language)} • Payment: {ord.paymentStatus}
                        {ord.trackingId ? ` • Track: ${ord.trackingId}` : ''}
                      </Text>
                      {ord.topItems && ord.topItems.length > 0 && (
                        <Text style={[styles.prodMeta, { color: colors.textMuted }]} numberOfLines={1}>
                          {ord.topItems.join(', ')}
                        </Text>
                      )}
                    </TouchableOpacity>
                  ))}
                </View>
              )}

              {/* Ledger Summary Card */}
              {msg.ledgerSummary && (
                <Surface elevation={1} style={[styles.richCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <View style={styles.richHeaderRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Receipt color={colors.teal} size={14} />
                      <Text allowFontScaling={false} style={[styles.richTitle, { color: colors.text }]}>
                        Ledger — {msg.ledgerSummary.shopName || 'Account'}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.statusPill,
                        {
                          backgroundColor: msg.ledgerSummary.isBillingHold
                            ? 'rgba(220,38,38,0.14)'
                            : 'rgba(5,150,105,0.14)',
                        },
                      ]}
                    >
                      <Text
                        allowFontScaling={false}
                        style={[
                          styles.statusPillText,
                          { color: msg.ledgerSummary.isBillingHold ? '#DC2626' : '#059669' },
                        ]}
                      >
                        {msg.ledgerSummary.isBillingHold ? 'Billing Hold' : 'Active'}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.ledgerGrid}>
                    <View style={{ flex: 1 }}>
                      <Text allowFontScaling={false} style={[styles.ledgerLbl, { color: colors.textMuted }]}>
                        Outstanding
                      </Text>
                      <Text
                        allowFontScaling={false}
                        style={[
                          styles.ledgerVal,
                          { color: (msg.ledgerSummary.outstandingBalance || 0) > 0 ? '#DC2626' : '#059669' },
                        ]}
                      >
                        {formatCurrency(msg.ledgerSummary.outstandingBalance || 0, language)}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text allowFontScaling={false} style={[styles.ledgerLbl, { color: colors.textMuted }]}>
                        Total Paid
                      </Text>
                      <Text allowFontScaling={false} style={[styles.ledgerVal, { color: colors.text }]}>
                        {formatCurrency(msg.ledgerSummary.totalPaid || 0, language)}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text allowFontScaling={false} style={[styles.ledgerLbl, { color: colors.textMuted }]}>
                        Credit Limit
                      </Text>
                      <Text allowFontScaling={false} style={[styles.ledgerVal, { color: colors.teal }]}>
                        {formatCurrency(msg.ledgerSummary.creditLimit || 0, language)}
                      </Text>
                    </View>
                  </View>
                </Surface>
              )}

              {/* Interactive Suggested Product Cards (Full Width) */}
              {Array.isArray(msg.suggestedProducts) && msg.suggestedProducts.length > 0 && (
                <View style={styles.richList}>
                  {msg.suggestedProducts.map((prod, pIdx) => {
                    const pid = prod._id || `${msg.id}_p_${pIdx}`;
                    const mrp = getEffectiveMrp(prod);
                    const ptr = getEffectivePtr(prod);
                    const { minQty, maxQty, stockCap, qty } = clampProductOrderQty(prod, productQtys[pid] || 1);
                    const isAdded = Boolean(prod._id && addedIds[prod._id]);
                    const inStock = prod.inStock !== false && (stockCap === null || stockCap > 0);
                    const canOrder = inStock && (!isApprovedChemist || ptr > 0);

                    return (
                      <View
                        key={pid}
                        style={[styles.prodCard, { backgroundColor: colors.card, borderColor: colors.border }]}
                      >
                        <TouchableOpacity
                          activeOpacity={0.8}
                          onPress={() => {
                            if (prod._id) router.push(`/product/${prod._id}`);
                          }}
                          style={styles.prodTopRow}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.prodName, { color: colors.text }]} numberOfLines={2}>
                              {prod.name}
                            </Text>
                            <Text style={[styles.prodMeta, { color: colors.textMuted }]} numberOfLines={1}>
                              {prod.company || prod.brand || 'Pharma'} • {prod.form || 'Tablet'} • {prod.packing || 'Std'}
                            </Text>
                          </View>
                          <View
                            style={[
                              styles.stockBadge,
                              { backgroundColor: inStock ? 'rgba(5,150,105,0.14)' : 'rgba(220,38,38,0.14)' },
                            ]}
                          >
                            <Text
                              allowFontScaling={false}
                              style={[styles.stockBadgeText, { color: inStock ? '#059669' : '#DC2626' }]}
                            >
                              {inStock
                                ? `In Stock${prod.stockQuantity ? ` (${prod.stockQuantity})` : ''}`
                                : 'Out'}
                            </Text>
                          </View>
                        </TouchableOpacity>

                        <View style={styles.prodBottomRow}>
                          <View style={{ flexShrink: 0 }}>
                            {isApprovedChemist && ptr > 0 ? (
                              <View>
                                <Text allowFontScaling={false} style={[styles.prodPtr, { color: colors.teal }]}>
                                  PTR {formatCurrency(ptr, language)}
                                </Text>
                                {mrp > 0 && (
                                  <Text allowFontScaling={false} style={[styles.prodMrpSub, { color: colors.textMuted }]}>
                                    MRP {formatCurrency(mrp, language)}
                                  </Text>
                                )}
                              </View>
                            ) : (
                              <Text allowFontScaling={false} style={[styles.prodPtr, { color: colors.text }]}>
                                MRP {formatCurrency(mrp, language)}
                              </Text>
                            )}
                          </View>

                          {isApprovedChemist ? (
                            <View style={styles.prodActionsRow}>
                              {canOrder && (
                                <View style={[styles.qtyStepper, { borderColor: colors.border, backgroundColor: colors.surfaceAlt }]}>
                                  <TouchableOpacity
                                    onPress={() =>
                                      setProductQtys((p) => ({ ...p, [pid]: Math.max(minQty, qty - 1) }))
                                    }
                                    style={styles.qtyStepBtn}
                                  >
                                    <Minus color={colors.text} size={12} />
                                  </TouchableOpacity>
                                  <Text allowFontScaling={false} style={[styles.qtyStepVal, { color: colors.text }]}>
                                    {qty}
                                  </Text>
                                  <TouchableOpacity
                                    onPress={() =>
                                      setProductQtys((p) => {
                                        const next = Math.min(maxQty, qty + 1);
                                        if (qty >= maxQty && stockCap !== null) {
                                          triggerWarningHaptic();
                                          Toast.show({
                                            type: 'info',
                                            text1: 'Stock limit reached',
                                            text2: `Only ${stockCap} box${stockCap === 1 ? '' : 'es'} in stock.`,
                                            visibilityTime: 2000,
                                          });
                                        }
                                        return { ...p, [pid]: next };
                                      })
                                    }
                                    style={styles.qtyStepBtn}
                                  >
                                    <Plus color={colors.text} size={12} />
                                  </TouchableOpacity>
                                </View>
                              )}

                              <TouchableOpacity
                                disabled={!canOrder}
                                onPress={() => handleAddProductToCart(prod, qty)}
                                style={[
                                  styles.addBtn,
                                  {
                                    backgroundColor: isAdded ? '#059669' : colors.btnPrimary,
                                    opacity: canOrder ? 1 : 0.5,
                                  },
                                ]}
                              >
                                {isAdded ? <Check color="#FFFFFF" size={13} /> : <Package color="#FFFFFF" size={13} />}
                                <Text allowFontScaling={false} style={styles.addBtnText}>
                                  {isAdded ? 'Added' : !inStock ? 'Out' : ptr <= 0 ? 'Quote' : 'Add'}
                                </Text>
                              </TouchableOpacity>
                            </View>
                          ) : (
                            <TouchableOpacity
                              onPress={() => router.push('/(tabs)/profile')}
                              style={[styles.loginPtrPill, { backgroundColor: colors.amberBg }]}
                            >
                              <Lock color={colors.amber} size={12} />
                              <Text allowFontScaling={false} style={[styles.loginPtrText, { color: colors.amber }]}>
                                Login for PTR
                              </Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}

              {/* Follow-up Suggestions */}
              {Array.isArray(msg.followUpSuggestions) && msg.followUpSuggestions.length > 0 && (
                <View style={styles.followRow}>
                  {msg.followUpSuggestions.map((f) => (
                    <TouchableOpacity
                      key={f}
                      onPress={() => sendMessage(f)}
                      style={[styles.followChip, { borderColor: colors.teal }]}
                    >
                      <Text allowFontScaling={false} style={[styles.followText, { color: colors.teal }]}>
                        {f}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>
          );
        })}

        {streaming && statusLabel ? (
          <View style={styles.statusRow}>
            <ActivityIndicator size="small" color={colors.teal} />
            <Text allowFontScaling={false} style={[styles.statusText, { color: colors.textMuted }]}>
              {statusLabel}
            </Text>
          </View>
        ) : null}
      </ScrollView>

      {/* Attached Slip / PDF Preview */}
      {(attachedImage || attachedDoc) && (
        <View style={[styles.attachPreviewBar, { backgroundColor: colors.surface, borderTopColor: colors.border }]}>
          {attachedImage ? (
            <Image source={{ uri: attachedImage.uri }} style={styles.attachThumb} contentFit="cover" />
          ) : (
            <View style={[styles.attachThumb, { backgroundColor: colors.badgeTealBg, alignItems: 'center', justifyContent: 'center' }]}>
              <FileText color={colors.teal} size={20} />
            </View>
          )}
          <Text allowFontScaling={false} style={[styles.attachLabel, { color: colors.text }]} numberOfLines={1}>
            {attachedDoc ? attachedDoc.name : t('mobile.ai.slipAttached', 'Medicine slip attached')}
          </Text>
          <TouchableOpacity
            onPress={() => {
              setAttachedImage(null);
              setAttachedDoc(null);
            }}
            style={{ padding: 6 }}
          >
            <X color={colors.danger} size={18} />
          </TouchableOpacity>
        </View>
      )}

      {/* ChatGPT-Style Input Bar */}
      <View
        style={[
          styles.inputBar,
          {
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
            paddingBottom: keyboardHeight > 0 ? 10 : Math.max(insets.bottom, 10),
          },
        ]}
      >
        <TouchableOpacity
          onPress={handlePickAttachment}
          disabled={streaming || uploadingAttach}
          style={[styles.camBtn, { backgroundColor: colors.surfaceAlt }]}
        >
          {uploadingAttach ? (
            <ActivityIndicator size="small" color={colors.teal} />
          ) : (
            <Plus color={colors.teal} size={20} />
          )}
        </TouchableOpacity>

        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder={t('mobile.ai.placeholder', 'Ask Niyansh about stock, PTR, orders...')}
          placeholderTextColor={colors.textMuted}
          style={[styles.input, { backgroundColor: colors.surfaceAlt, color: colors.text, borderColor: colors.border }]}
          multiline
          maxLength={4000}
        />

        <TouchableOpacity onPress={cycleVoiceLang} style={[styles.voiceLangChip, { borderColor: colors.border, backgroundColor: colors.surfaceAlt }]}>
          <Text allowFontScaling={false} style={[styles.voiceLangText, { color: colors.teal }]}>
            {voiceLang === 'gu-IN' ? 'GU' : voiceLang === 'hi-IN' ? 'HI' : 'EN'}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={toggleVoiceRecording}
          disabled={streaming}
          style={[
            styles.camBtn,
            {
              backgroundColor: isRecording ? '#DC2626' : colors.surfaceAlt,
            },
          ]}
        >
          {isRecording ? <MicOff color="#FFFFFF" size={18} /> : <Mic color={colors.teal} size={19} />}
        </TouchableOpacity>

        {streaming ? (
          <TouchableOpacity
            onPress={handleStopGenerating}
            accessibilityLabel="Stop generating"
            style={[styles.sendBtn, { backgroundColor: '#DC2626' }]}
          >
            <Square color="#FFFFFF" size={15} fill="#FFFFFF" />
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            disabled={!input.trim() && !attachedImage && !attachedDoc}
            onPress={() => sendMessage()}
            style={[
              styles.sendBtn,
              { backgroundColor: input.trim() || attachedImage || attachedDoc ? colors.teal : colors.border },
            ]}
          >
            <Send color="#FFFFFF" size={18} />
          </TouchableOpacity>
        )}
      </View>

      {/* History Modal */}
      <Portal>
        <Modal
          visible={historyVisible}
          onDismiss={() => setHistoryVisible(false)}
          contentContainerStyle={[styles.historyModal, { backgroundColor: colors.card, borderColor: colors.border }]}
        >
          <View style={styles.richHeaderRow}>
            <Text allowFontScaling={false} style={[styles.modalTitle, { color: colors.text }]}>
              Chat History
            </Text>
            <TouchableOpacity onPress={() => setHistoryVisible(false)} style={{ padding: 4 }}>
              <X color={colors.text} size={20} />
            </TouchableOpacity>
          </View>
          {historyLoading ? (
            <ActivityIndicator color={colors.teal} style={{ marginVertical: 20 }} />
          ) : savedSessions.length === 0 ? (
            <Text style={[styles.prodMeta, { color: colors.textMuted, paddingVertical: 14 }]}>
              No saved conversations yet.
            </Text>
          ) : (
            <ScrollView style={{ maxHeight: 340 }} contentContainerStyle={{ gap: 8 }}>
              {savedSessions.map((sess) => (
                <View
                  key={sess.id}
                  style={[styles.historyRow, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
                >
                  <TouchableOpacity
                    style={{ flex: 1 }}
                    onPress={() => {
                      setSessionId(sess.id);
                      setMessages(sess.messages.length > 0 ? sess.messages : [makeWelcomeMsg()]);
                      setHistoryVisible(false);
                    }}
                  >
                    <Text style={[styles.prodName, { color: colors.text }]} numberOfLines={1}>
                      {sess.title}
                    </Text>
                    <Text style={[styles.prodMeta, { color: colors.textMuted }]}>
                      {sess.messages.length} messages
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => handleDeleteSession(sess.id)} style={{ padding: 6 }}>
                    <Trash2 color="#DC2626" size={16} />
                  </TouchableOpacity>
                </View>
              ))}
            </ScrollView>
          )}
        </Modal>
      </Portal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingBottom: 12 },
  backBtn: { padding: 4 },
  aiBadge: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: 'rgba(56,189,248,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  liveDot: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#0D9488',
    borderWidth: 1,
    borderColor: '#07223B',
  },
  headerTitle: { color: '#FFFFFF', fontFamily: FONT_BOLD, fontSize: 15 },
  headerSub: { color: '#94A3B8', fontFamily: FONT_REGULAR, fontSize: 10.5 },
  headerTools: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  toolIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipsBar: { borderBottomWidth: 1 },
  chipsScroll: { paddingHorizontal: 14, paddingVertical: 10, gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 18, borderWidth: 1 },
  chipText: { fontFamily: FONT_SEMIBOLD, fontSize: 11.5, includeFontPadding: false },
  chatBody: { padding: 14, gap: 16, paddingBottom: 24 },
  msgRightWrap: { width: '100%', alignItems: 'flex-end', gap: 6 },
  msgLeftWrap: { width: '100%', alignItems: 'stretch', gap: 10 },
  userPill: {
    maxWidth: '84%',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
    borderBottomRightRadius: 4,
    gap: 6,
  },
  userPillText: {
    fontFamily: FONT_SEMIBOLD,
    fontSize: 14,
    lineHeight: 20,
    color: '#FFFFFF',
  },
  aiReplyContainer: {
    width: '100%',
    gap: 6,
  },
  aiSenderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  aiSenderIcon: {
    width: 22,
    height: 22,
    borderRadius: 7,
    backgroundColor: 'rgba(15,118,110,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  aiSenderLabel: {
    fontFamily: FONT_BOLD,
    fontSize: 12,
  },
  aiBodyText: {
    fontFamily: FONT_REGULAR,
    fontSize: 15,
    lineHeight: 23,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingLeft: 10,
    gap: 8,
    width: '100%',
  },
  bulletDot: {
    fontFamily: FONT_BOLD,
    fontSize: 16,
    lineHeight: 23,
  },
  mdHeading: {
    fontFamily: FONT_BOLD,
    fontSize: 16,
    lineHeight: 22,
    marginTop: 6,
    marginBottom: 2,
  },
  tableWrap: { marginVertical: 6, borderWidth: 1, borderRadius: 8, overflow: 'hidden' },
  tableHeaderRow: { flexDirection: 'row', paddingVertical: 7, paddingHorizontal: 10, gap: 12 },
  tableHeaderCell: { fontFamily: FONT_BOLD, fontSize: 11.5, color: '#FFFFFF', minWidth: 88 },
  tableBodyRow: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 7, paddingHorizontal: 10, gap: 12 },
  tableBodyCell: { fontFamily: FONT_REGULAR, fontSize: 11.5, minWidth: 88 },
  mobileTableCard: {
    width: '100%',
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  mobileTableCardHeader: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  mobileTableCardTitle: {
    fontFamily: FONT_BOLD,
    fontSize: 13,
    color: '#FFFFFF',
  },
  mobileTableKvRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  mobileTableKey: {
    fontFamily: FONT_SEMIBOLD,
    fontSize: 12,
    minWidth: 82,
  },
  mobileTableVal: {
    fontFamily: FONT_REGULAR,
    fontSize: 12.5,
    flex: 1,
    textAlign: 'right',
  },
  attachedPreviewImg: { width: 180, height: 120, borderRadius: 10, marginBottom: 4 },
  msgActionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    marginTop: 2,
  },
  msgActionBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 3 },
  msgActionText: { fontFamily: FONT_SEMIBOLD, fontSize: 11.5 },
  richList: { gap: 10, width: '100%' },
  richCard: { width: '100%', padding: 13, borderRadius: 14, borderWidth: 1, gap: 8 },
  richHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  richTitle: { fontFamily: FONT_BOLD, fontSize: 13 },
  bulkAddBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  bulkAddText: { fontFamily: FONT_BOLD, fontSize: 11, color: '#FFFFFF', includeFontPadding: false },
  slipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 8,
    borderRadius: 8,
    borderWidth: 1,
    gap: 8,
  },
  statusPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  statusPillText: { fontFamily: FONT_BOLD, fontSize: 10, includeFontPadding: false },
  ledgerGrid: { flexDirection: 'row', gap: 8 },
  ledgerLbl: { fontFamily: FONT_SEMIBOLD, fontSize: 10 },
  ledgerVal: { fontFamily: FONT_BOLD, fontSize: 12.5, marginTop: 2 },
  prodCard: {
    width: '100%',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    gap: 10,
  },
  prodTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  prodBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  prodName: { fontFamily: FONT_BOLD, fontSize: 14, lineHeight: 19 },
  prodMeta: { fontFamily: FONT_REGULAR, fontSize: 11.5, marginTop: 2 },
  stockBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    flexShrink: 0,
  },
  stockBadgeText: {
    fontFamily: FONT_BOLD,
    fontSize: 10.5,
    includeFontPadding: false,
  },
  prodPtr: { fontFamily: FONT_BOLD, fontSize: 14 },
  prodMrpSub: { fontFamily: FONT_REGULAR, fontSize: 11, marginTop: 1 },
  prodActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  loginPtrPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    flexShrink: 0,
  },
  loginPtrText: {
    fontFamily: FONT_BOLD,
    fontSize: 11.5,
    includeFontPadding: false,
  },
  qtyStepper: { flexDirection: 'row', alignItems: 'center', borderRadius: 8, borderWidth: 1 },
  qtyStepBtn: { paddingHorizontal: 8, paddingVertical: 6 },
  qtyStepVal: { fontFamily: FONT_BOLD, fontSize: 12, paddingHorizontal: 4 },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10 },
  addBtnText: { fontFamily: FONT_BOLD, fontSize: 12, color: '#FFFFFF', includeFontPadding: false },
  followRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
  followChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14, borderWidth: 1 },
  followText: { fontFamily: FONT_SEMIBOLD, fontSize: 11, includeFontPadding: false },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  statusText: { fontFamily: FONT_SEMIBOLD, fontSize: 12 },
  attachPreviewBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderTopWidth: 1,
  },
  attachThumb: { width: 42, height: 42, borderRadius: 8 },
  attachLabel: { flex: 1, fontFamily: FONT_SEMIBOLD, fontSize: 12 },
  inputBar: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 12, paddingTop: 10, borderTopWidth: 1 },
  camBtn: { width: 38, height: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  voiceLangChip: {
    height: 40,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceLangText: {
    fontFamily: FONT_BOLD,
    fontSize: 10.5,
    includeFontPadding: false,
  },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontFamily: FONT_REGULAR,
    fontSize: 14,
    maxHeight: 100,
  },
  sendBtn: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  historyModal: { marginHorizontal: 18, padding: 18, borderRadius: 18, borderWidth: 1, gap: 12 },
  modalTitle: { fontFamily: FONT_BOLD, fontSize: 16 },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    gap: 10,
  },
});
