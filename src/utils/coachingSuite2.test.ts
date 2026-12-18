import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeAssignmentQuestionDistractors,
  buildConsolidatedWeeklyFamilyReportHtml,
  buildInteractiveSubmissionSummaryText,
  buildParentTimeOfDayDistractionAnalysis,
  buildPreFocusMistakeTip,
  calculateQuestionPaceSec,
  checkTimestampOverlapsFixedWindows,
  expandRecurringFixedSlotsToBusyWindows,
  getWeeklyDigestAutomationStatus,
  gradeInteractiveQuizAttempt,
  mergeRealDataIntoMasteryHeatmap,
  sanitizeRecurringFixedSlots,
  summarizeBranchTrialExams,
} from './coachingSuite2.ts';
import { generateWeeklySchedule } from './planner.ts';
import {
  importLocalZumreTemplate,
  mergeCloudTeacherTemplates,
  shareLocalZumreTemplate,
  type TeacherTemplateItem,
} from './teacherTemplates.ts';
import type {
  ClassGroupSummary,
  MistakeCard,
  ParentStudentSummary,
  StructuredQuizPayload,
  TrialExamRecord,
  WeeklyParentDigest,
} from '../types/timecoach.ts';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
  };
}

// #1 Sabit Okul / Dershane Haftalık Şablonu
test('Feature #1: generateWeeklySchedule skips recurring sabitBloklar and manual check detects overlaps', () => {
  const fixedSlots = sanitizeRecurringFixedSlots([
    {
      id: 'okul-sabah',
      label: 'Lise Dersleri',
      days: [0, 1, 2, 3, 4],
      startTime: '09:00',
      endTime: '16:00',
      category: 'okul',
    },
    {
      id: 'dershane-pzt',
      label: 'Dershane Etüt',
      days: [0],
      startTime: '17:00',
      endTime: '19:00',
      category: 'dershane',
    },
  ]);

  const busy = expandRecurringFixedSlotsToBusyWindows(fixedSlots);
  assert.equal(busy.length, 6);

  const blocks = generateWeeklySchedule({
    availability: {
      musaitGunler: [0], // Yalnız Pazartesi
      baslangicSaati: '16:00',
      bitisSaati: '21:30',
      dersler: [{ dersAdi: 'Matematik', haftalikSaatHedefi: 4, oncelik: 'yuksek' }],
      dikkatDagiticiSiteler: [],
      sabitBloklar: fixedSlots,
    },
    gunlukHedefDk: 150,
    oturumSuresiDk: 50,
    molaSuresiDk: 10,
    weekStartDate: new Date('2026-12-14T08:00:00'),
    includePastDays: true,
  });

  assert.ok(blocks.length >= 2);
  for (const blk of blocks) {
    const overlap = checkTimestampOverlapsFixedWindows({
      startIso: blk.baslangicZamani,
      durationMin: blk.sureDk,
      recurringSlots: fixedSlots,
    });
    assert.equal(overlap, null, `Blok sabit dershane saatine denk gelmemeli: ${blk.baslangicZamani}`);
  }

  // Manuel çakışma uyarısı doğrulaması (Pazartesi 17:30)
  const manualHit = checkTimestampOverlapsFixedWindows({
    startIso: '2026-12-14T17:30:00',
    durationMin: 45,
    recurringSlots: fixedSlots,
  });
  assert.ok(manualHit);
  assert.match(manualHit.label, /Dershane Etüt/);
});

// #2 Odak Öncesi Kişisel Hata İpucu
test('Feature #2: buildPreFocusMistakeTip matches subject mistake cards and surfaces dominant reason', () => {
  const cards: MistakeCard[] = [
    {
      id: 'm1',
      dersAdi: 'Matematik',
      konu: 'Türev',
      hataNedeni: 'dikkat_hatasi',
      ipucu: 'Ekstremum tablosunda çift kat kök işaret değişmez!',
      notMetni: 'İşaret hatası yaptım.',
      stage: 0,
      nextReviewDate: '2026-12-10',
      createdAt: '2026-12-10T10:00:00.000Z',
    },
    {
      id: 'm2',
      dersAdi: 'Matematik',
      konu: 'Limit',
      hataNedeni: 'dikkat_hatasi',
      notMetni: 'Payda 0 kontrolü unutuldu.',
      stage: 1,
      nextReviewDate: '2026-12-28',
      createdAt: '2026-12-09T10:00:00.000Z',
    },
  ];

  const tip = buildPreFocusMistakeTip(cards, 'Matematik', new Date('2026-12-18T12:00:00'));
  assert.ok(tip);
  assert.equal(tip.totalCards, 2);
  assert.equal(tip.dueCount, 1);
  assert.equal(tip.dominantReason, 'dikkat_hatasi');
  assert.equal(tip.recentTopic, 'Türev');
  assert.match(tip.hintText, /çift kat kök/);

  const noMatch = buildPreFocusMistakeTip(cards, 'Tarih');
  assert.equal(noMatch, null);
});

