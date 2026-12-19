// src/utils/featurePack8.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateClassCommonTraps,
  computeBackupFreshness,
  computeDailyHomeworkQuota,
  computeStudyEfficiencyBySubject,
  computeTouringStrategySimulation,
  findDuplicateBlocks,
  findDuplicateExams,
  parseIcsEvents,
  resolveBreathingPhaseAtElapsed,
  selectScratchpadQueue,
} from './featurePack8.ts';
import type { MistakeCard, StudyBlock, TrialExamRecord } from '../types/timecoach.ts';

test('selectScratchpadQueue prioritizes due cards then lower stage', () => {
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  const nextMonth = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
  const cards: MistakeCard[] = [
    {
      id: 'c1',
      dersAdi: 'Fizik',
      konu: 'Optik',
      hataNedeni: 'bilgi_eksigi',
      notMetni: 'Kırılma',
      stage: 1,
      nextReviewDate: nextMonth,
      createdAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'c2',
      dersAdi: 'Matematik',
      konu: 'Türev',
      hataNedeni: 'dikkat_hatasi',
      notMetni: 'İşaret hatası',
      stage: 2,
      nextReviewDate: yesterday,
      createdAt: '2026-12-01T00:00:00.000Z',
    },
  ];
  const ordered = selectScratchpadQueue(cards);
  assert.equal(ordered[0].id, 'c2');
});

test('computeTouringStrategySimulation calculates wasted time and projected bonus net', () => {
  const exams: TrialExamRecord[] = [
    {
      id: 'e1',
      sinavAdi: 'TYT 1',
      sinavTipi: 'TYT',
      tarih: '2026-12-10',
      toplamNet: 72,
      dersSonuclari: [{ dersAdi: 'Matematik', dogru: 20, yanlis: 4, bos: 16, net: 19 }],
      createdAt: '2026-12-10T00:00:00.000Z',
    },
  ];
  const sim = computeTouringStrategySimulation({
    exams,
    stubbornCount: 4,
    extraMinPerStubborn: 3,
    recoveryRatePct: 75,
    examType: 'TYT',
  });
  assert.equal(sim.wastedMinutes, 12);
  assert.ok(sim.reachableEasyQuestions >= 10);
  assert.ok(sim.estimatedBonusNet > 6);
  assert.equal(sim.projectedNet, Number((72 + sim.estimatedBonusNet).toFixed(1)));

  // Sıralamasız ve farklı sınav tipindeki listede en güncel eşleşen tipi seçmeli
  const multi = computeTouringStrategySimulation({
    exams: [
      {
        id: 'old-tyt',
        sinavAdi: 'Eski TYT',
        sinavTipi: 'TYT',
        tarih: '2026-11-01',
        toplamNet: 50,
        dersSonuclari: [],
        createdAt: '2026-11-01T00:00:00.000Z',
      },
      {
        id: 'new-ayt',
        sinavAdi: 'Yeni AYT',
        sinavTipi: 'AYT',
        tarih: '2026-12-18',
        toplamNet: 44,
        dersSonuclari: [],
        createdAt: '2026-12-18T00:00:00.000Z',
      },
      {
        id: 'new-tyt',
        sinavAdi: 'Yeni TYT',
        sinavTipi: 'TYT',
        tarih: '2026-12-15',
        toplamNet: 78,
        dersSonuclari: [],
        createdAt: '2026-12-15T00:00:00.000Z',
      },
    ],
    stubbornCount: 4,
    extraMinPerStubborn: 3,
    recoveryRatePct: 75,
    examType: 'TYT',
  });
  assert.equal(multi.baselineNet, 78);
  const aytSim = computeTouringStrategySimulation({
    exams: [],
    stubbornCount: 3,
    extraMinPerStubborn: 2,
    recoveryRatePct: 80,
    examType: 'AYT',
  });
  assert.ok(aytSim.perSubjectLimits.some((l) => l.dersAdi === 'AYT Matematik'));
});

test('resolveBreathingPhaseAtElapsed transitions across 4-7-8 cadence and finishes at 114s', () => {
  const p1 = resolveBreathingPhaseAtElapsed(2, 114);
  assert.equal(p1.phase, 'inhale');
  assert.equal(p1.cycleNumber, 1);

  const p2 = resolveBreathingPhaseAtElapsed(6, 114);
  assert.equal(p2.phase, 'hold');

  const p3 = resolveBreathingPhaseAtElapsed(15, 114);
  assert.equal(p3.phase, 'exhale');

  const done = resolveBreathingPhaseAtElapsed(114, 114);
  assert.equal(done.isFinished, true);
  assert.equal(done.totalRemainingSec, 0);
});

