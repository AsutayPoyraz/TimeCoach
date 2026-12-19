// src/utils/advancedSuite.test.ts
// Yeni ileri düzey özelliklerin saf iş mantığı ve güvenlik kontrolleri için birim testleri.

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALLOWED_IMPORT_SCOPES,
  build90DayFocusHeatmap,
  buildClassInviteBatchCsv,
  buildClassInviteMessageText,
  buildPrintableMistakeBookletHtml,
  buildTargetScoreRoadmap,
  computeTeamFocusMarathon,
  detectAssignmentDateClash,
  filterMistakesForBooklet,
  isSafeHttpUrl,
  isSafePushEndpointUrl,
  mergeTeamGoalMap,
  normalizeSafeHttpUrl,
  summarizeFocusBySoundAndHour,
  validateBackupImportPayload,
} from './advancedSuite.ts';
import type { FocusSession, MistakeCard, StudyBlock, TrialExamRecord } from '../types/timecoach.ts';

test('isSafeHttpUrl rejects dangerous schemes and allows https/http', () => {
  assert.equal(isSafeHttpUrl('https://www.youtube.com/playlist?list=PL123'), true);
  assert.equal(isSafeHttpUrl('http://example.com/ders'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeHttpUrl('vbscript:msgbox(1)'), false);
  assert.equal(isSafeHttpUrl('not-a-url'), false);
  assert.equal(normalizeSafeHttpUrl('javascript:void(0)'), null);
});

test('buildTargetScoreRoadmap computes gap and weighted subject suggestions', () => {
  const exams: TrialExamRecord[] = [
    {
      id: 'ex-1',
      sinavAdi: 'TYT 1',
      sinavTipi: 'TYT',
      tarih: '2026-12-10',
      dersSonuclari: [],
      toplamNet: 69,
      createdAt: '2026-12-10T10:00:00.000Z',
    },
  ];
  const roadmap = buildTargetScoreRoadmap({
    targetExam: 'YKS TYT',
    hedefNet: 90,
    exams,
  });
  assert.ok(roadmap);
  assert.equal(roadmap.examType, 'TYT');
  assert.equal(roadmap.remainingNet, 21);
  assert.ok(roadmap.estimatedScoreGap > 0);
  assert.equal(roadmap.suggestions.length, 3);
  const totalSuggested = roadmap.suggestions.reduce((s, item) => s + item.suggestedNetGain, 0);
  assert.equal(Number(totalSuggested.toFixed(1)), 21);
});

test('filterMistakesForBooklet and buildPrintableMistakeBookletHtml escape untrusted HTML', () => {
  const cards: MistakeCard[] = [
    {
      id: 'm1',
      dersAdi: 'Matematik',
      konu: 'Türev <script>alert(1)</script>',
      hataNedeni: 'dikkat_hatasi',
      zorlukSeviyesi: 'zor',
      ipucu: '<b>Çarpım kuralı</b>',
      notMetni: 'Soru metni "alıntı"',
      stage: 1,
      nextReviewDate: '2026-12-01T00:00:00.000Z',
      createdAt: '2026-11-25T00:00:00.000Z',
    },
    {
      id: 'm2',
      dersAdi: 'Fizik',
      konu: 'Optik',
      hataNedeni: 'bilgi_eksigi',
      zorlukSeviyesi: 'kolay',
      notMetni: 'Aynalar',
      stage: 3,
      nextReviewDate: '2027-01-01T00:00:00.000Z',
      createdAt: '2026-11-20T00:00:00.000Z',
    },
  ];

  const filtered = filterMistakesForBooklet(
    cards,
    { subject: 'ALL', difficulty: 'ALL', onlyDue: true, includeHints: true, includeAnswerKey: true },
    new Date('2026-12-15T12:00:00.000Z')
  );
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, 'm1');

  const html = buildPrintableMistakeBookletHtml({
    studentName: 'Deniz <img>',
    targetExam: 'YKS',
    cards: filtered,
    includeHints: true,
    includeAnswerKey: true,
  });
  assert.equal(html.includes('<script>alert(1)</script>'), false);
  assert.equal(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'), true);
  assert.equal(html.includes('Deniz &lt;img&gt;'), true);
  assert.equal(html.includes('Çözüm Alanı'), true);
  assert.equal(html.includes('Tekrar Özeti'), true);
});

test('build90DayFocusHeatmap tracks streaks and levels across 90 days', () => {
  const ref = new Date('2026-12-15T12:00:00');
  const sessions: FocusSession[] = [
    {
      sessionId: 1,
      userId: 1,
      blockId: 101,
      dersAdi: 'Matematik',
      hedefSureDk: 60,
      gerceklesenSure: 60,
      gerceklesenSaniye: 3600,
      engellenenUygulamaSayisi: 0,
      kesintiNedeni: null,
      veliOnayDurumu: 'onaylandi',
      baslangicZamani: '2026-12-15T09:00:00',
      bitisZamani: '2026-12-15T10:00:00',
    },
    {
      sessionId: 2,
      userId: 1,
      blockId: 102,
      dersAdi: 'Fizik',
      hedefSureDk: 150,
      gerceklesenSure: 150,
      gerceklesenSaniye: 9000,
      engellenenUygulamaSayisi: 1,
      kesintiNedeni: null,
      veliOnayDurumu: 'onaylandi',
      baslangicZamani: '2026-12-14T19:00:00',
      bitisZamani: '2026-12-14T21:30:00',
    },
  ];
  const map = build90DayFocusHeatmap(sessions, [], ref);
  assert.equal(map.days.length, 90);
  assert.equal(map.totalMinutes90d, 210);
  assert.equal(map.activeDays90d, 2);
  assert.equal(map.currentStreakDays, 2);
  assert.equal(map.longestStreakDays, 2);

  const eff = summarizeFocusBySoundAndHour(sessions);
  assert.equal(eff.bestSoundLabel, 'Fizik');
  assert.equal(eff.bestPeriodLabel, 'Akşam (17–22)');
});

test('detectAssignmentDateClash detects same-day and day-before exam conflicts', () => {
  const exams = [
    { id: '1', dersAdi: 'Fizik', baslik: '2. Yazılı', tarih: '2026-12-20', tur: 'yazili' as const },
    { id: '2', dersAdi: 'Tarih', baslik: 'Proje Teslimi', tarih: '2026-12-21', tur: 'proje' as const },
    { id: '3', dersAdi: 'Kimya', baslik: 'Deneme', tarih: '2026-12-30', tur: 'deneme' as const },
  ];
  const clashes = detectAssignmentDateClash('2026-12-20', exams);
  assert.equal(clashes.length, 2);
  assert.equal(clashes[0].kind, 'same_day');
  assert.equal(clashes[1].kind, 'previous_day');
});

test('buildClassInviteBatchCsv neutralizes formulas and includes real class invite code', () => {
  const csv = buildClassInviteBatchCsv({
    grupAdi: '11-A',
    davetKodu: 'SNF-DEMO11',
    roster: [{ adSoyad: '=SUM(A1:A2)', email: 'ali@ornek.com' }],
  });
  assert.equal(csv.includes('SNF-DEMO11'), true);
  assert.equal(csv.includes("'=SUM(A1:A2)"), true);
  const msg = buildClassInviteMessageText({ grupAdi: '11-A', davetKodu: 'SNF-DEMO11', count: 12 });
  assert.equal(msg.includes('SNF-DEMO11'), true);
});

test('computeTeamFocusMarathon returns non-competitive milestone badges', () => {
  const summary = computeTeamFocusMarathon({ goalHours: 50, completedMinutes: 1800 });
  assert.equal(summary.completedHours, 30);
  assert.equal(summary.remainingHours, 20);
  assert.equal(summary.progressPct, 60);
  assert.equal(summary.milestoneBadges[0].achieved, true);
  assert.equal(summary.milestoneBadges[1].achieved, true);
  assert.equal(summary.milestoneBadges[2].achieved, false);
});

test('validateBackupImportPayload strips privileged fields and validates blocks', () => {
  const res = validateBackupImportPayload({
    rol: 'ogretmen',
    uid: 'evil-uid',
    apiConnections: [{ key: 'secret' }],
    profil: {
      rol: 'ogretmen',
      gunlukHedefDk: 180,
      odakSuresiDk: 50,
      hedefSinav: 'YKS TYT',
    },
    calismaBloklari: [
      {
        dersAdi: 'Matematik',
        konuNotu: 'Türev',
        baslangicZamani: '2026-12-20T16:00:00.000Z',
        sureDk: 45,
        molaDk: 10,
        durum: 'bekliyor',
      },
      {
        dersAdi: '',
        baslangicZamani: 'invalid',
      },
    ],
    powerSuite: {
      books: [],
      teacher_availability: [{ evil: true }],
    },
  });

  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.preferences.gunlukHedefDk, 180);
  assert.equal('rol' in res.preferences, false);
  assert.equal(res.studyBlocks.length, 1);
  assert.equal('books' in res.powerSuiteScopes, true);
  assert.equal('teacher_availability' in res.powerSuiteScopes, false);
  assert.ok(res.droppedFieldsCount >= 4);
});

