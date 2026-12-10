/**
 * Mock tasks api for EXPO_PUBLIC_USE_MOCK_API=true. The orders, customers and quantities mirror the
 * designs' sample data, in the my-tasks shape of backend 38cf43c (catalog options, submitted items,
 * daily allowances, a sample job, and tasks whose prices the admin hides). Dates are relative to
 * today so the list always looks current. State lives in memory and resets when the app restarts.
 */
import { endpoints } from '@/shared/api/endpoints';
import { mockApiError, mockDelay } from '@/shared/api/mock';
import { shiftCalendarDate, todayCalendarDate } from '@/shared/utils/date';
import { roundToCents } from '@/shared/utils/number';

import type {
  AssignmentItemDto,
  CatalogOptionDto,
  DailyAssignmentDto,
  MyTaskDto,
  MyTasksResponseDto,
  TaskDailyExpenseDto,
} from '../data/dto';

import type { TasksApi } from './tasksApi';

const HOUR_MS = 60 * 60 * 1000;
const MOCK_EMPLOYEE_ID = 'e0f76534-2109-4d45-a4aa-3456789012de';
const MOCK_SUPERVISOR_ID = 'd9e65423-1098-4c34-b3ff-2345678901cd';

/** A signed tally sheet, like the data: URIs the backend seed stores as submitted photos. */
const MOCK_SHEET_PHOTO =
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 200"><rect width="300" height="200" fill="%23f8fafc"/><path d="M30 40h240M30 80h240M30 120h240M30 160h240" stroke="%23cbd5e1" stroke-width="2"/><path d="M40 185q40-30 80-5t90-10" fill="none" stroke="%230f172a" stroke-width="3"/></svg>';

function calendarDay(daysFromToday: number): string {
  return shiftCalendarDate(todayCalendarDate(), daysFromToday);
}

function calendarIso(daysFromToday: number): string {
  return `${calendarDay(daysFromToday)}T00:00:00.000Z`;
}

function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * HOUR_MS).toISOString();
}

type ServiceKey = 'mending' | 'coloring' | 'rework';

interface MockTaskSpec {
  key: string;
  orderNumber: string;
  customer: 'lanka' | 'island';
  service: ServiceKey;
  garment: { description: string; color: string | null; size: string | null };
  daysFromToday: number;
  status: MyTaskDto['status'];
  /** Pieces submitted; after review, pieces approved. */
  accepted?: number;
  /** The admin turned prices off for this task (`showPriceOnMobile: false`). */
  hidePrice?: boolean;
  allowance?: { amount: number; status: TaskDailyExpenseDto['status'] };
  notes?: string | null;
  reviewNotes?: string | null;
  rejectionReason?: string | null;
}

const CUSTOMERS = {
  lanka: {
    orderPrefix: '11111111-1111-4111-8111-',
    customerName: 'Lanka Apparel Ltd',
    location: 'Biyagama',
  },
  island: {
    orderPrefix: '33333333-3333-4333-8333-',
    customerName: 'Island Denim Co.',
    location: 'Internal workshop',
  },
} as const;

/** LKR per piece, as the seeded rate cards set them. */
const SERVICES: Record<
  ServiceKey,
  { id: string; serviceName: string; serviceCode: string; unitRate: number }
> = {
  mending: {
    id: '5e7a1c2e-0000-4000-8000-0000006d656e',
    serviceName: 'Mending',
    serviceCode: 'MEND',
    unitRate: 18,
  },
  coloring: {
    id: '5e7a1c2e-0000-4000-8000-0000000c6f6c',
    serviceName: 'Coloring',
    serviceCode: 'COLOR',
    unitRate: 32,
  },
  rework: {
    id: '5e7a1c2e-0000-4000-8000-000000726577',
    serviceName: 'Rework',
    serviceCode: 'REWORK',
    unitRate: 10,
  },
};

const denimJacket = { description: 'Denim jacket', color: 'Indigo', size: 'M, L, XL' };
const poloShirt = { description: 'Polo shirt', color: 'Navy', size: 'S, M, L' };

