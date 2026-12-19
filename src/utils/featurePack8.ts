// src/utils/featurePack8.ts
// Yeni 8 özellik paketi için saf, bağımlılıksız hesaplama ve ayrıştırma yardımcıları:
// 1) Tekrar Karalama Alanı (Mistake Scratchpad) sırası
// 2) Turlama Tekniği & İnatçı Soru Maliyeti Analizi
// 3) 2 Dakikalık Sınav Kaygısı Freni (4-7-8 Nefes Kadansı)
// 4) Çalışma Verimi Karşılaştırması (Net / Saat)
// 5) Sınıfın En Çok Takıldığı Konular (İsimsiz Ders Gündemi)
// 6) Günlük Sınıf Ödev Kotası Uyarıcısı
// 7) Okul Sınav Takvimi (.ics) İçe Aktarma Ayrıştırıcısı
// 8) Veri Temizliği (Mükerrer Kayıt Bulucu) & Yedek Tazelik Kontrolü

import type {
  ClassAssignment,
  FocusSession,
  MistakeCard,
  StudyBlock,
  TrialExamRecord,
} from '../types/timecoach.ts';
import { isMistakeReviewDue, toYmdLocal } from './academicFeatures.ts';

// ===========================================================================
// 1) Tekrar Karalama Alanı Sıralaması
// ===========================================================================

export function selectScratchpadQueue(cards: MistakeCard[]): MistakeCard[] {
  return [...cards].sort((a, b) => {
    const aDue = isMistakeReviewDue(a) ? 0 : 1;
    const bDue = isMistakeReviewDue(b) ? 0 : 1;
    if (aDue !== bDue) return aDue - bDue;
    if (a.stage !== b.stage) return a.stage - b.stage;
    return a.nextReviewDate.localeCompare(b.nextReviewDate);
  });
}

// ===========================================================================
// 2) Turlama Tekniği & İnatçı Soru Maliyeti Analizi
// ===========================================================================

export interface TouringSimulationInput {
  exams: TrialExamRecord[];
  stubbornCount: number; // 1..12
  extraMinPerStubborn: number; // 1..6
  recoveryRatePct: number; // 30..100
  examType?: 'TYT' | 'AYT' | 'LGS';
}

export interface TouringSimulationResult {
  wastedMinutes: number;
  reachableEasyQuestions: number;
  estimatedBonusCorrect: number;
  estimatedBonusNet: number;
  baselineNet: number;
  projectedNet: number;
  perSubjectLimits: Array<{ dersAdi: string; maxSecPerQuestion: number; tip: string }>;
}

