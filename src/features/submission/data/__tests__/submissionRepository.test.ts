import { isApiError } from '@/shared/api/apiError';

import { submissionApi } from '../../api';
import { submissionRepository } from '../submissionRepository';

jest.mock('../../api', () => ({
  submissionApi: { uploadPhoto: jest.fn(), submitWork: jest.fn() },
}));
jest.mock('@/shared/lib/logger', () => ({
  logger: {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
    breadcrumb: jest.fn(),
  },
}));

const uploadPhoto = jest.mocked(submissionApi.uploadPhoto);
const submitWork = jest.mocked(submissionApi.submitWork);
const TASK_ID = '33333333-3333-4333-8333-333333333333';

describe('submissionRepository', () => {
  afterEach(() => {
    jest.resetAllMocks();
  });

  it('uploads the photo as a JPEG file and returns its URL', async () => {
    uploadPhoto.mockResolvedValue({ url: 'https://bucket.s3/photo.jpg' });
    const onProgress = jest.fn();

    const url = await submissionRepository.uploadPhoto(TASK_ID, 'file:///docs/sub-1.jpg', {
      onProgress,
    });

    expect(url).toBe('https://bucket.s3/photo.jpg');
    expect(uploadPhoto).toHaveBeenCalledWith(
      TASK_ID,
      { uri: 'file:///docs/sub-1.jpg', name: 'tally-sheet.jpg', type: 'image/jpeg' },
      { onProgress },
    );
  });

  it('sends one count, and only the fields the worker filled in', async () => {
    submitWork.mockResolvedValue({ id: TASK_ID, status: 'SUBMITTED' });

    await submissionRepository.submitWork(TASK_ID, {
      items: [],
      quantity: 12,
      note: null,
      photoUrl: 'https://bucket.s3/photo.jpg',
    });

    // The backend keeps the stored value of an omitted field and rejects unknown ones, such as the
    // completedQuantity it no longer takes.
    expect(submitWork).toHaveBeenCalledWith(
      TASK_ID,
      { acceptedQuantity: 12, customerSignatureUrl: 'https://bucket.s3/photo.jpg' },
      {},
    );
  });

  it('sends the pieces per order line, leaving out lines at zero, and the note', async () => {
    submitWork.mockResolvedValue({ id: TASK_ID, status: 'SUBMITTED' });

    await submissionRepository.submitWork(TASK_ID, {
      items: [
        {
          serviceId: 'svc-mend',
          orderLineId: 'line-1',
          serviceName: 'Mending',
          garmentDescription: 'Denim jacket',
          quantity: 120,
        },
        {
          serviceId: 'svc-rework',
          orderLineId: 'line-2',
          serviceName: 'Rework',
          garmentDescription: 'Denim jacket',
          quantity: 0,
        },
      ],
      quantity: 120,
      note: 'Two collars re-stitched.',
      photoUrl: 'https://bucket.s3/photo.jpg',
    });

    expect(submitWork).toHaveBeenCalledWith(
      TASK_ID,
      {
        items: [{ serviceId: 'svc-mend', orderLineId: 'line-1', acceptedQuantity: 120 }],
        customerSignatureUrl: 'https://bucket.s3/photo.jpg',
        workerNotes: 'Two collars re-stitched.',
      },
      {},
    );
  });

  it('omits customerSignatureUrl when submitting a photo-free sample task', async () => {
    submitWork.mockResolvedValue({ id: TASK_ID, status: 'SUBMITTED' });

    await submissionRepository.submitWork(TASK_ID, {
      items: [],
      quantity: 10,
      note: 'Sample pieces completed.',
      photoUrl: null,
    });

    expect(submitWork).toHaveBeenCalledWith(
      TASK_ID,
      {
        acceptedQuantity: 10,
        workerNotes: 'Sample pieces completed.',
      },
      {},
    );
  });

  it('rejects an upload response without a URL as a non-retryable error', async () => {
    uploadPhoto.mockResolvedValue({ location: 'somewhere' });

    const error: unknown = await submissionRepository
      .uploadPhoto(TASK_ID, 'file:///docs/sub-1.jpg')
      .catch((caught: unknown) => caught);

    expect(isApiError(error) && error.isRetryable).toBe(false);
  });
});
