import { Platform } from 'react-native';

export const TAB_DOCK_HEIGHT = 62;
export const TAB_DOCK_HORIZONTAL_MARGIN = 12;

export function getTabDockBottomMargin(insetBottom: number): number {
  if (Platform.OS === 'ios') {
    return insetBottom > 0 ? Math.max(insetBottom - 20, 12) : 12;
  }
  return Math.max(insetBottom, 10);
}

export function getTabDockTotalHeight(insetBottom: number): number {
  return TAB_DOCK_HEIGHT + getTabDockBottomMargin(insetBottom);
}
