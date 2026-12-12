// src/utils/liveCoachTools.ts
// Gemini Live sesli koç için saf araç (tool) yürütme mantığı, bağlam oluşturucu ve ses seçenekleri.

import type {
  FocusSession,
  FocusSoundType,
  ScheduleOperation,
  StudyBlock,
  SubjectPreference,
  UserProfile,
  WeeklyAnalysis,
  WeeklyAvailability,
} from '../types/timecoach.ts';
import { analyzeLast7Days } from './coach.ts';
import { DEFAULT_AVAILABILITY } from './demoSeed.ts';
import { applyScheduleOperations } from './guide.ts';
import {
  generateWeeklySchedule,
  getMondayBasedDayIndex,
  type GeneratedBlockDraft,
} from './planner.ts';
export {
  DEFAULT_LIVE_MODEL,
  LIVE_COACH_MODELS,
  sanitizeLiveModel,
} from './aiCatalog.ts';

export interface LiveVoiceOption {
  id: string;
  label: string;
  tone: string;
}

export const LIVE_VOICE_OPTIONS: LiveVoiceOption[] = [
  { id: 'Zephyr', label: 'Zephyr', tone: 'Dengeli ve sıcak' },
  { id: 'Kore', label: 'Kore', tone: 'Sakin ve net' },
  { id: 'Puck', label: 'Puck', tone: 'Enerjik ve akıcı' },
  { id: 'Aoede', label: 'Aoede', tone: 'Empatik ve yumuşak' },
  { id: 'Charon', label: 'Charon', tone: 'Tok ve odaklı' },
  { id: 'Fenrir', label: 'Fenrir', tone: 'Güçlü ve kararlı' },
];

export const DEFAULT_LIVE_VOICE = 'Zephyr';

export const DAY_NAMES_TR = [
  'Pazartesi',
  'Salı',
  'Çarşamba',
  'Perşembe',
  'Cuma',
  'Cumartesi',
  'Pazar',
] as const;

export interface LiveCoachSnapshot {
  profile: UserProfile;
  blocks: StudyBlock[];
  sessions: FocusSession[];
}

