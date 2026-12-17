import React, { useState, useEffect, useRef, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Toaster, toast } from 'sonner';
import { LazyMotion, MotionConfig, m } from 'framer-motion';
import Lenis from 'lenis';
import { attachLenisScrollSync, refreshScrollEngine } from './utils/scrollEngine';

const loadMotionFeatures = () => import('./utils/motionFeatures').then((mod) => mod.default);
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './utils/queryClient';
import { acquireBodyScrollLock } from './hooks/useBodyScrollLock';
import { useCartStore } from './store/useCartStore';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import Header from './components/Header';
import Footer from './components/Footer';
import EnquiryCartModal from './components/EnquiryCartModal';
import AuthModal from './components/AuthModal';
import Home from './pages/Home';
import ScrollToTop from './components/ScrollToTop';
import MobileBottomNav from './components/MobileBottomNav';
import AIAssistant from './components/AIAssistant';
import FloatingOrderWidget from './components/FloatingOrderWidget';
import PwaManager from './components/PwaManager';
import PullToRefreshShell from './components/PullToRefreshShell';
import SecurityVerification from './components/SecurityVerification';
import ErrorBoundary from './components/ErrorBoundary';
import CommandPalette from './components/CommandPalette';
import MaintenancePage from './components/MaintenancePage';
import { usePwaInstall } from './hooks/usePwaInstall';

// Retry-capable lazy loader: recovers automatically if a deployment invalidates old chunk hashes
function lazyWithRetry(importer) {
  return React.lazy(async () => {
    try {
      return await importer();
    } catch (err) {
      const msg = String(err?.message || err || '');
      const isChunkError =
        msg.includes('dynamically imported module') ||
        msg.includes('Importing a module script failed') ||
        msg.includes('ChunkLoadError') ||
        msg.includes('Failed to fetch');

      if (isChunkError && typeof window !== 'undefined') {
        const lastReload = Number(sessionStorage.getItem('np_chunk_reload_at') || 0);
        if (Date.now() - lastReload > 15000) {
          sessionStorage.setItem('np_chunk_reload_at', String(Date.now()));
          if ('caches' in window) {
            try {
              const keys = await caches.keys();
              await Promise.all(keys.map((k) => caches.delete(k)));
            } catch (_) {}
          }
          window.location.reload();
          return new Promise(() => {});
        }
      }
      throw err;
    }
  });
}

// Route-level code splitting for faster initial mobile/desktop loads
const About = lazyWithRetry(() => import('./pages/About'));
const Products = lazyWithRetry(() => import('./pages/Products'));
const OurProducts = lazyWithRetry(() => import('./pages/OurProducts'));
const ProductDetail = lazyWithRetry(() => import('./pages/ProductDetail'));
const Contact = lazyWithRetry(() => import('./pages/Contact'));
const Career = lazyWithRetry(() => import('./pages/Career'));
const Partner = lazyWithRetry(() => import('./pages/Partner'));
const Supplier = lazyWithRetry(() => import('./pages/Supplier'));
const Manufacturing = lazyWithRetry(() => import('./pages/Manufacturing'));
const QuickOrder = lazyWithRetry(() => import('./pages/QuickOrder'));
const OutstandingLedger = lazyWithRetry(() => import('./pages/OutstandingLedger'));
const RetailerDashboard = lazyWithRetry(() => import('./pages/RetailerDashboard'));
const Cart = lazyWithRetry(() => import('./pages/Cart'));
const Checkout = lazyWithRetry(() => import('./pages/Checkout'));
const OrderConfirmation = lazyWithRetry(() => import('./pages/OrderConfirmation'));
const CompanyDirectory = lazyWithRetry(() => import('./pages/CompanyDirectory'));
const CompanyDetail = lazyWithRetry(() => import('./pages/CompanyDetail'));
const SecurityCheck = lazyWithRetry(() => import('./pages/SecurityCheck'));
const PrivacyPolicy = lazyWithRetry(() => import('./pages/PrivacyPolicy'));
const DeleteAccount = lazyWithRetry(() => import('./pages/DeleteAccount'));
const Admin = lazyWithRetry(() => import('./pages/Admin'));

