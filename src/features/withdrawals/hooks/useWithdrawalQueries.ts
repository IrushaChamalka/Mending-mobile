import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { invalidateEarnings } from '@/features/earnings';
import { useProfileQuery } from '@/features/profile';
import { features } from '@/shared/config/features';
import { logger } from '@/shared/lib/logger';

import { withdrawalKeys, withdrawalMutationKeys } from '../data/queryKeys';
import { withdrawalsRepository } from '../data/withdrawalsRepository';
import { payoutAccountOf } from '../domain/withdrawalRules';
import type { PayoutAccount, Withdrawal } from '../types';

const WITHDRAWALS_STALE_TIME_MS = 60 * 1000;

/** Payout requests. Disabled (never fetched) while the backend has no endpoint. */
export function useWithdrawalsQuery(): UseQueryResult<Withdrawal[], Error> {
  return useQuery({
    queryKey: withdrawalKeys.list(),
    queryFn: ({ signal }) => withdrawalsRepository.fetchWithdrawals(signal),
    staleTime: WITHDRAWALS_STALE_TIME_MS,
    enabled: features.withdrawalRequests,
  });
}

export interface PayoutAccountResult {
  /** Undefined while the profile loads; null when no bank details are on file. */
  account: PayoutAccount | null | undefined;
  isError: boolean;
  error: Error | null;
  isPaused: boolean;
  refetch: () => Promise<unknown>;
}

/** The payout account, read from the profile's bank details (backend dev has no separate endpoint). */
export function usePayoutAccount(): PayoutAccountResult {
  const profile = useProfileQuery();
  return {
    account: profile.data === undefined ? undefined : payoutAccountOf(profile.data),
    isError: profile.isError,
    error: profile.error,
    isPaused: profile.fetchStatus === 'paused',
    refetch: profile.refetch,
  };
}

export interface CreateWithdrawalVariables {
  amount: number;
}

/**
 * Sends a payout request. Online only: money requests are never queued on the device. On success
 * the new request joins the cached list at once, then the list and the salary are refetched.
 */
export function useCreateWithdrawal(): UseMutationResult<
  Withdrawal,
  Error,
  CreateWithdrawalVariables
> {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: withdrawalMutationKeys.create,
    mutationFn: ({ amount }) => withdrawalsRepository.createWithdrawal(amount),
    // The default ('online') pauses an offline mutation and sends it when the network returns,
    // which would queue a money request. Fail at once with the offline message instead.
    networkMode: 'always',
    onSuccess: (created) => {
      logger.breadcrumb('withdrawal_requested');
      queryClient.setQueryData<Withdrawal[]>(withdrawalKeys.list(), (current) =>
        current ? [created, ...current.filter((item) => item.id !== created.id)] : [created],
      );
      void queryClient.invalidateQueries({ queryKey: withdrawalKeys.list() });
      void invalidateEarnings(queryClient);
    },
  });
}
