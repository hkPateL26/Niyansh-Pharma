import React, { useState, useEffect } from 'react';
import { Download, X, Smartphone, Share, PlusSquare, CheckCircle2 } from 'lucide-react';
import { Drawer } from 'vaul';
import { useLocation } from 'react-router-dom';
import { usePwaInstall } from '../hooks/usePwaInstall';
import { useLanguage } from '../context/LanguageContext';

function InstallAppBanner() {
  const { t } = useLanguage();
  const location = useLocation();
  const {
    isStandalone,
    isIOS,
    canPromptAndroid,
    showIOSPrompt,
    setShowIOSPrompt,
    triggerInstall
  } = usePwaInstall();

  const [isDismissed, setIsDismissed] = useState(true);

  useEffect(() => {
    if (isStandalone) return;
    try {
      const dismissedAt = localStorage.getItem('niyansh_pwa_dismissed_at');
      if (dismissedAt) {
        const daysSince = (Date.now() - parseInt(dismissedAt, 10)) / (1000 * 60 * 60 * 24);
        if (daysSince < 2) return;
      }
    } catch (_) {}
    setIsDismissed(false);
  }, [isStandalone]);

  const handleInstallClick = async () => {
    const res = await triggerInstall();
    if (res === 'accepted') {
      setIsDismissed(true);
    }
  };

  const handleDismiss = () => {
    setIsDismissed(true);
    setShowIOSPrompt(false);
    try {
      localStorage.setItem('niyansh_pwa_dismissed_at', Date.now().toString());
    } catch (_) {}
  };

  const isHiddenRoute =
    location.pathname.startsWith('/quick-order') || location.pathname.startsWith('/admin');

  const showFloatingBar =
    !isStandalone && !isDismissed && !isHiddenRoute && (canPromptAndroid || isIOS);

  return (
    <>
      {showFloatingBar && (
        <div className="pwa-install-bar" role="region" aria-label={t('pwa.installBarAria', 'Install Niyansh Pharma Mobile App')}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <img
              src="/icons/pwa-192x192.png"
              alt="Niyansh Pharma"
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                objectFit: 'cover',
                border: '1.5px solid rgba(255, 255, 255, 0.35)',
                backgroundColor: '#ffffff',
                boxShadow: '0 2px 8px rgba(0,0,0,0.25)',
                flexShrink: 0
              }}
            />
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span
                  style={{
                    fontWeight: 800,
                    fontSize: '0.86rem',
                    letterSpacing: '-0.2px',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}
                >
                  {t('pwa.appName', 'Niyansh Pharma App')}
                </span>
                <span
                  style={{
                    background: 'rgba(34, 197, 94, 0.2)',
                    color: '#4ade80',
                    fontSize: '0.62rem',
                    fontWeight: 800,
                    padding: '1px 6px',
                    borderRadius: '6px',
                    border: '1px solid rgba(34, 197, 94, 0.3)',
                    flexShrink: 0
                  }}
                >
                  {t('pwa.appBadge', 'APP')}
                </span>
              </div>
              <p
                style={{
                  margin: 0,
                  fontSize: '0.73rem',
                  color: '#cbd5e1',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis'
                }}
              >
                {isIOS ? t('pwa.iosSubtitle', 'Add to iPhone Home Screen') : t('pwa.androidSubtitle', 'Install for instant native app speed')}
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
            <button
              type="button"
              onClick={handleInstallClick}
              style={{
                background: 'linear-gradient(135deg, #0f766e, #0a365c)',
                color: '#ffffff',
                border: 'none',
                padding: '8px 13px',
                borderRadius: '8px',
                fontWeight: 700,
                fontSize: '0.78rem',
                minHeight: '36px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                cursor: 'pointer',
                boxShadow: '0 4px 12px rgba(7, 34, 59, 0.25)'
              }}
            >
              <Download size={14} strokeWidth={2.5} />
              <span>{t('pwa.install', 'Install')}</span>
            </button>

            <button
              type="button"
              onClick={handleDismiss}
              aria-label={t('pwa.dismissBanner', 'Dismiss app banner')}
              style={{
                background: 'rgba(255, 255, 255, 0.12)',
                border: 'none',
                color: '#cbd5e1',
                width: '32px',
                height: '32px',
                minHeight: '32px',
                borderRadius: '8px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer'
              }}
            >
              <X size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Native iOS Safari Swipeable Bottom Sheet Install Guide */}
      <Drawer.Root open={showIOSPrompt} onOpenChange={setShowIOSPrompt} shouldScaleBackground={false}>
        <Drawer.Portal>
          <Drawer.Overlay className="np-vaul-overlay" />
          <Drawer.Content className="np-vaul-drawer np-ios-install-sheet" aria-label={t('pwa.iosHeading', 'Install App on iOS')}>
            <div className="np-vaul-handle-wrap">
              <div className="np-vaul-handle" />
            </div>
            <Drawer.Title className="np-sr-only">{t('pwa.iosTitle', 'Install Niyansh App on iPhone & iPad')}</Drawer.Title>
            <Drawer.Description className="np-sr-only">
              {t('pwa.iosDescription', 'Step by step Safari instructions to add Niyansh Pharma to your Home Screen')}
            </Drawer.Description>

            <div style={{ padding: '12px 20px 24px', overflowY: 'auto' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div
                    style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '10px',
                      background: 'rgba(37, 99, 235, 0.1)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: 'var(--primary-blue, #0c3d6c)'
                    }}
                  >
                    <Smartphone size={20} />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-dark)' }}>
                      {t('pwa.iosHeading', 'Install on iPhone / iPad')}
                    </h3>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-light)' }}>
                      {t('pwa.iosSubheading', 'Full-screen Native App Mode')}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSPrompt(false)}
                  aria-label={t('pwa.closeIos', 'Close iOS install instructions')}
                  style={{
                    width: '34px',
                    height: '34px',
                    minHeight: '34px',
                    borderRadius: '50%',
                    border: '1px solid var(--border-light)',
                    background: 'var(--bg-surface-alt)',
                    color: 'var(--text-medium)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer'
                  }}
                >
                  <X size={18} />
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '14px' }}>
                <div className="np-ios-step-card">
                  <span className="np-ios-step-num">1</span>
                  <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-dark)' }}>
                    {t('pwa.iosStep1Prefix', 'Tap the')} <Share size={15} style={{ display: 'inline', verticalAlign: 'middle', color: '#0f766e', margin: '0 2px' }} /> <strong>{t('pwa.iosStep1Bold', 'Share')}</strong> {t('pwa.iosStep1Suffix', 'icon in Safari toolbar')}
                  </div>
                </div>

                <div className="np-ios-step-card">
                  <span className="np-ios-step-num">2</span>
                  <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-dark)' }}>
                    {t('pwa.iosStep2Prefix', 'Scroll down & tap')} <PlusSquare size={15} style={{ display: 'inline', verticalAlign: 'middle', color: '#0f766e', margin: '0 2px' }} /> <strong>{t('pwa.iosStep2Bold', 'Add to Home Screen')}</strong>
                  </div>
                </div>

                <div className="np-ios-step-card">
                  <span className="np-ios-step-num">3</span>
                  <div style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-dark)' }}>
                    {t('pwa.iosStep3Prefix', 'Tap')} <CheckCircle2 size={15} style={{ display: 'inline', verticalAlign: 'middle', color: '#16a34a', margin: '0 2px' }} /> <strong>{t('pwa.iosStep3Bold', 'Add')}</strong> {t('pwa.iosStep3Suffix', 'in the top-right corner')}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowIOSPrompt(false)}
                className="btn btn-primary"
                style={{ width: '100%', marginTop: '18px', borderRadius: '12px', fontWeight: 700 }}
              >
                {t('pwa.gotIt', 'Got it')}
              </button>
            </div>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    </>
  );
}

export default InstallAppBanner;
