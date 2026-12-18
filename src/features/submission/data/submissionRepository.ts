import { endpoints } from '@/shared/api/endpoints';
import { parseResponse } from '@/shared/api/parseResponse';

import { submissionApi } from '../api';

import type { SubmissionItem } from '../types';

import {
  photoUploadResponseSchema,
  submitWorkResponseSchema,
  type SubmitWorkRequestDto,
} from './dto';

const PHOTO_FILE_NAME = 'tally-sheet.jpg';
const PHOTO_MIME_TYPE = 'image/jpeg';

export interface WorkSubmission {
  /** Pieces per catalog line; empty to send `quantity` as the single count. */
  items: readonly SubmissionItem[];
  quantity: number;
  photoUrl: string | null;
  note: string | null;
}

/**
 * The submit-work body. Lines left at 0 are not sent: the backend would store them as empty items.
 * Optional fields are left out rather than sent empty, because the backend keeps the stored value
 * of an omitted field (API_CONTRACT §6.2).
 */
export function toSubmitWorkRequest(submission: WorkSubmission): SubmitWorkRequestDto {
  const body: SubmitWorkRequestDto = {};
  if (submission.photoUrl !== null) body.customerSignatureUrl = submission.photoUrl;
  const items = submission.items.filter((item) => item.quantity > 0);
  if (items.length > 0) {
    body.items = items.map((item) => ({
      serviceId: item.serviceId,
      orderLineId: item.orderLineId,
      acceptedQuantity: item.quantity,
    }));
  } else {
    body.acceptedQuantity = submission.quantity;
  }
  if (submission.note !== null) body.workerNotes = submission.note;
  return body;
}

export interface UploadPhotoOptions {
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
}

export const submissionRepository = {
  /** Step 1: uploads the photo file (multipart, field `file`) and resolves to its server URL. */
  async uploadPhoto(
    taskId: string,
    photoUri: string,
    options: UploadPhotoOptions = {},
  ): Promise<string> {
    const payload = await submissionApi.uploadPhoto(
      taskId,
      { uri: photoUri, name: PHOTO_FILE_NAME, type: PHOTO_MIME_TYPE },
      options,
    );
    const url = endpoints.submission.uploadPhoto(taskId);
    return parseResponse(photoUploadResponseSchema, payload, url).url;
  },

  /**
   * Step 2: records the work. The backend replaces the task's items on repeat, so a retried call
   * never duplicates.
   */
  async submitWork(
    taskId: string,
    submission: WorkSubmission,
    options: { signal?: AbortSignal } = {},
  ): Promise<void> {
    const payload = await submissionApi.submitWork(
      taskId,
      toSubmitWorkRequest(submission),
      options,
    );
    parseResponse(submitWorkResponseSchema, payload, endpoints.submission.submitWork(taskId));
  },
};
