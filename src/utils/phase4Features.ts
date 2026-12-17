// src/utils/phase4Features.ts
// Faz 4 saf iş mantığı modülleri:
// - 5.1 Sesli Komutla Hızlı Program Güncellemesi (doğal dil ayrıştırıcı + önizleme)
// - 5.2 Yorgunluk & Uyku Kalitesi Check-in ve kural motoru esnetmesi
// - 5.3 Akıllı Sınav Koçluğu "Net Simülatörü" (What-If puan & sıralama tahmini)
// - 5.4 Pomodoro "Sosyal Senkronizasyon" rozetleri & canlı ilerleme mesajları
// - 5.5 Enerji duyarlı, yargılamayan akıllı Nudge bildirim şablonları

import type {
  FocusRoomMember,
  RoomTimerState,
  StudyBlock,
  TrialExamType,
} from '../types/timecoach.ts';
import { computeSyncedRoomRemainingSeconds, toYmdLocal } from './academicFeatures.ts';
import { checkStudyCommandGuardrail } from './liveTextPlanner.ts';
import { getMondayBasedDayIndex } from './planner.ts';
import type { StorageLike } from './phase3Features.ts';

// ---------------------------------------------------------------------------
// 5.1 Sesli Komutla Hızlı Program Güncellemesi
// ---------------------------------------------------------------------------

export interface VoiceScheduleIntent {
  rawTranscript: string;
  dayOffsetFromToday: number;
  dayLabel: string;
  hour: number;
  minute: number;
  timeWindowLabel: string;
  totalDurationDk: number;
  targetSubject: string;
  replacedSubject: string | null;
  action: 'replace' | 'add' | 'remove';
}

export interface VoiceScheduleChangeItem {
  type: 'remove' | 'add';
  label: string;
}

export interface VoiceSchedulePreview {
  intent: VoiceScheduleIntent;
  summary: string;
  changes: VoiceScheduleChangeItem[];
  removedBlocks: StudyBlock[];
  addedBlocks: StudyBlock[];
  nextBlocks: StudyBlock[];
}

export interface VoiceSchedulePreviewResult {
  ok: boolean;
  error?: string;
  preview?: VoiceSchedulePreview;
}

const TR_DAY_INDEX: Array<{ dayIndex: number; label: string; tokens: string[] }> = [
  { dayIndex: 0, label: 'Pazartesi', tokens: ['pazartesi', 'pzt'] },
  { dayIndex: 1, label: 'Salı', tokens: ['sali'] },
  { dayIndex: 2, label: 'Çarşamba', tokens: ['carsamba'] },
  { dayIndex: 3, label: 'Perşembe', tokens: ['persembe'] },
  { dayIndex: 4, label: 'Cuma', tokens: ['cuma'] },
  { dayIndex: 5, label: 'Cumartesi', tokens: ['cumartesi', 'cmt'] },
  { dayIndex: 6, label: 'Pazar', tokens: ['pazar'] },
];

const NUMBER_WORDS_TR: Array<{ pattern: RegExp; value: number }> = [
  { pattern: /\byarim\b/, value: 0.5 },
  { pattern: /\bbir\s+bucuk\b/, value: 1.5 },
  { pattern: /\biki\s+bucuk\b/, value: 2.5 },
  { pattern: /\bbir\b/, value: 1 },
  { pattern: /\biki\b/, value: 2 },
  { pattern: /\buc\b/, value: 3 },
  { pattern: /\bdort\b/, value: 4 },
];

function normalizeTr(text: string): string {
  return text
    .toLocaleLowerCase('tr-TR')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/â/g, 'a')
    .replace(/î/g, 'i');
}

const SUBJECT_MATCH_ALIASES: Array<{ subject: string; stems: string[] }> = [
  { subject: 'Matematik', stems: ['matematik', 'matematig'] },
  { subject: 'Geometri', stems: ['geometri'] },
  { subject: 'Fizik', stems: ['fizik', 'fizig'] },
  { subject: 'Kimya', stems: ['kimya'] },
  { subject: 'Biyoloji', stems: ['biyoloji'] },
  { subject: 'Türkçe', stems: ['turkce'] },
  { subject: 'Edebiyat', stems: ['edebiyat'] },
  { subject: 'Tarih', stems: ['tarih'] },
  { subject: 'Coğrafya', stems: ['cografya'] },
  { subject: 'Felsefe', stems: ['felsefe'] },
  { subject: 'İngilizce', stems: ['ingilizce'] },
  { subject: 'Fen Bilimleri', stems: ['fen bilimleri'] },
  { subject: 'İnkılap Tarihi', stems: ['inkilap tarihi'] },
  { subject: 'Paragraf', stems: ['paragraf'] },
  { subject: 'Sosyal Bilimler', stems: ['sosyal bilimler'] },
];

