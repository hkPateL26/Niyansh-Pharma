import React, { useState, useEffect, useRef } from 'react';
import { Send, CheckCircle2, ShieldAlert, CheckSquare, Layers, AlertCircle, Mail, Phone, Clock } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import {
  EnterpriseReveal,
  EnterpriseStaggerItem,
  SplitWordReveal,
  ScrollProgressBar,
} from '../components/EnterpriseMotion';
import { gsap, ensureScrollTrigger, isReducedMotion } from '../utils/scrollEngine';
import usePageSeo from '../hooks/usePageSeo';
import TurnstileWidget from '../components/TurnstileWidget';

function Manufacturing() {
  const { t, language } = useLanguage();
  usePageSeo({
    title: 'Third-Party Pharma Manufacturing & PCD Franchise | Niyansh Pharma',
    description:
      'WHO-GMP & ISO-certified third-party pharmaceutical manufacturing and PCD pharma franchise services by Niyansh Pharma in Gujarat.',
    path: '/manufacturing',
  });
  const mfgRootRef = useRef(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [designation, setDesignation] = useState('');
  const [formulations, setFormulations] = useState('');
  const [batchSize, setBatchSize] = useState('');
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

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');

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
      const fullMessage = `COMPANY: ${company.trim().toUpperCase()}\nDESIGNATION: ${designation.trim().toUpperCase()}\nREQUESTED FORMULATIONS: ${formulations.trim().toUpperCase()}\nESTIMATED BATCH SIZE: ${batchSize.trim().toUpperCase()}\n\nNOTES: ${message.trim().toUpperCase()}`;

      const response = await fetch('/api/enquiries', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          type: 'Manufacturing',
          name: name.trim().toUpperCase(),
          phone: cleanPhone,
          email: email.trim().toLowerCase(),
          address: company.trim(),
          designation: designation.trim(),
          message: fullMessage,
          turnstileToken,
        }),
      });

      const data = await response.json();

      if (response.ok) {
        setIsSuccess(true);
        setName('');
        setPhone('');
        setEmail('');
        setCompany('');
        setDesignation('');
        setFormulations('');
        setBatchSize('');
        setMessage('');
        resetTurnstile();
        setTimeout(() => setIsSuccess(false), 6000);
      } else {
        setErrorMessage(data.message || t('common.error', 'Failed to submit manufacturing enquiry.'));
        resetTurnstile();
      }
    } catch (error) {
      console.error('Error submitting manufacturing form:', error);
      resetTurnstile();
      setErrorMessage(
        language === 'gu' 
          ? 'નેટવર્ક કનેક્શન એરર. કૃપા કરીને ઇન્ટરનેટ તપાસી ફરી પ્રયાસ કરો.' 
          : language === 'hi' 
          ? 'नेटवर्क कनेक्शन त्रुटि। कृपया इंटरनेट जांचें और पुनः प्रयास करें।' 
          : 'Network connection error. Please check your internet and try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const highlights = [
    { title: t('manufacturing.adv1Title', 'WHO-GMP Compliant'), desc: t('manufacturing.adv1Desc', 'All contract manufacturing formulations are processed in state-of-the-art WHO-GMP certified facilities.') },
    { title: t('manufacturing.adv2Title', 'Custom Formulations'), desc: t('manufacturing.adv2Desc', 'Capable of manufacturing tablets, capsules, dry syrups, ointments, and injectables under your brand label.') },
    { title: t('manufacturing.adv3Title', 'Rigorous Quality Checks'), desc: t('manufacturing.adv3Desc', 'In-house quality control testing laboratories check raw materials, intermediates, and final batches.') },
    { title: t('manufacturing.adv4Title', 'Optimized Turnaround Time'), desc: t('manufacturing.adv4Desc', 'Efficient production planning and logistical coordination guarantee timely dispatch of final formulations.') }
  ];

  useEffect(() => {
    if (typeof window === 'undefined' || isReducedMotion() || !mfgRootRef.current) return undefined;
    ensureScrollTrigger();
    const mm = gsap.matchMedia();

    mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
      const ctx = gsap.context(() => {
        const trackEl = mfgRootRef.current.querySelector('.np-timeline-track');
        const spineFillEl = mfgRootRef.current.querySelector('.np-timeline-spine-fill');
        if (trackEl && spineFillEl) {
          gsap.fromTo(
            spineFillEl,
            { scaleY: 0 },
            {
              scaleY: 1,
              ease: 'none',
              scrollTrigger: {
                trigger: trackEl,
                start: 'top 78%',
                end: 'bottom 68%',
                scrub: 0.6,
                once: true,
              },
            }
          );
        }
      }, mfgRootRef);

      return () => ctx.revert();
    });

    return () => mm.revert();
  }, []);

  return (
    <div ref={mfgRootRef} className="section animate-fade-in" style={{ backgroundColor: 'var(--bg-main)', paddingTop: '18px', paddingBottom: '44px' }}>
      <ScrollProgressBar />
      <div className="container responsive-split-layout">
        
        {/* Info Column */}
        <div>
          <EnterpriseReveal>
            <span style={{
              backgroundColor: 'var(--bg-surface-alt)', color: 'var(--primary-blue)',
              border: '1px solid var(--border-light)',
              padding: '5px 12px', borderRadius: '6px', fontSize: '0.8rem', fontWeight: '700',
              textTransform: 'uppercase', letterSpacing: '0.05em', display: 'inline-block', marginBottom: '10px'
            }}>
              {t('manufacturing.badge', 'Third-Party & Contract Manufacturing')}
            </span>
            <SplitWordReveal
              as="h1"
              text={t('manufacturing.title', 'Pharmaceutical Manufacturing Services')}
              style={{ fontSize: '2.3rem', marginBottom: '14px' }}
            />
            <p style={{ color: 'var(--text-medium)', fontSize: '1.02rem', lineHeight: '1.6', marginBottom: '20px' }}>
              {t('manufacturing.subtitle', 'Niyansh Pharma facilitates high-quality contract manufacturing and third-party production services for domestic pharmaceutical companies. Leverage our partner network of WHO-GMP certified production units to manufacture your formulations with guaranteed quality standards.')}
            </p>
          </EnterpriseReveal>

          <h2 style={{ fontSize: '1.4rem', marginBottom: '25px' }}>
            {t('manufacturing.advTitle', 'Manufacturing Advantages')}
          </h2>
          <div className="np-timeline-track" style={{ display: 'flex', flexDirection: 'column', gap: '20px', paddingLeft: '36px' }}>
            <div className="np-timeline-spine" aria-hidden="true">
              <div className="np-timeline-spine-fill" />
            </div>
            {highlights.map((item, idx) => (
              <EnterpriseStaggerItem key={idx} index={idx}>
                <div className="card card-hover-pharma" style={{ padding: '20px', display: 'flex', gap: '15px', alignItems: 'flex-start', position: 'relative' }}>
                  <span
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      left: '-29px',
                      top: '24px',
                      width: '12px',
                      height: '12px',
                      borderRadius: '999px',
                      backgroundColor: '#0f766e',
                      border: '2px solid var(--bg-main, #ffffff)',
                      boxShadow: '0 0 0 3px rgba(15, 118, 110, 0.18)'
                    }}
                  />
                  <div style={{ backgroundColor: 'rgba(56, 142, 60, 0.08)', padding: '10px', borderRadius: '8px', color: 'var(--secondary-green)', display: 'flex' }}>
                    <CheckSquare size={18} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '1.1rem', marginBottom: '4px' }}>{item.title}</h3>
                    <p style={{ color: 'var(--text-medium)', fontSize: '0.9rem', lineHeight: '1.5' }}>{item.desc}</p>
                  </div>
                </div>
              </EnterpriseStaggerItem>
            ))}
          </div>

          {/* Direct Production Contact Desk */}
          <div className="card card-hover-pharma" style={{ marginTop: '25px', padding: '22px', display: 'flex', alignItems: 'center', gap: '16px', backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-light)' }}>
            <div style={{ backgroundColor: 'rgba(12, 61, 108, 0.08)', padding: '12px', borderRadius: '12px', color: 'var(--primary-blue)', display: 'flex', flexShrink: 0 }}>
              <Mail size={24} />
            </div>
            <div>
              <div style={{ fontSize: '0.78rem', fontWeight: '800', color: 'var(--text-light)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                {language === 'gu' ? 'સત્તાવાર સંપર્ક ડેસ્ક' : language === 'hi' ? 'आधिकारिक संपर्क डेस्क' : 'Official Contact Desk'}
              </div>
              <div style={{ fontSize: '1.08rem', fontWeight: '700', marginTop: '3px' }}>
                <a href="mailto:production@niyanshpharma.com" style={{ color: 'var(--primary-blue)', textDecoration: 'none' }}>
                  production@niyanshpharma.com
                </a>
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-medium)', marginTop: '3px' }}>
                {language === 'gu' ? 'કોન્ટ્રાક્ટ ઉત્પાદન અને થર્ડ-પાર્ટી ઇન્ક્વાયરી માટે સીધો ઇમેઇલ કરો.' : language === 'hi' ? 'अनुबंध विनिर्माण और थर्ड-पार्टी पूछताछ के लिए सीधे ईमेल करें।' : 'Direct email for contract manufacturing & formulation enquiries.'}
              </div>
            </div>
          </div>

          {/* Operating Hours Card */}
          <div className="card" style={{ marginTop: '16px', padding: '18px 22px', display: 'flex', alignItems: 'flex-start', gap: '14px', backgroundColor: 'rgba(12, 61, 108, 0.03)', border: '1px solid var(--border-light)' }}>
            <div style={{ backgroundColor: 'rgba(12, 61, 108, 0.08)', padding: '10px', borderRadius: '10px', color: 'var(--primary-blue)', display: 'flex', flexShrink: 0 }}>
              <Clock size={20} />
            </div>
            <div style={{ fontSize: '0.86rem', lineHeight: '1.5' }}>
              <div style={{ fontWeight: '700', color: 'var(--text-dark)', marginBottom: '3px' }}>
                {language === 'gu' ? 'કામકાજના કલાકો (સોમ - શનિ)' : language === 'hi' ? 'कार्य समय (सोम - शनि)' : 'Operating Hours (Mon – Sat)'}: <span style={{ color: 'var(--primary-blue)' }}>9:00 AM – 9:00 PM</span>
              </div>
              <div style={{ color: 'var(--text-medium)', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                <span><strong>{language === 'gu' ? 'લંચ બ્રેક' : language === 'hi' ? 'लंच ब्रेक' : 'Lunch Break'}:</strong> 2:00 PM – 4:00 PM</span>
                <span style={{ color: '#b91c1c', fontWeight: '600' }}>• {language === 'gu' ? 'રવિવાર: રજા' : language === 'hi' ? 'रविवार: अवकाश' : 'Sunday: Holiday'}</span>
              </div>
            </div>
          </div>


        </div>

        {/* Form Column */}
        <div className="sticky-form-desktop" style={{ display: 'flex', flexDirection: 'column' }}>
          <div className="card" style={{ padding: '30px' }}>
            <h2 style={{ fontSize: '1.4rem', borderBottom: '1px solid var(--border-light)', paddingBottom: '10px', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Layers size={22} color="var(--primary-blue)" /> {t('manufacturing.formTitle', 'Request Manufacturing Quotation')}
            </h2>

            {isSuccess ? (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '15px', textAlign: 'center', padding: '40px 0' }}>
                <CheckCircle2 size={54} color="var(--secondary-green)" />
                <h3 style={{ color: 'var(--secondary-green)' }}>{t('common.success', 'Enquiry Sent!')}</h3>
                <p style={{ color: 'var(--text-medium)', fontSize: '0.95rem' }}>
                  {t('manufacturing.successNotice', 'Thank you for reaching out. Our manufacturing desk will analyze your formulations and respond within 48 hours.')}
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                {errorMessage && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 14px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '6px', color: '#b91c1c', fontSize: '0.88rem' }} role="alert">
                    <AlertCircle size={16} style={{ flexShrink: 0 }} aria-hidden="true" />
                    <span>{errorMessage}</span>
                  </div>
                )}
                
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: '15px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                    <label htmlFor="mfg-name" style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-medium)' }}>
                      {t('contact.nameLabel', 'Your Name')} <span className="required-star">*</span>
                    </label>
                    <input 
                      id="mfg-name"
                      type="text" 
                      required 
                      placeholder={language === 'gu' ? 'આપનું નામ દાખલ કરો' : language === 'hi' ? 'अपना नाम दर्ज करें' : 'Enter name'}
                      value={name}
                      onChange={(e) => { setName(e.target.value); if (errorMessage) setErrorMessage(''); }}
                      style={{ padding: '10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                    />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                    <label htmlFor="mfg-phone" style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-medium)' }}>
                      {t('contact.phoneLabel', 'Phone Number')} <span className="required-star">*</span>
                    </label>
                    <input 
                      id="mfg-phone"
                      type="tel" 
                      required 
                      maxLength={10}
                      placeholder={language === 'gu' ? '૧૦ આંકડાનો મોબાઈલ નંબર' : language === 'hi' ? '१० अंकों का मोबाइल नंबर' : '10-digit mobile number'}
                      value={phone}
                      onChange={(e) => { setPhone(e.target.value.replace(/\D/g, '').slice(0, 10)); if (errorMessage) setErrorMessage(''); }}
                      style={{ padding: '10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: '15px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                    <label htmlFor="mfg-email" style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-medium)' }}>
                      {t('cart.email', 'Email Address')} <span className="required-star">*</span>
                    </label>
                    <input 
                      id="mfg-email"
                      type="email" 
                      required
                      placeholder="name@company.com"
                      value={email}
                      onChange={(e) => { setEmail(e.target.value.toLowerCase()); if (errorMessage) setErrorMessage(''); }}
                      style={{ padding: '10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                    />
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                    <label htmlFor="mfg-company" style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-medium)' }}>
                      {t('manufacturing.companyLabel', 'Company Name')} <span className="required-star">*</span>
                    </label>
                    <input 
                      id="mfg-company"
                      type="text" 
                      required 
                      placeholder={language === 'gu' ? 'કંપનીનું નામ' : language === 'hi' ? 'कंपनी का नाम' : 'Enter firm name'}
                      value={company}
                      onChange={(e) => { setCompany(e.target.value); if (errorMessage) setErrorMessage(''); }}
                      style={{ padding: '10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: '15px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                    <label htmlFor="mfg-formulations" style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-medium)' }}>
                      {t('manufacturing.formulationsLabel', 'Formulation Type')} <span className="required-star">*</span>
                    </label>
                    <select 
                      id="mfg-formulations"
                      required
                      value={formulations}
                      onChange={(e) => setFormulations(e.target.value)}
                      style={{ padding: '10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem', backgroundColor: 'var(--bg-input, #FFFFFF)', color: 'var(--text-dark, #0F172A)' }}
                    >
                      <option value="">{language === 'gu' ? 'કેટેગરી પસંદ કરો' : language === 'hi' ? 'श्रेणी चुनें' : 'Select Category'}</option>
                      <option value="Tablets">{language === 'gu' ? 'ટેબ્લેટ્સ' : language === 'hi' ? 'गोलियां' : 'Tablets'}</option>
                      <option value="Capsules">{language === 'gu' ? 'કેપ્સ્યુલ્સ' : language === 'hi' ? 'कैप्सूल' : 'Capsules'}</option>
                      <option value="Liquid Orals">{language === 'gu' ? 'સિરપ / સસ્પેન્શન' : language === 'hi' ? 'सिरप / सस्पेंशन' : 'Liquid Orals (Syrups)'}</option>
                      <option value="Injectables">{language === 'gu' ? 'ઇન્જેક્ટેબલ્સ' : language === 'hi' ? 'इंजेक्टेबल्स' : 'Injectables'}</option>
                      <option value="Ointments">{language === 'gu' ? 'મલમ / જેલ' : language === 'hi' ? 'मलहम / जेल' : 'Ointments / Creams / Gels'}</option>
                    </select>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                    <label htmlFor="mfg-batch" style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-medium)' }}>
                      {t('manufacturing.batchSizeLabel', 'Est. Batch Size')} <span className="required-star">*</span>
                    </label>
                    <input 
                      id="mfg-batch"
                      type="text" 
                      required
                      placeholder={language === 'gu' ? 'દા.ત. ૫૦,૦૦૦ ગોળીઓ' : language === 'hi' ? 'उदा. ५०,००० गोलियां' : 'E.g., 50k tablets'}
                      value={batchSize}
                      onChange={(e) => setBatchSize(e.target.value)}
                      style={{ padding: '10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  <label htmlFor="mfg-notes" style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-medium)' }}>
                    {t('manufacturing.notesLabel', 'Formulation details / special notes')}
                  </label>
                  <textarea 
                    id="mfg-notes"
                    rows="3" 
                    placeholder={language === 'gu' ? 'દવાની વિગતો અને પેકિંગની જરૂરિયાત લખો...' : language === 'hi' ? 'दवा का विवरण और पैकिंग की आवश्यकता लिखें...' : 'Enter composition details, packing requirements...'}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    style={{ padding: '10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem', resize: 'vertical' }}
                  />
                </div>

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
                  style={{ width: '100%', height: '45px', gap: '10px', marginTop: '10px' }}
                >
                  <Send size={16} />
                  {isSubmitting ? t('common.loading', 'Sending Request...') : t('manufacturing.submitBtn', 'Submit Manufacturing Enquiry')}
                </button>

                <div style={{ textAlign: 'center', marginTop: '14px', fontSize: '0.82rem', color: 'var(--text-medium)' }}>
                  {language === 'gu' ? 'અથવા સીધો ઇમેઇલ કરો:' : language === 'hi' ? 'या सीधे ईमेल करें:' : 'Or email directly:'}{' '}
                  <a href="mailto:production@niyanshpharma.com" style={{ color: 'var(--primary-blue)', fontWeight: '700' }}>
                    production@niyanshpharma.com
                  </a>
                </div>
              </form>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}

export default Manufacturing;