// #3 & #9 İnteraktif Çıkış Testi + Soru Bazlı Çeldirici Analizi
test('Features #3 & #9: interactive quiz grading and question distractor analysis identify top wrong choice', () => {
  const quiz: StructuredQuizPayload = {
    kind: 'exit_ticket',
    subject: 'Fizik',
    topicId: 'newton',
    topicName: 'Newton Hareket Yasaları',
    estimatedMinutes: 5,
    questions: [
      {
        q: '4 kg kütleye 20 N net kuvvet etki ederse ivme nedir?',
        options: ['2 m/s²', '4 m/s²', '5 m/s²', '8 m/s²'],
        correct_index: 2,
        explanation: 'a = F/m = 20/4 = 5.',
      },
      {
        q: 'Sabit hızda net kuvvet nedir?',
        options: ['Sıfır', 'Pozitif sabit', 'Artar', 'Kütleyle ters orantılı'],
        correct_index: 0,
        explanation: 'Sabit hızda ivme sıfırdır.',
      },
    ],
  };

  const att1 = gradeInteractiveQuizAttempt(quiz, [1, 0]); // S1 yanlış (B), S2 doğru (A)
  const att2 = gradeInteractiveQuizAttempt(quiz, [1, 0]); // S1 yanlış (B), S2 doğru (A)
  const att3 = gradeInteractiveQuizAttempt(quiz, [2, 0]); // İkisi de doğru

  assert.equal(att1.correctCount, 1);
  assert.equal(att1.scorePct, 50);
  const summary = buildInteractiveSubmissionSummaryText(quiz, att1);
  assert.match(summary, /1\/2 doğru \(%50\)/);

  const distractors = analyzeAssignmentQuestionDistractors(quiz, [
    { quizAttempt: att1 },
    { quizAttempt: att2 },
    { quizAttempt: att3 },
  ]);

  assert.equal(distractors.length, 2);
  assert.equal(distractors[0].wrongCount, 2);
  assert.equal(distractors[0].wrongPct, 67);
  assert.equal(distractors[0].topWrongOptionLetter, 'B');
  assert.equal(distractors[0].topWrongOptionText, '4 m/s²');
  assert.equal(distractors[1].wrongCount, 0);
  assert.equal(distractors[1].topWrongOptionLetter, null);
});

// #4 Branş Denemesi & Soru Hızı
test('Feature #4: calculateQuestionPaceSec and summarizeBranchTrialExams compute branch metrics', () => {
  assert.equal(calculateQuestionPaceSec(30, 40), 45);
  assert.equal(calculateQuestionPaceSec(0, 40), null);

  const exams: TrialExamRecord[] = [
    {
      id: 'ex-full',
      sinavAdi: 'TYT Genel',
      sinavTipi: 'TYT',
      tarih: '2026-12-01',
      dersSonuclari: [{ dersAdi: 'Türkçe', dogru: 30, yanlis: 4, bos: 6, net: 29 }],
      toplamNet: 29,
      createdAt: '2026-12-01T10:00:00Z',
      isBranchExam: false,
    },
    {
      id: 'ex-b1',
      sinavAdi: 'Matematik Branş 1',
      sinavTipi: 'TYT',
      tarih: '2026-12-05',
      dersSonuclari: [{ dersAdi: 'Matematik', dogru: 24, yanlis: 4, bos: 12, net: 23 }],
      toplamNet: 23,
      createdAt: '2026-12-05T10:00:00Z',
      isBranchExam: true,
      branchSubject: 'Matematik',
      durationMin: 60,
      totalQuestions: 40,
    },
    {
      id: 'ex-b2',
      sinavAdi: 'Matematik Branş 2',
      sinavTipi: 'TYT',
      tarih: '2026-12-12',
      dersSonuclari: [{ dersAdi: 'Matematik', dogru: 28, yanlis: 4, bos: 8, net: 27 }],
      toplamNet: 27,
      createdAt: '2026-12-12T10:00:00Z',
      isBranchExam: true,
      branchSubject: 'Matematik',
      durationMin: 40,
      totalQuestions: 40,
    },
  ];

  const summary = summarizeBranchTrialExams(exams, 'Matematik');
  assert.equal(summary.totalCount, 2);
  assert.equal(summary.latestNet, 27);
  assert.equal(summary.bestNet, 27);
  assert.equal(summary.netDelta, 4);
  assert.equal(summary.avgPaceSecPerQ, 75); // (90 sn + 60 sn) / 2
});