function findSubjectMatchesInOrder(text: string): Array<{ subject: string; index: number }> {
  const norm = normalizeTr(text);
  const found: Array<{ subject: string; index: number }> = [];
  for (const entry of SUBJECT_MATCH_ALIASES) {
    let bestIdx = -1;
    for (const stem of entry.stems) {
      const idx = norm.indexOf(stem);
      if (idx !== -1 && (bestIdx === -1 || idx < bestIdx)) {
        bestIdx = idx;
      }
    }
    if (bestIdx !== -1) {
      found.push({ subject: entry.subject, index: bestIdx });
    }
  }
  return found.sort((a, b) => a.index - b.index);
}

function parseDurationMinutes(text: string): number {
  const norm = normalizeTr(text);

  if (/\byarim\s+saat\b/.test(norm)) return 30;
  if (/\bbir\s+bucuk\s+saat\b/.test(norm)) return 90;
  if (/\biki\s+bucuk\s+saat\b/.test(norm)) return 150;

  const numericHourMatch = /(\d+(?:[.,]\d+)?)\s*(?:saat|sa)\b/.exec(norm);
  if (numericHourMatch) {
    const hrs = Number(numericHourMatch[1].replace(',', '.'));
    if (Number.isFinite(hrs) && hrs > 0) {
      return Math.max(20, Math.min(240, Math.round(hrs * 60)));
    }
  }

  for (const word of NUMBER_WORDS_TR) {
    const regex = new RegExp(`${word.pattern.source}\\s+saat\\b`);
    if (regex.test(norm)) {
      return Math.max(20, Math.min(240, Math.round(word.value * 60)));
    }
  }

  const minMatch = /(\d+)\s*(?:dakika|dk)\b/.exec(norm);
  if (minMatch) {
    const mins = Number(minMatch[1]);
    if (Number.isFinite(mins) && mins > 0) {
      return Math.max(15, Math.min(180, Math.round(mins)));
    }
  }

  return 50;
}

function parseTimeSlot(text: string): { hour: number; minute: number; label: string } {
  const norm = normalizeTr(text);
  const clockMatch = /\b(\d{1,2}):(\d{2})\b/.exec(text);
  if (clockMatch) {
    const hh = Math.max(6, Math.min(23, Number(clockMatch[1])));
    const mm = Math.max(0, Math.min(59, Number(clockMatch[2])));
    return {
      hour: hh,
      minute: mm,
      label: `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`,
    };
  }

  const saatOnlyMatch = /\bsaat\s+(\d{1,2})\b/.exec(norm);
  if (saatOnlyMatch) {
    const hh = Math.max(6, Math.min(23, Number(saatOnlyMatch[1])));
    return { hour: hh, minute: 0, label: `${String(hh).padStart(2, '0')}:00` };
  }

  if (norm.includes('sabah')) return { hour: 9, minute: 30, label: 'Sabah (09:30)' };
  if (norm.includes('ogleden sonra') || norm.includes('ogle')) {
    return { hour: 14, minute: 0, label: 'Öğleden Sonra (14:00)' };
  }
  if (norm.includes('aksam')) return { hour: 19, minute: 30, label: 'Akşam (19:30)' };
  if (norm.includes('gece')) return { hour: 21, minute: 0, label: 'Gece (21:00)' };

  return { hour: 18, minute: 0, label: '18:00' };
}

function parseDayReference(
  text: string,
  referenceDate: Date
): { dayOffsetFromToday: number; dayLabel: string } {
  const norm = normalizeTr(text);
  if (norm.includes('bugun')) {
    return { dayOffsetFromToday: 0, dayLabel: 'Bugün' };
  }
  if (norm.includes('yarin')) {
    return { dayOffsetFromToday: 1, dayLabel: 'Yarın' };
  }
  const todayIdx = getMondayBasedDayIndex(referenceDate);
  for (const item of TR_DAY_INDEX) {
    if (item.tokens.some((tok) => new RegExp(`\\b${tok}\\b`).test(norm))) {
      const offset = (item.dayIndex - todayIdx + 7) % 7;
      return { dayOffsetFromToday: offset, dayLabel: item.label };
    }
  }
  return { dayOffsetFromToday: 0, dayLabel: 'Bugün' };
}

