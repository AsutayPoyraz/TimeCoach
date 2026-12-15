// src/utils/smartFeatures.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  analyzeFocusRhythm,
  buildAutopilotRebalancePlan,
  buildHeuristicMistakeExtractionFromHint,
  buildMicroInterventionAssignmentDraft,
  buildParentRecoveryProposal,
  checkGoalReachedTransition,
  computeContractRewardProgress,
  computeSubjectRoiScores,
  matchCurriculumTopicForMistake,
  parseAndValidateMistakeExtraction,
  recommendIdealBlockForSubject,
  validateGoalContractInput,
} from './smartFeatures.ts';
import {
  approveParentRecoveryInWorld,
  createInitialSharedDemoWorld,
  deliverContractRewardInWorld,
  projectStudentSummaryForParent,
  projectTeacherMicroInterventions,
} from './crossRoleSync.ts';
import { applyFocusApprovalAtomic } from './parentSync.ts';
import { summarizeParentBlocks } from './metrics.ts';

test('Özellik 1: ROI skorları ve Autopilot top-3 çakışmasız telafi planı üretir', () => {
  const now = new Date();
  const world = createInitialSharedDemoWorld(now);
  const scores = computeSubjectRoiScores({
    blocks: world.studentBlocks,
    sessions: world.studentSessions,
    academicState: world.studentAcademicState,
    referenceDate: now,
  });

  assert.ok(scores.length >= 3);
  assert.ok(scores[0].roiNetPerHour >= scores[1].roiNetPerHour - 0.5);
  assert.equal(scores[0].dersAdi, 'Matematik');

  const plan = buildAutopilotRebalancePlan({
    blocks: world.studentBlocks,
    sessions: world.studentSessions,
    academicState: world.studentAcademicState,
    availability: world.studentProfile.haftalikMusaitlik,
    referenceDate: now,
  });

  assert.equal(plan.slots.length, 3);
  assert.ok(plan.totalEstimatedNetGain > 0);
  assert.ok(plan.missedBlocksCount >= 2);
});

test('Özellik 1: Veli telafi önerisi oluşturur ve onaylandığında öğrenci bloğuna eklenir', () => {
  const ref = new Date();
  const world = createInitialSharedDemoWorld(ref);
  const parentSummary = projectStudentSummaryForParent(world, ref);

  assert.ok(parentSummary.onerilenTelafiPlani);
  assert.ok(parentSummary.onerilenTelafiPlani.missedCount >= 2);

  const proposal = buildParentRecoveryProposal({
    ogrenciUserId: 1,
    blocks: world.studentBlocks,
    sessions: world.studentSessions,
    academicState: world.studentAcademicState,
    referenceDate: ref,
  });
  assert.ok(proposal);

  const { world: updatedWorld, block } = approveParentRecoveryInWorld(world, {
    dersAdi: proposal.dersAdi,
    konuNotu: proposal.konuNotu,
    baslangicZamani: proposal.baslangicZamani,
    sureDk: proposal.sureDk,
  });
  assert.equal(updatedWorld.studentBlocks.length, world.studentBlocks.length + 1);
  assert.equal(block.kaynak, 'ai_oneri');
});

test('Özellik 1: Öğretmen Mikro Müdahale kartı ortak yanlış kartı olan öğrencileri gruplar', () => {
  const world = createInitialSharedDemoWorld(new Date('2026-12-10T10:00:00.000Z'));
  const interventions = projectTeacherMicroInterventions(world);
  assert.ok(interventions.length >= 2);
  const mathCluster = interventions.find((c) => c.dersAdi === 'Matematik');
  assert.ok(mathCluster);
  assert.ok(mathCluster.studentCount >= 2);
  assert.ok(mathCluster.studentNames.includes('Deniz Yılmaz'));
});