export function computeTouringStrategySimulation(
  input: TouringSimulationInput
): TouringSimulationResult {
  const stubborn = Math.max(1, Math.min(12, Math.round(input.stubbornCount || 4)));
  const extraMin = Math.max(0.5, Math.min(8, Number(input.extraMinPerStubborn) || 2.5));
  const recoveryPct = Math.max(20, Math.min(100, Math.round(input.recoveryRatePct || 70)));

  const wastedMinutes = Number((stubborn * extraMin).toFixed(1));
  const reachableEasyQuestions = Math.max(1, Math.floor(wastedMinutes / 1.15));
  const estimatedBonusCorrect = Number(
    ((reachableEasyQuestions * recoveryPct) / 100).toFixed(1)
  );
  // Turlama ile sonradan dönülen kolay sorular + acele yanlışın (0.25) önlenmesi
  const penaltyFactor = input.examType === 'LGS' ? 0.33 : 0.25;
  const savedPenalty = Number((estimatedBonusCorrect * 0.35 * penaltyFactor).toFixed(2));
  const estimatedBonusNet = Number((estimatedBonusCorrect + savedPenalty).toFixed(1));

  const sortedExams = [...input.exams].sort((a, b) => b.tarih.localeCompare(a.tarih));
  const latest = input.examType
    ? sortedExams.find((ex) => ex.sinavTipi.toUpperCase() === input.examType)
    : sortedExams[0];
  const baselineNet = latest
    ? Number(latest.toplamNet.toFixed(1))
    : input.examType === 'LGS'
      ? 62
      : input.examType === 'AYT'
        ? 45
        : 68;
  const projectedNet = Number((baselineNet + estimatedBonusNet).toFixed(1));

  const perSubjectLimits =
    input.examType === 'LGS'
      ? [
          { dersAdi: 'Türkçe', maxSecPerQuestion: 85, tip: 'Uzun paragrafta 2. okumada turlama işareti koy.' },
          { dersAdi: 'Matematik', maxSecPerQuestion: 115, tip: 'Denklem kurulamıyorsa 110 sn sonunda geç.' },
          { dersAdi: 'Fen Bilimleri', maxSecPerQuestion: 80, tip: 'Deney düzeneği sorusunda takılınca işaretle.' },
        ]
      : input.examType === 'AYT'
        ? [
            { dersAdi: 'AYT Matematik', maxSecPerQuestion: 135, tip: 'İspat veya işlem uzarsa işaretleyip 2. tura bırak.' },
            { dersAdi: 'AYT Fizik', maxSecPerQuestion: 105, tip: 'Öncüllü yorum sorusunda takılınca turlamaya geç.' },
            { dersAdi: 'AYT Kimya & Biyoloji', maxSecPerQuestion: 85, tip: 'Bilgi sorularını hızlı geçip hesaplamaya süre ayır.' },
            { dersAdi: 'AYT Edebiyat & Sosyal', maxSecPerQuestion: 75, tip: 'Emin olamadığın şıkta takılma, turlama işareti koy.' },
          ]
        : [
            { dersAdi: 'Türkçe', maxSecPerQuestion: 70, tip: 'İki şık arasında 20 sn kalınca işaretle ve geç.' },
            { dersAdi: 'Matematik', maxSecPerQuestion: 95, tip: 'İlk 60 sn yöntem çıkmazsa turlamaya bırak.' },
            { dersAdi: 'Fen Bilimleri', maxSecPerQuestion: 65, tip: 'Hesaplamalı soruyu sona, bilgi sorularını öne al.' },
            { dersAdi: 'Sosyal Bilimler', maxSecPerQuestion: 55, tip: 'Harita/yorum sorusunda zaman kaybetme.' },
          ];

  return {
    wastedMinutes,
    reachableEasyQuestions,
    estimatedBonusCorrect,
    estimatedBonusNet,
    baselineNet,
    projectedNet,
    perSubjectLimits,
  };
}

// ===========================================================================
// 3) 2 Dakikalık Sınav Kaygısı Freni (4-7-8 Nefes Kadansı)
// ===========================================================================

export const ANXIETY_GROUNDING_STEPS = [
  'Omuzlarını aşağı bırak ve çeneni gevşet; şu an sadece bu ana odaklan.',
  'Sınavın tümünü değil, yalnızca önündeki tek bir soru veya konuyu düşün.',
  'Nefes tamamlandığında 10 dakikalık küçük bir başlangıç bloğuyla ritme dön.',
] as const;

export interface BreathingPhaseState {
  cycleNumber: number;
  totalCycles: number;
  phase: 'inhale' | 'hold' | 'exhale';
  phaseLabel: string;
  phaseHint: string;
  phaseRemainingSec: number;
  phaseProgressPct: number;
  totalRemainingSec: number;
  isFinished: boolean;
}