export function parseTurkishVoiceScheduleCommand(
  transcript: string,
  referenceDate = new Date()
): VoiceScheduleIntent | null {
  const clean = transcript.trim();
  if (!clean) return null;

  const norm = normalizeTr(clean);
  const { dayOffsetFromToday, dayLabel } = parseDayReference(clean, referenceDate);
  const timeSlot = parseTimeSlot(clean);
  const totalDurationDk = parseDurationMinutes(clean);

  const matches = findSubjectMatchesInOrder(clean);
  const replaceIdx = norm.indexOf('yerine');

  if (replaceIdx !== -1 && matches.length >= 2) {
    const beforeReplace = matches.filter((m) => m.index < replaceIdx);
    const afterReplace = matches.filter((m) => m.index > replaceIdx);
    const replaced = beforeReplace[beforeReplace.length - 1]?.subject ?? matches[0].subject;
    const target = afterReplace[0]?.subject ?? matches[1].subject;
    return {
      rawTranscript: clean,
      dayOffsetFromToday,
      dayLabel,
      hour: timeSlot.hour,
      minute: timeSlot.minute,
      timeWindowLabel: timeSlot.label,
      totalDurationDk,
      targetSubject: target,
      replacedSubject: replaced,
      action: 'replace',
    };
  }

  const isRemoveOnly =
    (norm.includes('cikar') || norm.includes('sil') || norm.includes('iptal')) &&
    matches.length >= 1 &&
    !norm.includes('ekle') &&
    !norm.includes('calis');

  if (isRemoveOnly) {
    return {
      rawTranscript: clean,
      dayOffsetFromToday,
      dayLabel,
      hour: timeSlot.hour,
      minute: timeSlot.minute,
      timeWindowLabel: timeSlot.label,
      totalDurationDk: 0,
      targetSubject: matches[0].subject,
      replacedSubject: matches[0].subject,
      action: 'remove',
    };
  }

  const targetSubject = matches[0]?.subject;
  if (!targetSubject) {
    return null;
  }

  return {
    rawTranscript: clean,
    dayOffsetFromToday,
    dayLabel,
    hour: timeSlot.hour,
    minute: timeSlot.minute,
    timeWindowLabel: timeSlot.label,
    totalDurationDk,
    targetSubject,
    replacedSubject: null,
    action: 'add',
  };
}

function splitTotalMinutesIntoBlocks(totalMinutes: number): number[] {
  if (totalMinutes <= 90) {
    return [Math.max(15, Math.round(totalMinutes))];
  }
  const blockCount = Math.ceil(totalMinutes / 60);
  const perBlock = Math.round(totalMinutes / blockCount);
  const chunks: number[] = [];
  let remaining = totalMinutes;
  for (let i = 0; i < blockCount; i += 1) {
    const val = i === blockCount - 1 ? remaining : perBlock;
    chunks.push(Math.max(20, Math.min(90, val)));
    remaining -= val;
  }
  return chunks;
}