test('Özellik 2: Mistake JSON doğrulaması ve müfredat kazanım eşleşmesi', () => {
  const match = matchCurriculumTopicForMistake('Matematik', 'Türev — Ekstremum Noktaları', '11. Sınıf', 'YKS');
  assert.ok(match);
  assert.equal(match.id, 'mat-ayt-3');

  const parsed = parseAndValidateMistakeExtraction(
    JSON.stringify({
      dersAdi: 'Matematik',
      konu: 'Türev ve Ekstremum',
      hataNedeni: 'dikkat_hatasi',
      zorlukSeviyesi: 'zor',
      ipucu: 'Önce birinci türevin köklerini bul.',
      notMetni: 'İşaret tablosunda çift katlı kökte işaret değiştirme.',
    }),
    { source: 'ai', modelUsed: 'gemini-4-hydrogen' }
  );

  assert.equal(parsed.zorlukSeviyesi, 'zor');
  assert.equal(parsed.matchedTopicId, 'mat-ayt-3');

  const heuristic = buildHeuristicMistakeExtractionFromHint({
    hintText: 'Optik ince kenarlı mercek sorusu',
  });
  assert.equal(heuristic.dersAdi, 'Fizik');
  assert.equal(heuristic.matchedTopicId, 'fiz-tyt-2');
});

test('Özellik 3: Dikkat Röntgeni 3 oturum altında kilitli, >=3 oturumda açık ve öneri döner', () => {
  const world = createInitialSharedDemoWorld(new Date('2026-12-10T10:00:00.000Z'));
  const locked = analyzeFocusRhythm({
    sessions: world.studentSessions.slice(0, 2),
    blocks: world.studentBlocks,
  });
  assert.equal(locked.unlocked, false);

  const unlocked = analyzeFocusRhythm({
    sessions: world.studentSessions,
    blocks: world.studentBlocks,
  });
  assert.equal(unlocked.unlocked, true);
  assert.ok(unlocked.subjectInsights.length >= 1);
  assert.ok(unlocked.hourBuckets.length === 8);
  assert.ok(unlocked.overallSummary.includes('dakikada'));

  const rec = recommendIdealBlockForSubject({
    dersAdi: 'Fizik',
    sessions: world.studentSessions,
    blocks: world.studentBlocks,
  });
  assert.equal(rec.fromXray, true);
  assert.ok(rec.sureDk >= 25 && rec.sureDk <= 55);
});

test('Özellik 4: Sözleşme Ödül İlerleme Çubuğu ve validasyonlar doğru hesaplanır', () => {
  const world = createInitialSharedDemoWorld(new Date('2026-12-10T10:00:00.000Z'));
  const progress = computeContractRewardProgress({
    goalContract: world.goalContract,
    totalFocusedMinutes: 145,
  });
  assert.equal(progress.targetDk, 1050);
  assert.equal(progress.remainingDk, 905);
  assert.equal(progress.isGoalReached, false);

  const completedProgress = computeContractRewardProgress({
    goalContract: world.goalContract,
    totalFocusedMinutes: 1100,
  });
  assert.equal(completedProgress.pct, 100);
  assert.equal(completedProgress.isGoalReached, true);
  assert.equal(completedProgress.canParentDeliver, true);

  const deliveredWorld = deliverContractRewardInWorld(world);
  assert.equal(deliveredWorld.goalContract.odulTeslimEdildi, true);

  const badValidation = validateGoalContractInput({
    haftalikOdakHedefDk: 30,
    haftalikBlokHedef: 10,
    odulHedefi: 'ab',
  });
  assert.equal(badValidation.ok, false);

  const emptyRewardValidation = validateGoalContractInput({
    haftalikOdakHedefDk: 600,
    haftalikBlokHedef: 10,
    odulHedefi: '',
  });
  assert.equal(emptyRewardValidation.ok, false);
  assert.ok(emptyRewardValidation.error?.includes('boş bırakılamaz'));

  const whitespaceRewardValidation = validateGoalContractInput({
    haftalikOdakHedefDk: 600,
    haftalikBlokHedef: 10,
    odulHedefi: '   ',
  });
  assert.equal(whitespaceRewardValidation.ok, false);
});

