import * as Haptics from 'expo-haptics';

export async function triggerSelectionHaptic() {
  try {
    await Haptics.selectionAsync();
  } catch {
    // Ignore on unsupported platforms
  }
}

export async function triggerLightHaptic() {
  try {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  } catch {
    // Ignore on unsupported platforms
  }
}

export async function triggerMediumHaptic() {
  try {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  } catch {
    // Ignore on unsupported platforms
  }
}

export async function triggerSuccessHaptic() {
  try {
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  } catch {
    // Ignore on unsupported platforms
  }
}