/** The designs' sample data (E 2.1, E 3.1, E 4.2), with dates relative to today. */
const MOCK_TASK_SPECS: readonly MockTaskSpec[] = [
  {
    key: '0142a',
    orderNumber: 'ORD-2026-0142',
    customer: 'lanka',
    service: 'mending',
    garment: denimJacket,
    daysFromToday: 0,
    status: 'ACCEPTED',
    allowance: { amount: 1500, status: 'GIVEN' },
    notes: 'Use matching indigo thread. Re-check button tension before packing.',
  },
  {
    key: '0138a',
    orderNumber: 'ORD-2026-0138',
    customer: 'island',
    service: 'coloring',
    garment: poloShirt,
    daysFromToday: -6,
    status: 'ACCEPTED',
    allowance: { amount: 1200, status: 'PENDING' },
  },
  {
    key: '0143a',
    orderNumber: 'ORD-2026-0143',
    customer: 'island',
    service: 'mending',
    garment: poloShirt,
    daysFromToday: 3,
    status: 'ASSIGNED',
    hidePrice: true,
  },
  {
    key: '0131a',
    orderNumber: 'ORD-2026-0131',
    customer: 'lanka',
    service: 'rework',
    garment: denimJacket,
    daysFromToday: 0,
    status: 'ASSIGNED',
    notes: 'Re-stitch the seams your supervisor marked.',
  },
  {
    key: '0142b',
    orderNumber: 'ORD-2026-0142',
    customer: 'lanka',
    service: 'mending',
    garment: denimJacket,
    daysFromToday: -1,
    status: 'SUBMITTED',
    accepted: 184,
    allowance: { amount: 1500, status: 'GIVEN' },
    notes: 'Six jackets need new buttons.',
  },
  {
    key: '0142c',
    orderNumber: 'ORD-2026-0142',
    customer: 'lanka',
    service: 'mending',
    garment: denimJacket,
    daysFromToday: -2,
    status: 'REVIEWED',
    accepted: 190,
    reviewNotes: 'Two pieces sent back for rework.',
  },
  {
    key: '0138b',
    orderNumber: 'ORD-2026-0138',
    customer: 'island',
    service: 'coloring',
    garment: poloShirt,
    daysFromToday: -3,
    status: 'REVIEWED',
    accepted: 160,
  },
  {
    key: '0138c',
    orderNumber: 'ORD-2026-0138',
    customer: 'island',
    service: 'coloring',
    garment: poloShirt,
    daysFromToday: -4,
    status: 'REVIEWED',
    accepted: 170,
  },
  {
    key: '0131b',
    orderNumber: 'ORD-2026-0131',
    customer: 'lanka',
    service: 'mending',
    garment: denimJacket,
    daysFromToday: -5,
    status: 'REVIEWED',
    accepted: 176,
  },
  {
    key: '0131c',
    orderNumber: 'ORD-2026-0131',
    customer: 'lanka',
    service: 'rework',
    garment: denimJacket,
    daysFromToday: -6,
    status: 'REVIEWED',
    accepted: 14,
  },
  {
    key: '0129a',
    orderNumber: 'ORD-2026-0129',
    customer: 'island',
    service: 'mending',
    garment: poloShirt,
    daysFromToday: -7,
    status: 'REJECTED',
    rejectionReason: 'On leave that day.',
  },
  {
    key: '0127a',
    orderNumber: 'ORD-2026-0127',
    customer: 'lanka',
    service: 'mending',
    garment: denimJacket,
    daysFromToday: -8,
    status: 'REVIEWED',
    accepted: 196,
  },
  {
    key: '0127b',
    orderNumber: 'ORD-2026-0127',
    customer: 'lanka',
    service: 'coloring',
    garment: poloShirt,
    daysFromToday: -9,
    status: 'REVIEWED',
    accepted: 148,
  },
];

