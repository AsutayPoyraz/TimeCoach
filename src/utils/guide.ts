// src/utils/guide.ts
// AŞAMA 6 (Güncelleme): "AI Rehber" doğal dil takvim düzenleme motoru ve veli özet hesaplayıcısı.

import type {
  FocusSession,
  ScheduleOperation,
  StudyBlock,
} from '../types/timecoach';
import { getMondayBasedDayIndex } from './planner.ts';

/**
 * Doğal dil komutunun AI tarafından dönüştürüldüğü ScheduleOperation[] listesini
 * mevcut çalışma bloklarına güvenli ve deterministik şekilde uygular.
 */
export function applyScheduleOperations(
  blocks: StudyBlock[],
  operations: ScheduleOperation[],
  referenceDate: Date = new Date()
): {
  updatedBlocks: StudyBlock[];
  createdDrafts: Array<Omit<StudyBlock, 'blockId' | 'userId'>>;
  modifiedBlockIds: number[];
  deletedBlockIds: number[];
  summary: string;
} {
  let working = blocks.map((b) => ({ ...b }));
  const modifiedSet = new Set<number>();
  const deletedSet = new Set<number>();
  const createdDrafts: Array<Omit<StudyBlock, 'blockId' | 'userId'>> = [];
  const summaryParts: string[] = [];

  for (const op of operations) {
    if (op.type === 'lighten_day') {
      const targetDay = Math.max(0, Math.min(6, op.dayIndex));
      const targetDur = Math.max(20, Math.min(45, op.targetDurationDk ?? 30));
      const maxBlocks = Math.max(1, op.maxBlocks ?? 2);

      const dayPending = working
        .filter(
          (b) =>
            b.durum === 'bekliyor' &&
            getMondayBasedDayIndex(new Date(b.baslangicZamani)) === targetDay
        )
        .sort(
          (a, b) =>
            new Date(a.baslangicZamani).getTime() - new Date(b.baslangicZamani).getTime()
        );

      // Fazla blokları çıkar, kalanların süresini hafiflet
      const keep = dayPending.slice(0, maxBlocks);
      const drop = dayPending.slice(maxBlocks);

      for (const b of drop) {
        deletedSet.add(b.blockId);
      }
      working = working.filter((b) => !deletedSet.has(b.blockId));

      for (const b of keep) {
        b.sureDk = Math.min(b.sureDk, targetDur);
        b.konuNotu = b.konuNotu ? `${b.konuNotu} (hafifletildi)` : 'Hafifletilmiş oturum';
        modifiedSet.add(b.blockId);
      }

      if (dayPending.length > 0) {
        summaryParts.push(
          `${dayPending.length} bloktan ${keep.length} tanesi ${targetDur} dk olacak şekilde hafifletildi`
        );
      }
    } else if (op.type === 'move_subject_time') {
      const subjectLower = op.dersAdi.trim().toLowerCase();
      const targetHour = Math.max(6, Math.min(22, Math.round(op.hour)));
      const targetMinute = Math.max(0, Math.min(59, Math.round(op.minute ?? 0)));
      let movedCount = 0;

      // Aynı günde birden fazla aynı ders varsa çakışmayı önlemek için gün başına offset tut
      const perDayOffset = new Map<string, number>();

      for (const b of working) {
        if (
          b.durum === 'bekliyor' &&
          b.dersAdi.toLowerCase().includes(subjectLower)
        ) {
          const d = new Date(b.baslangicZamani);
          const dayKey = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
          const offsetIdx = perDayOffset.get(dayKey) ?? 0;
          perDayOffset.set(dayKey, offsetIdx + 1);

          d.setHours(targetHour + offsetIdx, targetMinute, 0, 0);
          b.baslangicZamani = d.toISOString();
          modifiedSet.add(b.blockId);
          movedCount += 1;
        }
      }

      if (movedCount > 0) {
        summaryParts.push(
          `${movedCount} ${op.dersAdi} bloğu ${String(targetHour).padStart(2, '0')}:${String(
            targetMinute
          ).padStart(2, '0')} saatine alındı`
        );
      }
    } else if (op.type === 'update_subject_duration') {
      const subjectLower = op.dersAdi.trim().toLowerCase();
      const newDuration = Math.max(15, Math.min(90, Math.round(op.sureDk)));
      let count = 0;
      for (const b of working) {
        if (
          b.durum === 'bekliyor' &&
          b.dersAdi.toLowerCase().includes(subjectLower)
        ) {
          b.sureDk = newDuration;
          modifiedSet.add(b.blockId);
          count += 1;
        }
      }
      if (count > 0) {
        summaryParts.push(`${count} ${op.dersAdi} bloğu ${newDuration} dk olarak güncellendi`);
      }
    } else if (op.type === 'add_block') {
      const d = new Date(referenceDate);
      d.setDate(d.getDate() + Math.max(0, Math.min(6, op.dayOffsetFromToday ?? 0)));
      d.setHours(Math.max(7, Math.min(22, op.hour ?? 16)), 0, 0, 0);
      const dur = Math.max(15, Math.min(90, op.sureDk ?? 30));

      createdDrafts.push({
        dersAdi: op.dersAdi.trim() || 'Matematik',
        konuNotu: op.konuNotu?.trim() || 'AI Rehber ile eklendi',
        baslangicZamani: d.toISOString(),
        sureDk: dur,
        molaDk: 10,
        durum: 'bekliyor',
        kaynak: 'ai_oneri',
      });
      summaryParts.push(`${op.dersAdi} (${dur} dk) programa eklendi`);
    }
  }

  return {
    updatedBlocks: working,
    createdDrafts,
    modifiedBlockIds: Array.from(modifiedSet),
    deletedBlockIds: Array.from(deletedSet),
    summary:
      summaryParts.length > 0
        ? summaryParts.join(' · ')
        : 'Mevcut bekleyen bloklarda değişiklik gerekmedi.',
  };
}

