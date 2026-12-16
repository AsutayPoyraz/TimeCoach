// src/utils/calendarAndEnergy.ts
// Madde 2: .ics Takvim Dışa Aktarımı ve Enerji-Saati Optimizasyonu.

import type {
  PeakEnergySlot,
  StudyBlock,
  SubjectPreference,
  WeeklyAvailability,
} from '../types/timecoach';

export interface EnergyWindowPreset {
  id: Exclude<PeakEnergySlot, 'ozel'>;
  label: string;
  shortLabel: string;
  startHour: number;
  endHour: number;
  description: string;
}

export const ENERGY_WINDOW_PRESETS: EnergyWindowPreset[] = [
  {
    id: 'sabah',
    label: 'Sabahçı (08:00 – 12:00)',
    shortLabel: 'Sabah (08–12)',
    startHour: 8,
    endHour: 12,
    description: 'Zihinsel berraklığın en yüksek olduğu sabah saatlerine ağır sayısal/analitik dersleri alır.',
  },
  {
    id: 'ogle',
    label: 'Öğlenci (12:00 – 16:00)',
    shortLabel: 'Öğle (12–16)',
    startHour: 12,
    endHour: 16,
    description: 'Öğleden sonra odak zirvesine yüksek öncelikli dersleri çakışmasız yerleştirir.',
  },
  {
    id: 'aksam',
    label: 'Akşamcı (17:00 – 21:00)',
    shortLabel: 'Akşam (17–21)',
    startHour: 17,
    endHour: 21,
    description: 'Okul sonrası en verimli akşam penceresine zorlu problem ve deneme bloklarını toplar.',
  },
];

export interface ResolvedEnergyWindow {
  presetId: PeakEnergySlot;
  startHour: number;
  endHour: number;
  label: string;
}

export function resolveEnergyWindow(
  availability?: WeeklyAvailability | null,
  overridePreset?: PeakEnergySlot
): ResolvedEnergyWindow {
  const presetId = overridePreset ?? availability?.peakEnergySlot ?? 'aksam';
  if (presetId === 'ozel') {
    const startHour = Math.max(6, Math.min(21, Math.round(availability?.peakStartHour ?? 17)));
    const endHour = Math.max(startHour + 2, Math.min(23, Math.round(availability?.peakEndHour ?? 21)));
    return {
      presetId: 'ozel',
      startHour,
      endHour,
      label: `Özel (${String(startHour).padStart(2, '0')}:00 – ${String(endHour).padStart(2, '0')}:00)`,
    };
  }
  const found =
    ENERGY_WINDOW_PRESETS.find((p) => p.id === presetId) ?? ENERGY_WINDOW_PRESETS[2];
  return {
    presetId: found.id,
    startHour: found.startHour,
    endHour: found.endHour,
    label: found.label,
  };
}

export type CognitiveLoadTier = 'yuksek_bilissel' | 'orta_bilissel' | 'hafif';

const HEAVY_SUBJECT_KEYWORDS = [
  'matematik',
  'geometri',
  'fizik',
  'kimya',
  'biyoloji',
  'fen',
  'analitik',
  'sayısal',
  'sayisal',
];

const MEDIUM_SUBJECT_KEYWORDS = [
  'türkçe',
  'turkce',
  'edebiyat',
  'paragraf',
  'tarih',
  'coğrafya',
  'cografya',
  'ingilizce',
  'ydt',
];

export function classifySubjectCognitiveLoad(
  dersAdi: string,
  oncelik?: SubjectPreference['oncelik']
): CognitiveLoadTier {
  const norm = dersAdi.trim().toLocaleLowerCase('tr-TR');
  if (oncelik === 'yuksek') return 'yuksek_bilissel';
  if (HEAVY_SUBJECT_KEYWORDS.some((kw) => norm.includes(kw))) {
    return 'yuksek_bilissel';
  }
  if (oncelik === 'orta' || MEDIUM_SUBJECT_KEYWORDS.some((kw) => norm.includes(kw))) {
    return 'orta_bilissel';
  }
  return 'hafif';
}

