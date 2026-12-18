import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { useSessionUser } from '@/features/auth';

import { profileRepository } from '../data/profileRepository';
import { profileKeys } from '../data/queryKeys';
import type { Team } from '../types';

/** Teams change rarely; the cached list also covers offline starts. */
const TEAMS_STALE_TIME_MS = 30 * 60 * 1000;

/** The signed-in employee's teams and their supervisors. Employees only (the endpoint's role). */
export function useTeamsQuery(): UseQueryResult<Team[]> {
  const user = useSessionUser();
  return useQuery({
    queryKey: profileKeys.teams(user?.id ?? 'signed-out'),
    queryFn: () => profileRepository.fetchTeams(),
    enabled: user?.role === 'EMPLOYEE',
    staleTime: TEAMS_STALE_TIME_MS,
  });
}
