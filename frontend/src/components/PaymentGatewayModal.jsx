import React, { useState, useEffect, useRef } from 'react';
import QRCode from 'qrcode';
import {
  X,
  ShieldCheck,
  Lock,
  CreditCard,
  Building2,
  QrCode,
  FileText,
  Copy,
  Check,
  ExternalLink,
  Share2,
  Printer,
  AlertCircle,
  Clock,
  CheckCircle2,
  Landmark,
  BadgeCheck,
  Upload,
  Image as ImageIcon,
  RefreshCw,
  Trash2,
  Info
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

// Client-side image compression before calling /api/users/upload-doc (500 KB strict limit)
async function compressImageIfNeeded(file, maxBytes = 420 * 1024) {
  if (!file || !file.type.startsWith('image/') || file.size <= maxBytes) {
    return file;
  }

  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const maxDim = 1400;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objectUrl);
            if (blob && blob.size > 0) {
              const compressed = new File([blob], file.name.replace(/\.[^.]+$/, '.jpg'), {
                type: 'image/jpeg',
                lastModified: Date.now()
              });
              resolve(compressed.size < file.size ? compressed : file);
            } else {
              resolve(file);
            }
          },
          'image/jpeg',
          0.78
        );
      } catch (_) {
        URL.revokeObjectURL(objectUrl);
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });
}

// Reusable proof uploader (used across UPI Screenshot and NEFT Receipt)
function ProofUploadBox({ proofUrl, proofName, onUploadSuccess, onClear, label, hint, uploading, setUploading, onError }) {
  const inputRef = useRef(null);

  const handleFilePick = async (e) => {
    const rawFile = e.target.files?.[0];
    if (!rawFile) return;

    setUploading(true);
    onError('');
    try {
      const processedFile = await compressImageIfNeeded(rawFile);
      if (processedFile.size > 500 * 1024) {
        onError('Proof image/PDF must be under 500 KB after compression. Please select a clearer smaller photo.');
        return;
      }

      const formData = new FormData();
      formData.append('file', processedFile);
      const res = await fetch('/api/users/upload-doc', {
        method: 'POST',
        body: formData
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.success && data?.url) {
        onUploadSuccess(data.url, rawFile.name);
      } else {
        onError(data?.message || 'Could not upload payment proof photo.');
      }
    } catch (_) {
      onError('Network error while uploading payment proof.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
      <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155', display: 'flex', alignItems: 'center', gap: '5px' }}>
        <ImageIcon size={14} color="#0c3d6c" />
        <span>{label}</span>
      </label>

      <input
        ref={inputRef}
        type="file"
        accept="image/*,.pdf"
        onChange={handleFilePick}
        style={{ display: 'none' }}
      />

      {!proofUrl ? (
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            padding: '10px 12px',
            borderRadius: '8px',
            border: '1.5px dashed #94a3b8',
            backgroundColor: '#f8fafc',
            color: '#0c3d6c',
            fontSize: '0.8rem',
            fontWeight: 700,
            cursor: uploading ? 'wait' : 'pointer'
          }}
        >
          {uploading ? <RefreshCw size={15} className="animate-spin" /> : <Upload size={15} />}
          <span>{uploading ? 'Uploading Proof...' : hint}</span>
        </button>
      ) : (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            padding: '8px 10px',
            borderRadius: '8px',
            border: '1px solid #86efac',
            backgroundColor: '#f0fdf4'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
            {proofUrl.startsWith('data:image') || /\.(jpg|jpeg|png|webp)$/i.test(proofUrl) ? (
              <img
                src={proofUrl}
                alt="Payment Proof"
                style={{ width: '38px', height: '38px', objectFit: 'cover', borderRadius: '6px', border: '1px solid #cbd5e1', flexShrink: 0 }}
              />
            ) : (
              <FileText size={24} color="#15803d" style={{ flexShrink: 0 }} />
            )}
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#166534', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {proofName || 'Payment Proof Attached'}
              </div>
              <div style={{ fontSize: '0.7rem', color: '#15803d' }}>Ready to submit to Accounts Desk</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClear}
            style={{
              background: '#ffffff',
              border: '1px solid #fecaca',
              color: '#dc2626',
              borderRadius: '6px',
              padding: '5px 8px',
              fontSize: '0.72rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              flexShrink: 0
            }}
          >
            <Trash2 size={12} /> Remove
          </button>
        </div>
      )}
    </div>
  );
}

