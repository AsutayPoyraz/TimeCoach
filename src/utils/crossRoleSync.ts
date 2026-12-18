// src/utils/crossRoleSync.ts
// Öğrenci, Veli ve Öğretmen panelleri arasında paylaşılan senkron veri katmanı,
// dinamik hedef sözleşmesi projeksiyonları, müfredat özeti, öğretmen blok ataması,
// öğrenci detay görünümü ve veli-öğretmen mesajlaşma yardımcıları.

import type {
  AcademicToolkitState,
  BlockSource,
  ClassGroupSummary,
  CoachLog,
  CurriculumProgressSummary,
  CurriculumSubjectProgress,
  CurriculumTopicStatus,
  DistractionTelemetryEvent,
  FamilyBusyWindow,
  FamilyRewardItem,
  FocusApprovalRequest,
  FocusRoomDetail,
  FocusSession,
  ParentAutonomyLevel,
  ParentCheerBadge,
  ParentGoalContract,
  ParentStudentSummary,
  ParentTeacherMessage,
  SilentStudyPairRecord,
  StudentQuietSignal,
  StudyBlock,
  TeacherMicroIntervention,
  TeacherPilotStats,
  TeacherStudentDetail,
  UserProfile,
  UserRole,
  WeeklyParentDigest,
} from '../types/timecoach.ts';
import type { DemoParentInviteRecord } from './parentLinkCodes.ts';
import {
  getCurriculumCatalogForProfile,
  isMistakeReviewDue,
  summarizeTrialExams,
} from './academicFeatures.ts';
import { createInitialDemoSnapshot, DEFAULT_AVAILABILITY } from './demoSeed.ts';
import { computeParentSummaryFromData } from './guide.ts';
import {
  buildParentBlocksWithActualDuration,
  buildParentDailyFocusTrend,
  type StorageLike,
} from './phase3Features.ts';
import { analyzeFocusRhythm, buildParentRecoveryProposal } from './smartFeatures.ts';
import { buildParentAcademicSignals } from './coachingInsights.ts';

export const SHARED_DEMO_WORLD_KEY = 'timecoach_shared_demo_world_v1';

export interface PeerStudentRecord {
  userId: number;
  adSoyad: string;
  sinifDuzeyi: string;
  hedefSinav: string;
  gunlukHedefDk: number;
  blocks: StudyBlock[];
  sessions: FocusSession[];
  academicState: AcademicToolkitState;
}

export interface SharedDemoWorld {
  version: 1;
  studentProfile: UserProfile;
  studentBlocks: StudyBlock[];
  studentSessions: FocusSession[];
  studentAcademicState: AcademicToolkitState;
  goalContract: ParentGoalContract;
  pendingFocusApprovals: FocusApprovalRequest[];
  approvalHistory: FocusApprovalRequest[];
  classGroups: ClassGroupSummary[];
  peerProfiles: Record<number, PeerStudentRecord>;
  parentTeacherMessages: ParentTeacherMessage[];
  requireParentFocusApproval?: boolean;
  autonomyLevel?: ParentAutonomyLevel;
  familyBusyWindows?: FamilyBusyWindow[];
  celebratedMilestoneIds?: string[];
  focusRooms?: FocusRoomDetail[];
  coachLogs?: CoachLog[];
  demoParentInvites?: DemoParentInviteRecord[];
  v2FamilyRewards?: FamilyRewardItem[];
  v2ParentCheers?: ParentCheerBadge[];
  v2XpLedger?: Record<string, number>;
  v2DistractionEvents?: DistractionTelemetryEvent[];
  v2ParentDigest?: WeeklyParentDigest | null;
  v2QuietSignals?: StudentQuietSignal[];
  v2SilentPairs?: SilentStudyPairRecord[];
  updatedAt: string;
}

/**
 * Not/Puan gösterimini standart X/100 biçimine getirir.
 */
export function formatScoreDisplay(rawScore: string | null | undefined): string {
  const cleaned = String(rawScore ?? '').trim();
  if (!cleaned) return '';
  if (/^\d+(?:[.,]\d+)?$/.test(cleaned)) {
    return `${cleaned.replace(',', '.')}/100`;
  }
  return cleaned;
}

/**
 * Türkçe locale'de CSS `uppercase` kullanıldığında "i" -> "İ" olmasını önlemek için
 * model adını ASCII güvenli büyük harfe çevirir (örn. GEMINI-4-HYDROGEN).
 */
export function formatModelNameAscii(rawModel: string | null | undefined): string {
  const cleaned = String(rawModel ?? '').trim();
  if (!cleaned) return '';
  return cleaned
    .replace(/ı/g, 'i')
    .replace(/İ/g, 'I')
    .toUpperCase();
}

/**
 * Haftalık Hedef Sözleşmesi güncellendiğinde üst özet kartının hedefini
 * dinamik olarak belirler.
 */
export function resolveEffectiveWeeklyGoal(params: {
  gunlukHedefDk?: number | null;
  goalContract?: Pick<ParentGoalContract, 'haftalikOdakHedefDk'> | null;
  fallbackWeeklyGoalDk?: number | null;
}): number {
  const contractGoal = Number(params.goalContract?.haftalikOdakHedefDk);
  if (Number.isFinite(contractGoal) && contractGoal > 0) {
    return Math.max(60, Math.round(contractGoal));
  }
  const fallback = Number(params.fallbackWeeklyGoalDk);
  if (Number.isFinite(fallback) && fallback > 0) {
    return Math.max(60, Math.round(fallback));
  }
  const daily = Number(params.gunlukHedefDk);
  return Math.max(60, Math.round((Number.isFinite(daily) && daily > 0 ? daily : 150) * 7));
}

