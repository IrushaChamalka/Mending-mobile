import { z } from 'zod';

import { TASK_STATUSES } from '@/shared/api/taskStatus';

/** `data` of POST …/signature (API_CONTRACT §6.1). */
export const photoUploadResponseSchema = z.object({
  url: z.string().min(1),
});

/** One row of submit-work `items` (backend SubmitWorkCatalogItemDto). */
export interface SubmitWorkItemDto {
  /** UUID v4 of the catalog service. */
  serviceId: string;
  /** The order line; leaving it out makes the backend add the service to the order. */
  orderLineId?: string;
  garmentDescription?: string;
  /** Whole number ≥ 0. */
  acceptedQuantity: number;
  notes?: string;
}

/**
 * Body of POST …/submit-work (backend SubmitDailyWorkDto, 38cf43c). Unknown properties are
 * rejected, so `completedQuantity` must never be sent. ORDER tasks send `items` (their sum must be
 * above 0); `acceptedQuantity` is the single count of a sample job, whose submission ignores items.
 */
export interface SubmitWorkRequestDto {
  items?: SubmitWorkItemDto[];
  acceptedQuantity?: number;
  /** The URL from the photo upload. */
  customerSignatureUrl?: string;
  workerNotes?: string;
}

/** `data` of POST …/submit-work: the DailyAssignment entity; the app only checks it was recorded. */
export const submitWorkResponseSchema = z.object({
  id: z.string().min(1),
  status: z.enum(TASK_STATUSES),
});
