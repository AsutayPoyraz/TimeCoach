// src/utils/phase4Fixes.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import type { FocusRoomMember, RoomTimerState, StudyBlock } from '../types/timecoach.ts';
import {
  buildEnergyAwareNudgeCopy,
  buildVoiceSchedulePreview,
  computeRoomSocialSyncState,
  computeWhatIfSliderBounds,
  evaluateWellnessScheduleAdaptation,
  markDailyCheckinHandledToday,
  parseTurkishVoiceScheduleCommand,
  readTodayWellnessCheckin,
  saveTodayWellnessCheckin,
  shouldAutoOpenDailyCheckin,
  simulateWhatIfExamOutcome,
  type DailyWellnessCheckin,
} from './phase4Features.ts';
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

function makeSampleBlocks(referenceDate: Date): StudyBlock[] {
  const today = new Date(referenceDate);
  today.setHours(17, 0, 0, 0);
  const tomorrowEvening = new Date(referenceDate);
  tomorrowEvening.setDate(tomorrowEvening.getDate() + 1);
  tomorrowEvening.setHours(19, 30, 0, 0);

  return [
    {
      blockId: 101,
      userId: 1,
      dersAdi: 'Matematik',
      konuNotu: 'Türev tekrar',
      baslangicZamani: today.toISOString(),
      sureDk: 50,
      molaDk: 10,
      durum: 'bekliyor',
      kaynak: 'kural_motoru',
    },
    {
      blockId: 102,
      userId: 1,
      dersAdi: 'Fizik',
      konuNotu: 'Elektrik alan',
      baslangicZamani: tomorrowEvening.toISOString(),
      sureDk: 50,
      molaDk: 10,
      durum: 'bekliyor',
      kaynak: 'kural_motoru',
    },
  ];
}

// ---------------------------------------------------------------------------
// 5.1 Sesli Komutla Hızlı Program Güncellemesi Testleri
// ---------------------------------------------------------------------------

test('5.1 parseTurkishVoiceScheduleCommand doğal dil yerine-alma komutunu ayrıştırır', () => {
  const ref = new Date('2026-12-10T10:00:00');
  const intent = parseTurkishVoiceScheduleCommand(
    'Yarın akşam fizik yerine iki saat geometri çalışmak istiyorum',
    ref
  );
  assert.ok(intent);
  assert.equal(intent.action, 'replace');
  assert.equal(intent.dayOffsetFromToday, 1);
  assert.equal(intent.dayLabel, 'Yarın');
  assert.equal(intent.hour, 19);
  assert.equal(intent.minute, 30);
  assert.equal(intent.replacedSubject, 'Fizik');
  assert.equal(intent.targetSubject, 'Geometri');
  assert.equal(intent.totalDurationDk, 120);

  const softened = parseTurkishVoiceScheduleCommand(
    'Yarın akşam matematiği çıkar yerine 1 saat fizik ekle',
    ref
  );
  assert.ok(softened);
  assert.equal(softened.replacedSubject, 'Matematik');
  assert.equal(softened.targetSubject, 'Fizik');
  assert.equal(softened.totalDurationDk, 60);
});

test('5.1 buildVoiceSchedulePreview orijinal blokları bozmadan onay önizlemesi üretir', () => {
  const ref = new Date('2026-12-10T10:00:00');
  const blocks = makeSampleBlocks(ref);
  const res = buildVoiceSchedulePreview({
    transcript: 'Yarın akşam fizik yerine iki saat geometri çalışmak istiyorum',
    blocks,
    userId: 1,
    referenceDate: ref,
  });

  assert.equal(res.ok, true);
  assert.ok(res.preview);
  // Orijinal dizi değişmemiş olmalı
  assert.equal(blocks.some((b) => b.dersAdi === 'Fizik'), true);
  assert.equal(blocks.some((b) => b.dersAdi === 'Geometri'), false);

  // Önizlemedeki nextBlocks içinde Fizik çıkarılmış, toplam 120 dk Geometri eklenmiş olmalı
  assert.equal(res.preview.removedBlocks.length, 1);
  assert.equal(res.preview.removedBlocks[0].dersAdi, 'Fizik');
  assert.equal(res.preview.nextBlocks.some((b) => b.dersAdi === 'Fizik'), false);
  const geoTotal = res.preview.nextBlocks
    .filter((b) => b.dersAdi === 'Geometri')
    .reduce((acc, b) => acc + b.sureDk, 0);
  assert.equal(geoTotal, 120);
});

