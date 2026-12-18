// src/utils/powerSuite.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  analyzeBlueprintErrors,
  buildClassComparisonMetrics,
  buildCsvDocument,
  buildExamWeekHomePlan,
  buildOpticalSections,
  buildOpticalWrongNumbers,
  buildPositiveMilestoneTimeline,
  buildPrintableFormulaSheetHtml,
  calcBookProgressPct,
  computeOpticalExamSummary,
  computePaceStats,
  computeWeeklyComparison,
  createAppointmentIcsContent,
  createWeeklyScheduleIcsContent,
  generateFlashcardsFromSources,
  getLocalDateKey,
  getNextDateForWeekday,
  parseOpticalAnswerKey,
  parseStudentRosterCsv,
  rateFlashcardSM2,
  summarizeAttendance,
  summarizeRemedialImpact,
} from './powerSuite.ts';

test('rateFlashcardSM2 adjusts interval and repetitions properly', () => {
  const now = new Date('2026-12-18T12:00:00Z');
  const card = {
    id: 'fc-1',
    dersAdi: 'Matematik',
    front: 'Türev tanımı',
    back: 'Anlık değişim oranı',
    source: 'custom' as const,
    intervalDays: 1,
    easeFactor: 2.5,
    repetitions: 0,
    dueAt: now.toISOString(),
  };

  const good1 = rateFlashcardSM2(card, 'good', now);
  assert.equal(good1.repetitions, 1);
  assert.equal(good1.intervalDays, 2);

  const good2 = rateFlashcardSM2(good1, 'good', now);
  assert.equal(good2.repetitions, 2);
  assert.equal(good2.intervalDays, 5);

  const again = rateFlashcardSM2(good2, 'again', now);
  assert.equal(again.repetitions, 0);
  assert.equal(again.intervalDays, 1);
});

test('generateFlashcardsFromSources creates cards from mistakes and review curriculum', () => {
  const res = generateFlashcardsFromSources({
    existing: [],
    mistakeCards: [
      {
        id: 'm1',
        dersAdi: 'Fizik',
        konu: 'Optik',
        hataNedeni: 'dikkat_hatasi',
        notMetni: 'Odak uzaklığını karıştırdım',
        stage: 0,
        nextReviewDate: '2026-12-18',
        createdAt: '2026-12-18T00:00:00Z',
      },
    ],
    curriculumStatus: { 'turkce-paragraf': 'tekrar_gerekli' },
  });
  assert.equal(res.length, 2);
});

test('computeOpticalExamSummary computes counts and net score with TYT penalty', () => {
  const sections = buildOpticalSections('TYT');
  assert.equal(sections.reduce((s, x) => s + x.questionCount, 0), 120);
  const summary = computeOpticalExamSummary({
    examType: 'TYT',
    sections,
    answers: { 1: 'A', 2: 'B', 3: 'C', 4: 'D', 5: 'E' },
    flagged: { 3: true },
    answerKey: { 1: 'A', 2: 'B', 3: 'B', 4: 'D', 5: 'A' },
  });
  assert.equal(summary.markedCount, 5);
  assert.equal(summary.flaggedCount, 1);
  assert.equal(summary.correctCount, 3);
  assert.equal(summary.wrongCount, 2);
  assert.equal(summary.netScore, 2.5);
});

test('calcBookProgressPct clamps properly', () => {
  assert.equal(
    calcBookProgressPct({
      id: 'b1',
      dersAdi: 'Matematik',
      title: '3D',
      currentUnit: 'Türev',
      completedTests: 15,
      totalTests: 30,
      updatedAt: '2026-12-18',
    }),
    50
  );
  assert.equal(
    calcBookProgressPct({
      id: 'b2',
      dersAdi: 'Fizik',
      title: 'Bilgi Sarmal',
      currentUnit: 'Optik',
      completedTests: 5,
      totalTests: 0,
      updatedAt: '2026-12-18',
    }),
    0
  );
});

test('buildPrintableFormulaSheetHtml escapes HTML', () => {
  const html = buildPrintableFormulaSheetHtml({
    studentName: '<Deniz>',
    dersAdi: 'Matematik',
    notes: [{ id: 'n1', dersAdi: 'Matematik', title: '<b>Test</b>', content: 'x^2', updatedAt: '' }],
    mistakeTips: [],
  });
  assert.ok(html.includes('&lt;Deniz&gt;'));
  assert.ok(html.includes('&lt;b&gt;Test&lt;/b&gt;'));
  assert.ok(!html.includes('<Deniz>'));
});

