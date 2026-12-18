// src/utils/roleEnhancements.ts
// Öğrenci, Veli ve Öğretmen panelleri için 11 yeni koçluk ve üretkenlik özelliğinin
// saf (pure) iş mantığı, çakışma denetimi, seri dondurma ve HTML kaçışlı çıktı üreticileri.

import type {
  AcademicToolkitState,
  CurriculumTopicStatus,
  ExamCurriculumBridgeItem,
  FamilyBusyConflict,
  FamilyBusyWindow,
  FamilyMilestoneItem,
  FocusSelfReflection,
  FocusSession,
  ParentAutonomyLevel,
  ParentCoachingCard,
  ParentMeetingBrief,
  ParentStudentSummary,
  RestDayFreezeState,
  StudyBlock,
  TeacherStudentDetail,
  TrialExamRecord,
  WorkloadCalibrationResult,
} from '../types/timecoach.ts';
import {
  getCurriculumCatalogForProfile,
  summarizeTrialExams,
  toYmdLocal,
} from './academicFeatures.ts';
import { escapeHtml } from './jointGoalReport.ts';

function normalizeSubject(val: string): string {
  return val.trim().toLocaleLowerCase('tr-TR');
}

function getMondayStartYmd(date: Date): string {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const diffToMon = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - diffToMon);
  return toYmdLocal(d);
}

// ---------------------------------------------------------------------------
// ÖĞRENCİ #1: Empatik Dinlenme Günü (Seri Dondurma / Streak Freeze)
// ---------------------------------------------------------------------------
export function getRemainingWeeklyRestDays(
  restState: RestDayFreezeState | null | undefined,
  referenceDate: Date = new Date()
): { usedThisWeek: number; quota: number; remaining: number; isTodayFrozen: boolean } {
  const quota = Math.max(1, Math.min(2, restState?.weeklyQuota ?? 1));
  const frozenDates = Array.isArray(restState?.frozenDates) ? restState.frozenDates : [];
  const todayYmd = toYmdLocal(referenceDate);
  const weekStartYmd = getMondayStartYmd(referenceDate);
  const weekEnd = new Date(`${weekStartYmd}T00:00:00`);
  weekEnd.setDate(weekEnd.getDate() + 6);
  const weekEndYmd = toYmdLocal(weekEnd);

  const usedThisWeek = frozenDates.filter(
    (ymd) => ymd >= weekStartYmd && ymd <= weekEndYmd
  ).length;

  return {
    usedThisWeek,
    quota,
    remaining: Math.max(0, quota - usedThisWeek),
    isTodayFrozen: frozenDates.includes(todayYmd),
  };
}

export function computeStreakWithFreezes(
  sessions: FocusSession[],
  restState: RestDayFreezeState | null | undefined,
  referenceDate: Date = new Date()
): number {
  const activeDates = new Set<string>();
  for (const s of sessions) {
    if (s.veliOnayDurumu === 'reddedildi') continue;
    if ((s.gerceklesenSure ?? 0) <= 0) continue;
    const d = new Date(s.bitisZamani || s.baslangicZamani);
    if (!Number.isNaN(d.getTime())) {
      activeDates.add(toYmdLocal(d));
    }
  }
  const frozenSet = new Set(Array.isArray(restState?.frozenDates) ? restState.frozenDates : []);

  let streak = 0;
  for (let offset = 0; offset < 60; offset += 1) {
    const d = new Date(referenceDate);
    d.setDate(referenceDate.getDate() - offset);
    const ymd = toYmdLocal(d);
    if (activeDates.has(ymd)) {
      streak += 1;
    } else if (frozenSet.has(ymd)) {
      // Dinlenme günü seriyi kırmaz (dondurur)
      continue;
    } else if (offset === 0) {
      // Bugün henüz çalışılmadıysa düne kadar olan seriyi koru
      continue;
    } else {
      break;
    }
  }
  return streak;
}

