// src/utils/offlineSyncQueue.ts
// 9) Çevrimdışı Odak & Tekrar Kuyruğu:
// Bağlantı kesildiğinde odak oturumu tamamlamalarını, yeni yanlış kartlarını ve SM-2 tekrarlarını
// kalıcı olarak kuyruklar; bağlantı geri geldiğinde idempotency anahtarıyla güvenli şekilde işler.

import type { OfflineMutationKind, OfflineSyncMutation } from '../types/timecoach';
import type { StorageLike } from './phase3Features';

export const OFFLINE_QUEUE_STORAGE_KEY = 'timecoach_offline_sync_queue_v1';
export const OFFLINE_QUEUE_CHANGED_EVENT = 'timecoach-offline-queue-changed';
const MAX_RETRY_ATTEMPTS = 5;

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function dispatchQueueEvent(): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(OFFLINE_QUEUE_CHANGED_EVENT));
  } catch {
    // yoksay
  }
}

export function readOfflineQueue(storage?: StorageLike | null): OfflineSyncMutation[] {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return [];
  try {
    const raw = store.getItem(OFFLINE_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is OfflineSyncMutation =>
        Boolean(item) &&
        typeof item.id === 'string' &&
        typeof item.idempotencyKey === 'string' &&
        typeof item.kind === 'string' &&
        typeof item.payload === 'object' &&
        item.payload !== null
    );
  } catch {
    return [];
  }
}

function writeOfflineQueue(
  items: OfflineSyncMutation[],
  storage?: StorageLike | null
): void {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return;
  try {
    store.setItem(OFFLINE_QUEUE_STORAGE_KEY, JSON.stringify(items.slice(-100)));
    dispatchQueueEvent();
  } catch {
    // yoksay
  }
}

export function enqueueOfflineMutation(
  params: {
    kind: OfflineMutationKind;
    idempotencyKey: string;
    payload: Record<string, unknown>;
  },
  storage?: StorageLike | null
): OfflineSyncMutation[] {
  const existing = readOfflineQueue(storage);
  if (existing.some((item) => item.idempotencyKey === params.idempotencyKey)) {
    return existing;
  }
  const nextItem: OfflineSyncMutation = {
    id: `off_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    idempotencyKey: params.idempotencyKey,
    kind: params.kind,
    payload: params.payload,
    createdAt: new Date().toISOString(),
    retryCount: 0,
    lastError: null,
  };
  const next = [...existing, nextItem];
  writeOfflineQueue(next, storage);
  return next;
}

export function removeOfflineMutation(
  id: string,
  storage?: StorageLike | null
): OfflineSyncMutation[] {
  const next = readOfflineQueue(storage).filter((item) => item.id !== id);
  writeOfflineQueue(next, storage);
  return next;
}

export function clearOfflineQueue(storage?: StorageLike | null): void {
  writeOfflineQueue([], storage);
}

export interface OfflineFlushSummary {
  processed: number;
  succeeded: number;
  remaining: number;
  dropped: number;
}

export async function flushOfflineMutationQueue(
  executor: (item: OfflineSyncMutation) => Promise<void>,
  storage?: StorageLike | null
): Promise<OfflineFlushSummary> {
  const queue = readOfflineQueue(storage);
  if (queue.length === 0) {
    return { processed: 0, succeeded: 0, remaining: 0, dropped: 0 };
  }

  let processed = 0;
  let succeeded = 0;
  let dropped = 0;
  const remainingItems: OfflineSyncMutation[] = [];

  for (const item of queue) {
    processed += 1;
    try {
      await executor(item);
      succeeded += 1;
    } catch (err) {
      const nextRetry = (item.retryCount || 0) + 1;
      if (nextRetry >= MAX_RETRY_ATTEMPTS) {
        dropped += 1;
        continue;
      }
      remainingItems.push({
        ...item,
        retryCount: nextRetry,
        lastError: err instanceof Error ? err.message : 'Senkronizasyon hatası',
      });
    }
  }

  writeOfflineQueue(remainingItems, storage);
  return {
    processed,
    succeeded,
    remaining: remainingItems.length,
    dropped,
  };
}

export function isLikelyNetworkFailure(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err ?? '').toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('network') ||
    msg.includes('ağ') ||
    msg.includes('load failed') ||
    msg.includes('offline')
  );
}
