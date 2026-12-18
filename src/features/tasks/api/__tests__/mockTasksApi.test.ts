import { settleWithTimers } from '@/test-utils/timers';

import { myTaskSchema, myTasksResponseSchema, type MyTaskDto } from '../../data/dto';
import { mockTasksApi, recordMockSubmission } from '../mockTasksApi';

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

async function loadTasks(): Promise<MyTaskDto[]> {
  const payload = await settleWithTimers(mockTasksApi.getMyTasks());
  return myTasksResponseSchema.parse(payload).tasks.map((task) => myTaskSchema.parse(task));
}

describe('mockTasksApi', () => {
  it('returns backend-shaped tasks in every status the backend produces', async () => {
    const statuses = (await loadTasks()).map((task) => task.status);
    expect(new Set(statuses)).toEqual(
      new Set(['ASSIGNED', 'ACCEPTED', 'SUBMITTED', 'REVIEWED', 'REJECTED']),
    );
  });

  it('accepts an assigned task, like the backend', async () => {
    const assigned = (await loadTasks()).find((task) => task.status === 'ASSIGNED');
    expect(assigned).toBeDefined();
    if (!assigned) return;

    await expect(
      settleWithTimers(mockTasksApi.acceptTask(assigned.assignmentId)),
    ).resolves.toMatchObject({ id: assigned.assignmentId, status: 'ACCEPTED' });
    const after = (await loadTasks()).find((task) => task.assignmentId === assigned.assignmentId);
    expect(after?.status).toBe('ACCEPTED');
  });

  it('refuses to accept a submitted task with the backend message', async () => {
    const submitted = (await loadTasks()).find((task) => task.status === 'SUBMITTED');
    if (!submitted) throw new Error('fixture missing a submitted task');

    await expect(
      settleWithTimers(mockTasksApi.acceptTask(submitted.assignmentId)),
    ).rejects.toMatchObject({
      type: 'validation',
      message: 'Cannot accept task with status SUBMITTED.',
    });
  });

  it('answers 404 for an unknown task', async () => {
    await expect(settleWithTimers(mockTasksApi.acceptTask('missing'))).rejects.toMatchObject({
      type: 'notFound',
    });
  });

  it('has a sample job, a task with hidden prices and a task with an allowance', async () => {
    const tasks = await loadTasks();
    expect(tasks.some((task) => task.taskType === 'SAMPLE' && (task.lines?.length ?? 0) > 0)).toBe(
      true,
    );
    expect(tasks.some((task) => task.showPriceOnMobile === false && task.unitRate === null)).toBe(
      true,
    );
    expect(tasks.some((task) => task.dailyExpense?.status === 'GIVEN')).toBe(true);
  });

  it('lists only the assigned services, with their items created at 0 pieces (backend dev)', async () => {
    const tasks = await loadTasks();
    const open = tasks.find((task) => task.taskType === 'ORDER' && task.status === 'ACCEPTED');
    expect(open?.catalogOptions).toHaveLength(1);
    expect(open?.items?.map((item) => item.acceptedQuantity)).toEqual([0]);
  });

  it('records an order task’s pieces per catalog line, like submit-work', async () => {
    const open = (await loadTasks()).find(
      (task) => task.taskType === 'ORDER' && task.status === 'ACCEPTED',
    );
    const line = open?.catalogOptions?.[0];
    if (!open || !line) throw new Error('fixture missing an accepted order task');

    recordMockSubmission(open.assignmentId, {
      items: [{ serviceId: line.serviceId, orderLineId: line.orderLineId, acceptedQuantity: 40 }],
      acceptedQuantity: null,
      note: null,
      hasPhoto: true,
    });

    const after = (await loadTasks()).find((task) => task.assignmentId === open.assignmentId);
    expect(after).toMatchObject({ status: 'SUBMITTED', acceptedQuantity: 40 });
    expect(after?.items).toHaveLength(1);
  });

  it('refuses an order submission without any pieces, like the backend', async () => {
    const open = (await loadTasks()).find(
      (task) => task.taskType === 'ORDER' && task.status === 'ACCEPTED',
    );
    if (!open) throw new Error('fixture missing an accepted order task');
    expect(() =>
      recordMockSubmission(open.assignmentId, {
        items: [],
        acceptedQuantity: 0,
        note: null,
        hasPhoto: true,
      }),
    ).toThrow('Total accepted quantity across submitted catalog items must be greater than 0.');
  });

  it('takes a sample job’s single count and spreads it over its lines', async () => {
    const sample = (await loadTasks()).find((task) => task.taskType === 'SAMPLE');
    if (!sample) throw new Error('fixture missing a sample job');

    recordMockSubmission(sample.assignmentId, {
      items: [],
      acceptedQuantity: 9,
      note: null,
      hasPhoto: false,
    });

    const after = (await loadTasks()).find((task) => task.assignmentId === sample.assignmentId);
    expect(after?.acceptedQuantity).toBe(9);
    // Backend dev takes a sample job without a photo.
    expect(after?.customerSignatureUrl).toBeNull();
    expect(after?.lines?.reduce((sum, line) => sum + line.acceptedQuantity, 0)).toBe(9);
  });

  it('refuses a submission before the task’s day', async () => {
    const future = (await loadTasks()).find(
      (task) => task.assignmentDate.slice(0, 10) > new Date().toISOString().slice(0, 10),
    );
    if (!future) throw new Error('fixture missing a future task');
    expect(() =>
      recordMockSubmission(future.assignmentId, {
        items: [],
        acceptedQuantity: 5,
        note: null,
        hasPhoto: true,
      }),
    ).toThrow(/Cannot submit work for future assignment date/);
  });
});