export function activateRestDayFreezeInBlocks(params: {
  blocks: StudyBlock[];
  restState?: RestDayFreezeState | null;
  busyWindows?: FamilyBusyWindow[];
  reason?: string;
  referenceDate?: Date;
}): {
  nextRestState: RestDayFreezeState;
  shiftedBlocks: StudyBlock[];
  shiftedCount: number;
  alreadyActive: boolean;
  quotaExceeded: boolean;
} {
  const {
    blocks,
    restState,
    busyWindows = [],
    reason,
    referenceDate = new Date(),
  } = params;
  const todayYmd = toYmdLocal(referenceDate);
  const status = getRemainingWeeklyRestDays(restState, referenceDate);

  const existingFrozen = Array.isArray(restState?.frozenDates) ? restState.frozenDates : [];
  if (status.isTodayFrozen) {
    return {
      nextRestState: {
        frozenDates: existingFrozen,
        weeklyQuota: status.quota,
        lastActivatedDate: restState?.lastActivatedDate ?? todayYmd,
        reason: restState?.reason ?? reason ?? null,
      },
      shiftedBlocks: [],
      shiftedCount: 0,
      alreadyActive: true,
      quotaExceeded: false,
    };
  }

  if (status.remaining <= 0) {
    return {
      nextRestState: {
        frozenDates: existingFrozen,
        weeklyQuota: status.quota,
        lastActivatedDate: restState?.lastActivatedDate ?? null,
        reason: restState?.reason ?? null,
      },
      shiftedBlocks: [],
      shiftedCount: 0,
      alreadyActive: false,
      quotaExceeded: true,
    };
  }

  const todaysPending = blocks.filter((b) => {
    if (b.durum !== 'bekliyor' && b.durum !== 'kurtarildi') return false;
    const d = new Date(b.baslangicZamani);
    return !Number.isNaN(d.getTime()) && toYmdLocal(d) === todayYmd;
  });

  const nonTodayBlocks = blocks.filter(
    (b) => !todaysPending.some((tp) => tp.blockId === b.blockId)
  );
  const accumulatedBlocks = [...nonTodayBlocks];
  const shiftedBlocks: StudyBlock[] = [];

  for (let i = 0; i < todaysPending.length; i += 1) {
    const blk = todaysPending[i];
    const nextSlot = pickSlotAvoidingFamilyWindows({
      existingBlocks: accumulatedBlocks,
      busyWindows,
      durationDk: blk.sureDk || 40,
      minDayOffset: 1 + Math.floor(i / 2),
      preferredHour: new Date(blk.baslangicZamani).getHours() || 17,
      referenceDate,
    });
    const updated: StudyBlock = {
      ...blk,
      baslangicZamani: nextSlot.toISOString(),
      durum: 'kurtarildi',
      konuNotu: blk.konuNotu
        ? `${blk.konuNotu} (Dinlenme günü sonrası kaydırıldı)`
        : 'Dinlenme günü sonrası kaydırıldı',
    };
    shiftedBlocks.push(updated);
    accumulatedBlocks.push(updated);
  }

  const nextRestState: RestDayFreezeState = {
    frozenDates: Array.from(new Set([...existingFrozen, todayYmd])).slice(-16),
    weeklyQuota: status.quota,
    lastActivatedDate: todayYmd,
    reason: reason?.trim() || 'Zihinsel toparlanma & dinlenme günü',
  };

  return {
    nextRestState,
    shiftedBlocks,
    shiftedCount: shiftedBlocks.length,
    alreadyActive: false,
    quotaExceeded: false,
  };
}

// ---------------------------------------------------------------------------
// ÖĞRENCİ #2: Deneme–Müfredat–Program Otomatik Köprüsü
// ---------------------------------------------------------------------------
export function buildExamCurriculumBridge(params: {
  trialExams: TrialExamRecord[];
  curriculumStatus: Record<string, CurriculumTopicStatus>;
  sinifDuzeyi?: string;
  hedefSinav?: string;
}): {
  latestExamTitle: string | null;
  targetSubjects: Array<{ dersAdi: string; net: number }>;
  items: ExamCurriculumBridgeItem[];
} {
  const { trialExams, curriculumStatus, sinifDuzeyi, hedefSinav } = params;
  const summary = summarizeTrialExams(trialExams);
  const catalog = getCurriculumCatalogForProfile(sinifDuzeyi, hedefSinav);

  if (!summary.latestExam) {
    return { latestExamTitle: null, targetSubjects: [], items: [] };
  }

  const sortedSubjects = [...summary.latestExam.dersSonuclari]
    .sort((a, b) => a.net - b.net)
    .slice(0, 3);
  const netBySubj = new Map<string, number>();
  for (const s of summary.latestExam.dersSonuclari) {
    netBySubj.set(normalizeSubject(s.dersAdi), s.net);
  }

  const statusPriority: Record<CurriculumTopicStatus, number> = {
    tekrar_gerekli: 0,
    calisiliyor: 1,
    baslanmadi: 2,
    tamamlandi: 3,
  };

  const candidates: Array<ExamCurriculumBridgeItem & { rank: number }> = [];
  for (const topic of catalog.topics) {
    const status = curriculumStatus[topic.id] ?? 'baslanmadi';
    if (status === 'tamamlandi') continue;

    const topicSubjKey = normalizeSubject(topic.dersAdi);
    const matchedScore = sortedSubjects.find(
      (s) =>
        normalizeSubject(s.dersAdi) === topicSubjKey ||
        topicSubjKey.includes(normalizeSubject(s.dersAdi)) ||
        normalizeSubject(s.dersAdi).includes(topicSubjKey)
    );
    if (!matchedScore) continue;

    const net = netBySubj.get(normalizeSubject(matchedScore.dersAdi)) ?? matchedScore.net;
    const isWeakest =
      summary.weakestSubject &&
      normalizeSubject(summary.weakestSubject) === normalizeSubject(matchedScore.dersAdi);

    candidates.push({
      topicId: topic.id,
      dersAdi: topic.dersAdi,
      konu: topic.konu,
      currentStatus: status,
      latestSubjectNet: net,
      recommendedDurationDk: status === 'tekrar_gerekli' ? 40 : 45,
      priorityReason: isWeakest
        ? `Son denemedeki en düşük ders (${matchedScore.dersAdi}: ${net.toFixed(1)} net)`
        : `${matchedScore.dersAdi} net artışı için öncelikli konu (${net.toFixed(1)} net)`,
      rank: (isWeakest ? 0 : 10) + statusPriority[status] * 2 + Math.max(0, net),
    });
  }

  candidates.sort((a, b) => a.rank - b.rank);

  return {
    latestExamTitle: summary.latestExam.sinavAdi,
    targetSubjects: sortedSubjects.map((s) => ({ dersAdi: s.dersAdi, net: s.net })),
    items: candidates.slice(0, 4).map(({ rank: _rank, ...item }) => item),
  };
}

