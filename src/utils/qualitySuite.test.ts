// src/utils/qualitySuite.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PUSH_PREFS,
  analyzeBurnoutSignals,
  buildExamRemedialPlan,
  buildParentMeetingOnePagerHtml,
  isWithinQuietHours,
  normalizePushPrefs,
} from './qualitySuite.ts';
import type { FocusSession, StudyBlock, TrialExamRecord } from '../types/timecoach.ts';

test('isWithinQuietHours handles overnight quiet window accurately', () => {
  const prefs = normalizePushPrefs({
    quietHoursEnabled: true,
    quietStart: '22:30',
    quietEnd: '07:30',
  });
  assert.equal(isWithinQuietHours(new Date(2026, 11, 19, 23, 0), prefs), true);
  assert.equal(isWithinQuietHours(new Date(2026, 11, 19, 6, 45), prefs), true);
  assert.equal(isWithinQuietHours(new Date(2026, 11, 19, 14, 15), prefs), false);
  assert.equal(
    isWithinQuietHours(new Date(2026, 11, 19, 23, 0), { ...DEFAULT_PUSH_PREFS, quietHoursEnabled: false }),
    false
  );
});

test('buildExamRemedialPlan chooses top 3 weakest subjects and avoids occupied block slots', () => {
  const ref = new Date(2026, 11, 19, 12, 0, 0);
  const exam: TrialExamRecord = {
    id: 'tx-1',
    sinavAdi: 'TYT #4',
    sinavTipi: 'TYT',
    tarih: '2026-12-18',
    toplamNet: 65,
    createdAt: ref.toISOString(),
    dersSonuclari: [
      { dersAdi: 'Türkçe', dogru: 34, yanlis: 2, bos: 4, net: 33.5 },
      { dersAdi: 'Matematik', dogru: 18, yanlis: 8, bos: 14, net: 16 },
      { dersAdi: 'Fizik', dogru: 2, yanlis: 4, bos: 1, net: 1 },
      { dersAdi: 'Kimya', dogru: 3, yanlis: 2, bos: 2, net: 2.5 },
    ],
  };
  // Occupy tomorrow 16:00-17:00
  const existingBlocks: StudyBlock[] = [
    {
      blockId: 10,
      userId: 1,
      dersAdi: 'Biyoloji',
      konuNotu: 'Dolu saat',
      baslangicZamani: new Date(2026, 11, 20, 16, 0, 0).toISOString(),
      sureDk: 50,
      molaDk: 10,
      durum: 'bekliyor',
      kaynak: 'manuel',
    },
  ];
  const slots = buildExamRemedialPlan({ exam, existingBlocks, referenceDate: ref });
  assert.equal(slots.length, 3);
  assert.equal(slots[0].dersAdi, 'Matematik');
  // Tomorrow 16:00 is occupied, so first slot should move to 17:00
  assert.equal(new Date(slots[0].baslangicZamani).getHours(), 17);
});

test('analyzeBurnoutSignals detects late-night sessions, missed streak, and single-subject load', () => {
  const now = new Date(2026, 11, 19, 15, 0, 0);
  const sessions: FocusSession[] = [
    {
      sessionId: 1,
      userId: 1,
      blockId: 1,
      dersAdi: 'Matematik',
      hedefSureDk: 100,
      gerceklesenSure: 100,
      gerceklesenSaniye: 6000,
      engellenenUygulamaSayisi: 0,
      kesintiNedeni: null,
      veliOnayDurumu: 'onay_gerekmiyor',
      baslangicZamani: new Date(2026, 11, 18, 22, 0).toISOString(),
      bitisZamani: new Date(2026, 11, 18, 23, 40).toISOString(),
    },
    {
      sessionId: 2,
      userId: 1,
      blockId: 2,
      dersAdi: 'Matematik',
      hedefSureDk: 100,
      gerceklesenSure: 100,
      gerceklesenSaniye: 6000,
      engellenenUygulamaSayisi: 0,
      kesintiNedeni: null,
      veliOnayDurumu: 'onay_gerekmiyor',
      baslangicZamani: new Date(2026, 11, 17, 21, 30).toISOString(),
      bitisZamani: new Date(2026, 11, 17, 23, 10).toISOString(),
    },
  ];
  const blocks: StudyBlock[] = [1, 2, 3].map((i) => ({
    blockId: i,
    userId: 1,
    dersAdi: 'Fizik',
    konuNotu: '',
    baslangicZamani: new Date(2026, 11, 19 - i, 18, 0).toISOString(),
    sureDk: 40,
    molaDk: 10,
    durum: 'atlandi',
    kaynak: 'manuel',
  }));
  const report = analyzeBurnoutSignals({ sessions, blocks, now });
  assert.equal(report.level, 'elevated');
  assert.equal(report.shouldSuggestLighterTomorrow, true);
  assert.equal(report.signals.length, 3);
});

test('buildParentMeetingOnePagerHtml escapes untrusted text safely', () => {
  const html = buildParentMeetingOnePagerHtml({
    studentName: 'Ayşe <script>alert(1)</script>',
    weeklyAvgMinutes: 210,
    completionRatePct: 82,
    completedBlocks: 9,
    totalBlocks: 11,
    missedBlocks: 2,
    strengths: ['<b>Düzenli</b> tekrar'],
    growthAreas: ['Zaman yönetimi'],
    teacherNote: 'Harika "ilerleme"',
  });
  assert.equal(html.includes('<script>alert(1)</script>'), false);
  assert.equal(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'), true);
  assert.equal(html.includes('&lt;b&gt;Düzenli&lt;/b&gt; tekrar'), true);
});