// #5 & #6 Veli Haftalık Rapor + Saat & Ders Dikkat Denge Analizi
test('Features #5 & #6: weekly parent digest automation and time-of-day distraction balance work together', () => {
  const sundayStatus = getWeeklyDigestAutomationStatus(new Date('2026-12-20T18:00:00')); // Pazar
  assert.equal(sundayStatus.isSundayOrWeekendReady, true);
  assert.match(sundayStatus.badgeText, /Pazar Akşamı/);

  const student: ParentStudentSummary = {
    baglantiId: 1,
    ogrenciUserId: 101,
    adSoyad: 'Elif Demir',
    sinifDuzeyi: '12. Sınıf',
    hedefSinav: 'YKS',
    gunlukHedefDk: 120,
    kacirilanOturumSayisi: 1,
    bekleyenBlokSayisi: 0,
    toplamOdakDakika: 150,
    tamamlananOturumSayisi: 3,
    toplamDikkatUyarisi: 4,
    haftalikHedefDk: 600,
    haftalikHedefTamamlanmaYuzdesi: 25,
    haftalikBloklar: [
      {
        blockId: 1,
        dersAdi: 'Matematik',
        baslangicZamani: '2026-12-14T09:30:00',
        sureDk: 50,
        durum: 'tamamlandi',
        gerceklesenSureDk: 50,
      },
      {
        blockId: 2,
        dersAdi: 'Fizik',
        baslangicZamani: '2026-12-14T21:30:00',
        sureDk: 50,
        durum: 'atlandi',
        gerceklesenSureDk: 0,
      },
    ],
    distractionEvents: [
      { id: 'd1', sessionId: 's1', domain: 'youtube.com', durationSec: 90, source: 'visibility_api', createdAt: '2026-12-14T21:45:00' },
      { id: 'd2', sessionId: 's1', domain: 'instagram.com', durationSec: 60, source: 'visibility_api', createdAt: '2026-12-14T22:00:00' },
    ],
  };

  const balance = buildParentTimeOfDayDistractionAnalysis(student);
  assert.equal(balance.hasData, true);
  assert.match(balance.peakFocusBucketLabel ?? '', /Sabah/);
  assert.match(balance.sensitiveBucketLabel ?? '', /Gece 21\+/);
  assert.equal(balance.bySubject.length, 2);

  const digest: WeeklyParentDigest = {
    id: 'dig-1',
    studentId: 101,
    weekStart: '2026-12-14',
    consistencyScore: 78,
    highlights: ['3 odak bloğu başarıyla tamamlandı.'],
    energyNote: 'Sabah blokları çok verimli.',
    conversationStarter: 'Bu hafta en keyif aldığın konu hangisiydi?',
    createdAt: '2026-12-18T10:00:00Z',
  };

  const html = buildConsolidatedWeeklyFamilyReportHtml({
    student,
    digest,
    goalContract: {
      ogrenciUserId: 101,
      haftalikBlokHedef: 12,
      haftalikOdakHedefDk: 600,
      ogrenciNotu: 'Hazırım',
      veliNotu: 'Destekliyoruz',
      ogrenciOnayi: true,
      veliOnayi: true,
      odulHedefi: 'Hafta sonu sinema',
      odulTeslimEdildi: false,
      odulTeslimTarihi: null,
      updatedAt: '2026-12-14T09:00:00Z',
    },
    cheers: [
      {
        id: 'ch-1',
        parentId: 10,
        studentId: 101,
        badgeType: 'harika_gidiyorsun',
        message: 'Harika odaklandın!',
        seenAt: null,
        createdAt: '2026-12-15T12:00:00Z',
      },
    ],
  });

  assert.match(html, /Elif Demir/);
  assert.match(html, /Hafta sonu sinema/);
  assert.match(html, /Harika odaklandın!/);
});

