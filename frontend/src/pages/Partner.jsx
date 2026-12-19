import React, { useState } from 'react';
import { Send, CheckCircle2, ShieldCheck, Award, Handshake, AlertCircle, Building, User, Briefcase, Mail } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { EnterpriseReveal, EnterpriseStaggerItem, SplitWordReveal, ScrollProgressBar } from '../components/EnterpriseMotion';
import usePageSeo from '../hooks/usePageSeo';
import TurnstileWidget from '../components/TurnstileWidget';
import { sanitizePincode, usePincodeLookup } from '../utils/pincodeLookup';

function Partner() {
  const { t, language } = useLanguage();
  usePageSeo({
    title: 'Become a Wholesale Partner & Chemist | Niyansh Pharma',
    description:
      'Register your medical store or pharmacy with Niyansh Pharma for wholesale PTR rates, B2B credit ledger, and fast dispatch across Gujarat.',
    path: '/partner',
  });
  const [distributorName, setDistributorName] = useState('');
  const [storeName, setStoreName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [designation, setDesignation] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [drugLicense, setDrugLicense] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [address, setAddress] = useState('');
  const [pincode, setPincode] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [message, setMessage] = useState('');

  const {
    status: pinStatus,
    loading: pinLoading,
    resolvedLabel: pinLabel,
    triggerLookup: triggerPinLookup,
    reset: resetPinLookup,
  } = usePincodeLookup((result) => {
    if (result.city) setCity(result.city);
    if (result.state) setStateName(result.state);
  });
  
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
      const formattedAddress = [
        address.trim(),
        city.trim(),
        stateName.trim(),
        pincode.trim() ? `- ${pincode.trim()}` : '',
      ].filter(Boolean).join(', ');
      const fullMessage = `DISTRIBUTOR NAME: ${distributorName.trim().toUpperCase()}\nSTORE/HOSPITAL NAME: ${storeName.trim().toUpperCase()}\nOWNER/CONTACT PERSON: ${ownerName.trim().toUpperCase()}\nDESIGNATION: ${designation.trim().toUpperCase()}\nDRUG LICENSE: ${drugLicense.trim().toUpperCase()}\nGSTIN: ${gstNumber.trim().toUpperCase()}\nPINCODE: ${pincode.trim()}\nCITY: ${city.trim().toUpperCase()}\nSTATE: ${stateName.trim().toUpperCase()}\n\nMESSAGE: ${message.trim().toUpperCase()}`;

      const response = await fetch('/api/enquiries', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          type: 'Partner',
          name: ownerName.trim().toUpperCase(),
          phone: cleanPhone,
          email: email.trim().toLowerCase(),
          address: (formattedAddress || address.trim()).toUpperCase(),
          designation: designation.trim().toUpperCase(),
          message: fullMessage,
          turnstileToken,
        }),
      });

      const data = await response.json();

      if (response.ok) {
        setIsSuccess(true);
        setDistributorName('');
        setStoreName('');
        setOwnerName('');
        setDesignation('');
        setPhone('');
        setEmail('');
        setDrugLicense('');
        setGstNumber('');
        setAddress('');
        setPincode('');
        setCity('');
        setStateName('');
        resetPinLookup();
        setMessage('');
        resetTurnstile();
        setTimeout(() => setIsSuccess(false), 6000);
      } else {
        setErrorMessage(data.message || t('common.error', 'Failed to submit registration request.'));
        resetTurnstile();
      }
    } catch (error) {
      console.error('Error submitting partner form:', error);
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
      <div className="container responsive-split-layout">
        
        {/* Info Column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          <EnterpriseReveal>
            <div>
              <span style={{
                backgroundColor: 'rgba(15, 118, 110, 0.1)', color: 'var(--pharma-teal, #0f766e)',
                border: '1px solid rgba(15, 118, 110, 0.25)',
                padding: '5px 12px', borderRadius: '6px', fontSize: '0.8rem', fontWeight: '700',
                textTransform: 'uppercase', letterSpacing: '0.05em', display: 'inline-block', marginBottom: '10px'
              }}>
                {t('partner.badge', 'Retailer & Healthcare Business Partnership')}
              </span>
              <SplitWordReveal
                as="h1"
                text={t('partner.title', 'Business With Niyansh Pharma')}
                style={{ fontSize: '2.3rem', marginBottom: '14px', lineHeight: '1.2' }}
              />
              <p style={{ color: 'var(--text-medium)', fontSize: '1.02rem', lineHeight: '1.6' }}>
                {t('partner.subtitle', 'Are you a distributor, medical store owner, hospital procurement manager, or healthcare provider? Do business with Niyansh Pharma to secure reliable, bulk supplies of genuine WHO-GMP certified medicines and surgical formulations at highly competitive wholesale trade rates.')}
              </p>
            </div>
          </EnterpriseReveal>

          <EnterpriseStaggerItem index={0}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            <div style={{ display: 'flex', gap: '15px', alignItems: 'flex-start' }}>
              <div style={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-light)', padding: '10px', borderRadius: '8px', color: 'var(--pharma-teal, #0f766e)', display: 'flex' }}>
                <Award size={20} />
              </div>
              <div>
                <h3 style={{ fontSize: '1.1rem', marginBottom: '4px' }}>
                  {t('partner.adv1Title', 'Competitive Wholesale Margins')}
                </h3>
                <p style={{ color: 'var(--text-medium)', fontSize: '0.9rem' }}>
                  {t('partner.adv1Desc', 'Access transparent PTR wholesale pricing and profitable trade schemes on fast-moving healthcare formulations.')}
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '15px', alignItems: 'flex-start' }}>
              <div style={{ backgroundColor: 'var(--bg-surface)', border: '1px solid var(--border-light)', padding: '10px', borderRadius: '8px', color: 'var(--pharma-teal, #0f766e)', display: 'flex' }}>
                <ShieldCheck size={20} />
              </div>
              <div>
                <h3 style={{ fontSize: '1.1rem', marginBottom: '4px' }}>
                  {t('partner.adv2Title', 'Priority Cold-Chain Dispatch')}
                </h3>
                <p style={{ color: 'var(--text-medium)', fontSize: '0.9rem' }}>
                  {t('partner.adv2Desc', 'Dedicated delivery channels guaranteeing same-day or next-day order dispatch across Gujarat.')}
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '15px', alignItems: 'flex-start' }}>
              <div style={{ backgroundColor: '#ffffff', padding: '10px', borderRadius: '50%', color: 'var(--secondary-green)', display: 'flex', boxShadow: 'var(--card-shadow)' }}>
                <Handshake size={20} />
              </div>
              <div>
                <h3 style={{ fontSize: '1.1rem', marginBottom: '4px' }}>
                  {t('partner.adv4Title', 'Dedicated Account Support')}
                </h3>
                <p style={{ color: 'var(--text-medium)', fontSize: '0.9rem' }}>
                  {t('partner.adv4Desc', 'Direct assistance from a dedicated pharmaceutical trade representative for your supply needs.')}
                </p>
              </div>
            </div>
          </div>
          </EnterpriseStaggerItem>

          {/* Direct Business Partnership Desk */}
          <div className="card card-hover-pharma" style={{ marginTop: '25px', padding: '22px', display: 'flex', alignItems: 'center', gap: '16px', backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-light)' }}>
            <div style={{ backgroundColor: 'rgba(12, 61, 108, 0.08)', padding: '12px', borderRadius: '12px', color: 'var(--primary-blue)', display: 'flex', flexShrink: 0 }}>
              <Mail size={24} />
            </div>
            <div>
              <div style={{ fontSize: '0.78rem', fontWeight: '800', color: 'var(--text-light)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                {language === 'gu' ? 'બિઝનેસ જોડાણ ડેસ્ક' : language === 'hi' ? 'बिजनेस साझेदारी डेस्क' : 'Business Partnership Desk'}
              </div>
              <div style={{ fontSize: '1.08rem', fontWeight: '700', marginTop: '3px' }}>
                <a href="mailto:marketing@niyanshpharma.com" style={{ color: 'var(--primary-blue)', textDecoration: 'none' }}>
                  marketing@niyanshpharma.com
                </a>
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-medium)', marginTop: '3px' }}>
                {language === 'gu' ? 'સંસ્થાકીય સપ્લાય, વિતરણ ભાગીદારી અને હોસ્પિટલ જોડાણ માટે.' : language === 'hi' ? 'संस्थागत आपूर्ति, वितरण साझेदारी और अस्पताल सहयोग के लिए।' : 'For institutional supply, distribution partnerships & hospital tenders.'}
              </div>
            </div>
          </div>


        </div>

        {/* Form Column */}
        <div className="card sticky-form-desktop" style={{ padding: '30px' }}>
          <h2 style={{ fontSize: '1.4rem', borderBottom: '1px solid var(--border-light)', paddingBottom: '10px', marginBottom: '20px', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Handshake size={22} color="var(--primary-blue)" /> {t('partner.formTitle', 'Chemist & Institutional Registration')}
          </h2>

          {isSuccess ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '15px', textAlign: 'center', padding: '40px 0' }}>
              <CheckCircle2 size={54} color="var(--secondary-green)" />
              <h3 style={{ color: 'var(--secondary-green)' }}>{t('common.success', 'Application Received!')}</h3>
              <p style={{ color: 'var(--text-medium)', fontSize: '0.95rem' }}>
                {t('partner.successNotice', 'Your partnership request has been received. Our trade desk will verify your details and connect with you shortly.')}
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
              
              {/* Row 1: Distributor Name & Medical Store / Hospital Name */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: '15px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  <label htmlFor="partner-distributor" style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-medium)' }}>
                    {t('partner.storeTypeDistributor', 'Sub-Stockist / Distributor')} <span className="required-star">*</span>
                  </label>
                  <input 
                    id="partner-distributor"
                    type="text" 
                    required 
                    placeholder={language === 'gu' ? 'દા.ત. સૌરાષ્ટ્ર ફાર્મા એજન્સી' : language === 'hi' ? 'उदा. सौराष्ट्र फार्मा एजेंसी' : 'E.g., Saurashtra Pharma Agency'}
                    value={distributorName}
                    onChange={(e) => setDistributorName(e.target.value)}
                    style={{ padding: '10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                  />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  <label htmlFor="partner-store" style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-medium)' }}>
                    {t('partner.storeNameLabel', 'Medical Store / Pharmacy Name')} <span className="required-star">*</span>
                  </label>
                  <input 
                    id="partner-store"
                    type="text" 
                    required 
                    placeholder={language === 'gu' ? 'દા.ત. કેર ફાર્મસી / એપેક્સ હોસ્પિટલ' : language === 'hi' ? 'उदा. केयर फार्मेसी / एपेक्स अस्पताल' : 'E.g., Care Pharmacy / Apex Hospital'}
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    style={{ padding: '10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                  />
                </div>
              </div>

              {/* Row 2: Owner / Contact Person & Designation */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: '15px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  <label htmlFor="partner-owner" style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-medium)' }}>
                    {t('partner.ownerLabel', 'Owner / Contact Person Name')} <span className="required-star">*</span>
                  </label>
                  <input 
                    id="partner-owner"
                    type="text" 
                    required 
                    placeholder={language === 'gu' ? 'પૂરું નામ લખો' : language === 'hi' ? 'पूरा नाम लिखें' : 'Enter full name'}
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    style={{ padding: '10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                  />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  <label htmlFor="partner-designation" style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-medium)' }}>
                    {t('supplier.designationLabel', 'Designation')} <span className="required-star">*</span>
                  </label>
                  <input 
                    id="partner-designation"
                    type="text" 
                    required 
                    placeholder={language === 'gu' ? 'માલિક, પરચેઝ મેનેજર' : language === 'hi' ? 'मालिक, खरीद प्रबंधक' : 'E.g., Proprietor, Purchase Manager'}
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    style={{ padding: '10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                  />
                </div>
              </div>

              {/* Row 3: Mobile Number & Email Address */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: '15px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  <label htmlFor="partner-phone" style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-medium)' }}>
                    {t('partner.phoneLabel', '10-Digit Mobile Number')} <span className="required-star">*</span>
                  </label>
                  <input 
                    id="partner-phone"
                    type="tel" 
                    required 
                    maxLength={10}
                    placeholder={language === 'gu' ? '૧૦ આંકડાનો મોબાઈલ નંબર' : language === 'hi' ? '१० अंकों का मोबाइल नंबर' : '10-digit mobile number'}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    style={{ padding: '10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                  />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  <label htmlFor="partner-email" style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-medium)' }}>
                    {t('partner.emailLabel', 'Email Address')}
                  </label>
                  <input 
                    id="partner-email"
                    type="email" 
                    placeholder="store@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value.toLowerCase())}
                    style={{ padding: '10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                  />
                </div>
              </div>

              {/* Row 4: Drug License Number & GSTIN */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: '15px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  <label htmlFor="partner-license" style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-medium)' }}>
                    {t('partner.drugLicenseLabel', 'Drug License Number (20B / 21B)')} <span className="required-star">*</span>
                  </label>
                  <input 
                    id="partner-license"
                    type="text" 
                    required 
                    placeholder="GJ-RAJ-XXXXXX"
                    value={drugLicense}
                    onChange={(e) => setDrugLicense(e.target.value)}
                    style={{ padding: '10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                  />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  <label htmlFor="partner-gst" style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-medium)' }}>
                    {t('partner.gstLabel', 'GSTIN Number')}
                  </label>
                  <input 
                    id="partner-gst"
                    type="text" 
                    placeholder="24XXXXXXXXXXXXX"
                    value={gstNumber}
                    onChange={(e) => setGstNumber(e.target.value)}
                    style={{ padding: '10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                  />
                </div>
              </div>

              {/* Row 5: Shop / Entity Address */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                <label htmlFor="partner-address" style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-medium)' }}>
                  {t('partner.addressLabel', 'Complete Shop / Hospital Address')} <span className="required-star">*</span>
                </label>
                <input 
                  id="partner-address"
                  type="text" 
                  required 
                  placeholder={language === 'gu' ? 'સરનામું, શહેર, પીનકોડ (દા.ત. રાજકોટ - ૩૬૦૦૦૫)' : language === 'hi' ? 'पता, शहर, पिनकोड (उदा. राजकोट - ३६०००५)' : 'Address, City, Pincode (e.g. Rajkot - 360005)'}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  style={{ padding: '10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                />
              </div>

              {/* Row 5b: Pincode Auto-fill -> City & State */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '12px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  <label htmlFor="partner-pincode" style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-medium)' }}>
                    Pincode
                  </label>
                  <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                    <input
                      id="partner-pincode"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="e.g. 360001"
                      value={pincode}
                      onChange={(e) => {
                        const clean = sanitizePincode(e.target.value);
                        setPincode(clean);
                        void triggerPinLookup(clean);
                      }}
                      style={{ width: '100%', padding: '10px', paddingRight: pinLoading ? '34px' : '10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                    />
                    {pinLoading && (
                      <span
                        aria-label="Looking up pincode"
                        style={{
                          position: 'absolute',
                          right: '10px',
                          width: '15px',
                          height: '15px',
                          border: '2px solid #cbd5e1',
                          borderTopColor: '#0f766e',
                          borderRadius: '50%',
                          animation: 'spin 0.7s linear infinite',
                        }}
                      />
                    )}
                  </div>
                  {pinStatus === 'success' && pinLabel && (
                    <span style={{ fontSize: '0.76rem', color: '#0f766e', fontWeight: '600' }}>
                      ✓ {pinLabel}
                    </span>
                  )}
                  {pinStatus === 'not_found' && (
                    <span style={{ fontSize: '0.76rem', color: '#64748b' }}>
                      Pincode not found — please enter City &amp; State manually.
                    </span>
                  )}
                  {pinStatus === 'error' && (
                    <span style={{ fontSize: '0.76rem', color: '#64748b' }}>
                      Could not look up pincode — enter City &amp; State manually.
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  <label htmlFor="partner-city" style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-medium)' }}>
                    City / District
                  </label>
                  <input
                    id="partner-city"
                    type="text"
                    placeholder="City / District"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    style={{ padding: '10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                  />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                  <label htmlFor="partner-state" style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-medium)' }}>
                    State
                  </label>
                  <input
                    id="partner-state"
                    type="text"
                    placeholder="State"
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    style={{ padding: '10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.9rem' }}
                  />
                </div>
              </div>

              {/* Row 6: Message / Query Details */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                <label htmlFor="partner-msg" style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-medium)' }}>
                  {t('partner.messageLabel', 'Formulation Requirements / Message')}
                </label>
                <textarea 
                  id="partner-msg"
                  rows="3" 
                  placeholder={language === 'gu' ? 'જરૂરી બ્રાન્ડ્સ કે દવાઓની યાદી અહીં લખો...' : language === 'hi' ? 'आवश्यक ब्रांड्स या दवाओं की सूची यहाँ लिखें...' : 'List specific brands or medicine categories you are interested in...'}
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
                {isSubmitting ? t('partner.submittingBtn', 'Submitting...') : t('partner.submitBtn', 'Submit Business Registration')}
              </button>

              <div style={{ textAlign: 'center', marginTop: '14px', fontSize: '0.82rem', color: 'var(--text-medium)' }}>
                {language === 'gu' ? 'અથવા સીધો ઇમેઇલ કરો:' : language === 'hi' ? 'या सीधे ईमेल करें:' : 'Or email directly:'}{' '}
                <a href="mailto:marketing@niyanshpharma.com" style={{ color: 'var(--primary-blue)', fontWeight: '700' }}>
                  marketing@niyanshpharma.com
                </a>
              </div>
            </form>
          )}
        </div>

      </div>
    </div>
  );
}

export default Partner;
