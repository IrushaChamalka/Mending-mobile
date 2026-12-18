import { endpoints } from '@/shared/api/endpoints';
import { parseItems, parseResponse } from '@/shared/api/parseResponse';

import { earningsApi } from '../api';
import type { Allowance, Salary } from '../types';

import {
  expenseSchema,
  expensesResponseSchema,
  salaryAssignmentSchema,
  salaryPaymentSchema,
  salaryResponseSchema,
} from './dto';
import { toAllowance, toApprovedEarning, toSalaryPayment } from './salaryMapper';

export const earningsRepository = {
  /**
   * The signed-in employee's approved earnings, recorded payouts and allowance totals, all time.
   * The `?month=` filter is not used: the screens choose their own periods.
   */
  async fetchSalary(signal?: AbortSignal): Promise<Salary> {
    const url = endpoints.earnings.salary;
    const response = parseResponse(
      salaryResponseSchema,
      await earningsApi.getSalary({ signal }),
      url,
    );
    const { salarySummary } = response;
    return {
      summary: {
        totalEarned: salarySummary.totalEarned,
        totalPaid: salarySummary.totalPaid,
        remainingBalance: salarySummary.remainingBalance,
        overpaid: salarySummary.overpaidAmount ?? 0,
        totalAcceptedGarments: salarySummary.totalAcceptedGarments,
        currency: salarySummary.currency,
      },
      approved: parseItems(salaryAssignmentSchema, response.acceptedAssignments, url).map(
        toApprovedEarning,
      ),
      payments: parseItems(salaryPaymentSchema, response.payments, url).map(toSalaryPayment),
      allowances: response.expenseSummary
        ? {
            totalGiven: response.expenseSummary.totalGiven,
            pendingCount: response.expenseSummary.pendingCount,
            totalPending: response.expenseSummary.totalPending ?? null,
          }
        : null,
    };
  },

  /** Every daily allowance of the signed-in employee, newest first (as the backend sorts them). */
  async fetchAllowances(signal?: AbortSignal): Promise<Allowance[]> {
    const url = endpoints.earnings.expenses;
    const response = parseResponse(
      expensesResponseSchema,
      await earningsApi.getExpenses({ signal }),
      url,
    );
    return parseItems(expenseSchema, response.expenses, url).map(toAllowance);
  },
};
