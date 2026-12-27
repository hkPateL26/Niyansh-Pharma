import React from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronRight,
  FileText,
  Image as ImageIcon,
  Info,
  LogOut,
  MessageCircle,
  Share2,
  Upload,
} from 'lucide-react-native';
import { useTheme } from '../context/ThemeContext';

const FONT_REGULAR = 'PlusJakartaSans_400Regular';
const FONT_SEMIBOLD = 'PlusJakartaSans_600SemiBold';
const FONT_BOLD = 'PlusJakartaSans_700Bold';

export type DialogVariant = 'info' | 'danger' | 'warning' | 'success' | 'picker' | 'logout';

export type DialogIconName =
  | 'camera'
  | 'gallery'
  | 'pdf'
  | 'csv'
  | 'whatsapp'
  | 'share'
  | 'upload'
  | 'logout'
  | 'warning'
  | 'danger'
  | 'info'
  | 'success';

export interface DialogPickerOption {
  label: string;
  subtitle?: string;
  icon?: DialogIconName;
  destructive?: boolean;
  onPress: () => void | Promise<void>;
}

export interface DialogConfig {
  variant?: DialogVariant;
  icon?: DialogIconName;
  title: string;
  message?: string;
  /** Cancel button label (shown on confirm dialogs and below picker options). */
  cancelText?: string;
  /** Confirm button label (for 1- or 2-button dialog mode). */
  confirmText?: string;
  /** Make confirm button solid red (#DC2626). */
  confirmDestructive?: boolean;
  /** Hide Cancel button (useful for single-CTA dialogs like Session Expired). */
  hideCancel?: boolean;
  onConfirm?: () => void | Promise<void>;
  onCancel?: () => void;
  /** When provided, renders a multi-option action picker list instead of a confirm row. */
  options?: DialogPickerOption[];
}

interface AppDialogModalProps {
  visible: boolean;
  config: DialogConfig | null;
  onClose: () => void;
}

function renderIcon(name: DialogIconName | undefined, color: string, size = 22) {
  switch (name) {
    case 'camera':
      return <Camera color={color} size={size} strokeWidth={2} />;
    case 'gallery':
      return <ImageIcon color={color} size={size} strokeWidth={2} />;
    case 'pdf':
      return <FileText color={color} size={size} strokeWidth={2} />;
    case 'csv':
      return <FileText color={color} size={size} strokeWidth={2} />;
    case 'whatsapp':
      return <MessageCircle color={color} size={size} strokeWidth={2} />;
    case 'share':
      return <Share2 color={color} size={size} strokeWidth={2} />;
    case 'upload':
      return <Upload color={color} size={size} strokeWidth={2} />;
    case 'logout':
      return <LogOut color={color} size={size} strokeWidth={2} />;
    case 'warning':
      return <AlertTriangle color={color} size={size} strokeWidth={2.1} />;
    case 'danger':
      return <AlertCircle color={color} size={size} strokeWidth={2.1} />;
    case 'success':
      return <CheckCircle2 color={color} size={size} strokeWidth={2.1} />;
    case 'info':
    default:
      return <Info color={color} size={size} strokeWidth={2.1} />;
  }
}

function getVariantStyle(variant: DialogVariant, isDark: boolean) {
  switch (variant) {
    case 'danger':
      return {
        fg: '#DC2626',
        bg: isDark ? 'rgba(239, 68, 68, 0.2)' : '#FEE2E2',
        defaultIcon: 'danger' as DialogIconName,
      };
    case 'warning':
      return {
        fg: '#D97706',
        bg: isDark ? 'rgba(245, 158, 11, 0.2)' : '#FEF3C7',
        defaultIcon: 'warning' as DialogIconName,
      };
    case 'logout':
      return {
        fg: '#DC2626',
        bg: isDark ? 'rgba(239, 68, 68, 0.2)' : '#FEF2F2',
        defaultIcon: 'logout' as DialogIconName,
      };
    case 'success':
      return {
        fg: '#059669',
        bg: isDark ? 'rgba(16, 185, 129, 0.2)' : '#ECFDF5',
        defaultIcon: 'success' as DialogIconName,
      };
    case 'picker':
      return {
        fg: isDark ? '#2DD4BF' : '#0D9488',
        bg: isDark ? 'rgba(45, 212, 191, 0.16)' : 'rgba(13, 148, 136, 0.12)',
        defaultIcon: 'upload' as DialogIconName,
      };
    case 'info':
    default:
      return {
        fg: isDark ? '#2DD4BF' : '#07223B',
        bg: isDark ? 'rgba(45, 212, 191, 0.16)' : 'rgba(7, 34, 59, 0.1)',
        defaultIcon: 'info' as DialogIconName,
      };
  }
}

/**
 * Branded centered modal dialog replacing native grey Alert.alert popups.
 * Supports 1-button alerts, 50/50 2-button confirmations, and multi-option action pickers.
 */
