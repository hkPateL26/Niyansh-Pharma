export const CHEMIST_PORTAL_TAB_NAME = 'niyansh_chemist_portal';

const PORTAL_PATH_PREFIXES = [
  '/dashboard',
  '/portal',
  '/retailer-dashboard',
  '/quick-order',
  '/order',
  '/my-orders',
  '/outstanding',
  '/ledger',
  '/checkout',
];

export function isPortalPathname(pathname = '') {
  return PORTAL_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

/**
 * Opens or focuses the single named Chemist B2B Portal tab (`niyansh_chemist_portal`).
 * If the tab is already open on the portal, it focuses that existing tab instead of
 * opening duplicate tabs or resetting the chemist's active portal route.
 */
export function openOrFocusChemistPortalTab({
  navigate = null,
  targetPath = '/dashboard',
  isStandalone = false,
  navigateIfAlreadyOpen = false,
} = {}) {
  if (typeof window === 'undefined') return;

  const isMobileViewport = window.innerWidth <= 768;
  if (isStandalone || isMobileViewport) {
    if (typeof navigate === 'function') {
      navigate(targetPath);
    } else {
      window.location.assign(targetPath);
    }
    return;
  }

  const targetUrl = `${window.location.origin}${targetPath}`;

  try {
    // Reuse existing named portal window without reloading if already open on a portal page
    const portalWin = window.open('', CHEMIST_PORTAL_TAB_NAME);

    if (portalWin && !portalWin.closed) {
      // If current tab itself happens to carry the portal name (e.g. navigated back to '/'), navigate locally
      if (portalWin === window) {
        if (typeof navigate === 'function') {
          navigate(targetPath);
        } else {
          window.location.assign(targetPath);
        }
        return;
      }

      let shouldNavigate = navigateIfAlreadyOpen;
      try {
        const currentHref = portalWin.location?.href || '';
        const currentPath = portalWin.location?.pathname || '';
        const sameOrigin = currentHref.startsWith(window.location.origin);
        if (!sameOrigin || currentHref === 'about:blank' || !isPortalPathname(currentPath)) {
          shouldNavigate = true;
        }
      } catch (_) {
        shouldNavigate = true;
      }

      if (shouldNavigate) {
        portalWin.location.href = targetUrl;
      }
      portalWin.focus();
      return;
    }
  } catch (err) {
    console.warn('Could not reuse chemist portal tab cleanly:', err);
  }

  // Fallback: open named target directly
  try {
    const win = window.open(targetUrl, CHEMIST_PORTAL_TAB_NAME);
    if (win) {
      win.focus();
    }
  } catch (err) {
    console.warn('Fallback portal tab open failed:', err);
  }
}