function RoutePageFallback() {
  const { t } = useLanguage();
  return (
    <div className="np-route-fallback" aria-busy="true" aria-label={t('common.loadingPage', 'Loading page')} />
  );
}

// Security Auth Guard: blocks unauthenticated access and forces login if user presses Back after logout
function ProtectedRoute({ children }) {
  const { isLoggedIn, user, openAuth } = useAuth();
  const location = useLocation();

  useEffect(() => {
    if (!isLoggedIn && !user) {
      openAuth();
    }
  }, [isLoggedIn, user, openAuth]);

  if (!isLoggedIn && !user) {
    return <Navigate to="/" replace state={{ from: location }} />;
  }

  return children;
}

function AppContent() {
  const [enquiryCart, setEnquiryCart] = useState([]);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [pendingCartProduct, setPendingCartProduct] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const lenisRef = useRef(null);
  const location = useLocation();
  const { isDark } = useTheme();
  
  // Auth state from centralized context
  const { user, token, login, logout, isAuthOpen, openAuth, closeAuth } = useAuth();

  // Cloudflare-Style Bot Security Verification Gate State (Non-blocking for legitimate public visitors)
  const [isSecurityCleared, setIsSecurityCleared] = useState(() => {
    if (typeof window === 'undefined') return true;
    if (localStorage.getItem('niyansh_bypass_security') === 'true') return true;
    const params = new URLSearchParams(window.location.search);
    if (params.has('verify') || params.has('test-security')) return false;
    return true;
  });

  // Detect whether app is opened in PWA Standalone Mode (Installed App on Home Screen)
  const { isStandalone } = usePwaInstall();

  // Dynamic Maintenance Mode state (toggled by SuperAdmin from Admin Console)
  const [maintenanceState, setMaintenanceState] = useState({ enabled: false, note: '' });
  useEffect(() => {
    let active = true;
    const fetchStatus = async () => {
      try {
        const res = await fetch('/api/settings/maintenance-status', { cache: 'no-store' });
        const data = await res.json().catch(() => ({}));
        if (active && typeof data?.enabled === 'boolean') {
          setMaintenanceState({ enabled: data.enabled, note: data.note || '' });
        }
      } catch (_) {}
    };
    fetchStatus();
    const onUpdated = (e) => {
      if (e?.detail && typeof e.detail.enabled === 'boolean') {
        setMaintenanceState({ enabled: e.detail.enabled, note: e.detail.note || '' });
      } else {
        fetchStatus();
      }
    };
    window.addEventListener('maintenance:updated', onUpdated);
    const intervalId = window.setInterval(fetchStatus, 60000);
    return () => {
      active = false;
      window.removeEventListener('maintenance:updated', onUpdated);
      window.clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (isStandalone) {
      document.body.classList.add('standalone-pwa');
    } else {
      document.body.classList.remove('standalone-pwa');
    }
  }, [isStandalone]);

  // Detect whether current view is within the B2B Chemist Workstation
  const isB2BPortal = location.pathname.startsWith('/dashboard') || 
                      location.pathname.startsWith('/portal') || 
                      location.pathname.startsWith('/retailer-dashboard') ||
                      location.pathname.startsWith('/quick-order') || 
                      location.pathname.startsWith('/order') || 
                      location.pathname.startsWith('/my-orders') ||
                      location.pathname.startsWith('/cart') ||
                      location.pathname.startsWith('/checkout') ||
                      location.pathname.startsWith('/outstanding') || 
                      location.pathname.startsWith('/ledger');

  // Security guard for back-forward cache (bfcache) and browser history navigation
  useEffect(() => {
    const handleNavigationSecurity = () => {
      const savedUser = localStorage.getItem('niyansh_user');
      const isProtected = ['/dashboard', '/portal', '/retailer-dashboard', '/quick-order', '/order', '/checkout', '/outstanding', '/ledger']
        .some(path => location.pathname.startsWith(path));

      if (!savedUser && isProtected) {
        openAuth();
      }
    };

    const handlePageShow = (event) => {
      if (event.persisted) {
        handleNavigationSecurity();
      }
    };

    window.addEventListener('pageshow', handlePageShow);
    window.addEventListener('popstate', handleNavigationSecurity);
    return () => {
      window.removeEventListener('pageshow', handlePageShow);
      window.removeEventListener('popstate', handleNavigationSecurity);
    };
  }, [location.pathname, openAuth]);

  // Real-time Public Visitor Tracking (Non-blocking telemetry)
  useEffect(() => {
    // Exclude internal admin panel visits from public analytics
    if (location.pathname.startsWith('/admin')) return;

    try {
      let sid = sessionStorage.getItem('niyansh_visitor_sid');
      if (!sid) {
        sid = 'v_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 9);
        sessionStorage.setItem('niyansh_visitor_sid', sid);
      }

      const payload = {
        path: location.pathname,
        pageTitle: document.title || 'Niyansh Pharma',
        referrer: document.referrer || 'Direct',
        sessionId: sid
      };

      // Non-blocking fetch with keepalive
      fetch('/api/analytics/track', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        keepalive: true
      }).catch(() => {});
    } catch (e) {
      // Ignore background telemetry errors
    }
  }, [location.pathname]);

  // Load cart from localStorage (strictly for authenticated chemists only)
  useEffect(() => {
    if (!user) {
      setEnquiryCart([]);
      return;
    }
    const savedCart = localStorage.getItem('niyansh_enquiry_cart');
    if (savedCart) {
      try {
        setEnquiryCart(JSON.parse(savedCart));
      } catch (e) {
        console.error('Error loading cart from local storage', e);
      }
    }
  }, [user]);

  // Listen for Quick Order Pad cart updates so Header cart & EnquiryCartModal stay unified
  useEffect(() => {
    const handleQuickOrderSync = (e) => {
      if (!user) return;
      const nextCart = e?.detail;
      if (Array.isArray(nextCart)) {
        setEnquiryCart(nextCart);
      }
    };
    window.addEventListener('niyansh:quickorder-cart-sync', handleQuickOrderSync);
    return () => window.removeEventListener('niyansh:quickorder-cart-sync', handleQuickOrderSync);
  }, [user]);

  // Save cart to localStorage, sync Zustand store, and notify QuickOrder whenever it changes
  useEffect(() => {
    if (user) {
      localStorage.setItem('niyansh_enquiry_cart', JSON.stringify(enquiryCart));
      useCartStore.getState().syncFromItems(enquiryCart);
    } else {
      localStorage.removeItem('niyansh_enquiry_cart');
      useCartStore.getState().clearMap();
    }
    window.dispatchEvent(new CustomEvent('niyansh:cart-updated', { detail: enquiryCart }));
  }, [enquiryCart, user]);

  // Idle background prefetch of high-traffic routes for 0ms navigation after initial paint
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (conn?.saveData) return;

    const prefetchTopRoutes = () => {
      import('./pages/Products').catch(() => {});
      import('./pages/CompanyDirectory').catch(() => {});
      if (user) {
        import('./pages/QuickOrder').catch(() => {});
        import('./pages/RetailerDashboard').catch(() => {});
      }
    };

    let idleId = null;
    const timer = setTimeout(() => {
      if ('requestIdleCallback' in window) {
        idleId = window.requestIdleCallback(prefetchTopRoutes, { timeout: 2000 });
      } else {
        prefetchTopRoutes();
      }
    }, 4500);
    return () => {
      clearTimeout(timer);
      if (idleId !== null && 'cancelIdleCallback' in window) {
        window.cancelIdleCallback(idleId);
      }
    };
  }, [user]);

  const isAdminRoute = location.pathname.startsWith('/admin');

  // Lenis buttery-smooth wheel scroll + GSAP ScrollTrigger sync
  // Disabled on Tier B B2B portals, Admin routes, and under prefers-reduced-motion
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    if (isB2BPortal || isAdminRoute) return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;

    const lenis = new Lenis({
      autoRaf: false,
      lerp: 0.1,
      smoothWheel: true,
      anchors: true,
      prevent: (node) =>
        Boolean(
          node?.closest?.(
            '[data-lenis-prevent], .admin-glass-sidebar, .admin-desktop-sidebar, .catalog-filter-sidebar, .sidebar-body, .retailer-tabs-bar, .touch-scroll-row, .np-cmdk-list, [role="dialog"], [aria-modal="true"], .admin-modal-overlay, .admin-modal-card, .admin-modal-workspace, .modal-backdrop-center, .modal-content-card, .modal-overlay, .sidebar-backdrop, .sidebar-panel, .np-vaul-drawer, .np-vaul-overlay, .mobile-nav-drawer, .ai-chat-window, .np-cmdk-overlay'
          )
        )
    });
    lenisRef.current = lenis;
    window.__npLenis = lenis;

    const detachSync = attachLenisScrollSync(lenis);

    return () => {
      detachSync();
      lenis.destroy();
      lenisRef.current = null;
      if (window.__npLenis === lenis) {
        delete window.__npLenis;
      }
    };
  }, [isB2BPortal, isAdminRoute]);

  // Recalculate ScrollTrigger geometry cleanly after route transitions settle
  useEffect(() => {
    if (isB2BPortal || isAdminRoute) return undefined;
    const id = window.setTimeout(() => {
      refreshScrollEngine();
    }, 120);
    return () => window.clearTimeout(id);
  }, [location.pathname, isB2BPortal, isAdminRoute]);

  // Global modal & drawer observer: keeps Lenis paused & background locked whenever ANY dialog/overlay is mounted
  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;

    const OVERLAY_PAUSE_SELECTOR =
      '[aria-modal="true"], [role="dialog"]:not(.ai-smart-trigger-btn), .admin-modal-overlay, .modal-backdrop-center, .sidebar-backdrop, [data-vaul-drawer], .np-vaul-overlay, .np-cmdk-overlay, [data-modal-lock="true"]';
    const BODY_LOCK_SELECTOR =
      '[aria-modal="true"]:not([data-vaul-drawer]):not(.mobile-nav-drawer), [role="dialog"]:not(.ai-smart-trigger-btn):not([data-vaul-drawer]):not(.mobile-nav-drawer), .admin-modal-overlay, .modal-backdrop-center, [data-modal-lock="true"]';

    let releaseGlobalLock = null;

    const syncModalScrollState = () => {
      const hasAnyOverlay = Boolean(document.querySelector(OVERLAY_PAUSE_SELECTOR));
      const hasBlockingModal = Boolean(document.querySelector(BODY_LOCK_SELECTOR));

      if (hasBlockingModal && !releaseGlobalLock) {
        releaseGlobalLock = acquireBodyScrollLock();
      } else if (!hasBlockingModal && releaseGlobalLock) {
        releaseGlobalLock();
        releaseGlobalLock = null;
      }

      const lenis = lenisRef.current;
      if (lenis) {
        if (hasAnyOverlay || document.body.classList.contains('np-modal-open')) {
          lenis.stop();
        } else {
          lenis.dimensions?.resize?.();
          lenis.start();
        }
      }
    };

    syncModalScrollState();
    const observer = new MutationObserver(syncModalScrollState);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['role', 'aria-modal', 'class', 'data-vaul-drawer', 'data-modal-lock']
    });

    return () => {
      observer.disconnect();
      if (releaseGlobalLock) {
        releaseGlobalLock();
        releaseGlobalLock = null;
      }
    };
  }, []);

  // Also ensure Lenis stops immediately when React header/cart drawer flags toggle
  useEffect(() => {
    const lenis = lenisRef.current;
    if (!lenis) return;
    if (isCartOpen || isAuthOpen || isMobileMenuOpen || document.body.classList.contains('np-modal-open')) {
      lenis.stop();
    } else {
      const hasOverlay = Boolean(
        document.querySelector('[aria-modal="true"], [role="dialog"]:not(.ai-smart-trigger-btn), [data-vaul-drawer], .sidebar-backdrop, .np-cmdk-overlay')
      );
      if (!hasOverlay) {
        lenis.dimensions?.resize?.();
        lenis.start();
      }
    }
  }, [isCartOpen, isAuthOpen, isMobileMenuOpen]);

  // Global Uppercase Form Input Enforcer (All forms except Login credentials & passwords)
  useEffect(() => {
    const handleGlobalInput = (e) => {
      const target = e.target;
      if (!target) return;

      const isInput = target.tagName === 'INPUT';
      const isTextarea = target.tagName === 'TEXTAREA';
      if (!isInput && !isTextarea) return;

      // EXCLUSIONS:
      // 1. Never uppercase passwords or hidden inputs
      if (target.type === 'password' || target.type === 'hidden') return;
      // 2. Email inputs (emails remain natural lowercase)
      if (target.type === 'email') return;
      // 3. Technical and selection input types
      if (['file', 'checkbox', 'radio', 'number', 'date', 'time', 'datetime-local', 'month', 'range', 'color'].includes(target.type)) return;
      // 4. Inputs explicitly marked to skip uppercase
      if (target.dataset.noUppercase === 'true' || target.classList.contains('no-uppercase') || target.classList.contains('login-input')) return;

      // 5. Exclude Login Forms (Chemist Login, Admin Login, Forgot Password)
      const form = target.closest('form');
      if (form) {
        if (
          form.classList.contains('login-form') ||
          form.dataset.authMode === 'login' ||
          form.id?.toLowerCase().includes('login') ||
          form.getAttribute('name')?.toLowerCase().includes('login')
        ) {
          return;
        }
      }
      if (target.closest('.login-modal') || target.closest('[data-auth-mode="login"]')) {
        return;
      }

      // 6. Only perform uppercase transformation for pharma codes explicitly marked (e.g. GSTIN, SKU, DL, PAN)
      const requiresUppercase = target.dataset.uppercase === 'true' || 
                                target.classList.contains('uppercase-input') || 
                                ['sku', 'gstin', 'pan', 'dlno'].some(k => target.name?.toLowerCase().includes(k) || target.id?.toLowerCase().includes(k));
      if (!requiresUppercase) return;

      const original = target.value;
      if (typeof original !== 'string') return;
      const upper = original.toUpperCase();

      if (original !== upper) {
        const start = target.selectionStart;
        const end = target.selectionEnd;

        // Use prototype setter to notify React's internal value tracker
        const prototype = isTextarea ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
        const nativeSetter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;

        if (nativeSetter) {
          nativeSetter.call(target, upper);
        } else {
          target.value = upper;
        }

        if (typeof start === 'number' && typeof end === 'number') {
          try {
            target.setSelectionRange(start, end);
          } catch (_) {}
        }

        // Notify React of the synthetic input event
        target.dispatchEvent(new Event('input', { bubbles: true }));
      }
    };

    window.addEventListener('input', handleGlobalInput, true);
    return () => window.removeEventListener('input', handleGlobalInput, true);
  }, []);

  const { t } = useLanguage();
  const showCartAddedToast = (productName) => {
    toast.success(t('common.addedToCartToast', { name: productName }), {
      description: 'Wholesale enquiry cart updated',
      action: {
        label: 'View Cart',
        onClick: () => setIsCartOpen(true)
      },
      duration: 3200
    });
  };

  const syncQuickOrderItem = (productId, nextQty) => {
    try {
      const saved = JSON.parse(localStorage.getItem('niyansh_quickorder_cart') || '{}');
      const map = (saved && typeof saved === 'object' && !Array.isArray(saved)) ? { ...saved } : {};
      if (nextQty <= 0) {
        delete map[productId];
      } else {
        map[productId] = nextQty;
      }
      localStorage.setItem('niyansh_quickorder_cart', JSON.stringify(map));
      window.dispatchEvent(new CustomEvent('niyansh:quickorder-updated', { detail: map }));
    } catch (_) {}
  };

  const addToCart = (product, quantity = 1) => {
    // Only authenticated verified chemists can add products to wholesale inquiry cart
    if (!user) {
      setPendingCartProduct({ product, quantity });
      openAuth();
      return false;
    }

    setEnquiryCart((prevCart) => {
      const existingItem = prevCart.find((item) => item.product._id === product._id);
      if (existingItem) {
        const nextQty = existingItem.quantity + quantity;
        syncQuickOrderItem(product._id, nextQty);
        if (nextQty <= 0) {
          return prevCart.filter((item) => item.product._id !== product._id);
        }
        return prevCart.map((item) =>
          item.product._id === product._id
            ? { ...item, quantity: nextQty }
            : item
        );
      }
      if (quantity <= 0) return prevCart;
      syncQuickOrderItem(product._id, quantity);
      return [...prevCart, { product, quantity }];
    });

    if (quantity > 0) {
      showCartAddedToast(product.name);
    }
    return true;
  };

  const handleAuthSuccess = (userData) => {
    login(userData);
    if (pendingCartProduct) {
      const { product, quantity } = pendingCartProduct;
      setEnquiryCart((prevCart) => {
        const existingItem = prevCart.find((item) => item.product._id === product._id);
        if (existingItem) {
          return prevCart.map((item) =>
            item.product._id === product._id
              ? { ...item, quantity: item.quantity + quantity }
              : item
          );
        }
        return [...prevCart, { product, quantity }];
      });
      setIsCartOpen(true);
      setPendingCartProduct(null);
    }
  };

  const handleLogout = () => {
    logout();
    setEnquiryCart([]);
    localStorage.removeItem('niyansh_enquiry_cart');
  };

  const updateQuantity = (productId, quantity) => {
    if (quantity <= 0) {
      removeFromCart(productId);
      return;
    }
    syncQuickOrderItem(productId, quantity);
    setEnquiryCart((prevCart) =>
      prevCart.map((item) =>
        item.product._id === productId ? { ...item, quantity } : item
      )
    );
  };

  const removeFromCart = (productId) => {
    syncQuickOrderItem(productId, 0);
    setEnquiryCart((prevCart) => prevCart.filter((item) => item.product._id !== productId));
  };

  const clearCart = () => {
    try {
      localStorage.setItem('niyansh_quickorder_cart', JSON.stringify({}));
      window.dispatchEvent(new CustomEvent('niyansh:quickorder-updated', { detail: {} }));
    } catch (_) {}
    setEnquiryCart([]);
  };

  const reorderItemsToCart = (orderItems = []) => {
    if (!user || !Array.isArray(orderItems) || orderItems.length === 0) return;
    const normalized = orderItems
      .map((it) => {
        const prod = it.product && typeof it.product === 'object'
          ? it.product
          : {
              _id: it.product || `reorder-${it.productName}`,
              name: it.productName,
              company: it.company || 'Niyansh Pharma',
              brand: it.company || 'Niyansh Pharma',
              form: it.form || 'Tablet',
              packing: it.packing || 'Standard Pack',
              composition: it.composition || '',
              scheme: it.scheme || '',
              price: it.unitPrice || 0,
              gstRate: it.gstRate ?? 12,
              inStock: true
            };
        const qty = Math.max(1, Number(it.boxes || it.quantity) || 1);
        return { product: prod, quantity: qty };
      })
      .filter((x) => x.product && x.product._id);

    if (normalized.length === 0) return;

    setEnquiryCart((prevCart) => {
      const map = new Map(prevCart.map((c) => [c.product._id, { ...c }]));
      normalized.forEach(({ product, quantity }) => {
        const existing = map.get(product._id);
        if (existing) {
          existing.quantity += quantity;
        } else {
          map.set(product._id, { product, quantity });
        }
        syncQuickOrderItem(product._id, (existing ? existing.quantity : quantity));
      });
      return Array.from(map.values());
    });
  };

  if (maintenanceState.enabled && !location.pathname.startsWith('/admin')) {
    return <MaintenancePage note={maintenanceState.note} />;
  }

  return (
    <>
      {/* Cloudflare Bot Security Challenge Gate */}
      {!isSecurityCleared && location.pathname !== '/security-check' && (
        <SecurityVerification 
          onVerified={() => setIsSecurityCleared(true)} 
        />
      )}
      <ScrollToTop />
      <PwaManager />
      <div className={location.pathname.startsWith('/admin') ? 'admin-app-shell-root' : undefined} style={{ display: 'flex', flexDirection: 'column', minHeight: '100dvh', position: 'relative' }}>
        <Header 
          cartCount={enquiryCart.reduce((total, item) => total + item.quantity, 0)} 
          onOpenCart={() => setIsCartOpen(true)}
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          user={user}
          onLogout={handleLogout}
          onOpenAuth={openAuth}
          isB2BPortal={isB2BPortal}
          isMobileMenuOpen={isMobileMenuOpen}
          setIsMobileMenuOpen={setIsMobileMenuOpen}
        />

        <main style={{ flex: 1 }}>
          <PullToRefreshShell disabled={location.pathname.startsWith('/admin')}>
            <ErrorBoundary>
              <Suspense fallback={<RoutePageFallback />}>
                <m.div
                  key={location.pathname}
                  className={location.pathname.startsWith('/admin') ? 'admin-route-stage' : undefined}
                  initial={isStandalone ? { opacity: 0.9 } : false}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                >
                  <Routes>
              <Route path="/" element={<Home addToCart={addToCart} />} />
              <Route path="/about" element={<About />} />
              <Route path="/about-us" element={<About />} />
              <Route 
                path="/our-products" 
                element={
                  <OurProducts 
                    addToCart={addToCart} 
                    searchTerm={searchTerm} 
                    setSearchTerm={setSearchTerm} 
                  />
                } 
              />
              <Route 
                path="/products" 
                element={
                  <Products 
                    addToCart={addToCart} 
                    searchTerm={searchTerm} 
                    setSearchTerm={setSearchTerm} 
                  />
                } 
              />
              <Route path="/products/:id" element={<ProductDetail addToCart={addToCart} />} />
              <Route path="/companies" element={<CompanyDirectory />} />
              <Route path="/companies/:id" element={<CompanyDetail addToCart={addToCart} />} />
              <Route path="/manufacturers" element={<Navigate to="/companies" replace />} />
              <Route path="/brands" element={<Navigate to="/companies" replace />} />
              <Route path="/news" element={<Navigate to="/" replace />} />
              <Route path="/schemes" element={<Navigate to="/" replace />} />
              <Route path="/dashboard" element={<ProtectedRoute><RetailerDashboard reorderToCart={reorderItemsToCart} /></ProtectedRoute>} />
              <Route path="/my-orders" element={<ProtectedRoute><RetailerDashboard reorderToCart={reorderItemsToCart} /></ProtectedRoute>} />
              <Route path="/portal" element={<ProtectedRoute><RetailerDashboard reorderToCart={reorderItemsToCart} /></ProtectedRoute>} />
              <Route path="/retailer-dashboard" element={<ProtectedRoute><RetailerDashboard reorderToCart={reorderItemsToCart} /></ProtectedRoute>} />
              <Route path="/quick-order" element={<ProtectedRoute><QuickOrder /></ProtectedRoute>} />
              <Route path="/order" element={<ProtectedRoute><QuickOrder /></ProtectedRoute>} />
              <Route
                path="/cart"
                element={
                  <Cart
                    cartItems={enquiryCart}
                    updateQuantity={updateQuantity}
                    removeFromCart={removeFromCart}
                    clearCart={clearCart}
                  />
                }
              />
              <Route
                path="/checkout"
                element={
                  <ProtectedRoute>
                    <Checkout
                      cartItems={enquiryCart}
                      updateQuantity={updateQuantity}
                      removeFromCart={removeFromCart}
                      clearCart={clearCart}
                    />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/order-confirmation/:orderNumber"
                element={
                  <ProtectedRoute>
                    <OrderConfirmation />
                  </ProtectedRoute>
                }
              />
              <Route path="/ledger" element={<ProtectedRoute><OutstandingLedger /></ProtectedRoute>} />
              <Route path="/outstanding" element={<ProtectedRoute><OutstandingLedger /></ProtectedRoute>} />
              <Route path="/outstanding-ledger" element={<ProtectedRoute><OutstandingLedger /></ProtectedRoute>} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/career" element={<Career />} />
              <Route path="/partner" element={<Partner />} />
              <Route path="/supplier" element={<Supplier />} />
              <Route path="/manufacturing" element={<Manufacturing />} />
              <Route path="/services" element={<Navigate to="/manufacturing" replace />} />
              <Route path="/catalog" element={<Navigate to="/products" replace />} />
              <Route path="/admin/*" element={<Admin />} />
              <Route path="/admin" element={<Admin />} />
              <Route path="/security-check" element={<SecurityCheck />} />
              <Route path="/privacy-policy" element={<PrivacyPolicy />} />
              <Route path="/delete-account" element={<DeleteAccount />} />
              {/* Catch-all route to safely redirect any undefined route back to Home */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
                </m.div>
              </Suspense>
            </ErrorBoundary>
          </PullToRefreshShell>
        </main>

        {!location.pathname.startsWith('/admin') && <Footer compact={isB2BPortal} />}

        {/* Mobile Bottom Navigation: Strictly rendered for installed PWA standalone mode only */}
        {isStandalone && (
          <MobileBottomNav 
            cartCount={enquiryCart.reduce((total, item) => total + item.quantity, 0)} 
            onOpenCart={() => setIsCartOpen(true)} 
            isB2BPortal={isB2BPortal}
            isMenuOpen={isMobileMenuOpen}
            onOpenMenu={() => setIsMobileMenuOpen(prev => !prev)}
          />
        )}

        <EnquiryCartModal 
          isOpen={isCartOpen} 
          onClose={() => setIsCartOpen(false)} 
          cartItems={enquiryCart}
          updateQuantity={updateQuantity}
          removeFromCart={removeFromCart}
          clearCart={clearCart}
          user={user}
          token={token}
          onOpenAuth={openAuth}
        />

        <Toaster
          position="top-right"
          richColors
          closeButton
          theme={isDark ? 'dark' : 'light'}
          offset={isStandalone ? 'calc(env(safe-area-inset-top, 12px) + 12px)' : 16}
        />

        <ErrorBoundary fallback={null}>
          <CommandPalette onOpenCart={() => setIsCartOpen(true)} />
        </ErrorBoundary>

        <AuthModal 
          isOpen={isAuthOpen}
          onClose={closeAuth}
          onSuccess={handleAuthSuccess}
        />
        {!isMobileMenuOpen && !location.pathname.startsWith('/admin') && (
          <>
            <FloatingOrderWidget />
            <AIAssistant addToCart={addToCart} />
          </>
        )}
      </div>
    </>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <LazyMotion features={loadMotionFeatures}>
        <MotionConfig reducedMotion="user">
          <Router>
            <LanguageProvider>
              <ThemeProvider>
                <AuthProvider>
                  <ErrorBoundary>
                    <AppContent />
                  </ErrorBoundary>
                </AuthProvider>
              </ThemeProvider>
            </LanguageProvider>
          </Router>
        </MotionConfig>
      </LazyMotion>
    </QueryClientProvider>
  );
}

export default App;