export function resolveBreathingPhaseAtElapsed(
  elapsedSec: number,
  totalSec = 114
): BreathingPhaseState {
  const safeTotal = Math.max(19, Math.round(totalSec));
  const clamped = Math.max(0, Math.min(safeTotal, Math.floor(elapsedSec)));
  const totalCycles = Math.max(1, Math.round(safeTotal / 19));
  const isFinished = clamped >= safeTotal;
  const effectiveElapsed = isFinished ? safeTotal - 1 : clamped;
  const cycleIndex = Math.min(totalCycles - 1, Math.floor(effectiveElapsed / 19));
  const inCycle = effectiveElapsed % 19;

  let phase: BreathingPhaseState['phase'] = 'inhale';
  let phaseLabel = 'Burnundan Nefes Al';
  let phaseHint = '4 saniye boyunca karnını doldurarak sakinçe çek.';
  let phaseElapsed = inCycle;
  let phaseDuration = 4;

  if (inCycle >= 4 && inCycle < 11) {
    phase = 'hold';
    phaseLabel = 'Nefesini Tut';
    phaseHint = '7 saniye kalp ritminin yavaşladığını hisset.';
    phaseElapsed = inCycle - 4;
    phaseDuration = 7;
  } else if (inCycle >= 11) {
    phase = 'exhale';
    phaseLabel = 'Ağzından Yavaşça Ver';
    phaseHint = '8 saniye boyunca tüm gerginliği dışarı bırak.';
    phaseElapsed = inCycle - 11;
    phaseDuration = 8;
  }

  return {
    cycleNumber: cycleIndex + 1,
    totalCycles,
    phase,
    phaseLabel: isFinished ? 'Zihin Sıfırlama Tamamlandı' : phaseLabel,
    phaseHint: isFinished
      ? 'Nabzın dengelendi. İstersen hemen 10 dakikalık sakin bir odak başlat.'
      : phaseHint,
    phaseRemainingSec: isFinished ? 0 : Math.max(1, phaseDuration - phaseElapsed),
    phaseProgressPct: isFinished
      ? 100
      : Math.min(100, Math.round(((phaseElapsed + 1) / phaseDuration) * 100)),
    totalRemainingSec: Math.max(0, safeTotal - clamped),
    isFinished,
  };
}

// ===========================================================================
// 4) Çalışma Verimi Karşılaştırması (Net / Saat)
// ===========================================================================

export interface SubjectEfficiencyRow {
  dersAdi: string;
  focusedHours: number;
  latestNet: number | null;
  netDelta: number | null;
  netPerHour: number | null;
  verdict: 'yuksek_verim' | 'dengeli' | 'gozden_gecir' | 'veri_bekleniyor';
  recommendation: string;
}

