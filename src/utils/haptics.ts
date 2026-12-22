import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

const canHaptic = Platform.OS !== 'web';

export async function triggerSelectionHaptic() {
  if (!canHaptic) return;
  try {
    await Haptics.selectionAsync();
  } catch {
    // Ignore on unsupported devices
  }
}

export async function triggerLightHaptic() {
  if (!canHaptic) return;
  try {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  } catch {
    // Ignore on unsupported devices
  }
}

export async function triggerMediumHaptic() {
  if (!canHaptic) return;
  try {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  } catch {
    // Ignore on unsupported devices
  }
}

export async function triggerSuccessHaptic() {
  if (!canHaptic) return;
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  } catch {
    // Ignore on unsupported devices
  }
}

export async function triggerWarningHaptic() {
  if (!canHaptic) return;
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
  } catch {
    // Ignore on unsupported devices
  }
}

export const haptics = {
  selection: triggerSelectionHaptic,
  light: triggerLightHaptic,
  medium: triggerMediumHaptic,
  success: triggerSuccessHaptic,
  warning: triggerWarningHaptic,
};