test('Özellik 1 & 4 Yardımcıları: Mikro müdahale ödev taslağı ve %100 hedef geçişi', () => {
  const ref = new Date('2026-12-10T10:00:00.000Z');
  const world = createInitialSharedDemoWorld(ref);
  const interventions = projectTeacherMicroInterventions(world);
  assert.ok(interventions.length >= 1);

  const draft = buildMicroInterventionAssignmentDraft(interventions[0], ref);
  assert.equal(draft.grupId, interventions[0].grupId);
  assert.ok(draft.baslik.includes(interventions[0].dersAdi));
  assert.ok(draft.aciklama.includes(interventions[0].konu));
  assert.ok(new Date(draft.sonTarih).getTime() > ref.getTime());

  assert.equal(
    checkGoalReachedTransition({ prevMinutes: 980, nextMinutes: 1050, weeklyTargetDk: 1050 }),
    true
  );
  assert.equal(
    checkGoalReachedTransition({ prevMinutes: 1050, nextMinutes: 1100, weeklyTargetDk: 1050 }),
    false
  );
  assert.equal(
    checkGoalReachedTransition({ prevMinutes: 400, nextMinutes: 800, weeklyTargetDk: 1050 }),
    false
  );
});

test('Özellik 3 & Veli Onayı: applyFocusApprovalAtomic molaVerilenDk değerini korur', () => {
  const now = new Date('2026-12-10T18:00:00.000Z');
  const world = createInitialSharedDemoWorld(now);
  const block = world.studentBlocks[0];
  const pendingReq = {
    istekId: 9001,
    blockId: block.blockId,
    ogrenciUserId: world.studentProfile.id,
    ogrenciAdSoyad: world.studentProfile.adSoyad,
    dersAdi: block.dersAdi,
    hedefSureDk: block.sureDk,
    gerceklesenSure: 42,
    gerceklesenSaniye: 42 * 60,
    molaVerilenDk: 7,
    engellenenUygulamaSayisi: 1,
    kesintiNedeni: 'Kısa mola',
    markCompleted: true,
    durum: 'bekliyor' as const,
    veliNotu: null,
    createdAt: now.toISOString(),
  };

  const parentSummary = projectStudentSummaryForParent(world, now);
  const res = applyFocusApprovalAtomic({
    pendingApprovals: [pendingReq],
    blocks: world.studentBlocks,
    sessions: world.studentSessions,
    linkedStudents: [parentSummary],
    istekId: 9001,
    decision: 'onaylandi',
    veliNotu: 'Aferin',
    now,
  });

  assert.equal(res.found, true);
  assert.ok(res.newSession);
  assert.equal(res.newSession.molaVerilenDk, 7);
});

test('Veli Telafi Planı missedCount değeri haftalikBloklar özetindeki missedOrDelayed sayısıyla birebir eşleşir', () => {
  const ref = new Date();
  const baseWorld = createInitialSharedDemoWorld(ref);
  const baseSummary = projectStudentSummaryForParent(baseWorld, ref);
  const baseCounts = summarizeParentBlocks({
    blocks: baseSummary.haftalikBloklar,
    referenceDate: ref,
  });
  assert.ok(baseSummary.onerilenTelafiPlani);
  assert.equal(baseSummary.onerilenTelafiPlani.missedCount, baseCounts.missedOrDelayed);

  // 25 blokluk senaryoda da visibleBlocks slice uyumu korunmalı
  const extraPastBlocks = Array.from({ length: 12 }, (_, idx) => ({
    blockId: 9000 + idx,
    userId: baseWorld.studentProfile.id,
    dersAdi: 'Matematik',
    konuNotu: `Ekstra Geçmiş Blok ${idx}`,
    baslangicZamani: new Date(ref.getTime() - (idx + 5) * 24 * 60 * 60 * 1000).toISOString(),
    sureDk: 45,
    molaDk: 10,
    durum: 'atlandi' as const,
    kaynak: 'kural_motoru' as const,
  }));
  const largeWorld = {
    ...baseWorld,
    studentBlocks: [...extraPastBlocks, ...baseWorld.studentBlocks],
  };
  const largeSummary = projectStudentSummaryForParent(largeWorld, ref);
  const largeCounts = summarizeParentBlocks({
    blocks: largeSummary.haftalikBloklar,
    referenceDate: ref,
  });
  assert.ok(largeSummary.onerilenTelafiPlani);
  assert.equal(largeSummary.onerilenTelafiPlani.missedCount, largeCounts.missedOrDelayed);
});


