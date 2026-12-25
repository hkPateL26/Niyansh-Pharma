import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  LayoutChangeEvent,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  RefreshCw,
  Trash2,
  UploadCloud,
} from 'lucide-react-native';
import { useTheme } from '../context/ThemeContext';

const FONT_REGULAR = 'PlusJakartaSans_400Regular';
const FONT_SEMIBOLD = 'PlusJakartaSans_600SemiBold';
const FONT_BOLD = 'PlusJakartaSans_700Bold';

export type KycUploadStatus = 'idle' | 'uploading' | 'uploaded' | 'error';

export interface KycDocState {
  status: KycUploadStatus;
  progress: number;
  indeterminate?: boolean;
  fileName?: string;
  fileSize?: number;
  uri?: string;
  url?: string;
  mimeType?: string;
  errorMessage?: string;
}

export interface KycDocUploadCardProps {
  title: string;
  required?: boolean;
  inputLabel: string;
  value: string;
  onChangeText: (val: string) => void;
  placeholder: string;
  maxLength?: number;
  helperText?: string;
  inputError?: string;
  docState: KycDocState;
  docError?: string;
  uploadLabel?: string;
  onPick: () => void;
  onDelete: () => void;
  onLayout?: (e: LayoutChangeEvent) => void;
  /** Render crisp light palette regardless of device Dark Mode (used in Auth KYC sheet). */
  forceLight?: boolean;
}

