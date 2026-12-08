import { z } from 'zod';

import { TASK_STATUSES } from '@/shared/api/taskStatus';

/** ORDER: a daily assignment on a customer order. SAMPLE: a quotation's sample job. */
export const TASK_TYPES = ['ORDER', 'SAMPLE'] as const;

/** EmployeeDailyExpense status (backend ExpenseDisbursementStatus). */
export const EXPENSE_STATUSES = ['PENDING', 'GIVEN', 'CANCELLED'] as const;

/**
 * `orderLine` of a my-tasks item (API_CONTRACT §5.3). On a multi-catalog task the backend fills it
 * from the first submitted item, or with placeholders ("Multiple Catalog Services").
 */
const myTaskOrderLineSchema = z.object({
  orderLineId: z.string(),
  /** Null when the admin hides prices (`showPriceOnMobile: false`). */
  unitRate: z.number().nullish(),
  lineNumber: z.number().nullish(),
  garmentDescription: z.string().nullish(),
  serviceName: z.string().nullish(),
  serviceCode: z.string().nullish(),
  color: z.string().nullish(),
  size: z.string().nullish(),
  styleNumber: z.string().nullish(),
});

/** One line of the task's order: a service the employee can record pieces for (ORDER only). */
export const catalogOptionSchema = z.object({
  orderLineId: z.string().min(1),
  serviceId: z.string().min(1),
  serviceName: z.string().nullish(),
  serviceCode: z.string().nullish(),
  garmentDescription: z.string().nullish(),
  /** Null when prices are hidden. */
  unitRate: z.number().nullish(),
});

/** Pieces recorded for one service: what the employee submitted, or what review set (ORDER only). */
export const assignmentItemSchema = z.object({
  id: z.string().min(1),
  orderLineId: z.string().nullish(),
  serviceId: z.string(),
  serviceName: z.string().nullish(),
  serviceCode: z.string().nullish(),
  garmentDescription: z.string().nullish(),
  acceptedQuantity: z.number(),
  /** Null when prices are hidden. */
  unitEmployeeRate: z.number().nullish(),
  /** acceptedQuantity × unitEmployeeRate; null when prices are hidden. */
  earnedAmount: z.number().nullish(),
  notes: z.string().nullish(),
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
  quotationLineId: z.string().nullish(),
  serviceName: z.string().nullish(),
  acceptedQuantity: z.number(),
});

/** One item of GET /api/v1/orders/my-tasks (backend 38cf43c). */
export const myTaskSchema = z.object({
  assignmentId: z.string().min(1),
  /** Absent before 38cf43c; treated as ORDER. */
  taskType: z.enum(TASK_TYPES).optional(),
  /** Production reference such as "PRD-20261207-001" (ORDER only). */
  prdNumber: z.string().nullish(),
  /** SAMPLE only. */
  sampleNumber: z.string().nullish(),
  quotationId: z.string().nullish(),
  quotationNumber: z.string().nullish(),
  /** The order id, or the quotation id of a SAMPLE task. */
  orderId: z.string(),
  orderNumber: z.string().nullish(),
  customerName: z.string().nullish(),
  /** Customer site branch, or "Internal workshop" ("Sample Stage" for SAMPLE tasks). */
  location: z.string().nullish(),
  /** False (the default) makes every rate and payout below null. */
  showPriceOnMobile: z.boolean().optional(),
  catalogOptions: z.array(catalogOptionSchema).optional(),
  items: z.array(assignmentItemSchema).optional(),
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
  /** Set when the employee declined the task (status REJECTED). */
  rejectedAt: z.string().nullish(),
  rejectionReason: z.string().nullish(),
});

/** `data` of GET /api/v1/orders/my-tasks. Items are validated one by one with parseItems. */
export const myTasksResponseSchema = z.object({
  date: z.string().optional(),
  totalTasks: z.number().optional(),
  tasks: z.array(z.unknown()),
});

/**
 * `data` of PATCH …/accept (and of submit-work and review): the DailyAssignment entity
 * (API_CONTRACT §5.4). Only `id` and `status` are required; the rest documents the shape.
 */
export const dailyAssignmentSchema = z.object({
  id: z.string().min(1),
  status: z.enum(TASK_STATUSES),
  acceptedAt: z.string().nullish(),
  taskType: z.enum(TASK_TYPES).optional(),
  orderId: z.string().optional(),
  orderLineId: z.string().nullish(),
  employeeId: z.string().optional(),
  assignmentDate: z.string().optional(),
  acceptedQuantity: z.number().optional(),
  customerSignatureUrl: z.string().nullish(),
  workerNotes: z.string().nullish(),
  submittedAt: z.string().nullish(),
  reviewNotes: z.string().nullish(),
  reviewedById: z.string().nullish(),
  reviewedAt: z.string().nullish(),
  assignedById: z.string().nullish(),
  createdAt: z.string().optional(),
  updatedAt: z.string().optional(),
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
