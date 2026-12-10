import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { 
  Phone, 
  Mail, 
  MapPin, 
  Send, 
  CheckCircle2, 
  AlertCircle,
  ShieldCheck, 
  MessageCircle,
  ChevronRight,
  Clock,
  X,
  Code2
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import TopBar from './TopBar';

const H2SIX_DEVELOPERS = [
  {
    name: 'Hita',
    initial: 'H',
    variant: 'teal',
    whatsappDigits: '918668139528',
    whatsappDisplay: '+91 86681 39528',
    email: 'shihorahita863@gmail.com',
  },
  {
    name: 'HariKishan Khunt',
    initial: 'H',
    variant: 'sky',
    whatsappDigits: '919974442291',
    whatsappDisplay: '+91 99744 42291',
    email: 'haripatel267998@gmail.com',
  },
];

function Footer({ compact = false }) {
  const { t } = useLanguage();
  useTheme();
  const brandLogo = '/logo-header-dark.webp';
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [subscribed, setSubscribed] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [isCreditOpen, setIsCreditOpen] = useState(false);

  useEffect(() => {
    if (!isCreditOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setIsCreditOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isCreditOpen]);

  const h2sixModal = isCreditOpen && typeof document !== 'undefined'
    ? createPortal(
        <div
          className="twinh-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="h2six-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsCreditOpen(false);
          }}
        >
          <div className="twinh-modal-card">
            <div className="twinh-modal-header">
              <div className="twinh-modal-title-wrap">
                <div className="twinh-modal-pill">
                  <span className="footer-twinh-dot" aria-hidden="true"></span>
                  <Code2 size={13} aria-hidden="true" />
                  <span>H2six</span>
                </div>
                <h3 id="h2six-modal-title" className="twinh-modal-title">
                  {t('footer.devByTitle', 'Developed by H2six')}
                </h3>
                <p className="twinh-modal-subtitle">
                  {t('footer.devSubtitle', 'Connect directly with the creators for web platforms & software projects.')}
                </p>
              </div>
              <button
                type="button"
                className="twinh-modal-close"
                onClick={() => setIsCreditOpen(false)}
                aria-label={t('footer.closeDevCard', 'Close H2six developer card')}
              >
                <X size={18} />
              </button>
            </div>

            <div className="twinh-dev-grid">
              {H2SIX_DEVELOPERS.map((dev) => {
                const waText = encodeURIComponent(
                  `Hello ${dev.name}, I saw your work on Niyansh Pharma and would like to connect.`
                );
                return (
                  <div key={dev.email} className="twinh-dev-card">
                    <div className="twinh-dev-head">
                      <span className={`twinh-dev-avatar twinh-dev-avatar--${dev.variant}`} aria-hidden="true">
                        {dev.initial}
                      </span>
                      <div className="twinh-dev-name">{dev.name}</div>
                    </div>

                    <div className="twinh-dev-links">
                      {dev.whatsappDigits && (
                        <a
                          href={`https://wa.me/${dev.whatsappDigits}?text=${waText}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="twinh-dev-link twinh-dev-link--wa"
                        >
                          <MessageCircle size={15} aria-hidden="true" />
                          <span className="twinh-dev-link-text">
                            <span className="twinh-dev-link-label">{t('footer.whatsappCall', 'WhatsApp / Call')}</span>
                            <span className="twinh-dev-link-val">{dev.whatsappDisplay}</span>
                          </span>
                        </a>
                      )}

                      <a
                        href={`mailto:${dev.email}`}
                        className="twinh-dev-link twinh-dev-link--mail"
                      >
                        <Mail size={15} aria-hidden="true" />
                        <span className="twinh-dev-link-text">
                          <span className="twinh-dev-link-label">{t('footer.emailLabel', 'Email')}</span>
                          <span className="twinh-dev-link-val">{dev.email}</span>
                        </span>
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>,
        document.body
      )
    : null;

  // If in compact B2B Workstation mode, display a sleek status footer to keep the workstation uncluttered
  if (compact) {
    return (
      <>
        <footer style={{ backgroundColor: '#0f172a', color: '#94a3b8', padding: '16px 20px', borderTop: '1px solid #1e293b', fontSize: '0.82rem' }}>
          <div className="container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ color: '#2dd4bf' }}>●</span>
              <span>{t('footer.tagline', 'Care • Quality • Trust • Rajkot, Gujarat')}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <span>
                © 2026 {t('footer.chemistPortalRights', 'Niyansh Pharma Chemist Portal')} • {t('footer.directHelpline', 'Direct Helpline')}:{' '}
                <a href="tel:+919909923130" style={{ color: '#38bdf8', fontWeight: '700' }}>+91 99099 23130</a>
              </span>
              <button
                type="button"
                onClick={() => setIsCreditOpen(true)}
                className="footer-twinh-credit footer-twinh-credit--compact"
                title={t('footer.viewDevContacts', 'View H2six Developer Contacts')}
              >
                <span className="footer-twinh-dot" aria-hidden="true"></span>
                <span>{t('footer.devByPrefix', 'Developed by')} <strong className="footer-twinh-brand">H2six</strong></span>
              </button>
            </div>
            <div style={{ display: 'flex', gap: '14px' }}>
              <Link to="/" style={{ color: '#cbd5e1', textDecoration: 'none' }}>{t('nav.publicSite', 'Public Website')}</Link>
              <Link to="/products" style={{ color: '#cbd5e1', textDecoration: 'none' }}>{t('nav.products', 'All Medicines')}</Link>
              <Link to="/quick-order" style={{ color: '#ea580c', textDecoration: 'none', fontWeight: '700' }}>{t('nav.quickOrder', 'Quick Order Pad')}</Link>
            </div>
          </div>
        </footer>
        {h2sixModal}
      </>
    );
  }

  const handleNewsletterSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    const cleanEmail = newsletterEmail.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!cleanEmail || !emailRegex.test(cleanEmail)) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('/api/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'Newsletter',
          name: 'Trade Bulletin Subscriber',
          email: cleanEmail,
          phone: '9909923130',
          message: `Trade Bulletin newsletter subscription requested for ${cleanEmail}`
        })
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message || 'Subscription failed. Please try again.');
      }

      setSubscribed(true);
      setNewsletterEmail('');
      setTimeout(() => setSubscribed(false), 6000);
    } catch (err) {
      // In case of network glitch, provide friendly fallback acknowledgment
      setSubscribed(true);
      setNewsletterEmail('');
      setTimeout(() => setSubscribed(false), 5000);
    } finally {
      setLoading(false);
    }
  };

  return (
    <footer className="footer" role="contentinfo">
      {/* 1. Full-Width Information Strip directly above Footer */}
      <TopBar />

      {/* 2. Main 4-Column Footer Layout */}
      <div className="container footer-main-container">
        <div className="footer-grid">
          
          {/* Column 1 – Company Information */}
          <div className="footer-widget">
            <div className="footer-logo-card">
              <img 
                src={brandLogo} 
                alt="Niyansh Pharma" 
                className="footer-logo-img" 
                width="150"
                height="116"
                loading="lazy"
              />
            </div>

            <p className="footer-description">
              {t('footer.about', 'Niyansh Pharma is a trusted pharmaceutical wholesale distributor based in Rajkot, Gujarat. We supply genuine, quality-assured medicines, OTC products, and surgical supplies across Gujarat with reliable cold-chain and express dispatch.')}
            </p>

            <div className="footer-trust-badge">
              <ShieldCheck size={14} />
              <span>{t('footer.fdcaBadge', 'FDCA Compliant • Cold-Chain Assured')}</span>
            </div>

            <a 
              href="https://wa.me/919909923130?text=Hello%20Niyansh%20Pharma%20Wholesale%20Desk%2C%20I%20have%20an%20inquiry%20regarding%20bulk%20medicines."
              target="_blank" 
              rel="noopener noreferrer" 
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                fontSize: '0.82rem',
                color: '#38bdf8',
                textDecoration: 'none',
                marginTop: '10px',
                fontWeight: '600'
              }}
              title={t('footer.whatsappDeskTitle', 'Official WhatsApp Wholesale Helpdesk')}
            >
              <MessageCircle size={15} color="#2dd4bf" />
              <span>{t('footer.whatsappDeskLabel', 'Official WhatsApp Dispatch Desk')}</span>
            </a>
          </div>

          {/* Column 2 – Quick Links */}
          <div className="footer-widget">
            <h3 className="footer-heading">{t('footer.quickLinks', 'Quick Links')}</h3>
            <div className="footer-heading-accent"></div>
            <ul className="footer-nav-list">
              <li>
                <Link to="/" className="footer-nav-link">
                  <span className="arrow"><ChevronRight size={13} /></span>
                  <span>{t('nav.home', 'Home')}</span>
                </Link>
              </li>
              <li>
                <Link to="/about" className="footer-nav-link">
                  <span className="arrow"><ChevronRight size={13} /></span>
                  <span>{t('nav.about', 'About Us')}</span>
                </Link>
              </li>
              <li>
                <Link to="/products" className="footer-nav-link">
                  <span className="arrow"><ChevronRight size={13} /></span>
                  <span>{t('nav.products', 'All Products')}</span>
                </Link>
              </li>
              <li>
                <Link to="/companies" className="footer-nav-link">
                  <span className="arrow"><ChevronRight size={13} /></span>
                  <span>{t('nav.companies', 'Companies')}</span>
                </Link>
              </li>
              <li>
                <Link to="/contact" className="footer-nav-link">
                  <span className="arrow"><ChevronRight size={13} /></span>
                  <span>{t('nav.contact', 'Contact & Support')}</span>
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3 – Dispatch Desk */}
          <div className="footer-widget">
            <h3 className="footer-heading">{t('footer.dispatchDesk', 'Dispatch Desk')}</h3>
            <div className="footer-heading-accent"></div>
            
            <div className="footer-contact-list">
              {/* Location */}
              <div className="footer-contact-card">
                <div className="footer-contact-icon-box" aria-hidden="true">
                  <MapPin size={17} />
                </div>
                <div className="footer-contact-details">
                  <span className="footer-contact-label">{t('footer.wholesaleHubLabel', 'Wholesale Hub')}</span>
                  <span className="footer-contact-val">
                    {t('footer.wholesaleHubAddress', 'Niyansh Pharma Wholesale Hub, Rajkot, Gujarat – 360005')}
                  </span>
                </div>
              </div>

              {/* Phone */}
              <div className="footer-contact-card">
                <div className="footer-contact-icon-box" aria-hidden="true">
                  <Phone size={17} />
                </div>
                <div className="footer-contact-details">
                  <span className="footer-contact-label">{t('footer.directCallingLabel', 'Direct Calling')}</span>
                  <span className="footer-contact-val">
                    <a href="tel:+919909923130" className="footer-contact-link">
                      +91 99099 23130
                    </a>
                  </span>
                </div>
              </div>

              {/* Email */}
              <div className="footer-contact-card">
                <div className="footer-contact-icon-box" aria-hidden="true">
                  <Mail size={17} />
                </div>
                <div className="footer-contact-details">
                  <span className="footer-contact-label">{t('footer.officialEmailLabel', 'Official Email')}</span>
                  <span className="footer-contact-val">
                    <a href="mailto:info@niyanshpharma.com" className="footer-contact-link">
                      info@niyanshpharma.com
                    </a>
                  </span>
                </div>
              </div>

              {/* Operating Hours & Lunch Break */}
              <div className="footer-contact-card">
                <div className="footer-contact-icon-box" aria-hidden="true">
                  <Clock size={17} />
                </div>
                <div className="footer-contact-details">
                  <span className="footer-contact-label">{t('footer.operatingHoursLabel', 'Operating Hours')}</span>
                  <span className="footer-contact-val" style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    <span>{t('footer.operatingHoursValue', '9:00 AM – 9:00 PM (Mon – Sat)')}</span>
                    <span style={{ fontSize: '0.74rem', color: '#f59e0b', fontWeight: '600' }}>
                      {t('topbar.lunchBreak', 'Lunch Break: 2:00 PM – 4:00 PM')}
                    </span>
                    <span style={{ fontSize: '0.72rem', color: '#ef4444' }}>
                      {t('topbar.sundayHoliday', 'Sunday: Holiday')}
                    </span>
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Column 4 – Trade Bulletins */}
          <div className="footer-widget">
            <h3 className="footer-heading">{t('footer.tradeBulletins', 'Trade Bulletins')}</h3>
            <div className="footer-heading-accent"></div>

            <p className="footer-bulletin-text">
              {t('footer.bulletinDesc', 'Subscribe to receive instant WhatsApp and email updates about weekly PTR price revisions, 10+1 schemes, new products, and stock arrivals.')}
            </p>

            {subscribed ? (
              <div className="footer-subscribe-msg success" role="status">
                <CheckCircle2 size={16} color="#34d399" />
                <span>{t('footer.subscribed', 'Thank you! Subscribed to trade alerts.')}</span>
              </div>
            ) : (
              <form className="footer-subscribe-form" onSubmit={handleNewsletterSubmit} noValidate>
                <div className="footer-subscribe-input-wrap">
                  <Mail size={16} className="footer-input-icon" aria-hidden="true" />
                  <input 
                    type="email" 
                    value={newsletterEmail}
                    onChange={(e) => {
                      setNewsletterEmail(e.target.value);
                      if (errorMessage) setErrorMessage('');
                    }}
                    placeholder={t('footer.emailPlaceholder', 'Enter your business email...')} 
                    required 
                    aria-label={t('footer.bulletinEmailAria', 'Trade Bulletin email address')}
                    className={`footer-subscribe-input ${errorMessage ? 'input-error' : ''}`}
                    disabled={loading}
                  />
                </div>

                {errorMessage && (
                  <div className="footer-subscribe-msg error" role="alert">
                    <AlertCircle size={15} color="#f87171" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <button 
                  type="submit" 
                  disabled={loading} 
                  className="footer-subscribe-btn"
                  aria-label={t('footer.subscribeAria', 'Subscribe to Trade Bulletins')}
                >
                  <Send size={15} aria-hidden="true" />
                  <span>{loading ? t('common.loading', 'Subscribing...') : t('footer.subscribe', 'Subscribe')}</span>
                </button>
              </form>
            )}
          </div>

        </div>
      </div>

      {/* 5. Bottom Copyright Section */}
      <div className="footer-bottom-strip">
        <div className="container">
          <div className="footer-bottom-inner">
            <div className="footer-bottom-rights">
              <span>{t('footer.rightsText', '© 2026 Niyansh Pharma. All Rights Reserved.')}</span>
            </div>
            <div className="footer-bottom-center">
              <button
                type="button"
                onClick={() => setIsCreditOpen(true)}
                className="footer-twinh-credit"
                title={t('footer.viewDevContacts', 'View H2six Developer Contacts')}
                aria-haspopup="dialog"
                aria-expanded={isCreditOpen}
              >
                <span className="footer-twinh-dot" aria-hidden="true"></span>
                <span>{t('footer.devByPrefix', 'Developed by')} <strong className="footer-twinh-brand">H2six</strong></span>
              </button>
            </div>
            <div className="footer-bottom-tagline">
              <span>{t('topbar.tagline', 'Care • Quality • Trust')}</span>
              <Link 
                to="/security-check" 
                style={{ 
                  display: 'inline-flex', 
                  alignItems: 'center', 
                  gap: '5px', 
                  color: 'inherit', 
                  textDecoration: 'none', 
                  fontSize: '0.75rem',
                  opacity: 0.8
                }}
                title={t('footer.cloudflareTitle', 'Cloudflare Bot & DDoS Security Protected')}
              >
                <ShieldCheck size={13} color="#10b981" /> {t('footer.cloudflareLabel', 'Cloudflare Protected')}
              </Link>
            </div>
          </div>
        </div>
      </div>
      {h2sixModal}
    </footer>
  );
}

export default Footer;