export default function PaymentGatewayModal({
  isOpen,
  onClose,
  retailerInfo = {},
  dueAmount = 0,
  invoiceNumber = '',
  checkoutMode = false,
  onPaymentSuccess
}) {
  const { t, formatCurrency } = useLanguage();
  const { token } = useAuth();

  // Amount selection state
  const initialDue = Math.max(0, Number(dueAmount) || 0);
  const [payAmountType, setPayAmountType] = useState('full');
  const [customAmount, setCustomAmount] = useState(initialDue.toString());
  const [amountToPay, setAmountToPay] = useState(initialDue);

  // Payment method tab: 'upi' | 'neft' | 'card'
  const [activeTab, setActiveTab] = useState('upi');

  // 1. Direct UPI QR + UTR state
  const [upiUtrNumber, setUpiUtrNumber] = useState('');
  const [copiedUpi, setCopiedUpi] = useState(false);

  // 2. NEFT / RTGS state
  const todayStr = new Date().toISOString().split('T')[0];
  const [copiedAccount, setCopiedAccount] = useState(false);
  const [copiedIfsc, setCopiedIfsc] = useState(false);
  const [neftUtrNumber, setNeftUtrNumber] = useState('');
  const [neftTransferDate, setNeftTransferDate] = useState(todayStr);
  const [neftBankName, setNeftBankName] = useState('');

  // Shared proof upload state
  const [proofUrl, setProofUrl] = useState('');
  const [proofName, setProofName] = useState('');
  const [isUploadingProof, setIsUploadingProof] = useState(false);

  // Stage state: 'input' | 'processing' | 'success' | 'error'
  const [gatewayStage, setGatewayStage] = useState('input');
  const [processingMessage, setProcessingMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [completedReceipt, setCompletedReceipt] = useState(null);

  // Dynamic Payment & Bank Account Settings from Admin
  const [paymentSettings, setPaymentSettings] = useState({
    merchantUpiId: '9909923130@kotak',
    accountNumber: '924020012345678',
    ifscCode: 'UTIB0000123',
    accountName: 'NIYANSH PHARMA',
    bankName: 'Kotak Mahindra Bank (UPI) / Wholesale Account',
    paymentNotes: ''
  });

  useEffect(() => {
    fetch('/api/settings/payment')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.payment) {
          setPaymentSettings((prev) => ({ ...prev, ...data.payment }));
        }
      })
      .catch(() => {});
  }, []);

  // Reset modal cleanly when opened
  useEffect(() => {
    if (isOpen) {
      const amt = Math.max(0, Number(dueAmount) || 0);
      setPayAmountType('full');
      setCustomAmount(amt.toString());
      setAmountToPay(amt);
      setActiveTab('upi');
      setGatewayStage('input');
      setErrorMessage('');
      setCompletedReceipt(null);
      setUpiUtrNumber('');
      setNeftUtrNumber('');
      setNeftTransferDate(new Date().toISOString().split('T')[0]);
      setNeftBankName('');
      setProofUrl('');
      setProofName('');
    }
  }, [isOpen, dueAmount]);

  useEffect(() => {
    if (payAmountType === 'full') {
      setAmountToPay(initialDue);
    } else {
      const parsed = parseFloat(customAmount);
      setAmountToPay(isNaN(parsed) || parsed < 0 ? 0 : parsed);
    }
  }, [payAmountType, customAmount, initialDue]);

  useBodyScrollLock(isOpen);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && gatewayStage !== 'processing') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, gatewayStage, onClose]);

  // UPI QR & Deep Link
  const merchantUpiId = paymentSettings.merchantUpiId || '9909923130@kotak';
  const merchantName = paymentSettings.accountName || 'NIYANSH PHARMA';
  const numericPayAmount = Number(amountToPay) || 0;
  const safePayAmount = numericPayAmount > 0 ? numericPayAmount.toFixed(2) : '';
  const upiTransactionNote = invoiceNumber
    ? `Inv ${invoiceNumber}`
    : `Niyansh Pharma ${retailerInfo.shopName || 'Order'}`.trim().slice(0, 50);
  const upiDeepLink = `upi://pay?pa=${encodeURIComponent(merchantUpiId)}&pn=${encodeURIComponent(merchantName)}${safePayAmount ? `&am=${safePayAmount}` : ''}&cu=INR&tn=${encodeURIComponent(upiTransactionNote)}`;
  const qrCodeUrl = `https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(upiDeepLink)}&margin=6`;
  const [localQrDataUrl, setLocalQrDataUrl] = useState('');
  const [qrSecondsLeft, setQrSecondsLeft] = useState(600);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(upiDeepLink, {
      width: 260,
      margin: 2,
      errorCorrectionLevel: 'H',
      color: { dark: '#000000', light: '#ffffff' }
    })
      .then((url) => {
        if (active) setLocalQrDataUrl(url);
      })
      .catch(() => {
        if (active) setLocalQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [upiDeepLink]);

  useEffect(() => {
    if (!isOpen || activeTab !== 'upi' || gatewayStage !== 'input') return;
    setQrSecondsLeft(600);
    const timer = setInterval(() => {
      setQrSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [isOpen, activeTab, gatewayStage, amountToPay]);

  const formatQrTimer = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  const copyToClipboard = (text, type) => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(text);
    }
    if (type === 'upi') {
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2500);
    } else if (type === 'account') {
      setCopiedAccount(true);
      setTimeout(() => setCopiedAccount(false), 2500);
    } else if (type === 'ifsc') {
      setCopiedIfsc(true);
      setTimeout(() => setCopiedIfsc(false), 2500);
    }
  };

  const formatINR = (val) => {
    if (formatCurrency) return formatCurrency(val);
    const num = Number(val) || 0;
    return '₹' + num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  // Validate and submit payment proof to backend (NO fake auto-clearing!)
  const handleSubmitPaymentSubmission = async (e) => {
    if (e) e.preventDefault();
    if (isUploadingProof) {
      setErrorMessage('Please wait for proof image upload to complete.');
      return;
    }
    if (amountToPay <= 0) {
      setErrorMessage(t('common.error', 'Please enter a valid amount greater than ₹0'));
      return;
    }

    let methodName = 'UPI';
    let cleanRef = '';
    let extraMeta = {
      bankName: '',
      ifscCode: '',
      chequeDate: null,
      isPdc: false,
      proofUrl: proofUrl || '',
      notes: ''
    };

    if (activeTab === 'upi') {
      cleanRef = upiUtrNumber.trim().toUpperCase();
      if (cleanRef.length < 8) {
        setErrorMessage('Please enter the 12-digit UPI Transaction ID / UTR from GPay, PhonePe, or Paytm after scanning QR.');
        return;
      }
      methodName = 'UPI';
      extraMeta.notes = invoiceNumber
        ? `Direct UPI QR UTR submitted for Invoice ${invoiceNumber}`
        : `Direct UPI QR payment submitted (${merchantUpiId})`;
    } else if (activeTab === 'neft') {
      cleanRef = neftUtrNumber.trim().toUpperCase();
      if (cleanRef.length < 6) {
        setErrorMessage('Please enter a valid NEFT / RTGS / IMPS UTR Reference Number (min 6 chars).');
        return;
      }
      methodName = 'NEFT';
      extraMeta = {
        bankName: neftBankName.trim(),
        ifscCode: '',
        chequeDate: neftTransferDate || todayStr,
        isPdc: false,
        proofUrl: proofUrl || '',
        notes: [
          `Bank Transfer dated ${neftTransferDate || todayStr}`,
          neftBankName.trim(),
          invoiceNumber ? `Against ${invoiceNumber}` : ''
        ]
          .filter(Boolean)
          .join(' • ')
      };
    } else {
      return;
    }

    setErrorMessage('');
    setGatewayStage('processing');
    setProcessingMessage('Submitting payment UTR & proof to Niyansh Pharma Accounts Desk...');

    const paymentId = `PMT-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
    const targetMobile = (retailerInfo.retailerMobile || '').toString().replace(/\D/g, '').slice(-10) || '9825012345';
    const expectedStatus = 'Pending Verification';

    if (checkoutMode) {
      const checkoutReceipt = {
        paymentId,
        amount: amountToPay,
        method: methodName,
        status: expectedStatus,
        transactionRef: cleanRef,
        bankName: extraMeta.bankName,
        ifscCode: extraMeta.ifscCode,
        chequeDate: extraMeta.chequeDate,
        isPdc: extraMeta.isPdc,
        proofUrl: extraMeta.proofUrl,
        date: new Date().toISOString(),
        remainingBalance: initialDue,
        shopName: retailerInfo.shopName || 'Retailer Account',
        retailerMobile: targetMobile,
        gstin: retailerInfo.gstin || '',
        invoiceNumber: invoiceNumber || 'ORDER-CHECKOUT'
      };
      setCompletedReceipt(checkoutReceipt);
      setGatewayStage('success');
      if (onPaymentSuccess) {
        onPaymentSuccess(checkoutReceipt, null);
      }
      return;
    }

    const paymentPayload = {
      retailerMobile: targetMobile,
      amount: amountToPay,
      method: methodName,
      transactionRef: cleanRef,
      bankName: extraMeta.bankName,
      ifscCode: extraMeta.ifscCode,
      chequeDate: extraMeta.chequeDate,
      isPdc: extraMeta.isPdc,
      invoiceNumber: invoiceNumber || '',
      proofUrl: extraMeta.proofUrl,
      notes: extraMeta.notes,
      paymentId,
      date: new Date().toISOString()
    };

    try {
      const response = await fetch('/api/ledger/payment', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify(paymentPayload)
      });

      const data = await response.json().catch(() => ({}));

      if (response.ok && data.success) {
        const receiptData = {
          paymentId: data.receipt?.paymentId || paymentId,
          amount: data.receipt?.amount || amountToPay,
          method: data.receipt?.method || methodName,
          status: data.receipt?.status || expectedStatus,
          transactionRef: data.receipt?.transactionRef || cleanRef,
          bankName: data.receipt?.bankName || extraMeta.bankName,
          chequeDate: data.receipt?.chequeDate || extraMeta.chequeDate,
          isPdc: Boolean(data.receipt?.isPdc ?? extraMeta.isPdc),
          proofUrl: data.receipt?.proofUrl || extraMeta.proofUrl,
          date: data.receipt?.date || new Date().toISOString(),
          remainingBalance:
            data.receipt?.remainingBalance !== undefined
              ? data.receipt.remainingBalance
              : initialDue,
          pendingClearanceAmount: data.receipt?.pendingClearanceAmount || amountToPay,
          shopName: data.receipt?.shopName || retailerInfo.shopName || 'Retailer Account',
          retailerMobile: targetMobile,
          gstin: retailerInfo.gstin || '',
          invoiceNumber: invoiceNumber || ''
        };

        setCompletedReceipt(receiptData);
        setGatewayStage('success');
        if (onPaymentSuccess) {
          onPaymentSuccess(receiptData, data.ledger);
        }
      } else {
        setErrorMessage(data?.message || 'Unable to submit payment details. Please verify inputs and try again.');
        setGatewayStage('error');
      }
    } catch (err) {
      setErrorMessage('Network error submitting payment to server. Please check connection and retry.');
      setGatewayStage('error');
    }
  };

  // WhatsApp share submission / receipt
  const shareReceiptWhatsApp = () => {
    if (!completedReceipt) return;
    const isCleared = completedReceipt.status === 'Cleared';
    const statusText = isCleared
      ? '✅ Payment Cleared & Reconciled'
      : '⏳ SUBMITTED — PENDING BANK VERIFICATION';

    const bankLine = completedReceipt.bankName ? `*Bank:* ${completedReceipt.bankName}\n` : '';

    const msg = `🧾 *NIYANSH PHARMA - PAYMENT SUBMISSION*
━━━━━━━━━━━━━━━━━━━━
*Submission ID:* ${completedReceipt.paymentId}
*Amount:* ${formatINR(completedReceipt.amount)}
*Payment Mode:* ${completedReceipt.method}
*UTR / Ref No.:* ${completedReceipt.transactionRef}
${bankLine}*Submitted On:* ${new Date(completedReceipt.date).toLocaleString('en-IN')}

*Retailer:* ${completedReceipt.shopName} (${completedReceipt.retailerMobile})
${completedReceipt.invoiceNumber ? `*Against Invoice:* ${completedReceipt.invoiceNumber}\n` : ''}*Current Outstanding:* ${formatINR(completedReceipt.remainingBalance)}

*Status:* ${statusText}
━━━━━━━━━━━━━━━━━━━━
_Niyansh Pharma Wholesale & Distribution_
_Accounts Support: +91 99099 23130_`;

    const url = `https://api.whatsapp.com/send?phone=919909923130&text=${encodeURIComponent(msg)}`;
    window.open(url, '_blank');
  };

  if (!isOpen) return null;

  const isClearedStatus = completedReceipt?.status === 'Cleared';

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && gatewayStage !== 'processing') {
          onClose();
        }
      }}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100vw',
        height: '100vh',
        backgroundColor: 'rgba(15, 23, 42, 0.75)',
        backdropFilter: 'blur(8px)',
        zIndex: 1200,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '12px',
        overflowY: 'auto',
        boxSizing: 'border-box'
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('payment.title', 'Wholesale Payment Desk')}
        className="card animate-fade-in"
        style={{
          width: '100%',
          maxWidth: '690px',
          maxHeight: '94vh',
          backgroundColor: 'var(--bg-card)',
          borderRadius: '16px',
          padding: 0,
          boxShadow: 'var(--card-shadow)',
          border: '1px solid var(--border-light)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          position: 'relative'
        }}
      >
        {/* Gateway Header */}
        <div
          style={{
            background: 'linear-gradient(135deg, #0c3d6c 0%, #1e5288 100%)',
            color: '#ffffff',
            padding: '15px 20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid rgba(255, 255, 255, 0.1)',
            gap: '10px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1 }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                backgroundColor: 'rgba(255, 255, 255, 0.15)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              <ShieldCheck size={24} color="#4ade80" />
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <h3 style={{ margin: 0, color: '#ffffff', fontSize: '1.05rem', fontWeight: 800 }}>
                  {t('payment.b2bTitle', 'Niyansh Pharma B2B Payments')}
                </h3>
                <span
                  style={{
                    fontSize: '0.68rem',
                    backgroundColor: 'rgba(74, 222, 128, 0.2)',
                    color: '#86efac',
                    padding: '2px 7px',
                    borderRadius: '10px',
                    fontWeight: 700,
                    border: '1px solid rgba(74, 222, 128, 0.3)',
                    whiteSpace: 'nowrap'
                  }}
                >
                  Zero-Fake-Pay Verified
                </span>
              </div>
              <p style={{ margin: '2px 0 0', fontSize: '0.8rem', color: '#cbd5e1', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {retailerInfo.shopName ? `${retailerInfo.shopName} • ` : ''}
                {checkoutMode
                  ? 'Wholesale Order Payment Submission'
                  : invoiceNumber
                  ? `Paying Invoice ${invoiceNumber}`
                  : 'Wholesale Ledger Settlement'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '50%',
              backgroundColor: 'rgba(255, 255, 255, 0.12)',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: 'none',
              cursor: 'pointer',
              flexShrink: 0
            }}
            aria-label={t('common.close', 'Close')}
          >
            <X size={20} />
          </button>
        </div>

        {/* Amount Selection Strip */}
        {gatewayStage === 'input' && (
          <div
            style={{
              backgroundColor: 'var(--bg-surface-alt)',
              borderBottom: '1px solid var(--border-light)',
              padding: '12px 18px',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px'
            }}
          >
            <div>
              <div style={{ fontSize: '0.73rem', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-light)', fontWeight: 700 }}>
                {t('payment.payableAmount', 'Payable Amount')}
              </div>
              <div style={{ fontSize: '1.4rem', fontWeight: 900, color: 'var(--primary-blue)' }} className="tabular-nums">
                {formatINR(amountToPay)}
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setPayAmountType('full')}
                style={{
                  padding: '6px 12px',
                  borderRadius: '20px',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  border: payAmountType === 'full' ? '2px solid var(--primary-blue)' : '1px solid var(--border-light)',
                  backgroundColor: payAmountType === 'full' ? 'var(--primary-blue)' : 'var(--bg-card)',
                  color: payAmountType === 'full' ? '#ffffff' : 'var(--text-medium)',
                  minHeight: '34px'
                }}
              >
                Full Due ({formatINR(initialDue)})
              </button>

              {!checkoutMode && (
                <button
                  type="button"
                  onClick={() => setPayAmountType('custom')}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '20px',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    border: payAmountType === 'custom' ? '2px solid var(--primary-blue)' : '1px solid var(--border-light)',
                    backgroundColor: payAmountType === 'custom' ? 'var(--primary-blue)' : 'var(--bg-card)',
                    color: payAmountType === 'custom' ? '#ffffff' : 'var(--text-medium)',
                    minHeight: '34px'
                  }}
                >
                  Custom / Partial
                </button>
              )}
            </div>

            {payAmountType === 'custom' && (
              <div style={{ width: '100%', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <div style={{ position: 'relative', flex: 1, minWidth: '160px' }}>
                  <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', fontWeight: 700, color: '#64748b' }}>
                    ₹
                  </span>
                  <input
                    type="number"
                    min="1"
                    max="10000000"
                    step="0.01"
                    inputMode="decimal"
                    value={customAmount}
                    onChange={(e) => setCustomAmount(e.target.value)}
                    placeholder="Enter payment amount"
                    style={{
                      width: '100%',
                      padding: '8px 12px 8px 28px',
                      borderRadius: '8px',
                      border: '1px solid #0c3d6c',
                      fontSize: '0.95rem',
                      fontWeight: 700,
                      color: '#0c3d6c',
                      backgroundColor: '#ffffff',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {[5000, 10000, 25000, 50000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setCustomAmount(preset.toString())}
                      style={{
                        padding: '6px 10px',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        backgroundColor: '#e2e8f0',
                        color: '#334155',
                        borderRadius: '6px',
                        border: 'none',
                        cursor: 'pointer'
                      }}
                    >
                      ₹{(preset / 1000)}k
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Modal Body */}
        <div style={{ padding: '16px', overflowY: 'auto', flex: 1 }}>
          {gatewayStage === 'input' && (
            <div>
              {/* 3 Clean B2B Payment Tabs */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 118px), 1fr))',
                  gap: '6px',
                  marginBottom: '16px',
                  backgroundColor: '#f1f5f9',
                  padding: '4px',
                  borderRadius: '12px'
                }}
              >
                {[
                  { id: 'upi', icon: QrCode, label: '⚡ UPI / QR' },
                  { id: 'neft', icon: Landmark, label: '🏛️ NEFT / RTGS' },
                  { id: 'card', icon: CreditCard, label: '💳 Card / NetBank' }
                ].map((tab) => {
                  const IconComp = tab.icon;
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(tab.id);
                        setErrorMessage('');
                      }}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '4px',
                        padding: '8px 4px',
                        borderRadius: '8px',
                        border: 'none',
                        fontWeight: 800,
                        fontSize: '0.78rem',
                        cursor: 'pointer',
                        minHeight: '44px',
                        backgroundColor: active ? '#ffffff' : 'transparent',
                        color: active ? '#0c3d6c' : '#64748b',
                        boxShadow: active ? '0 2px 8px rgba(0,0,0,0.08)' : 'none',
                        transition: 'all 0.2s'
                      }}
                    >
                      <IconComp size={17} color={active ? '#0c3d6c' : '#64748b'} />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    backgroundColor: '#fef2f2',
                    border: '1px solid #fca5a5',
                    color: '#dc2626',
                    padding: '10px 14px',
                    borderRadius: '8px',
                    marginBottom: '14px',
                    fontSize: '0.84rem',
                    fontWeight: 600
                  }}
                >
                  <AlertCircle size={16} style={{ flexShrink: 0 }} />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* TAB 1: DIRECT UPI QR + UTR VERIFICATION */}
              {activeTab === 'upi' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))',
                      gap: '16px',
                      backgroundColor: '#f8fafc',
                      padding: '16px',
                      borderRadius: '12px',
                      border: '1px solid #e2e8f0',
                      alignItems: 'center'
                    }}
                  >
                    {/* Live Dynamic-Amount Kotak QR */}
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
                      <div
                        style={{
                          width: '100%',
                          maxWidth: '250px',
                          backgroundColor: '#ffffff',
                          borderRadius: '14px',
                          boxShadow: '0 6px 20px rgba(15, 23, 42, 0.12)',
                          border: '1px solid #e2e8f0',
                          overflow: 'hidden'
                        }}
                      >
                        <div style={{ padding: '8px 12px', backgroundColor: '#ffffff', borderBottom: '1px solid #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                          <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#003874' }}>KOTAK UPI • 0% FEE</span>
                          <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{merchantName}</span>
                        </div>

                        <div style={{ backgroundColor: '#09090b', padding: '12px 14px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                          <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#f8fafc' }}>1. Scan &amp; Pay using any UPI app</div>
                          <div style={{ backgroundColor: '#ffffff', padding: '7px', borderRadius: '6px', position: 'relative', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                            <img
                              src={localQrDataUrl || qrCodeUrl}
                              alt={`Pay ${formatINR(numericPayAmount)} to ${merchantUpiId}`}
                              style={{ width: '165px', height: '165px', objectFit: 'contain', display: 'block' }}
                            />
                            <div
                              aria-hidden="true"
                              style={{
                                position: 'absolute',
                                width: '30px',
                                height: '30px',
                                borderRadius: '50%',
                                backgroundColor: '#09090b',
                                border: '2px solid #ffffff',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                pointerEvents: 'none'
                              }}
                            >
                              <span style={{ color: '#ffffff', fontSize: '0.64rem', fontWeight: 900 }}>NP</span>
                            </div>
                          </div>
                          <div style={{ fontSize: '0.92rem', fontWeight: 800, color: '#ffffff' }} className="tabular-nums">
                            Amount: {formatINR(numericPayAmount)}
                          </div>
                        </div>

                        <div style={{ padding: '7px 10px', backgroundColor: '#ffffff', fontSize: '0.7rem', color: '#475569', fontWeight: 700 }}>
                          GPay • PhonePe • Paytm • BHIM
                        </div>
                      </div>

                      <div style={{ width: '100%', maxWidth: '250px', marginTop: '8px', textAlign: 'center' }}>
                        <div style={{ fontSize: '0.74rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                          {qrSecondsLeft > 0 ? (
                            <>QR session active: <span style={{ color: '#dc2626', fontWeight: 800 }}>{formatQrTimer(qrSecondsLeft)}</span></>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setQrSecondsLeft(600)}
                              style={{ background: 'none', border: 'none', color: '#0c3d6c', fontWeight: 800, cursor: 'pointer', textDecoration: 'underline' }}
                            >
                              Refresh QR Timer
                            </button>
                          )}
                        </div>
                        <div style={{ width: '100%', height: '4px', backgroundColor: '#e2e8f0', borderRadius: '4px', overflow: 'hidden' }}>
                          <div style={{ height: '100%', width: `${Math.max(2, Math.round((qrSecondsLeft / 600) * 100))}%`, backgroundColor: '#16a34a', transition: 'width 1s linear' }} />
                        </div>
                      </div>
                    </div>

                    {/* Right Column: Official UPI ID + Mobile App Launch */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', minWidth: 0 }}>
                      <div>
                        <div style={{ fontSize: '0.76rem', color: '#64748b', fontWeight: 700 }}>Official Wholesale UPI ID</div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#ffffff', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', marginTop: '4px', gap: '8px' }}>
                          <span style={{ fontWeight: 800, fontSize: '0.85rem', color: '#0c3d6c', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {merchantUpiId}
                          </span>
                          <button
                            type="button"
                            onClick={() => copyToClipboard(merchantUpiId, 'upi')}
                            style={{
                              display: 'flex', alignItems: 'center', gap: '4px', border: 'none',
                              backgroundColor: copiedUpi ? '#dcfce7' : '#f1f5f9',
                              color: copiedUpi ? '#15803d' : '#475569',
                              padding: '5px 10px', borderRadius: '6px', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer', flexShrink: 0
                            }}
                          >
                            {copiedUpi ? <Check size={12} /> : <Copy size={12} />}
                            {copiedUpi ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                      </div>

                      <div>
                        <div style={{ fontSize: '0.76rem', color: '#64748b', fontWeight: 700, marginBottom: '6px' }}>Or Tap on Mobile to Pay</div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                          {['Google Pay', 'PhonePe'].map((appLabel) => (
                            <a
                              key={appLabel}
                              href={upiDeepLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{
                                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px',
                                padding: '8px', borderRadius: '8px', backgroundColor: '#ffffff', border: '1px solid #cbd5e1',
                                fontSize: '0.78rem', fontWeight: 700, color: '#1e293b', textDecoration: 'none'
                              }}
                            >
                              <span>{appLabel}</span>
                              <ExternalLink size={12} color="#64748b" />
                            </a>
                          ))}
                        </div>
                      </div>

                      <div style={{ backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '8px', padding: '10px 12px', fontSize: '0.76rem', color: '#1e40af', lineHeight: 1.45 }}>
                        <strong>Step 2:</strong> After paying on GPay/PhonePe/Paytm, enter your <strong>12-digit UPI Ref / UTR</strong> below so our Accounts team confirms receipt in Kotak Bank.
                      </div>
                    </div>
                  </div>

                  {/* Step 2: Mandatory UTR & Optional Screenshot Submission */}
                  <form onSubmit={handleSubmitPaymentSubmission} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <label style={{ fontSize: '0.82rem', fontWeight: 700, color: '#334155' }}>
                        2. Enter UPI Transaction ID / 12-Digit UTR <span className="required-star">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        value={upiUtrNumber}
                        onChange={(e) => setUpiUtrNumber(e.target.value)}
                        placeholder="e.g. 431982741023 or T2612031810..."
                        style={{
                          width: '100%', padding: '10px 12px', borderRadius: '8px',
                          border: '1px solid #cbd5e1', fontSize: '0.9rem', fontFamily: 'monospace', boxSizing: 'border-box'
                        }}
                      />
                    </div>

                    <ProofUploadBox
                      proofUrl={proofUrl}
                      proofName={proofName}
                      onUploadSuccess={(url, name) => { setProofUrl(url); setProofName(name); }}
                      onClear={() => { setProofUrl(''); setProofName(''); }}
                      label="Attach Payment Screenshot (Optional — speeds up verification)"
                      hint="Upload GPay / PhonePe / Paytm Screenshot"
                      uploading={isUploadingProof}
                      setUploading={setIsUploadingProof}
                      onError={setErrorMessage}
                    />

                    <button
                      type="submit"
                      disabled={isUploadingProof}
                      style={{
                        width: '100%', padding: '13px', minHeight: '46px', borderRadius: '10px',
                        background: 'linear-gradient(135deg, #0c3d6c 0%, #1b75bc 100%)',
                        color: '#ffffff', fontWeight: 800, fontSize: '0.94rem',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                        border: 'none', cursor: 'pointer', boxShadow: '0 4px 14px rgba(12, 61, 108, 0.25)'
                      }}
                    >
                      <CheckCircle2 size={17} /> Submit UPI UTR for Verification ({formatINR(amountToPay)})
                    </button>
                  </form>
                </div>
              )}

              {/* TAB 2: NEFT / RTGS / IMPS BANK TRANSFER */}
              {activeTab === 'neft' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div style={{ backgroundColor: '#f8fafc', borderRadius: '12px', padding: '12px 14px', border: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Building2 size={17} color="#0c3d6c" />
                      <span style={{ fontWeight: 800, fontSize: '0.88rem', color: '#0c3d6c' }}>Official Company Current Account (0% Fee)</span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '8px', fontSize: '0.8rem' }}>
                      <div>
                        <span style={{ color: '#64748b', display: 'block', fontSize: '0.7rem' }}>Beneficiary Name</span>
                        <strong style={{ color: '#1e293b' }}>{merchantName}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', display: 'block', fontSize: '0.7rem' }}>Bank &amp; Branch</span>
                        <strong style={{ color: '#1e293b' }}>{paymentSettings.bankName}</strong>
                      </div>
                    </div>

                    {[
                      { label: 'Account Number', value: paymentSettings.accountNumber || '924020012345678', copied: copiedAccount, type: 'account' },
                      { label: 'IFSC Code', value: paymentSettings.ifscCode || 'UTIB0000123', copied: copiedIfsc, type: 'ifsc' }
                    ].map((row) => (
                      <div key={row.type} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#ffffff', padding: '7px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', gap: '8px' }}>
                        <div style={{ minWidth: 0 }}>
                          <span style={{ color: '#64748b', fontSize: '0.68rem', display: 'block' }}>{row.label}</span>
                          <span style={{ fontFamily: 'monospace', fontWeight: 800, fontSize: '0.88rem', color: '#0c3d6c', wordBreak: 'break-all' }}>{row.value}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyToClipboard(row.value, row.type)}
                          style={{
                            display: 'flex', alignItems: 'center', gap: '4px', border: 'none',
                            backgroundColor: row.copied ? '#dcfce7' : '#f1f5f9',
                            color: row.copied ? '#15803d' : '#475569',
                            padding: '4px 8px', borderRadius: '6px', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer', flexShrink: 0
                          }}
                        >
                          {row.copied ? <Check size={12} /> : <Copy size={12} />}
                          {row.copied ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    ))}
                  </div>

                  <form onSubmit={handleSubmitPaymentSubmission} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 170px), 1fr))', gap: '8px' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>
                          UTR / IMPS Reference No. <span className="required-star">*</span>
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. HDFCN4329182741"
                          value={neftUtrNumber}
                          onChange={(e) => setNeftUtrNumber(e.target.value)}
                          style={{ padding: '9px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem', fontFamily: 'monospace', boxSizing: 'border-box' }}
                        />
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>
                          Transfer Date <span className="required-star">*</span>
                        </label>
                        <input
                          type="date"
                          required
                          value={neftTransferDate}
                          onChange={(e) => setNeftTransferDate(e.target.value)}
                          style={{ padding: '9px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem', boxSizing: 'border-box', width: '100%' }}
                        />
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>Remitting Bank Name</label>
                      <input
                        type="text"
                        placeholder="e.g. State Bank of India, Rajkot"
                        value={neftBankName}
                        onChange={(e) => setNeftBankName(e.target.value)}
                        style={{ padding: '9px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.86rem', boxSizing: 'border-box', width: '100%' }}
                      />
                    </div>

                    <ProofUploadBox
                      proofUrl={proofUrl}
                      proofName={proofName}
                      onUploadSuccess={(url, name) => { setProofUrl(url); setProofName(name); }}
                      onClear={() => { setProofUrl(''); setProofName(''); }}
                      label="Attach NEFT / RTGS Receipt (Optional)"
                      hint="Upload Bank Transfer Receipt"
                      uploading={isUploadingProof}
                      setUploading={setIsUploadingProof}
                      onError={setErrorMessage}
                    />

                    <button
                      type="submit"
                      disabled={isUploadingProof}
                      style={{
                        width: '100%', padding: '13px', minHeight: '46px', borderRadius: '10px',
                        background: 'linear-gradient(135deg, #0c3d6c 0%, #1b75bc 100%)',
                        color: '#ffffff', fontWeight: 800, fontSize: '0.94rem',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                        border: 'none', cursor: 'pointer', boxShadow: '0 4px 14px rgba(12, 61, 108, 0.25)'
                      }}
                    >
                      <Landmark size={17} /> Submit Bank UTR for Verification ({formatINR(amountToPay)})
                    </button>
                  </form>
                </div>
              )}

              {/* TAB 4: CARDS & NETBANKING (ZERO-FAKE-OTP POLICY) */}
              {activeTab === 'card' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', padding: '6px 0' }}>
                  <div style={{ backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '12px', padding: '16px', display: 'flex', gap: '12px', alignItems: 'flex-start' }}>
                    <Lock size={22} color="#1d4ed8" style={{ flexShrink: 0, marginTop: '2px' }} />
                    <div>
                      <h4 style={{ margin: '0 0 6px', fontSize: '0.98rem', fontWeight: 800, color: '#0c3d6c' }}>
                        3D Secure 2.0 Card &amp; NetBanking Gateway (RBI PA Activation Pending)
                      </h4>
                      <p style={{ margin: 0, fontSize: '0.82rem', color: '#334155', lineHeight: 1.55 }}>
                        Per <strong>RBI Card-on-File &amp; PCI-DSS Security Guidelines</strong>, Credit/Debit Card numbers and real Bank 3DS2 OTPs can only be processed through a certified RBI Payment Aggregator (Razorpay / Cashfree / PayU). We never collect raw card numbers directly on this form.
                      </p>
                    </div>
                  </div>

                  <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '14px' }}>
                    <div style={{ fontSize: '0.82rem', fontWeight: 800, color: '#0f172a', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Info size={15} color="#059669" /> Instant Zero-Fee Wholesale Payment Options Available Now:
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '8px' }}>
                      <button
                        type="button"
                        onClick={() => setActiveTab('upi')}
                        style={{ padding: '10px 12px', borderRadius: '8px', border: '1.5px solid #0c3d6c', backgroundColor: '#ffffff', color: '#0c3d6c', fontWeight: 800, fontSize: '0.8rem', cursor: 'pointer' }}
                      >
                        ⚡ Pay via UPI QR (0% Fee)
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('neft')}
                        style={{ padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#334155', fontWeight: 800, fontSize: '0.8rem', cursor: 'pointer' }}
                      >
                        🏛️ NEFT / RTGS Transfer
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* PROCESSING STAGE */}
          {gatewayStage === 'processing' && (
            <div style={{ padding: '32px 16px', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: '14px' }}>
              <div style={{ width: '54px', height: '54px', borderRadius: '50%', border: '4px solid #e2e8f0', borderTopColor: '#0c3d6c', animation: 'spin 1s linear infinite' }} />
              <style>{`@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`}</style>
              <h4 style={{ margin: 0, color: '#0c3d6c', fontSize: '1.1rem', fontWeight: 800 }}>Recording Submission...</h4>
              <p style={{ margin: 0, color: '#64748b', fontSize: '0.86rem', maxWidth: '380px' }}>{processingMessage}</p>
            </div>
          )}

          {/* ERROR STAGE (NEVER SHOW FAKE SUCCESS ON API ERROR) */}
          {gatewayStage === 'error' && (
            <div style={{ padding: '24px 16px', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: '14px' }}>
              <div style={{ width: '56px', height: '56px', borderRadius: '50%', backgroundColor: '#fee2e2', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <AlertCircle size={30} color="#dc2626" />
              </div>
              <h4 style={{ margin: 0, color: '#dc2626', fontSize: '1.15rem', fontWeight: 800 }}>Submission Failed</h4>
              <p style={{ margin: 0, color: '#475569', fontSize: '0.86rem', maxWidth: '400px' }}>
                {errorMessage || 'Could not record payment details on server.'}
              </p>
              <button
                type="button"
                onClick={() => { setGatewayStage('input'); setErrorMessage(''); }}
                style={{ padding: '10px 22px', borderRadius: '8px', border: 'none', backgroundColor: '#0c3d6c', color: '#ffffff', fontWeight: 700, cursor: 'pointer' }}
              >
                Go Back &amp; Retry
              </button>
            </div>
          )}

          {/* RECEIPT STAGE */}
          {gatewayStage === 'success' && completedReceipt && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', padding: '6px 0' }}>
                <div
                  style={{
                    width: '54px',
                    height: '54px',
                    borderRadius: '50%',
                    backgroundColor: isClearedStatus ? '#dcfce7' : '#fef3c7',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: '8px'
                  }}
                >
                  {isClearedStatus ? (
                    <CheckCircle2 size={30} color="#16a34a" />
                  ) : (
                    <Clock size={30} color="#d97706" />
                  )}
                </div>

                <h3 style={{ margin: '0 0 4px', color: isClearedStatus ? '#16a34a' : '#b45309', fontSize: '1.2rem', fontWeight: 900 }}>
                  {isClearedStatus
                    ? 'Payment Cleared & Reconciled!'
                    : 'Submitted — Pending Bank Verification'}
                </h3>

                <p style={{ margin: 0, fontSize: '0.82rem', color: '#475569', maxWidth: '480px', lineHeight: 1.45 }}>
                  {isClearedStatus
                    ? 'Transaction cleared and applied to oldest unpaid invoices FIFO.'
                    : 'Your UTR reference has been queued with Accounts Desk. Your outstanding dues will clear as soon as credit is matched in our bank.'}
                </p>
              </div>

              {/* Honest Submission Summary Card */}
              <div id="payment-receipt-print" style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: '8px', marginBottom: '10px', flexWrap: 'wrap', gap: '6px' }}>
                  <div>
                    <div style={{ fontWeight: 900, color: '#0c3d6c', fontSize: '0.92rem' }}>NIYANSH PHARMA</div>
                    <div style={{ fontSize: '0.7rem', color: '#64748b' }}>Wholesale Pharma Distributor • Rajkot</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '0.68rem', color: '#64748b' }}>SUBMISSION ID</div>
                    <div style={{ fontWeight: 800, fontFamily: 'monospace', color: '#0c3d6c', fontSize: '0.84rem' }}>{completedReceipt.paymentId}</div>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 145px), 1fr))', gap: '10px', fontSize: '0.82rem' }}>
                  <div>
                    <span style={{ color: '#64748b', fontSize: '0.7rem', display: 'block' }}>Retailer</span>
                    <strong style={{ color: '#1e293b' }}>{completedReceipt.shopName}</strong>
                    <div style={{ fontSize: '0.7rem', color: '#64748b' }}>Mob: {completedReceipt.retailerMobile}</div>
                  </div>
                  <div>
                    <span style={{ color: '#64748b', fontSize: '0.7rem', display: 'block' }}>Submitted Amount</span>
                    <strong style={{ fontSize: '1.1rem', color: '#0c3d6c', fontWeight: 900 }}>{formatINR(completedReceipt.amount)}</strong>
                  </div>
                  <div>
                    <span style={{ color: '#64748b', fontSize: '0.7rem', display: 'block' }}>Payment Mode</span>
                    <strong>{completedReceipt.method}</strong>
                  </div>
                  <div>
                    <span style={{ color: '#64748b', fontSize: '0.7rem', display: 'block' }}>UTR / Reference No.</span>
                    <span style={{ fontFamily: 'monospace', fontWeight: 700, wordBreak: 'break-all' }}>{completedReceipt.transactionRef}</span>
                  </div>
                  {completedReceipt.bankName && (
                    <div>
                      <span style={{ color: '#64748b', fontSize: '0.7rem', display: 'block' }}>Bank Name</span>
                      <span>{completedReceipt.bankName}</span>
                    </div>
                  )}
                  <div>
                    <span style={{ color: '#64748b', fontSize: '0.7rem', display: 'block' }}>Current Outstanding Due</span>
                    <strong style={{ color: completedReceipt.remainingBalance > 0 ? '#ea580c' : '#16a34a' }}>
                      {formatINR(completedReceipt.remainingBalance)}
                    </strong>
                  </div>
                </div>

                {completedReceipt.proofUrl && (
                  <div style={{ marginTop: '10px', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.74rem', color: '#0c3d6c' }}>
                    <BadgeCheck size={14} color="#16a34a" />
                    <span>Payment proof photo attached</span>
                    <a href={completedReceipt.proofUrl} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 700, textDecoration: 'underline' }}>
                      View Proof
                    </a>
                  </div>
                )}

                <div style={{ marginTop: '10px', paddingTop: '8px', borderTop: '1px dashed #cbd5e1', fontSize: '0.72rem', color: '#64748b', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '4px' }}>
                  <span>Accounts Desk Reconciliation Queue</span>
                  <span style={{ fontWeight: 800, color: isClearedStatus ? '#16a34a' : '#b45309' }}>
                    ● Status: {completedReceipt.status.toUpperCase()}
                  </span>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 130px), 1fr))', gap: '8px' }}>
                <button
                  type="button"
                  onClick={shareReceiptWhatsApp}
                  style={{ padding: '10px 8px', minHeight: '42px', borderRadius: '8px', border: 'none', backgroundColor: '#25D366', color: '#ffffff', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                >
                  <Share2 size={15} /> Notify on WhatsApp
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  style={{ padding: '10px 8px', minHeight: '42px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#ffffff', color: '#334155', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                >
                  <Printer size={15} /> Print Slip
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  style={{ padding: '10px 8px', minHeight: '42px', borderRadius: '8px', border: 'none', backgroundColor: '#0c3d6c', color: '#ffffff', fontWeight: 700, fontSize: '0.8rem', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                >
                  <Check size={15} /> Done
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer Strip */}
        <div
          style={{
            backgroundColor: '#f1f5f9',
            borderTop: '1px solid #e2e8f0',
            padding: '8px 18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '0.72rem',
            color: '#64748b',
            flexWrap: 'wrap',
            gap: '6px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <BadgeCheck size={14} color="#16a34a" />
            <span>Niyansh Pharma B2B Accounts &amp; Settlement Desk</span>
          </div>
          <span>Support: +91 99099 23130</span>
        </div>
      </div>
    </div>
  );
}
