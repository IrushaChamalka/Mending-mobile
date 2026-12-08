import { router } from 'expo-router';
import { useState } from 'react';

import { useSyncPill, type SyncPillState } from '@/features/submission';
import { toApiError, type ApiError } from '@/shared/api/apiError';
import { useToday } from '@/shared/hooks/useToday';
import type { StatusTone } from '@/shared/theme';
import { formatRelativeDayMonth } from '@/shared/utils/date';

import {
  ALLOWANCE_STATUS_LABELS,
  ALLOWANCE_STATUS_TONES,
  allowanceDetail,
  formatAllowanceAmount,
} from '../domain/allowanceRules';

import { useAllowancesQuery } from './useAllowancesQuery';
import type { EarningsState } from './useEarningsViewModel';

export interface AllowanceListItem {
  id: string;
  date: string;
  amount: string;
  status: { label: string; tone: StatusTone };
  /** Method, reference and note, when known. */
  detail: string | null;
}

export interface AllowancesViewModel {
  state: EarningsState;
  items: AllowanceListItem[];
  syncPill: SyncPillState;
  isRefreshing: boolean;
  loadError: ApiError | null;
  refresh: () => void;
  retry: () => void;
  goBack: () => void;
  openSyncCenter: () => void;
}

/**
 * Daily allowances (GET /employee/expenses): what an admin handed over for each working day, and
 * what is still to come. Not in the designs; composed from the shared list components.
 */
export function useAllowancesViewModel(): AllowancesViewModel {
  const query = useAllowancesQuery();
  const syncPill = useSyncPill();
  const today = useToday();
  const [isPullRefreshing, setIsPullRefreshing] = useState(false);

  let state: EarningsState = 'ready';
  if (!query.data) {
    if (query.isError) state = 'error';
    else if (query.fetchStatus === 'paused') state = 'waitingForNetwork';
    else state = 'loading';
  }

  return {
    state,
    items: (query.data ?? []).map((allowance) => ({
      id: allowance.id,
      date: formatRelativeDayMonth(allowance.date, today),
      amount: formatAllowanceAmount(allowance),
      status: {
        label: ALLOWANCE_STATUS_LABELS[allowance.status],
        tone: ALLOWANCE_STATUS_TONES[allowance.status],
      },
      detail: allowanceDetail(allowance),
    })),
    syncPill,
    isRefreshing: isPullRefreshing,
    loadError: state === 'error' ? toApiError(query.error) : null,
    refresh: () => {
      setIsPullRefreshing(true);
      void query.refetch().finally(() => {
        setIsPullRefreshing(false);
      });
    },
    retry: () => {
      void query.refetch();
    },
    goBack: () => {
      if (router.canGoBack()) router.back();
      else router.replace('/earnings');
    },
    openSyncCenter: () => {
      router.push('/sync');
    },
  };
}
