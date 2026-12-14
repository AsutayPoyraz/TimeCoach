import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialSharedDemoWorld,
  readSharedDemoWorld,
  SHARED_DEMO_WORLD_KEY,
  writeSharedDemoWorld,
} from './crossRoleSync';
import {
  awardUserXp,
  clearV2LocalStorage,
  createFamilyReward,
  extractV2Snapshot,
  getCachedParentDigest,
  getUserXpBalance,
  hydrateV2FromServer,
  listDistractionEvents,
  listFamilyRewards,
  listParentCheers,
  markParentCheerSeen,
  recordDistractionEvent,
  registerV2MutationListener,
  saveCachedParentDigest,
  sendParentCheer,
  updateFamilyRewardStatus,
  type V2SyncedState,
} from '../lib/v2Service';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
    removeItem(key: string) {
      map.delete(key);
    },
  };
}

test('SharedDemoWorld persists and normalizes cross-device sync fields', () => {
  const storage = createMemoryStorage();
  const initial = createInitialSharedDemoWorld(new Date('2026-12-14T10:00:00Z'));

  assert.equal(initial.requireParentFocusApproval, true);
  assert.ok(Array.isArray(initial.focusRooms) && initial.focusRooms.length > 0);
  assert.ok(Array.isArray(initial.coachLogs));
  assert.deepEqual(initial.demoParentInvites, []);

  const updated = writeSharedDemoWorld(
    {
      ...initial,
      requireParentFocusApproval: false,
      v2FamilyRewards: [
        {
          id: 'rew-custom-1',
          parentId: 2,
          studentId: 1,
          title: 'Hafta Sonu Tiyatro',
          requiredXp: 200,
          status: 'active',
          createdAt: '2026-12-14T10:05:00Z',
        },
      ],
      v2ParentCheers: [
        {
          id: 'cheer-custom-1',
          parentId: 2,
          studentId: 1,
          badgeType: 'gurur_duydum',
          message: 'Harika odaklandın!',
          seenAt: null,
          createdAt: '2026-12-14T10:06:00Z',
        },
      ],
      v2XpLedger: { '1': 290 },
      demoParentInvites: [
        {
          baglantiId: 101,
          davetKodu: '123456',
          ogrenciUserId: 1,
          adSoyad: 'Deniz Yılmaz',
          sinifDuzeyi: '11. Sınıf',
          hedefSinav: 'YKS (TYT + AYT)',
          gunlukHedefDk: 150,
          createdAt: '2026-12-14T10:05:00Z',
          kodSonGecerlilik: '2026-12-14T10:20:00Z',
          usedAt: null,
        },
      ],
    },
    storage
  );

  assert.ok(storage.getItem(SHARED_DEMO_WORLD_KEY));
  const roundTripped = readSharedDemoWorld(storage, new Date('2026-12-14T10:10:00Z'));
  assert.equal(roundTripped.updatedAt, updated.updatedAt);
  assert.equal(roundTripped.requireParentFocusApproval, false);
  assert.equal(roundTripped.v2FamilyRewards?.[0]?.title, 'Hafta Sonu Tiyatro');
  assert.equal(roundTripped.v2ParentCheers?.[0]?.message, 'Harika odaklandın!');
  assert.equal(roundTripped.v2XpLedger?.['1'], 290);
  assert.equal(roundTripped.demoParentInvites?.[0]?.davetKodu, '123456');
});

test('SharedDemoWorld normalizes malformed optional sync fields back to safe defaults', () => {
  const storage = createMemoryStorage();
  const initial = createInitialSharedDemoWorld(new Date('2026-12-14T10:00:00Z'));
  storage.setItem(
    SHARED_DEMO_WORLD_KEY,
    JSON.stringify({
      ...initial,
      requireParentFocusApproval: 'invalid-bool',
      focusRooms: null,
      coachLogs: 'broken',
      demoParentInvites: 42,
    })
  );

  const normalized = readSharedDemoWorld(storage, new Date('2026-12-14T10:00:00Z'));
  assert.equal(normalized.requireParentFocusApproval, true);
  assert.ok(Array.isArray(normalized.focusRooms) && normalized.focusRooms.length > 0);
  assert.ok(Array.isArray(normalized.coachLogs));
  assert.deepEqual(normalized.demoParentInvites, []);
});

