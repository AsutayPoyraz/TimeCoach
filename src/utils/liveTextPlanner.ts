// src/utils/liveTextPlanner.ts
// Mikrofon gerektirmeyen metin tabanlı AI Koç komut çözücüsü ve güvenlik sınırları (guardrails).

import type {
  PresetMessage,
  ScheduleOperation,
  StudyBlock,
  UserProfile,
  WeeklyAvailability,
} from '../types/timecoach';
import { applyScheduleOperations } from './guide.ts';
import { generateWeeklySchedule, getMondayBasedDayIndex } from './planner.ts';

export interface LiveTextPlanResult {
  blocked: boolean;
  reply: string;
  summary?: string;
  updatedBlocks?: StudyBlock[];
  focusBlock?: StudyBlock;
  matchedPreset?: PresetMessage | null;
}

const DAY_KEYWORDS: Array<{ dayIndex: number; label: string; tokens: string[] }> = [
  { dayIndex: 0, label: 'Pazartesi', tokens: ['pazartesi', 'pzt'] },
  { dayIndex: 1, label: 'Salı', tokens: ['salı', 'sali'] },
  { dayIndex: 2, label: 'Çarşamba', tokens: ['çarşamba', 'carsamba'] },
  { dayIndex: 3, label: 'Perşembe', tokens: ['perşembe', 'persembe'] },
  { dayIndex: 4, label: 'Cuma', tokens: ['cuma'] },
  { dayIndex: 5, label: 'Cumartesi', tokens: ['cumartesi', 'cmt'] },
  { dayIndex: 6, label: 'Pazar', tokens: ['pazar'] },
];

const KNOWN_SUBJECTS = [
  'Matematik',
  'Fizik',
  'Kimya',
  'Biyoloji',
  'Türkçe',
  'Edebiyat',
  'Tarih',
  'Coğrafya',
  'Felsefe',
  'İngilizce',
  'Geometri',
  'Fen Bilimleri',
  'İnkılap Tarihi',
];

function normalizeTr(text: string): string {
  return text
    .toLocaleLowerCase('tr-TR')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c');
}

function detectSubject(text: string, fallback = 'Matematik'): string {
  const norm = normalizeTr(text);
  for (const subj of KNOWN_SUBJECTS) {
    if (norm.includes(normalizeTr(subj))) {
      return subj;
    }
  }
  return fallback;
}

function detectDayIndex(text: string, referenceDate: Date): number | null {
  const norm = normalizeTr(text);
  if (norm.includes('bugun')) {
    return getMondayBasedDayIndex(referenceDate);
  }
  if (norm.includes('yarin')) {
    const tomorrow = new Date(referenceDate);
    tomorrow.setDate(tomorrow.getDate() + 1);
    return getMondayBasedDayIndex(tomorrow);
  }
  for (const item of DAY_KEYWORDS) {
    if (item.tokens.some((tok) => norm.includes(normalizeTr(tok)))) {
      return item.dayIndex;
    }
  }
  return null;
}

