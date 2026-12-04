export function isPaymentCleared(pmt) {
  return !pmt?.status || pmt.status === 'Cleared';
}

export function isPaymentPending(pmt) {
  return pmt?.status === 'Pending Verification' || pmt?.status === 'In Clearing';
}

export function getPaymentStatusMeta(status = 'Cleared') {
  const s = status || 'Cleared';
  if (s === 'Cleared' || s === 'Paid') {
    return {
      bg: '#ecfdf5',
      color: '#0f766e',
      border: '#99f6e4',
      label: 'Cleared'
    };
  }
  if (s === 'In Clearing') {
    return {
      bg: '#dbeafe',
      color: '#1d4ed8',
      border: '#bfdbfe',
      label: 'In Clearing'
    };
  }
  if (s === 'Pending Verification') {
    return {
      bg: '#fef3c7',
      color: '#b45309',
      border: '#fde68a',
      label: 'Pending Verify'
    };
  }
  if (s === 'Bounced') {
    return {
      bg: '#fee2e2',
      color: '#dc2626',
      border: '#fecaca',
      label: 'Bounced'
    };
  }
  if (s === 'Rejected') {
    return {
      bg: '#fef2f2',
      color: '#991b1b',
      border: '#fecaca',
      label: 'Rejected'
    };
  }
  return {
    bg: '#f1f5f9',
    color: '#475569',
    border: '#cbd5e1',
    label: s
  };
}

export function getMethodLabel(method = 'UPI') {
  if (method === 'UPI') return 'UPI';
  if (method === 'Cheque') return 'Cheque';
  if (method === 'NEFT' || method === 'RTGS') return method;
  if (method === 'NetBanking' || method === 'Bank Transfer') return 'Bank Transfer';
  if (method === 'Card') return 'Card';
  if (method === 'Cash') return 'Cash';
  return method;
}
