import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearOfflineQueue,
  enqueueOfflineMutation,
  flushOfflineMutationQueue,
  isLikelyNetworkFailure,
  readOfflineQueue,
  removeOfflineMutation,
} from './offlineSyncQueue';
import type { StorageLike } from './phase3Features';

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
}

test('offlineSyncQueue enqueues mutations with idempotency deduplication and supports removal', () => {
  const storage = createMemoryStorage();

  enqueueOfflineMutation(
    { kind: 'complete_session', idempotencyKey: 'session-1', payload: { blockId: 10 } },
    storage
  );
  // Duplicate idempotency key should not add a second entry
  enqueueOfflineMutation(
    { kind: 'complete_session', idempotencyKey: 'session-1', payload: { blockId: 10 } },
    storage
  );
  enqueueOfflineMutation(
    { kind: 'add_mistake', idempotencyKey: 'mistake-1', payload: { id: 'm1' } },
    storage
  );

  const items = readOfflineQueue(storage);
  assert.equal(items.length, 2);
  assert.equal(items[0].kind, 'complete_session');
  assert.equal(items[1].kind, 'add_mistake');

  removeOfflineMutation(items[0].id, storage);
  assert.equal(readOfflineQueue(storage).length, 1);

  clearOfflineQueue(storage);
  assert.equal(readOfflineQueue(storage).length, 0);
});

test('flushOfflineMutationQueue processes FIFO, retains transient failures, and drops after max retries', async () => {
  const storage = createMemoryStorage();
  enqueueOfflineMutation(
    { kind: 'complete_session', idempotencyKey: 'ok-1', payload: { step: 1 } },
    storage
  );
  enqueueOfflineMutation(
    { kind: 'review_sm2', idempotencyKey: 'fail-1', payload: { step: 2 } },
    storage
  );

  const seen: string[] = [];
  const firstRun = await flushOfflineMutationQueue(async (item) => {
    seen.push(item.idempotencyKey);
    if (item.idempotencyKey === 'fail-1') {
      throw new Error('Failed to fetch');
    }
  }, storage);

  assert.deepEqual(seen, ['ok-1', 'fail-1']);
  assert.equal(firstRun.succeeded, 1);
  assert.equal(firstRun.remaining, 1);
  assert.equal(firstRun.dropped, 0);
  assert.equal(readOfflineQueue(storage)[0].retryCount, 1);

  // Run 4 more failures until MAX_RETRY_ATTEMPTS (5) drops it
  for (let i = 0; i < 4; i++) {
    await flushOfflineMutationQueue(async () => {
      throw new Error('Network unavailable');
    }, storage);
  }
  assert.equal(readOfflineQueue(storage).length, 0);
});

test('isLikelyNetworkFailure detects standard browser network error messages', () => {
  assert.equal(isLikelyNetworkFailure(new Error('Failed to fetch')), true);
  assert.equal(isLikelyNetworkFailure(new Error('NetworkError when attempting to fetch resource')), true);
  assert.equal(isLikelyNetworkFailure(new Error('Geçersiz payload')), false);
});