export function computeStudyEfficiencyBySubject(input: {
  blocks: StudyBlock[];
  sessions: FocusSession[];
  exams: TrialExamRecord[];
}): SubjectEfficiencyRow[] {
  const minutesBySubject = new Map<string, number>();
  const blockSubjectMap = new Map<number, string>();

  for (const b of input.blocks) {
    blockSubjectMap.set(b.blockId, b.dersAdi);
    if (b.durum === 'tamamlandi' || b.durum === 'kurtarildi') {
      const cur = minutesBySubject.get(b.dersAdi) ?? 0;
      minutesBySubject.set(b.dersAdi, cur + Math.max(0, b.sureDk));
    }
  }

  // Gerçek odak oturumu varsa blok süresinden daha hassas dakika toplamı oluştur
  const sessionMinutesBySubject = new Map<string, number>();
  for (const s of input.sessions) {
    const subj = blockSubjectMap.get(s.blockId);
    if (!subj) continue;
    sessionMinutesBySubject.set(
      subj,
      (sessionMinutesBySubject.get(subj) ?? 0) + Math.max(0, s.gerceklesenSure)
    );
  }
  for (const [subj, mins] of sessionMinutesBySubject.entries()) {
    if (mins > (minutesBySubject.get(subj) ?? 0)) {
      minutesBySubject.set(subj, mins);
    }
  }

  // Sınavları tarihe göre sırala (eskiden yeniye)
  const orderedExams = [...input.exams].sort((a, b) => a.tarih.localeCompare(b.tarih));
  const examSeriesBySubject = new Map<string, number[]>();
  for (const ex of orderedExams) {
    for (const d of ex.dersSonuclari ?? []) {
      const list = examSeriesBySubject.get(d.dersAdi) ?? [];
      list.push(d.net);
      examSeriesBySubject.set(d.dersAdi, list);
    }
  }

  const allSubjects = new Set<string>([
    ...minutesBySubject.keys(),
    ...examSeriesBySubject.keys(),
  ]);

  const rows: SubjectEfficiencyRow[] = [];
  for (const dersAdi of allSubjects) {
    const mins = minutesBySubject.get(dersAdi) ?? 0;
    const focusedHours = Number((mins / 60).toFixed(1));
    const series = examSeriesBySubject.get(dersAdi) ?? [];
    const latestNet = series.length > 0 ? Number(series[series.length - 1].toFixed(1)) : null;
    const baselineNet = series.length >= 2 ? series[0] : null;
    const netDelta =
      latestNet !== null && baselineNet !== null
        ? Number((latestNet - baselineNet).toFixed(1))
        : null;

    let netPerHour: number | null = null;
    if (focusedHours >= 0.5 && netDelta !== null) {
      netPerHour = Number((netDelta / focusedHours).toFixed(2));
    } else if (focusedHours >= 0.5 && latestNet !== null) {
      netPerHour = Number((latestNet / focusedHours).toFixed(2));
    }

    let verdict: SubjectEfficiencyRow['verdict'] = 'veri_bekleniyor';
    let recommendation = 'Sağlıklı verim hesabı için en az 2 deneme ve tamamlanan blok birikmeli.';

    if (netDelta !== null && focusedHours >= 1) {
      if (netDelta >= 2 && (netPerHour ?? 0) >= 0.5) {
        verdict = 'yuksek_verim';
        recommendation = `Çalışma yöntemin karşılık veriyor (+${netDelta} net); aynı tempoyu koru.`;
      } else if (netDelta <= 0 && focusedHours >= 2) {
        verdict = 'gozden_gecir';
        recommendation = `${focusedHours} saat emeğe rağmen net artışı durağan; konu yerine yanlış analizi ve aktif test oranını artır.`;
      } else {
        verdict = 'dengeli';
        recommendation = 'İstikrarlı gidiş var; haftada 1 ekstra soru çözüm bloğu ivmeyi hızlandırır.';
      }
    } else if (focusedHours >= 0.5 && latestNet !== null) {
      verdict = 'dengeli';
      recommendation = `Son denemede ${latestNet} net; bir sonraki denemede artış trendi netleşecek.`;
    }

    rows.push({
      dersAdi,
      focusedHours,
      latestNet,
      netDelta,
      netPerHour,
      verdict,
      recommendation,
    });
  }

  const orderWeight: Record<SubjectEfficiencyRow['verdict'], number> = {
    gozden_gecir: 0,
    yuksek_verim: 1,
    dengeli: 2,
    veri_bekleniyor: 3,
  };

  return rows.sort((a, b) => {
    const wa = orderWeight[a.verdict];
    const wb = orderWeight[b.verdict];
    if (wa !== wb) return wa - wb;
    return b.focusedHours - a.focusedHours;
  });
}

// ===========================================================================
// 5) Sınıfın En Çok Takıldığı Konular (İsimsiz Ders Gündemi)
// ===========================================================================

export interface CommonTrapInputCard {
  dersAdi: string;
  konu: string;
  stage?: number;
}

export interface CommonTrapTopicItem {
  key: string;
  dersAdi: string;
  konu: string;
  count: number;
  unsolvedCount: number;
  suggestedAgendaMinutes: number;
  teachingTip: string;
}

export function aggregateClassCommonTraps(
  cards: CommonTrapInputCard[],
  limit = 6
): CommonTrapTopicItem[] {
  const bucket = new Map<
    string,
    { dersAdi: string; konu: string; count: number; unsolvedCount: number }
  >();

  for (const card of cards) {
    const ders = String(card.dersAdi ?? '').trim();
    const konu = String(card.konu ?? '').trim();
    if (!ders || !konu) continue;
    const key = `${ders.toLocaleLowerCase('tr-TR')}::${konu.toLocaleLowerCase('tr-TR')}`;
    const existing = bucket.get(key) ?? {
      dersAdi: ders,
      konu,
      count: 0,
      unsolvedCount: 0,
    };
    existing.count += 1;
    if ((card.stage ?? 0) < 3) {
      existing.unsolvedCount += 1;
    }
    bucket.set(key, existing);
  }

  return Array.from(bucket.entries())
    .map(([key, item]) => {
      const mins = item.count >= 4 ? 20 : item.count >= 2 ? 15 : 10;
      const teachingTip =
        item.unsolvedCount >= 2
          ? `Derste ilk ${mins} dk tahtada 2 örnek + 1 tuzak soru çözümü önerilir.`
          : `Kısa kavram hatırlatması ve 1 pekiştirme ödevi yeterli görünür.`;
      return {
        key,
        dersAdi: item.dersAdi,
        konu: item.konu,
        count: item.count,
        unsolvedCount: item.unsolvedCount,
        suggestedAgendaMinutes: mins,
        teachingTip,
      };
    })
    .sort((a, b) => b.count - a.count || b.unsolvedCount - a.unsolvedCount)
    .slice(0, Math.max(1, limit));
}

