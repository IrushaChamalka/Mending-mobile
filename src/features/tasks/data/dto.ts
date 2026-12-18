import { z } from 'zod';

import { TASK_STATUSES } from '@/shared/api/taskStatus';

/** ORDER: a daily assignment on a customer order. SAMPLE: a quotation's sample job. */
export const TASK_TYPES = ['ORDER', 'SAMPLE'] as const;

/** EmployeeDailyExpense status (backend ExpenseDisbursementStatus). */
export const EXPENSE_STATUSES = ['PENDING', 'GIVEN', 'CANCELLED'] as const;

/**
 * `orderLine` of a my-tasks item (API_CONTRACT §5.3). On a multi-catalog task the backend fills it
 * from the first item, with the item services joined ("Mending, Rework"), or with placeholders
 * ("Multi-Catalog Order Task"). Backend dev dropped its `lineNumber`, `serviceCode` and `unitRate`.
 */
const myTaskOrderLineSchema = z.object({
  orderLineId: z.string(),
  garmentDescription: z.string().nullish(),
  serviceName: z.string().nullish(),
  color: z.string().nullish(),
  size: z.string().nullish(),
  styleNumber: z.string().nullish(),
});

/**
 * A service assigned to the employee on this task, which they record pieces for (ORDER only).
 * Since backend dev only the assigned services are listed, not every line of the order.
 */
export const catalogOptionSchema = z.object({
  orderLineId: z.string().min(1),
  serviceId: z.string().min(1),
  serviceName: z.string().nullish(),
  garmentDescription: z.string().nullish(),
  /** Null when prices are hidden. */
  unitRate: z.number().nullish(),
});

/**
 * Pieces per assigned service (ORDER only). Backend dev creates the items when the work is
 * assigned, at 0 pieces; submit-work then records the employee's count (services left out stay at
 * 0) and review overwrites it.
 */
export const assignmentItemSchema = z.object({
  id: z.string().min(1),
  serviceId: z.string(),
  serviceName: z.string().nullish(),
  garmentDescription: z.string().nullish(),
  acceptedQuantity: z.number(),
  /** acceptedQuantity × the employee rate; null when prices are hidden. */
  earnedAmount: z.number().nullish(),
});

/** The day's allowance an admin gives the employee (EmployeeDailyExpense), linked to the task. */
export const taskDailyExpenseSchema = z.object({
  id: z.string().min(1),
  expenseNumber: z.string(),
  /** A DATE column serialised as UTC midnight. */
  expenseDate: z.string(),
  amount: z.number(),
  currency: z.string(),
  status: z.enum(EXPENSE_STATUSES),
  givenAt: z.string().nullish(),
  /** Still PENDING on or after its day (Asia/Colombo). */
  isOverdue: z.boolean().optional(),
});

/** One line of a SAMPLE task. */
export const sampleLineSchema = z.object({
  id: z.string().min(1),
  serviceName: z.string().nullish(),
  acceptedQuantity: z.number(),
});

/** One item of GET /api/v1/orders/my-tasks (backend dev). */
export const myTaskSchema = z.object({
  assignmentId: z.string().min(1),
  /** Absent before 38cf43c; treated as ORDER. */
  taskType: z.enum(TASK_TYPES).optional(),
  /** Production reference such as "PRD-20261207-001" (ORDER only). */
  prdNumber: z.string().nullish(),
  /** The order id, or the quotation id of a SAMPLE task. */
  orderId: z.string(),
  /** The order number, or a SAMPLE task's sample number ("SMP-…"). */
  orderNumber: z.string().nullish(),
  customerName: z.string().nullish(),
  /** Customer site branch, or "Internal workshop" ("Sample Stage" for SAMPLE tasks). */
  location: z.string().nullish(),
  /** False (the default) makes every rate and payout below null. */
  showPriceOnMobile: z.boolean().optional(),
  catalogOptions: z.array(catalogOptionSchema).optional(),
  items: z.array(assignmentItemSchema).optional(),
  /**
   * The day's allowance. On a SAMPLE task (backend dev) it is the job's pay, which is an
   * allowance, not salary; it is null while the admin hides prices.
   */
  dailyExpense: taskDailyExpenseSchema.nullish(),
  lines: z.array(sampleLineSchema).optional(),
  orderLine: myTaskOrderLineSchema,
  /** LKR per piece; null when prices are hidden. */
  unitRate: z.number().nullish(),
  /** What the accepted pieces pay; null when prices are hidden. */
  acceptedPayout: z.number().nullish(),
  /** A DATE column serialised as UTC midnight: a calendar day, not an instant. */
  assignmentDate: z.string(),
  acceptedAt: z.string().nullish(),
  /** Pieces submitted, and after review the pieces approved (review overwrites it). */
  acceptedQuantity: z.number(),
  /** The submitted photo: an https URL, a local /uploads URL, or a data: URI in seed data. */
  customerSignatureUrl: z.string().nullish(),
  status: z.enum(TASK_STATUSES),
  /** workerNotes: the assigner's note before submission, the worker's note after (Gap 18). */
  notes: z.string().nullish(),
  reviewNotes: z.string().nullish(),
  submittedAt: z.string().nullish(),
  reviewedAt: z.string().nullish(),
  /** Why the employee declined the task (status REJECTED). */
  rejectionReason: z.string().nullish(),
});

/** `data` of GET /api/v1/orders/my-tasks. Items are validated one by one with parseItems. */
export const myTasksResponseSchema = z.object({
  date: z.string().optional(),
  totalTasks: z.number().optional(),
  tasks: z.array(z.unknown()),
});

/**
 * `data` of PATCH …/accept, …/reject and POST …/submit-work for an employee: backend dev's slim
 * action response (`OrdersService.toEmployeeActionResponse`). Only `id` and `status` are required;
 * the rest documents the shape.
 */
export const dailyAssignmentSchema = z.object({
  id: z.string().min(1),
  status: z.enum(TASK_STATUSES),
  taskType: z.enum(TASK_TYPES).optional(),
  orderId: z.string().optional(),
  assignmentDate: z.string().optional(),
  acceptedAt: z.string().nullish(),
  submittedAt: z.string().nullish(),
  rejectedAt: z.string().nullish(),
  rejectionReason: z.string().nullish(),
  acceptedQuantity: z.number().optional(),
  customerSignatureUrl: z.string().nullish(),
  workerNotes: z.string().nullish(),
});

export type MyTaskDto = z.infer<typeof myTaskSchema>;
export type CatalogOptionDto = z.infer<typeof catalogOptionSchema>;
export type AssignmentItemDto = z.infer<typeof assignmentItemSchema>;
export type TaskDailyExpenseDto = z.infer<typeof taskDailyExpenseSchema>;
export type SampleLineDto = z.infer<typeof sampleLineSchema>;
export type DailyAssignmentDto = z.infer<typeof dailyAssignmentSchema>;

/** The my-tasks payload as the mock builds it. */
export interface MyTasksResponseDto {
  date: string;
  totalTasks: number;
  tasks: MyTaskDto[];
}
