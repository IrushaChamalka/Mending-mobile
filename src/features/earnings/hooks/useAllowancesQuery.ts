import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { earningsRepository } from '../data/earningsRepository';
import { earningsKeys } from '../data/queryKeys';
import type { Allowance } from '../types';

/** Allowances change when an admin hands one over: as rarely as the salary. */
const ALLOWANCES_STALE_TIME_MS = 2 * 60 * 1000;

/** The signed-in employee's daily allowances (GET /employee/expenses). */
export function useAllowancesQuery(): UseQueryResult<Allowance[], Error> {
  return useQuery({
    queryKey: earningsKeys.allowances(),
    queryFn: ({ signal }) => earningsRepository.fetchAllowances(signal),
    staleTime: ALLOWANCES_STALE_TIME_MS,
  });
}
