import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  AcademicToolkitState,
  ClassGroupSummary,
  FocusSession,
  MistakeCard,
  StudyBlock,
} from '../types/timecoach.ts';
import {
  buildClassAssignmentMatrix,
  buildMissingAssignmentReminderDraft,
  buildParentAcademicSignals,
  buildTeacherEarlyWarningRadar,
  computeMistakeRootCauseReport,
  computeSubjectWeeklyBalance,
  pickNextOpenStudySlot,
} from './coachingInsights.ts';

const REF_DATE = new Date('2026-04-10T12:00:00');

function isoOffsetDays(days: number, hour = 17): string {
  const dt = new Date(REF_DATE);
  dt.setDate(dt.getDate() + days);
  dt.setHours(hour, 0, 0, 0);
  return dt.toISOString();
}

test('computeSubjectWeeklyBalance tracks completed, planned, and remaining weekly hours', () => {
  const blocks: StudyBlock[] = [
    {
      blockId: 1,
      userId: 1,
      dersAdi: 'Matematik',
      konuNotu: 'Türev',
      baslangicZamani: isoOffsetDays(-2),
      sureDk: 60,
      molaDk: 10,
      durum: 'tamamlandi',
      kaynak: 'kural_motoru',
    },
    {
      blockId: 2,
      userId: 1,
      dersAdi: 'Matematik',
      konuNotu: 'İntegral',
      baslangicZamani: isoOffsetDays(1),
      sureDk: 90,
      molaDk: 10,
      durum: 'bekliyor',
      kaynak: 'kural_motoru',
    },
    {
      blockId: 3,
      userId: 1,
      dersAdi: 'Fizik',
      konuNotu: 'Elektrik',
      baslangicZamani: isoOffsetDays(-1),
      sureDk: 120,
      molaDk: 10,
      durum: 'tamamlandi',
      kaynak: 'manuel',
    },
  ];

  const sessions: FocusSession[] = [
    {
      sessionId: 101,
      blockId: 1,
      userId: 1,
      dersAdi: 'Matematik',
      hedefSureDk: 60,
      gerceklesenSure: 55,
      gerceklesenSaniye: 3300,
      engellenenUygulamaSayisi: 1,
      kesintiNedeni: null,
      veliOnayDurumu: 'onay_gerekmiyor',
      baslangicZamani: isoOffsetDays(-2),
      bitisZamani: isoOffsetDays(-2, 18),
    },
  ];

  const balance = computeSubjectWeeklyBalance({
    blocks,
    sessions,
    subjectTargets: [
      { dersAdi: 'Matematik', haftalikSaatHedefi: 4, oncelik: 'yuksek' },
      { dersAdi: 'Fizik', haftalikSaatHedefi: 2, oncelik: 'orta' },
    ],
    referenceDate: REF_DATE,
  });

  const math = balance.items.find((i) => i.dersAdi === 'Matematik');
  const physics = balance.items.find((i) => i.dersAdi === 'Fizik');
  assert.ok(math);
  assert.ok(physics);
  assert.equal(math.completedMinutes, 55); // Uses session actual time, no double count
  assert.equal(math.plannedMinutes, 90);
  assert.equal(math.remainingMinutes, 95); // 240 - 145
  assert.equal(math.status, 'eksik');

  assert.equal(physics.completedMinutes, 120); // Fallback to completed block when no session record
  assert.equal(physics.remainingMinutes, 0);
  assert.equal(physics.status, 'tamamlandi');
  assert.equal(balance.underTargetCount, 1);
});

test('computeMistakeRootCauseReport aggregates mistake reasons and detects dominant leak', () => {
  const cards: MistakeCard[] = [
    {
      id: 'm1',
      dersAdi: 'Matematik',
      konu: 'Türev',
      hataNedeni: 'dikkat_hatasi',
      notMetni: 'İşaret hatası',
      stage: 0,
      nextReviewDate: '2026-04-09',
      createdAt: '2026-04-06T10:00:00Z',
    },
    {
      id: 'm2',
      dersAdi: 'Matematik',
      konu: 'Limit',
      hataNedeni: 'dikkat_hatasi',
      notMetni: 'Eksi işareti unutuldu',
      stage: 1,
      nextReviewDate: '2026-04-15',
      createdAt: '2026-04-07T10:00:00Z',
    },
    {
      id: 'm3',
      dersAdi: 'Fizik',
      konu: 'Optik',
      hataNedeni: 'bilgi_eksigi',
      notMetni: 'Odak formülü',
      stage: 0,
      nextReviewDate: '2026-04-10',
      createdAt: '2026-04-08T10:00:00Z',
    },
  ];

  const report = computeMistakeRootCauseReport(cards, REF_DATE);
  assert.equal(report.hasData, true);
  assert.equal(report.totalCards, 3);
  assert.equal(report.dueCards, 2);
  assert.equal(report.dominantReason, 'dikkat_hatasi');
  assert.equal(report.dominantPct, 67);
  assert.equal(report.topSubject, 'Matematik');
  assert.equal(report.recommendedDurationDk, 25);

  const empty = computeMistakeRootCauseReport([], REF_DATE);
  assert.equal(empty.hasData, false);
  assert.equal(empty.dominantReason, null);
});

