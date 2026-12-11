// src/utils/phase3Fixes.test.ts
// Faz 3 birim testleri: Veli 7 günlük odak trendi (150 dk hedef), planlanan vs gerçekleşen blok süresi,
// onay geçmişi kaydı, öğretmen sınıf bazlı metrik filtreleme, odak sayacı sıfırlama ve F5 oturum kalıcılığı.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildParentBlocksWithActualDuration,
  buildParentDailyFocusTrend,
  clearStoredDemoSession,
  computeGroupFilteredTeacherStats,
  createResetFocusTimerSnapshot,
  readStoredDemoSession,
  toDateInputValue,
  validateAssignmentDueDate,
  writeStoredDemoSession,
  type StorageLike,
} from './phase3Features.ts';
import { createInitialDemoSnapshot } from './demoSeed.ts';
import { applyFocusApprovalAtomic } from './parentSync.ts';

function makeMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

describe('Faz 3.1: Veli Günlük/Haftalık Odak Trendi ve Planlanan vs Gerçekleşen Süre', () => {
  it('gerçekleşen blok süresini oturumlardan hesaplar; çalışılmamış bloklarda null döner', () => {
    const ref = new Date('2026-12-07T18:00:00');
    const snap = createInitialDemoSnapshot('veli');
    const mapped = buildParentBlocksWithActualDuration({
      blocks: snap.blocks,
      sessions: snap.sessions,
    });

    const blk101 = mapped.find((b) => b.blockId === 101);
    const blk102 = mapped.find((b) => b.blockId === 102);
    const blk106 = mapped.find((b) => b.blockId === 106);
    assert.equal(blk101?.sureDk, 50);
    assert.equal(blk101?.gerceklesenSureDk, 50);
    assert.equal(blk102?.sureDk, 50);
    assert.equal(blk102?.gerceklesenSureDk, 45);
    assert.equal(blk106?.sureDk, 50);
    assert.equal(blk106?.gerceklesenSureDk, null);

    const trend = buildParentDailyFocusTrend({
      gunlukHedefDk: 150,
      blocks: snap.blocks,
      sessions: snap.sessions,
      referenceDate: ref,
    });
    assert.equal(trend.length, 7);
    assert.ok(trend.every((p) => p.targetMinutes === 150));
    assert.equal(trend[trend.length - 1]?.label, 'Bugün');
  });

  it('onaylanan odak isteğine yanitlanmaZamani işler ve blokta gerçekleşen süreyi yansıtır', () => {
    const snap = createInitialDemoSnapshot('veli');
    const req = snap.pendingFocusApprovals[0];
    assert.ok(req);

    const decisionTime = new Date('2026-12-11T14:30:00.000Z');
    const outcome = applyFocusApprovalAtomic({
      pendingApprovals: snap.pendingFocusApprovals,
      blocks: snap.blocks,
      sessions: snap.sessions,
      linkedStudents: snap.linkedStudents,
      istekId: req.istekId,
      decision: 'onaylandi',
      veliNotu: 'Tebrikler, düzenli çalıştın.',
      now: decisionTime,
    });

    assert.equal(outcome.resolvedRequest?.durum, 'onaylandi');
    assert.equal(outcome.resolvedRequest?.yanitlanmaZamani, decisionTime.toISOString());
    assert.equal(outcome.resolvedRequest?.veliNotu, 'Tebrikler, düzenli çalıştın.');
  });
});

