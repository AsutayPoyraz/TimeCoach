// src/utils/phase5Fixes.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendParentTeacherMessageInWorld,
  assignStudyBlocksInSharedWorld,
  computeCurriculumProgressSummary,
  createInitialSharedDemoWorld,
  formatModelNameAscii,
  formatScoreDisplay,
  projectClassGroupsForRole,
  projectStudentSummaryForParent,
  projectTeacherPilotStats,
  projectTeacherStudentDetail,
  readSharedDemoWorld,
  resolveEffectiveWeeklyGoal,
  writeSharedDemoWorld,
} from './crossRoleSync.ts';
import type { StorageLike } from './phase3Features.ts';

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

test('Cross-role sync propagates student focus session updates to Parent and Teacher projections', () => {
  const world = createInitialSharedDemoWorld(new Date('2026-12-12T12:00:00Z'));
  const beforeParent = projectStudentSummaryForParent(world);
  const beforeTeacher = projectTeacherPilotStats(world);
  const beforeDetail = projectTeacherStudentDetail(world, 1);

  assert.equal(beforeParent.toplamOdakDakika, 145);
  assert.ok(beforeDetail && beforeDetail.toplamOdakDakika === 145);

  world.studentSessions.push({
    sessionId: 9999,
    blockId: 106,
    userId: 1,
    hedefSureDk: 50,
    gerceklesenSure: 15,
    gerceklesenSaniye: 900,
    engellenenUygulamaSayisi: 0,
    kesintiNedeni: null,
    veliOnayDurumu: 'onaylandi',
    baslangicZamani: '2026-12-12T12:00:00Z',
    bitisZamani: '2026-12-12T12:15:00Z',
  });

  const afterParent = projectStudentSummaryForParent(world);
  const afterTeacher = projectTeacherPilotStats(world);
  const afterDetail = projectTeacherStudentDetail(world, 1);

  assert.equal(afterParent.toplamOdakDakika, 160);
  assert.equal(afterDetail?.toplamOdakDakika, 160);
  assert.equal(
    afterTeacher.toplamTamamlananOturum,
    beforeTeacher.toplamTamamlananOturum + 1
  );
});

test('Parent goal contract weekly target dynamically overrides 1050 dk default in summary card', () => {
  const world = createInitialSharedDemoWorld(new Date('2026-12-12T12:00:00Z'));
  assert.equal(resolveEffectiveWeeklyGoal({ gunlukHedefDk: 150, goalContract: world.goalContract }), 1050);

  world.goalContract = {
    ...world.goalContract,
    haftalikOdakHedefDk: 1200,
    updatedAt: '2026-12-12T12:30:00Z',
  };

  const parentSummary = projectStudentSummaryForParent(world);
  assert.equal(parentSummary.haftalikHedefDk, 1200);
  // 145 / 1200 = 12.08% -> 12%
  assert.equal(parentSummary.haftalikHedefTamamlanmaYuzdesi, 12);
});

test('Teacher assigning weekly study block targets individual student or whole class and syncs to student blocks', () => {
  const world = createInitialSharedDemoWorld(new Date('2026-12-12T12:00:00Z'));

  const singleResult = assignStudyBlocksInSharedWorld(world, {
    grupId: 801,
    targetStudentUserId: 1,
    dersAdi: 'Kimya',
    konuNotu: 'Asit-Baz Dengesi Tekrar',
    baslangicZamani: '2026-12-13T17:00:00.000Z',
    sureDk: 45,
    molaDk: 10,
  });

  assert.equal(singleResult.assignedCount, 1);
  const assignedStudentBlock = singleResult.world.studentBlocks.find(
    (b) => b.dersAdi === 'Kimya' && b.kaynak === 'ogretmen'
  );
  assert.ok(assignedStudentBlock);
  assert.equal(assignedStudentBlock?.konuNotu, 'Asit-Baz Dengesi Tekrar');

  const classResult = assignStudyBlocksInSharedWorld(singleResult.world, {
    grupId: 801,
    targetStudentUserId: null,
    dersAdi: 'Fizik',
    konuNotu: 'Optik Genel Tarama',
    baslangicZamani: '2026-12-14T18:00:00.000Z',
    sureDk: 50,
  });

  assert.equal(classResult.assignedCount, 5);
  assert.ok(
    classResult.world.peerProfiles[2].blocks.some(
      (b) => b.dersAdi === 'Fizik' && b.kaynak === 'ogretmen'
    )
  );
});

test('Parent curriculum progress summary and Parent-Teacher messaging sync cleanly', () => {
  const world = createInitialSharedDemoWorld(new Date('2026-12-12T12:00:00Z'));
  const summary = computeCurriculumProgressSummary({
    sinifDuzeyi: world.studentProfile.sinifDuzeyi,
    hedefSinav: world.studentProfile.hedefSinav,
    curriculumStatus: world.studentAcademicState.curriculumStatus,
  });

  assert.ok(summary.toplamKonu > 0);
  assert.ok(summary.tamamlananKonu >= 4);
  assert.ok(summary.genelYuzde > 0);
  assert.ok(summary.dersBazli.some((d) => d.dersAdi === 'Matematik'));

  const msgRes = appendParentTeacherMessageInWorld(world, {
    gonderenRol: 'veli',
    gonderenAdSoyad: 'Selin Yılmaz (Veli)',
    ogrenciUserId: 1,
    ogrenciAdSoyad: 'Deniz Yılmaz',
    baslik: 'Deneme Takibi',
    icerik: 'Teşekkürler hocam, hafta sonu tekrar bloğunu programa ekledik.',
  });

  assert.equal(msgRes.world.parentTeacherMessages[0].gonderenRol, 'veli');
  assert.equal(msgRes.world.parentTeacherMessages.length, world.parentTeacherMessages.length + 1);
});

test('SharedDemoWorld round-trips through storage and projects student class submissions', () => {
  const storage = makeMemoryStorage();
  const world = createInitialSharedDemoWorld(new Date('2026-12-12T12:00:00Z'));
  // Öğretmen Deniz'in ödevini notlandırır
  world.classGroups[0].assignments[0].submissions![0].notPuan = '88/100';
  world.classGroups[0].assignments[0].submissions![0].ogretmenGeriBildirimi = 'Çok düzenli çözüm!';
  writeSharedDemoWorld(world, storage);

  const restored = readSharedDemoWorld(storage);
  const studentGroups = projectClassGroupsForRole(restored, 'ogrenci', 1);
  assert.equal(studentGroups[0].assignments[0].mySubmission?.notPuan, '88/100');
  assert.equal(
    studentGroups[0].assignments[0].mySubmission?.ogretmenGeriBildirimi,
    'Çok düzenli çözüm!'
  );
});

test('Score normalization and ASCII model uppercasing avoid Turkish İ dotted bug', () => {
  assert.equal(formatScoreDisplay('85'), '85/100');
  assert.equal(formatScoreDisplay('85/100'), '85/100');
  assert.equal(formatScoreDisplay('  '), '');
  assert.equal(formatModelNameAscii('gemini-4-hydrogen'), 'GEMINI-4-HYDROGEN');
  assert.ok(!formatModelNameAscii('gemini-4-hydrogen').includes('İ'));
});
