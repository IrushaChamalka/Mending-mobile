import type { CalendarDate } from '@/shared/utils/date';

/** Money the employee has earned and been paid, all time (GET /employee/salary). */
export interface SalarySummary {
  /** Approved earnings: Σ accepted pieces × rate of reviewed work, hidden rates included. */
  totalEarned: number;
  /** Payouts an admin has recorded. */
  totalPaid: number;
  /** Earned and not yet paid. */
  remainingBalance: number;
  /** Paid ahead of approved work; 0 otherwise (and on a backend before dev). */
  overpaid: number;
  totalAcceptedGarments: number;
  currency: string;
}

/** Reviewed work and what it earned: one row per assignment, or per item of a multi-service one. */
export interface ApprovedEarning {
  /** Unique per row: the assignment item id, or the assignment id. */
  id: string;
  assignmentId: string;
  orderNumber: string;
  serviceName: string | null;
  date: CalendarDate;
  acceptedQuantity: number;
  /** Null when the admin hides prices for this work. */
  amount: number | null;
}

export type PaymentMethod = 'BANK_TRANSFER' | 'CASH' | 'CHEQUE' | 'ONLINE_CARD' | 'OTHER';

export type SalaryPaymentType = 'PARTIAL' | 'MONTHLY_SETTLEMENT' | 'ADJUSTMENT' | 'OTHER';

/** A payout an admin recorded. */
export interface SalaryPayment {
  id: string;
  paymentNumber: string;
  amount: number;
  method: PaymentMethod;
  type: SalaryPaymentType;
  /** The month it settles, "YYYY-MM". */
  salaryMonth: string | null;
  /** Backend timestamp. */
  paidAt: string;
  referenceNumber: string | null;
  notes: string | null;
}

/** Daily allowances, all time (salary `expenseSummary`). */
export interface AllowanceSummary {
  /** LKR handed over. */
  totalGiven: number;
  /** Allowances not handed over yet. */
  pendingCount: number;
  /** What they add up to; null on a backend before dev. */
  totalPending: number | null;
}

export interface Salary {
  summary: SalarySummary;
  approved: ApprovedEarning[];
  payments: SalaryPayment[];
  /** Null when the backend predates daily allowances. */
  allowances: AllowanceSummary | null;
}

export type AllowanceStatus = 'PENDING' | 'GIVEN' | 'CANCELLED';

/** What an allowance is for: a task's day, a sample job's pay, or neither (null before dev). */
export type AllowanceSource = 'ORDER' | 'SAMPLE' | 'GENERAL';

/** A day's allowance (GET /employee/expenses). */
export interface Allowance {
  id: string;
  /** "EXP-20261207-001". */
  number: string;
  date: CalendarDate;
  amount: number;
  currency: string;
  status: AllowanceStatus;
  source: AllowanceSource | null;
  method: PaymentMethod | null;
  /** Backend timestamp. */
  givenAt: string | null;
  referenceNumber: string | null;
  notes: string | null;
}

/** A period of days the earnings screens cover, both ends included. */
export interface EarningsPeriod {
  start: CalendarDate;
  end: CalendarDate;
}

export type PeriodPreset = 'thisMonth' | 'lastMonth' | 'last7Days' | 'last30Days';

/** One row of the earnings history (E 4.2). */
export interface EarningsHistoryRow {
  id: string;
  date: CalendarDate;
  orderNumber: string;
  serviceName: string | null;
  /** Accepted pieces once approved, submitted pieces while pending. */
  items: number;
  /** Null when the admin hides prices for this work. */
  amount: number | null;
  status: 'approved' | 'pending';
}

/** One bar of the approved-earnings chart (E 4.1). */
export interface ChartBar {
  key: string;
  /** Day of month under the bar, or empty to skip a label on long periods. */
  label: string;
  /** Bar height as a share of the tallest bar, 0 to 1. */
  fraction: number;
  accessibilityLabel: string;
}
