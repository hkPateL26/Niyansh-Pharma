export function isPaymentCleared(pmt) {
  return !pmt?.status || pmt.status === 'Cleared';
}

export function isPaymentPending(pmt) {
  return pmt?.status === 'Pending Verification' || pmt?.status === 'In Clearing';
}

export function getPaymentStatusMeta(status = 'Cleared', t = null) {
  const s = status || 'Cleared';
  const tr = (key, fb) => (typeof t === 'function' ? t(key, fb) : fb);
  if (s === 'Cleared' || s === 'Paid') {
    return {
      bg: '#ecfdf5',
      color: '#0f766e',
      border: '#99f6e4',
      label: tr('paymentStatus.Cleared', 'Cleared')
    };
  }
  if (s === 'In Clearing') {
    return {
      bg: '#dbeafe',
      color: '#1d4ed8',
      border: '#bfdbfe',
      label: tr('paymentStatus.In Clearing', 'In Clearing')
    };
  }
  if (s === 'Pending Verification') {
    return {
      bg: '#fef3c7',
      color: '#b45309',
      border: '#fde68a',
      label: tr('paymentStatus.Pending Verification', 'Pending Verify')
    };
  }
  if (s === 'Bounced') {
    return {
      bg: '#fee2e2',
      color: '#dc2626',
      border: '#fecaca',
      label: tr('paymentStatus.Bounced', 'Bounced')
    };
  }
  if (s === 'Rejected') {
    return {
      bg: '#fef2f2',
      color: '#991b1b',
      border: '#fecaca',
      label: tr('paymentStatus.Rejected', 'Rejected')
    };
  }
  return {
    bg: '#f1f5f9',
    color: '#475569',
    border: '#cbd5e1',
    label: tr(`paymentStatus.${s}`, s)
  };
}

export function getMethodLabel(method = 'UPI', t = null) {
  const tr = (key, fb) => (typeof t === 'function' ? t(key, fb) : fb);
  if (method === 'UPI') return tr('paymentMethods.UPI', 'UPI');
  if (method === 'Cheque') return tr('paymentMethods.Cheque', 'Cheque');
  if (method === 'NEFT' || method === 'RTGS') return tr(`paymentMethods.${method}`, method);
  if (method === 'NetBanking' || method === 'Bank Transfer') return tr('paymentMethods.Bank Transfer', 'Bank Transfer');
  if (method === 'Card') return tr('paymentMethods.Card', 'Card');
  if (method === 'Cash') return tr('paymentMethods.Cash', 'Cash');
  return method;
}
