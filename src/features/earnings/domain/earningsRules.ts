import type { Task } from '@/features/tasks';
import {
  eachCalendarDate,
  endOfMonth,
  formatDateRange,
  shiftCalendarDate,
  startOfMonth,
  type CalendarDate,
} from '@/shared/utils/date';
import { roundToCents } from '@/shared/utils/number';

import type { ApprovedEarning, EarningsHistoryRow, EarningsPeriod, PeriodPreset } from '../types';

export const PERIOD_PRESETS: readonly PeriodPreset[] = [
  'thisMonth',
  'lastMonth',
  'last7Days',
  'last30Days',
];

export const PERIOD_PRESET_LABELS: Record<PeriodPreset, string> = {
  thisMonth: 'This month',
  lastMonth: 'Last month',
  last7Days: 'Last 7 days',
  last30Days: 'Last 30 days',
};

/** The days a preset covers on `today`. "This month" runs to today, as "1–9 Oct 2026" does (E 4.1). */
export function periodFor(preset: PeriodPreset, today: CalendarDate): EarningsPeriod {
  switch (preset) {
    case 'thisMonth':
      return { start: startOfMonth(today), end: today };
    case 'lastMonth': {
      const lastMonthDay = shiftCalendarDate(startOfMonth(today), -1);
      return { start: startOfMonth(lastMonthDay), end: endOfMonth(lastMonthDay) };
    }
    case 'last7Days':
      return { start: shiftCalendarDate(today, -6), end: today };
    case 'last30Days':
      return { start: shiftCalendarDate(today, -29), end: today };
  }
}

export function formatPeriod(period: EarningsPeriod): string {
  return formatDateRange(period.start, period.end);
}

export function isInPeriod(date: CalendarDate, period: EarningsPeriod): boolean {
  return date >= period.start && date <= period.end;
}

/**
 * Submitted work waiting for review, valued as the backend values it (submitted pieces × rate, or
 * null when the admin hides prices). The salary endpoint lists reviewed work only, so pending
 * earnings come from the task list (API_CONTRACT §11.2). Sample jobs are left out: since backend
 * dev their pay is a daily allowance, not salary.
 */
export function toPendingRows(tasks: readonly Task[]): EarningsHistoryRow[] {
  return tasks
    .filter((task) => task.type === 'ORDER' && task.status === 'SUBMITTED')
    .map((task) => ({
      id: task.id,
      date: task.dueDate,
      orderNumber: task.orderNumber ?? 'Order',
      serviceName: task.serviceName,
      items: task.latestSubmission?.quantity ?? 0,
      amount: task.payout.accepted,
      status: 'pending' as const,
    }));
}

/** Σ of the known amounts; hidden (null) amounts count as nothing. */
function sumAmounts(amounts: readonly (number | null)[]): number {
  return roundToCents(amounts.reduce<number>((sum, amount) => sum + (amount ?? 0), 0));
}

export function toApprovedRows(approved: readonly ApprovedEarning[]): EarningsHistoryRow[] {
  return approved.map((item) => ({
    id: item.id,
    date: item.date,
    orderNumber: item.orderNumber,
    serviceName: item.serviceName,
    items: item.acceptedQuantity,
    amount: item.amount,
    status: 'approved' as const,
  }));
}

/** Approved and pending rows inside the period, newest first. */
export function buildHistoryRows(
  approved: readonly ApprovedEarning[],
  tasks: readonly Task[],
  period: EarningsPeriod,
): EarningsHistoryRow[] {
  return [...toApprovedRows(approved), ...toPendingRows(tasks)]
    .filter((row) => isInPeriod(row.date, period))
    .sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1));
}

export interface PeriodSummary {
  /** Approved plus pending: what the period should pay once everything is reviewed. */
  estimated: number;
  approved: number;
  pending: number;
  /** Pieces submitted (reviewed and pending work). */
  items: number;
  /** Pieces the supervisor accepted. */
  acceptedItems: number;
  /** Some work in the period has its price hidden by the admin, so the amounts leave it out. */
  hasHiddenAmounts: boolean;
}

export function summarizePeriod(
  approved: readonly ApprovedEarning[],
  tasks: readonly Task[],
  period: EarningsPeriod,
): PeriodSummary {
  const approvedInPeriod = approved.filter((item) => isInPeriod(item.date, period));
  const pendingInPeriod = toPendingRows(tasks).filter((row) => isInPeriod(row.date, period));
  const approvedAmount = sumAmounts(approvedInPeriod.map((item) => item.amount));
  const pendingAmount = sumAmounts(pendingInPeriod.map((row) => row.amount));
  return {
    estimated: roundToCents(approvedAmount + pendingAmount),
    approved: approvedAmount,
    pending: pendingAmount,
    items:
      approvedInPeriod.reduce((sum, item) => sum + item.acceptedQuantity, 0) +
      pendingInPeriod.reduce((sum, row) => sum + row.items, 0),
    acceptedItems: approvedInPeriod.reduce((sum, item) => sum + item.acceptedQuantity, 0),
    hasHiddenAmounts:
      approvedInPeriod.some((item) => item.amount === null) ||
      pendingInPeriod.some((row) => row.amount === null),
  };
}

export interface DailyAmount {
  date: CalendarDate;
  amount: number;
}

/** Approved earnings for every day of the period, zero days included (the E 4.1 bar chart). */
export function approvedByDay(
  approved: readonly ApprovedEarning[],
  period: EarningsPeriod,
): DailyAmount[] {
  const totals = new Map<CalendarDate, number>();
  for (const item of approved) {
    if (isInPeriod(item.date, period)) {
      totals.set(item.date, (totals.get(item.date) ?? 0) + (item.amount ?? 0));
    }
  }
  return eachCalendarDate(period.start, period.end).map((date) => ({
    date,
    amount: roundToCents(totals.get(date) ?? 0),
  }));
}

/** History rows matching the All / Approved / Pending chips (E 4.2). */
export type HistoryFilter = 'all' | 'approved' | 'pending';

export const HISTORY_FILTERS: readonly HistoryFilter[] = ['all', 'approved', 'pending'];

export const HISTORY_FILTER_LABELS: Record<HistoryFilter, string> = {
  all: 'All',
  approved: 'Approved',
  pending: 'Pending',
};

export function matchesHistoryFilter(row: EarningsHistoryRow, filter: HistoryFilter): boolean {
  return filter === 'all' || row.status === filter;
}

export interface HistoryTotals {
  items: number;
  /** Σ of the shown amounts; hidden ones are left out. */
  amount: number;
}

export function totalHistoryRows(rows: readonly EarningsHistoryRow[]): HistoryTotals {
  return {
    items: rows.reduce((sum, row) => sum + row.items, 0),
    amount: sumAmounts(rows.map((row) => row.amount)),
  };
}
