import { migrateUploadQueue } from '../uploadQueueStore';

const V1_ITEM = {
  id: 'sub-1',
  taskId: 'task-1',
  ownerId: 'user-1',
  taskTitle: 'Mending · 120 garments',
  taskDueDate: '2026-10-22',
  photoName: 'sub-1.jpg',
  photoUrl: null,
  completedQuantity: 120,
  acceptedQuantity: null,
  note: null,
  createdAt: '2026-10-22T08:00:00.000Z',
  status: 'queued',
  attempts: 0,
  nextAttemptAt: null,
  lastError: null,
};

describe('migrateUploadQueue', () => {
  it('turns the old completed / accepted counts into a single total', () => {
    const migrated = migrateUploadQueue({ items: [V1_ITEM], lastSyncedAt: null }, 1) as {
      items: Record<string, unknown>[];
    };
    const item = migrated.items[0];
    expect(item).toMatchObject({ items: [], quantity: 120, status: 'queued' });
    expect(item).not.toHaveProperty('completedQuantity');
    expect(item).not.toHaveProperty('acceptedQuantity');
  });

  it('prefers the accepted count when the worker gave one', () => {
    const migrated = migrateUploadQueue({ items: [{ ...V1_ITEM, acceptedQuantity: 118 }] }, 1) as {
      items: Record<string, unknown>[];
    };
    expect(migrated.items[0]).toMatchObject({ quantity: 118 });
  });

  it('queues again an item the new backend refused only for the old field', () => {
    const failed = {
      ...V1_ITEM,
      status: 'failed',
      attempts: 1,
      lastError: {
        type: 'validation',
        message: 'property completedQuantity should not exist',
        retryable: false,
      },
    };
    const migrated = migrateUploadQueue({ items: [failed] }, 1) as {
      items: Record<string, unknown>[];
    };
    expect(migrated.items[0]).toMatchObject({ status: 'queued', attempts: 0, lastError: null });
  });

  it('leaves current state alone', () => {
    const state = { items: [], lastSyncedAt: '2026-10-22T09:00:00.000Z' };
    expect(migrateUploadQueue(state, 2)).toBe(state);
  });
});
