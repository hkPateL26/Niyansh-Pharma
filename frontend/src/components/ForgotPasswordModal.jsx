import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, X, ShieldAlert, KeyRound, Mail, MessageCircle, Loader2, CheckCircle2 } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

/**
 * Responsive, modern Forgot Password Modal Component
 * Styled with Tailwind CSS & Lucide Icons
 */
export default function ForgotPasswordModal({
  isOpen = true,
  onClose,
  onBackToLogin,
  onCodeSent,
  supportPhone = '9316566894',
}) {
  const { t } = useLanguage();
  useBodyScrollLock(Boolean(isOpen));
  const [emailOrPhone, setEmailOrPhone] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);

  const classifyIdentifier = (raw) => {
    const clean = (raw || '').trim();
    if (!clean) return 'empty';
    if (clean.includes('@')) {
      return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean) ? 'email' : 'invalid';
    }
    const stripped = clean.replace(/[\s\-()]/g, '').replace(/^\+91/, '');
    return /^\d{10}$/.test(stripped) ? 'mobile' : 'invalid';
  };
  const identifierKind = classifyIdentifier(emailOrPhone);
  const isIdentifierValid = identifierKind === 'email' || identifierKind === 'mobile';

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanInput = emailOrPhone.trim();

    if (!cleanInput) {
      setError(t('forgotPassword.errMissingInput', 'Please provide your registered email address or mobile number.'));
      return;
    }
    const kind = classifyIdentifier(cleanInput);
    if (kind === 'invalid') {
      setError(
        cleanInput.includes('@')
          ? t('forgotPassword.errEmailValid', 'Please enter a valid email address.')
          : t('forgotPassword.errPhoneDigits', 'Phone number must contain exactly 10 numeric digits.')
      );
      return;
    }

    const normalized =
      kind === 'mobile'
        ? cleanInput.replace(/[\s\-()]/g, '').replace(/^\+91/, '')
        : cleanInput.toLowerCase();

    setError('');
    setIsLoading(true);

    try {
      const res = await fetch('/api/users/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: normalized }),
      });
      const responseData = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(
          responseData?.message ||
            t('forgotPassword.errNoAccount', 'No registered Chemist account found with this email or phone. Please verify your details or register a new store.')
        );
        return;
      }

      setIsSuccess(true);
      if (onCodeSent) {
        onCodeSent(responseData?.email || normalized);
      }
    } catch {
      setError(
        t('forgotPassword.errNetwork', 'Could not reach the server. Please check your connection and try again.')
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleBackdropClick = (e) => {
    if (e.target === e.currentTarget && onClose) {
      onClose();
    }
  };

  const whatsappUrl = `https://wa.me/91${supportPhone}?text=${encodeURIComponent(
    t('forgotPassword.whatsappText', { account: emailOrPhone || '' })
  )}`;

  const modalNode = (
    <div
      data-lenis-prevent
      data-modal-lock="true"
      onClick={handleBackdropClick}
      className="animate-fade-in"
      style={{
        position: 'fixed',
        inset: 0,
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: '100%',
        height: '100%',
        zIndex: 10050,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        backgroundColor: 'rgba(15, 23, 42, 0.72)',
        backdropFilter: 'blur(6px)',
        overflowY: 'auto',
        overflowX: 'hidden',
        overscrollBehavior: 'contain',
        boxSizing: 'border-box',
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        data-lenis-prevent
        aria-label="Forgot Password Modal"
        className="np-modal-shell"
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: '460px',
          margin: 'auto',
          maxHeight: 'min(90dvh, calc(100dvh - 32px))',
          borderRadius: '16px',
          border: '1px solid var(--border-light, #e2e8f0)',
          padding: '24px',
          overflowY: 'auto',
          overscrollBehavior: 'contain',
          backgroundColor: 'var(--bg-card, #ffffff)',
          color: 'var(--text-dark, #0f172a)',
          boxShadow: '0 24px 60px rgba(4, 15, 28, 0.4)',
        }}
      >
        {/* Header & Navigation */}
        <div className="flex items-center justify-between mb-5">
          <button
            type="button"
            onClick={onBackToLogin || onClose}
            className="group inline-flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-blue-600 transition duration-150"
          >
            <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-0.5" />
            <span>{t('forgotPassword.backToLogin', 'Back to Log In')}</span>
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-full transition duration-150"
              aria-label="Close dialog"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Error Alert Banner (Conditional/State-based) */}
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-3.5 flex items-start gap-3 mb-5 animate-fade-in">
            <ShieldAlert className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
            <p className="text-xs sm:text-sm text-red-700 leading-snug">{error}</p>
          </div>
        )}

        {/* Success Confirmation State */}
        {isSuccess ? (
          <div className="text-center py-4 animate-fade-in">
            <div className="mx-auto w-14 h-14 bg-emerald-50 border border-emerald-100 rounded-full flex items-center justify-center text-emerald-600 mb-4">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <h3 className="text-2xl font-bold text-slate-900 tracking-tight">{t('forgotPassword.codeGenerated', 'Code Generated')}</h3>
            <p className="text-sm text-slate-500 mt-2 leading-relaxed">
              {t('forgotPassword.codeGeneratedDesc', 'We have generated a 6-digit verification code for')} <span className="font-semibold text-slate-800">{emailOrPhone}</span>.
            </p>
            <button
              type="button"
              onClick={() => {
                setIsSuccess(false);
                if (onBackToLogin) onBackToLogin();
              }}
              className="mt-6 w-full bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white font-semibold py-3.5 rounded-xl transition duration-150 shadow-sm"
            >
              {t('forgotPassword.continueToLogin', 'Continue to Login')}
            </button>
          </div>
        ) : (
          <>
            {/* Visual Icon & Titles */}
            <div className="text-center">
              <div className="mx-auto w-14 h-14 bg-blue-50 border border-blue-100 rounded-full flex items-center justify-center">
                <KeyRound className="w-7 h-7 text-blue-600" />
              </div>
              <h2 className="text-2xl font-bold text-slate-900 tracking-tight text-center mt-4">
                {t('forgotPassword.title', 'Forgot Password?')}
              </h2>
              <p className="text-sm text-slate-500 text-center mt-2 leading-relaxed">
                {t('forgotPassword.subtitle', 'Enter your registered wholesale email address or mobile number. We will generate a 6-digit verification code to reset your password.')}
              </p>
            </div>

            {/* Form Elements */}
            <form onSubmit={handleSubmit} className="space-y-4 mt-6">
              <div>
                <label
                  htmlFor="forgot-email-phone"
                  className="block text-sm font-semibold text-slate-800 mb-1.5"
                >
                  {t('forgotPassword.emailOrPhoneLabel', 'Registered Email or Phone')} <span className="required-star">*</span>
                </label>
                <div className="relative">
                  <Mail className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="forgot-email-phone"
                    type="text"
                    required
                    value={emailOrPhone}
                    onChange={(e) => {
                      setEmailOrPhone(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder={t('forgotPassword.emailPlaceholder', 'Enter email or 10-digit mobile number')}
                    className={`w-full rounded-xl py-3 px-3.5 pl-10 pr-10 text-slate-800 placeholder:text-slate-400 text-sm transition outline-none border ${
                      error || (emailOrPhone.trim() && identifierKind === 'invalid')
                        ? 'border-red-500 focus:border-red-600 focus:ring-2 focus:ring-red-100'
                        : isIdentifierValid
                          ? 'border-emerald-600 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100'
                          : 'border-slate-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-100'
                    }`}
                  />
                  {isIdentifierValid && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  )}
                </div>
                {emailOrPhone.trim() && identifierKind === 'invalid' && !error && (
                  <p className="mt-1 text-xs text-red-600 font-medium">
                    {emailOrPhone.includes('@')
                      ? t('forgotPassword.errEmailValid', 'Please enter a valid email address.')
                      : t('forgotPassword.errPhoneDigits', 'Phone number must contain exactly 10 numeric digits.')}
                  </p>
                )}
              </div>

              {/* Primary Action Button */}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full text-white font-semibold py-3.5 rounded-xl transition duration-150 shadow-sm flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                style={{ background: 'linear-gradient(135deg, var(--primary-blue), var(--accent-blue))' }}
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{t('forgotPassword.sendingCode', 'Sending Code...')}</span>
                  </>
                ) : (
                  <span>{t('forgotPassword.sendCodeBtn', 'Send Verification Code')}</span>
                )}
              </button>
            </form>

            {/* Support Card (Footer) */}
            <div className="bg-slate-50 border border-slate-100 rounded-xl p-3.5 flex items-center justify-between mt-6">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-emerald-50 border border-emerald-100 flex items-center justify-center shrink-0">
                  <MessageCircle className="w-5 h-5 text-[#25D366]" />
                </div>
                <div>
                  <p className="text-xs text-slate-500 leading-tight">{t('forgotPassword.needUrgentHelp', 'Need urgent help?')}</p>
                  <p className="text-sm font-bold text-slate-800 leading-tight mt-0.5">
                    {t('forgotPassword.wholesaleSupport', 'Wholesale Desk Support')}
                  </p>
                </div>
              </div>

              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-emerald-100 hover:bg-emerald-200 text-emerald-800 text-xs font-semibold px-3 py-1.5 rounded-lg transition inline-flex items-center"
              >
                {t('nav.whatsappDesk', 'WhatsApp Desk')}
              </a>
            </div>
          </>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode;
}
