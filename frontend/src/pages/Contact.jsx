import React, { useState, useEffect, useCallback } from 'react';
import { Phone, Mail, MapPin, Send, CheckCircle2, Clock, AlertCircle, ShieldCheck, Truck, MessageCircle } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useLiveSync, SYNC_EVENTS } from '../utils/liveSync';
import { EnterpriseReveal, SplitWordReveal, ScrollProgressBar } from '../components/EnterpriseMotion';
import usePageSeo from '../hooks/usePageSeo';
import TurnstileWidget from '../components/TurnstileWidget';

function Contact() {
  const { t, language } = useLanguage();
  usePageSeo({
    title: 'Contact Niyansh Pharma | Rajkot Wholesale Dispatch Hub',
    description:
      'Contact Niyansh Pharma in Rajkot, Gujarat for wholesale medicine orders, chemist account registration, and bulk pharmaceutical enquiries.',
    path: '/contact',
  });
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
  const [turnstileWarning, setTurnstileWarning] = useState('');

  const resetTurnstile = () => {
    setTurnstileToken('');
    setTurnstileResetKey((k) => k + 1);
  };

  // Dynamic Contact & Hub Details from Admin
  const [contactInfo, setContactInfo] = useState({
    hubAddress: 'Block no. 52B, Panchayat Nagar-3, Ram Park Main Road, University Rd, Rajkot, Gujarat - 360005.',
    primaryPhone: '+91 99099 23130',
    secondaryPhone: '+91 93165 66894',
    email: 'info@niyanshpharma.com',
    workingHours: '9:00 AM – 9:00 PM',
    workingDays: 'Monday – Saturday',
    sundayStatus: 'Sunday: Holiday',
    lunchBreak: '2:00 PM – 4:00 PM',
    mapEmbedUrl: 'https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3691.4650393043817!2d70.76194731589283!3d22.287219093721385!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3959cb33b44fc73f%3A0x3c79432bfa8b8b1d!2sNiyansh%20pharma!5e0!3m2!1sen!2sin!4v1700000000000!5m2!1sen!2sin'
  });

  const fetchContactSettings = useCallback(async () => {
    try {
      const res = await fetch('/api/settings/contact');
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.contact) {
          setContactInfo(prev => ({ ...prev, ...data.contact }));
        }
      }
    } catch (err) {
      console.warn('Could not fetch dynamic contact details, using defaults:', err.message);
    }
  }, []);

  useEffect(() => {
    fetchContactSettings();
  }, [fetchContactSettings]);

  // Live multi-tab sync when admin updates contact settings
  useLiveSync((event) => {
    if (event.type === 'SETTINGS_UPDATED' || event.type === 'TAB_FOCUSED_REVALIDATE') {
      fetchContactSettings();
    }
  }, [fetchContactSettings]);

  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    // Phone validation
    const rawDigits = phone.replace(/\D/g, '');
    const cleanPhone = rawDigits.length > 10 ? rawDigits.replace(/^(91|0)+/, '').slice(-10) : rawDigits;
    if (cleanPhone.length !== 10) {
      setErrorMessage(
        language === 'gu'
          ? 'મોબાઈલ નંબર બરાબર ૧૦ આંકડાનો હોવો આવશ્યક છે.'
          : language === 'hi'
          ? 'मोबाइल नंबर ठीक १० अंकों का होना चाहिए।'
          : 'Phone number must contain exactly 10 numeric digits.'
      );
      return;
    }

    if (!turnstileToken || !turnstileToken.trim()) {
      setTurnstileWarning('Please complete the security verification below.');
      return;
    }
    setTurnstileWarning('');

    setIsSubmitting(true);

    try {
      const response = await fetch('/api/enquiries', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          type: 'General Enquiry',
          name: name.trim().toUpperCase(),
          phone: cleanPhone,
          email: email.trim().toLowerCase(),
          message: `SUBJECT: ${subject.trim().toUpperCase()}\n\n${message.trim().toUpperCase()}`,
          turnstileToken,
        }),
      });

      const data = await response.json();

      if (response.ok) {
        setIsSuccess(true);
        setName('');
        setPhone('');
        setEmail('');
        setSubject('');
        setMessage('');
        resetTurnstile();
        setTimeout(() => setIsSuccess(false), 6000);
      } else {
        setErrorMessage(data.message || t('common.error', 'Failed to send message. Please try again.'));
        resetTurnstile();
      }
    } catch (error) {
      console.error('Error submitting contact form:', error);
      resetTurnstile();
      setErrorMessage(
        language === 'gu'
          ? 'નેટવર્ક કનેક્શન એરર. કૃપા કરીને ફરી પ્રયાસ કરો.'
          : language === 'hi'
          ? 'नेटवर्क कनेक्शन त्रुटि। कृपया पुनः प्रयास करें।'
          : 'Network connection error. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="section animate-fade-in" style={{ backgroundColor: 'var(--bg-main)', paddingTop: '18px', paddingBottom: '44px' }}>
      <ScrollProgressBar />
      <div className="container">
        <EnterpriseReveal>
          <div style={{
            backgroundColor: 'var(--bg-card, #ffffff)',
            border: '1px solid var(--border-light, #dce3ec)',
            borderRadius: '14px',
            padding: '20px 24px',
            marginBottom: '24px',
            boxShadow: 'var(--card-shadow)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px'
          }}>
            <div style={{ maxWidth: '640px' }}>
              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '0.72rem',
                fontWeight: '800',
                letterSpacing: '0.06em',
                textTransform: 'uppercase',
                color: 'var(--pharma-teal, #0f766e)',
                backgroundColor: 'rgba(15, 118, 110, 0.09)',
                border: '1px solid rgba(15, 118, 110, 0.22)',
                padding: '4px 10px',
                borderRadius: '6px',
                marginBottom: '8px'
              }}>
                <ShieldCheck size={13} />
                <span>{language === 'gu' ? 'B2B ફાર્મા સપોર્ટ • ૨૪ કલાકમાં પ્રતિસાદ' : language === 'hi' ? 'B2B फार्मा सपोर्ट • 24 घंटे में जवाब' : 'WHO-GDP Wholesale Support • Quick Turnaround'}</span>
              </div>
              <SplitWordReveal
                as="h1"
                text={language === 'gu' ? 'હોલસેલ પૂછપરછ અને ઓર્ડર સપોર્ટ' : language === 'hi' ? 'होलसेल पूछताछ और ऑर्डर सहायता' : 'Wholesale Inquiry & Order Support'}
                style={{ fontSize: 'clamp(1.5rem, 3vw, 1.98rem)', fontWeight: '800', margin: '0 0 6px 0', color: 'var(--text-dark, #0f172a)', lineHeight: 1.2 }}
              />
              <p style={{ color: 'var(--text-medium)', fontSize: '0.94rem', lineHeight: '1.5', margin: 0 }}>
                {t('contact.subtitle', 'Reach out to Niyansh Pharma for wholesale distributorship queries, orders, or urgent dispatch assistance.')}
              </p>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '9px 14px',
                borderRadius: '9px',
                backgroundColor: 'var(--bg-main, #f6f8fa)',
                border: '1px solid var(--border-light, #dce3ec)',
                color: 'var(--text-dark)',
                fontWeight: '700',
                fontSize: '0.82rem'
              }}>
                <Truck size={15} color="var(--primary-blue)" />
                <span>{language === 'gu' ? 'સૌરાષ્ટ્ર & ગુજરાતમાં ઝડપી ડિસ્પેચ' : language === 'hi' ? 'सौराष्ट्र व गुजरात में त्वरित डिस्पैच' : 'Same-Day Saurashtra Dispatch'}</span>
              </div>
              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                padding: '9px 14px',
                borderRadius: '9px',
                backgroundColor: 'var(--bg-main, #f6f8fa)',
                border: '1px solid var(--border-light, #dce3ec)',
                color: 'var(--text-dark)',
                fontWeight: '700',
                fontSize: '0.82rem'
              }}>
                <ShieldCheck size={15} color="var(--pharma-teal, #0f766e)" />
                <span>{language === 'gu' ? '૧૦૦% અસલી & કોલ્ડ-ચેઇન સપ્લાય' : language === 'hi' ? '100% असली और कोल्ड-चेन सप्लाई' : '100% Genuine • Cold-Chain Assured'}</span>
              </div>
              <a
                href={`https://wa.me/91${(contactInfo.primaryPhone || '9909923130').replace(/\D/g, '').slice(-10)}?text=${encodeURIComponent('Hello Niyansh Pharma, I have a wholesale medicine inquiry.')}`}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '7px',
                  padding: '9px 15px',
                  borderRadius: '9px',
                  backgroundColor: 'rgba(16, 185, 129, 0.12)',
                  border: '1px solid rgba(16, 185, 129, 0.35)',
                  color: '#047857',
                  fontWeight: '800',
                  fontSize: '0.83rem',
                  textDecoration: 'none'
                }}
              >
                <MessageCircle size={15} />
                <span>{language === 'gu' ? 'WhatsApp ઓર્ડર ડેસ્ક' : language === 'hi' ? 'WhatsApp ऑर्डर डेस्क' : 'WhatsApp Order Desk'}</span>
              </a>
            </div>
          </div>
        </EnterpriseReveal>

        <div className="contact-layout">
          
          {/* Contact Details & Info */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
            <div className="card card-hover-pharma" style={{ padding: '30px', flex: 1, display: 'flex', flexDirection: 'column', gap: '25px' }}>
              <h2 style={{ fontSize: '1.4rem', borderBottom: '1px solid var(--border-light)', paddingBottom: '10px' }}>
                {t('contact.title', 'Contact & Dispatch Desk')}
              </h2>
              
              <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '22px' }}>
                <li style={{ display: 'flex', gap: '15px', alignItems: 'flex-start' }}>
                  <div style={{ backgroundColor: 'rgba(12, 61, 108, 0.08)', padding: '10px', borderRadius: '10px', color: 'var(--primary-blue)', display: 'flex', flexShrink: 0 }}>
                    <MapPin size={22} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '1.05rem', marginBottom: '4px', color: 'var(--text-dark)' }}>{t('contact.hubAddress', 'Wholesale Hub Address')}</h3>
                    <p style={{ color: 'var(--text-medium)', fontSize: '0.9rem', lineHeight: '1.5' }}>
                      {contactInfo.hubAddress}
                    </p>
                  </div>
                </li>

                <li style={{ display: 'flex', gap: '15px', alignItems: 'flex-start' }}>
                  <div style={{ backgroundColor: 'rgba(12, 61, 108, 0.08)', padding: '10px', borderRadius: '10px', color: 'var(--primary-blue)', display: 'flex', flexShrink: 0 }}>
                    <Phone size={22} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '1.05rem', marginBottom: '4px', color: 'var(--text-dark)' }}>{t('contact.directCalling', 'Direct Calling')}</h3>
                    <div style={{ color: 'var(--text-dark)', fontSize: '0.95rem', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                      <a href={`tel:${(contactInfo.primaryPhone || '+919909923130').replace(/\s+/g, '')}`} style={{ color: 'var(--primary-blue)', textDecoration: 'none' }}>
                        {contactInfo.primaryPhone || '+91 99099 23130'}
                      </a>
                      {contactInfo.secondaryPhone && (
                        <>
                          <span style={{ color: '#94a3b8', fontWeight: '400' }}>/</span>
                          <a href={`tel:${contactInfo.secondaryPhone.replace(/\s+/g, '')}`} style={{ color: 'var(--primary-blue)', textDecoration: 'none' }}>
                            {contactInfo.secondaryPhone}
                          </a>
                        </>
                      )}
                    </div>
                  </div>
                </li>

                <li style={{ display: 'flex', gap: '15px', alignItems: 'flex-start' }}>
                  <div style={{ backgroundColor: 'rgba(12, 61, 108, 0.08)', padding: '10px', borderRadius: '10px', color: 'var(--primary-blue)', display: 'flex', flexShrink: 0 }}>
                    <Mail size={22} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '1.05rem', marginBottom: '4px', color: 'var(--text-dark)' }}>{t('contact.emailUs', 'Email Address')}</h3>
                    <p style={{ color: 'var(--text-medium)', fontSize: '0.92rem', wordBreak: 'break-word' }}>
                      <a href={`mailto:${contactInfo.email || 'info@niyanshpharma.com'}`} style={{ color: 'var(--primary-blue)', fontWeight: '600', textDecoration: 'none' }}>
                        {contactInfo.email || 'info@niyanshpharma.com'}
                      </a>
                    </p>
                  </div>
                </li>

                <li style={{ display: 'flex', gap: '15px', alignItems: 'flex-start' }}>
                  <div style={{ backgroundColor: 'rgba(12, 61, 108, 0.08)', padding: '10px', borderRadius: '10px', color: 'var(--primary-blue)', display: 'flex', flexShrink: 0 }}>
                    <Clock size={22} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '1.05rem', marginBottom: '6px', color: 'var(--text-dark)' }}>{t('contact.workingHours', 'Business Hours')}</h3>
                    
                    {/* Working Hours & Monday - Saturday */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
                      <strong style={{ color: 'var(--text-dark)', fontSize: '0.92rem' }}>
                        {contactInfo.workingHours}
                      </strong>
                      <span style={{ fontSize: '0.78rem', backgroundColor: '#e0f2fe', color: '#0369a1', padding: '2px 8px', borderRadius: '12px', fontWeight: '700' }}>
                        ({contactInfo.workingDays === 'Monday – Saturday' ? t('contact.workingDays', 'Monday – Saturday') : contactInfo.workingDays})
                      </span>
                    </div>

                    {/* Next line: Sunday Holiday (Prominent, formatted cleanly so it looks distinct!) */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                      <span style={{ fontSize: '0.8rem', backgroundColor: '#fee2e2', color: '#b91c1c', border: '1px solid #fecaca', padding: '3px 10px', borderRadius: '14px', fontWeight: '800', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: '#ef4444' }}></span>
                        {contactInfo.sundayStatus === 'Sunday: Holiday' ? t('contact.sundayStatus', 'Sunday: Holiday') : contactInfo.sundayStatus}
                      </span>
                    </div>

                    {/* Lunch Break */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.86rem', color: 'var(--text-medium)' }}>
                      <span style={{ display: 'inline-block', width: '7px', height: '7px', borderRadius: '50%', backgroundColor: '#f59e0b' }}></span>
                      <strong>{t('contact.lunchBreakLabel', 'Lunch Break')}:</strong> {contactInfo.lunchBreak}
                    </div>
                  </div>
                </li>
              </ul>
            </div>

            {/* Embedded Google Map */}
            <div className="card" style={{ padding: '0', overflow: 'hidden', height: '280px' }}>
              <iframe 
                title={t('contact.mapTitle', 'Niyansh Pharma Location Map')}
                src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3691.4650393043817!2d70.76194731589283!3d22.287219093721385!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3959cb33b44fc73f%3A0x3c79432bfa8b8b1d!2sNiyansh%20pharma!5e0!3m2!1sen!2sin!4v1700000000000!5m2!1sen!2sin" 
                width="100%" 
                height="100%" 
                style={{ border: 0 }} 
                allowFullScreen="" 
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              ></iframe>
            </div>
          </div>

          {/* Contact Message Form */}
          <div className="card" style={{ padding: '30px', display: 'flex', flexDirection: 'column' }}>
            <h2 style={{ fontSize: '1.4rem', borderBottom: '1px solid var(--border-light)', paddingBottom: '10px', marginBottom: '20px' }}>
              {t('contact.formHeading', 'Send a Wholesale Message')}
            </h2>
            
            {isSuccess ? (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', flex: 1, gap: '15px', textAlign: 'center', padding: '40px 0' }}>
                <CheckCircle2 size={54} color="var(--secondary-green)" />
                <h3 style={{ color: 'var(--secondary-green)' }}>{t('common.success', 'Message Sent!')}</h3>
                <p style={{ color: 'var(--text-medium)', fontSize: '0.95rem' }}>
                  {t('contact.successMsg', 'Thank you for contacting Niyansh Pharma. We have received your query and will reply within 24 hours.')}
                </p>
              </div>
            ) : (
              <form onSubmit={handleFormSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '15px', flex: 1 }}>
                {errorMessage && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 14px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '6px', color: '#b91c1c', fontSize: '0.88rem' }} role="alert">
                    <AlertCircle size={16} style={{ flexShrink: 0 }} aria-hidden="true" />
                    <span>{errorMessage}</span>
                  </div>
                )}
                
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: '15px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                    <label htmlFor="contact-name" style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-medium)' }}>
                      {t('contact.nameLabel', 'Your Name')} <span className="required-star">*</span>
                    </label>
                    <input 
                      id="contact-name"
                      type="text" 
                      required 
                      placeholder={language === 'gu' ? 'દા.ત. રમેશભાઈ પટેલ' : language === 'hi' ? 'उदा. रमेश पटेल' : 'e.g. Ramesh Patel'}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      style={{ padding: '12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                    />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                    <label htmlFor="contact-phone" style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-medium)' }}>
                      {t('contact.phoneLabel', 'Phone Number')} <span className="required-star">*</span>
                    </label>
                    <input 
                      id="contact-phone"
                      type="tel" 
                      required 
                      maxLength={10}
                      placeholder={language === 'gu' ? '૧૦ આંકડાનો મોબાઈલ નંબર' : language === 'hi' ? '१० अंकों का मोबाइल नंबर' : '10-digit mobile number'}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                      style={{ padding: '12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  <label htmlFor="contact-email" style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-medium)' }}>
                    {t('cart.email', 'Email Address')}
                  </label>
                  <input 
                    id="contact-email"
                    type="email" 
                    placeholder="name@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value.toLowerCase())}
                    style={{ padding: '12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                  />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', flex: 1 }}>
                  <label htmlFor="contact-msg" style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-medium)' }}>
                    {t('contact.messageLabel', 'Medicines List / Message')} <span className="required-star">*</span>
                  </label>
                  <textarea 
                    id="contact-msg"
                    required 
                    rows="5" 
                    placeholder={language === 'gu' ? 'આપની જરૂરિયાત કે દવાઓની વિગત અહીં લખો...' : language === 'hi' ? 'अपनी आवश्यकता या दवाओं का विवरण यहाँ लिखें...' : 'Write your requirement or question here...'}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    style={{ padding: '12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem', resize: 'vertical', flex: 1, minHeight: '120px' }}
                  />
                </div>

                {/* Turnstile Widget for contact form */}
                <TurnstileWidget
                  key={turnstileResetKey}
                  onVerify={(token) => {
                    setTurnstileToken(token);
                    setTurnstileWarning('');
                  }}
                  onExpire={() => setTurnstileToken('')}
                  onError={() => setTurnstileToken('')}
                />

                {turnstileWarning && (
                  <div style={{ fontSize: '0.85rem', color: '#ef4444', fontWeight: 600 }}>
                    {turnstileWarning}
                  </div>
                )}

                <button 
                  type="submit" 
                  disabled={isSubmitting}
                  className="btn btn-primary" 
                  style={{ width: '100%', height: '48px', gap: '10px', marginTop: '10px' }}
                >
                  <Send size={16} />
                  {isSubmitting ? t('common.loading', 'Sending...') : t('contact.submitButton', 'Send Wholesale Inquiry')}
                </button>
              </form>
            )}
          </div>

        </div>
      </div>
    </div>
  );
}

export default Contact;