export function AppDialogModal({ visible, config, onClose }: AppDialogModalProps) {
  const { isDark, colors } = useTheme();

  if (!config) return null;

  const variant = config.variant || (config.options?.length ? 'picker' : 'info');
  const vStyle = getVariantStyle(variant, isDark);
  const isPicker = Boolean(config.options && config.options.length > 0);
  const cardBg = isDark ? '#0F1E33' : '#FFFFFF';
  const borderColor = isDark ? '#243B55' : '#E2E8F0';
  const titleColor = isDark ? '#F8FAFC' : '#07223B';
  const msgColor = isDark ? '#CBD5E1' : '#475569';
  const cancelBg = isDark ? '#162840' : '#FFFFFF';
  const cancelBorder = isDark ? '#334E6D' : '#CBD5E1';
  const cancelTextColor = isDark ? '#E2E8F0' : '#334155';
  const optionBg = isDark ? '#162840' : '#F8FAFC';

  const handleCancel = () => {
    const cb = config.onCancel;
    onClose();
    if (cb) cb();
  };

  const handleConfirm = () => {
    const cb = config.onConfirm;
    onClose();
    if (cb) {
      const run = () => {
        void cb();
      };
      if (Platform.OS === 'ios') {
        setTimeout(run, 180);
      } else {
        requestAnimationFrame(run);
      }
    }
  };

  const handlePickOption = (opt: DialogPickerOption) => {
    onClose();
    void opt.onPress();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={handleCancel}
    >
      <Pressable style={styles.backdrop} onPress={handleCancel}>
        <Pressable
          style={[
            styles.card,
            { backgroundColor: cardBg, borderColor },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          {/* Top circular icon badge */}
          <View style={[styles.iconBadge, { backgroundColor: vStyle.bg }]}>
            {renderIcon(config.icon || vStyle.defaultIcon, vStyle.fg, 24)}
          </View>

          <Text allowFontScaling={false} style={[styles.title, { color: titleColor }]}>
            {config.title}
          </Text>

          {config.message ? (
            <Text allowFontScaling={false} style={[styles.message, { color: msgColor }]}>
              {config.message}
            </Text>
          ) : null}

          {isPicker ? (
            <View style={styles.optionsList}>
              {config.options!.map((opt, idx) => {
                const optColor = opt.destructive
                  ? '#DC2626'
                  : isDark
                    ? '#F8FAFC'
                    : '#0F172A';
                const optIconColor = opt.destructive
                  ? '#DC2626'
                  : isDark
                    ? '#2DD4BF'
                    : '#0D9488';
                return (
                  <TouchableOpacity
                    key={`${opt.label}-${idx}`}
                    activeOpacity={0.8}
                    onPress={() => handlePickOption(opt)}
                    style={[
                      styles.optionRow,
                      { backgroundColor: optionBg, borderColor },
                    ]}
                  >
                    <View
                      style={[
                        styles.optionIconBox,
                        {
                          backgroundColor: opt.destructive
                            ? 'rgba(220,38,38,0.12)'
                            : isDark
                              ? 'rgba(45,212,191,0.15)'
                              : 'rgba(13,148,136,0.12)',
                        },
                      ]}
                    >
                      {renderIcon(opt.icon || 'upload', optIconColor, 18)}
                    </View>
                    <View style={styles.optionTextWrap}>
                      <Text
                        allowFontScaling={false}
                        numberOfLines={1}
                        style={[styles.optionLabel, { color: optColor }]}
                      >
                        {opt.label}
                      </Text>
                      {opt.subtitle ? (
                        <Text
                          allowFontScaling={false}
                          numberOfLines={1}
                          style={[styles.optionSub, { color: msgColor }]}
                        >
                          {opt.subtitle}
                        </Text>
                      ) : null}
                    </View>
                    <ChevronRight color={isDark ? '#64748B' : '#94A3B8'} size={17} />
                  </TouchableOpacity>
                );
              })}

              <TouchableOpacity
                activeOpacity={0.82}
                onPress={handleCancel}
                style={[
                  styles.pickerCancelBtn,
                  { backgroundColor: cancelBg, borderColor: cancelBorder },
                ]}
              >
                <Text
                  allowFontScaling={false}
                  style={[styles.cancelBtnText, { color: cancelTextColor }]}
                >
                  {config.cancelText || 'Cancel'}
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.btnRow}>
              {!config.hideCancel ? (
                <TouchableOpacity
                  activeOpacity={0.82}
                  onPress={handleCancel}
                  style={[
                    styles.actionBtn,
                    {
                      backgroundColor: cancelBg,
                      borderColor: cancelBorder,
                      borderWidth: 1,
                    },
                  ]}
                >
                  <Text
                    allowFontScaling={false}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    style={[styles.cancelBtnText, { color: cancelTextColor }]}
                  >
                    {config.cancelText || 'Cancel'}
                  </Text>
                </TouchableOpacity>
              ) : null}

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={handleConfirm}
                style={[
                  styles.actionBtn,
                  {
                    backgroundColor: config.confirmDestructive
                      ? '#DC2626'
                      : colors.btnPrimary,
                  },
                ]}
              >
                <Text
                  allowFontScaling={false}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={styles.confirmBtnText}
                >
                  {config.confirmText || 'OK'}
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 23, 0.58)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 18,
    alignItems: 'center',
    shadowColor: '#020617',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 22,
    elevation: 12,
  },
  iconBadge: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  title: {
    fontFamily: FONT_BOLD,
    fontSize: 17,
    lineHeight: 22,
    textAlign: 'center',
    includeFontPadding: false,
  },
  message: {
    fontFamily: FONT_REGULAR,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: 6,
  },
  optionsList: {
    width: '100%',
    marginTop: 16,
    gap: 9,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  optionIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  optionTextWrap: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  optionLabel: {
    fontFamily: FONT_BOLD,
    fontSize: 13.5,
    includeFontPadding: false,
  },
  optionSub: {
    fontFamily: FONT_REGULAR,
    fontSize: 11.5,
    includeFontPadding: false,
  },
  pickerCancelBtn: {
    marginTop: 4,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnRow: {
    flexDirection: 'row',
    width: '100%',
    gap: 10,
    marginTop: 18,
  },
  actionBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontFamily: FONT_SEMIBOLD,
    fontSize: 13.5,
    includeFontPadding: false,
  },
  confirmBtnText: {
    fontFamily: FONT_BOLD,
    fontSize: 13.5,
    color: '#FFFFFF',
    includeFontPadding: false,
  },
});
