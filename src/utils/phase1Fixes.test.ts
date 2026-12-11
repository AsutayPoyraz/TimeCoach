// src/utils/phase1Fixes.test.ts
// Faz 1 birim testleri: Veli onay senkronizasyonu, çoklu öğrenci & reaktif isim,
// merkezi structuredClone demo sıfırlama, 15 dk TTL kod doğrulama ve öğretmen not koruması.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyFocusApprovalAtomic,
  resolveApprovalStudentName,
  unlinkStudentFromParentState,
} from './parentSync.ts';
import {
  createDemoParentInviteRecord,
  PARENT_LINK_TTL_MS,
  redeemDemoParentInviteRecord,
} from './parentLinkCodes.ts';
import { validateTeacherGradeInput } from './gradingValidation.ts';
import { createInitialDemoSnapshot, INITIAL_DEMO_STATE } from './demoSeed.ts';

describe('Faz 1.1: Veli Onay İstatistik Senkronizasyonu', () => {
  it('Onayla ve Kaydet isteği pending listeden çıkarır, bloğu tamamlandı yapar ve odak dakikasını ekler', () => {
    const snap = createInitialDemoSnapshot('veli');
    const studentBefore = snap.linkedStudents[0];
    const reqBefore = snap.pendingFocusApprovals[0];
    assert.ok(studentBefore);
    assert.ok(reqBefore);

    const prevFocus = studentBefore.toplamOdakDakika;
    const prevCompleted = studentBefore.tamamlananOturumSayisi;

    const outcome = applyFocusApprovalAtomic({
      pendingApprovals: snap.pendingFocusApprovals,
      blocks: snap.blocks,
      sessions: snap.sessions,
      linkedStudents: snap.linkedStudents,
      istekId: reqBefore.istekId,
      decision: 'onaylandi',
      veliNotu: 'Aferin, düzenli çalıştın.',
      now: new Date('2026-12-11T12:00:00.000Z'),
    });

    assert.equal(outcome.found, true);
    assert.equal(outcome.nextPendingApprovals.length, 0);
    const updatedBlock = outcome.nextBlocks.find((b) => b.blockId === reqBefore.blockId);
    assert.equal(updatedBlock?.durum, 'tamamlandi');

    const updatedStudent = outcome.nextLinkedStudents[0];
    assert.equal(
      updatedStudent.toplamOdakDakika,
      prevFocus + reqBefore.gerceklesenSure
    );
    assert.equal(updatedStudent.tamamlananOturumSayisi, prevCompleted + 1);
    const studentBlock = updatedStudent.haftalikBloklar.find(
      (b) => b.blockId === reqBefore.blockId
    );
    assert.equal(studentBlock?.durum, 'tamamlandi');
    assert.equal(outcome.nextSessions[0]?.veliOnayDurumu, 'onaylandi');
    assert.equal(outcome.nextSessions[0]?.gerceklesenSure, reqBefore.gerceklesenSure);
  });

  it('Reddet kararı isteği bekleyenlerden kaldırır ama bloğu tamamlandı yapmaz veya süre eklemez', () => {
    const snap = createInitialDemoSnapshot('veli');
    const studentBefore = snap.linkedStudents[0];
    const reqBefore = snap.pendingFocusApprovals[0];

    const outcome = applyFocusApprovalAtomic({
      pendingApprovals: snap.pendingFocusApprovals,
      blocks: snap.blocks,
      sessions: snap.sessions,
      linkedStudents: snap.linkedStudents,
      istekId: reqBefore.istekId,
      decision: 'reddedildi',
      veliNotu: '10 dakika daha devam et.',
    });

    assert.equal(outcome.nextPendingApprovals.length, 0);
    assert.equal(outcome.nextLinkedStudents[0].toplamOdakDakika, studentBefore.toplamOdakDakika);
    const block = outcome.nextBlocks.find((b) => b.blockId === reqBefore.blockId);
    assert.equal(block?.durum, 'bekliyor');
  });
});

describe('Faz 1.2 & 1.3: Veli Çoklu Öğrenci Desteği ve Reaktif İsim', () => {
  it('onay kartı studentId üzerinden linkedStudents dizisindeki güncel adı çözümler', () => {
    const snap = createInitialDemoSnapshot('veli');
    const renamedStudents = snap.linkedStudents.map((s) => ({
      ...s,
      adSoyad: 'Deniz Güncel Ad',
    }));
    const req = {
      ...snap.pendingFocusApprovals[0],
      ogrenciAdSoyad: 'Eski Bayat İsim',
    };
    assert.equal(resolveApprovalStudentName(req, renamedStudents), 'Deniz Güncel Ad');
  });

  it('Bağlantıyı Kaldır aksiyonu öğrenciyi ve o öğrenciye ait bekleyen onayları temizler', () => {
    const snap = createInitialDemoSnapshot('veli');
    const student2 = {
      ...snap.linkedStudents[0],
      baglantiId: 902,
      ogrenciUserId: 2,
      adSoyad: 'Elif Aydın',
    };
    const multi = [snap.linkedStudents[0], student2];
    const outcome = unlinkStudentFromParentState({
      linkedStudents: multi,
      pendingApprovals: snap.pendingFocusApprovals,
      baglantiId: 901,
    });

    assert.equal(outcome.nextLinkedStudents.length, 1);
    assert.equal(outcome.nextLinkedStudents[0].ogrenciUserId, 2);
    assert.equal(outcome.nextPendingApprovals.length, 0);
  });
});