/**
 * AI Rehber sohbeti için yapılandırılmış JSON takvim komutu prompt'unu oluşturur.
 */
export function buildGuidePrompt(params: {
  userMessage: string;
  blocks: StudyBlock[];
}): { systemInstruction: string; userPrompt: string } {
  const waitingSummary = params.blocks
    .filter((b) => b.durum === 'bekliyor')
    .slice(0, 20)
    .map((b) => {
      const d = new Date(b.baslangicZamani);
      const dayIdx = getMondayBasedDayIndex(d);
      const dayNames = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
      return `- [${dayNames[dayIdx]} (dayIndex=${dayIdx})] ${b.dersAdi} ${d.toLocaleTimeString('tr-TR', {
        hour: '2-digit',
        minute: '2-digit',
      })} (${b.sureDk} dk)`;
    })
    .join('\n');

  const systemInstruction = `Sen TimeCoach AI'nın birleşik "AI Koç & Rehber" asistanısın.
Öğrenci senden takvim/program değişikliği ("Salı gününü hafiflet", "Matematik bloklarını sabaha al"), ders/soru yardımı veya motivasyon/sınav kaygısı desteği isteyebilir.
YALNIZCA geçerli bir JSON nesnesi döndür. Markdown kod bloğu (\`\`\`) kullanma.
JSON şeması:
{
  "reply": "Öğrenciye yargılayıcı olmayan, samimi ve net Türkçe yanıt (2-4 cümle)",
  "operations": [
    // Takvim değişikliği gerekiyorsa 1 veya daha fazla işlem, sadece sohbet/soru cevabıysa boş dizi [] döndür:
    // {"type":"lighten_day","dayIndex":1,"targetDurationDk":30,"maxBlocks":2}  (0=Pzt, 1=Salı, 2=Çar, 3=Per, 4=Cum, 5=Cmt, 6=Paz)
    // {"type":"move_subject_time","dersAdi":"Matematik","hour":9,"minute":0}
    // {"type":"add_block","dersAdi":"Fizik","dayOffsetFromToday":0,"hour":17,"sureDk":30,"konuNotu":"Kısa tekrar"}
    // {"type":"update_subject_duration","dersAdi":"Türkçe","sureDk":35}
  ]
}`;

  const userPrompt = `Öğrencinin bekleyen blokları:
${waitingSummary || '(Henüz bekleyen blok yok)'}

Öğrencinin mesajı: "${params.userMessage}"`;

  return { systemInstruction, userPrompt };
}

/**
 * Veli ekranı için yalnızca özet istatistikler hesaplar; ham AI Koç mesajlarını asla dahil etmez.
 */
export function computeParentSummaryFromData(params: {
  blocks: StudyBlock[];
  sessions: FocusSession[];
  referenceDate?: Date;
}): {
  tamamlananOturumSayisi: number;
  kacirilanOturumSayisi: number;
  bekleyenBlokSayisi: number;
  toplamOdakDakika: number;
} {
  const now = (params.referenceDate ?? new Date()).getTime();
  const completed = params.blocks.filter((b) => b.durum === 'tamamlandi').length;
  const missed = params.blocks.filter(
    (b) => b.durum === 'atlandi' || (b.durum === 'bekliyor' && new Date(b.baslangicZamani).getTime() < now - 3 * 60 * 60 * 1000)
  ).length;
  const pending = params.blocks.filter((b) => b.durum === 'bekliyor').length;
  const totalMinutes = params.sessions.reduce((acc, s) => acc + s.gerceklesenSure, 0);

  return {
    tamamlananOturumSayisi: completed,
    kacirilanOturumSayisi: missed,
    bekleyenBlokSayisi: pending,
    toplamOdakDakika: totalMinutes,
  };
}
