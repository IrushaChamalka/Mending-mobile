import type { CalendarDate } from '@/shared/utils/date';
import { roundToCents } from '@/shared/utils/number';

import type { Task, TaskStatus, TaskWorkItem } from '../types';

const OPEN_STATUSES: readonly TaskStatus[] = ['ASSIGNED', 'ACCEPTED', 'IN_PROGRESS'];

/** Work that still has to be done. */
export function isTaskOpen(status: TaskStatus): boolean {
  return OPEN_STATUSES.includes(status);
}

/** Only an assigned task can be accepted; accepted tasks are already accepted. */
export function canAcceptTask(task: Pick<Task, 'status'>): boolean {
  return task.status === 'ASSIGNED';
}

/**
 * Accepted work can be submitted once. SUBMITTED waits for the supervisor and REVIEWED is final
 * (decision of 2026-10-22), even though the backend would accept another submission.
 */
export function canSubmitTask(task: Pick<Task, 'status'>): boolean {
  return task.status === 'ACCEPTED' || task.status === 'IN_PROGRESS';
}

/**
 * The task's working day has not started yet. The backend refuses the photo and the submission
 * before the assignment date (Asia/Colombo), so the app does not offer them.
 */
export function isBeforeTaskDay(task: Pick<Task, 'dueDate'>, today: CalendarDate): boolean {
  return task.dueDate > today;
}

/** Submittable, and its day has come. */
export function canSubmitTaskOn(
  task: Pick<Task, 'status' | 'dueDate'>,
  today: CalendarDate,
): boolean {
  return canSubmitTask(task) && !isBeforeTaskDay(task, today);
}

/** Open work whose working day has passed, by the device's calendar. */
export function isOverdue(task: Pick<Task, 'status' | 'dueDate'>, today: CalendarDate): boolean {
  return isTaskOpen(task.status) && task.dueDate < today;
}

export interface ProgressCounts {
  /** Pieces the employee submitted; null once reviewed (the review overwrites the count). */
  done: number | null;
  /** Pieces the supervisor approved; null until the work is reviewed. */
  accepted: number | null;
}

/**
 * The "My progress" tiles (E 3.2). The backend keeps one count per task: what was submitted, until
 * a review replaces it with what was approved (API_CONTRACT Gap 26). So the designed Rejected and
 * Rework tiles have no data, and Done is not known after review.
 */
export function getProgressCounts(task: Pick<Task, 'review' | 'latestSubmission'>): ProgressCounts {
  if (task.review) return { done: null, accepted: task.review.acceptedQuantity };
  return { done: task.latestSubmission?.quantity ?? 0, accepted: null };
}

/** The task as it looks right after the user accepts it, before the server confirms. */
export function acceptLocally(task: Task, acceptedAt: string): Task {
  return canAcceptTask(task) ? { ...task, status: 'ACCEPTED', acceptedAt } : task;
}

/**
 * Shows accepts that are still on their way to the server (offline, or in flight during a refetch)
 * on top of the fetched tasks, so a task never flips back to Assigned while its accept is pending.
 */
export function applyPendingAccepts(
  tasks: Task[],
  pending: ReadonlyMap<string, { acceptedAt: string }>,
): Task[] {
  if (pending.size === 0) return tasks;
  return tasks.map((task) => {
    const accept = pending.get(task.id);
    return accept ? acceptLocally(task, accept.acceptedAt) : task;
  });
}

/** Pieces sent for one of the task's services. */
export interface ConfirmedWorkItem {
  /** The work line it was recorded against; null for a service outside the order. */
  orderLineId: string | null;
  serviceName: string | null;
  garmentDescription: string | null;
  quantity: number;
}

/** A submission the server has just confirmed, before the list is refetched. */
export interface ConfirmedSubmission {
  /** Pieces submitted in total. */
  quantity: number;
  /** Per service (ORDER tasks); empty when one count was sent. */
  items: readonly ConfirmedWorkItem[];
  /** Null when the worker left it empty: the server then keeps the stored note (API_CONTRACT Gap 18). */
  note: string | null;
  /** Null when the submission has no photo (SAMPLE tasks). */
  photoUrl: string | null;
  submittedAt: string;
}

/** Pieces × the line's rate, or null when any rate is hidden or unknown. */
function valueOf(
  task: Task,
  submission: ConfirmedSubmission,
): { items: TaskWorkItem[]; total: number | null } {
  if (submission.items.length === 0) {
    const rate = task.payout.unitRate;
    if (rate === null) return { items: task.workItems, total: null };
    // A sample job pays its rate once for the job, not per piece (backend findEmployeeTasks).
    const total =
      task.type === 'SAMPLE' ? (submission.quantity > 0 ? rate : 0) : submission.quantity * rate;
    return { items: task.workItems, total: roundToCents(total) };
  }
  const items = submission.items.map((item, index): TaskWorkItem => {
    const rate = task.workLines.find((line) => line.orderLineId === item.orderLineId)?.unitRate;
    return {
      id: `${task.id}-submitted-${index}`,
      serviceName: item.serviceName,
      garmentDescription: item.garmentDescription,
      quantity: item.quantity,
      amount: rate === undefined || rate === null ? null : roundToCents(item.quantity * rate),
    };
  });
  const amounts = items.map((item) => item.amount);
  const total = amounts.every((amount): amount is number => amount !== null)
    ? roundToCents(amounts.reduce((sum, amount) => sum + amount, 0))
    : null;
  return { items, total };
}

/**
 * The task as the server now has it after submit-work, mirroring the mapper's rules, so the task
 * goes straight from "Submitting" to "Submitted" instead of flashing its old status until the
 * refetch lands.
 */
export function submitLocally(task: Task, submission: ConfirmedSubmission): Task {
  const previous = task.latestSubmission;
  const value = valueOf(task, submission);
  return {
    ...task,
    status: 'SUBMITTED',
    latestSubmission: {
      photoUrl: submission.photoUrl,
      note: submission.note ?? previous?.note ?? task.instructions,
      submittedAt: submission.submittedAt,
      quantity: submission.quantity,
    },
    instructions: null,
    payout: { ...task.payout, accepted: value.total },
    workItems: value.items,
  };
}