export function buildVoiceSchedulePreview(params: {
  transcript: string;
  blocks: StudyBlock[];
  userId: number;
  referenceDate?: Date;
}): VoiceSchedulePreviewResult {
  const { transcript, blocks, userId, referenceDate = new Date() } = params;
  const guardrailError = checkStudyCommandGuardrail(transcript);
  if (guardrailError) {
    return { ok: false, error: guardrailError };
  }

  const intent = parseTurkishVoiceScheduleCommand(transcript, referenceDate);
  if (!intent) {
    return {
      ok: false,
      error:
        'Komutta bir ders adı algılanamadı. Örn: "Yarın akşam fizik yerine iki saat geometri çalışmak istiyorum" diyebilirsin.',
    };
  }

  const targetDate = new Date(referenceDate);
  targetDate.setDate(targetDate.getDate() + intent.dayOffsetFromToday);
  const targetDayKey = toYmdLocal(targetDate);

  const changes: VoiceScheduleChangeItem[] = [];
  let removedBlocks: StudyBlock[] = [];
  let workingBlocks = [...blocks];

  if (intent.action === 'replace' && intent.replacedSubject) {
    const replacedNorm = normalizeTr(intent.replacedSubject);
    const dayMatching = workingBlocks.filter(
      (b) =>
        b.durum === 'bekliyor' &&
        toYmdLocal(new Date(b.baslangicZamani)) === targetDayKey &&
        normalizeTr(b.dersAdi) === replacedNorm
    );
    const fallbackMatching =
      dayMatching.length > 0
        ? dayMatching
        : workingBlocks
            .filter(
              (b) => b.durum === 'bekliyor' && normalizeTr(b.dersAdi) === replacedNorm
            )
            .slice(0, 1);

    if (fallbackMatching.length > 0) {
      const removeIds = new Set(fallbackMatching.map((b) => b.blockId));
      removedBlocks = fallbackMatching;
      workingBlocks = workingBlocks.filter((b) => !removeIds.has(b.blockId));
      for (const rem of removedBlocks) {
        changes.push({
          type: 'remove',
          label: `${rem.dersAdi} (${rem.sureDk} dk) bloğu kaldırılıyor`,
        });
      }
    }
  } else if (intent.action === 'remove' && intent.replacedSubject) {
    const replacedNorm = normalizeTr(intent.replacedSubject);
    const targetRemovals = workingBlocks.filter(
      (b) =>
        b.durum === 'bekliyor' &&
        toYmdLocal(new Date(b.baslangicZamani)) === targetDayKey &&
        normalizeTr(b.dersAdi) === replacedNorm
    );
    const effective =
      targetRemovals.length > 0
        ? targetRemovals
        : workingBlocks
            .filter(
              (b) => b.durum === 'bekliyor' && normalizeTr(b.dersAdi) === replacedNorm
            )
            .slice(0, 1);

    if (effective.length === 0) {
      return {
        ok: false,
        error: `${intent.dayLabel} programında kaldırılacak bekleyen ${intent.replacedSubject} bloğu bulunamadı.`,
      };
    }
    const removeIds = new Set(effective.map((b) => b.blockId));
    removedBlocks = effective;
    workingBlocks = workingBlocks.filter((b) => !removeIds.has(b.blockId));
    for (const rem of removedBlocks) {
      changes.push({
        type: 'remove',
        label: `${rem.dersAdi} (${rem.sureDk} dk) bloğu programdan çıkarılıyor`,
      });
    }

    return {
      ok: true,
      preview: {
        intent,
        summary: `${intent.dayLabel} programından ${removedBlocks.length} ${intent.replacedSubject} bloğu çıkarıldı`,
        changes,
        removedBlocks,
        addedBlocks: [],
        nextBlocks: workingBlocks,
      },
    };
  }

  const durations = splitTotalMinutesIntoBlocks(intent.totalDurationDk);
  const addedBlocks: StudyBlock[] = [];
  let cursor = new Date(targetDate);
  cursor.setHours(intent.hour, intent.minute, 0, 0);
  const baseId = Date.now();

  durations.forEach((mins, idx) => {
    const blockStart = new Date(cursor);
    const clockStr = `${String(blockStart.getHours()).padStart(2, '0')}:${String(
      blockStart.getMinutes()
    ).padStart(2, '0')}`;
    const blk: StudyBlock = {
      blockId: baseId + idx + 1,
      userId,
      dersAdi: intent.targetSubject,
      konuNotu:
        intent.action === 'replace' && intent.replacedSubject
          ? `Sesli komut: ${intent.replacedSubject} yerine eklendi`
          : 'Sesli programlama komutu ile eklendi',
      baslangicZamani: blockStart.toISOString(),
      sureDk: mins,
      molaDk: 10,
      durum: 'bekliyor',
      kaynak: 'ai_oneri',
    };
    addedBlocks.push(blk);
    changes.push({
      type: 'add',
      label: `${intent.dayLabel} ${clockStr} · ${blk.dersAdi} (${mins} dk)`,
    });
    cursor = new Date(blockStart.getTime() + (mins + 10) * 60_000);
  });

  const nextBlocks = [...workingBlocks, ...addedBlocks].sort(
    (a, b) =>
      new Date(a.baslangicZamani).getTime() - new Date(b.baslangicZamani).getTime()
  );

  const summary =
    intent.action === 'replace' && intent.replacedSubject
      ? `${intent.dayLabel} ${intent.timeWindowLabel} ${intent.replacedSubject} yerine ${intent.totalDurationDk} dk ${intent.targetSubject} planlandı`
      : `${intent.dayLabel} ${intent.timeWindowLabel} için ${intent.totalDurationDk} dk ${intent.targetSubject} eklendi`;

  return {
    ok: true,
    preview: {
      intent,
      summary,
      changes,
      removedBlocks,
      addedBlocks,
      nextBlocks,
    },
  };
}

// ---------------------------------------------------------------------------
// 5.2 Kişiselleştirilmiş "Yorgunluk & Uyku Kalitesi" Entegrasyonu
// ---------------------------------------------------------------------------

export interface DailyWellnessCheckin {
  dateKey: string;
  sleepHours: number;
  energyScore: 1 | 2 | 3 | 4 | 5;
  recordedAt: string;
}

export interface FatigueAdaptationResult {
  level: 'dusuk' | 'orta' | 'normal';
  adjustedSessionDk: number;
  adjustedBreakDk: number;
  flexedBlockCount: number;
  reasonSummary: string;
  nextBlocks: StudyBlock[];
}

export const WELLNESS_STORAGE_KEY = 'timecoach_daily_wellness_v1';
export const DAILY_CHECKIN_SEEN_KEY = 'timecoach_daily_checkin_seen_date_v1';

export function readDailyCheckinSeenDate(
  storage?: Pick<StorageLike, 'getItem'> | null
): string | null {
  const store =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
      ? window.localStorage
      : null;
  if (!store) return null;
  try {
    const val = store.getItem(DAILY_CHECKIN_SEEN_KEY);
    return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim())
      ? val.trim()
      : null;
  } catch {
    return null;
  }
}

export function markDailyCheckinHandledToday(
  storage?: Pick<StorageLike, 'setItem'> | null,
  referenceDate = new Date()
): string {
  const todayKey = toYmdLocal(referenceDate);
  const store =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
      ? window.localStorage
      : null;
  try {
    store?.setItem(DAILY_CHECKIN_SEEN_KEY, todayKey);
  } catch {
    // depolama kapalıysa bellek durumunu koru
  }
  return todayKey;
}

export function shouldAutoOpenDailyCheckin(
  storage?: Pick<StorageLike, 'getItem'> | null,
  referenceDate = new Date()
): boolean {
  const todayKey = toYmdLocal(referenceDate);
  if (readDailyCheckinSeenDate(storage) === todayKey) {
    return false;
  }
  return readTodayWellnessCheckin(storage, referenceDate) === null;
}

