/**
 * Mock earnings api for EXPO_PUBLIC_USE_MOCK_API=true. Approved earnings come from the mock tasks'
 * reviewed assignments, one row per submitted item, exactly as the backend lists them, so the
 * earnings screens agree with the task list. Allowances come from the mock tasks' daily expenses.
 * Two recorded payouts make LKR 10,000 withdrawn, as in the designs.
 */
import { getSessionUser } from '@/features/auth';
import { listMockTasks } from '@/features/tasks';
import { mockDelay } from '@/shared/api/mock';
import { shiftCalendarDate, todayCalendarDate } from '@/shared/utils/date';
import { roundToCents } from '@/shared/utils/number';

import type {
  ExpenseDto,
  ExpensesResponseDto,
  SalaryAssignmentDto,
  SalaryPaymentDto,
  SalaryResponseDto,
} from '../data/dto';

import type { EarningsApi } from './earningsApi';

function paidAt(daysFromToday: number): string {
  return `${shiftCalendarDate(todayCalendarDate(), daysFromToday)}T09:30:00.000Z`;
}

function monthOf(daysFromToday: number): string {
  return shiftCalendarDate(todayCalendarDate(), daysFromToday).slice(0, 7);
}

function mockPayments(): SalaryPaymentDto[] {
  return [
    {
      id: '9a1b2c3d-0000-4000-8000-000000000027',
      paymentNumber: 'SAL-2026-0027',
      amount: 6000,
      currency: 'LKR',
      paymentType: 'PARTIAL',
      salaryMonth: monthOf(-12),
      paymentMethod: 'BANK_TRANSFER',
      paidAt: paidAt(-12),
      referenceNumber: 'BOC-TRX-88213',
      notes: null,
      paidBy: 'Admin User',
      createdAt: paidAt(-12),
    },
    {
      id: '9a1b2c3d-0000-4000-8000-000000000019',
      paymentNumber: 'SAL-2026-0019',
      amount: 4000,
      currency: 'LKR',
      paymentType: 'PARTIAL',
      salaryMonth: monthOf(-25),
      paymentMethod: 'BANK_TRANSFER',
      paidAt: paidAt(-25),
      referenceNumber: 'BOC-TRX-87102',
      notes: null,
      paidBy: 'Admin User',
      createdAt: paidAt(-25),
    },
  ];
}

/** Reviewed work: one row per submitted item, as the backend's getMySalary lists it. */
function approvedAssignments(): SalaryAssignmentDto[] {
  return listMockTasks()
    .filter((task) => task.status === 'REVIEWED')
    .flatMap((task) =>
      (task.items ?? []).map((item) => ({
        assignmentId: task.assignmentId,
        assignmentItemId: item.id,
        taskType: 'ORDER' as const,
        orderId: task.orderId,
        orderNumber: task.orderNumber ?? 'ORD',
        customerName: task.customerName ?? null,
        branchName: task.location ?? null,
        garmentDescription: item.garmentDescription ?? null,
        serviceName: item.serviceName ?? null,
        serviceCode: item.serviceCode ?? null,
        assignmentDate: task.assignmentDate,
        acceptedQuantity: item.acceptedQuantity,
        showPriceOnMobile: task.showPriceOnMobile !== false,
        unitEmployeeRate: item.unitEmployeeRate ?? null,
        earnedAmount: item.earnedAmount ?? null,
        reviewedAt: task.reviewedAt ?? null,
        workerNotes: task.notes ?? null,
        reviewNotes: task.reviewNotes ?? null,
        customerSignatureUrl: task.customerSignatureUrl ?? null,
      })),
    );
}

/** The mock tasks' daily allowances, newest first, in the expenses endpoint's shape. */
function mockExpenses(): ExpenseDto[] {
  const today = todayCalendarDate();
  return listMockTasks()
    .flatMap((task) => (task.dailyExpense ? [task.dailyExpense] : []))
    .sort((a, b) => (a.expenseDate < b.expenseDate ? 1 : -1))
    .map((expense) => ({
      id: expense.id,
      expenseNumber: expense.expenseNumber,
      expenseDate: expense.expenseDate,
      amount: expense.amount,
      currency: expense.currency,
      status: expense.status,
      paymentMethod: 'CASH',
      givenAt: expense.givenAt ?? null,
      referenceNumber: null,
      notes: 'Travel and lunch',
      isOverdue: expense.status === 'PENDING' && expense.expenseDate.slice(0, 10) <= today,
    }));
}

export const mockEarningsApi: EarningsApi = {
  async getSalary(): Promise<SalaryResponseDto> {
    await mockDelay();
    const user = getSessionUser();
    const approved = approvedAssignments();
    const payments = mockPayments();
    const expenses = mockExpenses();
    const totalEarned = roundToCents(
      approved.reduce((sum, item) => sum + (item.earnedAmount ?? 0), 0),
    );
    const totalPaid = roundToCents(payments.reduce((sum, item) => sum + item.amount, 0));
    return {
      employee: {
        id: user?.id ?? '',
        userId: user?.employeeId ?? null,
        name: null,
        role: 'EMPLOYEE',
      },
      salarySummary: {
        totalEarned,
        totalPaid,
        remainingBalance: Math.max(0, roundToCents(totalEarned - totalPaid)),
        totalAcceptedGarments: approved.reduce((sum, item) => sum + item.acceptedQuantity, 0),
        paymentCount: payments.length,
        currency: 'LKR',
      },
      expenseSummary: {
        totalGiven: roundToCents(
          expenses
            .filter((expense) => expense.status === 'GIVEN')
            .reduce((sum, expense) => sum + expense.amount, 0),
        ),
        pendingCount: expenses.filter((expense) => expense.status === 'PENDING').length,
      },
      dailyExpenses: expenses.map((expense) => ({
        id: expense.id,
        expenseNumber: expense.expenseNumber,
        expenseDate: expense.expenseDate,
        amount: expense.amount,
        status: expense.status,
        givenAt: expense.givenAt ?? null,
      })),
      acceptedAssignments: approved,
      payments,
    };
  },

  async getExpenses(): Promise<ExpensesResponseDto> {
    await mockDelay();
    const expenses = mockExpenses();
    return { count: expenses.length, expenses };
  },
};