test('5.1 buildVoiceSchedulePreview anlamsız veya boş komutu reddeder', () => {
  const ref = new Date('2026-12-10T10:00:00');
  const res = buildVoiceSchedulePreview({
    transcript: 'asdfghjkl',
    blocks: makeSampleBlocks(ref),
    userId: 1,
    referenceDate: ref,
  });
  assert.equal(res.ok, false);
  assert.ok(res.error);
});

// ---------------------------------------------------------------------------
// 5.2 Yorgunluk & Uyku Kalitesi Check-in & Esnetme Testleri
// ---------------------------------------------------------------------------

test('5.2 Günlük uyku & enerji check-in kalıcılığı ve düşük enerjide esnetme', () => {
  const ref = new Date('2026-12-10T09:00:00');
  const store = makeMemoryStorage();
  assert.equal(readTodayWellnessCheckin(store, ref), null);

  const saved: DailyWellnessCheckin = saveTodayWellnessCheckin(
    { sleepHours: 5, energyScore: 2 },
    store,
    ref
  );
  const reloaded = readTodayWellnessCheckin(store, ref);
  assert.deepEqual(reloaded, saved);

  const blocks = makeSampleBlocks(ref);
  const adapted = evaluateWellnessScheduleAdaptation({
    checkin: saved,
    blocks,
    baseSessionDk: 50,
    baseBreakDk: 10,
    referenceDate: ref,
  });

  assert.equal(adapted.level, 'dusuk');
  assert.equal(adapted.flexedBlockCount, 1); // sadece bugünkü bekleyen blok
  assert.ok(adapted.adjustedSessionDk <= 35);
  assert.ok(adapted.adjustedBreakDk >= 15);

  const todayAdapted = adapted.nextBlocks.find((b) => b.blockId === 101)!;
  const tomorrowUntouched = adapted.nextBlocks.find((b) => b.blockId === 102)!;
  assert.equal(todayAdapted.sureDk, adapted.adjustedSessionDk);
  assert.equal(todayAdapted.molaDk, adapted.adjustedBreakDk);
  assert.equal(tomorrowUntouched.sureDk, 50);
  assert.equal(tomorrowUntouched.molaDk, 10);
});

test('5.2 Yüksek enerji check-in durumunda standart blok süreleri korunur', () => {
  const ref = new Date('2026-12-10T09:00:00');
  const adapted = evaluateWellnessScheduleAdaptation({
    checkin: { sleepHours: 8, energyScore: 5 },
    blocks: makeSampleBlocks(ref),
    baseSessionDk: 50,
    baseBreakDk: 10,
    referenceDate: ref,
  });
  assert.equal(adapted.level, 'normal');
  assert.equal(adapted.flexedBlockCount, 0);
  assert.equal(adapted.nextBlocks[0].sureDk, 50);
});

test('5.2 Günlük check-in kapatıldığında veya tamamlandığında aynı gün F5 ile tekrar otomatik açılmaz', () => {
  const day1 = new Date('2026-12-10T09:00:00');
  const day2 = new Date('2026-12-11T09:00:00');
  const storeDismiss = makeMemoryStorage();
  assert.equal(shouldAutoOpenDailyCheckin(storeDismiss, day1), true);
  markDailyCheckinHandledToday(storeDismiss, day1);
  assert.equal(shouldAutoOpenDailyCheckin(storeDismiss, day1), false);
  assert.equal(shouldAutoOpenDailyCheckin(storeDismiss, day2), true);

  const storeComplete = makeMemoryStorage();
  assert.equal(shouldAutoOpenDailyCheckin(storeComplete, day1), true);
  saveTodayWellnessCheckin({ sleepHours: 7, energyScore: 4 }, storeComplete, day1);
  assert.equal(shouldAutoOpenDailyCheckin(storeComplete, day1), false);
  assert.equal(shouldAutoOpenDailyCheckin(storeComplete, day2), true);
});

// ---------------------------------------------------------------------------
// 5.3 Net Simülatörü (What-If Analizi) Testleri
// ---------------------------------------------------------------------------

test('5.3 Net simülatörü +5 Matematik netiyle puan ve sıralamayı iyileştirir ve soru tavanını aşmaz', () => {
  const base = [
    { dersAdi: 'Türkçe', net: 31 },
    { dersAdi: 'Matematik', net: 26 },
    { dersAdi: 'Fen Bilimleri', net: 14 },
    { dersAdi: 'Sosyal Bilimler', net: 15 },
  ];

  const zeroRes = simulateWhatIfExamOutcome({
    examType: 'TYT',
    baseSubjectNets: base,
    netDeltas: {},
  });
  assert.equal(zeroRes.netDelta, 0);
  assert.equal(zeroRes.scoreDelta, 0);
  assert.equal(zeroRes.rankImprovement, 0);

  const plusFive = simulateWhatIfExamOutcome({
    examType: 'TYT',
    baseSubjectNets: base,
    netDeltas: { Matematik: 5, 'Fen Bilimleri': 99 }, // Fen max 20'ye kırpılmalı
  });

  assert.ok(plusFive.projectedScore > plusFive.baseScore);
  assert.ok(plusFive.projectedRank < plusFive.baseRank);
  assert.ok(plusFive.rankImprovement > 0);
  const fenRow = plusFive.subjects.find((s) => s.dersAdi === 'Fen Bilimleri')!;
  assert.equal(fenRow.projectedNet, 20);
});