export function computeCurriculumProgressSummary(params: {
  sinifDuzeyi?: string;
  hedefSinav?: string;
  curriculumStatus?: Record<string, CurriculumTopicStatus> | null;
}): CurriculumProgressSummary {
  const catalog = getCurriculumCatalogForProfile(params.sinifDuzeyi, params.hedefSinav);
  const statusMap = params.curriculumStatus ?? {};

  let tamamlananKonu = 0;
  let calisilanKonu = 0;
  let tekrarGerekliKonu = 0;

  const subjectAccumulator = new Map<
    string,
    { toplam: number; tamamlanan: number; calisilan: number; tekrar: number }
  >();

  const activeTopics: CurriculumProgressSummary['sonKonular'] = [];
  const otherTopics: CurriculumProgressSummary['sonKonular'] = [];

  for (const topic of catalog.topics) {
    const status: CurriculumTopicStatus = statusMap[topic.id] ?? 'baslanmadi';
    const cur = subjectAccumulator.get(topic.dersAdi) ?? {
      toplam: 0,
      tamamlanan: 0,
      calisilan: 0,
      tekrar: 0,
    };
    cur.toplam += 1;

    if (status === 'tamamlandi') {
      tamamlananKonu += 1;
      cur.tamamlanan += 1;
    } else if (status === 'calisiliyor') {
      calisilanKonu += 1;
      cur.calisilan += 1;
    } else if (status === 'tekrar_gerekli') {
      tekrarGerekliKonu += 1;
      cur.tekrar += 1;
    }

    subjectAccumulator.set(topic.dersAdi, cur);

    const summaryItem = {
      id: topic.id,
      dersAdi: topic.dersAdi,
      konu: topic.konu,
      durum: status,
    };
    if (status !== 'baslanmadi') {
      activeTopics.push(summaryItem);
    } else {
      otherTopics.push(summaryItem);
    }
  }

  const toplamKonu = catalog.topics.length;
  const genelYuzde =
    toplamKonu > 0 ? Math.min(100, Math.round((tamamlananKonu / toplamKonu) * 100)) : 0;

  const dersBazli: CurriculumSubjectProgress[] = Array.from(subjectAccumulator.entries()).map(
    ([dersAdi, c]) => ({
      dersAdi,
      toplamKonu: c.toplam,
      tamamlananKonu: c.tamamlanan,
      calisilanKonu: c.calisilan,
      tekrarGerekliKonu: c.tekrar,
      yuzde: c.toplam > 0 ? Math.min(100, Math.round((c.tamamlanan / c.toplam) * 100)) : 0,
    })
  );

  return {
    trackLabel: catalog.trackLabel,
    toplamKonu,
    tamamlananKonu,
    calisilanKonu,
    tekrarGerekliKonu,
    genelYuzde,
    dersBazli,
    sonKonular: [...activeTopics, ...otherTopics].slice(0, 8),
  };
}

function buildPeerStudentRecord(
  seed: {
    userId: number;
    adSoyad: string;
    sinifDuzeyi: string;
    hedefSinav: string;
    gunlukHedefDk: number;
    weeklyMinutes: number;
    completedCount: number;
    pendingCount: number;
    warningsCount: number;
    subjects: string[];
    latestNet: number;
    weakSubject: string;
    mistakeTopic: string;
  },
  referenceDate: Date
): PeerStudentRecord {
  const blocks: StudyBlock[] = [];
  const sessions: FocusSession[] = [];
  const baseDay = new Date(referenceDate);
  baseDay.setHours(0, 0, 0, 0);

  const perSessionMin = Math.max(
    25,
    Math.round(seed.weeklyMinutes / Math.max(1, seed.completedCount))
  );

  for (let i = 0; i < seed.completedCount; i += 1) {
    const day = new Date(baseDay);
    day.setDate(baseDay.getDate() - (i % 5));
    day.setHours(17 + (i % 3), 0, 0, 0);
    const blockId = seed.userId * 1000 + i + 1;
    const dersAdi = seed.subjects[i % seed.subjects.length] ?? 'Matematik';
    blocks.push({
      blockId,
      userId: seed.userId,
      dersAdi,
      konuNotu: `${dersAdi} soru çözümü ve pekiştirme`,
      baslangicZamani: day.toISOString(),
      sureDk: perSessionMin,
      molaDk: 10,
      durum: 'tamamlandi',
      kaynak: 'kural_motoru',
    });
    const end = new Date(day.getTime() + perSessionMin * 60000);
    sessions.push({
      sessionId: seed.userId * 10000 + i + 1,
      blockId,
      userId: seed.userId,
      hedefSureDk: perSessionMin,
      gerceklesenSure: perSessionMin,
      gerceklesenSaniye: perSessionMin * 60,
      engellenenUygulamaSayisi: i === 0 ? seed.warningsCount : 0,
      kesintiNedeni: null,
      veliOnayDurumu: 'onaylandi',
      baslangicZamani: day.toISOString(),
      bitisZamani: end.toISOString(),
    });
  }

  for (let i = 0; i < seed.pendingCount; i += 1) {
    const day = new Date(baseDay);
    day.setDate(baseDay.getDate() + (i % 2));
    day.setHours(18 + (i % 2), 30, 0, 0);
    const blockId = seed.userId * 1000 + 100 + i + 1;
    const dersAdi = seed.subjects[(seed.completedCount + i) % seed.subjects.length] ?? 'Fizik';
    blocks.push({
      blockId,
      userId: seed.userId,
      dersAdi,
      konuNotu: `${dersAdi} planlanan tekrar`,
      baslangicZamani: day.toISOString(),
      sureDk: 45,
      molaDk: 10,
      durum: 'bekliyor',
      kaynak: 'kural_motoru',
    });
  }

  const todayYmd = baseDay.toISOString().slice(0, 10);
  return {
    userId: seed.userId,
    adSoyad: seed.adSoyad,
    sinifDuzeyi: seed.sinifDuzeyi,
    hedefSinav: seed.hedefSinav,
    gunlukHedefDk: seed.gunlukHedefDk,
    blocks,
    sessions,
    academicState: {
      trialExams: [
        {
          id: `peer-exam-${seed.userId}`,
          sinavAdi: `${seed.hedefSinav.includes('AYT') ? 'AYT' : 'TYT'} Tarama Denemesi`,
          sinavTipi: seed.hedefSinav.includes('AYT') ? 'AYT' : 'TYT',
          tarih: todayYmd,
          dersSonuclari: [
            { dersAdi: 'Matematik', dogru: 24, yanlis: 5, bos: 11, net: 22.75 },
            { dersAdi: seed.weakSubject, dogru: 14, yanlis: 6, bos: 10, net: 12.5 },
          ],
          toplamNet: seed.latestNet,
          createdAt: referenceDate.toISOString(),
        },
      ],
      mistakeCards: [
        {
          id: `peer-mistake-${seed.userId}`,
          dersAdi: seed.weakSubject,
          konu: seed.mistakeTopic,
          hataNedeni: 'bilgi_eksigi',
          notMetni: 'Temel formül adımını tekrar çözüp kontrol et.',
          gorselUrl: null,
          stage: 0,
          nextReviewDate: todayYmd,
          createdAt: referenceDate.toISOString(),
          lastReviewedAt: null,
        },
      ],
      curriculumStatus: {
        'mat-tyt-1': 'tamamlandi',
        'mat-tyt-2': 'calisiliyor',
        'fiz-tyt-1': 'tamamlandi',
      },
      examEvents: [],
      hedefNet: 85,
    },
  };
}

