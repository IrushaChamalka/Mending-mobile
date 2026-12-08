import type { ExpenseDto, SalaryAssignmentDto, SalaryPaymentDto } from '../data/dto';
import type { ApprovedEarning } from '../types';

/** A reviewed assignment item as GET /employee/salary sends it (backend 38cf43c getMySalary). */
export function makeSalaryAssignmentDto(
  overrides: Partial<SalaryAssignmentDto> = {},
): SalaryAssignmentDto {
  return {
    assignmentId: 'a1b2c3d4-0000-4000-8000-000000000001',
    assignmentItemId: 'b1b2c3d4-0000-4000-8000-000000000001',
    taskType: 'ORDER',
    orderId: '11111111-1111-4111-8111-111111111111',
    orderNumber: 'ORD-2026-0142',
    customerName: 'Lanka Apparel Ltd',
    branchName: 'Biyagama',
    garmentDescription: 'Denim jacket',
    serviceName: 'Mending',
    serviceCode: 'MEND',
    assignmentDate: '2026-10-08T00:00:00.000Z',
    acceptedQuantity: 190,
    showPriceOnMobile: true,
    unitEmployeeRate: 18,
    earnedAmount: 3420,
    reviewedAt: '2026-10-08T15:00:00.000Z',
    workerNotes: null,
    reviewNotes: null,
    customerSignatureUrl: null,
    ...overrides,
  };
}

export function makeSalaryPaymentDto(overrides: Partial<SalaryPaymentDto> = {}): SalaryPaymentDto {
  return {
    id: 'p1',
    paymentNumber: 'SAL-2026-0027',
    amount: 6000,
    currency: 'LKR',
    paymentType: 'PARTIAL',
    salaryMonth: '2026-10',
    paymentMethod: 'BANK_TRANSFER',
    paidAt: '2026-10-01T09:30:00.000Z',
    referenceNumber: 'BOC-TRX-88213',
    notes: null,
    paidBy: 'Admin User',
    createdAt: '2026-10-01T09:30:00.000Z',
    ...overrides,
  };
}

export function makeApprovedEarning(overrides: Partial<ApprovedEarning> = {}): ApprovedEarning {
  const assignmentId = overrides.assignmentId ?? 'a1';
  return {
    id: overrides.id ?? assignmentId,
    assignmentId,
    orderNumber: 'ORD-2026-0142',
    serviceName: 'Mending',
    date: '2026-10-08',
    acceptedQuantity: 190,
    amount: 3420,
    ...overrides,
  };
}

/** A daily allowance as GET /employee/expenses sends it. */
export function makeExpenseDto(overrides: Partial<ExpenseDto> = {}): ExpenseDto {
  return {
    id: 'e1b2c3d4-0000-4000-8000-000000000001',
    expenseNumber: 'EXP-20261207-001',
    expenseDate: '2026-12-07T00:00:00.000Z',
    amount: 1500,
    currency: 'LKR',
    status: 'GIVEN',
    paymentMethod: 'CASH',
    givenAt: '2026-12-07T08:30:00.000Z',
    referenceNumber: 'REF-123',
    notes: 'Travel + lunch',
    isOverdue: false,
    ...overrides,
  };
}