export function checkStudyCommandGuardrail(text: string): string | null {
  const clean = text.trim();
  if (!clean) {
    return 'Uyarı: Boş komut gönderilemez. Örn. "Perşembeye 45 dk Fizik ekle" yazabilirsin.';
  }

  const lettersOnly = clean.replace(/[^a-zA-ZçğıöşüÇĞİÖŞÜ]/g, '');
  if (lettersOnly.length < 3) {
    return 'Uyarı: Anlaşılabilir bir ders veya planlama komutu yazmalısın (ör. "Salı gününü hafiflet" veya "Matematik bloklarını sabaha al").';
  }

  // Anlamsız rastgele karakter dizisi kontrolü (örn. "asdfghjkl", "qqqqqq")
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length === 1 && lettersOnly.length >= 6) {
    const uniqueChars = new Set(lettersOnly.toLowerCase()).size;
    if (uniqueChars <= 2 || /^[bcdfghjklmnpqrstvwxyz]{5,}$/i.test(lettersOnly)) {
      return 'Uyarı: Girdi anlamsız görünüyor. Lütfen ders programı veya çalışma koçluğu ile ilgili açık bir Türkçe istek yaz.';
    }
  }

  const norm = normalizeTr(clean);

  // 1 günde / günde X saat çalışma sınır kontrolü
  const hourMatches = [...norm.matchAll(/(\d+(?:[.,]\d+)?)\s*(saat|sa)\b/g)];
  for (const match of hourMatches) {
    const val = Number(match[1].replace(',', '.'));
    if (Number.isFinite(val)) {
      if (val > 24) {
        return `Gerçekçilik Sınırı Uyarısı: Bir gün 24 saattir; "${val} saat" çalışma planlanamaz. Sağlıklı bir günlük çalışma hedefi en fazla 8–12 saat arasında olmalıdır.`;
      }
      if (val > 14 && !norm.includes('hafta')) {
        return `Gerçekçilik Sınırı Uyarısı: Günde ${val} saat sürekli çalışma sürdürülebilir değildir ve uyku/dinlenme düzenini bozar. Günlük çalışma hedefini en fazla 12 saatle sınırlaman önerilir.`;
      }
    }
  }

  // Tek blok dakika sınır kontrolü
  const minMatches = [...norm.matchAll(/(\d+)\s*(dakika|dk)\b/g)];
  for (const match of minMatches) {
    const mins = Number(match[1]);
    if (Number.isFinite(mins)) {
      if (mins <= 0) {
        return 'Gerçekçilik Sınırı Uyarısı: Çalışma bloğu süresi en az 15 dakika olmalıdır.';
      }
      if (mins > 180) {
        return `Gerçekçilik Sınırı Uyarısı: Tek bir kesintisiz çalışma bloğu için ${mins} dakika çok uzundur. Odak kalitesini korumak için blokları 15–120 dakika aralığında tutmalısın.`;
      }
    }
  }

  // Geçersiz saat formatı kontrolü (ör. 27:00)
  const clockMatch = /\b(\d{1,2}):(\d{2})\b/.exec(clean);
  if (clockMatch) {
    const hh = Number(clockMatch[1]);
    const mm = Number(clockMatch[2]);
    if (hh > 23 || mm > 59) {
      return `Geçersiz Saat Uyarısı: "${clockMatch[0]}" geçerli bir 24 saatlik dilim değil (00:00 – 23:59 aralığında olmalı).`;
    }
  }

  return null;
}

