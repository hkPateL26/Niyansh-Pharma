import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ChevronLeft, Search, ShoppingBag } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

function resolveRouteMeta(pathname, t) {
  if (pathname.startsWith('/products/')) return { title: t('subHeader.medicineDetails', 'Medicine Details'), fallback: '/products' };
  if (pathname.startsWith('/products')) return { title: t('subHeader.allMedicines', 'All Medicines Catalog'), fallback: '/' };
  if (pathname.startsWith('/our-products')) return { title: t('subHeader.ourBrands', 'Our Exclusive Brands'), fallback: '/' };
  if (pathname.startsWith('/companies/')) return { title: t('subHeader.manufacturerCatalog', 'Manufacturer Catalog'), fallback: '/companies' };
  if (pathname.startsWith('/companies')) return { title: t('subHeader.pharmaCompanies', 'Pharma Companies'), fallback: '/' };
  if (pathname.startsWith('/quick-order') || pathname.startsWith('/order')) return { title: t('subHeader.quickOrderPad', 'Quick Order Pad'), fallback: '/dashboard' };
  if (pathname.startsWith('/cart')) return { title: t('subHeader.wholesaleCart', 'Wholesale Cart'), fallback: '/products' };
  if (pathname.startsWith('/checkout')) return { title: t('subHeader.checkoutDispatch', 'Checkout & Dispatch'), fallback: '/cart' };
  if (pathname.startsWith('/order-confirmation')) return { title: t('subHeader.orderTracking', 'Order Tracking'), fallback: '/dashboard' };
  if (pathname.startsWith('/outstanding') || pathname.startsWith('/ledger')) return { title: t('subHeader.outstandingLedger', 'Outstanding Ledger'), fallback: '/dashboard' };
  if (pathname.startsWith('/news') || pathname.startsWith('/schemes')) return { title: t('subHeader.tradeSchemes', 'Trade Schemes & News'), fallback: '/' };
  if (pathname.startsWith('/about')) return { title: t('subHeader.aboutNiyansh', 'About Niyansh Pharma'), fallback: '/' };
  if (pathname.startsWith('/manufacturing')) return { title: t('subHeader.manufacturing', 'Manufacturing Services'), fallback: '/' };
  if (pathname.startsWith('/partner')) return { title: t('subHeader.partnerWithUs', 'Partner With Us'), fallback: '/' };
  if (pathname.startsWith('/supplier')) return { title: t('subHeader.supplierReg', 'Supplier Registration'), fallback: '/' };
  if (pathname.startsWith('/career')) return { title: t('subHeader.careers', 'Careers'), fallback: '/' };
  if (pathname.startsWith('/contact')) return { title: t('subHeader.contactSupport', 'Contact & Support'), fallback: '/' };
  return null;
}

/**
 * Native app-style sub-page top bar shown strictly in installed PWA standalone mode
 * on secondary screens where iOS/Android standalone windows have no browser Back button.
 */
export default function MobileSubHeader({ isStandalone, cartCount = 0, onOpenCart }) {
  const { t } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();

  if (!isStandalone) return null;
  if (location.pathname === '/' || location.pathname === '/dashboard' || location.pathname.startsWith('/admin')) {
    return null;
  }

  const meta = resolveRouteMeta(location.pathname, t);
  if (!meta) return null;

  const handleBack = () => {
    if (typeof window !== 'undefined' && window.triggerHaptic) {
      window.triggerHaptic('selection');
    }
    if (window.history.length > 2) {
      navigate(-1);
    } else {
      navigate(meta.fallback);
    }
  };

  const openSearch = () => {
    if (typeof window !== 'undefined' && window.triggerHaptic) {
      window.triggerHaptic('light');
    }
    window.dispatchEvent(new CustomEvent('niyansh:open-command-palette'));
  };

  return (
    <div className="np-pwa-subbar hide-desktop" role="navigation" aria-label={t('subHeader.navAria', 'App Sub-page Navigation')}>
      <button type="button" onClick={handleBack} className="np-pwa-back-btn" aria-label={t('subHeader.goBack', 'Go back')}>
        <ChevronLeft size={20} strokeWidth={2.5} />
        <span>{t('subHeader.back', 'Back')}</span>
      </button>

      <div className="np-pwa-subbar-title" title={meta.title}>
        {meta.title}
      </div>

      <div className="np-pwa-subbar-actions">
        <button
          type="button"
          onClick={openSearch}
          className="np-pwa-icon-btn"
          aria-label={t('subHeader.quickSearch', 'Quick Search')}
        >
          <Search size={17} />
        </button>
        {onOpenCart && (
          <button
            type="button"
            onClick={onOpenCart}
            className="np-pwa-icon-btn"
            aria-label={t('subHeader.openCartAria', { count: cartCount })}
            style={{ position: 'relative' }}
          >
            <ShoppingBag size={17} />
            {cartCount > 0 && <span className="np-pwa-subbar-badge">{cartCount > 99 ? '99+' : cartCount}</span>}
          </button>
        )}
      </div>
    </div>
  );
}
