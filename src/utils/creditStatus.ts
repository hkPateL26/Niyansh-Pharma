export type CreditMode =
  | 'PREPAID'
  | 'PREPAID_WITH_DUES'
  | 'ACTIVE'
  | 'LIMIT_REACHED'
  | 'HOLD_OR_OVERDUE';

export interface CreditInvoiceInput {
  balance?: number;
  status?: string;
  dueDate?: string;
  date?: string;
}

export interface CreditUserInput {
  creditLimit?: number;
  creditDays?: number;
  billingHold?: boolean;
  isBillingHold?: boolean;
  isManualHold?: boolean;
  holdReason?: string;
  outstanding?: number;
  availableCredit?: number;
  overdueAmount?: number;
  overdueCount?: number;
}

export interface CreditLedgerInput {
  creditLimit?: number;
  creditDays?: number;
  isBillingHold?: boolean;
  billingHold?: boolean;
  isManualHold?: boolean;
  holdReason?: string;
  outstanding?: number;
  outstandingBalance?: number;
  availableCredit?: number;
  overdueAmount?: number;
  overdueCount?: number;
  invoices?: CreditInvoiceInput[];
}

export interface CreditStatus {
  mode: CreditMode;
  creditLimit: number;
  creditDays: number;
  outstanding: number;
  availableCredit: number;
  usedPct: number;
  overdueAmount: number;
  overdueCount: number;
  isBillingHold: boolean;
  isManualHold: boolean;
  holdReason: string;
  canUseCredit: boolean;
}

const round2 = (v: number): number => Math.round((Number(v) || 0) * 100) / 100;

export function computeCreditStatus(
  user?: CreditUserInput | null,
  ledger?: CreditLedgerInput | null
): CreditStatus {
  const rawLimit =
    ledger?.creditLimit !== undefined && ledger?.creditLimit !== null
      ? Number(ledger.creditLimit)
      : user?.creditLimit !== undefined && user?.creditLimit !== null
        ? Number(user.creditLimit)
        : 0;
  const creditLimit = Math.max(0, Number.isFinite(rawLimit) ? rawLimit : 0);

  const rawDays = Number(ledger?.creditDays ?? user?.creditDays ?? 21);
  const creditDays = rawDays > 0 && Number.isFinite(rawDays) ? rawDays : 21;

  const rawOutstanding =
    ledger?.outstanding ??
    ledger?.outstandingBalance ??
    user?.outstanding ??
    0;
  const outstanding = round2(Math.max(0, Number(rawOutstanding) || 0));

  const availableCredit =
    creditLimit > 0 ? round2(Math.max(0, creditLimit - outstanding)) : 0;

  const usedPct =
    creditLimit > 0 && outstanding > 0
      ? Math.min(100, Math.round((outstanding / creditLimit) * 100))
      : 0;

  // Compute overdue from ledger.invoices if available, otherwise fall back to backend counts
  let overdueCount = Number(ledger?.overdueCount ?? user?.overdueCount ?? 0) || 0;
  let overdueAmount = round2(Number(ledger?.overdueAmount ?? user?.overdueAmount ?? 0) || 0);

  if (Array.isArray(ledger?.invoices) && ledger.invoices.length > 0 && ledger.overdueCount === undefined) {
    const now = Date.now();
    const overdueInvs = ledger.invoices.filter((inv) => {
      const bal = Number(inv.balance || 0);
      if (bal <= 0) return false;
      if (inv.status === 'Overdue') return true;
      if (inv.dueDate && new Date(inv.dueDate).getTime() < now) return true;
      if (inv.date) {
        const ageDays = (now - new Date(inv.date).getTime()) / 86400000;
        if (ageDays > creditDays) return true;
      }
      return false;
    });
    overdueCount = overdueInvs.length;
    overdueAmount = round2(overdueInvs.reduce((s, inv) => s + Number(inv.balance || 0), 0));
  }

  const isManualHold = Boolean(ledger?.isManualHold ?? user?.isManualHold);
  const hasDuesOrOverdue = outstanding > 0 || overdueCount > 0;
  const rawHold = Boolean(
    ledger?.isBillingHold ||
      ledger?.billingHold ||
      user?.isBillingHold ||
      user?.billingHold ||
      isManualHold
  );
  // Defensive guard: never show a stale overdue hold when outstanding and overdue are both 0 and no manual hold is set
  const isBillingHold = !hasDuesOrOverdue && !isManualHold ? false : rawHold;
  const holdReason = !isBillingHold
    ? ''
    : String(ledger?.holdReason || user?.holdReason || '').trim();

  let mode: CreditMode;
  if (creditLimit <= 0) {
    mode = outstanding > 0 ? 'PREPAID_WITH_DUES' : 'PREPAID';
  } else if (isBillingHold || overdueCount > 0) {
    mode = 'HOLD_OR_OVERDUE';
  } else if (availableCredit <= 0) {
    mode = 'LIMIT_REACHED';
  } else {
    mode = 'ACTIVE';
  }

  return {
    mode,
    creditLimit,
    creditDays,
    outstanding,
    availableCredit,
    usedPct,
    overdueAmount,
    overdueCount,
    isBillingHold,
    isManualHold,
    holdReason,
    canUseCredit: mode === 'ACTIVE',
  };
}
