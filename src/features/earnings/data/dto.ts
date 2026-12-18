import { z } from 'zod';

/**
 * One row of GET /api/v1/employee/salary `acceptedAssignments` (API_CONTRACT §11.1): a reviewed
 * assignment, or one item of a multi-catalog assignment (then `assignmentId` repeats and
 * `assignmentItemId` tells the rows apart). Since backend dev reviewed sample jobs are not listed
 * (their pay is a daily allowance), and the rows lost customer, garment, rate, review and photo.
 */
export const salaryAssignmentSchema = z.object({
  assignmentId: z.string().min(1),
  assignmentItemId: z.string().nullish(),
  taskType: z.enum(['ORDER', 'SAMPLE']).optional(),
  orderId: z.string(),
  orderNumber: z.string(),
  serviceName: z.string().nullish(),
  /** A DATE column serialised as UTC midnight: a calendar day, not an instant. */
  assignmentDate: z.string(),
  acceptedQuantity: z.number(),
  /** Hides prices on open tasks only; reviewed rows always carry their amount (83d287c). */
  showPriceOnMobile: z.boolean().optional(),
  /** acceptedQuantity × the employee rate, rounded to cents. */
  earnedAmount: z.number().nullish(),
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
  salarySummary: z.object({
    /** Σ earnedAmount of every REVIEWED assignment. */
    totalEarned: z.number(),
    /** Σ amount of every recorded payment. */
    totalPaid: z.number(),
    /** max(0, totalEarned − totalPaid). */
    remainingBalance: z.number(),
    /** max(0, totalPaid − totalEarned): paid ahead of approved work (backend dev). */
    overpaidAmount: z.number().optional(),
    totalAcceptedGarments: z.number(),
    paymentCount: z.number(),
    /** The company profile's currency (backend dev), "LKR" by default. */
    currency: z.string(),
  }),
  /** Daily allowances the employee can see, all time. */
  expenseSummary: z
    .object({
      totalGiven: z.number(),
      /** LKR not handed over yet (backend dev). */
      totalPending: z.number().optional(),
      pendingCount: z.number(),
    })
    .optional(),
  /** Filtered by `?month=YYYY-MM` when sent; the summaries are always all-time. */
  acceptedAssignments: z.array(z.unknown()),
  payments: z.array(z.unknown()),
});

/** What an allowance is for (backend dev): a task's day, a sample job's pay, or neither. */
export const EXPENSE_SOURCES = ['ORDER', 'SAMPLE', 'GENERAL'] as const;

/**
 * One allowance in GET /api/v1/employee/expenses (EmployeeDailyExpense). Since backend dev an
 * employee may have several a day, and pending allowances not linked to a task are not listed.
 */
export const expenseSchema = z.object({
  id: z.string().min(1),
  expenseNumber: z.string(),
  /** A DATE column serialised as UTC midnight. */
  expenseDate: z.string(),
  amount: z.number(),
  currency: z.string().optional(),
  status: z.enum(['PENDING', 'GIVEN', 'CANCELLED']),
  /** Absent before backend dev. */
  sourceType: z.enum(EXPENSE_SOURCES).optional(),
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

/** The salary payload as the mock builds it (backend dev). */
export interface SalaryResponseDto {
  salarySummary: z.infer<typeof salaryResponseSchema>['salarySummary'];
  expenseSummary: { totalGiven: number; totalPending: number; pendingCount: number };
  acceptedAssignments: SalaryAssignmentDto[];
  payments: SalaryPaymentDto[];
}

/** The expenses payload as the mock builds it. */
export interface ExpensesResponseDto {
  count: number;
  expenses: ExpenseDto[];
}
