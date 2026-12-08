import { z } from 'zod';

/**
 * One row of GET /api/v1/employee/salary `acceptedAssignments` (API_CONTRACT §11.1): a reviewed
 * assignment, or one item of a multi-catalog assignment (then `assignmentId` repeats and
 * `assignmentItemId` tells the rows apart), or a reviewed sample job.
 */
export const salaryAssignmentSchema = z.object({
  assignmentId: z.string().min(1),
  assignmentItemId: z.string().nullish(),
  taskType: z.enum(['ORDER', 'SAMPLE']).optional(),
  orderId: z.string(),
  orderNumber: z.string(),
  customerName: z.string().nullish(),
  branchName: z.string().nullish(),
  garmentDescription: z.string().nullish(),
  serviceName: z.string().nullish(),
  serviceCode: z.string().nullish(),
  /** A DATE column serialised as UTC midnight: a calendar day, not an instant. */
  assignmentDate: z.string(),
  acceptedQuantity: z.number(),
  /** False makes the rate and the amount null; the summary still counts them. */
  showPriceOnMobile: z.boolean().optional(),
  unitEmployeeRate: z.number().nullish(),
  /** acceptedQuantity × unitEmployeeRate, rounded to cents (a sample job: its flat rate). */
  earnedAmount: z.number().nullish(),
  reviewedAt: z.string().nullish(),
  workerNotes: z.string().nullish(),
  reviewNotes: z.string().nullish(),
  customerSignatureUrl: z.string().nullish(),
});

/** One payout an admin recorded, in `payments`. */
export const salaryPaymentSchema = z.object({
  id: z.string().min(1),
  paymentNumber: z.string(),
  amount: z.number(),
  currency: z.string(),
  /** PARTIAL | MONTHLY_SETTLEMENT | ADJUSTMENT */
  paymentType: z.string().optional(),
  /** The month it settles, "YYYY-MM". */
  salaryMonth: z.string().nullish(),
  /** BANK_TRANSFER | CASH | CHEQUE | ONLINE_CARD */
  paymentMethod: z.string(),
  paidAt: z.string(),
  referenceNumber: z.string().nullish(),
  notes: z.string().nullish(),
  /** The admin's name or user name. */
  paidBy: z.string().nullish(),
  createdAt: z.string().optional(),
});

/** `data` of GET /api/v1/employee/salary. Lists are validated item by item with parseItems. */
export const salaryResponseSchema = z.object({
  employee: z
    .object({
      id: z.string(),
      userId: z.string().nullish(),
      name: z.string().nullish(),
      role: z.string().optional(),
    })
    .optional(),
  salarySummary: z.object({
    /** Σ earnedAmount of every REVIEWED assignment. */
    totalEarned: z.number(),
    /** Σ amount of every recorded payment. */
    totalPaid: z.number(),
    /** max(0, totalEarned − totalPaid). */
    remainingBalance: z.number(),
    totalAcceptedGarments: z.number(),
    paymentCount: z.number(),
    currency: z.string(),
  }),
  /** Daily allowances, all time. */
  expenseSummary: z
    .object({
      totalGiven: z.number(),
      pendingCount: z.number(),
    })
    .optional(),
  dailyExpenses: z.array(z.unknown()).optional(),
  /** Filtered by `?month=YYYY-MM` when sent; the summaries are always all-time. */
  acceptedAssignments: z.array(z.unknown()),
  payments: z.array(z.unknown()),
});

/** One allowance in GET /api/v1/employee/expenses (EmployeeDailyExpense). */
export const expenseSchema = z.object({
  id: z.string().min(1),
  expenseNumber: z.string(),
  /** A DATE column serialised as UTC midnight. */
  expenseDate: z.string(),
  amount: z.number(),
  currency: z.string().optional(),
  status: z.enum(['PENDING', 'GIVEN', 'CANCELLED']),
  /** BANK_TRANSFER | CASH | CHEQUE | ONLINE_CARD */
  paymentMethod: z.string().nullish(),
  givenAt: z.string().nullish(),
  referenceNumber: z.string().nullish(),
  notes: z.string().nullish(),
  /** Still PENDING on or after its day (Asia/Colombo). */
  isOverdue: z.boolean().optional(),
});

/** `data` of GET /api/v1/employee/expenses. Rows are validated one by one with parseItems. */
export const expensesResponseSchema = z.object({
  count: z.number().optional(),
  expenses: z.array(z.unknown()),
});

export type SalaryAssignmentDto = z.infer<typeof salaryAssignmentSchema>;
export type SalaryPaymentDto = z.infer<typeof salaryPaymentSchema>;
export type ExpenseDto = z.infer<typeof expenseSchema>;

/** One allowance in the salary payload's `dailyExpenses` (fewer fields than the expenses endpoint). */
export type SalaryDailyExpenseDto = Pick<
  ExpenseDto,
  'id' | 'expenseNumber' | 'expenseDate' | 'amount' | 'status' | 'givenAt'
>;

/** The salary payload as the mock builds it. */
export interface SalaryResponseDto {
  employee: { id: string; userId: string | null; name: string | null; role: string };
  salarySummary: z.infer<typeof salaryResponseSchema>['salarySummary'];
  expenseSummary: { totalGiven: number; pendingCount: number };
  dailyExpenses: SalaryDailyExpenseDto[];
  acceptedAssignments: SalaryAssignmentDto[];
  payments: SalaryPaymentDto[];
}

/** The expenses payload as the mock builds it. */
export interface ExpensesResponseDto {
  count: number;
  expenses: ExpenseDto[];
}