test('buildPositiveMilestoneTimeline builds net gain and streak entries', () => {
  const now = new Date('2026-12-18T12:00:00Z');
  const timeline = buildPositiveMilestoneTimeline({
    streakDays: 5,
    now,
    blocks: [
      {
        blockId: 1,
        userId: 1,
        dersAdi: 'Matematik',
        konuNotu: 'Türev',
        baslangicZamani: '2026-12-17T15:00:00Z',
        sureDk: 50,
        molaDk: 10,
        durum: 'tamamlandi',
        kaynak: 'kural_motoru',
      },
    ],
    sessions: [
      {
        sessionId: 1,
        blockId: 1,
        userId: 1,
        hedefSureDk: 50,
        gerceklesenSure: 50,
        gerceklesenSaniye: 3000,
        engellenenUygulamaSayisi: 0,
        kesintiNedeni: null,
        veliOnayDurumu: 'onaylandi',
        baslangicZamani: '2026-12-17T15:00:00Z',
        bitisZamani: '2026-12-17T15:50:00Z',
      },
    ],
    exams: [
      { id: 'e1', sinavAdi: 'Deneme 1', sinavTipi: 'TYT', tarih: '2026-12-01', dersSonuclari: [], toplamNet: 55, createdAt: '' },
      { id: 'e2', sinavAdi: 'Deneme 2', sinavTipi: 'TYT', tarih: '2026-12-15', dersSonuclari: [], toplamNet: 64.25, createdAt: '' },
    ],
  });
  assert.ok(timeline.some((t) => t.category === 'streak'));
  assert.ok(timeline.some((t) => t.title.includes('+9.25')));
});

test('buildExamWeekHomePlan returns 3 structured days', () => {
  const days = buildExamWeekHomePlan(
    [{ title: 'Matematik Yazılı', date: '2026-12-22', subject: 'Matematik' }],
    new Date('2026-12-18T12:00:00Z')
  );
  assert.equal(days.length, 3);
  assert.ok(days[0].dayLabel.includes('Matematik Yazılı'));
});

test('createAppointmentIcsContent outputs valid VCALENDAR', () => {
  const ics = createAppointmentIcsContent({
    id: 'apt-1',
    studentName: 'Deniz Yılmaz',
    parentName: 'Selin Yılmaz',
    date: '2026-12-21',
    time: '16:30',
    topic: 'Haftalık deneme analizi',
    status: 'onaylandi',
    createdAt: '2026-12-18T10:00:00Z',
  });
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('DTSTART:20261221T163000'));
  assert.ok(ics.includes('DTEND:20261221T164500'));
});

test('summarizeAttendance and analyzeBlueprintErrors and summarizeRemedialImpact', () => {
  const att = summarizeAttendance([
    { studentId: 1, status: 'katildi', homeworkDone: true },
    { studentId: 2, status: 'gec', homeworkDone: false },
    { studentId: 3, status: 'yok', homeworkDone: false },
  ]);
  assert.equal(att.presentCount, 1);
  assert.equal(att.lateCount, 1);
  assert.equal(att.absentCount, 1);
  assert.deepEqual(att.missingHomeworkStudentIds, [2, 3]);

  const bp = analyzeBlueprintErrors([
    { number: 1, dersAdi: 'Matematik', topic: 'Türev', wrongCount: 15, totalStudents: 20 },
    { number: 2, dersAdi: 'Matematik', topic: 'Limit', wrongCount: 5, totalStudents: 20 },
  ]);
  assert.equal(bp.hardestQuestion?.number, 1);
  assert.equal(bp.hardestQuestion?.errorPct, 75);

  const rem = summarizeRemedialImpact([
    { id: 'r1', studentId: 1, topic: 'Türev', assignedDate: '2026-12-10', beforePct: 35, afterPct: 70 },
    { id: 'r2', studentId: 2, topic: 'Optik', assignedDate: '2026-12-11', beforePct: 40, afterPct: 55 },
  ]);
  assert.equal(rem.count, 2);
  assert.equal(rem.avgDeltaPct, 25);
});