// #8 Kapalı Döngü Isı Haritası Veri Birleştirme
test('Feature #8: mergeRealDataIntoMasteryHeatmap overrides baseline cells with real student quiz and mistake data', () => {
  const topics = [
    { topicId: 'mat-turev', subject: 'Matematik', topicName: 'Türev ve Ekstremum' },
    { topicId: 'fiz-newton', subject: 'Fizik', topicName: 'Newton Yasaları' },
  ];
  const baseRows = [
    {
      studentId: 11,
      studentName: 'Ahmet Kaya',
      scoresByTopic: {
        'mat-turev': { score: 65, mistakeCount: 0 },
        'fiz-newton': { score: 65, mistakeCount: 0 },
      },
    },
  ];
  const groups: ClassGroupSummary[] = [
    {
      grupId: 1,
      ogretmenUserId: 1,
      grupAdi: '12-A',
      davetKodu: 'SNF-TEST',
      ogretmenAdSoyad: 'Öğretmen',
      uyeSayisi: 1,
      createdAt: '2026-12-15T08:00:00Z',
      assignments: [
        {
          odevId: 50,
          grupId: 1,
          baslik: 'Türev Çıkış Testi',
          aciklama: null,
          dosyaUrl: null,
          dosyaAdi: null,
          sonTarih: null,
          createdAt: '2026-12-15T09:00:00Z',
          structuredQuiz: {
            kind: 'exit_ticket',
            subject: 'Matematik',
            topicId: 'mat-turev',
            topicName: 'Türev ve Ekstremum',
            estimatedMinutes: 5,
            questions: [
              { q: 'S1', options: ['A', 'B'], correct_index: 0, explanation: '' },
              { q: 'S2', options: ['A', 'B'], correct_index: 0, explanation: '' },
            ],
          },
          submissions: [
            {
              cevapId: 90,
              odevId: 50,
              ogrenciUserId: 11,
              ogrenciAdSoyad: 'Ahmet Kaya',
              cevapMetni: '1/2 doğru',
              cevapDosyaUrl: null,
              cevapDosyaAdi: null,
              notPuan: '50',
              ogretmenGeriBildirimi: null,
              createdAt: '2026-12-15T10:00:00Z',
              quizAttempt: {
                selectedAnswers: [0, 1],
                correctCount: 1,
                totalQuestions: 2,
                scorePct: 50,
                completedAt: '2026-12-15T10:00:00Z',
              },
            },
          ],
        },
      ],
    },
  ];

  const merged = mergeRealDataIntoMasteryHeatmap({
    topics,
    baseRows,
    classGroups: groups,
    studentDetailsById: {},
  });

  assert.equal(merged.hasRealSignals, true);
  assert.equal(merged.liveCellCount, 1);
  assert.equal(merged.rows[0].scoresByTopic['mat-turev'].score, 50);
  assert.equal(merged.rows[0].scoresByTopic['fiz-newton'].score, 65);
});

// #10 Öğretmen Şablon Bulut Birleştirme & Zümre Paylaşım Kodu
test('Feature #10: shareLocalZumreTemplate, importLocalZumreTemplate, and mergeCloudTeacherTemplates work end-to-end', () => {
  const storage = createMemoryStorage();
  const sample: TeacherTemplateItem = {
    id: 'tpl-custom-1',
    kind: 'assignment',
    name: 'Fonksiyonlar Tarama',
    title: 'Fonksiyonlar 15 Soru',
    description: 'Birebir ve örten fonksiyonlar tarama seti',
    subject: 'Matematik',
    createdAt: '2026-12-18T08:00:00Z',
  };

  const merged = mergeCloudTeacherTemplates([sample], [
    { ...sample, id: 'tpl-cloud-2', name: 'Bulut Şablonu', createdAt: '2026-12-18T09:00:00Z' },
  ]);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].syncedToCloud, true);

  const shared = shareLocalZumreTemplate(sample, 'Selim Hoca', storage);
  assert.match(shared.shareCode, /^ZMR-/);

  const imported = importLocalZumreTemplate('ZMR-TUREV3', storage);
  assert.equal(imported.ok, true);
  if (imported.ok) {
    assert.match(imported.imported.name, /Zümre/);
  }
});