// ===========================================================================
// 6) Günlük Sınıf Ödev Kotası Uyarıcısı
// ===========================================================================

export function estimateAssignmentDurationMin(baslik: string, aciklama?: string | null): number {
  const text = `${baslik} ${aciklama ?? ''}`;
  const minMatch = /(\d+)\s*(?:dk|dakika)/i.exec(text);
  if (minMatch) {
    return Math.max(10, Math.min(180, Number(minMatch[1])));
  }
  const qMatch = /(\d+)\s*soru/i.exec(text);
  if (qMatch) {
    return Math.max(15, Math.min(150, Math.round(Number(qMatch[1]) * 1.5)));
  }
  if (/deneme/i.test(text)) return 60;
  return 35;
}

export interface DailyQuotaBucket {
  dateYmd: string;
  totalMinutes: number;
  status: 'dengeli' | 'yogun' | 'asiri';
  assignments: Array<{
    odevId: number;
    baslik: string;
    aciklama?: string | null;
    estimatedMin: number;
    sonTarih: string;
  }>;
  suggestedShiftDate: string | null;
}

export function computeDailyHomeworkQuota(
  assignments: Array<
    Pick<ClassAssignment, 'odevId' | 'baslik'> & {
      aciklama?: string | null;
      sonTarih?: string | null;
    }
  >,
  dailyQuotaLimitMin = 90
): DailyQuotaBucket[] {
  const byDate = new Map<string, DailyQuotaBucket['assignments']>();

  for (const odev of assignments) {
    if (!odev.sonTarih) continue;
    const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(odev.sonTarih).trim());
    if (!m) continue;
    const ymd = m[1];
    const list = byDate.get(ymd) ?? [];
    list.push({
      odevId: odev.odevId,
      baslik: odev.baslik,
      aciklama: odev.aciklama ?? null,
      estimatedMin: estimateAssignmentDurationMin(odev.baslik, odev.aciklama),
      sonTarih: odev.sonTarih,
    });
    byDate.set(ymd, list);
  }

  const dates = Array.from(byDate.keys()).sort();
  const limit = Math.max(45, Math.min(180, dailyQuotaLimitMin));

  return dates.map((ymd) => {
    const items = byDate.get(ymd) ?? [];
    const totalMinutes = items.reduce((sum, i) => sum + i.estimatedMin, 0);
    const status: DailyQuotaBucket['status'] =
      totalMinutes > limit ? 'asiri' : totalMinutes >= Math.round(limit * 0.75) ? 'yogun' : 'dengeli';

    let suggestedShiftDate: string | null = null;
    if (status === 'asiri') {
      // +1 .. +4 gün içinde kota altında ilk günü bul
      const base = new Date(`${ymd}T12:00:00`);
      for (let d = 1; d <= 4; d += 1) {
        const probe = new Date(base);
        probe.setDate(probe.getDate() + d);
        const candYmd = toYmdLocal(probe);
        const candLoad = (byDate.get(candYmd) ?? []).reduce((s, i) => s + i.estimatedMin, 0);
        if (candLoad + 35 <= limit) {
          suggestedShiftDate = candYmd;
          break;
        }
      }
      if (!suggestedShiftDate) {
        const nextDay = new Date(base);
        nextDay.setDate(nextDay.getDate() + 1);
        suggestedShiftDate = toYmdLocal(nextDay);
      }
    }

    return {
      dateYmd: ymd,
      totalMinutes,
      status,
      assignments: items,
      suggestedShiftDate,
    };
  });
}