// ---------------------------------------------------------------------------
// ÖĞRENCİ #3: Odak Sonu 10 sn Öz-Değerlendirme İstatistikleri
// ---------------------------------------------------------------------------
export function buildReflectionSummaryStats(reflections: FocusSelfReflection[]): {
  total: number;
  pekiCount: number;
  tekrarCount: number;
  zorlandimCount: number;
  latest?: FocusSelfReflection;
} {
  let pekiCount = 0;
  let tekrarCount = 0;
  let zorlandimCount = 0;
  for (const r of reflections) {
    if (r.rating === 'peki') pekiCount += 1;
    else if (r.rating === 'tekrar') tekrarCount += 1;
    else if (r.rating === 'zorlandim') zorlandimCount += 1;
  }
  return {
    total: reflections.length,
    pekiCount,
    tekrarCount,
    zorlandimCount,
    latest: reflections[0],
  };
}

// ---------------------------------------------------------------------------
// VELİ #4: Yargılamayan Veli İletişim Rehberi (Koçluk Kartları)
// ---------------------------------------------------------------------------
export function buildParentCoachingCards(student: ParentStudentSummary): ParentCoachingCard[] {
  const firstName = student.adSoyad.split(' ')[0] || 'Öğrenciniz';
  const cards: ParentCoachingCard[] = [];

  if ((student.kacirilanOturumSayisi ?? 0) > 0) {
    cards.push({
      id: 'coach-missed-blocks',
      signalLabel: `${student.kacirilanOturumSayisi} kaçırılan blok tespit edildi`,
      tone: 'amber',
      sayThis: `"Bugün bazı planlar aksamış görünüyor; istersen kalan tek önemli başlığı seçip kısa 25 dakikalık bir blokla telafi edebiliriz."`,
      avoidThis: `"Yine programı aksatmışsın, böyle giderse hedeflerine yetişemezsin!"`,
      rationale:
        'Suçlayıcı dil savunma ve erteleme tepkisi doğurur; küçük, seçilebilir hedef duygusal yükü azaltır.',
      suggestedCheerText: `${firstName}, planın aksadığı günlerde bile küçük bir 25 dakikalık başlangıç yeterli. Yanındayım.`,
    });
  }

  if (student.dikkatTrendi === 'artiyor' || (student.toplamDikkatUyarisi ?? 0) >= 3) {
    cards.push({
      id: 'coach-distraction',
      signalLabel: 'Dikkat uyarısı artışı gözlemlendi',
      tone: 'sky',
      sayThis: `"Masa başında dikkatinin dağıldığını fark ettim; telefonu yan odaya bırakıp 25 dakikalık kısa odak seti denemeni ister misin?"`,
      avoidThis: `"Sürekli telefona bakıyorsun, hiç odaklanamıyorsun!"`,
      rationale:
        'Sorunu karakter eleştirisi yerine ortam düzenlemesine çevirmek iş birliğini kolaylaştırır.',
      suggestedCheerText: `${firstName}, ortamını sadeleştirip kısa bir odak turu denemeye ne dersin? İstersen sonra birlikte mola verelim.`,
    });
  }

  const nextExam = student.yaklasanSinavlar?.[0];
  if (nextExam && nextExam.daysLeft <= 10) {
    cards.push({
      id: 'coach-exam-calm',
      signalLabel: `${nextExam.baslik} · ${nextExam.daysLeft} gün kaldı`,
      tone: 'sky',
      sayThis: `"${nextExam.baslik} yaklaşırken sonucun ne olacağından çok bu hafta tamamladığın hazırlık adımlarını önemsiyorum. İhtiyacın olan bir destek var mı?"`,
      avoidThis: `"Sınav çok yaklaştı, bu netlerle kesin zorlanacaksın, hemen daha çok çalış!"`,
      rationale: 'Performans kaygısı arttığında ebeveynin sakin güveni çalışma belleğini korur.',
      suggestedCheerText: `${firstName}, ${nextExam.baslik} öncesi attığın her düzenli adım çok değerli. Kendine güvenebilirsin.`,
    });
  }

  if ((student.haftalikHedefTamamlanmaYuzdesi ?? 0) >= 65 || student.tamamlananOturumSayisi >= 3) {
    cards.push({
      id: 'coach-praise-effort',
      signalLabel: `Haftalık hedefin %${student.haftalikHedefTamamlanmaYuzdesi ?? 0}'i tamamlandı`,
      tone: 'emerald',
      sayThis: `"Bu hafta ${student.tamamlananOturumSayisi} oturumda gösterdiğin istikrarı fark ettim; özellikle zorlandığın halde masada kalman çok değerli."`,
      avoidThis: `"Bu zaten yapman gereken şey, daha yüksek olmalıydı."`,
      rationale: 'Sadece sonucu değil çabayı ve istikrarı övmek içsel motivasyonu güçlendirir.',
      suggestedCheerText: `${firstName}, bu haftaki düzenli çalışman ve emeğinle gurur duyuyorum!`,
    });
  }

  if (cards.length === 0) {
    cards.push({
      id: 'coach-general-check',
      signalLabel: 'Haftalık denge & iletişim önerisi',
      tone: 'emerald',
      sayThis: `"Bu hafta çalıştığın konularda en çok hangisi kafana takıldı? Beraber kısa bir kahve molasında dinlemek isterim."`,
      avoidThis: `"Bugün kaç saat çalıştın, kaç soru çözdün?"`,
      rationale: 'Sorgulayıcı soru yerine meraklı ve açık sohbet öğrencinin desteğe açık olmasını sağlar.',
      suggestedCheerText: `${firstName}, bugün emeğin için teşekkürler; küçük adımlar büyük fark yaratır.`,
    });
  }

  return cards.slice(0, 3);
}

