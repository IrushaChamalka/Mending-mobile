import { earningsApi } from '../../api';
import { earningsRepository } from '../earningsRepository';

import {
  makeExpenseDto,
  makeSalaryAssignmentDto,
  makeSalaryPaymentDto,
} from '../../__fixtures__/salaryFixtures';

jest.mock('@/shared/lib/logger', () => ({
  logger: {
    error: jest.fn(),
    warn: jest.fn(),
    info: jest.fn(),
    debug: jest.fn(),
    breadcrumb: jest.fn(),
  },
}));
jest.mock('../../api', () => ({ earningsApi: { getSalary: jest.fn(), getExpenses: jest.fn() } }));

const getSalary = jest.mocked(earningsApi.getSalary);
const getExpenses = jest.mocked(earningsApi.getExpenses);

const SUMMARY = {
  totalEarned: 3420,
  totalPaid: 6000,
  remainingBalance: 0,
  totalAcceptedGarments: 190,
  paymentCount: 1,
  currency: 'LKR',
};

describe('earningsRepository.fetchSalary', () => {
  it('maps the salary payload, keeping calendar days and dropping broken rows', async () => {
    getSalary.mockResolvedValue({
      employee: { id: 'e1', userId: 'user00006', name: 'Kasun Fernando', role: 'EMPLOYEE' },
      salarySummary: SUMMARY,
      expenseSummary: { totalGiven: 3000, pendingCount: 1 },
      dailyExpenses: [],
      acceptedAssignments: [makeSalaryAssignmentDto(), { assignmentId: 'broken' }],
      payments: [makeSalaryPaymentDto({ paymentMethod: 'MOBILE_WALLET' })],
    });

    const salary = await earningsRepository.fetchSalary();

    expect(salary.summary).toEqual({
      totalEarned: 3420,
      totalPaid: 6000,
      remainingBalance: 0,
      totalAcceptedGarments: 190,
      currency: 'LKR',
    });
    expect(salary.approved).toEqual([
      {
        id: 'b1b2c3d4-0000-4000-8000-000000000001',
        assignmentId: 'a1b2c3d4-0000-4000-8000-000000000001',
        orderNumber: 'ORD-2026-0142',
        serviceName: 'Mending',
        date: '2026-10-08',
        acceptedQuantity: 190,
        amount: 3420,
      },
    ]);
    expect(salary.payments[0]).toMatchObject({
      paymentNumber: 'SAL-2026-0027',
      method: 'OTHER',
      type: 'PARTIAL',
      salaryMonth: '2026-10',
    });
    expect(salary.allowances).toEqual({ totalGiven: 3000, pendingCount: 1 });
  });

  it('shows reviewed amounts even when the task hid its prices (backend 83d287c)', async () => {
    getSalary.mockResolvedValue({
      salarySummary: SUMMARY,
      acceptedAssignments: [makeSalaryAssignmentDto({ showPriceOnMobile: false })],
      payments: [],
    });

    const salary = await earningsRepository.fetchSalary();
    expect(salary.approved[0]?.amount).toBe(3420);
  });

  it('keeps rows an older backend sends without an amount', async () => {
    getSalary.mockResolvedValue({
      salarySummary: SUMMARY,
      acceptedAssignments: [
        makeSalaryAssignmentDto({
          showPriceOnMobile: false,
          unitEmployeeRate: null,
          earnedAmount: null,
        }),
        // A row of a single-line assignment has no item id: the assignment id keys it.
        makeSalaryAssignmentDto({ assignmentItemId: undefined, assignmentId: 'whole-assignment' }),
      ],
      payments: [],
    });

    const salary = await earningsRepository.fetchSalary();

    expect(salary.approved.map((row) => [row.id, row.amount])).toEqual([
      ['b1b2c3d4-0000-4000-8000-000000000001', null],
      ['whole-assignment', 3420],
    ]);
    // A backend without allowances yet.
    expect(salary.allowances).toBeNull();
  });

  it('rejects a payload without a salary summary', async () => {
    getSalary.mockResolvedValue({ acceptedAssignments: [], payments: [] });
    await expect(earningsRepository.fetchSalary()).rejects.toMatchObject({ type: 'server' });
  });
});

describe('earningsRepository.fetchAllowances', () => {
  it('maps the expenses, dropping broken rows', async () => {
    getExpenses.mockResolvedValue({
      count: 2,
      expenses: [makeExpenseDto(), { id: 'broken' }],
    });

    await expect(earningsRepository.fetchAllowances()).resolves.toEqual([
      {
        id: 'e1b2c3d4-0000-4000-8000-000000000001',
        number: 'EXP-20261207-001',
        date: '2026-12-07',
        amount: 1500,
        currency: 'LKR',
        status: 'GIVEN',
        method: 'CASH',
        givenAt: '2026-12-07T08:30:00.000Z',
        referenceNumber: 'REF-123',
        notes: 'Travel + lunch',
      },
    ]);
  });
});