// ===========================================================================
// 7) Okul Sınav Takvimi (.ics) İçe Aktarma Ayrıştırıcısı
// ===========================================================================

export interface ParsedIcsEvent {
  id: string;
  title: string;
  dersAdi: string;
  dateYmd: string;
  startIso: string;
  durationMin: number;
  isExam: boolean;
  notes: string;
}

function unescapeIcsText(raw: string): string {
  return String(raw ?? '')
    .replace(/\\n/gi, ' ')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

function parseIcsDateValue(rawVal: string): { date: Date; allDay: boolean } | null {
  const clean = rawVal.trim();
  const full = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z?)$/i.exec(clean);
  if (full) {
    const [, y, mo, d, h, mi, s = '0', z] = full;
    const dt = z
      ? new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s)))
      : new Date(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s));
    return Number.isNaN(dt.getTime()) ? null : { date: dt, allDay: false };
  }
  const dayOnly = /^(\d{4})(\d{2})(\d{2})$/.exec(clean);
  if (dayOnly) {
    const dt = new Date(
      Number(dayOnly[1]),
      Number(dayOnly[2]) - 1,
      Number(dayOnly[3]),
      9,
      0,
      0
    );
    return Number.isNaN(dt.getTime()) ? null : { date: dt, allDay: true };
  }
  return null;
}

export function inferSubjectFromIcsTitle(title: string): string {
  const t = title.toLocaleLowerCase('tr-TR');
  if (/mat|geometri|türev|integral|problem/.test(t)) return 'Matematik';
  if (/fizik/.test(t)) return 'Fizik';
  if (/kimya/.test(t)) return 'Kimya';
  if (/biyoloji/.test(t)) return 'Biyoloji';
  if (/türkçe|edebiyat|paragraf/.test(t)) return 'Türkçe';
  if (/tarih|inkılap/.test(t)) return 'Tarih';
  if (/coğrafya/.test(t)) return 'Coğrafya';
  if (/ingilizce|english/.test(t)) return 'İngilizce';
  if (/fen/.test(t)) return 'Fen Bilimleri';
  if (/sosyal|din|felsefe/.test(t)) return 'Sosyal Bilimler';
  return 'Genel';
}

export function parseIcsEvents(icsText: string): ParsedIcsEvent[] {
  if (!icsText || typeof icsText !== 'string') return [];
  // RFC 5545 line unfolding
  const unfolded = icsText.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
  const lines = unfolded.split(/\r?\n/);

  const events: ParsedIcsEvent[] = [];
  const seenIds = new Set<string>();
  let current: Record<string, string> | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.toUpperCase() === 'BEGIN:VEVENT') {
      current = {};
      continue;
    }
    if (line.toUpperCase() === 'END:VEVENT') {
      if (current && current.SUMMARY && current.DTSTART) {
        const startParsed = parseIcsDateValue(current.DTSTART);
        if (startParsed) {
          const endParsed = current.DTEND ? parseIcsDateValue(current.DTEND) : null;
          let durationMin = 45;
          if (endParsed && !startParsed.allDay && !endParsed.allDay) {
            const diffMin = Math.round(
              (endParsed.date.getTime() - startParsed.date.getTime()) / 60_000
            );
            if (diffMin >= 15 && diffMin <= 240) durationMin = diffMin;
          }
          const title = unescapeIcsText(current.SUMMARY).slice(0, 100);
          const notes = unescapeIcsText(current.DESCRIPTION ?? '').slice(0, 160);
          const isExam = /sınav|yazılı|deneme|tyt|ayt|lgs|quiz|vize|telafi/i.test(
            `${title} ${notes}`
          );
          const baseId =
            unescapeIcsText(current.UID ?? '') ||
            `ics-${events.length}-${toYmdLocal(startParsed.date)}`;
          const uniqueId = seenIds.has(baseId) ? `${baseId}-${events.length}` : baseId;
          seenIds.add(uniqueId);
          events.push({
            id: uniqueId,
            title,
            dersAdi: inferSubjectFromIcsTitle(title),
            dateYmd: toYmdLocal(startParsed.date),
            startIso: startParsed.date.toISOString(),
            durationMin,
            isExam,
            notes,
          });
        }
      }
      current = null;
      continue;
    }
    if (!current) continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx <= 0) continue;
    const keyPart = line.slice(0, colonIdx).split(';')[0].trim().toUpperCase();
    const valPart = line.slice(colonIdx + 1);
    current[keyPart] = valPart;
  }

  return events.slice(0, 60);
}

