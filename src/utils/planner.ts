// src/utils/planner.ts
// AŞAMA 3: Yerel Kural Motoru ile Haftalık Ders Programı Üretimi.
// Maliyet ve hız için program üretimi tamamen deterministik yerel kurallarla yapılır;
// LLM API'si yalnızca program optimizasyonu ve koçluk mesajları için kullanılır.

import type {
  BlockSource,
  FamilyBusyWindow,
  SubjectPreference,
  WeeklyAvailability,
} from '../types/timecoach';
import {
  classifySubjectCognitiveLoad,
  isMinuteInEnergyWindow,
  resolveEnergyWindow,
} from './calendarAndEnergy.ts';
import { findBlockedIntervalOverlap } from './coachingSuite2.ts';

export interface GeneratedBlockDraft {
  dersAdi: string;
  konuNotu: string;
  baslangicZamani: string; // ISO 8601
  sureDk: number;
  molaDk: number;
  durum: 'bekliyor';
  kaynak: BlockSource;
}

/**
 * "16:30" gibi saat metnini gün içindeki dakika değerine (990) çevirir.
 */
export function parseTimeToMinutes(hhmm: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) {
    return 16 * 60; // Geçersiz formatta varsayılan 16:00
  }
  const hours = Math.min(23, Math.max(0, Number(match[1])));
  const minutes = Math.min(59, Math.max(0, Number(match[2])));
  return hours * 60 + minutes;
}

/**
 * Pazartesi = 0 ... Pazar = 6 indeksini JavaScript Date.getDay() değerinden döndürür.
 */
export function getMondayBasedDayIndex(date: Date): number {
  const jsDay = date.getDay(); // 0=Pazar, 1=Pazartesi ... 6=Cumartesi
  return jsDay === 0 ? 6 : jsDay - 1;
}

/**
 * Verilen tarihin bulunduğu haftanın Pazartesi 00:00:00 yerel zamanını döndürür.
 */
