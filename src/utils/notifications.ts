import { triggerSuccessHaptic } from './haptics';

export async function triggerLocalAlert(_title?: string, _body?: string): Promise<void> {
  try {
    triggerSuccessHaptic();
  } catch {
    // Non-blocking fallback
  }
}
