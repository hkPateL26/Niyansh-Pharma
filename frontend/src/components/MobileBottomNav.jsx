import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { m } from 'framer-motion';
import {
  Home,
  Package,
  Building2,
  ShieldCheck,
  FileText,
  Menu,
  LayoutDashboard,
  Zap
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

function MobileBottomNav({ cartCount = 0, isB2BPortal, isMenuOpen = false, onOpenMenu }) {
  const { t, language } = useLanguage();
  const location = useLocation();

  if (location.pathname.startsWith('/admin')) {
    return null;
  }

  const isB2B =
    typeof isB2BPortal === 'boolean'
      ? isB2BPortal
      : location.pathname.startsWith('/dashboard') ||
        location.pathname.startsWith('/portal') ||
        location.pathname.startsWith('/quick-order') ||
        location.pathname.startsWith('/outstanding') ||
        location.pathname.startsWith('/ledger');

  const isActive = (path) => {
    if (path === '/' && location.pathname === '/') return true;
    if (path !== '/' && location.pathname.startsWith(path)) return true;
    return false;
  };

  const handleTabClick = () => {
    if (typeof window !== 'undefined' && window.triggerHaptic) {
      window.triggerHaptic('selection');
    }
  };

  const companiesLabel = t('nav.brandsShort', 'Brands');
  const menuLabel = t('nav.menu', 'Menu');
  const quickOrderLabel = t('nav.quickOrder', 'Quick Order');

  const renderTabLink = (to, label, IconComponent, active, accentColor) => (
    <Link
      to={to}
      onClick={handleTabClick}
      className={`np-tab-item ${active ? 'is-active' : ''}`}
      style={accentColor && !active ? { color: accentColor } : undefined}
      aria-current={active ? 'page' : undefined}
    >
      {active && (
        <m.span
          layoutId="np-mobile-tab-pill"
          className="np-tab-active-pill"
          transition={{ type: 'spring', stiffness: 480, damping: 36 }}
        />
      )}
      <IconComponent size={20} strokeWidth={active ? 2.4 : 1.95} />
      <span>{label}</span>
    </Link>
  );

  return (
    <nav className="mobile-bottom-nav" aria-label={t('nav.mobileNavAria', 'Mobile App Bottom Navigation')}>
      {isB2B ? (
        <>
          {renderTabLink(
            '/dashboard',
            t('nav.dashboard', 'Dashboard'),
            LayoutDashboard,
            isActive('/dashboard') || isActive('/portal') || isActive('/retailer-dashboard')
          )}
          {renderTabLink(
            '/products',
            t('nav.products', 'Medicines'),
            Package,
            isActive('/products')
          )}
          {renderTabLink(
            '/quick-order',
            quickOrderLabel,
            Zap,
            isActive('/quick-order') || isActive('/order'),
            '#ea580c'
          )}
          {renderTabLink(
            '/outstanding',
            t('nav.ledger', 'Ledger'),
            FileText,
            isActive('/outstanding') || isActive('/ledger')
          )}
          <button
            type="button"
            onClick={() => {
              handleTabClick();
              onOpenMenu?.();
            }}
            className={`np-tab-item ${isMenuOpen ? 'is-active' : ''}`}
            aria-label={t('nav.openMenuAria', 'Open App Navigation Menu')}
            aria-expanded={isMenuOpen}
          >
            <div style={{ position: 'relative', display: 'inline-flex' }}>
              <Menu size={20} strokeWidth={isMenuOpen ? 2.4 : 1.95} />
              {cartCount > 0 && <span className="np-tab-badge">{cartCount > 99 ? '99+' : cartCount}</span>}
            </div>
            <span>{menuLabel}</span>
          </button>
        </>
      ) : (
        <>
          {renderTabLink('/', t('nav.home', 'Home'), Home, isActive('/'))}
          {renderTabLink('/products', t('nav.products', 'Medicines'), Package, isActive('/products'))}
          {renderTabLink(
            '/dashboard',
            t('nav.dashboard', 'B2B Portal'),
            ShieldCheck,
            isActive('/dashboard'),
            '#059669'
          )}
          {renderTabLink('/companies', companiesLabel, Building2, isActive('/companies'))}
          <button
            type="button"
            onClick={() => {
              handleTabClick();
              onOpenMenu?.();
            }}
            className={`np-tab-item ${isMenuOpen ? 'is-active' : ''}`}
            aria-label={t('nav.openMenuAria', 'Open App Navigation Menu')}
            aria-expanded={isMenuOpen}
          >
            <div style={{ position: 'relative', display: 'inline-flex' }}>
              <Menu size={20} strokeWidth={isMenuOpen ? 2.4 : 1.95} />
              {cartCount > 0 && <span className="np-tab-badge">{cartCount > 99 ? '99+' : cartCount}</span>}
            </div>
            <span>{menuLabel}</span>
          </button>
        </>
      )}
    </nav>
  );
}

export default MobileBottomNav;