export function createInitialSharedDemoWorld(referenceDate: Date = new Date()): SharedDemoWorld {
  const studentSnap = createInitialDemoSnapshot('ogrenci');
  const parentSnap = createInitialDemoSnapshot('veli');
  const teacherSnap = createInitialDemoSnapshot('ogretmen');

  const initialGoalContract: ParentGoalContract = parentSnap.linkedStudents[0]?.goalContract
    ? {
        odulHedefi: 'Pazar akşamı 2 saat serbest zaman / film keyfi',
        odulTeslimEdildi: false,
        odulTeslimTarihi: null,
        ...parentSnap.linkedStudents[0].goalContract,
      }
    : {
        sozlesmeId: 1,
        ogrenciUserId: 1,
        haftalikOdakHedefDk: 1050,
        haftalikBlokHedef: 12,
        ogrenciNotu: 'Her gün en az 2 blok Matematik ve 1 blok Fizik tamamlayacağım.',
        veliNotu: 'Akşam 16:30 sonrası çalışma düzeninde destek veriyoruz.',
        ogrenciOnayi: true,
        veliOnayi: true,
        odulHedefi: 'Pazar akşamı 2 saat serbest zaman / film keyfi',
        odulTeslimEdildi: false,
        odulTeslimTarihi: null,
        updatedAt: referenceDate.toISOString(),
      };

  const peerSeeds = [
    {
      userId: 2,
      adSoyad: 'Elif Aydın',
      sinifDuzeyi: '11. Sınıf',
      hedefSinav: 'YKS (TYT + AYT)',
      gunlukHedefDk: 150,
      weeklyMinutes: 230,
      completedCount: 5,
      pendingCount: 2,
      warningsCount: 1,
      subjects: ['Matematik', 'Fizik', 'Türkçe'],
      latestNet: 71.25,
      weakSubject: 'Fizik',
      mistakeTopic: 'Optik — İnce Kenarlı Mercek',
    },
    {
      userId: 3,
      adSoyad: 'Emir Demir',
      sinifDuzeyi: '11. Sınıf',
      hedefSinav: 'YKS (TYT + AYT)',
      gunlukHedefDk: 160,
      weeklyMinutes: 255,
      completedCount: 5,
      pendingCount: 1,
      warningsCount: 2,
      subjects: ['Matematik', 'Kimya', 'Fizik'],
      latestNet: 74.5,
      weakSubject: 'Kimya',
      mistakeTopic: 'Gazlar ve Kısmi Basınç',
    },
    {
      userId: 4,
      adSoyad: 'Sami Kaya',
      sinifDuzeyi: '11. Sınıf',
      hedefSinav: 'YKS (TYT + AYT)',
      gunlukHedefDk: 140,
      weeklyMinutes: 195,
      completedCount: 4,
      pendingCount: 2,
      warningsCount: 3,
      subjects: ['Türkçe', 'Matematik', 'Fizik'],
      latestNet: 66.75,
      weakSubject: 'Matematik',
      mistakeTopic: 'Türev — Ekstremum Noktaları',
    },
    {
      userId: 5,
      adSoyad: 'Zeynep Arslan',
      sinifDuzeyi: '11. Sınıf',
      hedefSinav: 'YKS (TYT + AYT)',
      gunlukHedefDk: 150,
      weeklyMinutes: 240,
      completedCount: 5,
      pendingCount: 1,
      warningsCount: 1,
      subjects: ['Matematik', 'Türkçe', 'Kimya'],
      latestNet: 76.0,
      weakSubject: 'Kimya',
      mistakeTopic: 'Gazlar ve Kısmi Basınç',
    },
    {
      userId: 11,
      adSoyad: 'Mert Şahin',
      sinifDuzeyi: '12. Sınıf',
      hedefSinav: 'YKS (TYT + AYT)',
      gunlukHedefDk: 180,
      weeklyMinutes: 260,
      completedCount: 5,
      pendingCount: 2,
      warningsCount: 1,
      subjects: ['Matematik', 'Fizik', 'Kimya'],
      latestNet: 81.5,
      weakSubject: 'Matematik',
      mistakeTopic: 'Belirli İntegral Alan',
    },
    {
      userId: 12,
      adSoyad: 'Selin Aksoy',
      sinifDuzeyi: '12. Sınıf',
      hedefSinav: 'YKS (TYT + AYT)',
      gunlukHedefDk: 160,
      weeklyMinutes: 175,
      completedCount: 4,
      pendingCount: 2,
      warningsCount: 2,
      subjects: ['Matematik', 'Türkçe', 'Fizik'],
      latestNet: 69.25,
      weakSubject: 'Fizik',
      mistakeTopic: 'Basit Harmonik Hareket',
    },
    {
      userId: 13,
      adSoyad: 'Kaan Yıldız',
      sinifDuzeyi: '12. Sınıf',
      hedefSinav: 'YKS (TYT + AYT)',
      gunlukHedefDk: 150,
      weeklyMinutes: 165,
      completedCount: 3,
      pendingCount: 2,
      warningsCount: 3,
      subjects: ['Matematik', 'Kimya', 'Türkçe'],
      latestNet: 64.5,
      weakSubject: 'Kimya',
      mistakeTopic: 'Organik Bileşikler',
    },
    {
      userId: 14,
      adSoyad: 'Ece Çelik',
      sinifDuzeyi: '12. Sınıf',
      hedefSinav: 'YKS (TYT + AYT)',
      gunlukHedefDk: 170,
      weeklyMinutes: 210,
      completedCount: 4,
      pendingCount: 1,
      warningsCount: 2,
      subjects: ['Matematik', 'Fizik', 'Türkçe'],
      latestNet: 73.75,
      weakSubject: 'Türkçe',
      mistakeTopic: 'Cümle Ögeleri',
    },
  ];

  const peerProfiles: Record<number, PeerStudentRecord> = {};
  for (const seed of peerSeeds) {
    peerProfiles[seed.userId] = buildPeerStudentRecord(seed, referenceDate);
  }

  return {
    version: 1,
    studentProfile: {
      ...studentSnap.profile,
      haftalikMusaitlik: studentSnap.profile.haftalikMusaitlik ?? DEFAULT_AVAILABILITY,
    },
    studentBlocks: studentSnap.blocks,
    studentSessions: studentSnap.sessions,
    studentAcademicState: studentSnap.academicState,
    goalContract: initialGoalContract,
    pendingFocusApprovals: parentSnap.pendingFocusApprovals,
    approvalHistory: parentSnap.approvalHistory,
    classGroups: teacherSnap.classGroups,
    peerProfiles,
    parentTeacherMessages: [
      {
        mesajId: 1,
        gonderenRol: 'ogretmen',
        gonderenAdSoyad: 'Ahmet Kaya (Öğretmen)',
        ogrenciUserId: 1,
        ogrenciAdSoyad: 'Deniz Yılmaz',
        baslik: 'Haftalık Türev Takibi',
        icerik:
          'Merhaba Selin Hanım, Deniz bu hafta Türev ekstremum konularında çok iyi ilerliyor. Hafta sonu tekrar bloğunda 10 soruluk işaret tablosu pratiği önerdim.',
        createdAt: new Date(referenceDate.getTime() - 6 * 3600000).toISOString(),
      },
    ],
    requireParentFocusApproval: true,
    autonomyLevel: 'rehberli',
    familyBusyWindows: [
      {
        id: 'fw-dinner',
        label: 'Aile Akşam Yemeği',
        dayOfWeek: 'all',
        startTime: '19:30',
        endTime: '20:30',
        createdAt: referenceDate.toISOString(),
      },
    ],
    celebratedMilestoneIds: [],
    focusRooms: studentSnap.focusRooms,
    coachLogs: studentSnap.coachLogs,
    demoParentInvites: [],
    updatedAt: referenceDate.toISOString(),
  };
}