export function readTodayWellnessCheckin(
  storage?: Pick<StorageLike, 'getItem'> | null,
  referenceDate = new Date()
): DailyWellnessCheckin | null {
  const store =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
      ? window.localStorage
      : null;
  if (!store) return null;
  try {
    const raw = store.getItem(WELLNESS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DailyWellnessCheckin>;
    const todayKey = toYmdLocal(referenceDate);
    if (
      parsed?.dateKey === todayKey &&
      typeof parsed.sleepHours === 'number' &&
      Number.isFinite(parsed.sleepHours) &&
      typeof parsed.energyScore === 'number' &&
      parsed.energyScore >= 1 &&
      parsed.energyScore <= 5
    ) {
      return {
        dateKey: parsed.dateKey,
        sleepHours: parsed.sleepHours,
        energyScore: parsed.energyScore as 1 | 2 | 3 | 4 | 5,
        recordedAt:
          typeof parsed.recordedAt === 'string'
            ? parsed.recordedAt
            : referenceDate.toISOString(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveTodayWellnessCheckin(
  input: { sleepHours: number; energyScore: 1 | 2 | 3 | 4 | 5 },
  storage?: Pick<StorageLike, 'setItem'> | null,
  referenceDate = new Date()
): DailyWellnessCheckin {
  const record: DailyWellnessCheckin = {
    dateKey: toYmdLocal(referenceDate),
    sleepHours: Math.max(2, Math.min(12, Math.round(input.sleepHours * 2) / 2)),
    energyScore: input.energyScore,
    recordedAt: referenceDate.toISOString(),
  };
  const store =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
      ? window.localStorage
      : null;
  try {
    store?.setItem(WELLNESS_STORAGE_KEY, JSON.stringify(record));
    store?.setItem(DAILY_CHECKIN_SEEN_KEY, record.dateKey);
  } catch {
    // depolama kapalıysa bellek durumunu koru
  }
  return record;
}

export function evaluateWellnessScheduleAdaptation(params: {
  checkin: Pick<DailyWellnessCheckin, 'sleepHours' | 'energyScore'>;
  blocks: StudyBlock[];
  baseSessionDk: number;
  baseBreakDk: number;
  referenceDate?: Date;
}): FatigueAdaptationResult {
  const {
    checkin,
    blocks,
    baseSessionDk,
    baseBreakDk,
    referenceDate = new Date(),
  } = params;
  const todayKey = toYmdLocal(referenceDate);
  const safeBaseSession = Math.max(25, Math.min(90, Math.round(baseSessionDk || 50)));
  const safeBaseBreak = Math.max(5, Math.min(20, Math.round(baseBreakDk || 10)));

  const isLow = checkin.energyScore <= 2 || checkin.sleepHours < 6;
  const isModerate = !isLow && (checkin.energyScore === 3 || checkin.sleepHours < 7);
  const level: FatigueAdaptationResult['level'] = isLow
    ? 'dusuk'
    : isModerate
    ? 'orta'
    : 'normal';

  if (level === 'normal') {
    return {
      level: 'normal',
      adjustedSessionDk: safeBaseSession,
      adjustedBreakDk: safeBaseBreak,
      flexedBlockCount: 0,
      reasonSummary: `Enerjin yüksek (${checkin.sleepHours} saat uyku · Enerji ${checkin.energyScore}/5). Standart ${safeBaseSession} dk çalışma / ${safeBaseBreak} dk mola ritmi korunuyor.`,
      nextBlocks: blocks,
    };
  }

  const adjustedSessionDk =
    level === 'dusuk'
      ? Math.max(25, Math.min(35, Math.round(safeBaseSession * 0.7)))
      : Math.max(35, Math.min(45, Math.round(safeBaseSession * 0.85)));
  const adjustedBreakDk =
    level === 'dusuk'
      ? Math.min(20, Math.max(15, safeBaseBreak + 5))
      : Math.min(18, Math.max(12, safeBaseBreak + 4));

  let flexedBlockCount = 0;
  const nextBlocks = blocks.map((block) => {
    if (
      block.durum === 'bekliyor' &&
      toYmdLocal(new Date(block.baslangicZamani)) === todayKey
    ) {
      flexedBlockCount += 1;
      return {
        ...block,
        sureDk: Math.min(block.sureDk, adjustedSessionDk),
        molaDk: Math.max(block.molaDk, adjustedBreakDk),
      };
    }
    return block;
  });

  const prefix =
    level === 'dusuk' ? 'Düşük enerji / yetersiz uyku uyarlaması' : 'Hafif yorgunluk dengelemesi';
  const reasonSummary =
    flexedBlockCount > 0
      ? `${prefix} (${checkin.sleepHours} saat uyku · Enerji ${checkin.energyScore}/5): Bugünkü ${flexedBlockCount} bekleyen blok en fazla ${adjustedSessionDk} dk ve molalar ${adjustedBreakDk} dk olacak şekilde esnetildi.`
      : `${prefix} (${checkin.sleepHours} saat uyku · Enerji ${checkin.energyScore}/5): Yeni eklenecek bloklar için ${adjustedSessionDk} dk odak / ${adjustedBreakDk} dk mola önerilir.`;

  return {
    level,
    adjustedSessionDk,
    adjustedBreakDk,
    flexedBlockCount,
    reasonSummary,
    nextBlocks,
  };
}

// ---------------------------------------------------------------------------
// 5.3 Akıllı Sınav Koçluğu "Net Simülatörü" (What-If Analizi)
// ---------------------------------------------------------------------------

export interface SimulatorSubjectRow {
  dersAdi: string;
  baseNet: number;
  deltaNet: number;
  projectedNet: number;
  maxQuestions: number;
}

export interface WhatIfExamOutcome {
  examType: TrialExamType;
  baseTotalNet: number;
  projectedTotalNet: number;
  netDelta: number;
  baseScore: number;
  projectedScore: number;
  scoreDelta: number;
  baseRank: number;
  projectedRank: number;
  rankImprovement: number;
  maxTotalScore: number;
  subjects: SimulatorSubjectRow[];
}

const EXAM_SUBJECT_MAX_QUESTIONS: Record<TrialExamType, Record<string, number>> = {
  TYT: {
    Türkçe: 40,
    Matematik: 40,
    'Fen Bilimleri': 20,
    'Sosyal Bilimler': 20,
    Fizik: 7,
    Kimya: 7,
    Biyoloji: 6,
  },
  AYT: {
    Matematik: 40,
    Fizik: 14,
    Kimya: 13,
    Biyoloji: 13,
    Edebiyat: 24,
    Tarih: 10,
    Coğrafya: 6,
  },
  LGS: {
    Türkçe: 20,
    Matematik: 20,
    'Fen Bilimleri': 20,
    İnkılap: 10,
    'İnkılap Tarihi': 10,
    Din: 10,
    İngilizce: 10,
  },
  'Okul Denemesi': {
    Matematik: 25,
    Türkçe: 25,
    Fizik: 20,
    Kimya: 20,
  },
};

function getSubjectMaxQuestions(examType: TrialExamType, dersAdi: string): number {
  const table = EXAM_SUBJECT_MAX_QUESTIONS[examType];
  if (table[dersAdi]) return table[dersAdi];
  const normName = normalizeTr(dersAdi);
  for (const [key, cap] of Object.entries(table)) {
    if (normalizeTr(key) === normName || normName.includes(normalizeTr(key))) {
      return cap;
    }
  }
  return examType === 'LGS' ? 20 : 40;
}

function getSubjectWeight(examType: TrialExamType, dersAdi: string): number {
  const norm = normalizeTr(dersAdi);
  if (examType === 'TYT') {
    if (norm.includes('matematik') || norm.includes('turkce')) return 3.35;
    return 3.15;
  }
  if (examType === 'AYT') {
    if (norm.includes('matematik')) return 3.25;
    if (norm.includes('fizik') || norm.includes('kimya') || norm.includes('biyoloji')) return 3.1;
    return 3.0;
  }
  if (examType === 'LGS') {
    if (norm.includes('matematik') || norm.includes('fen') || norm.includes('turkce')) return 4.0;
    return 1.85;
  }
  return 1;
}

function estimateRankFromScore(examType: TrialExamType, score: number): number {
  if (examType === 'Okul Denemesi') {
    // 100 üzerinden okul içi sıralama yaklaşımı (300 öğrenci ölçeği)
    const clamped = Math.max(0, Math.min(100, score));
    return Math.max(1, Math.round(300 * Math.pow(1 - clamped / 105, 1.8)));
  }

  const cohortSize = examType === 'TYT' ? 2_800_000 : examType === 'AYT' ? 1_850_000 : 1_050_000;
  const minScore = examType === 'LGS' ? 190 : 100;
  const normalized = Math.max(0, Math.min(1, (score - minScore) / (500 - minScore)));
  // S-eğrisi benzeri deterministik sıralama projeksiyonu (yüksek puanlarda üstel iyileşme)
  const rank = Math.round(cohortSize * Math.pow(1 - normalized, 3.15));
  return Math.max(100, Math.min(cohortSize, rank));
}

export function computeWhatIfSliderBounds(
  baseNet: number,
  maxQuestions: number
): { minDelta: number; maxDelta: number; disabled: boolean } {
  const safeCap = Math.max(0, Number(maxQuestions) || 0);
  const safeBase = Math.max(0, Math.min(safeCap, Number(baseNet) || 0));
  const rawMinDelta = -Math.min(15, Math.floor(safeBase * 2) / 2);
  const minDelta = rawMinDelta === 0 ? 0 : rawMinDelta;
  const maxDelta = Math.max(0, Math.floor((safeCap - safeBase) * 2) / 2);
  return {
    minDelta,
    maxDelta,
    disabled: minDelta >= maxDelta,
  };
}

export function simulateWhatIfExamOutcome(params: {
  examType: TrialExamType;
  baseSubjectNets: Array<{ dersAdi: string; net: number }>;
  netDeltas: Record<string, number>;
}): WhatIfExamOutcome {
  const { examType, baseSubjectNets, netDeltas } = params;

  const subjects: SimulatorSubjectRow[] = baseSubjectNets.map((row) => {
    const cap = getSubjectMaxQuestions(examType, row.dersAdi);
    const baseNet = Math.max(0, Math.min(cap, Number(row.net) || 0));
    const requestedDelta = Number(netDeltas[row.dersAdi] ?? 0) || 0;
    const projectedNet =
      Math.round(Math.max(0, Math.min(cap, baseNet + requestedDelta)) * 100) / 100;
    const effectiveDelta = Math.round((projectedNet - baseNet) * 100) / 100;
    return {
      dersAdi: row.dersAdi,
      baseNet,
      deltaNet: effectiveDelta,
      projectedNet,
      maxQuestions: cap,
    };
  });

  const baseTotalNet =
    Math.round(subjects.reduce((acc, s) => acc + s.baseNet, 0) * 100) / 100;
  const projectedTotalNet =
    Math.round(subjects.reduce((acc, s) => acc + s.projectedNet, 0) * 100) / 100;
  const netDelta = Math.round((projectedTotalNet - baseTotalNet) * 100) / 100;

  let baseScore = 0;
  let projectedScore = 0;
  const maxTotalScore = examType === 'Okul Denemesi' ? 100 : 500;

  if (examType === 'Okul Denemesi') {
    const totalCap = Math.max(1, subjects.reduce((acc, s) => acc + s.maxQuestions, 0));
    baseScore = Math.round(((baseTotalNet / totalCap) * 100) * 10) / 10;
    projectedScore = Math.round(((projectedTotalNet / totalCap) * 100) * 10) / 10;
  } else {
    const floorScore = examType === 'LGS' ? 194 : 100;
    const baseWeighted = subjects.reduce(
      (acc, s) => acc + s.baseNet * getSubjectWeight(examType, s.dersAdi),
      0
    );
    const projWeighted = subjects.reduce(
      (acc, s) => acc + s.projectedNet * getSubjectWeight(examType, s.dersAdi),
      0
    );
    baseScore = Math.min(500, Math.round((floorScore + baseWeighted) * 100) / 100);
    projectedScore = Math.min(500, Math.round((floorScore + projWeighted) * 100) / 100);
  }

  const scoreDelta = Math.round((projectedScore - baseScore) * 100) / 100;
  const baseRank = estimateRankFromScore(examType, baseScore);
  const projectedRank = estimateRankFromScore(examType, projectedScore);
  const rankImprovement = Math.max(0, baseRank - projectedRank);

  return {
    examType,
    baseTotalNet,
    projectedTotalNet,
    netDelta,
    baseScore,
    projectedScore,
    scoreDelta,
    baseRank,
    projectedRank,
    rankImprovement,
    maxTotalScore,
    subjects,
  };
}

// ---------------------------------------------------------------------------
// 5.4 Pomodoro Odak Modunda "Sosyal Senkronizasyon" Rozetleri
// ---------------------------------------------------------------------------

export interface SocialSyncBadge {
  id: string;
  title: string;
  description: string;
  tone: 'sky' | 'emerald' | 'amber';
}

export interface ParticipantSyncStatus {
  userId: number;
  adSoyad: string;
  badgeText: string;
  liveActivityLabel: string;
  isActiveFocus: boolean;
}

export interface RoomSocialSyncState {
  elapsedFocusMinutes: number;
  remainingSeconds: number;
  isRoundCompleted: boolean;
  participants: ParticipantSyncStatus[];
  earnedBadges: SocialSyncBadge[];
}

export function computeRoomSocialSyncState(params: {
  timer: RoomTimerState;
  approvedMembers: FocusRoomMember[];
  currentUserId: number;
  messageCount: number;
  nowMs?: number;
}): RoomSocialSyncState {
  const { timer, approvedMembers, currentUserId, messageCount, nowMs = Date.now() } = params;
  const remainingSeconds = computeSyncedRoomRemainingSeconds(timer, nowMs);
  const totalPhaseSec =
    (timer.phase === 'odak' ? timer.focusMinutes : timer.breakMinutes) * 60;
  const elapsedSec = Math.max(0, totalPhaseSec - remainingSeconds);
  const elapsedMinutes = Math.max(1, Math.floor(elapsedSec / 60) + 1);
  const isRunning = timer.status === 'running';
  const isRoundCompleted = timer.phase === 'odak' && remainingSeconds === 0;

  const participants: ParticipantSyncStatus[] = approvedMembers.map((member, idx) => {
    const firstName = member.adSoyad.split(' ')[0] || member.adSoyad;
    if (isRoundCompleted) {
      return {
        userId: member.userId,
        adSoyad: member.adSoyad,
        badgeText: 'Tur Tamamlandı!',
        liveActivityLabel: `${firstName} ${timer.focusMinutes} dk ortak odak turunu bitirdi.`,
        isActiveFocus: true,
      };
    }
    if (timer.phase === 'mola') {
      return {
        userId: member.userId,
        adSoyad: member.adSoyad,
        badgeText: isRunning ? 'Ortak Molada' : 'Molaya Hazır',
        liveActivityLabel: isRunning
          ? `${firstName} ortak mola turunda dinleniyor.`
          : `${firstName} mola sayacını bekliyor.`,
        isActiveFocus: false,
      };
    }

    if (isRunning) {
      const peerMinute = Math.max(1, Math.min(timer.focusMinutes, elapsedMinutes + (idx % 2)));
      return {
        userId: member.userId,
        adSoyad: member.adSoyad,
        badgeText: `${peerMinute}. dk · Odakta`,
        liveActivityLabel: `${firstName} şu an ${peerMinute}. dakikada harika gidiyor!`,
        isActiveFocus: true,
      };
    }

    return {
      userId: member.userId,
      adSoyad: member.adSoyad,
      badgeText: member.userId === currentUserId ? 'Hazır (Sen)' : 'Senkron Hazır',
      liveActivityLabel: `${firstName} ortak Pomodoro turuna katılmaya hazır.`,
      isActiveFocus: false,
    };
  });

  const earnedBadges: SocialSyncBadge[] = [];
  if (approvedMembers.length >= 2) {
    earnedBadges.push({
      id: 'sync-team',
      title: 'Sanal Kütüphane Takımı',
      description: `${approvedMembers.length} öğrenci aynı odada senkronize çalışıyor.`,
      tone: 'sky',
    });
  }
  if (isRunning && timer.phase === 'odak') {
    earnedBadges.push({
      id: 'live-rhythm',
      title: 'Eşzamanlı Odak',
      description: `${elapsedMinutes}. dakikada ortak tempo korunuyor.`,
      tone: 'emerald',
    });
  }
  if (isRoundCompleted) {
    earnedBadges.push({
      id: 'round-finisher',
      title: 'Ortak Tur Şampiyonu',
      description: `${timer.focusMinutes} dakikalık odak turu tüm odayla tamamlandı!`,
      tone: 'amber',
    });
  }
  if (messageCount >= 2) {
    earnedBadges.push({
      id: 'peer-support',
      title: 'Soru & Paylaşım Rozeti',
      description: 'Oda sohbetiyle aktif yardımlaşma sağlandı.',
      tone: 'sky',
    });
  }

  return {
    elapsedFocusMinutes: elapsedMinutes,
    remainingSeconds,
    isRoundCompleted,
    participants,
    earnedBadges,
  };
}

// ---------------------------------------------------------------------------
// 5.5 Akıllı Bildirim ve Hatırlatıcı "Nudge" Sistemi
// ---------------------------------------------------------------------------

export interface NudgeCopyResult {
  title: string;
  body: string;
  tone: 'gentle_low_energy' | 'warm_start' | 'review_nudge';
}

export function buildEnergyAwareNudgeCopy(params: {
  block: Pick<StudyBlock, 'dersAdi' | 'baslangicZamani' | 'sureDk'>;
  wellnessCheckin?: Pick<DailyWellnessCheckin, 'sleepHours' | 'energyScore'> | null;
  minutesUntilStart?: number;
}): NudgeCopyResult {
  const { block, wellnessCheckin, minutesUntilStart = 15 } = params;
  const startDate = new Date(block.baslangicZamani);
  const hh = String(startDate.getHours()).padStart(2, '0');
  const mm = String(startDate.getMinutes()).padStart(2, '0');
  const clockStr = Number.isNaN(startDate.getTime()) ? '17:00' : `${hh}:${mm}`;
  const minsLabel = Math.max(1, Math.round(minutesUntilStart));

  const lowEnergy =
    wellnessCheckin &&
    (wellnessCheckin.energyScore <= 2 || wellnessCheckin.sleepHours < 6);

  if (lowEnergy) {
    return {
      tone: 'gentle_low_energy',
      title: `Nazik Başlangıç · ${block.dersAdi}`,
      body: `Bugün ${clockStr} ${block.dersAdi.toLocaleLowerCase('tr-TR')} oturumuna ${minsLabel} dk kaldı. Enerjin düşükken ilk 10 dakika sadece ısınma için başlıyoruz; gerisine akışta karar verirsin.`,
    };
  }

  return {
    tone: 'warm_start',
    title: `${block.dersAdi} Oturumu Yaklaşıyor`,
    body: `Bugün ${clockStr} ${block.dersAdi.toLocaleLowerCase('tr-TR')} oturumun seni bekliyor (${minsLabel} dk sonra) — ilk 10 dakika sadece ısınma için başlıyoruz!`,
  };
}