describe('Faz 1.4: Merkezi INITIAL_DEMO_STATE ve structuredClone', () => {
  it('createInitialDemoSnapshot mutasyonlara karşı izole derin kopya üretir', () => {
    const first = createInitialDemoSnapshot('veli');
    first.linkedStudents[0].adSoyad = 'Değiştirilmiş Öğrenci';
    first.pendingFocusApprovals.pop();
    first.blocks.push({ ...first.blocks[0], blockId: 999 });

    const second = createInitialDemoSnapshot('veli');
    assert.equal(INITIAL_DEMO_STATE.veli.linkedStudents[0].adSoyad, 'Deniz Yılmaz');
    assert.equal(second.linkedStudents[0].adSoyad, 'Deniz Yılmaz');
    assert.equal(second.pendingFocusApprovals.length, 1);
    assert.equal(second.blocks.some((b) => b.blockId === 999), false);
  });
});

describe('Faz 1.5: 15 Dakika TTL Bağlantı Kodu Doğrulama', () => {
  it('üretilen kodu 15 dk içinde kabul eder, bilinmeyen/süresi dolan/kullanılmış kodu reddeder', () => {
    const issuedAt = new Date('2026-12-11T10:00:00.000Z');
    const record = createDemoParentInviteRecord({
      student: {
        id: 42,
        adSoyad: 'Arda Kaya',
        sinifDuzeyi: '12. Sınıf',
        hedefSinav: 'YKS (TYT + AYT)',
        gunlukHedefDk: 180,
      },
      code: '482910',
      now: issuedAt,
    });

    const missing = redeemDemoParentInviteRecord({
      records: [record],
      code: '999999',
      now: new Date(issuedAt.getTime() + 60_000),
    });
    assert.equal(missing.ok, false);
    if (!missing.ok) assert.equal(missing.reason, 'not_found');

    const expired = redeemDemoParentInviteRecord({
      records: [record],
      code: '482910',
      now: new Date(issuedAt.getTime() + PARENT_LINK_TTL_MS + 1000),
    });
    assert.equal(expired.ok, false);
    if (!expired.ok) assert.equal(expired.reason, 'expired');

    const ok = redeemDemoParentInviteRecord({
      records: [record],
      code: '482910',
      now: new Date(issuedAt.getTime() + 5 * 60_000),
    });
    assert.equal(ok.ok, true);
    if (ok.ok) {
      assert.equal(ok.record.ogrenciUserId, 42);
      const reused = redeemDemoParentInviteRecord({
        records: ok.updatedRecords,
        code: '482910',
        now: new Date(issuedAt.getTime() + 6 * 60_000),
      });
      assert.equal(reused.ok, false);
      if (!reused.ok) assert.equal(reused.reason, 'already_used');
    }
  });
});

describe('Faz 1.6: Öğretmen Boş/Hatalı Notlandırma Koruması', () => {
  it('boş puan, boş geri bildirim veya aralık dışı değerleri reddeder', () => {
    assert.equal(validateTeacherGradeInput('', 'İyi çalışma').ok, false);
    assert.equal(validateTeacherGradeInput('90', '').ok, false);
    assert.equal(validateTeacherGradeInput('105', 'İyi').ok, false);
    assert.equal(validateTeacherGradeInput('120/100', 'İyi').ok, false);
    assert.equal(validateTeacherGradeInput('-10', 'İyi').ok, false);
    assert.equal(validateTeacherGradeInput('AA', 'İyi').ok, false);

    const validNumeric = validateTeacherGradeInput('92', 'Çözüm adımları net.');
    assert.equal(validNumeric.ok, true);
    if (validNumeric.ok) {
      assert.equal(validNumeric.notPuan, '92');
      assert.equal(validNumeric.numericScore, 92);
    }

    const validFraction = validateTeacherGradeInput('85/100', 'Türev işaret tablosunu tekrar et.');
    assert.equal(validFraction.ok, true);
    if (validFraction.ok) {
      assert.equal(validFraction.notPuan, '85/100');
      assert.equal(validFraction.numericScore, 85);
    }
  });
});