export function readSharedDemoWorld(
  storage?: Pick<StorageLike, 'getItem'> | null,
  referenceDate: Date = new Date()
): SharedDemoWorld {
  const store =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
      ? window.localStorage
      : null;

  if (store) {
    try {
      const raw = store.getItem(SHARED_DEMO_WORLD_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<SharedDemoWorld>;
        if (parsed && parsed.version === 1 && parsed.studentProfile && Array.isArray(parsed.studentBlocks)) {
          const fallback = createInitialSharedDemoWorld(referenceDate);
          return {
            ...fallback,
            ...parsed,
            peerProfiles: parsed.peerProfiles ?? fallback.peerProfiles,
            parentTeacherMessages: Array.isArray(parsed.parentTeacherMessages)
              ? parsed.parentTeacherMessages
              : fallback.parentTeacherMessages,
            requireParentFocusApproval:
              typeof parsed.requireParentFocusApproval === 'boolean'
                ? parsed.requireParentFocusApproval
                : fallback.requireParentFocusApproval,
            autonomyLevel:
              parsed.autonomyLevel === 'rehberli' ||
              parsed.autonomyLevel === 'dengeli' ||
              parsed.autonomyLevel === 'ozgur'
                ? parsed.autonomyLevel
                : fallback.autonomyLevel,
            familyBusyWindows: Array.isArray(parsed.familyBusyWindows)
              ? parsed.familyBusyWindows
              : fallback.familyBusyWindows,
            celebratedMilestoneIds: Array.isArray(parsed.celebratedMilestoneIds)
              ? parsed.celebratedMilestoneIds
              : fallback.celebratedMilestoneIds,
            focusRooms: Array.isArray(parsed.focusRooms)
              ? parsed.focusRooms
              : fallback.focusRooms,
            coachLogs: Array.isArray(parsed.coachLogs)
              ? parsed.coachLogs
              : fallback.coachLogs,
            demoParentInvites: Array.isArray(parsed.demoParentInvites)
              ? parsed.demoParentInvites
              : fallback.demoParentInvites,
            v2QuietSignals: Array.isArray(parsed.v2QuietSignals) ? parsed.v2QuietSignals : [],
            v2SilentPairs: Array.isArray(parsed.v2SilentPairs) ? parsed.v2SilentPairs : [],
          };
        }
      }
    } catch {
      // bozuk JSON durumunda başlangıç dünyasına dön
    }
  }
  return createInitialSharedDemoWorld(referenceDate);
}

export function writeSharedDemoWorld(
  world: SharedDemoWorld,
  storage?: Pick<StorageLike, 'setItem'> | null
): SharedDemoWorld {
  const nextWorld: SharedDemoWorld = {
    ...world,
    updatedAt: new Date().toISOString(),
  };
  const store =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
      ? window.localStorage
      : null;
  try {
    store?.setItem(SHARED_DEMO_WORLD_KEY, JSON.stringify(nextWorld));
  } catch {
    // depolama doluysa sessizce devam et
  }
  return nextWorld;
}

export function clearSharedDemoWorld(storage?: Pick<StorageLike, 'removeItem'> | null): void {
  const store =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
      ? window.localStorage
      : null;
  try {
    store?.removeItem(SHARED_DEMO_WORLD_KEY);
  } catch {
    // yoksay
  }
}

