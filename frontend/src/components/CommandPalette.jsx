import React, { useState, useEffect, useCallback } from 'react';
import { Command } from 'cmdk';
import { AnimatePresence, m } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Home,
  Package,
  Building2,
  Zap,
  LayoutDashboard,
  FileText,
  ShoppingCart,
  PhoneCall,
  Layers,
  Sun,
  Moon,
  Globe,
  LogIn,
  ArrowRight,
  X,
  Pill
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

export default function CommandPalette({ onOpenCart }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [products, setProducts] = useState([]);
  const [searching, setSearching] = useState(false);

  const navigate = useNavigate();
  const { isDark, toggleTheme } = useTheme();
  const { language, setLanguage, t } = useLanguage();
  const { isLoggedIn, user, openAuth } = useAuth();

  useBodyScrollLock(open);

  const closePalette = useCallback(() => {
    setOpen(false);
    setQuery('');
  }, []);

  // Global Ctrl+K / Cmd+K shortcut + custom open event
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === 'Escape' && open) {
        e.preventDefault();
        closePalette();
      }
    };
    const onCustomOpen = () => setOpen(true);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('niyansh:open-command-palette', onCustomOpen);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('niyansh:open-command-palette', onCustomOpen);
    };
  }, [open, closePalette]);

  // Live catalog search while typing in Command Palette
  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setProducts([]);
      setSearching(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/products?search=${encodeURIComponent(trimmed)}&limit=6`, {
          headers: { 'x-silent-request': 'true' }
        });
        if (res.ok && !cancelled) {
          const data = await res.json();
          setProducts(Array.isArray(data.products) ? data.products : []);
        }
      } catch {
        if (!cancelled) setProducts([]);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 200);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, open]);

  const runAction = (fn) => {
    closePalette();
    fn();
  };

  return (
    <AnimatePresence>
      {open && (
        <m.div
          className="np-cmdk-overlay"
          style={{ animation: 'none' }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          onClick={(e) => {
            if (e.target === e.currentTarget) closePalette();
          }}
        >
          <m.div
            className="np-cmdk-dialog"
            role="dialog"
            aria-modal="true"
            aria-label={t('commandPalette.dialogAria', 'Quick Navigation and Medicine Search')}
            initial={{ opacity: 0, scale: 0.97, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: -4 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            <Command shouldFilter={true} label={t('commandPalette.commandLabel', 'Niyansh Pharma Command Menu')}>
          <div className="np-cmdk-header">
            <Search size={18} style={{ color: 'var(--primary-blue, #0c3d6c)', flexShrink: 0 }} />
            <Command.Input
              autoFocus
              value={query}
              onValueChange={setQuery}
              placeholder={t('commandPalette.inputPlaceholder', 'Search medicines, pages, quick actions...')}
              className="np-cmdk-input no-uppercase"
              data-no-uppercase="true"
            />
            <button
              type="button"
              onClick={closePalette}
              aria-label={t('commandPalette.closeAria', 'Close command menu')}
              style={{
                padding: '4px',
                borderRadius: '8px',
                color: 'var(--text-light, #64748b)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <X size={17} />
            </button>
          </div>

          <Command.List className="np-cmdk-list" data-lenis-prevent>
            <Command.Empty className="np-cmdk-empty">
              {searching
                ? t('commandPalette.searching', 'Searching medicine catalog...')
                : t('commandPalette.empty', 'No matching page or medicine found.')}
            </Command.Empty>

            {/* Live Search Results */}
            {products.length > 0 && (
              <Command.Group heading={t('commandPalette.medicinesGroup', 'Medicines & Products')}>
                {products.map((prod, idx) => (
                  <Command.Item
                    key={prod._id || prod.sku || idx}
                    value={`${prod.name} ${prod.composition || ''} ${prod.company || prod.brand || ''}`}
                    onSelect={() => runAction(() => navigate(`/products/${prod.slug || prod._id}`))}
                    className="np-cmdk-item"
                  >
                    <div className="np-cmdk-item-left">
                      <Pill size={16} style={{ color: 'var(--primary-blue, #0c3d6c)', flexShrink: 0 }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {prod.name}
                      </span>
                    </div>
                    <span className="np-cmdk-item-meta">
                      {prod.company || prod.brand || prod.category}
                    </span>
                  </Command.Item>
                ))}
                {query.trim().length >= 2 && (
                  <Command.Item
                    value={`search catalog ${query}`}
                    onSelect={() => runAction(() => navigate(`/products?search=${encodeURIComponent(query.trim())}`))}
                    className="np-cmdk-item"
                  >
                    <div className="np-cmdk-item-left">
                      <ArrowRight size={16} style={{ flexShrink: 0 }} />
                      <span>{t('commandPalette.searchAllFor', { query: query.trim() })}</span>
                    </div>
                    <span className="np-cmdk-item-meta">{t('commandPalette.catalogMeta', 'Catalog')}</span>
                  </Command.Item>
                )}
              </Command.Group>
            )}

            {/* Navigation */}
            <Command.Group heading={t('commandPalette.navigationGroup', 'Navigation')}>
              <Command.Item value="home main page" onSelect={() => runAction(() => navigate('/'))} className="np-cmdk-item">
                <div className="np-cmdk-item-left">
                  <Home size={16} />
                  <span>{t('nav.home', 'Home')}</span>
                </div>
                <span className="np-cmdk-item-meta">/</span>
              </Command.Item>

              <Command.Item value="products catalog medicines wholesale" onSelect={() => runAction(() => navigate('/products'))} className="np-cmdk-item">
                <div className="np-cmdk-item-left">
                  <Package size={16} />
                  <span>{t('commandPalette.productsCatalog', 'Products Catalog')}</span>
                </div>
                <span className="np-cmdk-item-meta">/products</span>
              </Command.Item>

              <Command.Item value="our products niyansh manufactured" onSelect={() => runAction(() => navigate('/our-products'))} className="np-cmdk-item">
                <div className="np-cmdk-item-left">
                  <Layers size={16} />
                  <span>{t('nav.ourProducts', 'Our Products')}</span>
                </div>
                <span className="np-cmdk-item-meta">/our-products</span>
              </Command.Item>

              <Command.Item value="companies brands manufacturers" onSelect={() => runAction(() => navigate('/companies'))} className="np-cmdk-item">
                <div className="np-cmdk-item-left">
                  <Building2 size={16} />
                  <span>{t('commandPalette.pharmaCompanies', 'Pharma Companies')}</span>
                </div>
                <span className="np-cmdk-item-meta">/companies</span>
              </Command.Item>

              <Command.Item value="quick order pad fast bulk b2b" onSelect={() => runAction(() => navigate('/quick-order'))} className="np-cmdk-item">
                <div className="np-cmdk-item-left">
                  <Zap size={16} />
                  <span>{t('commandPalette.quickOrderPad', 'Quick Order Pad')}</span>
                </div>
                <span className="np-cmdk-item-meta">{t('commandPalette.b2bPadMeta', 'B2B Pad')}</span>
              </Command.Item>

              <Command.Item value="retailer dashboard portal my orders" onSelect={() => runAction(() => navigate('/dashboard'))} className="np-cmdk-item">
                <div className="np-cmdk-item-left">
                  <LayoutDashboard size={16} />
                  <span>{t('commandPalette.retailerDashboard', 'Retailer Dashboard')}</span>
                </div>
                <span className="np-cmdk-item-meta">/dashboard</span>
              </Command.Item>

              <Command.Item value="outstanding ledger invoices dues payment" onSelect={() => runAction(() => navigate('/ledger'))} className="np-cmdk-item">
                <div className="np-cmdk-item-left">
                  <FileText size={16} />
                  <span>{t('commandPalette.outstandingLedger', 'Outstanding Ledger')}</span>
                </div>
                <span className="np-cmdk-item-meta">/ledger</span>
              </Command.Item>

              <Command.Item value="contact support phone whatsapp rajkot" onSelect={() => runAction(() => navigate('/contact'))} className="np-cmdk-item">
                <div className="np-cmdk-item-left">
                  <PhoneCall size={16} />
                  <span>{t('commandPalette.contactUs', 'Contact Us')}</span>
                </div>
                <span className="np-cmdk-item-meta">/contact</span>
              </Command.Item>
            </Command.Group>

            {/* Quick Actions & Preferences */}
            <Command.Group heading={t('commandPalette.actionsGroup', 'Actions & Preferences')}>
              {onOpenCart && (
                <Command.Item value="open cart enquiry bag" onSelect={() => runAction(onOpenCart)} className="np-cmdk-item">
                  <div className="np-cmdk-item-left">
                    <ShoppingCart size={16} />
                    <span>{t('commandPalette.openEnquiryCart', 'Open Enquiry Cart')}</span>
                  </div>
                  <span className="np-cmdk-item-meta">{t('commandPalette.cartMeta', 'Cart')}</span>
                </Command.Item>
              )}

              {!isLoggedIn && !user && (
                <Command.Item value="sign in login chemist account" onSelect={() => runAction(openAuth)} className="np-cmdk-item">
                  <div className="np-cmdk-item-left">
                    <LogIn size={16} />
                    <span>{t('commandPalette.chemistSignIn', 'Chemist Sign In / Register')}</span>
                  </div>
                  <span className="np-cmdk-item-meta">{t('commandPalette.authMeta', 'Auth')}</span>
                </Command.Item>
              )}

              <Command.Item value="toggle theme dark light mode appearance" onSelect={() => runAction(toggleTheme)} className="np-cmdk-item">
                <div className="np-cmdk-item-left">
                  {isDark ? <Sun size={16} /> : <Moon size={16} />}
                  <span>{isDark ? t('commandPalette.switchLight', 'Switch to Light Mode') : t('commandPalette.switchDark', 'Switch to Dark Mode')}</span>
                </div>
                <span className="np-cmdk-item-meta">{t('commandPalette.themeMeta', 'Theme')}</span>
              </Command.Item>

              {language !== 'en' && (
                <Command.Item value="language english en" onSelect={() => runAction(() => setLanguage('en'))} className="np-cmdk-item">
                  <div className="np-cmdk-item-left">
                    <Globe size={16} />
                    <span>{t('commandPalette.switchLanguagePrefix', 'Switch Language:')} English</span>
                  </div>
                  <span className="np-cmdk-item-meta">EN</span>
                </Command.Item>
              )}

              {language !== 'gu' && (
                <Command.Item value="language gujarati gu" onSelect={() => runAction(() => setLanguage('gu'))} className="np-cmdk-item">
                  <div className="np-cmdk-item-left">
                    <Globe size={16} />
                    <span>{t('commandPalette.switchLanguagePrefix', 'Switch Language:')} ગુજરાતી</span>
                  </div>
                  <span className="np-cmdk-item-meta">GU</span>
                </Command.Item>
              )}

              {language !== 'hi' && (
                <Command.Item value="language hindi hi" onSelect={() => runAction(() => setLanguage('hi'))} className="np-cmdk-item">
                  <div className="np-cmdk-item-left">
                    <Globe size={16} />
                    <span>{t('commandPalette.switchLanguagePrefix', 'Switch Language:')} हिन्दी</span>
                  </div>
                  <span className="np-cmdk-item-meta">HI</span>
                </Command.Item>
              )}
            </Command.Group>
          </Command.List>

          <div className="np-cmdk-footer">
            <span>{t('commandPalette.footerNavigate', 'Navigate with ↑ ↓ • Select with ↵')}</span>
            <span>
              {t('commandPalette.footerClose', 'Close')} <kbd className="np-cmdk-kbd">Esc</kbd>
            </span>
          </div>
            </Command>
          </m.div>
        </m.div>
      )}
    </AnimatePresence>
  );
}
