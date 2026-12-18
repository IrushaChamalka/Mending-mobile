import { toCalendarDate } from '@/shared/utils/date';

import type {
  Allowance,
  ApprovedEarning,
  PaymentMethod,
  SalaryPayment,
  SalaryPaymentType,
} from '../types';

import type { ExpenseDto, SalaryAssignmentDto, SalaryPaymentDto } from './dto';

const PAYMENT_METHODS: readonly PaymentMethod[] = [
  'BANK_TRANSFER',
  'CASH',
  'CHEQUE',
  'ONLINE_CARD',
];

const PAYMENT_TYPES: readonly SalaryPaymentType[] = ['PARTIAL', 'MONTHLY_SETTLEMENT', 'ADJUSTMENT'];

function textOrNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function toPaymentMethod(value: string): PaymentMethod {
  return PAYMENT_METHODS.find((method) => method === value) ?? 'OTHER';
}

function toPaymentType(value: string | undefined): SalaryPaymentType {
  // Payments recorded before payment types existed default to PARTIAL on the backend.
  if (value === undefined) return 'PARTIAL';
  return PAYMENT_TYPES.find((type) => type === value) ?? 'OTHER';
}

/**
 * Since backend 83d287c reviewed rows always carry their rate and amount, even with
 * `showPriceOnMobile: false` (that flag now hides prices on open tasks only). A null amount, from
 * an older backend, still shows as hidden.
 */
export function toApprovedEarning(dto: SalaryAssignmentDto): ApprovedEarning {
  return {
    id: dto.assignmentItemId ?? dto.assignmentId,
    assignmentId: dto.assignmentId,
    orderNumber: dto.orderNumber,
    serviceName: textOrNull(dto.serviceName),
    date: toCalendarDate(dto.assignmentDate),
    acceptedQuantity: dto.acceptedQuantity,
    amount: dto.earnedAmount ?? null,
  };
}

export function toSalaryPayment(dto: SalaryPaymentDto): SalaryPayment {
  return {
    id: dto.id,
    paymentNumber: dto.paymentNumber,
    amount: dto.amount,
    method: toPaymentMethod(dto.paymentMethod),
    type: toPaymentType(dto.paymentType),
    salaryMonth: textOrNull(dto.salaryMonth),
    paidAt: dto.paidAt,
    referenceNumber: textOrNull(dto.referenceNumber),
    notes: textOrNull(dto.notes),
  };
}

export function toAllowance(dto: ExpenseDto): Allowance {
  return {
    id: dto.id,
    number: dto.expenseNumber,
    date: toCalendarDate(dto.expenseDate),
    amount: dto.amount,
    currency: textOrNull(dto.currency) ?? 'LKR',
    status: dto.status,
    source: dto.sourceType ?? null,
    method: dto.paymentMethod ? toPaymentMethod(dto.paymentMethod) : null,
    givenAt: dto.givenAt ?? null,
    referenceNumber: textOrNull(dto.referenceNumber),
    notes: textOrNull(dto.notes),
  };
}