export function projectStudentSummaryForParent(
  world: SharedDemoWorld,
  referenceDate: Date = new Date()
): ParentStudentSummary {
  const student = world.studentProfile;
  const blocks = world.studentBlocks;
  const visibleBlocks = blocks.slice(-20);
  const sessions = world.studentSessions;
  const academic = world.studentAcademicState;
  const goalContract = world.goalContract;

  const parentStats = computeParentSummaryFromData({ blocks: visibleBlocks, sessions, referenceDate });
  const haftalikHedefDk = resolveEffectiveWeeklyGoal({
    gunlukHedefDk: student.gunlukHedefDk,
    goalContract,
  });

  const weekCutoff = referenceDate.getTime() - 7 * 24 * 60 * 60 * 1000;
  const recentSessions = sessions
    .filter((s) => {
      const ts = new Date(s.bitisZamani || s.baslangicZamani).getTime();
      return Number.isFinite(ts) && ts >= weekCutoff;
    })
    .sort((a, b) => a.baslangicZamani.localeCompare(b.baslangicZamani));

  let toplamDikkatUyarisi = 0;
  for (const s of recentSessions) {
    toplamDikkatUyarisi += Math.max(0, s.engellenenUygulamaSayisi || 0);
  }

  let dikkatTrendi: 'iyilesiyor' | 'stabil' | 'artiyor' = 'stabil';
  if (recentSessions.length >= 2) {
    const mid = Math.floor(recentSessions.length / 2);
    const firstHalfAvg =
      recentSessions
        .slice(0, mid)
        .reduce((acc, s) => acc + Math.max(0, s.engellenenUygulamaSayisi || 0), 0) / mid;
    const secondHalfAvg =
      recentSessions
        .slice(mid)
        .reduce((acc, s) => acc + Math.max(0, s.engellenenUygulamaSayisi || 0), 0) /
      (recentSessions.length - mid);
    if (secondHalfAvg <= firstHalfAvg - 0.5) {
      dikkatTrendi = 'iyilesiyor';
    } else if (secondHalfAvg >= firstHalfAvg + 0.5) {
      dikkatTrendi = 'artiyor';
    }
  }

  const haftalikHedefTamamlanmaYuzdesi = Math.min(
    100,
    Math.max(0, Math.round((parentStats.toplamOdakDakika / haftalikHedefDk) * 100))
  );

  const examSummary = summarizeTrialExams(academic.trialExams ?? []);
  const mufredatOzeti = computeCurriculumProgressSummary({
    sinifDuzeyi: student.sinifDuzeyi,
    hedefSinav: student.hedefSinav,
    curriculumStatus: academic.curriculumStatus,
  });

  const studentGroups = world.classGroups.filter((g) =>
    (g.uyeler ?? []).some((m) => m.userId === student.id)
  );
  const sinifDuyuruOzetleri = studentGroups
    .flatMap((g) => g.announcements ?? [])
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 4)
    .map((a) => ({
      baslik: a.baslik,
      icerik: a.icerik,
      oncelik: a.oncelik,
      createdAt: a.createdAt,
    }));

  const xray = analyzeFocusRhythm({ sessions, blocks });
  const recoveryProposal = buildParentRecoveryProposal({
    ogrenciUserId: student.id,
    blocks: visibleBlocks,
    sessions,
    academicState: academic,
    referenceDate,
  });
  const parentSignals = buildParentAcademicSignals({
    academicState: academic,
    blocks,
    referenceDate,
  });

  return {
    baglantiId: 901,
    ogrenciUserId: student.id,
    adSoyad: student.adSoyad,
    sinifDuzeyi: student.sinifDuzeyi,
    hedefSinav: student.hedefSinav,
    gunlukHedefDk: student.gunlukHedefDk,
    ...parentStats,
    haftalikHedefDk,
    haftalikHedefTamamlanmaYuzdesi,
    toplamDikkatUyarisi,
    dikkatTrendi,
    dikkatRontgeniOzeti: xray.parentSummaryText,
    onerilenTelafiPlani: recoveryProposal,
    yaklasanSinavlar: parentSignals.yaklasanSinavlar,
    hataPaternOzeti: parentSignals.hataPaternOzeti,
    sonDenemeOzeti: examSummary.latestExam
      ? {
          sinavAdi: examSummary.latestExam.sinavAdi,
          sinavTipi: examSummary.latestExam.sinavTipi,
          tarih: examSummary.latestExam.tarih,
          toplamNet: examSummary.latestTotalNet,
          zayifDers: examSummary.weakestSubject,
          hedefNet: academic.hedefNet ?? 85,
        }
      : null,
    sinifDuyuruOzetleri,
    goalContract,
    gunlukOdakTrendi: buildParentDailyFocusTrend({
      gunlukHedefDk: student.gunlukHedefDk,
      blocks,
      sessions,
      referenceDate,
    }),
    mufredatOzeti,
    autonomyLevel: world.autonomyLevel ?? (world.requireParentFocusApproval === false ? 'dengeli' : 'rehberli'),
    familyBusyWindows: world.familyBusyWindows ?? [],
    restDayState: academic.restDayState ?? null,
    recentReflections: (academic.focusReflections ?? []).slice(0, 6),
    celebratedMilestoneIds: world.celebratedMilestoneIds ?? [],
    distractionEvents: (world.v2DistractionEvents ?? []).slice(0, 40),
    haftalikBloklar: buildParentBlocksWithActualDuration({
      blocks: visibleBlocks,
      sessions,
    }),
    quietSignals: Array.isArray(world.v2QuietSignals) ? world.v2QuietSignals : [],
  };
}

function getMemberBlocksAndSessions(
  world: SharedDemoWorld,
  userId: number
): { blocks: StudyBlock[]; sessions: FocusSession[] } {
  if (userId === world.studentProfile.id) {
    return {
      blocks: world.studentBlocks,
      sessions: world.studentSessions,
    };
  }
  const peer = world.peerProfiles[userId];
  if (peer) {
    return {
      blocks: peer.blocks,
      sessions: peer.sessions,
    };
  }
  return { blocks: [], sessions: [] };
}