/** A quotation's sample job: two lines, a flat job rate that the admin hides from the app. */
const MOCK_SAMPLE = {
  key: 'smp07',
  sampleNumber: 'SMP-2026-0007',
  quotationNumber: 'QT-2026-0031',
  customer: 'lanka' as const,
  daysFromToday: 0,
  status: 'ACCEPTED' as MyTaskDto['status'],
  /** Backend `jobSalary`: paid once for the job. */
  jobRate: 1500,
  lines: [
    { key: 'l1', serviceName: 'Mending', target: 6 },
    { key: 'l2', serviceName: 'Rework', target: 4 },
  ],
};

/** Stable uuid-shaped ids from a short key, so ids survive app restarts. */
function mockUuid(prefix: string, key: string): string {
  const hex = Array.from(key, (character) => character.charCodeAt(0).toString(16))
    .join('')
    .padEnd(12, '0')
    .slice(0, 12);
  return `${prefix}${hex}`;
}

function orderLineId(orderNumber: string, service: ServiceKey): string {
  return mockUuid('22222222-2222-4222-8222-', `${orderNumber.slice(-4)}${service}`);
}

/** Every service an order's tasks use is one line of that order, as the backend's catalog options. */
function catalogOptionsFor(orderNumber: string, hidePrice: boolean): CatalogOptionDto[] {
  const seen = new Set<ServiceKey>();
  const options: CatalogOptionDto[] = [];
  for (const spec of MOCK_TASK_SPECS) {
    if (spec.orderNumber !== orderNumber || seen.has(spec.service)) continue;
    seen.add(spec.service);
    const service = SERVICES[spec.service];
    options.push({
      orderLineId: orderLineId(orderNumber, spec.service),
      serviceId: service.id,
      serviceName: service.serviceName,
      serviceCode: service.serviceCode,
      garmentDescription: spec.garment.description,
      unitRate: hidePrice ? null : service.unitRate,
    });
  }
  return options;
}

function toItem(
  taskKey: string,
  option: CatalogOptionDto,
  quantity: number,
  rate: number,
  hidePrice: boolean,
): AssignmentItemDto {
  return {
    id: mockUuid('7a7a7a7a-0000-4000-8000-', `${taskKey}${option.orderLineId.slice(-4)}`),
    orderLineId: option.orderLineId,
    serviceId: option.serviceId,
    serviceName: option.serviceName,
    serviceCode: option.serviceCode,
    garmentDescription: option.garmentDescription,
    acceptedQuantity: quantity,
    unitEmployeeRate: hidePrice ? null : rate,
    earnedAmount: hidePrice ? null : roundToCents(quantity * rate),
    notes: null,
  };
}

function toAllowance(spec: MockTaskSpec, index: number): TaskDailyExpenseDto | null {
  if (!spec.allowance) return null;
  const day = calendarDay(spec.daysFromToday);
  return {
    id: mockUuid('e7e7e7e7-0000-4000-8000-', spec.key),
    expenseNumber: `EXP-${day.replace(/-/g, '')}-${String(index + 1).padStart(3, '0')}`,
    expenseDate: calendarIso(spec.daysFromToday),
    amount: spec.allowance.amount,
    currency: 'LKR',
    status: spec.allowance.status,
    givenAt: spec.allowance.status === 'GIVEN' ? `${day}T03:00:00.000Z` : null,
    isOverdue: spec.allowance.status === 'PENDING' && spec.daysFromToday <= 0,
  };
}