describe('Faz 3.2: Öğretmen Sınıf Bazlı Pilot Filtreleme ve Ödev Tarih Doğrulama', () => {
  it('tüm sınıflar ile tekil sınıf seçimi arasında metrikleri doğru filtreler', () => {
    const snap = createInitialDemoSnapshot('ogretmen');
    const group801 = snap.classGroups[0];
    assert.ok(group801);

    const allStats = computeGroupFilteredTeacherStats({
      overallStats: snap.teacherStats,
      selectedGroupId: 'all',
      groups: snap.classGroups,
      perGroupStatsMap: {
        [group801.grupId]: {
          toplamOgrenci: 18,
          toplamTamamlananOturum: 108,
          ortalamaTamamlanmaOrani: 76,
          ortalamaHaftalikOdakDk: 190,
          ortalamaDikkatUyarisi: 2.1,
          dersDagilimi: [
            { dersAdi: 'Matematik', blokSayisi: 60, tamamlananSayisi: 48 },
            { dersAdi: 'Fizik', blokSayisi: 45, tamamlananSayisi: 34 },
            { dersAdi: 'Türkçe', blokSayisi: 34, tamamlananSayisi: 26 },
          ],
        },
      },
    });
    assert.equal(allStats?.toplamOgrenci, snap.teacherStats.toplamOgrenci);

    const filtered = computeGroupFilteredTeacherStats({
      overallStats: snap.teacherStats,
      selectedGroupId: group801.grupId,
      groups: [
        {
          ...group801,
          uyeSayisi: 18,
          uyeler: Array.from({ length: 18 }, (_, i) => ({
            userId: i + 1,
            adSoyad: `Öğrenci ${i + 1}`,
          })),
        },
      ],
      perGroupStatsMap: {
        [group801.grupId]: {
          toplamOgrenci: 18,
          toplamTamamlananOturum: 108,
          ortalamaTamamlanmaOrani: 76,
          ortalamaHaftalikOdakDk: 190,
          ortalamaDikkatUyarisi: 2.1,
          dersDagilimi: [
            { dersAdi: 'Matematik', blokSayisi: 60, tamamlananSayisi: 48 },
            { dersAdi: 'Fizik', blokSayisi: 45, tamamlananSayisi: 34 },
            { dersAdi: 'Türkçe', blokSayisi: 34, tamamlananSayisi: 26 },
          ],
        },
      },
    });

    assert.equal(filtered?.toplamOgrenci, 18);
    assert.equal(filtered?.toplamTamamlananOturum, 108);
    assert.equal(filtered?.ortalamaTamamlanmaOrani, 76);
  });

  it('ödev son tarih alanını doğrular ve input[type=date] değerine dönüştürür', () => {
    const empty = validateAssignmentDueDate('');
    assert.equal(empty.ok, true);
    assert.equal(empty.isoValue, null);

    const valid = validateAssignmentDueDate('2026-12-20');
    assert.equal(valid.ok, true);
    assert.ok(valid.isoValue);
    assert.equal(toDateInputValue(valid.isoValue), '2026-12-20');

    const invalid = validateAssignmentDueDate('gecersiz-tarih');
    assert.equal(invalid.ok, false);
  });
});

describe('Faz 3.3: Odak Sayacı Sıfırlama ve Sayfa Yenilemede Oturum Kalıcılığı', () => {
  it('duraklatılmış sayacı başlangıç süresine ve sıfır uyarıya döndürür', () => {
    const reset = createResetFocusTimerSnapshot(50);
    assert.equal(reset.isRunning, false);
    assert.equal(reset.remainingSeconds, 3000);
    assert.equal(reset.distractionCount, 0);
    assert.equal(reset.warnings.length, 0);
  });

  it('oturumu hem sessionStorage hem localStorage üzerinden geri yükler ve çıkışta temizler', () => {
    const session = makeMemoryStorage();
    const local = makeMemoryStorage();

    writeStoredDemoSession(
      { authMode: 'demo', role: 'ogretmen', sinifDuzeyi: '11. Sınıf' },
      { session, local }
    );

    const restoredPrimary = readStoredDemoSession({ session, local });
    assert.equal(restoredPrimary?.role, 'ogretmen');

    // localStorage temizlense bile sessionStorage üzerinden korunmalı
    local.removeItem('timecoach_active_session_v1');
    const restoredFromSession = readStoredDemoSession({ session, local });
    assert.equal(restoredFromSession?.role, 'ogretmen');

    clearStoredDemoSession({ session, local });
    assert.equal(readStoredDemoSession({ session, local }), null);
  });
});