test('computeStudyEfficiencyBySubject combines blocks and exam delta', () => {
  const blocks: StudyBlock[] = [
    {
      blockId: 1,
      userId: 1,
      dersAdi: 'Matematik',
      konuNotu: 'Fonksiyon',
      baslangicZamani: '2026-12-10T10:00:00.000Z',
      sureDk: 120,
      molaDk: 10,
      durum: 'tamamlandi',
      kaynak: 'manuel',
    },
    {
      blockId: 2,
      userId: 1,
      dersAdi: 'Fizik',
      konuNotu: 'Elektrik',
      baslangicZamani: '2026-12-11T10:00:00.000Z',
      sureDk: 120,
      molaDk: 10,
      durum: 'tamamlandi',
      kaynak: 'manuel',
    },
  ];
  const exams: TrialExamRecord[] = [
    {
      id: 'ex1',
      sinavAdi: 'D1',
      sinavTipi: 'TYT',
      tarih: '2026-12-01',
      toplamNet: 60,
      dersSonuclari: [
        { dersAdi: 'Matematik', dogru: 15, yanlis: 0, bos: 25, net: 15 },
        { dersAdi: 'Fizik', dogru: 4, yanlis: 0, bos: 3, net: 4 },
      ],
      createdAt: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'ex2',
      sinavTipi: 'TYT',
      sinavAdi: 'D2',
      tarih: '2026-12-15',
      toplamNet: 65,
      dersSonuclari: [
        { dersAdi: 'Matematik', dogru: 20, yanlis: 0, bos: 20, net: 20 },
        { dersAdi: 'Fizik', dogru: 4, yanlis: 4, bos: 0, net: 3 },
      ],
      createdAt: '2026-12-15T00:00:00.000Z',
    },
  ];

  const rows = computeStudyEfficiencyBySubject({ blocks, sessions: [], exams });
  const fiz = rows.find((r) => r.dersAdi === 'Fizik');
  const mat = rows.find((r) => r.dersAdi === 'Matematik');
  assert.equal(fiz?.verdict, 'gozden_gecir');
  assert.equal(mat?.verdict, 'yuksek_verim');
  assert.equal(mat?.netPerHour, 2.5);
});

test('aggregateClassCommonTraps counts anonymized frequent topics', () => {
  const traps = aggregateClassCommonTraps([
    { dersAdi: 'Matematik', konu: 'Mutlak Değer', stage: 0 },
    { dersAdi: 'matematik', konu: 'mutlak değer', stage: 1 },
    { dersAdi: 'Fizik', konu: 'Optik', stage: 3 },
  ]);
  assert.equal(traps.length, 2);
  assert.equal(traps[0].count, 2);
  assert.equal(traps[0].unsolvedCount, 2);
  assert.equal(traps[0].suggestedAgendaMinutes, 15);
});

test('computeDailyHomeworkQuota flags overloaded dates and suggests lighter day', () => {
  const buckets = computeDailyHomeworkQuota(
    [
      { odevId: 1, baslik: '40 dk Matematik Test', sonTarih: '2026-12-22' },
      { odevId: 2, baslik: '60 dk Paragraf Denemesi', sonTarih: '2026-12-22' },
    ],
    90
  );
  assert.equal(buckets.length, 1);
  assert.equal(buckets[0].totalMinutes, 100);
  assert.equal(buckets[0].status, 'asiri');
  assert.equal(buckets[0].suggestedShiftDate, '2026-12-23');
});

test('parseIcsEvents parses folded lines, secondless times, duplicate UIDs, and flags exams', () => {
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'BEGIN:VEVENT',
    'UID:evt-1',
    'DTSTART:20261224T093000',
    'DTEND:20261224T103000',
    'SUMMARY:Matematik 1. Yazılı Sınavı',
    'DESCRIPTION:Türev ve ',
    ' Limit konuları',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'UID:evt-1',
    'DTSTART:20261227T1400',
    'DTEND:20261227T1500',
    'SUMMARY:Kimya Tekrar',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'UID:evt-2',
    'DTSTART;VALUE=DATE:20261228',
    'SUMMARY:Fizik Etüt Programı',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const parsed = parseIcsEvents(ics);
  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].dersAdi, 'Matematik');
  assert.equal(parsed[0].isExam, true);
  assert.equal(parsed[0].durationMin, 60);
  assert.ok(parsed[0].notes.includes('Limit konuları'));
  assert.notEqual(parsed[0].id, parsed[1].id);
  assert.equal(parsed[1].dersAdi, 'Kimya');
  assert.equal(parsed[1].durationMin, 60);
  assert.equal(parsed[2].dersAdi, 'Fizik');
  assert.equal(parsed[2].isExam, false);
});

test('findDuplicateExams, findDuplicateBlocks and computeBackupFreshness work cleanly', () => {
  const dupExams = findDuplicateExams([
    {
      id: '1',
      sinavAdi: 'TYT Deneme 1',
      sinavTipi: 'TYT',
      tarih: '2026-12-10',
      toplamNet: 70,
      dersSonuclari: [],
      createdAt: '2026-12-10T00:00:00.000Z',
    },
    {
      id: '2',
      sinavAdi: 'tyt deneme 1',
      sinavTipi: 'TYT',
      tarih: '2026-12-10',
      toplamNet: 70,
      dersSonuclari: [],
      createdAt: '2026-12-11T00:00:00.000Z',
    },
  ]);
  assert.equal(dupExams.length, 1);
  assert.equal(dupExams[0].id, '2');

  const dupBlocks = findDuplicateBlocks([
    {
      blockId: 10,
      userId: 1,
      dersAdi: 'Matematik',
      konuNotu: 'Tekrar',
      baslangicZamani: '2026-12-20T14:00:00.000Z',
      sureDk: 45,
      molaDk: 10,
      durum: 'bekliyor',
      kaynak: 'manuel',
    },
    {
      blockId: 11,
      userId: 1,
      dersAdi: 'Matematik',
      konuNotu: 'Tekrar',
      baslangicZamani: '2026-12-20T14:00:00.000Z',
      sureDk: 45,
      molaDk: 10,
      durum: 'tamamlandi',
      kaynak: 'manuel',
    },
  ]);
  // Tamamlanmış olan (blockId 11) korunmalı, bekleyen (blockId 10) silinecekler listesinde dönmeli
  assert.equal(dupBlocks.length, 1);
  assert.equal(dupBlocks[0].blockId, 10);

  const now = new Date('2026-12-19T12:00:00.000Z');
  assert.equal(computeBackupFreshness(null, now).status, 'yok');
  assert.equal(computeBackupFreshness('2026-12-19T08:00:00.000Z', now).status, 'guncel');
  assert.equal(computeBackupFreshness('2026-11-10T08:00:00.000Z', now).status, 'gecikmis');
});