test('summarizeFocusBySoundAndHour resolves missing dersAdi from StudyBlock map', () => {
  const blocks: StudyBlock[] = [
    {
      blockId: 501,
      userId: 1,
      dersAdi: 'Matematik',
      konuNotu: 'Türev',
      baslangicZamani: '2026-12-15T10:00:00',
      sureDk: 45,
      molaDk: 10,
      durum: 'tamamlandi',
      kaynak: 'manuel',
    },
  ];
  const sessions: FocusSession[] = [
    {
      sessionId: 11,
      userId: 1,
      blockId: 501,
      hedefSureDk: 45,
      gerceklesenSure: 45,
      gerceklesenSaniye: 2700,
      engellenenUygulamaSayisi: 0,
      kesintiNedeni: null,
      veliOnayDurumu: 'onaylandi',
      baslangicZamani: '2026-12-15T10:00:00',
      bitisZamani: '2026-12-15T10:45:00',
    },
  ];
  const res = summarizeFocusBySoundAndHour(sessions, blocks);
  assert.equal(res.bestSoundLabel, 'Matematik');
  assert.equal(res.bySound[0].totalMinutes, 45);
});

test('mergeTeamGoalMap preserves other room and class goals when updating one scope', () => {
  const merged = mergeTeamGoalMap(
    { class_1: 40, room_12: 50 },
    { class_2: 65, room_12: 55 },
    { scopeKey: 'room_12', goalHours: 80 }
  );
  assert.deepEqual(merged, {
    class_1: 40,
    class_2: 65,
    room_12: 80,
  });
});

