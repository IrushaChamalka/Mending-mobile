import type { TaskStatus } from '@/shared/api/taskStatus';
import type { CalendarDate } from '@/shared/utils/date';

export type { TaskStatus } from '@/shared/api/taskStatus';

/** ORDER: work on a customer order. SAMPLE: a quotation's sample job. */
export type TaskType = 'ORDER' | 'SAMPLE';

/** What the designs count work in. The backend sends no unit (API_CONTRACT Gap 10). */
export const WORK_UNIT = 'garments';

/**
 * A service the task's order covers: one row of the submit form (my-tasks `catalogOptions`).
 * Submitting sends its `serviceId` and `orderLineId` with the pieces.
 */
export interface TaskWorkLine {
  orderLineId: string;
  serviceId: string;
  serviceName: string | null;
  garmentDescription: string | null;
  /** LKR per piece; null when the admin hides prices. */
  unitRate: number | null;
}

/** Pieces recorded for one service: my-tasks `items`, or a SAMPLE task's `lines`. */
export interface TaskWorkItem {
  id: string;
  serviceName: string | null;
  garmentDescription: string | null;
  quantity: number;
  /** What these pieces pay in LKR; null when the admin hides prices. */
  amount: number | null;
}

export interface TaskSubmission {
  photoUrl: string | null;
  note: string | null;
  submittedAt: string;
  /** Pieces the employee submitted. */
  quantity: number;
}

/**
 * The supervisor's review. A review overwrites the submitted count with the approved one, so the
 * backend no longer keeps what was submitted (API_CONTRACT Gap 26).
 */
export interface TaskReview {
  reviewedAt: string | null;
  notes: string | null;
  /** Pieces approved. */
  acceptedQuantity: number;
}

/** The order line's garment snapshot. */
export interface TaskGarment {
  /** e.g. "Denim jacket". */
  description: string | null;
  color: string | null;
  /** e.g. "M, L, XL". */
  size: string | null;
  styleNumber: string | null;
}

/** What the task pays, in LKR. Both are null when the admin hides prices (`showPriceOnMobile`). */
export interface TaskPayout {
  unitRate: number | null;
  /** What the submitted (then approved) pieces pay. */
  accepted: number | null;
}

export type AllowanceStatus = 'PENDING' | 'GIVEN' | 'CANCELLED';

/** The day's allowance an admin gives for the task (my-tasks `dailyExpense`). */
export interface TaskAllowance {
  amount: number;
  currency: string;
  status: AllowanceStatus;
  givenAt: string | null;
}

/** A daily assignment as the app uses it (mapped from the my-tasks DTO in data/taskMapper.ts). */
export interface Task {
  /** The assignment id (or the sample job id). */
  id: string;
  type: TaskType;
  /** The work in one line, as the designs title it: the service, e.g. "Mending". */
  title: string;
  garment: TaskGarment;
  status: TaskStatus;
  /** The working day the task belongs to. */
  dueDate: CalendarDate;
  latestSubmission: TaskSubmission | null;
  review: TaskReview | null;
  /** The assigner's note. The backend keeps it in the worker-note column (API_CONTRACT Gap 18). */
  instructions: string | null;
  serviceName: string | null;
  orderNumber: string | null;
  /** Production reference ("PRD-…"), ORDER tasks only. */
  productionNumber: string | null;
  customerName: string | null;
  location: string | null;
  acceptedAt: string | null;
  payout: TaskPayout;
  /** The employee's reason when they declined the task (status REJECTED). */
  rejectionReason: string | null;
  /** The services pieces can be recorded for. Empty for SAMPLE tasks: they take one count. */
  workLines: TaskWorkLine[];
  /** Pieces recorded per service, once submitted. */
  workItems: TaskWorkItem[];
  allowance: TaskAllowance | null;
}

/** What the accept endpoint confirms. */
export interface AcceptedTask {
  id: string;
  status: TaskStatus;
  acceptedAt: string | null;
}