test('buildParentAcademicSignals builds upcoming exam countdowns and mistake pattern summary', () => {
  const academicState: AcademicToolkitState = {
    trialExams: [],
    mistakeCards: [
      {
        id: 'm1',
        dersAdi: 'Fizik',
        konu: 'Elektrik',
        hataNedeni: 'zaman_yonetimi',
        notMetni: 'Süre yetmedi',
        stage: 0,
        nextReviewDate: '2026-04-09',
        createdAt: '2026-04-05T10:00:00Z',
      },
    ],
    curriculumStatus: {},
    examEvents: [
      {
        id: 'e1',
        baslik: 'Fizik 2. Yazılı',
        dersAdi: 'Fizik',
        tarih: '2026-04-14',
        tur: 'okul_yazilisi',
      },
      {
        id: 'e2',
        baslik: 'Geçmiş Sınav',
        dersAdi: 'Tarih',
        tarih: '2026-04-01',
        tur: 'okul_yazilisi',
      },
    ],
  };

  const blocks: StudyBlock[] = [
    {
      blockId: 10,
      userId: 1,
      dersAdi: 'Fizik',
      konuNotu: 'Elektrik tekrarı',
      baslangicZamani: isoOffsetDays(1),
      sureDk: 50,
      molaDk: 10,
      durum: 'bekliyor',
      kaynak: 'manuel',
    },
  ];

  const signals = buildParentAcademicSignals({
    academicState,
    blocks,
    referenceDate: REF_DATE,
  });

  assert.equal(signals.yaklasanSinavlar.length, 1);
  assert.equal(signals.yaklasanSinavlar[0].daysLeft, 4);
  assert.equal(signals.yaklasanSinavlar[0].hazirlikBlokSayisi, 1);
  assert.equal(signals.hataPaternOzeti.baskinNeden, 'zaman_yonetimi');
  assert.equal(signals.hataPaternOzeti.tekrariGelenKart, 1);
});

test('buildClassAssignmentMatrix and buildTeacherEarlyWarningRadar detect missing/late submissions', () => {
  const group: ClassGroupSummary = {
    grupId: 801,
    ogretmenUserId: 99,
    ogretmenAdSoyad: 'Ahmet Kaya',
    grupAdi: '11-A Sayısal',
    davetKodu: 'SNF-801',
    uyeSayisi: 3,
    uyeler: [
      { userId: 1, adSoyad: 'Deniz Yılmaz' },
      { userId: 2, adSoyad: 'Elif Aydın' },
      { userId: 3, adSoyad: 'Emir Demir' },
    ],
    createdAt: REF_DATE.toISOString(),
    assignments: [
      {
        odevId: 901,
        grupId: 801,
        baslik: 'Türev Testi',
        aciklama: null,
        dosyaUrl: null,
        dosyaAdi: null,
        sonTarih: isoOffsetDays(-1), // overdue
        createdAt: isoOffsetDays(-5),
        submissions: [
          {
            cevapId: 1,
            odevId: 901,
            ogrenciUserId: 1,
            ogrenciAdSoyad: 'Deniz Yılmaz',
            cevapMetni: 'Tamamlandı',
            cevapDosyaUrl: null,
            cevapDosyaAdi: null,
            notPuan: '95',
            ogretmenGeriBildirimi: null,
            createdAt: isoOffsetDays(-2),
          },
          {
            cevapId: 2,
            odevId: 901,
            ogrenciUserId: 2,
            ogrenciAdSoyad: 'Elif Aydın',
            cevapMetni: 'Çözüldü',
            cevapDosyaUrl: null,
            cevapDosyaAdi: null,
            notPuan: null,
            ogretmenGeriBildirimi: null,
            createdAt: isoOffsetDays(-2),
          },
        ],
      },
    ],
  };

  const matrix = buildClassAssignmentMatrix(group, REF_DATE);
  assert.equal(matrix.overallSubmissionPct, 67);
  assert.equal(matrix.missingCellsCount, 1);
  const emirRow = matrix.rows.find((r) => r.userId === 3);
  assert.ok(emirRow);
  assert.equal(emirRow.cells[0].status, 'late');
  assert.equal(emirRow.lateCount, 1);

  const reminder = buildMissingAssignmentReminderDraft(matrix);
  assert.match(reminder.icerik, /Emir Demir/);

  const radar = buildTeacherEarlyWarningRadar({
    groups: [group],
    selectedGroupId: 'all',
    referenceDate: REF_DATE,
  });
  assert.equal(radar.evaluatedStudentCount, 3);
  assert.equal(radar.items.length, 1);
  assert.equal(radar.items[0].adSoyad, 'Emir Demir');
  assert.equal(radar.items[0].riskLevel, 'yuksek');
});

test('pickNextOpenStudySlot skips occupied intervals and returns an open slot', () => {
  const occupied17 = new Date(REF_DATE);
  occupied17.setHours(17, 0, 0, 0);
  const occupied18 = new Date(REF_DATE);
  occupied18.setHours(18, 0, 0, 0);

  const existingBlocks: StudyBlock[] = [
    {
      blockId: 501,
      userId: 1,
      dersAdi: 'Matematik',
      konuNotu: 'Dolu saat 17',
      baslangicZamani: occupied17.toISOString(),
      sureDk: 50,
      molaDk: 10,
      durum: 'bekliyor',
      kaynak: 'manuel',
    },
    {
      blockId: 502,
      userId: 1,
      dersAdi: 'Fizik',
      konuNotu: 'Dolu saat 18',
      baslangicZamani: occupied18.toISOString(),
      sureDk: 50,
      molaDk: 10,
      durum: 'bekliyor',
      kaynak: 'manuel',
    },
  ];

  const picked = pickNextOpenStudySlot({
    existingBlocks,
    durationDk: 50,
    dayOffset: 0,
    preferredStartHour: 17,
    referenceDate: REF_DATE,
  });

  assert.equal(picked.getHours(), 19);
  assert.equal(picked.getDate(), REF_DATE.getDate());
});

