import type { StatusTone } from '@/shared/theme';
import { formatAmount } from '@/shared/utils/number';

import type { Allowance, AllowanceStatus, AllowanceSummary, PaymentMethod } from '../types';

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

/** "LKR 1,500". */
export function formatAllowanceAmount(allowance: Pick<Allowance, 'amount' | 'currency'>): string {
  return `${allowance.currency} ${formatAmount(allowance.amount)}`;
}

/** "Cash · REF-123 · Travel and lunch": what is known about how it was handed over. */
export function allowanceDetail(allowance: Allowance): string | null {
  const parts = [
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