// ===========================================================================
// 8) Veri Temizliği (Mükerrer Kayıtlar) & Yedek Tazelik Kontrolü
// ===========================================================================

export function findDuplicateExams(exams: TrialExamRecord[]): TrialExamRecord[] {
  const seen = new Set<string>();
  const duplicates: TrialExamRecord[] = [];
  for (const ex of exams) {
    const key = `${ex.sinavTipi}::${ex.sinavAdi.trim().toLocaleLowerCase('tr-TR')}::${ex.tarih.trim()}`;
    if (seen.has(key)) {
      duplicates.push(ex);
    } else {
      seen.add(key);
    }
  }
  return duplicates;
}

export function findDuplicateBlocks(blocks: StudyBlock[]): StudyBlock[] {
  // Tamamlanan/kurtarılan blokları öncelikli koru
  const sorted = [...blocks].sort((a, b) => {
    const aDone = a.durum === 'tamamlandi' || a.durum === 'kurtarildi' ? 0 : 1;
    const bDone = b.durum === 'tamamlandi' || b.durum === 'kurtarildi' ? 0 : 1;
    if (aDone !== bDone) return aDone - bDone;
    return a.blockId - b.blockId;
  });

  const seen = new Set<string>();
  const duplicates: StudyBlock[] = [];
  for (const blk of sorted) {
    const dt = new Date(blk.baslangicZamani);
    const stampKey = Number.isNaN(dt.getTime())
      ? blk.baslangicZamani
      : `${toYmdLocal(dt)}T${String(dt.getHours()).padStart(2, '0')}:${String(
          dt.getMinutes()
        ).padStart(2, '0')}`;
    const key = `${blk.dersAdi.trim().toLocaleLowerCase('tr-TR')}::${stampKey}::${blk.sureDk}`;
    if (seen.has(key)) {
      duplicates.push(blk);
    } else {
      seen.add(key);
    }
  }
  return duplicates;
}

export interface BackupFreshnessInfo {
  daysSinceBackup: number | null;
  status: 'guncel' | 'yaklasiyor' | 'gecikmis' | 'yok';
  label: string;
}

export function computeBackupFreshness(
  lastBackupIso: string | null | undefined,
  now: Date = new Date()
): BackupFreshnessInfo {
  if (!lastBackupIso) {
    return {
      daysSinceBackup: null,
      status: 'yok',
      label: 'Bu cihazda henüz JSON yedeği alınmadı.',
    };
  }
  const dt = new Date(lastBackupIso);
  if (Number.isNaN(dt.getTime())) {
    return {
      daysSinceBackup: null,
      status: 'yok',
      label: 'Bu cihazda henüz geçerli yedek kaydı yok.',
    };
  }
  const diffDays = Math.max(0, Math.floor((now.getTime() - dt.getTime()) / 86_400_000));
  if (diffDays === 0) {
    return {
      daysSinceBackup: 0,
      status: 'guncel',
      label: 'Son yedek bugün alındı — verilerin güvende.',
    };
  }
  if (diffDays <= 14) {
    return {
      daysSinceBackup: diffDays,
      status: 'guncel',
      label: `Son yedek ${diffDays} gün önce alındı.`,
    };
  }
  if (diffDays <= 29) {
    return {
      daysSinceBackup: diffDays,
      status: 'yaklasiyor',
      label: `Son yedeğin üzerinden ${diffDays} gün geçti; yeni yedek alman önerilir.`,
    };
  }
  return {
    daysSinceBackup: diffDays,
    status: 'gecikmis',
    label: `Son yedek ${diffDays} gün önceydi — aylık yedeğini yenileme zamanı.`,
  };
}