function buildTask(spec: MockTaskSpec, index: number): MyTaskDto {
  const customer = CUSTOMERS[spec.customer];
  const service = SERVICES[spec.service];
  const hidePrice = spec.hidePrice === true;
  const accepted = spec.accepted ?? 0;
  const isAccepted = spec.status !== 'ASSIGNED' && spec.status !== 'REJECTED';
  const isSubmitted = spec.status === 'SUBMITTED' || spec.status === 'REVIEWED';
  const hoursAfterDayStart = -spec.daysFromToday * 24;
  const catalogOptions = catalogOptionsFor(spec.orderNumber, hidePrice);
  const ownLine = catalogOptions.find(
    (option) => option.orderLineId === orderLineId(spec.orderNumber, spec.service),
  );
  const items =
    isSubmitted && ownLine
      ? [toItem(spec.key, ownLine, accepted, service.unitRate, hidePrice)]
      : [];
  const unitRate = hidePrice ? null : service.unitRate;
  return {
    assignmentId: mockUuid('4f6a1c2e-8b3d-4e5f-9a1b-', spec.key),
    prdNumber: `PRD-${calendarDay(spec.daysFromToday).replace(/-/g, '')}-${String(index + 1).padStart(3, '0')}`,
    taskType: 'ORDER',
    orderId: mockUuid(customer.orderPrefix, spec.orderNumber.slice(-4)),
    orderNumber: spec.orderNumber,
    customerName: customer.customerName,
    location: customer.location,
    showPriceOnMobile: !hidePrice,
    catalogOptions,
    items,
    dailyExpense: toAllowance(spec, index),
    orderLine: {
      orderLineId: orderLineId(spec.orderNumber, spec.service),
      lineNumber: 1,
      garmentDescription: spec.garment.description,
      serviceName: service.serviceName,
      serviceCode: service.serviceCode,
      color: spec.garment.color,
      size: spec.garment.size,
      styleNumber: null,
      unitRate,
    },
    unitRate,
    acceptedPayout: hidePrice ? null : roundToCents(accepted * service.unitRate),
    assignmentDate: calendarIso(spec.daysFromToday),
    acceptedAt: isAccepted ? hoursAgo(hoursAfterDayStart + 2) : null,
    acceptedQuantity: accepted,
    customerSignatureUrl: isSubmitted ? MOCK_SHEET_PHOTO : null,
    status: spec.status,
    notes: spec.notes ?? null,
    reviewNotes: spec.reviewNotes ?? null,
    submittedAt: isSubmitted ? hoursAgo(hoursAfterDayStart - 8) : null,
    reviewedAt: spec.status === 'REVIEWED' ? hoursAgo(hoursAfterDayStart - 20) : null,
    rejectedAt: spec.status === 'REJECTED' ? hoursAgo(hoursAfterDayStart + 1) : null,
    rejectionReason: spec.rejectionReason ?? null,
  };
}

function buildSampleTask(): MyTaskDto {
  const customer = CUSTOMERS[MOCK_SAMPLE.customer];
  const quotationId = mockUuid('44444444-4444-4444-8444-', MOCK_SAMPLE.quotationNumber.slice(-4));
  const firstLine = MOCK_SAMPLE.lines[0];
  return {
    assignmentId: mockUuid('4f6a1c2e-8b3d-4e5f-9a1b-', MOCK_SAMPLE.key),
    taskType: 'SAMPLE',
    sampleNumber: MOCK_SAMPLE.sampleNumber,
    orderId: quotationId,
    orderNumber: MOCK_SAMPLE.sampleNumber,
    quotationId,
    quotationNumber: MOCK_SAMPLE.quotationNumber,
    customerName: customer.customerName,
    location: 'Sample Stage',
    showPriceOnMobile: false,
    orderLine: {
      orderLineId: mockUuid(
        '55555555-5555-4555-8555-',
        `${MOCK_SAMPLE.key}${firstLine?.key ?? ''}`,
      ),
      lineNumber: 1,
      garmentDescription: 'Denim jacket',
      serviceName: MOCK_SAMPLE.lines.map((line) => line.serviceName).join(', '),
      serviceCode: 'SAMPLE',
      color: 'Indigo',
      size: 'M',
      styleNumber: null,
      unitRate: null,
    },
    lines: MOCK_SAMPLE.lines.map((line) => ({
      id: mockUuid('66666666-6666-4666-8666-', `${MOCK_SAMPLE.key}${line.key}`),
      quotationLineId: mockUuid('55555555-5555-4555-8555-', `${MOCK_SAMPLE.key}${line.key}`),
      serviceName: line.serviceName,
      acceptedQuantity: 0,
    })),
    unitRate: null,
    acceptedPayout: null,
    assignmentDate: calendarIso(MOCK_SAMPLE.daysFromToday),
    acceptedAt: hoursAgo(1),
    acceptedQuantity: 0,
    customerSignatureUrl: null,
    status: MOCK_SAMPLE.status,
    notes: 'Sample for the customer’s approval: match the stitch density of the reference piece.',
    reviewNotes: null,
    submittedAt: null,
    reviewedAt: null,
    rejectedAt: null,
    rejectionReason: null,
  };
}