function formatFileSize(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function isPdfFile(state: KycDocState): boolean {
  const mime = String(state.mimeType || '').toLowerCase();
  if (mime.includes('pdf')) return true;
  const nameOrUrl = String(state.fileName || state.url || state.uri || '').toLowerCase();
  return nameOrUrl.endsWith('.pdf') || nameOrUrl.includes('.pdf?');
}

export function KycDocUploadCard({
  title,
  required = false,
  inputLabel,
  value,
  onChangeText,
  placeholder,
  maxLength,
  helperText,
  inputError,
  docState,
  docError,
  uploadLabel = 'Tap to upload photo or PDF',
  onPick,
  onDelete,
  onLayout,
  forceLight = false,
}: KycDocUploadCardProps) {
  const { isDark: themeIsDark, colors } = useTheme();
  const isDark = forceLight ? false : themeIsDark;
  const progressAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (docState.status === 'uploading' && !docState.indeterminate) {
      Animated.timing(progressAnim, {
        toValue: Math.max(0, Math.min(100, docState.progress)),
        duration: 180,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start();
    } else if (docState.status !== 'uploading') {
      progressAnim.setValue(docState.status === 'uploaded' ? 100 : 0);
    }
  }, [docState.status, docState.progress, docState.indeterminate, progressAnim]);

  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    if (docState.status === 'uploading' && docState.indeterminate) {
      pulseAnim.setValue(0);
      loop = Animated.loop(
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1050,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: false,
        })
      );
      loop.start();
    } else {
      pulseAnim.setValue(0);
    }
    return () => {
      loop?.stop();
    };
  }, [docState.status, docState.indeterminate, pulseAnim]);

  const cardBg = isDark ? colors.card : '#FFFFFF';
  const cardBorder = isDark ? colors.border : '#E2E8F0';
  const inputBg = isDark ? colors.surfaceAlt : '#F6F8FA';
  const inputBorder = inputError ? '#DC2626' : isDark ? colors.border : '#DCE3EC';
  const textPrimary = isDark ? colors.text : '#0F172A';
  const textMuted = isDark ? colors.textMuted : '#64748B';

  const requiredBadgeBg = isDark ? 'rgba(220, 38, 38, 0.2)' : '#FEF2F2';
  const requiredBadgeBorder = isDark ? 'rgba(248, 113, 113, 0.45)' : '#FECACA';
  const requiredBadgeText = isDark ? '#FCA5A5' : '#B91C1C';

  const optionalBadgeBg = isDark ? 'rgba(148, 163, 184, 0.16)' : '#F1F5F9';
  const optionalBadgeBorder = isDark ? 'rgba(148, 163, 184, 0.3)' : '#E2E8F0';
  const optionalBadgeText = isDark ? '#CBD5E1' : '#64748B';

  const emptyZoneBg = docError
    ? isDark
      ? 'rgba(239, 68, 68, 0.1)'
      : '#FEF2F2'
    : isDark
      ? colors.surfaceAlt
      : '#F8FAFC';
  const emptyZoneBorder = docError ? '#DC2626' : isDark ? '#334155' : '#CBD5E1';

  const uploadedBg = isDark ? 'rgba(16, 185, 129, 0.12)' : '#F0FDF4';
  const uploadedBorder = isDark ? 'rgba(52, 211, 153, 0.45)' : '#86EFAC';
  const uploadedText = isDark ? '#A7F3D0' : '#0F766E';

  const failedBg = isDark ? 'rgba(239, 68, 68, 0.12)' : '#FEF2F2';
  const failedBorder = isDark ? 'rgba(248, 113, 113, 0.5)' : '#FCA5A5';

  const progressTrackBg = isDark ? '#1E293B' : '#E2E8F0';
  const progressBarColor = isDark ? '#2DD4BF' : '#07223B';

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
  });

  const indeterminateLeft = pulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['-35%', '100%'],
  });

  const clampedPct = Math.max(0, Math.min(100, Math.round(docState.progress || 0)));
  const previewUri = docState.uri || docState.url || '';
  const fileIsPdf = isPdfFile(docState);
  const formattedSize = formatFileSize(docState.fileSize);
  const displayFileName = docState.fileName || (fileIsPdf ? 'document.pdf' : 'document.jpg');

  return (
    <View
      onLayout={onLayout}
      style={[
        styles.card,
        {
          backgroundColor: cardBg,
          borderColor: inputError || docError ? (isDark ? 'rgba(248,113,113,0.45)' : '#FCA5A5') : cardBorder,
        },
      ]}
    >
      {/* Header Row */}
      <View style={styles.headerRow}>
        <Text allowFontScaling={false} style={[styles.cardTitle, { color: textPrimary }]} numberOfLines={1}>
          {title}
        </Text>
        <View
          style={[
            styles.badgePill,
            {
              backgroundColor: required ? requiredBadgeBg : optionalBadgeBg,
              borderColor: required ? requiredBadgeBorder : optionalBadgeBorder,
            },
          ]}
        >
          <Text
            allowFontScaling={false}
            style={[
              styles.badgeText,
              { color: required ? requiredBadgeText : optionalBadgeText },
            ]}
          >
            {required ? 'Required' : 'Optional'}
          </Text>
        </View>
      </View>

      {/* License Number Input */}
      <View style={styles.fieldGroup}>
        <Text allowFontScaling={false} style={[styles.inputLabel, { color: textMuted }]}>
          {inputLabel}
        </Text>
        <TextInput
          value={value}
          onChangeText={(txt) => onChangeText(txt.toUpperCase())}
          placeholder={placeholder}
          placeholderTextColor={isDark ? colors.textMuted : '#64748B'}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={maxLength}
          style={[
            styles.input,
            {
              backgroundColor: inputBg,
              borderColor: inputBorder,
              color: textPrimary,
            },
          ]}
        />
        {inputError ? (
          <View style={styles.inlineErrorRow}>
            <AlertCircle color="#DC2626" size={13} />
            <Text allowFontScaling={false} style={styles.inlineErrorText}>
              {inputError}
            </Text>
          </View>
        ) : helperText ? (
          <Text allowFontScaling={false} style={[styles.helperText, { color: textMuted }]}>
            {helperText}
          </Text>
        ) : null}
      </View>

      {/* Smart Upload Zone (4 real states) */}
      {docState.status === 'uploading' ? (
        <View
          style={[
            styles.uploadingBox,
            {
              backgroundColor: isDark ? 'rgba(7, 34, 59, 0.55)' : '#F0F6FC',
              borderColor: isDark ? '#334155' : '#BFDBFE',
            },
          ]}
        >
          <View style={styles.uploadingTopRow}>
            <Text allowFontScaling={false} style={[styles.uploadingTitle, { color: isDark ? '#E2E8F0' : '#07223B' }]}>
              {docState.indeterminate ? 'Uploading...' : `Uploading... ${clampedPct}%`}
            </Text>
            <Text
              allowFontScaling={false}
              style={[styles.uploadingFileName, { color: textMuted }]}
              numberOfLines={1}
              ellipsizeMode="middle"
            >
              {displayFileName}
            </Text>
          </View>
          <View style={[styles.progressTrack, { backgroundColor: progressTrackBg }]}>
            {docState.indeterminate ? (
              <Animated.View
                style={[
                  styles.progressIndeterminateBar,
                  {
                    backgroundColor: progressBarColor,
                    left: indeterminateLeft,
                  },
                ]}
              />
            ) : (
              <Animated.View
                style={[
                  styles.progressFill,
                  {
                    backgroundColor: progressBarColor,
                    width: progressWidth,
                  },
                ]}
              />
            )}
          </View>
        </View>
      ) : docState.status === 'uploaded' ? (
        <View
          style={[
            styles.uploadedBox,
            { backgroundColor: uploadedBg, borderColor: uploadedBorder },
          ]}
        >
          <View style={styles.uploadedMainRow}>
            {!fileIsPdf && previewUri ? (
              <Image
                source={{ uri: previewUri }}
                style={[styles.thumbnail, { backgroundColor: isDark ? colors.surfaceAlt : '#E2E8F0' }]}
                contentFit="cover"
                transition={150}
              />
            ) : (
              <View style={[styles.pdfIconBox, { backgroundColor: isDark ? 'rgba(220,38,38,0.2)' : '#FEE2E2' }]}>
                <FileText color="#DC2626" size={20} />
                <Text allowFontScaling={false} style={styles.pdfTag}>
                  PDF
                </Text>
              </View>
            )}

            <View style={styles.uploadedInfo}>
              <Text
                allowFontScaling={false}
                style={[styles.uploadedFileName, { color: textPrimary }]}
                numberOfLines={1}
                ellipsizeMode="middle"
              >
                {displayFileName}
              </Text>
              <View style={styles.uploadedMetaRow}>
                <View style={[styles.uploadedPill, { backgroundColor: isDark ? 'rgba(16,185,129,0.25)' : '#DCFCE7' }]}>
                  <CheckCircle2 color={isDark ? '#34D399' : '#059669'} size={11} />
                  <Text allowFontScaling={false} style={[styles.uploadedPillText, { color: uploadedText }]}>
                    Uploaded
                  </Text>
                </View>
                {formattedSize ? (
                  <Text allowFontScaling={false} style={[styles.fileSizeText, { color: textMuted }]}>
                    {formattedSize}
                  </Text>
                ) : null}
              </View>
            </View>
          </View>

          <View style={[styles.uploadedActions, { borderTopColor: isDark ? 'rgba(52,211,153,0.22)' : '#BBF7D0' }]}>
            <TouchableOpacity
              onPress={onPick}
              activeOpacity={0.75}
              style={[styles.actionBtn, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#FFFFFF' }]}
            >
              <RefreshCw color={isDark ? '#E2E8F0' : '#07223B'} size={13} />
              <Text allowFontScaling={false} style={[styles.actionBtnText, { color: isDark ? '#E2E8F0' : '#07223B' }]}>
                Change
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={onDelete}
              activeOpacity={0.75}
              accessibilityLabel={`Delete ${title} document`}
              style={[styles.deleteBtn, { backgroundColor: isDark ? 'rgba(239,68,68,0.18)' : '#FEF2F2' }]}
            >
              <Trash2 color="#DC2626" size={14} />
              <Text allowFontScaling={false} style={styles.deleteBtnText}>
                Delete
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : docState.status === 'error' ? (
        <View>
          <TouchableOpacity
            onPress={onPick}
            activeOpacity={0.8}
            style={[styles.failedBox, { backgroundColor: failedBg, borderColor: failedBorder }]}
          >
            <View style={[styles.uploadIconCircle, { backgroundColor: isDark ? 'rgba(239,68,68,0.22)' : '#FEE2E2' }]}>
              <AlertCircle color="#DC2626" size={19} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text allowFontScaling={false} style={styles.failedTitle}>
                Upload failed — Tap to retry
              </Text>
              <Text allowFontScaling={false} style={[styles.failedSub, { color: textMuted }]} numberOfLines={2}>
                {docState.errorMessage || 'JPG, PNG or PDF • Max 5 MB'}
              </Text>
            </View>
          </TouchableOpacity>
          {docError ? (
            <View style={styles.inlineErrorRow}>
              <AlertCircle color="#DC2626" size={13} />
              <Text allowFontScaling={false} style={styles.inlineErrorText}>
                {docError}
              </Text>
            </View>
          ) : null}
        </View>
      ) : (
        <View>
          <TouchableOpacity
            onPress={onPick}
            activeOpacity={0.78}
            style={[styles.emptyBox, { backgroundColor: emptyZoneBg, borderColor: emptyZoneBorder }]}
          >
            <View
              style={[
                styles.uploadIconCircle,
                {
                  backgroundColor: docError
                    ? isDark
                      ? 'rgba(239,68,68,0.2)'
                      : '#FEE2E2'
                    : isDark
                      ? 'rgba(45,212,191,0.14)'
                      : '#EBF3FA',
                },
              ]}
            >
              <UploadCloud color={docError ? '#DC2626' : isDark ? '#2DD4BF' : '#07223B'} size={20} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text
                allowFontScaling={false}
                style={[styles.emptyTitle, { color: docError ? '#DC2626' : textPrimary }]}
              >
                {uploadLabel}
              </Text>
              <Text allowFontScaling={false} style={[styles.emptySub, { color: textMuted }]}>
                JPG, PNG or PDF • Max 5 MB
              </Text>
            </View>
          </TouchableOpacity>
          {docError ? (
            <View style={styles.inlineErrorRow}>
              <AlertCircle color="#DC2626" size={13} />
              <Text allowFontScaling={false} style={styles.inlineErrorText}>
                {docError}
              </Text>
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    gap: 12,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitle: {
    fontFamily: FONT_BOLD,
    fontSize: 14,
    flex: 1,
    minWidth: 0,
    includeFontPadding: false,
  },
  badgePill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    flexShrink: 0,
  },
  badgeText: {
    fontFamily: FONT_BOLD,
    fontSize: 10.5,
    includeFontPadding: false,
  },
  fieldGroup: {
    gap: 7,
  },
  inputLabel: {
    fontFamily: FONT_SEMIBOLD,
    fontSize: 11.5,
    includeFontPadding: false,
  },
  input: {
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontFamily: FONT_SEMIBOLD,
    fontSize: 13.5,
    includeFontPadding: false,
  },
  helperText: {
    fontFamily: FONT_REGULAR,
    fontSize: 11,
    includeFontPadding: false,
  },
  inlineErrorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
  },
  inlineErrorText: {
    fontFamily: FONT_SEMIBOLD,
    fontSize: 11.5,
    color: '#DC2626',
    flex: 1,
    minWidth: 0,
    includeFontPadding: false,
  },
  emptyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 14,
  },
  uploadIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  emptyTitle: {
    fontFamily: FONT_SEMIBOLD,
    fontSize: 12.5,
    includeFontPadding: false,
  },
  emptySub: {
    fontFamily: FONT_REGULAR,
    fontSize: 11,
    marginTop: 2,
    includeFontPadding: false,
  },
  uploadingBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 8,
  },
  uploadingTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  uploadingTitle: {
    fontFamily: FONT_BOLD,
    fontSize: 12,
    flexShrink: 0,
    includeFontPadding: false,
  },
  uploadingFileName: {
    fontFamily: FONT_REGULAR,
    fontSize: 11,
    flex: 1,
    textAlign: 'right',
    minWidth: 0,
    includeFontPadding: false,
  },
  progressTrack: {
    width: '100%',
    height: 7,
    borderRadius: 999,
    overflow: 'hidden',
    position: 'relative',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  progressIndeterminateBar: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: '35%',
    borderRadius: 999,
  },
  uploadedBox: {
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  uploadedMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
  },
  thumbnail: {
    width: 44,
    height: 44,
    borderRadius: 8,
    backgroundColor: '#E2E8F0',
    flexShrink: 0,
  },
  pdfIconBox: {
    width: 44,
    height: 44,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  pdfTag: {
    fontFamily: FONT_BOLD,
    fontSize: 8.5,
    color: '#DC2626',
    marginTop: 1,
    includeFontPadding: false,
  },
  uploadedInfo: {
    flex: 1,
    minWidth: 0,
    gap: 5,
  },
  uploadedFileName: {
    fontFamily: FONT_SEMIBOLD,
    fontSize: 12.5,
    includeFontPadding: false,
  },
  uploadedMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flexWrap: 'wrap',
  },
  uploadedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 999,
  },
  uploadedPillText: {
    fontFamily: FONT_BOLD,
    fontSize: 10.5,
    includeFontPadding: false,
  },
  fileSizeText: {
    fontFamily: FONT_REGULAR,
    fontSize: 10.5,
    includeFontPadding: false,
  },
  uploadedActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderTopWidth: 1,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  actionBtnText: {
    fontFamily: FONT_BOLD,
    fontSize: 11.5,
    includeFontPadding: false,
  },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  deleteBtnText: {
    fontFamily: FONT_BOLD,
    fontSize: 11.5,
    color: '#DC2626',
    includeFontPadding: false,
  },
  failedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  failedTitle: {
    fontFamily: FONT_BOLD,
    fontSize: 12.5,
    color: '#DC2626',
    includeFontPadding: false,
  },
  failedSub: {
    fontFamily: FONT_REGULAR,
    fontSize: 11,
    marginTop: 2,
    includeFontPadding: false,
  },
});
