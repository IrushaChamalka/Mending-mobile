import type { TaskStatus } from '../../types';
import {
  acceptLocally,
  applyPendingAccepts,
  canAcceptTask,
  canSubmitTask,
  canSubmitTaskOn,
  getProgressCounts,
  isBeforeTaskDay,
  isOverdue,
  submitLocally,
  type ConfirmedSubmission,
} from '../taskRules';

import { makeTask } from '../../__fixtures__/taskFixtures';

describe('canAcceptTask and canSubmitTask', () => {
  it.each<[TaskStatus, boolean, boolean]>([
    ['ASSIGNED', true, false],
    ['ACCEPTED', false, true],
    ['IN_PROGRESS', false, true],
    ['SUBMITTED', false, false],
    ['REVIEWED', false, false],
    ['REJECTED', false, false],
    ['CANCELLED', false, false],
  ])('%s: accept %s, submit %s', (status, accept, submit) => {
    expect(canAcceptTask({ status })).toBe(accept);
    expect(canSubmitTask({ status })).toBe(submit);
  });
});

describe('isBeforeTaskDay and canSubmitTaskOn', () => {
  const today = '2026-10-22';

  it('holds a submission until the task’s day, as the backend does', () => {
    const tomorrow = makeTask({ status: 'ACCEPTED', dueDate: '2026-10-23' });
    expect(isBeforeTaskDay(tomorrow, today)).toBe(true);
    expect(canSubmitTaskOn(tomorrow, today)).toBe(false);
  });

  it('allows today’s and earlier days’ accepted work', () => {
    expect(canSubmitTaskOn(makeTask({ status: 'ACCEPTED', dueDate: today }), today)).toBe(true);
    expect(canSubmitTaskOn(makeTask({ status: 'ACCEPTED', dueDate: '2026-10-20' }), today)).toBe(
      true,
    );
  });

  it('still needs a submittable status', () => {
    expect(canSubmitTaskOn(makeTask({ status: 'SUBMITTED', dueDate: today }), today)).toBe(false);
  });
});

describe('isOverdue', () => {
  const today = '2026-10-22';

  it('flags open work from an earlier day', () => {
    expect(isOverdue(makeTask({ status: 'ACCEPTED', dueDate: '2026-10-21' }), today)).toBe(true);
  });

  it("does not flag today's work", () => {
    expect(isOverdue(makeTask({ status: 'ASSIGNED', dueDate: today }), today)).toBe(false);
  });

  it('does not flag submitted or reviewed work', () => {
    expect(isOverdue(makeTask({ status: 'SUBMITTED', dueDate: '2026-10-01' }), today)).toBe(false);
    expect(isOverdue(makeTask({ status: 'REVIEWED', dueDate: '2026-10-01' }), today)).toBe(false);
  });
});

describe('acceptLocally and applyPendingAccepts', () => {
  it('accepts an assigned task', () => {
    expect(acceptLocally(makeTask(), '2026-10-22T08:00:00.000Z')).toMatchObject({
      status: 'ACCEPTED',
      acceptedAt: '2026-10-22T08:00:00.000Z',
    });
  });

  it('leaves tasks in other states untouched', () => {
    const submitted = makeTask({ status: 'SUBMITTED' });
    expect(acceptLocally(submitted, '2026-10-22T08:00:00.000Z')).toBe(submitted);
  });

  it('overlays pending accepts and keeps the other tasks as they were', () => {
    const pendingTask = makeTask({ id: 'a' });
    const otherTask = makeTask({ id: 'b' });
    const result = applyPendingAccepts(
      [pendingTask, otherTask],
      new Map([['a', { acceptedAt: '2026-10-22T08:00:00.000Z' }]]),
    );
    expect(result[0]?.status).toBe('ACCEPTED');
    expect(result[1]).toBe(otherTask);
  });
});

describe('submitLocally', () => {
  const confirmed: ConfirmedSubmission = {
    quantity: 120,
    items: [
      {
        orderLineId: 'line-1',
        serviceName: 'Mending',
        garmentDescription: 'Denim jacket',
        quantity: 120,
      },
    ],
    note: 'Two collars re-stitched.',
    photoUrl: 'https://bucket.s3/photo.jpg',
    submittedAt: '2026-10-22T09:00:00.000Z',
  };

  it('shows the confirmed submission until the list is refetched', () => {
    const task = submitLocally(makeTask({ status: 'ACCEPTED' }), confirmed);

    expect(task.status).toBe('SUBMITTED');
    expect(task.latestSubmission).toEqual({
      photoUrl: confirmed.photoUrl,
      note: confirmed.note,
      submittedAt: confirmed.submittedAt,
      quantity: 120,
    });
    expect(task.workItems).toEqual([
      {
        id: 'task-1-submitted-0',
        serviceName: 'Mending',
        garmentDescription: 'Denim jacket',
        quantity: 120,
        amount: 2160,
      },
    ]);
    expect(task.payout.accepted).toBe(2160);
  });

  it('leaves the value unknown when a line’s rate is hidden', () => {
    const task = submitLocally(
      makeTask({
        status: 'ACCEPTED',
        payout: { unitRate: null, accepted: null },
        workLines: [
          {
            orderLineId: 'line-1',
            serviceId: 'service-mending',
            serviceName: 'Mending',
            garmentDescription: 'Denim jacket',
            unitRate: null,
          },
        ],
      }),
      confirmed,
    );
    expect(task.workItems[0]?.amount).toBeNull();
    expect(task.payout.accepted).toBeNull();
  });

  it('values a sample job at its flat rate once any piece is done', () => {
    const sample = makeTask({
      type: 'SAMPLE',
      status: 'ACCEPTED',
      payout: { unitRate: 1500, accepted: 0 },
      workLines: [],
    });
    expect(submitLocally(sample, { ...confirmed, items: [], quantity: 6 }).payout.accepted).toBe(
      1500,
    );
  });

  it('keeps what the server keeps when the note was left empty (API_CONTRACT Gap 18)', () => {
    const task = submitLocally(
      makeTask({ status: 'ACCEPTED', instructions: 'Check the cuffs first.' }),
      { ...confirmed, note: null },
    );

    // The backend keeps the stored note, which before a submission is the assigner's.
    expect(task.latestSubmission?.note).toBe('Check the cuffs first.');
    expect(task.instructions).toBeNull();
  });
});

describe('getProgressCounts', () => {
  it('shows the submitted pieces until the work is reviewed', () => {
    const task = makeTask({
      status: 'SUBMITTED',
      latestSubmission: {
        photoUrl: null,
        note: null,
        submittedAt: '2026-10-22T10:00:00.000Z',
        quantity: 58,
      },
    });
    expect(getProgressCounts(task)).toEqual({ done: 58, accepted: null });
  });

  it('shows only the approved count once reviewed, because review replaces the submitted one', () => {
    const task = makeTask({
      status: 'REVIEWED',
      review: { reviewedAt: null, notes: null, acceptedQuantity: 52 },
    });
    expect(getProgressCounts(task)).toEqual({ done: null, accepted: 52 });
  });

  it('is zero before anything is submitted', () => {
    expect(getProgressCounts(makeTask())).toEqual({ done: 0, accepted: null });
  });
});
