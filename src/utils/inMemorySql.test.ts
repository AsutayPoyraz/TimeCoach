// src/utils/inMemorySql.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { and, eq, gt, gte, ilike, inArray, isNotNull, isNull, lt, lte, not, or } from 'drizzle-orm';
import { studyBlocks, users } from '../db/schema.ts';
import { evaluateSqlWhere, resolveConflictTargetKeys, type SqlColumnResolver } from '../db/inMemorySql.ts';

const resolver: SqlColumnResolver = {
  resolveColumnKey(col: unknown): string | null {
    if (!col || typeof col !== 'object') return null;
    const obj = col as { name?: string };
    switch (obj.name) {
      case 'block_id':
        return 'blockId';
      case 'user_id':
        return 'userId';
      case 'ders_adi':
        return 'dersAdi';
      case 'konu_notu':
        return 'konuNotu';
      case 'sure_dk':
        return 'sureDk';
      case 'durum':
        return 'durum';
      case 'baslangic_zamani':
        return 'baslangicZamani';
      case 'uid':
        return 'uid';
      case 'email':
        return 'email';
      default:
        return obj.name ?? null;
    }
  },
};

test('#7 evaluateSqlWhere evaluates Drizzle eq, and, or, inArray, isNull, comparisons, and ilike accurately', () => {
  const rows = [
    {
      blockId: 1,
      userId: 10,
      dersAdi: 'Matematik',
      konuNotu: 'Türev tekrar',
      sureDk: 50,
      durum: 'bekliyor',
      baslangicZamani: '2026-12-10T17:00:00.000Z',
    },
    {
      blockId: 2,
      userId: 10,
      dersAdi: 'Fizik',
      konuNotu: null,
      sureDk: 30,
      durum: 'tamamlandi',
      baslangicZamani: '2026-12-11T18:00:00.000Z',
    },
    {
      blockId: 3,
      userId: 20,
      dersAdi: 'Kimya',
      konuNotu: 'Mol hesabı',
      sureDk: 60,
      durum: 'kurtarildi',
      baslangicZamani: '2026-12-12T19:00:00.000Z',
    },
  ];

  // eq + and
  const mathForUser10 = rows.filter((r) =>
    evaluateSqlWhere(r, and(eq(studyBlocks.userId, 10), eq(studyBlocks.dersAdi, 'Matematik')), resolver)
  );
  assert.deepEqual(mathForUser10.map((r) => r.blockId), [1]);

  // or
  const mathOrKimya = rows.filter((r) =>
    evaluateSqlWhere(r, or(eq(studyBlocks.dersAdi, 'Matematik'), eq(studyBlocks.dersAdi, 'Kimya')), resolver)
  );
  assert.deepEqual(mathOrKimya.map((r) => r.blockId), [1, 3]);

  // inArray + not
  const filteredStatuses = rows.filter((r) =>
    evaluateSqlWhere(r, inArray(studyBlocks.durum, ['bekliyor', 'kurtarildi']), resolver)
  );
  assert.deepEqual(filteredStatuses.map((r) => r.blockId), [1, 3]);

  const notCompleted = rows.filter((r) =>
    evaluateSqlWhere(r, not(eq(studyBlocks.durum, 'tamamlandi')), resolver)
  );
  assert.deepEqual(notCompleted.map((r) => r.blockId), [1, 3]);

  // isNull / isNotNull
  assert.deepEqual(
    rows.filter((r) => evaluateSqlWhere(r, isNull(studyBlocks.konuNotu), resolver)).map((r) => r.blockId),
    [2]
  );
  assert.deepEqual(
    rows.filter((r) => evaluateSqlWhere(r, isNotNull(studyBlocks.konuNotu), resolver)).map((r) => r.blockId),
    [1, 3]
  );

  // numeric & ISO date comparisons
  assert.deepEqual(
    rows.filter((r) => evaluateSqlWhere(r, and(gte(studyBlocks.sureDk, 50), lt(studyBlocks.sureDk, 60)), resolver)).map((r) => r.blockId),
    [1]
  );
  assert.deepEqual(
    rows.filter((r) => evaluateSqlWhere(r, gt(studyBlocks.baslangicZamani, new Date('2026-12-11T00:00:00.000Z')), resolver)).map((r) => r.blockId),
    [2, 3]
  );
  assert.deepEqual(
    rows.filter((r) => evaluateSqlWhere(r, lte(studyBlocks.sureDk, 30), resolver)).map((r) => r.blockId),
    [2]
  );

  // ilike
  assert.deepEqual(
    rows.filter((r) => evaluateSqlWhere(r, ilike(studyBlocks.dersAdi, '%mat%'), resolver)).map((r) => r.blockId),
    [1]
  );
});

test('#7 resolveConflictTargetKeys maps single and composite Drizzle conflict columns', () => {
  assert.deepEqual(resolveConflictTargetKeys(users.uid, resolver), ['uid']);
  assert.deepEqual(resolveConflictTargetKeys([users.uid, users.email], resolver), ['uid', 'email']);
});