test('computeWeeklyComparison computes focus minutes and block deltas', () => {
  const now = new Date('2026-12-18T12:00:00Z');
  const cmp = computeWeeklyComparison({
    now,
    blocks: [
      { blockId: 1, userId: 1, dersAdi: 'Mat', konuNotu: null, baslangicZamani: '2026-12-16T12:00:00Z', sureDk: 50, molaDk: 10, durum: 'tamamlandi', kaynak: 'manuel' },
      { blockId: 2, userId: 1, dersAdi: 'Mat', konuNotu: null, baslangicZamani: '2026-12-17T12:00:00Z', sureDk: 50, molaDk: 10, durum: 'tamamlandi', kaynak: 'manuel' },
      { blockId: 3, userId: 1, dersAdi: 'Fiz', konuNotu: null, baslangicZamani: '2026-12-08T12:00:00Z', sureDk: 40, molaDk: 10, durum: 'tamamlandi', kaynak: 'manuel' },
    ],
    sessions: [
      { sessionId: 1, blockId: 1, userId: 1, hedefSureDk: 50, gerceklesenSure: 50, gerceklesenSaniye: 3000, engellenenUygulamaSayisi: 1, kesintiNedeni: null, veliOnayDurumu: 'onaylandi', baslangicZamani: '2026-12-16T12:00:00Z', bitisZamani: '2026-12-16T12:50:00Z' },
      { sessionId: 2, blockId: 3, userId: 1, hedefSureDk: 40, gerceklesenSure: 40, gerceklesenSaniye: 2400, engellenenUygulamaSayisi: 3, kesintiNedeni: null, veliOnayDurumu: 'onaylandi', baslangicZamani: '2026-12-08T12:00:00Z', bitisZamani: '2026-12-08T12:40:00Z' },
    ],
  });
  assert.equal(cmp.thisWeekFocusMin, 50);
  assert.equal(cmp.lastWeekFocusMin, 40);
  assert.equal(cmp.focusDeltaPct, 25);
  assert.equal(cmp.blocksDelta, 1);
  assert.equal(cmp.warningsDelta, -2);
});

test('generateFlashcardsFromSources does not duplicate curriculum cards on re-import', () => {
  const first = generateFlashcardsFromSources({
    existing: [],
    mistakeCards: [],
    curriculumStatus: { 'turkce-paragraf': 'tekrar_gerekli', 'mat-turev': 'tekrar_gerekli' },
  });
  const second = generateFlashcardsFromSources({
    existing: first,
    mistakeCards: [],
    curriculumStatus: { 'turkce-paragraf': 'tekrar_gerekli', 'mat-turev': 'tekrar_gerekli' },
  });
  assert.equal(first.length, 2);
  assert.equal(second.length, 2);
});

test('buildExamWeekHomePlan shows accurate remaining days instead of hardcoded 3 days', () => {
  const fiveDays = buildExamWeekHomePlan(
    [{ title: 'Fizik Yazılı', date: '2026-12-23', subject: 'Fizik' }],
    new Date('2026-12-18T12:00:00Z')
  );
  assert.ok(fiveDays[0].dayLabel.startsWith('Sınava 5 Gün Kala'));

  const sameDay = buildExamWeekHomePlan(
    [{ title: 'Kimya Yazılı', date: '2026-12-18T18:00:00Z', subject: 'Kimya' }],
    new Date('2026-12-18T12:00:00Z')
  );
  assert.ok(sameDay[0].dayLabel.includes('Sınava 1 Gün Kala') || sameDay[0].dayLabel.includes('Bugün'));
});

test('createAppointmentIcsContent escapes RFC5545 characters and guards invalid dates', () => {
  const escaped = createAppointmentIcsContent({
    id: 'apt-esc',
    studentName: 'Deniz, Yılmaz',
    parentName: 'Selin; Yılmaz',
    date: '2026-12-21',
    time: '16:30',
    topic: 'Konu: Türev, Limit; İntegral\nNotlar',
    status: 'onaylandi',
    createdAt: '2026-12-18T10:00:00Z',
  });
  assert.ok(escaped.includes('SUMMARY:15 dk Veli–Öğretmen Görüşmesi (Deniz\\, Yılmaz)'));
  assert.ok(escaped.includes('DESCRIPTION:Konu: Türev\\, Limit\\; İntegral\\nNotlar'));

  const safeInvalid = createAppointmentIcsContent({
    id: 'apt-bad',
    studentName: 'Deniz',
    parentName: 'Selin',
    date: 'invalid',
    time: '99:99',
    topic: 'Test',
    status: 'onaylandi',
    createdAt: '2026-12-18T10:00:00Z',
  });
  assert.ok(!safeInvalid.includes('NaN'));
});

test('getLocalDateKey formats local YYYY-MM-DD', () => {
  assert.equal(getLocalDateKey(new Date(2026, 0, 5, 0, 30)), '2026-01-05');
});