// ---------------------------------------------------------------------------
// 5.4 Sosyal Senkronizasyon Rozetleri Testleri
// ---------------------------------------------------------------------------

test('5.4 Sosyal Pomodoro senkron durumu katılımcı rozetlerini ve 00:00 bitişini hesaplar', () => {
  const members: FocusRoomMember[] = [
    { id: 1, odaId: 10, userId: 1, adSoyad: 'Emir Demir', rol: 'kurucu', onayDurumu: 'onaylandi', susturulduMu: false },
    { id: 2, odaId: 10, userId: 2, adSoyad: 'Zeynep Kaya', rol: 'uye', onayDurumu: 'onaylandi', susturulduMu: false },
  ];
  const now = Date.parse('2026-12-10T18:24:00.000Z');
  const timerRunning: RoomTimerState = {
    odaId: 10,
    phase: 'odak',
    status: 'running',
    focusMinutes: 50,
    breakMinutes: 10,
    phaseEndsAt: '2026-12-10T18:50:00.000Z', // 24 dk geçmiş, 26 dk kaldı
    remainingSecondsOnPause: 50 * 60,
    startedByName: 'Emir Demir',
    activeParticipantCount: 2,
    updatedAt: '2026-12-10T18:00:00.000Z',
  };

  const runningState = computeRoomSocialSyncState({
    timer: timerRunning,
    approvedMembers: members,
    currentUserId: 1,
    messageCount: 3,
    nowMs: now,
  });

  assert.equal(runningState.isRoundCompleted, false);
  assert.equal(runningState.participants.length, 2);
  assert.match(runningState.participants[0].liveActivityLabel, /Emir şu an \d+\. dakikada harika gidiyor!/);
  assert.ok(runningState.earnedBadges.some((b) => b.id === 'sync-team'));
  assert.ok(runningState.earnedBadges.some((b) => b.id === 'live-rhythm'));

  const completedState = computeRoomSocialSyncState({
    timer: { ...timerRunning, phaseEndsAt: '2026-12-10T18:20:00.000Z' },
    approvedMembers: members,
    currentUserId: 1,
    messageCount: 3,
    nowMs: now,
  });
  assert.equal(completedState.isRoundCompleted, true);
  assert.ok(completedState.earnedBadges.some((b) => b.id === 'round-finisher'));
});

// ---------------------------------------------------------------------------
// 5.5 Akıllı Bildirim ve Hatırlatıcı "Nudge" Şablon Testleri
// ---------------------------------------------------------------------------

test('5.5 Enerji durumuna duyarlı yargılamayan Nudge metni üretir', () => {
  const blk = {
    dersAdi: 'Matematik',
    baslangicZamani: '2026-12-10T17:00:00',
    sureDk: 50,
  };

  const warm = buildEnergyAwareNudgeCopy({
    block: blk,
    wellnessCheckin: { sleepHours: 8, energyScore: 4 },
    minutesUntilStart: 15,
  });
  assert.equal(warm.tone, 'warm_start');
  assert.match(warm.body, /17:00/);
  assert.match(warm.body, /ilk 10 dakika sadece ısınma/i);

  const gentle = buildEnergyAwareNudgeCopy({
    block: blk,
    wellnessCheckin: { sleepHours: 5, energyScore: 2 },
    minutesUntilStart: 15,
  });
  assert.equal(gentle.tone, 'gentle_low_energy');
  assert.match(gentle.body, /Enerjin düşükken/i);
});

test('#20 computeWhatIfSliderBounds keeps slider min/max valid even at boundaries', () => {
  const full = computeWhatIfSliderBounds(40, 40);
  assert.equal(full.maxDelta, 0);
  assert.equal(full.minDelta, -15);
  assert.equal(full.disabled, false);

  const zero = computeWhatIfSliderBounds(0, 20);
  assert.equal(zero.minDelta, 0);
  assert.equal(zero.maxDelta, 20);
  assert.equal(zero.disabled, false);

  const zeroCap = computeWhatIfSliderBounds(0, 0);
  assert.equal(zeroCap.disabled, true);
});