function createMockTasks(): MyTaskDto[] {
  return [...MOCK_TASK_SPECS.map(buildTask), buildSampleTask()];
}

let mockTasks: MyTaskDto[] | null = null;

function tasks(): MyTaskDto[] {
  mockTasks ??= createMockTasks();
  return mockTasks;
}

function copyTask(task: MyTaskDto): MyTaskDto {
  return {
    ...task,
    orderLine: { ...task.orderLine },
    catalogOptions: task.catalogOptions?.map((option) => ({ ...option })),
    items: task.items?.map((item) => ({ ...item })),
    dailyExpense: task.dailyExpense ? { ...task.dailyExpense } : task.dailyExpense,
    lines: task.lines?.map((line) => ({ ...line })),
  };
}

/** Mock mode only: the mock tasks as the server holds them, for mocks that derive from them (salary). */
export function listMockTasks(): MyTaskDto[] {
  return tasks().map(copyTask);
}

function toDailyAssignment(task: MyTaskDto): DailyAssignmentDto {
  return {
    id: task.assignmentId,
    status: task.status,
    acceptedAt: task.acceptedAt,
    taskType: task.taskType,
    orderId: task.orderId,
    orderLineId: task.orderLine.orderLineId,
    employeeId: MOCK_EMPLOYEE_ID,
    assignmentDate: task.assignmentDate,
    acceptedQuantity: task.acceptedQuantity,
    customerSignatureUrl: task.customerSignatureUrl,
    workerNotes: task.notes,
    submittedAt: task.submittedAt,
    reviewNotes: task.reviewNotes,
    reviewedById: task.reviewedAt ? MOCK_SUPERVISOR_ID : null,
    reviewedAt: task.reviewedAt,
    assignedById: MOCK_SUPERVISOR_ID,
    createdAt: task.assignmentDate,
    updatedAt: new Date().toISOString(),
  };
}

export const mockTasksApi: TasksApi = {
  async getMyTasks(): Promise<MyTasksResponseDto> {
    await mockDelay();
    const all = tasks();
    return { date: todayCalendarDate(), totalTasks: all.length, tasks: all.map(copyTask) };
  },

  async acceptTask(taskId: string): Promise<DailyAssignmentDto> {
    await mockDelay();
    const request = { method: 'PATCH', url: endpoints.tasks.accept(taskId) };
    const task = tasks().find((candidate) => candidate.assignmentId === taskId);
    if (!task) throw mockApiError(404, `Daily assignment "${taskId}" not found`, request);
    if (task.status === 'ASSIGNED') {
      task.status = 'ACCEPTED';
      task.acceptedAt = new Date().toISOString();
    } else if (task.status !== 'ACCEPTED' && task.status !== 'IN_PROGRESS') {
      throw mockApiError(400, `Cannot accept task with status ${task.status}`, request);
    }
    return toDailyAssignment(task);
  },
};

/** The body of submit-work, as the mock reads it. */
export interface MockSubmission {
  items: readonly { serviceId: string; orderLineId?: string; acceptedQuantity: number }[];
  acceptedQuantity: number | null;
  note: string | null;
}

