// src/utils/parentApprovalFlow.test.ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PARENT_APPROVAL_TIMEOUT_MS,
  applyFocusApprovalAtomic,
  expireTimedOutFocusApprovalAtomic,
  formatApprovalCountdown,
  getApprovalTimeoutRemainingMs,
  isApprovalTimedOut,
} from './parentSync.ts';
import { createInitialDemoSnapshot } from './demoSeed.ts';
import type { FocusApprovalRequest } from '../types/timecoach.ts';

describe('Veli Onaylı Oturum Tamamlama ve 5 Dakika Zaman Aşımı Akışı', () => {
  it('5 dakikalık geri sayım ve MM:SS formatını doğru hesaplar', () => {
    const createdAt = '2026-12-13T10:00:00.000Z';
    const t0 = Date.parse(createdAt);

    assert.equal(PARENT_APPROVAL_TIMEOUT_MS, 300_000);
    assert.equal(getApprovalTimeoutRemainingMs(createdAt, t0), 300_000);
    assert.equal(formatApprovalCountdown(300_000), '05:00');

    const t4m59s = t0 + 299_000;
    assert.equal(getApprovalTimeoutRemainingMs(createdAt, t4m59s), 1_000);
    assert.equal(formatApprovalCountdown(1_000), '00:01');
    assert.equal(isApprovalTimedOut({ createdAt, durum: 'bekliyor' }, t4m59s), false);

    const t5m = t0 + 300_000;
    assert.equal(getApprovalTimeoutRemainingMs(createdAt, t5m), 0);
    assert.equal(formatApprovalCountdown(0), '00:00');
    assert.equal(isApprovalTimedOut({ createdAt, durum: 'bekliyor' }, t5m), true);

    // Yanıtlanmış istek zaman aşımına düşmez
    assert.equal(isApprovalTimedOut({ createdAt, durum: 'onaylandi' }, t5m + 60_000), false);
    assert.equal(isApprovalTimedOut({ createdAt, durum: 'reddedildi' }, t5m + 60_000), false);
  });

  it('veli 5 dakika içinde onaylarsa oturum ve blok hemen tamamlanır', () => {
    const snap = createInitialDemoSnapshot('veli');
    const studentSnap = createInitialDemoSnapshot('ogrenci');
    assert.equal(studentSnap.hasLinkedParent, true);
    assert.ok(studentSnap.approvedParents.length > 0);

    const req: FocusApprovalRequest = {
      istekId: 9001,
      ogrenciUserId: 1,
      ogrenciAdSoyad: 'Deniz Yılmaz',
      blockId: 106,
      dersAdi: 'Matematik',
      hedefSureDk: 50,
      gerceklesenSure: 42,
      gerceklesenSaniye: 2520,
      molaVerilenDk: 0,
      engellenenUygulamaSayisi: 0,
      kesintiNedeni: 'Oturumu tamamlama onayı bekleniyor',
      markCompleted: true,
      durum: 'bekliyor',
      veliNotu: null,
      createdAt: '2026-12-13T10:00:00.000Z',
    };

    const res = applyFocusApprovalAtomic({
      pendingApprovals: [req],
      blocks: studentSnap.blocks,
      sessions: studentSnap.sessions,
      linkedStudents: snap.linkedStudents,
      istekId: 9001,
      decision: 'onaylandi',
      veliNotu: 'Ellerine sağlık, dinlenebilirsin.',
      now: new Date('2026-12-13T10:01:30.000Z'),
    });

    assert.equal(res.found, true);
    assert.equal(res.nextPendingApprovals.length, 0);
    assert.equal(res.resolvedRequest?.durum, 'onaylandi');
    assert.equal(res.nextBlocks.find((b) => b.blockId === 106)?.durum, 'tamamlandi');
    assert.equal(res.nextSessions[0]?.veliOnayDurumu, 'onaylandi');
  });

  it('5 dakika dolduğunda bekleyen istek zaman_asimi durumuna alınıp geçmişe taşınır', () => {
    const req: FocusApprovalRequest = {
      istekId: 9002,
      ogrenciUserId: 1,
      ogrenciAdSoyad: 'Deniz Yılmaz',
      blockId: 106,
      dersAdi: 'Matematik',
      hedefSureDk: 50,
      gerceklesenSure: 50,
      gerceklesenSaniye: 3000,
      molaVerilenDk: 0,
      engellenenUygulamaSayisi: 0,
      kesintiNedeni: 'Oturumu tamamlama onayı bekleniyor',
      markCompleted: true,
      durum: 'bekliyor',
      veliNotu: null,
      createdAt: '2026-12-13T10:00:00.000Z',
    };

    const expiredAt = new Date('2026-12-13T10:05:05.000Z');
    const out = expireTimedOutFocusApprovalAtomic({
      pendingApprovals: [req],
      approvalHistory: [],
      istekId: 9002,
      now: expiredAt,
    });

    assert.equal(out.found, true);
    assert.equal(out.nextPendingApprovals.length, 0);
    assert.equal(out.nextApprovalHistory.length, 1);
    assert.equal(out.expiredRequest?.durum, 'zaman_asimi');
    assert.equal(out.expiredRequest?.yanitlanmaZamani, expiredAt.toISOString());
  });
});
