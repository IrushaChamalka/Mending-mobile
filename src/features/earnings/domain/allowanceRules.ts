import type { StatusTone } from '@/shared/theme';
import { formatAmount, formatCount, formatMoney } from '@/shared/utils/number';

import type {
  Allowance,
  AllowanceSource,
  AllowanceStatus,
  AllowanceSummary,
  PaymentMethod,
} from '../types';

export const ALLOWANCE_STATUS_LABELS: Record<AllowanceStatus, string> = {
  PENDING: 'Pending',
  GIVEN: 'Given',
  CANCELLED: 'Cancelled',
};

export const ALLOWANCE_STATUS_TONES: Record<AllowanceStatus, StatusTone> = {
  PENDING: 'warning',
  GIVEN: 'success',
  CANCELLED: 'neutral',
};

const METHOD_LABELS: Record<PaymentMethod, string> = {
  BANK_TRANSFER: 'Bank transfer',
  CASH: 'Cash',
  CHEQUE: 'Cheque',
  ONLINE_CARD: 'Card',
  OTHER: 'Other',
};

/** What the allowance is for, shown with its details (backend dev `sourceType`). */
export const ALLOWANCE_SOURCE_LABELS: Record<AllowanceSource, string> = {
  ORDER: 'Task day',
  SAMPLE: 'Sample job',
  GENERAL: 'General',
};

/** "LKR 1,500". */
export function formatAllowanceAmount(allowance: Pick<Allowance, 'amount' | 'currency'>): string {
  return `${allowance.currency} ${formatAmount(allowance.amount)}`;
}

/** "Sample job · Cash · REF-123 · Travel and lunch": what it is for and how it was handed over. */
export function allowanceDetail(allowance: Allowance): string | null {
  const parts = [
    allowance.source ? ALLOWANCE_SOURCE_LABELS[allowance.source] : null,
    allowance.status === 'GIVEN' && allowance.method ? METHOD_LABELS[allowance.method] : null,
    allowance.referenceNumber,
    allowance.notes,
  ].filter((part): part is string => part !== null);
  return parts.length > 0 ? parts.join(' · ') : null;
}

/** Shown on the Earnings overview only once there is something to show. */
export function hasAllowances(summary: AllowanceSummary | null): summary is AllowanceSummary {
  return summary !== null && (summary.totalGiven > 0 || summary.pendingCount > 0);
}

/** "2 pending · LKR 3,000" (the amount from backend dev), "2 pending", or "None pending". */
export function pendingAllowancesLabel(summary: AllowanceSummary): string {
  if (summary.pendingCount === 0) return 'None pending';
  const count = `${formatCount(summary.pendingCount)} pending`;
  return summary.totalPending !== null && summary.totalPending > 0
    ? `${count} · ${formatMoney(summary.totalPending)}`
    : count;
}