/** Splits a sample job's count over its lines like the backend: each line up to its target, the rest on the last. */
function allocateSampleLines(task: MyTaskDto, total: number): void {
  let remaining = Math.max(0, total);
  const lines = task.lines ?? [];
  lines.forEach((line, index) => {
    const target = MOCK_SAMPLE.lines[index]?.target ?? 0;
    const share = index === lines.length - 1 ? remaining : Math.min(remaining, target);
    remaining -= share;
    line.acceptedQuantity = share;
  });
}

/** Records an ORDER task's pieces per catalog line, as submit-work does (backend 38cf43c). */
function recordOrderItems(task: MyTaskDto, submission: MockSubmission, url: string): void {
  const options = task.catalogOptions ?? [];
  const showPrice = task.showPriceOnMobile !== false;
  const requested =
    submission.items.length > 0
      ? submission.items
      : [
          {
            serviceId: options[0]?.serviceId ?? '',
            orderLineId: task.orderLine.orderLineId,
            acceptedQuantity: submission.acceptedQuantity ?? 0,
          },
        ];
  const items = requested.map((request) => {
    const option =
      options.find((candidate) => candidate.orderLineId === request.orderLineId) ??
      options.find((candidate) => candidate.serviceId === request.serviceId);
    if (!option) {
      throw mockApiError(404, `Catalog service with ID "${request.serviceId}" not found`, {
        method: 'POST',
        url,
      });
    }
    const rate =
      Object.values(SERVICES).find((service) => service.id === option.serviceId)?.unitRate ?? 0;
    return toItem(task.assignmentId.slice(-5), option, request.acceptedQuantity, rate, !showPrice);
  });
  const total = items.reduce((sum, item) => sum + item.acceptedQuantity, 0);
  if (total <= 0) {
    throw mockApiError(
      400,
      'Total accepted quantity across submitted catalog items must be greater than 0.',
      { method: 'POST', url },
    );
  }
  task.items = items;
  task.acceptedQuantity = total;
  task.acceptedPayout = showPrice
    ? roundToCents(items.reduce((sum, item) => sum + (item.earnedAmount ?? 0), 0))
    : null;
}

/**
 * Mock mode only: records a submission on the mock tasks, as submit-work does on the backend, and
 * returns the DailyAssignment DTO the backend would send.
 */
export function recordMockSubmission(
  taskId: string,
  submission: MockSubmission,
): DailyAssignmentDto {
  const url = endpoints.submission.submitWork(taskId);
  const task = tasks().find((candidate) => candidate.assignmentId === taskId);
  if (!task) {
    throw mockApiError(404, `Daily assignment "${taskId}" not found`, { method: 'POST', url });
  }
  const day = task.assignmentDate.slice(0, 10);
  if (day > todayCalendarDate()) {
    throw mockApiError(
      400,
      `Cannot submit work for future assignment date (${day}). Submissions are only permitted on or after the assigned date.`,
      { method: 'POST', url },
    );
  }
  if (task.status !== 'ACCEPTED' && task.status !== 'IN_PROGRESS') {
    const conflicts: Partial<Record<MyTaskDto['status'], string>> = {
      ASSIGNED: 'This assignment must be accepted before submitting work.',
      SUBMITTED: 'Work has already been submitted for this assignment and is awaiting review.',
      REVIEWED: 'This assignment has already been reviewed and approved. It cannot be resubmitted.',
    };
    throw mockApiError(
      409,
      conflicts[task.status] ?? `Cannot submit work for an assignment with status ${task.status}.`,
      { method: 'POST', url },
    );
  }
  if (task.taskType === 'SAMPLE') {
    const total = submission.acceptedQuantity ?? 0;
    allocateSampleLines(task, total);
    task.acceptedQuantity = total;
  } else {
    recordOrderItems(task, submission, url);
  }
  task.status = 'SUBMITTED';
  task.notes = submission.note ?? task.notes;
  task.customerSignatureUrl = MOCK_SHEET_PHOTO;
  task.submittedAt = new Date().toISOString();
  return toDailyAssignment(task);
}
