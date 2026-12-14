import { toTask } from '../taskMapper';

import { makeTaskDto } from '../../__fixtures__/taskDtoFixtures';

describe('toTask', () => {
  it('maps an assigned task, keeping the working day as a calendar date', () => {
    expect(toTask(makeTaskDto({ notes: 'Start with the collars.' }))).toEqual({
      id: '33333333-3333-4333-8333-333333333333',
      type: 'ORDER',
      title: 'Mending & Stitch Repair',
      garment: {
        description: "Men's Formal Shirts",
        color: 'Blue / Navy Stripe',
        size: 'M - 15.5',
        styleNumber: 'BS-4902',
      },
      status: 'ASSIGNED',
      dueDate: '2026-10-20',
      latestSubmission: null,
      review: null,
      instructions: 'Start with the collars.',
      serviceName: 'Mending & Stitch Repair',
      orderNumber: 'ORD-2026-0142',
      productionNumber: 'PRD-20261020-001',
      customerName: 'Lanka Apparel Ltd',
      location: 'Biyagama factory',
      acceptedAt: null,
      payout: { unitRate: 18, accepted: 0 },
      rejectionReason: null,
      workLines: [
        {
          orderLineId: '22222222-2222-4222-8222-222222222222',
          serviceId: '44444444-4444-4444-8444-444444444444',
          serviceName: 'Mending & Stitch Repair',
          garmentDescription: "Men's Formal Shirts",
          unitRate: 18,
        },
      ],
      workItems: [],
      allowance: null,
    });
  });

  it('reads a task the backend sent before 38cf43c fields existed as an ORDER without lines', () => {
    const task = toTask(
      makeTaskDto({
        taskType: undefined,
        prdNumber: undefined,
        showPriceOnMobile: undefined,
        catalogOptions: undefined,
        items: undefined,
        dailyExpense: undefined,
        acceptedPayout: undefined,
      }),
    );
    expect(task.type).toBe('ORDER');
    expect(task.workLines).toEqual([]);
    expect(task.payout).toEqual({ unitRate: 18, accepted: null });
    expect(task.productionNumber).toBeNull();
  });

  it('hides every rate and payout when the admin turns prices off', () => {
    const task = toTask(
      makeTaskDto({
        showPriceOnMobile: false,
        unitRate: null,
        acceptedPayout: null,
        orderLine: { ...makeTaskDto().orderLine, unitRate: null },
        catalogOptions: [
          {
            orderLineId: '22222222-2222-4222-8222-222222222222',
            serviceId: '44444444-4444-4444-8444-444444444444',
            serviceName: 'Mending & Stitch Repair',
            unitRate: null,
          },
        ],
      }),
    );
    expect(task.payout).toEqual({ unitRate: null, accepted: null });
    expect(task.workLines[0]?.unitRate).toBeNull();
  });

  it('keeps the decline reason', () => {
    const task = toTask(
      makeTaskDto({
        status: 'REJECTED',
        rejectedAt: '2026-10-20T06:00:00.000Z',
        rejectionReason: ' On leave. ',
      }),
    );
    expect(task.rejectionReason).toBe('On leave.');
  });

  it('reads the note as the worker note once submitted, with the pieces per service', () => {
    const task = toTask(
      makeTaskDto({
        status: 'SUBMITTED',
        acceptedQuantity: 136,
        acceptedPayout: 2448,
        notes: 'Two pieces need another dye pass.',
        customerSignatureUrl: 'https://bucket.s3.amazonaws.com/sheet.jpg',
        submittedAt: '2026-10-20T14:30:00.000Z',
        items: [
          {
            id: 'item-1',
            orderLineId: '22222222-2222-4222-8222-222222222222',
            serviceId: '44444444-4444-4444-8444-444444444444',
            serviceName: 'Mending & Stitch Repair',
            serviceCode: 'MEND',
            garmentDescription: "Men's Formal Shirts",
            acceptedQuantity: 136,
            unitEmployeeRate: 18,
            earnedAmount: 2448,
            notes: null,
          },
        ],
      }),
    );
    expect(task.instructions).toBeNull();
    expect(task.latestSubmission).toEqual({
      photoUrl: 'https://bucket.s3.amazonaws.com/sheet.jpg',
      note: 'Two pieces need another dye pass.',
      submittedAt: '2026-10-20T14:30:00.000Z',
      quantity: 136,
    });
    expect(task.workItems).toEqual([
      {
        id: 'item-1',
        serviceName: 'Mending & Stitch Repair',
        garmentDescription: "Men's Formal Shirts",
        quantity: 136,
        amount: 2448,
      },
    ]);
    expect(task.payout.accepted).toBe(2448);
  });

  it('points a relative local-storage photo path at the API server', () => {
    const task = toTask(
      makeTaskDto({
        status: 'SUBMITTED',
        submittedAt: '2026-10-20T14:30:00.000Z',
        customerSignatureUrl: '/uploads/signatures/sheet.jpg',
      }),
    );
    // Jest's EXPO_PUBLIC_API_URL is http://localhost:3000 (jest.config.js).
    expect(task.latestSubmission?.photoUrl).toBe(
      'http://localhost:3000/uploads/signatures/sheet.jpg',
    );
  });

  it('exposes the approved count once reviewed', () => {
    const task = toTask(
      makeTaskDto({
        status: 'REVIEWED',
        acceptedQuantity: 110,
        submittedAt: '2026-10-20T14:30:00.000Z',
        reviewedAt: '2026-10-21T09:30:00.000Z',
        reviewNotes: 'Eight pieces sent back for rework.',
      }),
    );
    expect(task.review).toEqual({
      reviewedAt: '2026-10-21T09:30:00.000Z',
      notes: 'Eight pieces sent back for rework.',
      acceptedQuantity: 110,
    });
  });

  it('maps the day’s allowance', () => {
    const task = toTask(
      makeTaskDto({
        dailyExpense: {
          id: 'exp-1',
          expenseNumber: 'EXP-20261020-001',
          expenseDate: '2026-10-20T00:00:00.000Z',
          amount: 1500,
          currency: 'LKR',
          status: 'PENDING',
          givenAt: null,
          isOverdue: true,
        },
      }),
    );
    expect(task.allowance).toEqual({
      amount: 1500,
      currency: 'LKR',
      status: 'PENDING',
      givenAt: null,
    });
  });

  it('maps a sample job: its lines are the work items and it takes a single count', () => {
    const task = toTask(
      makeTaskDto({
        taskType: 'SAMPLE',
        prdNumber: undefined,
        sampleNumber: 'SMP-2026-0007',
        orderNumber: 'SMP-2026-0007',
        catalogOptions: undefined,
        items: undefined,
        lines: [
          { id: 'l1', quotationLineId: 'q1', serviceName: 'Mending', acceptedQuantity: 4 },
          { id: 'l2', quotationLineId: 'q2', serviceName: 'Rework', acceptedQuantity: 0 },
        ],
      }),
    );
    expect(task.type).toBe('SAMPLE');
    expect(task.workLines).toEqual([]);
    expect(task.workItems).toEqual([
      { id: 'l1', serviceName: 'Mending', garmentDescription: null, quantity: 4, amount: null },
      { id: 'l2', serviceName: 'Rework', garmentDescription: null, quantity: 0, amount: null },
    ]);
  });

  it('shows sample daily expense only when showPriceOnMobile is true', () => {
    const sampleExpense = {
      id: 'exp-sample-1',
      expenseNumber: 'EXP-20261213-0001',
      expenseDate: '2026-12-13T00:00:00.000Z',
      amount: 1500,
      currency: 'LKR',
      status: 'PENDING' as const,
      givenAt: null,
      isOverdue: true,
    };

    const visibleSample = toTask(
      makeTaskDto({
        taskType: 'SAMPLE',
        showPriceOnMobile: true,
        dailyExpense: sampleExpense,
      }),
    );
    expect(visibleSample.allowance).toEqual({
      amount: 1500,
      currency: 'LKR',
      status: 'PENDING',
      givenAt: null,
    });

    const hiddenSample = toTask(
      makeTaskDto({
        taskType: 'SAMPLE',
        showPriceOnMobile: false,
        dailyExpense: sampleExpense,
      }),
    );
    expect(hiddenSample.allowance).toBeNull();
  });

  it('titles the work by service, then garment, then a generic title', () => {
    const line = makeTaskDto().orderLine;
    expect(toTask(makeTaskDto({ orderLine: { ...line, serviceName: '  ' } })).title).toBe(
      "Men's Formal Shirts",
    );
    expect(
      toTask(makeTaskDto({ orderLine: { ...line, garmentDescription: null, serviceName: null } }))
        .title,
    ).toBe('Task');
  });

  it('drops placeholder garment descriptions like Batch Production Mending', () => {
    const base = makeTaskDto();
    const task = toTask(
      makeTaskDto({
        orderLine: {
          ...base.orderLine,
          garmentDescription: 'Batch Production Mending',
          color: null,
        },
        catalogOptions: [
          {
            orderLineId: 'ol-1',
            serviceId: 'srv-1',
            serviceName: 'Mending',
            garmentDescription: 'Batch Production Mending',
            unitRate: 20,
          },
        ],
        items: [
          {
            id: 'item-1',
            serviceId: 'srv-1',
            serviceName: 'Mending',
            garmentDescription: 'Batch Production Mending',
            acceptedQuantity: 5,
            earnedAmount: 100,
          },
        ],
      }),
    );

    expect(task.garment.description).toBeNull();
    expect(task.workLines[0]?.garmentDescription).toBeNull();
    expect(task.workItems[0]?.garmentDescription).toBeNull();
  });
});