export interface LiveToolExecutionOutcome {
  toolResponse: Record<string, unknown>;
  nextProfile: UserProfile;
  nextBlocks: StudyBlock[];
  mutatedProfile: boolean;
  mutatedBlocks: boolean;
  replacedRulePlan?: GeneratedBlockDraft[];
  opsMutation?: {
    updatedBlocks: StudyBlock[];
    createdDrafts: Array<Omit<StudyBlock, 'blockId' | 'userId'>>;
    modifiedBlockIds: number[];
    deletedBlockIds: number[];
  };
  addedDraft?: Omit<StudyBlock, 'blockId' | 'userId'>;
  deletedBlockIds?: number[];
  summary?: string;
  focusBlock?: StudyBlock;
}

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function normalizeTimeString(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const match = /^(\d{1,2}):(\d{2})$/.exec(raw.trim());
  if (!match) return fallback;
  const h = Math.max(0, Math.min(23, Number(match[1])));
  const m = Math.max(0, Math.min(59, Number(match[2])));
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function sanitizeVoiceName(raw?: string | null): string {
  const clean = typeof raw === 'string' ? raw.trim() : '';
  if (LIVE_VOICE_OPTIONS.some((v) => v.id === clean)) {
    return clean;
  }
  return DEFAULT_LIVE_VOICE;
}

export function getLiveCoachSnapshotData(
  snapshot: LiveCoachSnapshot,
  analysisOverride?: WeeklyAnalysis
): Record<string, unknown> {
  const analysis = analysisOverride ?? analyzeLast7Days(snapshot.blocks, snapshot.sessions);
  const availability = snapshot.profile.haftalikMusaitlik ?? DEFAULT_AVAILABILITY;
  const pendingBlocks = snapshot.blocks
    .filter((b) => b.durum === 'bekliyor')
    .sort((a, b) => new Date(a.baslangicZamani).getTime() - new Date(b.baslangicZamani).getTime())
    .slice(0, 30)
    .map((b) => {
      const d = new Date(b.baslangicZamani);
      const dayIdx = getMondayBasedDayIndex(d);
      return {
        blockId: b.blockId,
        dayIndex: dayIdx,
        dayName: DAY_NAMES_TR[dayIdx],
        dateIso: b.baslangicZamani,
        time: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`,
        dersAdi: b.dersAdi,
        konuNotu: b.konuNotu,
        sureDk: b.sureDk,
        molaDk: b.molaDk,
        kaynak: b.kaynak,
      };
    });

  return {
    student: {
      adSoyad: snapshot.profile.adSoyad,
      sinifDuzeyi: snapshot.profile.sinifDuzeyi,
      hedefSinav: snapshot.profile.hedefSinav,
      gunlukHedefDk: snapshot.profile.gunlukHedefDk,
      oturumSuresiDk: snapshot.profile.oturumSuresiDk,
      molaSuresiDk: snapshot.profile.molaSuresiDk,
      odakSesiTercihi: snapshot.profile.odakSesiTercihi,
    },
    availability: {
      musaitGunler: availability.musaitGunler.map((d) => ({
        dayIndex: d,
        dayName: DAY_NAMES_TR[d] ?? String(d),
      })),
      baslangicSaati: availability.baslangicSaati,
      bitisSaati: availability.bitisSaati,
      dersler: availability.dersler,
    },
    weeklyAnalysis: {
      totalPlannedBlocks: analysis.totalPlannedBlocks,
      completedBlocksCount: analysis.completedBlocksCount,
      completionRatePct: analysis.completionRate,
      totalFocusedMinutes: analysis.totalFocusedMinutes,
      yesterdaySessionsCount: analysis.yesterdaySessionsCount,
      recommendedDurationDk: analysis.recommendedDurationDk,
      recommendedSubject: analysis.recommendedSubject,
    },
    pendingBlocks,
  };
}

export function buildLiveCoachSystemInstruction(snapshot: LiveCoachSnapshot): string {
  const analysis = analyzeLast7Days(snapshot.blocks, snapshot.sessions);
  const availability = snapshot.profile.haftalikMusaitlik ?? DEFAULT_AVAILABILITY;
  const availableDayLabels = availability.musaitGunler
    .map((d) => `${DAY_NAMES_TR[d]}(${d})`)
    .join(', ');
  const subjectSummary = availability.dersler
    .map((s) => `${s.dersAdi} (${s.haftalikSaatHedefi} sa, ${s.oncelik})`)
    .join(', ');

  const pendingPreview = snapshot.blocks
    .filter((b) => b.durum === 'bekliyor')
    .sort((a, b) => new Date(a.baslangicZamani).getTime() - new Date(b.baslangicZamani).getTime())
    .slice(0, 12)
    .map((b) => {
      const d = new Date(b.baslangicZamani);
      const dayIdx = getMondayBasedDayIndex(d);
      return `- #${b.blockId} ${DAY_NAMES_TR[dayIdx]} ${String(d.getHours()).padStart(2, '0')}:${String(
        d.getMinutes()
      ).padStart(2, '0')} | ${b.dersAdi} (${b.sureDk} dk)`;
    })
    .join('\n');

  return `Sen TimeCoach AI'nın canlı sesli yapay zekâ eğitim koçusun. Öğrenciyle doğal, sıcak, yargılamayan ve kısa-öz cümlelerle Türkçe konuş.

Öğrenci Profili:
- Ad: ${snapshot.profile.adSoyad} | Sınıf: ${snapshot.profile.sinifDuzeyi} | Hedef Sınav: ${snapshot.profile.hedefSinav}
- Günlük Hedef: ${snapshot.profile.gunlukHedefDk} dk | Blok/Mola: ${snapshot.profile.oturumSuresiDk}/${snapshot.profile.molaSuresiDk} dk
- Müsait Günler: ${availableDayLabels || 'Belirtilmemiş'} | Saat: ${availability.baslangicSaati} - ${availability.bitisSaati}
- Dersler: ${subjectSummary || 'Matematik'}
- Son 7 Gün: ${analysis.totalFocusedMinutes} dk odak, %${analysis.completionRate} tamamlanma, dünkü oturum ${analysis.yesterdaySessionsCount}

Mevcut Bekleyen Bloklardan Örnekler:
${pendingPreview || '(Bekleyen blok yok)'}

Görevlerin:
1. Öğrenci haftalık ders programı oluşturmak, gün/saat/ders güncellemek, bir günü hafifletmek, blok eklemek veya silmek istediğinde hemen uygun aracı (tool) çağır ve yaptığın değişikliği kısaca sözlü özetle.
2. Gün indeksleri: 0=Pazartesi, 1=Salı, 2=Çarşamba, 3=Perşembe, 4=Cuma, 5=Cumartesi, 6=Pazar.
3. Öğrenci sohbet etmek, motivasyon desteği almak, ders sorusu sormak veya sınav stratejisi danışmak isterse sesli olarak doğrudan yardımcı ol.
4. Öğrenci "odak modunu aç", "şimdi Matematik çalışayım" gibi bir istek söylediğinde start_focus_block aracını çağır.
5. Yanıtlarını konuşma diline uygun, net ve motive edici tut (gereksiz uzun listeler okuma).`;
}

export function buildGemmaVoiceSystemInstruction(snapshot: LiveCoachSnapshot): string {
  return `${buildLiveCoachSystemInstruction(snapshot)}

Çıktı Biçimi (Gemma 4 Sesli Koç):
Yalnızca geçerli JSON döndür, başka hiçbir açıklama veya markdown dışı metin yazma:
{
  "reply": "Öğrenciye doğrudan sesli okunacak, sıcak ve net 1-3 cümlelik Türkçe yanıt",
  "toolCalls": [
    {
      "name": "generate_weekly_plan | modify_schedule | add_study_block | delete_study_block | update_study_profile | get_current_schedule | start_focus_block",
      "args": {}
    }
  ]
}

Araç Şemaları:
- generate_weekly_plan args: { musaitGunler?: number[], baslangicSaati?: "HH:mm", bitisSaati?: "HH:mm", gunlukHedefDk?: number, oturumSuresiDk?: number, molaSuresiDk?: number, dersler?: [{ dersAdi: string, haftalikSaatHedefi: number, oncelik?: "yuksek"|"orta"|"normal" }] }
- modify_schedule args: { operations: [{ type: "lighten_day"|"move_subject_time"|"add_block"|"update_subject_duration", dayIndex?: number, targetDurationDk?: number, maxBlocks?: number, dersAdi?: string, hour?: number, minute?: number, dayOffsetFromToday?: number, sureDk?: number, konuNotu?: string }] }
- add_study_block args: { dersAdi: string, konuNotu?: string, dayIndex?: number, dayOffsetFromToday?: number, hour?: number, minute?: number, sureDk?: number }
- delete_study_block args: { blockId?: number, dersAdi?: string, dayIndex?: number }
- update_study_profile args: { adSoyad?: string, sinifDuzeyi?: string, hedefSinav?: string, gunlukHedefDk?: number, oturumSuresiDk?: number, molaSuresiDk?: number, odakSesiTercihi?: "sessiz"|"yagmur"|"kafe"|"sinav_ortami" }
- start_focus_block args: { blockId?: number, dersAdi?: string, sureDk?: number }
- Takvim veya profil değişikliği gerekmiyorsa "toolCalls": [] döndür.`;
}

export function parseGemmaVoiceResponse(rawText: string): {
  reply: string;
  toolCalls: Array<{ name: string; args: Record<string, unknown> }>;
} {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  const jsonSlice =
    firstBrace !== -1 && lastBrace > firstBrace
      ? cleaned.slice(firstBrace, lastBrace + 1)
      : cleaned;

  try {
    const parsed = JSON.parse(jsonSlice) as {
      reply?: unknown;
      toolCalls?: unknown;
    };
    const reply =
      typeof parsed.reply === 'string' && parsed.reply.trim()
        ? parsed.reply.trim()
        : 'Tamamdır, isteğini değerlendirdim.';
    const toolCalls = Array.isArray(parsed.toolCalls)
      ? parsed.toolCalls
          .filter(
            (tc): tc is { name: string; args?: Record<string, unknown> } =>
              Boolean(tc) &&
              typeof tc === 'object' &&
              typeof (tc as { name?: unknown }).name === 'string'
          )
          .map((tc) => ({
            name: tc.name,
            args: tc.args && typeof tc.args === 'object' ? tc.args : {},
          }))
      : [];
    return { reply, toolCalls };
  } catch {
    return {
      reply: cleaned.slice(0, 600) || 'Seni dinliyorum, devam edebilirsin.',
      toolCalls: [],
    };
  }
}

function buildDateForDayIndex(dayIndex: number, hour: number, minute: number, now: Date): Date {
  const safeDay = Math.max(0, Math.min(6, Math.round(dayIndex)));
  const todayIdx = getMondayBasedDayIndex(now);
  const offset = (safeDay - todayIdx + 7) % 7;
  const target = new Date(now);
  target.setDate(now.getDate() + offset);
  target.setHours(Math.max(6, Math.min(23, hour)), Math.max(0, Math.min(59, minute)), 0, 0);
  return target;
}

export function executeLiveToolAction(params: {
  name: string;
  args: Record<string, unknown>;
  snapshot: LiveCoachSnapshot;
  now?: Date;
}): LiveToolExecutionOutcome {
  const { name, args, snapshot } = params;
  const now = params.now ?? new Date();
  const baseAvailability: WeeklyAvailability =
    snapshot.profile.haftalikMusaitlik ?? DEFAULT_AVAILABILITY;

  if (name === 'get_current_schedule') {
    const data = getLiveCoachSnapshotData(snapshot);
    const dayFilter =
      typeof args.dayIndex === 'number' && Number.isFinite(args.dayIndex)
        ? Math.max(0, Math.min(6, Math.round(args.dayIndex)))
        : null;

    if (dayFilter !== null && Array.isArray(data.pendingBlocks)) {
      data.pendingBlocks = (data.pendingBlocks as Array<{ dayIndex: number }>).filter(
        (b) => b.dayIndex === dayFilter
      );
      data.filteredDay = DAY_NAMES_TR[dayFilter];
    }

    return {
      toolResponse: data,
      nextProfile: snapshot.profile,
      nextBlocks: snapshot.blocks,
      mutatedProfile: false,
      mutatedBlocks: false,
    };
  }

  if (name === 'update_study_profile') {
    const validSounds: FocusSoundType[] = ['sessiz', 'yagmur', 'kafe', 'sinav_ortami'];
    const nextProfile: UserProfile = {
      ...snapshot.profile,
      ...(typeof args.adSoyad === 'string' && args.adSoyad.trim()
        ? { adSoyad: args.adSoyad.trim().slice(0, 80) }
        : {}),
      ...(typeof args.sinifDuzeyi === 'string' && args.sinifDuzeyi.trim()
        ? { sinifDuzeyi: args.sinifDuzeyi.trim().slice(0, 30) }
        : {}),
      ...(typeof args.hedefSinav === 'string' && args.hedefSinav.trim()
        ? { hedefSinav: args.hedefSinav.trim().slice(0, 50) }
        : {}),
      gunlukHedefDk:
        args.gunlukHedefDk !== undefined
          ? clampNumber(args.gunlukHedefDk, 30, 480, snapshot.profile.gunlukHedefDk)
          : snapshot.profile.gunlukHedefDk,
      oturumSuresiDk:
        args.oturumSuresiDk !== undefined
          ? clampNumber(args.oturumSuresiDk, 15, 90, snapshot.profile.oturumSuresiDk)
          : snapshot.profile.oturumSuresiDk,
      molaSuresiDk:
        args.molaSuresiDk !== undefined
          ? clampNumber(args.molaSuresiDk, 5, 30, snapshot.profile.molaSuresiDk)
          : snapshot.profile.molaSuresiDk,
      odakSesiTercihi:
        typeof args.odakSesiTercihi === 'string' &&
        validSounds.includes(args.odakSesiTercihi as FocusSoundType)
          ? (args.odakSesiTercihi as FocusSoundType)
          : snapshot.profile.odakSesiTercihi,
    };

    const summary = `Profil güncellendi (${nextProfile.hedefSinav}, günlük ${nextProfile.gunlukHedefDk} dk, ${nextProfile.oturumSuresiDk}/${nextProfile.molaSuresiDk} dk).`;
    return {
      toolResponse: { ok: true, summary, student: nextProfile },
      nextProfile,
      nextBlocks: snapshot.blocks,
      mutatedProfile: true,
      mutatedBlocks: false,
      summary,
    };
  }

  if (name === 'generate_weekly_plan') {
    const rawDays = Array.isArray(args.musaitGunler)
      ? Array.from(
          new Set(
            args.musaitGunler
              .map((d) => Number(d))
              .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
          )
        ).sort((a, b) => a - b)
      : baseAvailability.musaitGunler;

    const rawSubjects = Array.isArray(args.dersler)
      ? args.dersler
          .map((item): SubjectPreference | null => {
            if (!item || typeof item !== 'object') return null;
            const rec = item as Record<string, unknown>;
            const dersAdi = typeof rec.dersAdi === 'string' ? rec.dersAdi.trim() : '';
            if (!dersAdi) return null;
            const oncelikRaw = rec.oncelik;
            const oncelik: SubjectPreference['oncelik'] =
              oncelikRaw === 'yuksek' || oncelikRaw === 'orta' || oncelikRaw === 'normal'
                ? oncelikRaw
                : 'orta';
            return {
              dersAdi: dersAdi.slice(0, 60),
              haftalikSaatHedefi: clampNumber(rec.haftalikSaatHedefi, 1, 30, 4),
              oncelik,
            };
          })
          .filter((s): s is SubjectPreference => s !== null)
      : baseAvailability.dersler;

    const nextAvailability: WeeklyAvailability = {
      musaitGunler: rawDays.length > 0 ? rawDays : [0, 1, 2, 3, 4, 5],
      baslangicSaati: normalizeTimeString(args.baslangicSaati, baseAvailability.baslangicSaati),
      bitisSaati: normalizeTimeString(args.bitisSaati, baseAvailability.bitisSaati),
      dersler: rawSubjects.length > 0 ? rawSubjects : baseAvailability.dersler,
      dikkatDagiticiSiteler: Array.isArray(args.dikkatDagiticiSiteler)
        ? args.dikkatDagiticiSiteler
            .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
            .map((s) => s.trim())
        : baseAvailability.dikkatDagiticiSiteler,
    };

    const gunlukHedefDk = clampNumber(
      args.gunlukHedefDk,
      30,
      480,
      snapshot.profile.gunlukHedefDk
    );
    const oturumSuresiDk = clampNumber(
      args.oturumSuresiDk,
      15,
      90,
      snapshot.profile.oturumSuresiDk
    );
    const molaSuresiDk = clampNumber(
      args.molaSuresiDk,
      5,
      30,
      snapshot.profile.molaSuresiDk
    );

    const drafts = generateWeeklySchedule({
      availability: nextAvailability,
      gunlukHedefDk,
      oturumSuresiDk,
      molaSuresiDk,
      weekStartDate: now,
      includePastDays: false,
    });

    const baseId = now.getTime();
    const preserved = snapshot.blocks.filter(
      (b) => !(b.durum === 'bekliyor' && b.kaynak === 'kural_motoru')
    );
    const createdBlocks: StudyBlock[] = drafts.map((d, idx) => ({
      blockId: baseId + idx,
      userId: snapshot.profile.id,
      ...d,
    }));

    const nextProfile: UserProfile = {
      ...snapshot.profile,
      gunlukHedefDk,
      oturumSuresiDk,
      molaSuresiDk,
      haftalikMusaitlik: nextAvailability,
    };

    const nextBlocks = [...preserved, ...createdBlocks];
    const summary = `${drafts.length} blokluk yeni haftalık ders programı oluşturuldu (${nextAvailability.baslangicSaati}-${nextAvailability.bitisSaati}, günlük ${gunlukHedefDk} dk).`;

    return {
      toolResponse: {
        ok: true,
        generatedCount: drafts.length,
        summary,
        availability: nextAvailability,
      },
      nextProfile,
      nextBlocks,
      mutatedProfile: true,
      mutatedBlocks: true,
      replacedRulePlan: drafts,
      summary,
    };
  }

  if (name === 'modify_schedule') {
    const rawOps = Array.isArray(args.operations) ? args.operations : [];
    const validOps = rawOps.filter(
      (op): op is ScheduleOperation =>
        Boolean(op) && typeof op === 'object' && typeof (op as { type?: unknown }).type === 'string'
    );

    const mutation = applyScheduleOperations(snapshot.blocks, validOps, now);
    const hasChanges =
      mutation.modifiedBlockIds.length > 0 ||
      mutation.deletedBlockIds.length > 0 ||
      mutation.createdDrafts.length > 0;

    const baseId = now.getTime();
    const createdBlocks: StudyBlock[] = mutation.createdDrafts.map((d, idx) => ({
      blockId: baseId + idx + 1,
      userId: snapshot.profile.id,
      ...d,
    }));
    const nextBlocks = [...mutation.updatedBlocks, ...createdBlocks];

    return {
      toolResponse: {
        ok: true,
        hasChanges,
        summary: mutation.summary,
        modifiedCount: mutation.modifiedBlockIds.length,
        deletedCount: mutation.deletedBlockIds.length,
        addedCount: createdBlocks.length,
      },
      nextProfile: snapshot.profile,
      nextBlocks,
      mutatedProfile: false,
      mutatedBlocks: hasChanges,
      opsMutation: hasChanges
        ? {
            updatedBlocks: mutation.updatedBlocks,
            createdDrafts: mutation.createdDrafts,
            modifiedBlockIds: mutation.modifiedBlockIds,
            deletedBlockIds: mutation.deletedBlockIds,
          }
        : undefined,
      summary: mutation.summary,
    };
  }

  if (name === 'add_study_block') {
    const dersAdi =
      typeof args.dersAdi === 'string' && args.dersAdi.trim()
        ? args.dersAdi.trim().slice(0, 60)
        : 'Matematik';
    const konuNotu =
      typeof args.konuNotu === 'string' && args.konuNotu.trim()
        ? args.konuNotu.trim().slice(0, 200)
        : 'Sesli AI Koç ile eklendi';
    const hour = clampNumber(args.hour, 6, 23, 17);
    const minute = clampNumber(args.minute, 0, 59, 0);
    const sureDk = clampNumber(args.sureDk, 15, 120, snapshot.profile.oturumSuresiDk || 50);
    const molaDk = clampNumber(args.molaDk, 5, 30, snapshot.profile.molaSuresiDk || 10);

    let targetDate: Date;
    if (typeof args.dayIndex === 'number' && Number.isFinite(args.dayIndex)) {
      targetDate = buildDateForDayIndex(args.dayIndex, hour, minute, now);
    } else {
      const offset = clampNumber(args.dayOffsetFromToday, 0, 6, 0);
      targetDate = new Date(now);
      targetDate.setDate(now.getDate() + offset);
      targetDate.setHours(hour, minute, 0, 0);
    }

    const draft: Omit<StudyBlock, 'blockId' | 'userId'> = {
      dersAdi,
      konuNotu,
      baslangicZamani: targetDate.toISOString(),
      sureDk,
      molaDk,
      durum: 'bekliyor',
      kaynak: 'ai_oneri',
    };
    const newBlock: StudyBlock = {
      blockId: now.getTime(),
      userId: snapshot.profile.id,
      ...draft,
    };
    const dayIdx = getMondayBasedDayIndex(targetDate);
    const summary = `${DAY_NAMES_TR[dayIdx]} ${String(hour).padStart(2, '0')}:${String(
      minute
    ).padStart(2, '0')} için ${dersAdi} (${sureDk} dk) bloğu eklendi.`;

    return {
      toolResponse: { ok: true, summary, block: newBlock },
      nextProfile: snapshot.profile,
      nextBlocks: [...snapshot.blocks, newBlock],
      mutatedProfile: false,
      mutatedBlocks: true,
      addedDraft: draft,
      summary,
    };
  }

  if (name === 'delete_study_block') {
    const targetBlockId =
      typeof args.blockId === 'number' && Number.isFinite(args.blockId)
        ? Math.round(args.blockId)
        : null;
    const subjectQuery =
      typeof args.dersAdi === 'string' && args.dersAdi.trim()
        ? args.dersAdi.trim().toLocaleLowerCase('tr-TR')
        : null;
    const dayFilter =
      typeof args.dayIndex === 'number' && Number.isFinite(args.dayIndex)
        ? Math.max(0, Math.min(6, Math.round(args.dayIndex)))
        : null;
    const onlyPending = args.onlyPending !== false;

    const toDelete = snapshot.blocks.filter((b) => {
      if (onlyPending && b.durum !== 'bekliyor') return false;
      if (targetBlockId !== null) return b.blockId === targetBlockId;
      const matchesSubject = subjectQuery
        ? b.dersAdi.toLocaleLowerCase('tr-TR').includes(subjectQuery)
        : true;
      const matchesDay =
        dayFilter !== null
          ? getMondayBasedDayIndex(new Date(b.baslangicZamani)) === dayFilter
          : true;
      return (subjectQuery !== null || dayFilter !== null) && matchesSubject && matchesDay;
    });

    const deletedIds = toDelete.map((b) => b.blockId);
    const deleteSet = new Set(deletedIds);
    const nextBlocks = snapshot.blocks.filter((b) => !deleteSet.has(b.blockId));
    const summary =
      deletedIds.length > 0
        ? `${deletedIds.length} çalışma bloğu programdan kaldırıldı.`
        : 'Eşleşen bekleyen çalışma bloğu bulunamadı.';

    return {
      toolResponse: {
        ok: deletedIds.length > 0,
        deletedCount: deletedIds.length,
        summary,
      },
      nextProfile: snapshot.profile,
      nextBlocks,
      mutatedProfile: false,
      mutatedBlocks: deletedIds.length > 0,
      deletedBlockIds: deletedIds,
      summary,
    };
  }

  if (name === 'start_focus_block') {
    const targetBlockId =
      typeof args.blockId === 'number' && Number.isFinite(args.blockId)
        ? Math.round(args.blockId)
        : null;
    const subjectQuery =
      typeof args.dersAdi === 'string' && args.dersAdi.trim()
        ? args.dersAdi.trim().toLocaleLowerCase('tr-TR')
        : null;

    const pending = snapshot.blocks
      .filter((b) => b.durum === 'bekliyor')
      .sort((a, b) => new Date(a.baslangicZamani).getTime() - new Date(b.baslangicZamani).getTime());

    let chosen =
      (targetBlockId !== null ? pending.find((b) => b.blockId === targetBlockId) : undefined) ??
      (subjectQuery
        ? pending.find((b) => b.dersAdi.toLocaleLowerCase('tr-TR').includes(subjectQuery))
        : undefined) ??
      (subjectQuery ? undefined : pending[0]);

    if (!chosen) {
      const dersAdi =
        typeof args.dersAdi === 'string' && args.dersAdi.trim()
          ? args.dersAdi.trim().slice(0, 60)
          : snapshot.profile.haftalikMusaitlik?.dersler[0]?.dersAdi ?? 'Matematik';
      const draft: Omit<StudyBlock, 'blockId' | 'userId'> = {
        dersAdi,
        konuNotu: 'Sesli AI Koç ile başlatılan odak oturumu',
        baslangicZamani: now.toISOString(),
        sureDk: clampNumber(args.sureDk, 15, 90, snapshot.profile.oturumSuresiDk || 25),
        molaDk: snapshot.profile.molaSuresiDk || 10,
        durum: 'bekliyor',
        kaynak: 'ai_oneri',
      };
      const instantBlock: StudyBlock = {
        blockId: now.getTime(),
        userId: snapshot.profile.id,
        ...draft,
      };
      const summary = `${instantBlock.dersAdi} (${instantBlock.sureDk} dk) için Odak Modu başlatılıyor.`;
      return {
        toolResponse: { ok: true, summary, focusBlock: instantBlock },
        nextProfile: snapshot.profile,
        nextBlocks: [instantBlock, ...snapshot.blocks],
        mutatedProfile: false,
        mutatedBlocks: true,
        addedDraft: draft,
        summary,
        focusBlock: instantBlock,
      };
    }

    const summary = `${chosen.dersAdi} (${chosen.sureDk} dk) bloğu için Odak Modu başlatılıyor.`;
    return {
      toolResponse: { ok: true, summary, focusBlock: chosen },
      nextProfile: snapshot.profile,
      nextBlocks: snapshot.blocks,
      mutatedProfile: false,
      mutatedBlocks: false,
      summary,
      focusBlock: chosen,
    };
  }

  return {
    toolResponse: { ok: false, error: `Bilinmeyen araç: ${name}` },
    nextProfile: snapshot.profile,
    nextBlocks: snapshot.blocks,
    mutatedProfile: false,
    mutatedBlocks: false,
  };
}

export const LIVE_TOOL_DECLARATIONS_JSON = [
  {
    name: 'generate_weekly_plan',
    description:
      'Öğrencinin belirttiği müsait günler, başlangıç/bitiş saatleri, günlük hedef dakika, blok süresi ve derslere göre haftalık ders çalışma programını oluşturur veya yeniler.',
    parameters: {
      type: 'OBJECT',
      properties: {
        musaitGunler: {
          type: 'ARRAY',
          items: { type: 'INTEGER' },
          description: '0=Pazartesi, 1=Salı, 2=Çarşamba, 3=Perşembe, 4=Cuma, 5=Cumartesi, 6=Pazar.',
        },
        baslangicSaati: { type: 'STRING', description: 'HH:mm biçiminde başlangıç saati.' },
        bitisSaati: { type: 'STRING', description: 'HH:mm biçiminde bitiş saati.' },
        gunlukHedefDk: { type: 'INTEGER', description: 'Günlük toplam çalışma hedefi (30-480 dakika).' },
        oturumSuresiDk: { type: 'INTEGER', description: 'Tek çalışma bloğu süresi (15-90 dakika).' },
        molaSuresiDk: { type: 'INTEGER', description: 'Bloklar arası mola süresi (5-30 dakika).' },
        dersler: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              dersAdi: { type: 'STRING' },
              haftalikSaatHedefi: { type: 'INTEGER' },
              oncelik: { type: 'STRING' },
            },
            required: ['dersAdi', 'haftalikSaatHedefi'],
          },
        },
      },
    },
  },
  {
    name: 'modify_schedule',
    description:
      'Mevcut haftalık programda belirli bir günü hafifletir, bir dersin saatini değiştirir, blok sürelerini günceller veya tekil blok ekler.',
    parameters: {
      type: 'OBJECT',
      properties: {
        operations: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              type: { type: 'STRING' },
              dayIndex: { type: 'INTEGER' },
              targetDurationDk: { type: 'INTEGER' },
              maxBlocks: { type: 'INTEGER' },
              dersAdi: { type: 'STRING' },
              hour: { type: 'INTEGER' },
              minute: { type: 'INTEGER' },
              dayOffsetFromToday: { type: 'INTEGER' },
              sureDk: { type: 'INTEGER' },
              konuNotu: { type: 'STRING' },
            },
            required: ['type'],
          },
        },
      },
      required: ['operations'],
    },
  },
  {
    name: 'add_study_block',
    description: 'Belirtilen gün ve saatte programa yeni bir ders çalışma bloğu ekler.',
    parameters: {
      type: 'OBJECT',
      properties: {
        dersAdi: { type: 'STRING' },
        konuNotu: { type: 'STRING' },
        dayIndex: { type: 'INTEGER' },
        dayOffsetFromToday: { type: 'INTEGER' },
        hour: { type: 'INTEGER' },
        minute: { type: 'INTEGER' },
        sureDk: { type: 'INTEGER' },
      },
      required: ['dersAdi'],
    },
  },
  {
    name: 'delete_study_block',
    description: 'Belirtilen blok kimliğine, derse veya güne uyan bekleyen çalışma bloklarını siler.',
    parameters: {
      type: 'OBJECT',
      properties: {
        blockId: { type: 'INTEGER' },
        dersAdi: { type: 'STRING' },
        dayIndex: { type: 'INTEGER' },
      },
    },
  },
  {
    name: 'update_study_profile',
    description:
      'Öğrencinin hedef sınavını, sınıf düzeyini, günlük çalışma hedefini, oturum/mola süresini veya odak sesini günceller.',
    parameters: {
      type: 'OBJECT',
      properties: {
        adSoyad: { type: 'STRING' },
        sinifDuzeyi: { type: 'STRING' },
        hedefSinav: { type: 'STRING' },
        gunlukHedefDk: { type: 'INTEGER' },
        oturumSuresiDk: { type: 'INTEGER' },
        molaSuresiDk: { type: 'INTEGER' },
        odakSesiTercihi: { type: 'STRING' },
      },
    },
  },
  {
    name: 'get_current_schedule',
    description: 'Öğrencinin mevcut çalışma bloklarını, haftalık ilerlemesini ve profil ayarlarını okur.',
    parameters: {
      type: 'OBJECT',
      properties: {
        dayIndex: { type: 'INTEGER' },
      },
    },
  },
  {
    name: 'start_focus_block',
    description: 'Öğrenci hemen çalışmaya başlamak istediğinde seçilen ders için Odak Modunu başlatır.',
    parameters: {
      type: 'OBJECT',
      properties: {
        blockId: { type: 'INTEGER' },
        dersAdi: { type: 'STRING' },
        sureDk: { type: 'INTEGER' },
      },
    },
  },
];