test('v2Service hydrateV2FromServer avoids mutation feedback loops while user writes emit snapshots', async () => {
  clearV2LocalStorage();
  const listenerSnapshots: V2SyncedState[] = [];
  const unregister = registerV2MutationListener((snap) => {
    listenerSnapshots.push(snap);
  });

  try {
    // 1) Initial seed inside listFamilyRewards must NOT trigger server mutation callback
    const initialRewards = listFamilyRewards();
    assert.ok(initialRewards.length >= 2);
    assert.equal(listenerSnapshots.length, 0);

    // 2) Server hydration must NOT trigger server mutation callback (prevents ping-pong)
    const hydrated = hydrateV2FromServer({
      rewards: [
        {
          id: 'rew-server-1',
          parentId: 2,
          studentId: 1,
          title: 'Sinema Gecesi',
          requiredXp: 180,
          status: 'active',
          createdAt: '2026-12-14T11:00:00Z',
        },
      ],
      cheers: [
        {
          id: 'cheer-server-1',
          parentId: 2,
          studentId: 1,
          badgeType: 'harika_gidiyorsun',
          message: 'Süper tempo!',
          seenAt: null,
          createdAt: '2026-12-14T11:01:00Z',
        },
      ],
      xpLedger: { 'demo-student': 320 },
      distractions: [
        {
          id: 'dist-server-1',
          sessionId: 'sess-1',
          domain: 'youtube.com',
          durationSec: 45,
          source: 'visibility_api',
          createdAt: '2026-12-14T11:02:00Z',
        },
      ],
      parentDigest: {
        id: 'dig-server-1',
        studentId: 1,
        weekStart: '2026-12-14',
        consistencyScore: 85,
        highlights: ['Düzenli çalışma'],
        energyNote: 'Enerji dengesi stabil.',
        conversationStarter: 'Pazar tekrarını koruyalım mı?',
        createdAt: '2026-12-14T11:03:00Z',
      },
    });
    assert.equal(hydrated, true);
    assert.equal(listenerSnapshots.length, 0);
    assert.equal(listFamilyRewards()[0]?.title, 'Sinema Gecesi');
    assert.equal(listParentCheers()[0]?.message, 'Süper tempo!');
    assert.equal(getUserXpBalance('demo-student', 0), 320);
    assert.equal(listDistractionEvents()[0]?.domain, 'youtube.com');
    assert.equal(getCachedParentDigest()?.weekStart, '2026-12-14');

    // Re-hydrating identical payload reports false (no redundant change)
    assert.equal(
      hydrateV2FromServer({
        rewards: listFamilyRewards(),
        cheers: listParentCheers(),
      }),
      false
    );

    // 3) Actual user mutations DO notify server sync listener with full snapshot
    createFamilyReward({
      parentId: 2,
      studentId: 1,
      title: 'Müze Gezisi',
      requiredXp: 250,
    });
    assert.equal(listenerSnapshots.length, 1);
    assert.equal(listenerSnapshots[0]?.rewards?.[0]?.title, 'Müze Gezisi');

    const createdId = listenerSnapshots[0].rewards![0].id;
    updateFamilyRewardStatus(createdId, 'claimed');
    assert.equal(listenerSnapshots.length, 2);
    assert.equal(listenerSnapshots[1]?.rewards?.[0]?.status, 'claimed');

    sendParentCheer({
      parentId: 2,
      studentId: 1,
      badgeType: 'gurur_duydum',
      message: 'Harikasın!',
    });
    assert.equal(listenerSnapshots.length, 3);
    assert.equal(listenerSnapshots[2]?.cheers?.[0]?.message, 'Harikasın!');

    const newCheerId = listenerSnapshots[2].cheers![0].id;
    markParentCheerSeen(newCheerId);
    assert.equal(listenerSnapshots.length, 4);
    assert.ok(listenerSnapshots[3]?.cheers?.[0]?.seenAt);

    const newXp = awardUserXp('demo-student', 40);
    assert.equal(newXp, 360);
    assert.equal(listenerSnapshots.length, 5);
    assert.equal(listenerSnapshots[4]?.xpLedger?.['demo-student'], 360);

    saveCachedParentDigest({
      id: 'dig-server-2',
      studentId: 1,
      weekStart: '2026-12-21',
      consistencyScore: 92,
      highlights: ['Tutarlılık'],
      energyNote: 'Mola dengesi iyi.',
      conversationStarter: 'Aynen devam!',
      createdAt: '2026-12-14T11:10:00Z',
    });
    assert.equal(listenerSnapshots.length, 6);
    assert.equal(listenerSnapshots[5]?.parentDigest?.weekStart, '2026-12-21');

    await recordDistractionEvent({
      sessionId: 'sess-2',
      domain: 'instagram.com',
      durationSec: 20,
      source: 'manual',
    });
    assert.equal(listenerSnapshots.length, 7);
    assert.equal(listenerSnapshots[6]?.distractions?.[0]?.domain, 'instagram.com');

    const finalSnap = extractV2Snapshot();
    assert.equal(finalSnap.xpLedger?.['demo-student'], 360);
    assert.equal(finalSnap.rewards?.[0]?.status, 'claimed');
  } finally {
    unregister();
    clearV2LocalStorage();
  }
});