// ---------------------------------------------------------------------------
// VELİ #5: Kademeli Özerklik / Güven Seviyesi Modu
// ---------------------------------------------------------------------------
export const AUTONOMY_LEVEL_CONFIG: Record<
  ParentAutonomyLevel,
  {
    label: string;
    shortBadge: string;
    requireParentFocusApproval: boolean;
    description: string;
    studentBannerText: string;
  }
> = {
  rehberli: {
    label: 'Rehberli Takip',
    shortBadge: 'Rehberli (Sıkı Onay)',
    requireParentFocusApproval: true,
    description:
      'Öğrenci odak oturumunu bitirirken veli onayı veya 5 dk sonunda doğrulama testi gerekir. Başlangıç rutini kurarken önerilir.',
    studentBannerText: 'Veli modu: Rehberli · Oturum bitişlerinde veli/doğrulama onayı aktif.',
  },
  dengeli: {
    label: 'Dengeli Güven',
    shortBadge: 'Dengeli (Esnek Onay)',
    requireParentFocusApproval: false,
    description:
      'Normal odak tamamlamalarında öğrenciye tam güven tanınır; yalnızca erken bitirme/öz-değerlendirme ve haftalık sözleşme özeti takip edilir.',
    studentBannerText: 'Veli modu: Dengeli Güven · Oturumlarını doğrudan tamamlayabilirsin.',
  },
  ozgur: {
    label: 'Özgür Öz-Yönetim',
    shortBadge: 'Özgür (Tam Özerklik)',
    requireParentFocusApproval: false,
    description:
      'Yüksek istikrar gösteren öğrenciler için tam özerklik: veli mikro onay yerine yalnızca haftalık özet ve kutlamalara odaklanır.',
    studentBannerText: 'Veli modu: Özgür Öz-Yönetim · Planını kendi ritminde yönetiyorsun.',
  },
};

export function resolveApprovalFromAutonomyLevel(level: ParentAutonomyLevel): boolean {
  return AUTONOMY_LEVEL_CONFIG[level].requireParentFocusApproval;
}