test('parseOpticalAnswerKey and buildOpticalWrongNumbers handle compact and numbered formats', () => {
  const compact = parseOpticalAnswerKey('abcde ac');
  assert.equal(compact[1], 'A');
  assert.equal(compact[5], 'E');
  assert.equal(compact[6], 'A');
  assert.equal(compact[7], 'C');

  const numbered = parseOpticalAnswerKey('1-B 2.D 3:E');
  assert.equal(numbered[1], 'B');
  assert.equal(numbered[2], 'D');
  assert.equal(numbered[3], 'E');

  const sections = buildOpticalSections('TYT');
  const wrongs = buildOpticalWrongNumbers({
    sections,
    answers: { 1: 'A', 2: 'D', 3: 'C' },
    answerKey: { 1: 'B', 2: 'D', 3: 'E' },
  });
  assert.equal(wrongs.length, 2);
  assert.equal(wrongs[0].questionNumber, 1);
  assert.equal(wrongs[1].questionNumber, 3);
});

test('createWeeklyScheduleIcsContent includes study blocks and upcoming exams', () => {
  const ics = createWeeklyScheduleIcsContent({
    studentName: 'Deniz',
    blocks: [
      {
        blockId: 10,
        userId: 1,
        dersAdi: 'Matematik',
        konuNotu: 'Türev',
        baslangicZamani: '2026-12-20T15:00:00',
        sureDk: 50,
        molaDk: 10,
        durum: 'bekliyor',
        kaynak: 'manuel',
      },
    ],
    exams: [
      {
        id: 'ex-1',
        baslik: 'Fizik Yazılı',
        dersAdi: 'Fizik',
        tarih: '2026-12-24',
        tur: 'okul_yazilisi',
        not: 'Optik ünitesi',
      },
    ],
  });
  assert.ok(ics.includes('SUMMARY:Matematik (50 dk)'));
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20261224'));
  assert.ok(ics.includes('Sınav: Fizik Yazılı (Fizik)'));
});

test('computePaceStats computes average, fastest, and slowest lap times', () => {
  const stats = computePaceStats([
    { id: '1', label: 'Soru 1', seconds: 45, createdAt: '' },
    { id: '2', label: 'Soru 2', seconds: 105, createdAt: '' },
    { id: '3', label: 'Soru 3', seconds: 60, createdAt: '' },
  ]);
  assert.equal(stats.count, 3);
  assert.equal(stats.totalSec, 210);
  assert.equal(stats.avgSec, 70);
  assert.equal(stats.fastestSec, 45);
  assert.equal(stats.slowestSec, 105);
});

test('getNextDateForWeekday returns upcoming YYYY-MM-DD in the future', () => {
  // 2026-12-18 is Friday (dayOfWeek 4 where 0=Mon)
  const friday = new Date(2026, 11, 18, 12, 0);
  assert.equal(getNextDateForWeekday(0, friday), '2026-12-21'); // next Monday
  assert.equal(getNextDateForWeekday(4, friday), '2026-12-25'); // next Friday (+7 days)
});

test('buildCsvDocument adds UTF-8 BOM and neutralizes formula injection', () => {
  const csv = buildCsvDocument(
    ['Ad', 'Not'],
    [
      ['=SUM(A1:A2)', '+123'],
      ['Deniz, Yılmaz', '@cmd'],
    ]
  );
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes("'=SUM(A1:A2)"));
  assert.ok(csv.includes("'+123"));
  assert.ok(csv.includes("'@cmd"));
  assert.ok(csv.includes('"Deniz, Yılmaz"'));
});

test('parseStudentRosterCsv skips header and parses comma/semicolon rows', () => {
  const parsed = parseStudentRosterCsv(
    '\uFEFFAd Soyad,E-posta\nDeniz Yılmaz,deniz@ornek.com\nEge Demir;ege@ornek.com'
  );
  assert.equal(parsed.length, 2);
  assert.deepEqual(parsed[0], { adSoyad: 'Deniz Yılmaz', email: 'deniz@ornek.com' });
  assert.deepEqual(parsed[1], { adSoyad: 'Ege Demir', email: 'ege@ornek.com' });
});

test('buildClassComparisonMetrics computes per-group averages', () => {
  const metrics = buildClassComparisonMetrics({
    groups: [
      { grupId: 1, grupAdi: '12-A', studentIds: [10, 11] },
      { grupId: 2, grupAdi: '12-B', studentIds: [12] },
    ],
    studentStats: {
      10: { weeklyFocusMin: 200, completionPct: 80, warningCount: 1 },
      11: { weeklyFocusMin: 300, completionPct: 90, warningCount: 3 },
      12: { weeklyFocusMin: 180, completionPct: 60, warningCount: 0 },
    },
  });
  assert.equal(metrics.length, 2);
  assert.equal(metrics[0].avgFocusMin, 250);
  assert.equal(metrics[0].avgCompletionPct, 85);
  assert.equal(metrics[0].avgWarnings, 2);
  assert.equal(metrics[1].avgFocusMin, 180);
});