export function findBestPresetMatch(
  query: string,
  presetMessages: PresetMessage[]
): PresetMessage | null {
  const normQuery = normalizeTr(query);
  const tokens = normQuery
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3 && !['nasil', 'icin', 'gibi', 'daha', 'neden', 'olur', 'bugun', 'bana'].includes(t));

  let best: PresetMessage | null = null;
  let bestScore = 0;

  for (const item of presetMessages) {
    const haystack = normalizeTr(`${item.baslik} ${item.cevapMetni} ${item.kategori}`);
    let score = 0;
    for (const tok of tokens) {
      if (haystack.includes(tok)) {
        score += normalizeTr(item.baslik).includes(tok) ? 3 : 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }

  return bestScore >= 2 ? best : null;
}

export function evaluateLiveTextCommand(params: {
  text: string;
  blocks: StudyBlock[];
  profile: UserProfile;
  presetMessages: PresetMessage[];
  defaultAvailability: WeeklyAvailability;
  referenceDate?: Date;
}): LiveTextPlanResult {
  const {
    text,
    blocks,
    profile,
    presetMessages,
    defaultAvailability,
    referenceDate = new Date(),
  } = params;

  const guardrailError = checkStudyCommandGuardrail(text);
  if (guardrailError) {
    return {
      blocked: true,
      reply: guardrailError,
    };
  }

  const clean = text.trim();
  const norm = normalizeTr(clean);

  // 1) Odak Modunu Başlatma komutu
  if (
    norm.includes('odak modunu baslat') ||
    norm.includes('odaklanmayi baslat') ||
    (norm.includes('odak') && norm.includes('baslat'))
  ) {
    const subj = detectSubject(clean, '');
    const waiting = blocks.filter((b) => b.durum === 'bekliyor');
    const matchedBlock =
      (subj
        ? waiting.find((b) => normalizeTr(b.dersAdi).includes(normalizeTr(subj)))
        : null) ?? waiting[0];

    if (matchedBlock) {
      return {
        blocked: false,
        focusBlock: matchedBlock,
        summary: `${matchedBlock.dersAdi} (${matchedBlock.sureDk} dk) için Odak Modu başlatılıyor`,
        reply: `${matchedBlock.dersAdi} (${matchedBlock.sureDk} dk) çalışma bloğun için Odak Modunu açtım. Hazır olduğunda sayacı başlatabilirsin.`,
      };
    }
    return {
      blocked: false,
      reply:
        'Şu anda bekleyen çalışma bloğun görünmüyor. Önce yeni bir blok ekleyebilir veya haftalık program oluşturabilirsin.',
    };
  }

  // 2) Sıfırdan Haftalık Ders Programı Oluşturma komutu
  if (
    (norm.includes('program') &&
      (norm.includes('olustur') || norm.includes('uret') || norm.includes('yenile')))
  ) {
    const baseAvail = profile.haftalikMusaitlik ?? defaultAvailability;
    const rangeMatch = /\b(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})\b/.exec(clean);
    const startClock = rangeMatch ? rangeMatch[1] : baseAvail.baslangicSaati;
    const endClock = rangeMatch ? rangeMatch[2] : baseAvail.bitisSaati;

    const mentionedSubjects = KNOWN_SUBJECTS.filter((s) =>
      norm.includes(normalizeTr(s))
    );
    const nextSubjects =
      mentionedSubjects.length > 0
        ? [
            ...mentionedSubjects.map((s) => ({
              dersAdi: s,
              haftalikSaatHedefi: 6,
              oncelik: 'yuksek' as const,
            })),
            ...baseAvail.dersler.filter(
              (d) =>
                !mentionedSubjects.some(
                  (m) => normalizeTr(m) === normalizeTr(d.dersAdi)
                )
            ),
          ]
        : baseAvail.dersler;

    const drafts = generateWeeklySchedule({
      availability: {
        ...baseAvail,
        musaitGunler: norm.includes('hafta ici')
          ? [0, 1, 2, 3, 4]
          : baseAvail.musaitGunler,
        baslangicSaati: startClock,
        bitisSaati: endClock,
        dersler: nextSubjects,
      },
      gunlukHedefDk: profile.gunlukHedefDk || 150,
      oturumSuresiDk: profile.oturumSuresiDk || 50,
      molaSuresiDk: profile.molaSuresiDk || 10,
      weekStartDate: referenceDate,
    });

    const newBlocks: StudyBlock[] = drafts.map((draft, idx) => ({
      blockId: Date.now() + idx + 1,
      userId: profile.id,
      ...draft,
    }));

    return {
      blocked: false,
      updatedBlocks: newBlocks,
      summary: `${newBlocks.length} çalışma bloğundan oluşan haftalık program oluşturuldu (${startClock}–${endClock})`,
      reply: `İsteğine göre ${startClock}–${endClock} aralığında ${newBlocks.length} blokluk güncel haftalık ders programını oluşturdum. Programım sekmesinden inceleyebilirsin.`,
    };
  }

  // 3) Takvim Operasyonları (Blok Ekle / Günü Hafiflet / Süre Güncelle / Saate Taşı)
  const ops: ScheduleOperation[] = [];
  const durationMatch = /(\d+)\s*(dk|dakika)\b/.exec(norm);
  const parsedDuration = durationMatch
    ? Math.max(15, Math.min(120, Number(durationMatch[1])))
    : undefined;

  if (norm.includes('hafiflet')) {
    const dayIdx = detectDayIndex(clean, referenceDate) ?? 1;
    ops.push({
      type: 'lighten_day',
      dayIndex: dayIdx,
      targetDurationDk: parsedDuration ?? 30,
      maxBlocks: 2,
    });
  }

  if (
    parsedDuration &&
    (norm.includes('blok sure') ||
      norm.includes('surelerini') ||
      norm.includes('dakika yap') ||
      norm.includes('dk yap'))
  ) {
    const subj = detectSubject(clean, '');
    if (subj) {
      ops.push({
        type: 'update_subject_duration',
        dersAdi: subj,
        sureDk: parsedDuration,
      });
    } else {
      const updated = blocks.map((b) =>
        b.durum === 'bekliyor' ? { ...b, sureDk: parsedDuration } : b
      );
      const summary = `Bekleyen tüm blokların süresi ${parsedDuration} dk olarak güncellendi`;
      return {
        blocked: false,
        updatedBlocks: updated,
        summary,
        reply: `${summary}.`,
      };
    }
  }

  if (norm.includes('sabaha') || norm.includes('aksama') || norm.includes('saatine al')) {
    const subj = detectSubject(clean, 'Matematik');
    const clockMatch = /\b(\d{1,2}):(\d{2})\b/.exec(clean);
    const hour = clockMatch
      ? Number(clockMatch[1])
      : norm.includes('sabaha')
      ? 9
      : norm.includes('aksama')
      ? 19
      : 10;
    const minute = clockMatch ? Number(clockMatch[2]) : 0;
    ops.push({
      type: 'move_subject_time',
      dersAdi: subj,
      hour,
      minute,
    });
  }

  if (
    norm.includes('ekle') ||
    (parsedDuration !== undefined &&
      detectSubject(clean, '') !== '' &&
      !norm.includes('hafiflet') &&
      !norm.includes('yap'))
  ) {
    const subj = detectSubject(clean, 'Matematik');
    const todayIdx = getMondayBasedDayIndex(referenceDate);
    const requestedDayIdx = detectDayIndex(clean, referenceDate);
    let dayOffsetFromToday = 0;
    if (requestedDayIdx !== null) {
      dayOffsetFromToday = (requestedDayIdx - todayIdx + 7) % 7;
    }
    const clockMatch = /\b(\d{1,2}):(\d{2})\b/.exec(clean);
    const hour = clockMatch ? Math.max(7, Math.min(22, Number(clockMatch[1]))) : 18;
    ops.push({
      type: 'add_block',
      dersAdi: subj,
      dayOffsetFromToday,
      hour,
      sureDk: parsedDuration ?? 45,
      konuNotu: 'AI Koç metin komutu ile eklendi',
    });
  }

  if (ops.length > 0) {
    const mutation = applyScheduleOperations(blocks, ops, referenceDate);
    const created: StudyBlock[] = mutation.createdDrafts.map((d, idx) => ({
      blockId: Date.now() + idx + 1,
      userId: profile.id,
      ...d,
    }));
    const nextBlocks = [...mutation.updatedBlocks, ...created];
    const hasChanges =
      mutation.modifiedBlockIds.length > 0 ||
      mutation.deletedBlockIds.length > 0 ||
      created.length > 0;

    return {
      blocked: false,
      updatedBlocks: hasChanges ? nextBlocks : undefined,
      summary: hasChanges ? mutation.summary : undefined,
      reply: hasChanges
        ? `Harika, isteğini takvimine uyguladım: ${mutation.summary}.`
        : 'Takviminde güncellenecek uygun bekleyen blok bulunamadı; yeni blok ekleyebilir veya farklı bir gün seçebilirsin.',
    };
  }

  // 4) 100 Hazır Koçluk Sorusu Eşleştirmesi veya Genel Kural Yanıtı
  const matchedPreset = findBestPresetMatch(clean, presetMessages);
  if (matchedPreset) {
    return {
      blocked: false,
      matchedPreset,
      reply: `${matchedPreset.baslik}\n\n${matchedPreset.cevapMetni}`,
    };
  }

  const nextBlock = blocks.find((b) => b.durum === 'bekliyor');
  const suggestionText = nextBlock
    ? `Şu an programındaki en yakın adım ${nextBlock.dersAdi} (${Math.min(25, nextBlock.sureDk)} dk hafif başlangıç).`
    : 'Önce "Bugüne 25 dk Matematik ekle" diyerek küçük bir başlangıç bloğu oluşturabilirsin.';

  return {
    blocked: false,
    reply: `Seni anladım. Kendini zorlamadan kısa bir 20–25 dakikalık başlangıç oturumuyla ritim kazanmak en verimli yoldur. ${suggestionText}`,
  };
}
