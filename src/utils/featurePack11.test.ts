import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EXAM_SIM_BLUEPRINTS,
  aggregateClassPulse,
  buildIndividualStudentMeetingPayload,
  buildMeetingsIcsContent,
  buildOfflineStudyPackHtml,
  buildWeeklyDigestPrintableHtml,
  buildWeeklyDigestSummary,
  computeTopicRoiRanking,
  formatMmSs,
  normalizeCustomTagStore,
  resolveExamSimSectionAtElapsed,
  runGlobalStudySearch,
  sanitizePulseEntry,
  shiftDateYmdByDays,
} from './featurePack11';

test('resolveExamSimSectionAtElapsed switches sections accurately', () => {
  const tyt = EXAM_SIM_BLUEPRINTS.find((b) => b.id === 'TYT')!;
  const start = resolveExamSimSectionAtElapsed(tyt, 0);
  assert.equal(start.currentSection.id, 'tr');
  assert.equal(start.remainingTotalSec, 165 * 60);
  assert.equal(start.isFinished, false);

  const afterTr = resolveExamSimSectionAtElapsed(tyt, 50 * 60 + 5);
  assert.equal(afterTr.currentSection.id, 'sos');

  const end = resolveExamSimSectionAtElapsed(tyt, 165 * 60 + 100);
  assert.equal(end.isFinished, true);
  assert.equal(end.progressPct, 100);
  assert.equal(formatMmSs(3661), '01:01:01');
  assert.equal(formatMmSs(125), '02:05');
});

test('computeTopicRoiRanking boosts topics with active mistake cards', () => {
  const ranked = computeTopicRoiRanking({
    examType: 'TYT',
    exams: [],
    mistakeCards: [
      {
        id: 'm1',
        dersAdi: 'Matematik',
        konu: 'Problemler yaş sorunu',
        hataNedeni: 'dikkat_hatasi',
        notMetni: 'Denklem kurma',
        stage: 0,
        nextReviewDate: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      },
      {
        id: 'm2',
        dersAdi: 'Matematik',
        konu: 'Problemler hız',
        hataNedeni: 'zaman_yonetimi',
        notMetni: 'Birim dönüşümü',
        stage: 1,
        nextReviewDate: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      },
    ],
  });
  assert.ok(ranked.length > 0);
  const prob = ranked.find((r) => r.id === 'tyt-mat-prob')!;
  assert.equal(prob.mistakeCount, 2);
  assert.ok(prob.weaknessMultiplier > 1.5);
});

test('runGlobalStudySearch finds blocks and mistake cards by custom tag', () => {
  const store = normalizeCustomTagStore({
    availableTags: ['#Zor Soru', 'Final'],
    blockTags: { '101': ['Zor Soru'] },
    mistakeTags: { m1: ['Final'] },
  });
  const hits = runGlobalStudySearch({
    query: '#zor soru',
    blocks: [
      {
        blockId: 101,
        userId: 1,
        dersAdi: 'Fizik',
        konuNotu: 'Optik',
        baslangicZamani: '2026-12-19T14:00:00.000Z',
        sureDk: 45,
        molaDk: 10,
        durum: 'bekliyor',
        kaynak: 'manuel',
      },
    ],
    mistakeCards: [
      {
        id: 'm1',
        dersAdi: 'Kimya',
        konu: 'Mol',
        hataNedeni: 'bilgi_eksigi',
        notMetni: 'Avogadro',
        stage: 0,
        nextReviewDate: '2026-12-20T00:00:00.000Z',
        createdAt: '2026-12-19T00:00:00.000Z',
      },
    ],
    tagStore: store,
  });
  assert.equal(hits.length, 1);
  assert.equal(hits[0].kind, 'block');
  assert.equal(hits[0].title, 'Fizik — Optik');
});