function computeStatsForUserIds(
  world: SharedDemoWorld,
  userIds: number[]
): Omit<TeacherPilotStats, 'sinifBazliIstatistikler'> {
  const uniqueIds = Array.from(new Set(userIds));
  if (uniqueIds.length === 0) {
    return {
      toplamOgrenci: 0,
      toplamTamamlananOturum: 0,
      ortalamaTamamlanmaOrani: 0,
      ortalamaHaftalikOdakDk: 0,
      ortalamaDikkatUyarisi: 0,
      dersDagilimi: [],
    };
  }

  let totalBlocks = 0;
  let totalCompletedBlocks = 0;
  let totalCompletedSessions = 0;
  let totalFocusMins = 0;
  let totalWarnings = 0;
  const subjectStats = new Map<string, { blokSayisi: number; tamamlananSayisi: number }>();

  for (const uid of uniqueIds) {
    const { blocks, sessions } = getMemberBlocksAndSessions(world, uid);
    totalBlocks += blocks.length;
    totalCompletedSessions += sessions.length;

    const subjectByBlockId = new Map<number, string>();
    for (const blk of blocks) {
      subjectByBlockId.set(blk.blockId, blk.dersAdi);
      const cur = subjectStats.get(blk.dersAdi) ?? { blokSayisi: 0, tamamlananSayisi: 0 };
      cur.blokSayisi += 1;
      if (blk.durum === 'tamamlandi') {
        totalCompletedBlocks += 1;
      }
      subjectStats.set(blk.dersAdi, cur);
    }

    for (const sess of sessions) {
      totalFocusMins += Math.max(0, sess.gerceklesenSure || 0);
      totalWarnings += Math.max(0, sess.engellenenUygulamaSayisi || 0);
      const subj = sess.dersAdi || subjectByBlockId.get(sess.blockId) || 'Diğer';
      const cur = subjectStats.get(subj) ?? { blokSayisi: 0, tamamlananSayisi: 0 };
      cur.tamamlananSayisi += 1;
      cur.blokSayisi = Math.max(cur.blokSayisi, cur.tamamlananSayisi);
      subjectStats.set(subj, cur);
    }
  }

  const avgCompletion =
    totalBlocks > 0
      ? Math.min(100, Math.round((Math.max(totalCompletedSessions, totalCompletedBlocks) / totalBlocks) * 100))
      : 0;

  return {
    toplamOgrenci: uniqueIds.length,
    toplamTamamlananOturum: totalCompletedSessions,
    ortalamaTamamlanmaOrani: avgCompletion,
    ortalamaHaftalikOdakDk: Math.round(totalFocusMins / uniqueIds.length),
    ortalamaDikkatUyarisi: Number((totalWarnings / uniqueIds.length).toFixed(1)),
    dersDagilimi: Array.from(subjectStats.entries())
      .map(([dersAdi, counts]) => ({ dersAdi, ...counts }))
      .sort((a, b) => b.tamamlananSayisi - a.tamamlananSayisi || b.blokSayisi - a.blokSayisi),
  };
}

export function projectTeacherPilotStats(world: SharedDemoWorld): TeacherPilotStats {
  const sinifBazliIstatistikler: Record<
    number,
    Omit<TeacherPilotStats, 'sinifBazliIstatistikler'>
  > = {};
  const allStudentIds: number[] = [];

  for (const grp of world.classGroups) {
    const memberIds = (grp.uyeler ?? []).map((m) => m.userId);
    allStudentIds.push(...memberIds);
    sinifBazliIstatistikler[grp.grupId] = computeStatsForUserIds(world, memberIds);
  }

  const baseStats = computeStatsForUserIds(world, allStudentIds);
  return {
    ...baseStats,
    sinifBazliIstatistikler,
  };
}

export function projectTeacherStudentDetail(
  world: SharedDemoWorld,
  ogrenciUserId: number,
  referenceDate: Date = new Date()
): TeacherStudentDetail | null {
  const isMainStudent = ogrenciUserId === world.studentProfile.id;
  const peer = world.peerProfiles[ogrenciUserId];

  const memberEntry = world.classGroups
    .flatMap((g) => g.uyeler ?? [])
    .find((m) => m.userId === ogrenciUserId);

  if (!isMainStudent && !peer && !memberEntry) {
    return null;
  }

  const adSoyad = isMainStudent
    ? world.studentProfile.adSoyad
    : peer?.adSoyad ?? memberEntry?.adSoyad ?? `Öğrenci #${ogrenciUserId}`;
  const sinifDuzeyi = isMainStudent
    ? world.studentProfile.sinifDuzeyi
    : peer?.sinifDuzeyi ?? '11. Sınıf';
  const hedefSinav = isMainStudent
    ? world.studentProfile.hedefSinav
    : peer?.hedefSinav ?? 'YKS (TYT + AYT)';
  const gunlukHedefDk = isMainStudent
    ? world.studentProfile.gunlukHedefDk
    : peer?.gunlukHedefDk ?? 150;
  const blocks = isMainStudent ? world.studentBlocks : peer?.blocks ?? [];
  const sessions = isMainStudent ? world.studentSessions : peer?.sessions ?? [];
  const academic = isMainStudent ? world.studentAcademicState : peer?.academicState;

  const toplamOdakDakika = sessions.reduce(
    (sum, s) => sum + Math.max(0, s.gerceklesenSure || 0),
    0
  );
  const tamamlananBlokSayisi = blocks.filter((b) => b.durum === 'tamamlandi').length;
  const bekleyenBlokSayisi = blocks.filter((b) => b.durum === 'bekliyor').length;

  const examSummary = academic ? summarizeTrialExams(academic.trialExams ?? []) : null;
  const mistakeCards = academic?.mistakeCards ?? [];
  const tekrariGelenKart = mistakeCards.filter((c) => isMistakeReviewDue(c, referenceDate)).length;
  const pekistirilenKart = mistakeCards.filter((c) => c.stage >= 3).length;

  const mufredatOzeti = academic
    ? computeCurriculumProgressSummary({
        sinifDuzeyi,
        hedefSinav,
        curriculumStatus: academic.curriculumStatus,
      })
    : null;

  const studentXray = analyzeFocusRhythm({ sessions, blocks });

  return {
    ogrenciUserId,
    adSoyad,
    sinifDuzeyi,
    hedefSinav,
    gunlukHedefDk,
    toplamOdakDakika,
    tamamlananBlokSayisi,
    bekleyenBlokSayisi,
    haftalikBloklar: [...blocks]
      .sort((a, b) => a.baslangicZamani.localeCompare(b.baslangicZamani))
      .map((b) => ({
        blockId: b.blockId,
        dersAdi: b.dersAdi,
        konuNotu: b.konuNotu,
        baslangicZamani: b.baslangicZamani,
        sureDk: b.sureDk,
        durum: b.durum,
        kaynak: b.kaynak,
      })),
    sonDenemeOzeti:
      examSummary && examSummary.latestExam
        ? {
            sinavAdi: examSummary.latestExam.sinavAdi,
            sinavTipi: examSummary.latestExam.sinavTipi,
            tarih: examSummary.latestExam.tarih,
            toplamNet: examSummary.latestTotalNet,
            zayifDers: examSummary.weakestSubject,
            hedefNet: academic?.hedefNet ?? null,
          }
        : null,
    yanlisKutusuOzeti: {
      toplamKart: mistakeCards.length,
      tekrariGelenKart,
      pekistirilenKart,
      sonKartlar: mistakeCards.slice(0, 4).map((c) => ({
        id: c.id,
        dersAdi: c.dersAdi,
        konu: c.konu,
        stage: c.stage,
        nextReviewDate: c.nextReviewDate,
      })),
    },
    mufredatOzeti,
    dikkatRontgeniOzeti: studentXray.parentSummaryText,
  };
}

