import { z } from 'zod';

/**
 * PROPOSED shapes. The backend has no withdrawal-request endpoints yet (API_CONTRACT §9, Gap 22).
 * Only the mock api serves them, behind `features.withdrawalRequests`. Since backend dev the bank
 * account is on the employee's profile, so a request names no account: the backend pays to the
 * one on file. Update these when the backend team publishes the real contract.
 */

export const WITHDRAWAL_STATUSES = ['PENDING', 'PAID', 'REJECTED'] as const;

export const withdrawalSchema = z.object({
  id: z.string().min(1),
  /** e.g. "WD-2026-0031". */
  referenceNumber: z.string(),
  amount: z.number(),
  currency: z.string(),
  status: z.enum(WITHDRAWAL_STATUSES),
  requestedAt: z.string(),
  decidedAt: z.string().nullish(),
  rejectionReason: z.string().nullish(),
  /** The account it was (or will be) paid to, as it was at the time. */
  payoutAccount: z.object({
    bankName: z.string(),
    /** Short bank name for tight rows, e.g. "BOC". */
    bankCode: z.string(),
    accountNumberLast4: z.string(),
  }),
});

/** `data` of GET /employee/withdrawals (proposed). Items are validated one by one. */
export const withdrawalListSchema = z.object({
  withdrawals: z.array(z.unknown()),
});

/** Body of POST /employee/withdrawals (proposed). */
export interface CreateWithdrawalRequestDto {
  amount: number;
}

export type WithdrawalDto = z.infer<typeof withdrawalSchema>;
