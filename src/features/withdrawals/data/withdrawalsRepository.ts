import { endpoints } from '@/shared/api/endpoints';
import { parseItems, parseResponse } from '@/shared/api/parseResponse';

import { withdrawalsApi } from '../api';
import type { Withdrawal } from '../types';

import { withdrawalListSchema, withdrawalSchema } from './dto';
import { toWithdrawal } from './withdrawalMapper';

export const withdrawalsRepository = {
  /** The employee's payout requests (proposed endpoint; mock only today). */
  async fetchWithdrawals(signal?: AbortSignal): Promise<Withdrawal[]> {
    const url = endpoints.proposed.withdrawals;
    const response = parseResponse(
      withdrawalListSchema,
      await withdrawalsApi.listWithdrawals({ signal }),
      url,
    );
    return parseItems(withdrawalSchema, response.withdrawals, url).map(toWithdrawal);
  },

  /** Requests a payout to the bank account on the profile. Rejects with ApiError. */
  async createWithdrawal(amount: number): Promise<Withdrawal> {
    const url = endpoints.proposed.withdrawals;
    const payload = await withdrawalsApi.createWithdrawal({ amount });
    return toWithdrawal(parseResponse(withdrawalSchema, payload, url));
  },
};