test('isSafePushEndpointUrl requires HTTPS and blocks localhost or private IP targets', () => {
  assert.equal(isSafePushEndpointUrl('https://fcm.googleapis.com/fcm/send/abc'), true);
  assert.equal(isSafePushEndpointUrl('https://updates.push.services.mozilla.com/wpush/v2/x'), true);
  assert.equal(isSafePushEndpointUrl('http://fcm.googleapis.com/fcm/send/abc'), false);
  assert.equal(isSafePushEndpointUrl('https://localhost:3000/push'), false);
  assert.equal(isSafePushEndpointUrl('https://127.0.0.1/push'), false);
  assert.equal(isSafePushEndpointUrl('https://192.168.1.5/push'), false);
  assert.equal(isSafePushEndpointUrl('https://10.0.0.1/push'), false);
  assert.equal(isSafePushEndpointUrl('https://172.16.0.1/push'), false);
  assert.equal(isSafePushEndpointUrl('https://169.254.169.254/latest/meta-data'), false);
  assert.equal(isSafePushEndpointUrl('https://[::1]/push'), false);
  assert.equal(isSafePushEndpointUrl('invalid-url'), false);
});

test('ALLOWED_IMPORT_SCOPES includes expansion scopes while excluding teacher_availability', () => {
  for (const scope of [
    'school_grades',
    'reading_history',
    'concept_maps',
    'buddy_commitments',
    'weekend_rhythm',
    'confidence_polls',
    'preference_list',
    'habit_chains',
    'exam_prep_checklist',
    'term_reflections',
    'assignment_rubrics',
    'exam_pacing_plans',
  ]) {
    assert.equal(ALLOWED_IMPORT_SCOPES.has(scope), true, `missing ${scope}`);
  }
  assert.equal(ALLOWED_IMPORT_SCOPES.has('teacher_availability'), false);
});

test('validateBackupImportPayload preserves atlandi and normalizes legacy kacirildi to atlandi', () => {
  const res = validateBackupImportPayload({
    calismaBloklari: [
      {
        dersAdi: 'Matematik',
        baslangicZamani: '2026-12-20T16:00:00.000Z',
        sureDk: 40,
        molaDk: 10,
        durum: 'atlandi',
      },
      {
        dersAdi: 'Fizik',
        baslangicZamani: '2026-12-20T17:00:00.000Z',
        sureDk: 40,
        molaDk: 10,
        durum: 'kacirildi',
      },
    ],
  });
  assert.equal(res.ok, true);
  if (!res.ok) return;
  assert.equal(res.studyBlocks[0].durum, 'atlandi');
  assert.equal(res.studyBlocks[1].durum, 'atlandi');
});

