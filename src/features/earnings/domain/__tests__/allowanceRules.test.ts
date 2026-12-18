import {
  allowanceDetail,
  formatAllowanceAmount,
  hasAllowances,
  pendingAllowancesLabel,
} from '../allowanceRules';

import type { Allowance } from '../../types';

function makeAllowance(overrides: Partial<Allowance> = {}): Allowance {
  return {
    id: 'exp-1',
    number: 'EXP-20261207-001',
    date: '2026-12-07',
    amount: 1500,
    currency: 'LKR',
    status: 'GIVEN',
    source: null,
    method: 'CASH',
    givenAt: '2026-12-07T08:30:00.000Z',
    referenceNumber: 'REF-123',
    notes: 'Travel + lunch',
    ...overrides,
  };
}

describe('allowanceRules', () => {
  it('formats the amount in its currency', () => {
    expect(formatAllowanceAmount(makeAllowance({ amount: 1500.5 }))).toBe('LKR 1,500.50');
  });

  it('describes how a given allowance was handed over', () => {
    expect(allowanceDetail(makeAllowance())).toBe('Cash · REF-123 · Travel + lunch');
  });

  it('says what the allowance is for when the backend tells (backend dev)', () => {
    expect(allowanceDetail(makeAllowance({ source: 'SAMPLE' }))).toBe(
      'Sample job · Cash · REF-123 · Travel + lunch',
    );
  });

  it('names no method for one still pending (the default CASH means nothing yet)', () => {
    expect(
      allowanceDetail(makeAllowance({ status: 'PENDING', referenceNumber: null, notes: null })),
    ).toBeNull();
  });

  it('shows the overview card only when there is something to show', () => {
    expect(hasAllowances(null)).toBe(false);
    expect(hasAllowances({ totalGiven: 0, pendingCount: 0, totalPending: null })).toBe(false);
    expect(hasAllowances({ totalGiven: 0, pendingCount: 1, totalPending: null })).toBe(true);
  });

  it('counts pending allowances, with their amount when the backend sends it', () => {
    expect(pendingAllowancesLabel({ totalGiven: 0, pendingCount: 0, totalPending: 0 })).toBe(
      'None pending',
    );
    expect(pendingAllowancesLabel({ totalGiven: 0, pendingCount: 2, totalPending: null })).toBe(
      '2 pending',
    );
    expect(pendingAllowancesLabel({ totalGiven: 0, pendingCount: 2, totalPending: 3000 })).toBe(
      '2 pending · LKR 3,000',
    );
  });
});