// ---------------------------------------------------------------------------
// VELİ #6: Çakışma Önleyici Aile Takvimi Penceresi
// ---------------------------------------------------------------------------
function parseHhMmToMinutes(hhmm: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function isSlotInFamilyBusyWindow(
  startDate: Date,
  durationDk: number,
  busyWindows: FamilyBusyWindow[]
): FamilyBusyWindow | null {
  if (!Array.isArray(busyWindows) || busyWindows.length === 0) return null;
  if (Number.isNaN(startDate.getTime())) return null;

  const dayMon0 = (startDate.getDay() + 6) % 7; // 0 = Pazartesi .. 6 = Pazar
  const slotStartMin = startDate.getHours() * 60 + startDate.getMinutes();
  const slotEndMin = slotStartMin + Math.max(15, durationDk);

  for (const win of busyWindows) {
    if (win.dayOfWeek !== 'all' && win.dayOfWeek !== dayMon0) continue;
    const winStart = parseHhMmToMinutes(win.startTime);
    const winEnd = parseHhMmToMinutes(win.endTime);
    if (winStart === null || winEnd === null || winEnd <= winStart) continue;
    if (slotStartMin < winEnd && slotEndMin > winStart) {
      return win;
    }
  }
  return null;
}

export function findFamilyBusyConflicts(
  blocks: Array<{
    blockId: number;
    dersAdi: string;
    baslangicZamani: string;
    sureDk: number;
    durum: string;
  }>,
  busyWindows: FamilyBusyWindow[]
): FamilyBusyConflict[] {
  if (!Array.isArray(busyWindows) || busyWindows.length === 0) return [];
  const conflicts: FamilyBusyConflict[] = [];
  for (const blk of blocks) {
    if (blk.durum === 'tamamlandi' || blk.durum === 'atlandi') continue;
    const start = new Date(blk.baslangicZamani);
    const matched = isSlotInFamilyBusyWindow(start, blk.sureDk || 45, busyWindows);
    if (matched) {
      conflicts.push({
        blockId: blk.blockId,
        dersAdi: blk.dersAdi,
        baslangicZamani: blk.baslangicZamani,
        windowId: matched.id,
        windowLabel: matched.label,
        windowRange: `${matched.startTime}-${matched.endTime}`,
      });
    }
  }
  return conflicts;
}

export function pickSlotAvoidingFamilyWindows(params: {
  existingBlocks: StudyBlock[];
  busyWindows: FamilyBusyWindow[];
  durationDk: number;
  minDayOffset?: number;
  preferredHour?: number;
  referenceDate?: Date;
}): Date {
  const {
    existingBlocks,
    busyWindows,
    durationDk,
    minDayOffset = 0,
    preferredHour = 17,
    referenceDate = new Date(),
  } = params;

  const durationMs = Math.max(15, durationDk) * 60000;
  const activeIntervals = existingBlocks
    .filter((b) => b.durum !== 'atlandi')
    .map((b) => {
      const startMs = new Date(b.baslangicZamani).getTime();
      return { startMs, endMs: startMs + Math.max(15, b.sureDk || 45) * 60000 };
    })
    .filter((x) => Number.isFinite(x.startMs) && Number.isFinite(x.endMs));

  const candidateHours = Array.from(
    new Set([preferredHour, 16, 17, 18, 19, 20, 21, 15, 14, 10, 11])
  ).filter((h) => h >= 8 && h <= 22);

  for (let d = minDayOffset; d <= minDayOffset + 6; d += 1) {
    const dayDate = new Date(referenceDate);
    dayDate.setDate(referenceDate.getDate() + d);
    const minHourToday = d === 0 ? Math.min(21, referenceDate.getHours() + 1) : 8;

    for (const h of candidateHours) {
      if (h < minHourToday) continue;
      const cand = new Date(dayDate);
      cand.setHours(h, 0, 0, 0);
      const startMs = cand.getTime();
      const endMs = startMs + durationMs;
      const overlapsBlock = activeIntervals.some(
        (iv) => startMs < iv.endMs && endMs > iv.startMs
      );
      if (overlapsBlock) continue;
      if (isSlotInFamilyBusyWindow(cand, durationDk, busyWindows)) continue;
      return cand;
    }
  }

  const fallback = new Date(referenceDate);
  fallback.setDate(referenceDate.getDate() + Math.max(1, minDayOffset));
  fallback.setHours(preferredHour, 0, 0, 0);
  return fallback;
}

// ---------------------------------------------------------------------------
// VELİ #7: Kilometre Taşı Kutlamaları & Ortak Aile Etkinliği Ödül Şablonları
// ---------------------------------------------------------------------------
export const FAMILY_ACTIVITY_REWARD_TEMPLATES: Array<{
  id: string;
  title: string;
  requiredXp: number;
  tag: string;
}> = [
  {
    id: 'tpl-cinema',
    title: 'Birlikte Sinema & Kahve Akşamı',
    requiredXp: 200,
    tag: 'Ortak Etkinlik',
  },
  {
    id: 'tpl-boardgame',
    title: 'Aile Masa Oyunu & Atıştırmalık Gecesi',
    requiredXp: 150,
    tag: 'Ev İçi',
  },
  {
    id: 'tpl-dinner',
    title: 'Seçtiğin Restoranda Aile Yemeği',
    requiredXp: 350,
    tag: 'Büyük Ödül',
  },
  {
    id: 'tpl-outdoor',
    title: 'Hafta Sonu Doğa Yürüyüşü & Piknik',
    requiredXp: 250,
    tag: 'Hafta Sonu',
  },
];

export function computeFamilyMilestones(params: {
  completedSessionsCount: number;
  weeklyTargetPct: number;
  xpTotal: number;
  streakDays: number;
  celebratedIds?: string[];
}): FamilyMilestoneItem[] {
  const celebrated = new Set(params.celebratedIds ?? []);
  return [
    {
      id: 'ms-streak-3',
      title: '3 Gün Kesintisiz Seri',
      description: '3 gün boyunca ritmini koruyarak düzenli odak oturumu tamamladı.',
      progressText: `${Math.min(3, params.streakDays)}/3 gün`,
      achieved: params.streakDays >= 3,
      celebrated: celebrated.has('ms-streak-3'),
    },
    {
      id: 'ms-blocks-5',
      title: '5+ Tamamlanan Odak Bloğu',
      description: 'Hafta içinde en az 5 odak oturumunu başarıyla bitirdi.',
      progressText: `${Math.min(5, params.completedSessionsCount)}/5 oturum`,
      achieved: params.completedSessionsCount >= 5,
      celebrated: celebrated.has('ms-blocks-5'),
    },
    {
      id: 'ms-weekly-100',
      title: 'Haftalık Hedef %100',
      description: 'Aile sözleşmesindeki haftalık odak dakika hedefini yakaladı.',
      progressText: `%${Math.min(100, params.weeklyTargetPct)}`,
      achieved: params.weeklyTargetPct >= 100,
      celebrated: celebrated.has('ms-weekly-100'),
    },
    {
      id: 'ms-xp-250',
      title: '250 XP İstikrar Rozeti',
      description: 'Toplam 250 XP biriktirerek ortak aile ödüllerine yaklaştı.',
      progressText: `${params.xpTotal}/250 XP`,
      achieved: params.xpTotal >= 250,
      celebrated: celebrated.has('ms-xp-250'),
    },
  ];
}

// ---------------------------------------------------------------------------
// ÖĞRETMEN #9: Ödev / Blok Gerçekçilik Kalibrasyonu
// ---------------------------------------------------------------------------
export function computeWorkloadCalibration(params: {
  plannedBlocks?: Array<{ sureDk: number; durum: string }>;
  dailyTargetDk?: number;
  proposedDurationDk: number;
  avgPilotWeeklyFocusDk?: number;
  avgCompletionRate?: number;
}): WorkloadCalibrationResult {
  const dailyCap = Math.max(60, Math.min(360, params.dailyTargetDk ?? 150));
  const weeklyCapacityDk = dailyCap * 7;
  const activeBlocks = (params.plannedBlocks ?? []).filter((b) => b.durum !== 'atlandi');
  const currentPlannedDk = activeBlocks.reduce(
    (sum, b) => sum + Math.max(0, Number(b.sureDk) || 0),
    0
  );
  const proposed = Math.max(15, Number(params.proposedDurationDk) || 45);
  const projectedWeeklyDk = currentPlannedDk + proposed;

  // Eğer öğrenci blok listesi verilmemişse sınıf pilot haftalık ortalama + önerilen süreyi kıyasla
  const effectiveProjected =
    params.plannedBlocks !== undefined
      ? projectedWeeklyDk
      : (params.avgPilotWeeklyFocusDk ?? 320) + proposed;

  const utilizationPct = Math.round((effectiveProjected / weeklyCapacityDk) * 100);
  const avgFocusCompletionRatio =
    typeof params.avgCompletionRate === 'number'
      ? Math.max(0.4, Math.min(1, params.avgCompletionRate / 100))
      : 0.78;

  const recommendedDurationDk =
    utilizationPct >= 95
      ? Math.max(20, Math.round((proposed * 0.65) / 5) * 5)
      : utilizationPct >= 75
      ? Math.max(25, Math.round((proposed * 0.8) / 5) * 5)
      : proposed;

  if (utilizationPct >= 95) {
    return {
      level: 'yuksek',
      weeklyCapacityDk,
      currentPlannedDk,
      projectedWeeklyDk: effectiveProjected,
      utilizationPct,
      avgFocusCompletionRatio,
      recommendedDurationDk,
      message: `Haftalık kapasite %${utilizationPct} doluluğa ulaşıyor. Öğrencide tükenme riskini azaltmak için bloğu ${recommendedDurationDk} dk olarak kalibre etmeniz önerilir.`,
    };
  }

  if (utilizationPct >= 75) {
    return {
      level: 'sinirda',
      weeklyCapacityDk,
      currentPlannedDk,
      projectedWeeklyDk: effectiveProjected,
      utilizationPct,
      avgFocusCompletionRatio,
      recommendedDurationDk,
      message: `Haftalık yoğunluk %${utilizationPct} seviyesinde. ${recommendedDurationDk} dk tempo ile tamamlanma oranı daha yüksek olur.`,
    };
  }

  return {
    level: 'uygun',
    weeklyCapacityDk,
    currentPlannedDk,
    projectedWeeklyDk: effectiveProjected,
    utilizationPct,
    avgFocusCompletionRatio,
    recommendedDurationDk: proposed,
    message: `Kapasite dengeli (%${utilizationPct} kullanım). ${proposed} dk blok gerçekçi ve sürdürülebilir görünüyor.`,
  };
}

// ---------------------------------------------------------------------------
// ÖĞRETMEN #11: Veli Görüşmesi 1 Sayfalık Özet Kartı
// ---------------------------------------------------------------------------
export function buildParentMeetingBrief(
  detail: TeacherStudentDetail,
  referenceDate: Date = new Date()
): ParentMeetingBrief {
  const weeklyTargetMin = Math.max(60, (detail.gunlukHedefDk || 150) * 7);
  const completedSubjectCounts = new Map<string, number>();
  for (const blk of detail.haftalikBloklar) {
    if (blk.durum === 'tamamlandi') {
      completedSubjectCounts.set(
        blk.dersAdi,
        (completedSubjectCounts.get(blk.dersAdi) ?? 0) + (blk.sureDk || 40)
      );
    }
  }
  const topSubjectEntry = Array.from(completedSubjectCounts.entries()).sort(
    (a, b) => b[1] - a[1]
  )[0];

  const examSummary = detail.sonDenemeOzeti
    ? `${detail.sonDenemeOzeti.sinavAdi} (${detail.sonDenemeOzeti.sinavTipi}): ${detail.sonDenemeOzeti.toplamNet} net${
        detail.sonDenemeOzeti.hedefNet ? ` / Hedef ${detail.sonDenemeOzeti.hedefNet} net` : ''
      }${detail.sonDenemeOzeti.zayifDers ? ` · Öncelik: ${detail.sonDenemeOzeti.zayifDers}` : ''}`
    : 'Henüz kayıtlı deneme sınavı sonucu bulunmuyor.';

  const strengthNote = topSubjectEntry
    ? `${topSubjectEntry[0]} dersinde ${topSubjectEntry[1]} dk tamamlanan odak ile yüksek devamlılık gösteriyor.`
    : detail.tamamlananBlokSayisi > 0
    ? `${detail.tamamlananBlokSayisi} odak bloğunu başarıyla tamamladı.`
    : 'Düzenli odak ritmini oluşturma aşamasında.';

  const weakTopicFromCurriculum = detail.mufredatOzeti?.sonKonular.find(
    (k) => k.durum === 'tekrar_gerekli'
  );
  const priorityFocusNote = weakTopicFromCurriculum
    ? `${weakTopicFromCurriculum.dersAdi} · "${weakTopicFromCurriculum.konu}" tekrar gerekli olarak işaretlendi.`
    : detail.sonDenemeOzeti?.zayifDers
    ? `${detail.sonDenemeOzeti.zayifDers} netlerini yükseltmek için haftada 2 kısa tekrar bloğu eklenebilir.`
    : detail.bekleyenBlokSayisi > 0
    ? `Bekleyen ${detail.bekleyenBlokSayisi} bloğun akşam erken saatlere alınması önerilir.`
    : 'Mevcut ders dengesi stabil.';

  const mistakeTrendNote = detail.yanlisKutusuOzeti
    ? `Yanlış Kutusunda ${detail.yanlisKutusuOzeti.toplamKart} soru var (${detail.yanlisKutusuOzeti.tekrariGelenKart} tekrar bekliyor, ${detail.yanlisKutusuOzeti.pekistirilenKart} pekiştirildi).`
    : 'Yanlış Kutusu kaydı bulunmuyor.';

  const homeSupportActions = [
    `Hafta içi 25-40 dakikalık kısa odak bloklarında telefonu çalışma alanının dışında tutmasını nazikçe destekleyin.`,
    detail.sonDenemeOzeti?.zayifDers
      ? `Hafta sonu programına ${detail.sonDenemeOzeti.zayifDers} için baskısız 1 telafi tekrar bloğu eklenebilir.`
      : 'Haftalık sözleşme hedefi tamamlandığında ortak bir aile etkinliği ile emeğini takdir edin.',
    `Görüşmede sonuç/puan kıyaslaması yerine haftalık çaba ve sürekliliği vurgulayın.`,
  ];

  const firstName = detail.adSoyad.split(' ')[0] || detail.adSoyad;
  const parentMessageDraft = `Merhaba, ${detail.adSoyad} için haftalık görüşme özeti: Bu hafta toplam ${detail.toplamOdakDakika} dk odaklandı ve ${detail.tamamlananBlokSayisi} bloğu tamamladı. Güçlü yönü: ${strengthNote} Öncelikli desteğimiz: ${priorityFocusNote} Evde kısa ve baskısız tekrar ortamıyla desteklemeniz çok faydalı olacaktır.`;

  return {
    studentId: detail.ogrenciUserId,
    studentName: detail.adSoyad,
    gradeAndExam: `${detail.sinifDuzeyi} · ${detail.hedefSinav}`,
    generatedDateLabel: referenceDate.toLocaleDateString('tr-TR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    }),
    weeklyFocusMin: detail.toplamOdakDakika,
    weeklyTargetMin,
    completedBlocksCount: detail.tamamlananBlokSayisi,
    pendingBlocksCount: detail.bekleyenBlokSayisi,
    curriculumProgressPct: detail.mufredatOzeti?.genelYuzde ?? 0,
    latestExamSummary: examSummary,
    strengthNote,
    priorityFocusNote,
    mistakeTrendNote,
    homeSupportActions,
    parentMessageDraft,
  };
}

export function buildParentMeetingBriefHtml(brief: ParentMeetingBrief): string {
  const esc = escapeHtml;
  const actionsHtml = brief.homeSupportActions
    .map((a) => `<li style="margin-bottom:6px;">${esc(a)}</li>`)
    .join('');

  return `<!doctype html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <title>Veli Görüşmesi Özeti - ${esc(brief.studentName)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 32px; line-height: 1.5; }
    .header { border-bottom: 2px solid #0284c7; padding-bottom: 12px; margin-bottom: 20px; display: flex; justify-content: space-between; align-items: flex-end; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 20px; }
    .kpi { border: 1px solid #cbd5e1; border-radius: 10px; padding: 10px 12px; background: #f8fafc; }
    .kpi-label { font-size: 11px; color: #475569; text-transform: uppercase; letter-spacing: 0.04em; }
    .kpi-val { font-size: 18px; font-weight: 700; margin-top: 4px; }
    .card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px 16px; margin-bottom: 12px; }
    h1 { margin: 0; font-size: 20px; }
    h2 { margin: 0 0 6px 0; font-size: 14px; color: #0369a1; }
    p { margin: 0; font-size: 13px; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1>Veli Görüşmesi Özet Kartı · ${esc(brief.studentName)}</h1>
      <p>${esc(brief.gradeAndExam)}</p>
    </div>
    <p style="color:#475569;">${esc(brief.generatedDateLabel)}</p>
  </div>
  <div class="grid">
    <div class="kpi"><div class="kpi-label">Haftalık Odak</div><div class="kpi-val">${brief.weeklyFocusMin} / ${brief.weeklyTargetMin} dk</div></div>
    <div class="kpi"><div class="kpi-label">Tamamlanan Blok</div><div class="kpi-val">${brief.completedBlocksCount}</div></div>
    <div class="kpi"><div class="kpi-label">Bekleyen Blok</div><div class="kpi-val">${brief.pendingBlocksCount}</div></div>
    <div class="kpi"><div class="kpi-label">Müfredat İlerlemesi</div><div class="kpi-val">%${brief.curriculumProgressPct}</div></div>
  </div>
  <div class="card"><h2>Deneme Performansı</h2><p>${esc(brief.latestExamSummary)}</p></div>
  <div class="card"><h2>Güçlü Yön & İstikrar</h2><p>${esc(brief.strengthNote)}</p></div>
  <div class="card"><h2>Öncelikli Gelişim Alanı</h2><p>${esc(brief.priorityFocusNote)}</p><p style="margin-top:6px;color:#475569;">${esc(brief.mistakeTrendNote)}</p></div>
  <div class="card"><h2>Evde Destek Önerileri</h2><ul style="margin:6px 0 0 18px;padding:0;font-size:13px;">${actionsHtml}</ul></div>
</body>
</html>`;
}