test('buildOfflineStudyPackHtml escapes untrusted HTML and excludes external scripts', () => {
  const html = buildOfflineStudyPackHtml({
    studentName: '<script>alert(1)</script>Ali',
    targetExam: 'YKS',
    blocks: [
      {
        blockId: 1,
        userId: 1,
        dersAdi: 'Matematik',
        konuNotu: '<img src=x onerror=alert(2)>',
        baslangicZamani: '2026-12-20T10:00:00.000Z',
        sureDk: 40,
        molaDk: 10,
        durum: 'bekliyor',
        kaynak: 'manuel',
      },
    ],
    mistakeCards: [],
  });
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(!html.includes('<img src=x'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(!html.includes('https://'));
});

test('buildMeetingsIcsContent escapes ICS text and skips postponed meetings', () => {
  const ics = buildMeetingsIcsContent([
    {
      id: 'm1',
      branch: 'Matematik',
      teacherName: 'Ayşe Hoca',
      date: '2026-12-22',
      time: '15:30',
      topic: 'Deneme; hız, analiz',
      actionItems: 'Haftada 2 set',
      status: 'planlandi',
      createdAt: '2026-12-19T00:00:00.000Z',
    },
    {
      id: 'm2',
      branch: 'Fizik',
      teacherName: 'Can Hoca',
      date: '2026-12-23',
      time: '14:00',
      topic: 'Ertelendi',
      actionItems: '',
      status: 'ertelendi',
      createdAt: '2026-12-19T00:00:00.000Z',
    },
  ]);
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('Deneme\\; hız\\, analiz'));
  assert.ok(!ics.includes('Can Hoca'));
});

test('aggregateClassPulse computes anonymized averages and flags stress/workload', () => {
  const e1 = sanitizePulseEntry({
    classKey: 'g1',
    understanding: 2,
    workload: 4,
    stress: 5,
    comment: 'Ödevler yoğun',
    weekKey: '2026-W51',
  });
  const e2 = sanitizePulseEntry({
    classKey: 'g1',
    understanding: 2,
    workload: 5,
    stress: 4,
    weekKey: '2026-W51',
  });
  const agg = aggregateClassPulse([e1, e2], '2026-W51');
  assert.equal(agg.responseCount, 2);
  assert.equal(agg.avgUnderstanding, 2);
  assert.equal(agg.avgWorkload, 4.5);
  assert.equal(agg.avgStress, 4.5);
  assert.equal(agg.signal, 'mudahale');
  assert.deepEqual(agg.comments, ['Ödevler yoğun']);
  assert.ok(!('studentName' in e1));
});

test('shiftDateYmdByDays shifts dates cleanly across month boundaries', () => {
  assert.equal(shiftDateYmdByDays('2026-12-30', 3), '2027-01-02');
  assert.equal(shiftDateYmdByDays('2026-12-02', -3), '2026-11-29');
});

test('buildIndividualStudentMeetingPayload and weekly digest HTML are XSS-safe', () => {
  const payload = buildIndividualStudentMeetingPayload({
    studentName: 'Deniz Kaya',
    className: '12-A',
    detail: null,
    teacherNote: 'İyi ilerleme',
  });
  assert.equal(payload.studentName, 'Deniz Kaya');
  assert.equal(payload.completionRatePct, 0);

  const digest = buildWeeklyDigestSummary({
    role: 'ogrenci',
    displayName: '<b>Deniz</b>',
    completedMinutes: 300,
    completedBlocks: 6,
    totalBlocks: 8,
    latestNet: 78.5,
    topSubject: 'Matematik',
  });
  const html = buildWeeklyDigestPrintableHtml(digest, '<b>Deniz</b>');
  assert.ok(!html.includes('<b>Deniz</b>'));
  assert.ok(html.includes('&lt;b&gt;Deniz&lt;/b&gt;'));
  assert.ok(html.includes('78.5'));
});

test('runGlobalStudySearch safely handles invalid block dates without NaN', () => {
  const hits = runGlobalStudySearch({
    query: 'Fizik',
    blocks: [
      {
        blockId: 99,
        userId: 1,
        dersAdi: 'Fizik',
        konuNotu: 'Kuvvet',
        baslangicZamani: 'invalid-date',
        sureDk: 40,
        molaDk: 10,
        durum: 'bekliyor',
        kaynak: 'manuel',
      },
    ],
    mistakeCards: [],
    tagStore: { availableTags: [], blockTags: {}, mistakeTags: {} },
  });
  assert.equal(hits.length, 1);
  assert.ok(!hits[0].subtitle.includes('NaN'));
  assert.ok(hits[0].subtitle.includes('Tarih yok'));
});

test('buildMeetingsIcsContent handles single-digit hours cleanly and skips invalid times', () => {
  const ics = buildMeetingsIcsContent([
    {
      id: 'm-single-hour',
      branch: 'Matematik',
      teacherName: 'Zeynep Hoca',
      date: '2026-12-24',
      time: '9:05',
      topic: 'Sabah görüşmesi',
      actionItems: '',
      status: 'planlandi',
      createdAt: '2026-12-19T00:00:00.000Z',
    },
    {
      id: 'm-invalid-time',
      branch: 'Kimya',
      teacherName: 'Hatalı Saat',
      date: '2026-12-24',
      time: '25:99',
      topic: 'Atlanmalı',
      actionItems: '',
      status: 'planlandi',
      createdAt: '2026-12-19T00:00:00.000Z',
    },
  ]);
  assert.ok(ics.includes('Zeynep Hoca'));
  assert.ok(!ics.includes('NaN'));
  assert.ok(!ics.includes('Hatalı Saat'));
});