export function getStartOfWeekMonday(referenceDate: Date): Date {
  const d = new Date(referenceDate);
  const diff = getMondayBasedDayIndex(d);
  d.setDate(d.getDate() - diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

export interface SmartScheduleBoost {
  enabled?: boolean;
  weakestSubject?: string | null;
  dueMistakeCountsBySubject?: Record<string, number>;
  upcomingExamSubjects?: string[];
}

interface QuotaPoolEntry {
  dersAdi: string;
  remainingMinutes: number;
  priorityWeight: number;
  boostReason?: string;
}

function normalizeSubjectKey(raw: string): string {
  return raw.trim().toLocaleLowerCase('tr-TR');
}

/**
 * Öncelik puanına göre dersleri sıralar ve haftalık hedef dakika kotası çıkarır.
 */
function buildSubjectQuotaPool(
  dersler: SubjectPreference[],
  totalAvailableMinutes: number,
  smartBoost?: SmartScheduleBoost
): QuotaPoolEntry[] {
  const activeSubjects = dersler.filter(
    (d) => d.dersAdi.trim().length > 0 && d.haftalikSaatHedefi > 0
  );
  const basePool: QuotaPoolEntry[] =
    activeSubjects.length === 0
      ? [{ dersAdi: 'Matematik', remainingMinutes: totalAvailableMinutes, priorityWeight: 3 }]
      : activeSubjects.map((subject) => ({
          dersAdi: subject.dersAdi.trim(),
          remainingMinutes: Math.max(25, Math.round(subject.haftalikSaatHedefi * 60)),
          priorityWeight: { yuksek: 3, orta: 2, normal: 1 }[subject.oncelik],
        }));

  if (!smartBoost?.enabled) {
    return basePool.sort(
      (a, b) => b.priorityWeight - a.priorityWeight || b.remainingMinutes - a.remainingMinutes
    );
  }

  const weakKey = smartBoost.weakestSubject ? normalizeSubjectKey(smartBoost.weakestSubject) : '';
  const dueMap = new Map<string, number>();
  for (const [sub, count] of Object.entries(smartBoost.dueMistakeCountsBySubject ?? {})) {
    if (count > 0) dueMap.set(normalizeSubjectKey(sub), count);
  }
  const examSet = new Set(
    (smartBoost.upcomingExamSubjects ?? [])
      .map(normalizeSubjectKey)
      .filter((k) => k.length > 0 && k !== 'genel')
  );

  // Yaklaşan sınav dersi öğrencinin ders listesinde yoksa akıllı havuza ekle
  for (const rawExamSub of smartBoost.upcomingExamSubjects ?? []) {
    const key = normalizeSubjectKey(rawExamSub);
    if (!key || key === 'genel') continue;
    const exists = basePool.some((p) => normalizeSubjectKey(p.dersAdi) === key);
    if (!exists) {
      basePool.push({
        dersAdi: rawExamSub.trim(),
        remainingMinutes: 60,
        priorityWeight: 2,
      });
    }
  }

  for (const entry of basePool) {
    const key = normalizeSubjectKey(entry.dersAdi);
    const reasons: string[] = [];

    if (weakKey && (key === weakKey || key.includes(weakKey) || weakKey.includes(key))) {
      entry.priorityWeight += 2;
      entry.remainingMinutes += 60;
      reasons.push('Zayıf deneme dersi telafisi');
    }

    const dueCount = dueMap.get(key) ?? 0;
    if (dueCount > 0) {
      entry.priorityWeight += Math.min(2, dueCount);
      entry.remainingMinutes += Math.min(60, dueCount * 30);
      reasons.push(`Yanlış Kutusu (${dueCount} tekrar)`);
    }

    if (examSet.has(key)) {
      entry.priorityWeight += 1;
      entry.remainingMinutes += 45;
      reasons.push('Yaklaşan sınav hazırlığı');
    }

    if (reasons.length > 0) {
      entry.boostReason = reasons.join(' · ');
    }
  }

  return basePool.sort(
    (a, b) => b.priorityWeight - a.priorityWeight || b.remainingMinutes - a.remainingMinutes
  );
}

/**
 * Yerel Kural Motoru:
 * 1. Öğrencinin müsait günlerini ve saat aralığını okur.
 * 2. Günlük çalışma süresini `gunlukHedefDk` ile sınırlar (gerçekçi olmayan aşırı yüklemeyi engeller).
 * 3. Varsayılan olarak 50 dk çalışma + 10 dk mola (veya kullanıcı tercihi) bloklar üretir.
 * 4. Aynı gün içinde dersleri çeşitlendirerek zihinsel yorgunluğu azaltır.
 * 5. Akıllı dengeleme açıksa zayıf deneme dersini, vadesi gelen yanlış kartlarını ve yakın sınavları öne alır.
 * 6. Sabit okul / dershane kilitli saatleri (sabitBloklar) otomatik atlar.
 */
export function generateWeeklySchedule(params: {
  availability: WeeklyAvailability;
  gunlukHedefDk: number;
  oturumSuresiDk: number;
  molaSuresiDk: number;
  weekStartDate?: Date;
  includePastDays?: boolean;
  smartBoost?: SmartScheduleBoost;
  extraBusyWindows?: FamilyBusyWindow[];
}): GeneratedBlockDraft[] {
  const {
    availability,
    gunlukHedefDk,
    oturumSuresiDk,
    molaSuresiDk,
    weekStartDate = new Date(),
    includePastDays = false,
    smartBoost,
    extraBusyWindows,
  } = params;

  const sessionLen = Math.max(15, Math.min(90, Math.round(oturumSuresiDk || 50)));
  const breakLen = Math.max(5, Math.min(30, Math.round(molaSuresiDk || 10)));
  const dailyCap = Math.max(sessionLen, Math.min(480, Math.round(gunlukHedefDk || 150)));

  const startMins = parseTimeToMinutes(availability.baslangicSaati || '16:00');
  const rawEndMins = parseTimeToMinutes(availability.bitisSaati || '21:00');
  const endMins =
    rawEndMins > startMins
      ? rawEndMins
      : Math.min(23 * 60 + 30, startMins + dailyCap + breakLen * 2);

  const selectedDays = Array.from(new Set(availability.musaitGunler))
    .filter((d) => d >= 0 && d <= 6)
    .sort((a, b) => a - b);

  if (selectedDays.length === 0) {
    return [];
  }

  const monday = getStartOfWeekMonday(weekStartDate);
  const todayMidnight = new Date(weekStartDate);
  todayMidnight.setHours(0, 0, 0, 0);

  const selectedDaySet = new Set(selectedDays);
  const targetDates: Date[] = [];

  if (includePastDays) {
    for (const dayIdx of selectedDays) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + dayIdx);
      targetDates.push(d);
    }
  } else {
    // Bugünden başlayarak önümüzdeki 7 günü tara ve müsait günlere blok yerleştir
    for (let offset = 0; offset < 7; offset++) {
      const d = new Date(todayMidnight);
      d.setDate(todayMidnight.getDate() + offset);
      if (selectedDaySet.has(getMondayBasedDayIndex(d))) {
        targetDates.push(d);
      }
    }
  }

  const estimatedWeeklyCap = targetDates.length * dailyCap;
  const pool = buildSubjectQuotaPool(availability.dersler, estimatedWeeklyCap, smartBoost);

  const blocks: GeneratedBlockDraft[] = [];
  let rotationIndex = 0;

  for (const dayDate of targetDates) {
    const dayIdx = getMondayBasedDayIndex(dayDate);
    let currentMinuteOfDay = startMins;
    let dayStudyAccumulated = 0;
    let lastSubjectForDay = '';
    let blockCounterInDay = 0;
    let loopGuard = 0;

    while (
      currentMinuteOfDay + 20 <= endMins &&
      dayStudyAccumulated + 20 <= dailyCap &&
      blockCounterInDay < 8 &&
      loopGuard < 48
    ) {
      loopGuard += 1;
      const remainingDailyGoal = dailyCap - dayStudyAccumulated;
      const remainingWindow = endMins - currentMinuteOfDay;
      const maxUsable = Math.min(remainingDailyGoal, remainingWindow);

      // Tam oturum süresi sığıyorsa tam oturum, değilse en az 20 dakikalık uyarlanmış blok oluştur
      const blockDuration = maxUsable >= sessionLen ? sessionLen : maxUsable;
      if (blockDuration < 20) {
        break;
      }

      // Sabit okul/dershane veya aile meşguliyet penceresiyle çakışıyorsa kilitli saati atla
      const lockedOverlap = findBlockedIntervalOverlap({
        dayIndex: dayIdx,
        startMinute: currentMinuteOfDay,
        endMinute: currentMinuteOfDay + blockDuration,
        recurringSlots: availability.sabitBloklar,
        familyBusyWindows: extraBusyWindows,
      });
      if (lockedOverlap) {
        currentMinuteOfDay = Math.max(currentMinuteOfDay + 10, lockedOverlap.endMin + 5);
        continue;
      }

      // Kalan kotası olan ve bir önceki bloktan farklı bir ders seç (ders çeşitliliği + enerji penceresi kuralı)
      const peakSpec = availability.peakEnergySlot
        ? resolveEnergyWindow(availability)
        : null;
      const inPeak =
        peakSpec !== null &&
        isMinuteInEnergyWindow(currentMinuteOfDay, peakSpec.startHour, peakSpec.endHour);

      const candidateFilter = (item: QuotaPoolEntry, requireDiffDay: boolean) =>
        item.remainingMinutes > 0 && (!requireDiffDay || item.dersAdi !== lastSubjectForDay);

      const pickPreferred = (requireDiffDay: boolean): QuotaPoolEntry | undefined => {
        const candidates = pool.filter((item) => candidateFilter(item, requireDiffDay));
        if (candidates.length === 0) return undefined;
        if (!peakSpec) return candidates[0];
        if (inPeak) {
          return (
            candidates.find(
              (c) => classifySubjectCognitiveLoad(c.dersAdi) === 'yuksek_bilissel'
            ) ?? candidates[0]
          );
        }
        return (
          candidates.find(
            (c) => classifySubjectCognitiveLoad(c.dersAdi) !== 'yuksek_bilissel'
          ) ?? candidates[0]
        );
      };

      let chosen = pickPreferred(true) ?? pickPreferred(false);
      if (!chosen) {
        // Tüm haftalık kotalar dolduysa günlük hedefi dengeli doldurmak için sıradan seç
        chosen = pool[rotationIndex % pool.length];
        if (pool.length > 1 && chosen.dersAdi === lastSubjectForDay) {
          chosen = pool[(rotationIndex + 1) % pool.length];
        }
      }

      const startAt = new Date(dayDate);
      startAt.setHours(Math.floor(currentMinuteOfDay / 60), currentMinuteOfDay % 60, 0, 0);

      const noteOptions = [
        'Konu tekrarı ve örnek soru çözümü',
        'Test pratiği ve yanlış analizi',
        'Özet çıkarma ve kavram pekiştirme',
      ];
      const baseNote = noteOptions[blockCounterInDay % noteOptions.length];
      const konuNotu = chosen.boostReason ? `${chosen.boostReason} · ${baseNote}` : baseNote;

      blocks.push({
        dersAdi: chosen.dersAdi,
        konuNotu,
        baslangicZamani: startAt.toISOString(),
        sureDk: blockDuration,
        molaDk: breakLen,
        durum: 'bekliyor',
        kaynak: 'kural_motoru',
      });

      chosen.remainingMinutes = Math.max(0, chosen.remainingMinutes - blockDuration);
      lastSubjectForDay = chosen.dersAdi;
      rotationIndex += 1;
      blockCounterInDay += 1;
      dayStudyAccumulated += blockDuration;
      currentMinuteOfDay += blockDuration + breakLen;
    }
  }

  return blocks;
}

/**
 * AI Koç önerisi kabul edildiğinde bugüne hafif (örn. 25 dk) telafi bloğu üretir.
 */
export function buildCoachRecoveryBlock(params: {
  dersAdi: string;
  sureDk?: number;
  now?: Date;
}): GeneratedBlockDraft {
  const startAt = new Date(params.now ?? new Date());
  startAt.setMinutes(startAt.getMinutes() + 5, 0, 0);
  const duration = Math.max(15, Math.min(40, params.sureDk ?? 25));

  return {
    dersAdi: params.dersAdi || 'Matematik',
    konuNotu: 'AI Koç hafif ritim yakalama oturumu',
    baslangicZamani: startAt.toISOString(),
    sureDk: duration,
    molaDk: 5,
    durum: 'bekliyor',
    kaynak: 'ai_oneri',
  };
}
