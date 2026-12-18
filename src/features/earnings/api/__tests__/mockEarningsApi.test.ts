import { expensesResponseSchema, salaryResponseSchema } from '../../data/dto';
import { mockEarningsApi } from '../mockEarningsApi';

jest.mock('@/features/auth', () => ({
  getSessionUser: () => ({ id: 'e1', employeeId: 'user00006', role: 'EMPLOYEE', phone: null }),
}));
// The barrel pulls in the session and Sentry; the salary mock only needs the mock tasks.
jest.mock('@/features/tasks', () => ({
  listMockTasks: jest.requireActual<{ listMockTasks: () => unknown[] }>(
    '@/features/tasks/api/mockTasksApi',
  ).listMockTasks,
}));
jest.mock('@/shared/api/mock', () => ({
  ...jest.requireActual<object>('@/shared/api/mock'),
  mockDelay: () => Promise.resolve(),
}));

describe('mockEarningsApi', () => {
  it("sums the mock tasks' reviewed work exactly as the backend does", async () => {
    const payload = salaryResponseSchema.parse(await mockEarningsApi.getSalary());
    const { salarySummary } = payload;
    expect(salarySummary.totalPaid).toBe(10000);
    expect(salarySummary.remainingBalance).toBe(
      Math.max(0, salarySummary.totalEarned - salarySummary.totalPaid),
    );
    expect(salarySummary.totalEarned).toBeGreaterThan(20000);
    expect(payload.acceptedAssignments.length).toBeGreaterThan(0);
  });

  it('lists one row per reviewed item and the allowance totals', async () => {
    const payload = salaryResponseSchema.parse(await mockEarningsApi.getSalary());
    expect(payload.expenseSummary?.totalGiven).toBeGreaterThan(0);
    expect(payload.expenseSummary?.pendingCount).toBeGreaterThan(0);
    expect(payload.expenseSummary?.totalPending).toBeGreaterThan(0);
  });

  it('lists reviewed ORDER work only: sample jobs are allowances on backend dev', async () => {
    const payload = salaryResponseSchema.parse(await mockEarningsApi.getSalary());
    const types = payload.acceptedAssignments.map((row) => (row as { taskType?: string }).taskType);
    expect(types.every((type) => type === 'ORDER')).toBe(true);
  });

  it('says what each allowance is for', async () => {
    const payload = expensesResponseSchema.parse(await mockEarningsApi.getExpenses());
    const sources = payload.expenses.map(
      (expense) => (expense as { sourceType?: string }).sourceType,
    );
    expect(sources.every((source) => source === 'ORDER' || source === 'SAMPLE')).toBe(true);
  });

  it('serves the allowances newest first', async () => {
    const payload = expensesResponseSchema.parse(await mockEarningsApi.getExpenses());
    const dates = payload.expenses.map(
      (expense) => (expense as { expenseDate: string }).expenseDate,
    );
    expect(dates).toEqual([...dates].sort().reverse());
  });
});