export function projectClassGroupsForRole(
  world: SharedDemoWorld,
  role: UserRole,
  activeUserId: number
): ClassGroupSummary[] {
  if (role === 'ogretmen') {
    return structuredClone(world.classGroups);
  }
  if (role === 'ogrenci') {
    return world.classGroups
      .filter((g) => (g.uyeler ?? []).some((m) => m.userId === activeUserId))
      .map((g) => ({
        ...g,
        assignments: g.assignments.map((a) => ({
          ...a,
          mySubmission:
            a.submissions?.find((s) => s.ogrenciUserId === activeUserId) ??
            a.mySubmission ??
            null,
        })),
      }));
  }
  return [];
}

export function assignStudyBlocksInSharedWorld(
  world: SharedDemoWorld,
  params: {
    grupId: number;
    targetStudentUserId?: number | null; // null => tüm sınıf grubu
    dersAdi: string;
    konuNotu?: string;
    baslangicZamani: string;
    sureDk: number;
    molaDk?: number;
  }
): {
  world: SharedDemoWorld;
  assignedCount: number;
  targetNames: string[];
} {
  const group = world.classGroups.find((g) => g.grupId === params.grupId);
  if (!group) {
    return { world, assignedCount: 0, targetNames: [] };
  }

  const members = group.uyeler ?? [];
  const targets =
    typeof params.targetStudentUserId === 'number'
      ? members.filter((m) => m.userId === params.targetStudentUserId)
      : members;

  if (targets.length === 0) {
    return { world, assignedCount: 0, targetNames: [] };
  }

  let nextWorld = structuredClone(world);
  const safeSure = Math.max(15, Math.min(120, Math.round(params.sureDk || 45)));
  const safeMola = Math.max(5, Math.min(30, Math.round(params.molaDk ?? 10)));
  const cleanDers = params.dersAdi.trim().slice(0, 80);
  const cleanKonu = (params.konuNotu ?? '').trim().slice(0, 300) || `${cleanDers} öğretmen ataması`;
  let seedId = Date.now();
  const targetNames: string[] = [];

  for (const member of targets) {
    seedId += 1;
    const newBlock: StudyBlock = {
      blockId: seedId,
      userId: member.userId,
      dersAdi: cleanDers,
      konuNotu: cleanKonu,
      baslangicZamani: params.baslangicZamani,
      sureDk: safeSure,
      molaDk: safeMola,
      durum: 'bekliyor',
      kaynak: 'ogretmen' as BlockSource,
    };

    if (member.userId === nextWorld.studentProfile.id) {
      nextWorld.studentBlocks = [...nextWorld.studentBlocks, newBlock].sort((a, b) =>
        a.baslangicZamani.localeCompare(b.baslangicZamani)
      );
      targetNames.push(nextWorld.studentProfile.adSoyad);
    } else if (nextWorld.peerProfiles[member.userId]) {
      nextWorld.peerProfiles[member.userId].blocks = [
        ...nextWorld.peerProfiles[member.userId].blocks,
        newBlock,
      ].sort((a, b) => a.baslangicZamani.localeCompare(b.baslangicZamani));
      targetNames.push(nextWorld.peerProfiles[member.userId].adSoyad);
    } else {
      targetNames.push(member.adSoyad);
    }
  }

  return {
    world: nextWorld,
    assignedCount: targets.length,
    targetNames,
  };
}

export function appendParentTeacherMessageInWorld(
  world: SharedDemoWorld,
  params: {
    gonderenRol: 'veli' | 'ogretmen';
    gonderenAdSoyad: string;
    ogrenciUserId?: number | null;
    ogrenciAdSoyad?: string | null;
    baslik?: string | null;
    icerik: string;
  }
): { world: SharedDemoWorld; message: ParentTeacherMessage } {
  const maxId = world.parentTeacherMessages.reduce((m, x) => Math.max(m, x.mesajId), 0);
  const message: ParentTeacherMessage = {
    mesajId: maxId + 1,
    gonderenRol: params.gonderenRol,
    gonderenAdSoyad: params.gonderenAdSoyad.trim(),
    ogrenciUserId: params.ogrenciUserId ?? 1,
    ogrenciAdSoyad: params.ogrenciAdSoyad ?? world.studentProfile.adSoyad,
    baslik: params.baslik ? params.baslik.trim().slice(0, 120) : null,
    icerik: params.icerik.trim().slice(0, 1000),
    createdAt: new Date().toISOString(),
  };

  return {
    world: {
      ...world,
      parentTeacherMessages: [message, ...world.parentTeacherMessages].slice(0, 60),
    },
    message,
  };
}

