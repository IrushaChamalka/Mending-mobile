import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { appStorage } from '@/shared/lib/storage';

import type { UploadQueueItem } from '../types';

/**
 * Version 2 (backend 38cf43c): quantities moved from completed/accepted to per-service `items` and a
 * total `quantity`. A version-1 item keeps its count as a single total, which submit-work takes as
 * `acceptedQuantity`. Items that failed validation only because the backend no longer takes
 * `completedQuantity` go back into the queue.
 */
const QUEUE_STORE_VERSION = 2;

interface UploadQueueItemV1 extends Omit<UploadQueueItem, 'items' | 'quantity'> {
  completedQuantity: number;
  acceptedQuantity: number | null;
}

function migrateItemFromV1(item: UploadQueueItemV1): UploadQueueItem {
  const { completedQuantity, acceptedQuantity, ...rest } = item;
  const failedOnOldContract = rest.status === 'failed' && rest.lastError?.type === 'validation';
  return {
    ...rest,
    items: [],
    quantity: acceptedQuantity ?? completedQuantity,
    ...(failedOnOldContract
      ? { status: 'queued' as const, attempts: 0, nextAttemptAt: null, lastError: null }
      : {}),
  };
}

/** Exported for tests: upgrades the persisted state from an older version. */
export function migrateUploadQueue(persisted: unknown, version: number): unknown {
  if (version >= QUEUE_STORE_VERSION || typeof persisted !== 'object' || persisted === null) {
    return persisted;
  }
  const state = persisted as { items?: UploadQueueItemV1[]; lastSyncedAt?: string | null };
  return { ...state, items: (state.items ?? []).map(migrateItemFromV1) };
}

interface UploadQueueState {
  items: UploadQueueItem[];
  lastSyncedAt: string | null;
}

interface UploadQueueActions {
  addItem(item: UploadQueueItem): void;
  updateItem(id: string, patch: Partial<UploadQueueItem>): void;
  removeItem(id: string): void;
  /** The server confirmed the submission. */
  completeItem(id: string, syncedAt: string): void;
  reset(): void;
}

/**
 * The upload queue (brief §12): persisted to MMKV on every change, so submissions survive the app
 * being killed. Change it through services/uploadQueue.ts; read it through the hooks.
 */
export const useUploadQueueStore = create<UploadQueueState & UploadQueueActions>()(
  persist(
    (set) => ({
      items: [],
      lastSyncedAt: null,
      addItem: (item) => {
        set((state) => ({ items: [...state.items, item] }));
      },
      updateItem: (id, patch) => {
        set((state) => ({
          items: state.items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
        }));
      },
      removeItem: (id) => {
        set((state) => ({ items: state.items.filter((item) => item.id !== id) }));
      },
      completeItem: (id, syncedAt) => {
        set((state) => ({
          items: state.items.filter((item) => item.id !== id),
          lastSyncedAt: syncedAt,
        }));
      },
      reset: () => {
        set({ items: [], lastSyncedAt: null });
      },
    }),
    {
      name: 'upload-queue',
      storage: createJSONStorage(() => appStorage),
      version: QUEUE_STORE_VERSION,
      migrate: (persisted, version) =>
        migrateUploadQueue(persisted, version) as UploadQueueState & UploadQueueActions,
      partialize: (state) => ({ items: state.items, lastSyncedAt: state.lastSyncedAt }),
    },
  ),
);
