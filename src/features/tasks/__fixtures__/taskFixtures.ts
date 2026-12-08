import type { Task } from '../types';

/** A task with sensible defaults for tests; override what the test is about. */
export function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 'task-1',
    type: 'ORDER',
    title: 'Mending',
    garment: { description: 'Denim jacket', color: 'Indigo', size: 'M, L, XL', styleNumber: null },
    status: 'ASSIGNED',
    dueDate: '2026-10-22',
    latestSubmission: null,
    review: null,
    instructions: null,
    serviceName: 'Mending',
    orderNumber: 'ORD-2026-0142',
    productionNumber: null,
    customerName: 'Lanka Apparel Ltd',
    location: 'Biyagama',
    acceptedAt: null,
    payout: { unitRate: 18, accepted: 0 },
    rejectionReason: null,
    workLines: [
      {
        orderLineId: 'line-1',
        serviceId: 'service-mending',
        serviceName: 'Mending',
        garmentDescription: 'Denim jacket',
        unitRate: 18,
      },
    ],
    workItems: [],
    allowance: null,
    ...overrides,
  };
}