export function cognitiveTierScore(tier: CognitiveLoadTier): number {
  if (tier === 'yuksek_bilissel') return 3;
  if (tier === 'orta_bilissel') return 2;
  return 1;
}

export function isMinuteInEnergyWindow(
  minuteOfDay: number,
  startHour: number,
  endHour: number
): boolean {
  const startMin = startHour * 60;
  const endMin = endHour * 60;
  return minuteOfDay >= startMin && minuteOfDay < endMin;
}

function toDayKeyLocal(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export interface EnergyOptimizationChange {
  blockId: number;
  dersAdi: string;
  oldIso: string;
  newIso: string;
  reason: string;
}

export interface EnergyOptimizationPlan {
  window: ResolvedEnergyWindow;
  updates: EnergyOptimizationChange[];
  swappedCount: number;
  shiftedCount: number;
  summary: string;
}

function hasOverlap(
  candidateStartMs: number,
  candidateDurationMin: number,
  intervals: Array<{ blockId: number; startMs: number; endMs: number }>,
  ignoreIds: Set<number>,
  bufferMin = 5
): boolean {
  const candEndMs = candidateStartMs + (candidateDurationMin + bufferMin) * 60_000;
  for (const iv of intervals) {
    if (ignoreIds.has(iv.blockId)) continue;
    const ivEndBuffered = iv.endMs + bufferMin * 60_000;
    if (candidateStartMs < ivEndBuffered && candEndMs > iv.startMs) {
      return true;
    }
  }
  return false;
}

/**
 * Bekleyen çalışma bloklarını öğrencinin en dinç olduğu enerji penceresine göre
 * çakışma yaratmadan optimize eder:
 * 1) Aynı gün içinde enerji saati içindeki hafif dersi dışarıdaki yüksek bilişsel yüklü dersle yer değiştirir.
 * 2) Hâlâ dışarıda kalan ağır dersleri o günün enerji penceresindeki boş bir aralığa kaydırır.
 */
export function optimizeBlocksForEnergyWindow(params: {
  blocks: StudyBlock[];
  availability?: WeeklyAvailability | null;
  presetId?: PeakEnergySlot;
  now?: Date;
}): EnergyOptimizationPlan {
  const { blocks, availability, presetId, now = new Date() } = params;
  const windowSpec = resolveEnergyWindow(availability, presetId);
  const subjectPriorityMap = new Map<string, SubjectPreference['oncelik']>();
  for (const subj of availability?.dersler ?? []) {
    subjectPriorityMap.set(subj.dersAdi.trim().toLocaleLowerCase('tr-TR'), subj.oncelik);
  }

  const getTier = (dersAdi: string): CognitiveLoadTier => {
    const prio = subjectPriorityMap.get(dersAdi.trim().toLocaleLowerCase('tr-TR'));
    return classifySubjectCognitiveLoad(dersAdi, prio);
  };

  // Tüm blokları gün bazlı grupla (çakışma kontrolü tamamlanmış blokları da gözetmeli)
  const dayBuckets = new Map<string, StudyBlock[]>();
  for (const b of blocks) {
    const dt = new Date(b.baslangicZamani);
    if (Number.isNaN(dt.getTime())) continue;
    const key = toDayKeyLocal(dt);
    const list = dayBuckets.get(key) ?? [];
    list.push(b);
    dayBuckets.set(key, list);
  }

  const updates: EnergyOptimizationChange[] = [];
  let swappedCount = 0;
  let shiftedCount = 0;
  const minFutureMs = now.getTime() + 5 * 60_000;

  for (const [, dayBlocks] of dayBuckets.entries()) {
    const intervals = dayBlocks.map((b) => {
      const startMs = new Date(b.baslangicZamani).getTime();
      return {
        blockId: b.blockId,
        startMs,
        endMs: startMs + Math.max(15, b.sureDk) * 60_000,
        block: b,
      };
    });

    const pending = intervals
      .filter((iv) => iv.block.durum === 'bekliyor' && iv.startMs >= now.getTime() - 12 * 3_600_000)
      .sort((a, b) => a.startMs - b.startMs);

    if (pending.length === 0) continue;

    const usedForSwap = new Set<number>();

    const outsideHeavy = pending.filter((iv) => {
      const dt = new Date(iv.startMs);
      const mins = dt.getHours() * 60 + dt.getMinutes();
      return (
        getTier(iv.block.dersAdi) === 'yuksek_bilissel' &&
        !isMinuteInEnergyWindow(mins, windowSpec.startHour, windowSpec.endHour)
      );
    });

    const insideLighter = pending
      .filter((iv) => {
        const dt = new Date(iv.startMs);
        const mins = dt.getHours() * 60 + dt.getMinutes();
        return (
          getTier(iv.block.dersAdi) !== 'yuksek_bilissel' &&
          isMinuteInEnergyWindow(mins, windowSpec.startHour, windowSpec.endHour)
        );
      })
      .sort(
        (a, b) =>
          cognitiveTierScore(getTier(a.block.dersAdi)) -
          cognitiveTierScore(getTier(b.block.dersAdi))
      );

    // 1. Faz: Aynı gün içinde çakışmasız akıllı yer değiştirme (swap)
    for (const heavy of outsideHeavy) {
      if (usedForSwap.has(heavy.blockId)) continue;
      const partner = insideLighter.find((light) => {
        if (usedForSwap.has(light.blockId)) return false;
        if (light.startMs < minFutureMs || heavy.startMs < minFutureMs) return false;
        const ignore = new Set([heavy.blockId, light.blockId]);
        const heavyFitsAtLight = !hasOverlap(
          light.startMs,
          heavy.block.sureDk,
          intervals,
          ignore
        );
        const lightFitsAtHeavy = !hasOverlap(
          heavy.startMs,
          light.block.sureDk,
          intervals,
          ignore
        );
        return heavyFitsAtLight && lightFitsAtHeavy;
      });

      if (partner) {
        usedForSwap.add(heavy.blockId);
        usedForSwap.add(partner.blockId);

        const heavyOldIso = new Date(heavy.startMs).toISOString();
        const partnerOldIso = new Date(partner.startMs).toISOString();

        updates.push({
          blockId: heavy.blockId,
          dersAdi: heavy.block.dersAdi,
          oldIso: heavyOldIso,
          newIso: partnerOldIso,
          reason: `Enerji saati (${windowSpec.label}) içine alındı (${partner.block.dersAdi} ile yer değişti)`,
        });
        updates.push({
          blockId: partner.blockId,
          dersAdi: partner.block.dersAdi,
          oldIso: partnerOldIso,
          newIso: heavyOldIso,
          reason: `Enerji saati yoğun bilişsel ders (${heavy.block.dersAdi}) için açıldı`,
        });

        const tmpStart = heavy.startMs;
        heavy.startMs = partner.startMs;
        heavy.endMs = heavy.startMs + heavy.block.sureDk * 60_000;
        partner.startMs = tmpStart;
        partner.endMs = partner.startMs + partner.block.sureDk * 60_000;
        swappedCount += 1;
      }
    }

    // 2. Faz: Takas edilemeyen ağır dersler için o günün enerji penceresinde boş slot ara
    for (const heavy of outsideHeavy) {
      if (usedForSwap.has(heavy.blockId)) continue;
      const dayMidnight = new Date(heavy.startMs);
      dayMidnight.setHours(0, 0, 0, 0);

      let placedStartMs: number | null = null;
      for (
        let mins = windowSpec.startHour * 60;
        mins + heavy.block.sureDk <= windowSpec.endHour * 60;
        mins += 30
      ) {
        const candMs = dayMidnight.getTime() + mins * 60_000;
        if (candMs < minFutureMs) continue;
        const ignore = new Set([heavy.blockId]);
        if (!hasOverlap(candMs, heavy.block.sureDk, intervals, ignore)) {
          placedStartMs = candMs;
          break;
        }
      }

      if (placedStartMs !== null) {
        const oldIso = new Date(heavy.startMs).toISOString();
        const newIso = new Date(placedStartMs).toISOString();
        if (oldIso !== newIso) {
          usedForSwap.add(heavy.blockId);
          heavy.startMs = placedStartMs;
          heavy.endMs = placedStartMs + heavy.block.sureDk * 60_000;
          updates.push({
            blockId: heavy.blockId,
            dersAdi: heavy.block.dersAdi,
            oldIso,
            newIso,
            reason: `Enerji penceresindeki (${windowSpec.label}) boş slota taşındı`,
          });
          shiftedCount += 1;
        }
      }
    }
  }

  const summary =
    updates.length === 0
      ? `Bekleyen blokların zaten "${windowSpec.label}" enerji penceresiyle uyumlu.`
      : `${updates.length} blok güncellendi (${swappedCount} yer değişimi, ${shiftedCount} boş slot taşıması) → "${windowSpec.label}".`;

  return {
    window: windowSpec,
    updates,
    swappedCount,
    shiftedCount,
    summary,
  };
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function formatIcsUtcTimestamp(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

/**
 * RFC 5545 standartlarına tam uyumlu .ics iCalendar dosyası üretir.
 * Google Calendar, Apple Calendar ve Outlook ile doğrudan içe aktarılabilir.
 */
export function buildWeeklyScheduleIcs(params: {
  blocks: StudyBlock[];
  calendarName?: string;
  studentName?: string;
  now?: Date;
}): string {
  const {
    blocks,
    calendarName = 'TimeCoach AI Haftalık Çalışma Programı',
    studentName,
    now = new Date(),
  } = params;

  const exportable = [...blocks]
    .filter((b) => {
      if (b.durum === 'atlandi') return false;
      const ms = new Date(b.baslangicZamani).getTime();
      return Number.isFinite(ms);
    })
    .sort(
      (a, b) =>
        new Date(a.baslangicZamani).getTime() - new Date(b.baslangicZamani).getTime()
    );

  const dtStamp = formatIcsUtcTimestamp(now);
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TimeCoach AI//Haftalik Calisma Programi//TR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(studentName ? `${studentName} · ${calendarName}` : calendarName)}`,
  ];

  for (const blk of exportable) {
    const startDt = new Date(blk.baslangicZamani);
    const durationMin = Math.max(15, Math.round(blk.sureDk || 50));
    const endDt = new Date(startDt.getTime() + durationMin * 60_000);
    const summary = `${blk.dersAdi} (${durationMin} dk)`;
    const descriptionParts = [
      blk.konuNotu?.trim() || 'Planlı çalışma bloğu',
      `Mola hedefi: ${blk.molaDk || 10} dk`,
      `Durum: ${blk.durum === 'tamamlandi' ? 'Tamamlandı' : 'Planlı'}`,
    ];

    lines.push(
      'BEGIN:VEVENT',
      `UID:timecoach-block-${blk.blockId}@timecoach.app`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART:${formatIcsUtcTimestamp(startDt)}`,
      `DTEND:${formatIcsUtcTimestamp(endDt)}`,
      `SUMMARY:${escapeIcsText(summary)}`,
      `DESCRIPTION:${escapeIcsText(descriptionParts.join(' | '))}`,
      'STATUS:CONFIRMED',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcsText(`${blk.dersAdi} çalışma bloğun 15 dakika içinde başlıyor.`)}`,
      'TRIGGER:-PT15M',
      'END:VALARM',
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR', '');
  return lines.join('\r\n');
}