export function projectTeacherMicroInterventions(
  world: SharedDemoWorld,
  grupId?: number | null
): TeacherMicroIntervention[] {
  const groups =
    typeof grupId === 'number' && grupId > 0
      ? world.classGroups.filter((g) => g.grupId === grupId)
      : world.classGroups;

  const normalizeTopicKey = (text: string) =>
    text
      .toLowerCase()
      .replace(/ğ/g, 'g')
      .replace(/ü/g, 'u')
      .replace(/ş/g, 's')
      .replace(/ı/g, 'i')
      .replace(/ö/g, 'o')
      .replace(/ç/g, 'c')
      .replace(/[^a-z0-9\s]/g, ' ')
      .trim()
      .split(/\s+/)[0] || '';

  const clusters: TeacherMicroIntervention[] = [];

  for (const grp of groups) {
    const members = grp.uyeler ?? [];
    const exactTopicBuckets = new Map<
      string,
      { dersAdi: string; konu: string; students: Map<number, string> }
    >();
    const subjectFallbackBuckets = new Map<
      string,
      { dersAdi: string; topics: Set<string>; students: Map<number, string> }
    >();

    for (const member of members) {
      const cards =
        member.userId === world.studentProfile.id
          ? world.studentAcademicState.mistakeCards
          : world.peerProfiles[member.userId]?.academicState?.mistakeCards ?? [];
      const studentName =
        member.userId === world.studentProfile.id
          ? world.studentProfile.adSoyad
          : world.peerProfiles[member.userId]?.adSoyad ?? member.adSoyad;

      for (const card of cards) {
        if (card.stage >= 3) continue;
        const subjKey = normalizeTopicKey(card.dersAdi);
        const topicHead = normalizeTopicKey(card.konu);
        const exactKey = `${subjKey}::${topicHead}`;
        const existingExact = exactTopicBuckets.get(exactKey) ?? {
          dersAdi: card.dersAdi,
          konu: card.konu,
          students: new Map<number, string>(),
        };
        existingExact.students.set(member.userId, studentName);
        exactTopicBuckets.set(exactKey, existingExact);

        const existingSubj = subjectFallbackBuckets.get(subjKey) ?? {
          dersAdi: card.dersAdi,
          topics: new Set<string>(),
          students: new Map<number, string>(),
        };
        existingSubj.topics.add(card.konu);
        existingSubj.students.set(member.userId, studentName);
        subjectFallbackBuckets.set(subjKey, existingSubj);
      }
    }

    const usedStudentSubjectKeys = new Set<string>();
    for (const [key, bucket] of exactTopicBuckets.entries()) {
      if (bucket.students.size >= 2) {
        const studentIds = Array.from(bucket.students.keys());
        const studentNames = Array.from(bucket.students.values());
        usedStudentSubjectKeys.add(`${grp.grupId}::${normalizeTopicKey(bucket.dersAdi)}`);
        clusters.push({
          id: `mi-${grp.grupId}-${key}`,
          grupId: grp.grupId,
          grupAdi: grp.grupAdi,
          dersAdi: bucket.dersAdi,
          konu: bucket.konu,
          studentIds,
          studentNames,
          studentCount: studentIds.length,
          recommendedDurationDk: 40,
          suggestedTitle: `${bucket.dersAdi} Mikro Telafi: ${bucket.konu}`,
          reason: `${studentIds.length} öğrencinin Yanlış Kutusunda "${bucket.konu}" tekrar bekliyor.`,
        });
      }
    }

    for (const [subjKey, bucket] of subjectFallbackBuckets.entries()) {
      if (bucket.students.size >= 2 && !usedStudentSubjectKeys.has(`${grp.grupId}::${subjKey}`)) {
        const studentIds = Array.from(bucket.students.keys());
        const studentNames = Array.from(bucket.students.values());
        const topicSummary = Array.from(bucket.topics).slice(0, 2).join(' · ');
        clusters.push({
          id: `mi-${grp.grupId}-${subjKey}`,
          grupId: grp.grupId,
          grupAdi: grp.grupAdi,
          dersAdi: bucket.dersAdi,
          konu: topicSummary,
          studentIds,
          studentNames,
          studentCount: studentIds.length,
          recommendedDurationDk: 40,
          suggestedTitle: `${bucket.dersAdi} Mikro Telafi Grubu`,
          reason: `${studentIds.length} öğrencide ${bucket.dersAdi} yanlış kartı birikmiş.`,
        });
      }
    }
  }

  return clusters.sort((a, b) => b.studentCount - a.studentCount || a.dersAdi.localeCompare(b.dersAdi));
}

export function approveParentRecoveryInWorld(
  world: SharedDemoWorld,
  params: {
    dersAdi: string;
    konuNotu?: string;
    baslangicZamani: string;
    sureDk: number;
  }
): { world: SharedDemoWorld; block: StudyBlock } {
  const newBlock: StudyBlock = {
    blockId: Date.now() + Math.floor(Math.random() * 1000),
    userId: world.studentProfile.id,
    dersAdi: params.dersAdi.trim().slice(0, 80) || 'Matematik',
    konuNotu: (params.konuNotu ?? '').trim().slice(0, 300) || `${params.dersAdi} Veli Onaylı Telafi`,
    baslangicZamani: params.baslangicZamani,
    sureDk: Math.max(20, Math.min(120, Math.round(params.sureDk || 45))),
    molaDk: 10,
    durum: 'bekliyor',
    kaynak: 'ai_oneri',
  };

  return {
    world: {
      ...world,
      studentBlocks: [...world.studentBlocks, newBlock].sort((a, b) =>
        a.baslangicZamani.localeCompare(b.baslangicZamani)
      ),
    },
    block: newBlock,
  };
}

export function deliverContractRewardInWorld(world: SharedDemoWorld): SharedDemoWorld {
  return {
    ...world,
    goalContract: {
      ...world.goalContract,
      odulTeslimEdildi: true,
      odulTeslimTarihi: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
  };
}

