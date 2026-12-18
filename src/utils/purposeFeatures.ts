// src/utils/purposeFeatures.ts
// TimeCoach AI amaca uygun yeni özelliklerin saf mantık modülü:
// 1) Kişisel Biyolojik Ritim Haritası & Saat Kalibrasyonu
// 2) Odak Sonu 30 sn Feynman Özeti (Yerel Değerlendirme Yedeği)
// 3) "Bugün Kapasitem Düşük" Tek Tuşla Yumuşak Gün Modu
// 4) Yazılı / Deneme "Son 48 Saat" Akıllı Hazırlık Kapsülü
// 5) Öğrenci "Sessiz Durum Sinyali" Sabitleri
// 6) Aylık "Gelişim Hikâyesi" ve Kazanım Portfolyosu
// 7) Öğretmenler İçin Akran Eşleştirme / Sessiz Çalışma İkilisi Önerileri
// 8) Konu Bazlı "Soru Kaçırma Kök Neden" Radarı

import type {
  AcademicToolkitState,
  BiologicalRhythmCalibrationMove,
  BiologicalRhythmProfile,
  BiologicalRhythmSlot,
  ClassGroupSummary,
  ExamCalendarEvent,
  ExamCountdownCapsule,
  FeynmanEvaluationResult,
  FocusSession,
  MistakeCard,
  MistakeReason,
  MistakeRootCauseRadar,
  MistakeRootCauseSubjectStat,
  MonthlyPortfolioReport,
  SilentStudyPairRecommendation,
  SoftDayBlockUpdate,
  SoftDayPlanResult,
  StudentQuietSignalType,
  StudyBlock,
  UserProfile,
} from '../types/timecoach.ts';
import {
  MISTAKE_REASON_LABELS,
  isMistakeReviewDue,
  summarizeTrialExams,
  toYmdLocal,
} from './academicFeatures.ts';
import type { PeerStudentRecord } from './crossRoleSync.ts';

function hasSlotCollision(
  existingBlocks: Array<{ baslangicZamani: string; sureDk: number }>,
  candidateStartIso: string,
  durationDk: number
): boolean {
  const candStartMs = new Date(candidateStartIso).getTime();
  if (!Number.isFinite(candStartMs)) return false;
  const candEndMs = candStartMs + durationDk * 60_000;
  for (const blk of existingBlocks) {
    const blkStartMs = new Date(blk.baslangicZamani).getTime();
    if (!Number.isFinite(blkStartMs)) continue;
    const blkEndMs = blkStartMs + Math.max(15, blk.sureDk || 45) * 60_000;
    if (candStartMs < blkEndMs + 10 * 60_000 && candEndMs + 10 * 60_000 > blkStartMs) {
      return true;
    }
  }
  return false;
}

// ---------------------------------------------------------------------------
// 1) Kişisel Biyolojik Ritim Haritası & Saat Kalibrasyonu
// ---------------------------------------------------------------------------

const HEAVY_SUBJECT_KEYWORDS = [
  'matematik',
  'fizik',
  'kimya',
  'geometri',
  'tyt',
  'ayt',
  'fen',
  'problemler',
];

function isHeavyCognitiveSubject(subject: string): boolean {
  const lower = (subject || '').toLocaleLowerCase('tr-TR');
  return HEAVY_SUBJECT_KEYWORDS.some((kw) => lower.includes(kw));
}

function formatHourRangeLabel(hour: number): string {
  const clamped = Math.max(0, Math.min(23, Math.floor(hour)));
  const start = `${String(clamped).padStart(2, '0')}:00`;
  const end = `${String((clamped + 1) % 24).padStart(2, '0')}:00`;
  return `${start}–${end}`;
}

export function buildBiologicalRhythmProfile(
  sessions: FocusSession[],
  blocks: StudyBlock[],
  referenceDate: Date = new Date()
): BiologicalRhythmProfile {
  const buckets = new Map<
    number,
    { sessionsCount: number; focusedMinutes: number; warningsCount: number; earlyStopCount: number }
  >();

  for (const s of sessions) {
    const startMs = new Date(s.baslangicZamani).getTime();
    if (!Number.isFinite(startMs)) continue;
    const hour = new Date(startMs).getHours();
    const curr = buckets.get(hour) ?? {
      sessionsCount: 0,
      focusedMinutes: 0,
      warningsCount: 0,
      earlyStopCount: 0,
    };
    curr.sessionsCount += 1;
    curr.focusedMinutes += Math.max(0, Number(s.gerceklesenSure) || 0);
    curr.warningsCount += Math.max(0, Number(s.engellenenUygulamaSayisi) || 0);
    const isEarlyStop =
      Boolean(s.kesintiNedeni && s.kesintiNedeni.trim().length > 0) ||
      (s.hedefSureDk > 0 && s.gerceklesenSure < s.hedefSureDk * 0.7);
    if (isEarlyStop) curr.earlyStopCount += 1;
    buckets.set(hour, curr);
  }

  const slots: BiologicalRhythmSlot[] = Array.from(buckets.entries())
    .map(([startHour, agg]) => {
      const avgMin = agg.sessionsCount > 0 ? agg.focusedMinutes / agg.sessionsCount : 0;
      const warnPenalty = agg.warningsCount * 11;
      const earlyPenalty = agg.earlyStopCount * 14;
      const score = Math.max(
        10,
        Math.min(100, Math.round(52 + Math.min(44, avgMin * 0.85) - warnPenalty - earlyPenalty))
      );
      return {
        startHour,
        label: formatHourRangeLabel(startHour),
        sessionsCount: agg.sessionsCount,
        focusedMinutes: agg.focusedMinutes,
        warningsCount: agg.warningsCount,
        earlyStopCount: agg.earlyStopCount,
        efficiencyScore: score,
      };
    })
    .sort((a, b) => a.startHour - b.startHour);

  const unlocked = sessions.length >= 2 && slots.length >= 1;

  if (!unlocked) {
    return {
      unlocked: false,
      totalSessionsAnalyzed: sessions.length,
      peakWindowLabel: '16:00–18:00 (Başlangıç tahmini)',
      peakHours: [16, 17],
      riskWindowLabel: null,
      riskHours: [],
      slots,
      recommendedMoves: [],
      summaryText:
        'Biyolojik ritim haritanı kişiselleştirmek için en az 2 odak oturumu kaydet. Şimdilik varsayılan öğleden sonra penceresi referans alınıyor.',
    };
  }

  const sortedByEfficiency = [...slots].sort((a, b) => {
    if (b.efficiencyScore !== a.efficiencyScore) return b.efficiencyScore - a.efficiencyScore;
    return b.focusedMinutes - a.focusedMinutes;
  });

  const peakSlots = sortedByEfficiency.slice(0, Math.min(2, sortedByEfficiency.length));
  const peakHours = peakSlots.map((s) => s.startHour);
  const peakWindowLabel = peakSlots.map((s) => s.label).join(' · ');

  const riskSlots = [...slots]
    .filter(
      (s) =>
        !peakHours.includes(s.startHour) &&
        (s.efficiencyScore <= 64 || s.warningsCount > 0 || s.earlyStopCount > 0)
    )
    .sort((a, b) => a.efficiencyScore - b.efficiencyScore)
    .slice(0, 2);

  const riskHours = riskSlots.map((s) => s.startHour);
  const riskWindowLabel = riskSlots.length > 0 ? riskSlots.map((s) => s.label).join(' · ') : null;

  const recommendedMoves = computeRhythmCalibrationMoves(
    blocks,
    peakHours,
    riskHours,
    referenceDate
  );

  const summaryText =
    riskWindowLabel
      ? `Odak verilerine göre en verimli penceren ${peakWindowLabel}. ${riskWindowLabel} aralığında dikkat bölünmesi arttığı için ağır sayısal dersleri verimli saatlere kaydırabiliriz.`
      : `Odak verilerine göre en güçlü penceren ${peakWindowLabel} (ortalama verim %${peakSlots[0].efficiencyScore}). Ağır derslerini bu dilime toplamak yükünü hafifletir.`;

  return {
    unlocked: true,
    totalSessionsAnalyzed: sessions.length,
    peakWindowLabel,
    peakHours,
    riskWindowLabel,
    riskHours,
    slots,
    recommendedMoves,
    summaryText,
  };
}

function computeRhythmCalibrationMoves(
  blocks: StudyBlock[],
  peakHours: number[],
  riskHours: number[],
  referenceDate: Date
): BiologicalRhythmCalibrationMove[] {
  if (peakHours.length === 0) return [];
  const nowMs = referenceDate.getTime();
  const pendingFuture = blocks
    .filter((b) => {
      if (b.durum !== 'bekliyor') return false;
      const startMs = new Date(b.baslangicZamani).getTime();
      return Number.isFinite(startMs) && startMs >= nowMs - 30 * 60000;
    })
    .sort(
      (a, b) => new Date(a.baslangicZamani).getTime() - new Date(b.baslangicZamani).getTime()
    );

  const workingBlocks = blocks.map((b) => ({ ...b }));
  const moves: BiologicalRhythmCalibrationMove[] = [];

  for (const blk of pendingFuture) {
    if (moves.length >= 4) break;
    if (!isHeavyCognitiveSubject(blk.dersAdi)) continue;
    const oldStart = new Date(blk.baslangicZamani);
    const oldHour = oldStart.getHours();
    if (peakHours.includes(oldHour)) continue;

    // Risk saatindeyse veya verimsiz akşam saatindeyse (örn >=21) kalibre et
    const isRisky = riskHours.includes(oldHour) || oldHour >= 21 || oldHour < 9;
    if (!isRisky && riskHours.length > 0) continue;

    let chosenIso: string | null = null;
    for (const targetHour of peakHours) {
      const candidate = new Date(oldStart);
      candidate.setHours(targetHour, 0, 0, 0);
      if (candidate.getTime() < nowMs + 15 * 60000) continue;
      const candidateIso = candidate.toISOString();
      const collision = hasSlotCollision(
        workingBlocks.filter((w) => w.blockId !== blk.blockId),
        candidateIso,
        blk.sureDk
      );
      if (!collision) {
        chosenIso = candidateIso;
        break;
      }
    }

    if (!chosenIso) continue;
    const targetIdx = workingBlocks.findIndex((w) => w.blockId === blk.blockId);
    if (targetIdx >= 0) {
      workingBlocks[targetIdx] = { ...workingBlocks[targetIdx], baslangicZamani: chosenIso };
    }
    const newStart = new Date(chosenIso);
    const fmt = (d: Date) =>
      `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    moves.push({
      blockId: blk.blockId,
      dersAdi: blk.dersAdi,
      konuNotu: blk.konuNotu ?? '',
      fromIso: blk.baslangicZamani,
      toIso: chosenIso,
      fromLabel: `${toYmdLocal(oldStart)} ${fmt(oldStart)}`,
      toLabel: `${toYmdLocal(newStart)} ${fmt(newStart)}`,
      reason: `${blk.dersAdi} yüksek bilişsel yük gerektirdiği için verimli ${formatHourRangeLabel(
        newStart.getHours()
      )} dilimine taşındı.`,
    });
  }

  return moves;
}

// ---------------------------------------------------------------------------
// 2) Odak Sonu "30 Saniyelik Feynman Özeti" — Yerel Değerlendirme Yedeği
// ---------------------------------------------------------------------------

export function evaluateFeynmanSummaryHeuristic(params: {
  subject: string;
  topic?: string | null;
  summaryText: string;
}): FeynmanEvaluationResult {
  const clean = params.summaryText.trim();
  const topicLabel = params.topic?.trim() || 'Genel Tekrar';
  const words = clean.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  const hasCauseConnector =
    /(çünkü|bu yüzden|dolayısıyla|sonuç olarak|yani|örneğin|böylece|eğer|ise|formül|kural)/i.test(
      clean
    );

  const rawScore =
    45 +
    Math.min(35, wordCount * 1.4) +
    (hasCauseConnector ? 12 : 0) +
    (clean.length >= 60 ? 5 : 0);
  const clarityScore = Math.max(35, Math.min(98, Math.round(rawScore)));
  const xpAwarded = clarityScore >= 75 ? 20 : 15;

  const strengths =
    wordCount >= 18
      ? `Ana fikri kendi cümlelerinle akıcı biçimde toparlamışsın (${wordCount} kelime).`
      : 'Temel kavramı kısa ve öz bir çerçevede yakalamışsın.';

  const missingHint = hasCauseConnector
    ? `Kısa bir sayısal veya somut örnek ekleyerek "${topicLabel}" bilgisini kalıcı hale getirebilirsin.`
    : `"Neden böyle oluyor?" sorusunu tek bir "çünkü ..." cümlesiyle bağlamak hatırlamayı %40 güçlendirir.`;

  return {
    subject: params.subject,
    topic: topicLabel,
    clarityScore,
    strengths,
    missingHint,
    encouragement: `Harika aktif hatırlama pratiği! +${xpAwarded} XP kazandın.`,
    xpAwarded,
    source: 'heuristic',
  };
}

// ---------------------------------------------------------------------------
// 3) "Bugün Kapasitem Düşük" Tek Tuşla Yumuşak Gün Modu
// ---------------------------------------------------------------------------

export function computeSoftDayPlan(
  blocks: StudyBlock[],
  referenceDate: Date = new Date()
): SoftDayPlanResult {
  const todayKey = toYmdLocal(referenceDate);
  const pendingToday = blocks
    .filter(
      (b) => b.durum === 'bekliyor' && toYmdLocal(new Date(b.baslangicZamani)) === todayKey
    )
    .sort(
      (a, b) => new Date(a.baslangicZamani).getTime() - new Date(b.baslangicZamani).getTime()
    );

  if (pendingToday.length === 0) {
    return {
      dateKey: todayKey,
      affectedCount: 0,
      originalTotalMin: 0,
      newTodayMin: 0,
      shiftedOutMin: 0,
      updates: [],
      summaryText: 'Bugün için bekleyen çalışma bloğu bulunmuyor; programın zaten hafif.',
    };
  }

  const originalTotalMin = pendingToday.reduce((sum, b) => sum + Math.max(0, b.sureDk), 0);
  const workingBlocks = blocks.map((b) => ({ ...b }));
  const updates: SoftDayBlockUpdate[] = [];
  let newTodayMin = 0;
  let shiftedOutMin = 0;

  // İlk 2 blok bugün %50 hafifletilmiş mikro blok olarak kalır (min 20, max 30 dk);
  // kalanlar sonraki 1-3 gün içindeki boş slotlara nazikçe aktarılır.
  const keepTodayLimit = pendingToday.length === 1 ? 1 : 2;
  const candidateHours = [16, 17, 18, 19, 15, 20, 10, 11];

  pendingToday.forEach((blk, idx) => {
    const rawNote = blk.konuNotu ?? '';
    const cleanNote = rawNote.replace(/^\[Yumuşak Mod\]\s*/i, '').trim();
    if (idx < keepTodayLimit) {
      const targetDuration = Math.max(20, Math.min(30, Math.round((blk.sureDk * 0.5) / 5) * 5));
      newTodayMin += targetDuration;
      if (targetDuration < blk.sureDk || !rawNote.startsWith('[Yumuşak Mod]')) {
        updates.push({
          blockId: blk.blockId,
          dersAdi: blk.dersAdi,
          konuNotu: `[Yumuşak Mod] ${cleanNote || 'Hafif mikro tekrar'}`,
          action: 'compressed',
          oldStartIso: blk.baslangicZamani,
          newStartIso: blk.baslangicZamani,
          oldDurationMin: blk.sureDk,
          newDurationMin: targetDuration,
          reason: 'Bugünkü enerjiyi korumak için blok %50 hafifletildi.',
        });
      }
      return;
    }

    // Sonraki 1-3 gün içinde uygun boş slot ara
    const reducedDuration = Math.max(25, Math.min(45, Math.round((blk.sureDk * 0.8) / 5) * 5));
    let assignedIso: string | null = null;
    for (let dayOffset = 1; dayOffset <= 3 && !assignedIso; dayOffset++) {
      for (const hr of candidateHours) {
        const d = new Date(referenceDate);
        d.setDate(d.getDate() + dayOffset);
        d.setHours(hr, 0, 0, 0);
        const iso = d.toISOString();
        const clash = hasSlotCollision(
          workingBlocks.filter((w) => w.blockId !== blk.blockId),
          iso,
          reducedDuration
        );
        if (!clash) {
          assignedIso = iso;
          break;
        }
      }
    }

    if (!assignedIso) {
      const fallbackDay = new Date(referenceDate);
      fallbackDay.setDate(fallbackDay.getDate() + 1);
      fallbackDay.setHours(18 + (idx % 3), 0, 0, 0);
      assignedIso = fallbackDay.toISOString();
    }

    const wIdx = workingBlocks.findIndex((w) => w.blockId === blk.blockId);
    if (wIdx >= 0) {
      workingBlocks[wIdx] = {
        ...workingBlocks[wIdx],
        baslangicZamani: assignedIso,
        sureDk: reducedDuration,
      };
    }

    shiftedOutMin += blk.sureDk;
    updates.push({
      blockId: blk.blockId,
      dersAdi: blk.dersAdi,
      konuNotu: `[Yumuşak Mod] ${cleanNote || 'Sonraki güne ertelendi'}`,
      action: 'shifted',
      oldStartIso: blk.baslangicZamani,
      newStartIso: assignedIso,
      oldDurationMin: blk.sureDk,
      newDurationMin: reducedDuration,
      reason: 'Seriyi bozmadan yarın ve sonrası için dengeli yuvaya taşındı.',
    });
  });

  const summaryText =
    shiftedOutMin > 0
      ? `Bugünkü yük ${originalTotalMin} dk'dan ${newTodayMin} dk'ya indirildi; ${shiftedOutMin} dk'lık bölüm sonraki günlere güvenle dağıtıldı.`
      : `Bugünkü blokların ${originalTotalMin} dk'dan ${newTodayMin} dk'lık hafif mikro odaklara uyarlandı.`;

  return {
    dateKey: todayKey,
    affectedCount: updates.length,
    originalTotalMin,
    newTodayMin,
    shiftedOutMin,
    updates,
    summaryText,
  };
}

// ---------------------------------------------------------------------------
// 4) Yazılı / Deneme "Son 48 Saat" Akıllı Hazırlık Kapsülü
// ---------------------------------------------------------------------------

export function buildExamCountdownCapsule(
  examEvents: ExamCalendarEvent[],
  mistakeCards: MistakeCard[],
  referenceDate: Date = new Date()
): ExamCountdownCapsule | null {
  if (!examEvents || examEvents.length === 0) return null;

  const todayMidnight = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  ).getTime();

  const upcoming = examEvents
    .map((exam) => {
      const [y, m, d] = exam.tarih.split('-').map(Number);
      if (!y || !m || !d) return null;
      const examMidnight = new Date(y, m - 1, d, 9, 0, 0).getTime();
      const diffHours = Math.round((examMidnight - referenceDate.getTime()) / 3600000);
      const diffDays = Math.round((new Date(y, m - 1, d).getTime() - todayMidnight) / 86400000);
      return { exam, diffHours, diffDays };
    })
    .filter(
      (item): item is { exam: ExamCalendarEvent; diffHours: number; diffDays: number } =>
        item !== null && item.diffDays >= 0 && item.diffDays <= 14
    )
    .sort((a, b) => a.diffDays - b.diffDays);

  if (upcoming.length === 0) return null;

  const urgent = upcoming[0];
  const isWithin48Hours = urgent.diffDays <= 2;
  const targetSubjectLower = urgent.exam.dersAdi.toLocaleLowerCase('tr-TR');

  const subjectCards = mistakeCards.filter((c) => {
    const cSubj = c.dersAdi.toLocaleLowerCase('tr-TR');
    return cSubj === targetSubjectLower || targetSubjectLower.includes(cSubj) || cSubj.includes(targetSubjectLower);
  });

  const prioritizedCards = (subjectCards.length > 0 ? subjectCards : mistakeCards)
    .slice()
    .sort((a, b) => {
      if (a.stage !== b.stage) return a.stage - b.stage;
      const aDue = isMistakeReviewDue(a, referenceDate) ? 0 : 1;
      const bDue = isMistakeReviewDue(b, referenceDate) ? 0 : 1;
      return aDue - bDue;
    })
    .slice(0, 5);

  const recommendedDurationMin = prioritizedCards.length >= 3 ? 25 : 20;
  const checklistSummary =
    prioritizedCards.length > 0
      ? `${urgent.exam.dersAdi} için ${prioritizedCards.length} kritik yanlış kartın son tekrar destesine toplandı.`
      : `${urgent.exam.dersAdi} için son 20 dakikalık temel formül ve kavram taraması öneriliyor.`;

  return {
    exam: urgent.exam,
    hoursRemaining: Math.max(1, urgent.diffHours),
    daysRemaining: urgent.diffDays,
    isWithin48Hours,
    cards: prioritizedCards,
    recommendedDurationMin,
    suggestedTitle: `Son ${urgent.diffDays <= 1 ? '24' : '48'} Saat · ${urgent.exam.baslik}`,
    checklistSummary,
  };
}

// ---------------------------------------------------------------------------
// 5) Öğrenci "Sessiz Durum Sinyali" Sabitleri
// ---------------------------------------------------------------------------

export const QUIET_SIGNAL_PRESETS: Array<{
  type: StudentQuietSignalType;
  label: string;
  description: string;
}> = [
  {
    type: 'yorgunum_masadayim',
    label: 'Yorgunum ama masadayım',
    description: 'Baskısız sessiz anlayış bekliyorum',
  },
  {
    type: 'sinava_odaklandim',
    label: 'Sınava odaklandım',
    description: 'Sessiz derin çalışma modundayım',
  },
  {
    type: 'kisa_mola',
    label: 'Kısa bir mola verdim',
    description: 'Birazdan tekrar döneceğim',
  },
  {
    type: 'destek_lutfen',
    label: 'Moral desteğine ihtiyacım var',
    description: 'Tavsiye değil sadece sıcak bir destek',
  },
];

export const QUIET_SIGNAL_PARENT_ACKS: string[] = [
  'Yanındayım, elinden geleni yapman yeterli.',
  'Kolay gelsin, kendini yormadan devam et.',
  'Bir bardak su içip kısa nefes almayı unutma.',
];

// ---------------------------------------------------------------------------
// 6) Aylık "Gelişim Hikâyesi" ve Kazanım Portfolyosu
// ---------------------------------------------------------------------------

export function buildMonthlyPortfolioReport(params: {
  profile: Pick<UserProfile, 'adSoyad' | 'hedefSinav'>;
  blocks: StudyBlock[];
  sessions: FocusSession[];
  academicState: AcademicToolkitState;
  rangeMonths: 1 | 3;
  referenceDate?: Date;
}): MonthlyPortfolioReport {
  const ref = params.referenceDate ?? new Date();
  const cutoff = new Date(ref);
  cutoff.setDate(cutoff.getDate() - params.rangeMonths * 30);
  const cutoffMs = cutoff.getTime();

  const periodSessions = params.sessions.filter((s) => {
    const ms = new Date(s.baslangicZamani).getTime();
    return Number.isFinite(ms) && ms >= cutoffMs;
  });

  const periodBlocks = params.blocks.filter((b) => {
    const ms = new Date(b.baslangicZamani).getTime();
    return Number.isFinite(ms) && ms >= cutoffMs;
  });

  const totalFocusedMinutes = periodSessions.reduce(
    (sum, s) => sum + Math.max(0, Number(s.gerceklesenSure) || 0),
    0
  );
  const completedBlocks = periodBlocks.filter((b) => b.durum === 'tamamlandi').length;
  const plannedBlocks = periodBlocks.length;
  const consistencyPct =
    plannedBlocks > 0
      ? Math.min(100, Math.round((completedBlocks / plannedBlocks) * 100))
      : periodSessions.length > 0
      ? 100
      : 0;

  const examSummary = summarizeTrialExams(params.academicState.trialExams);
  const periodExams = [...params.academicState.trialExams]
    .filter((ex) => {
      const ms = new Date(`${ex.tarih}T12:00:00`).getTime();
      return Number.isFinite(ms) && ms >= cutoffMs;
    })
    .sort((a, b) => a.tarih.localeCompare(b.tarih));

  const firstNet =
    periodExams.length >= 1
      ? periodExams[0].toplamNet
      : examSummary.latestExam?.toplamNet ?? null;
  const latestNet =
    periodExams.length >= 1
      ? periodExams[periodExams.length - 1].toplamNet
      : examSummary.latestExam?.toplamNet ?? null;
  const netDelta =
    firstNet !== null && latestNet !== null && periodExams.length >= 2
      ? Number((latestNet - firstNet).toFixed(2))
      : examSummary.netDelta;

  const totalMistakeCards = params.academicState.mistakeCards.length;
  const masteredMistakeCards = params.academicState.mistakeCards.filter(
    (c) => c.stage >= 3 || (c.repetitionCount ?? 0) >= 2
  ).length;
  const mistakeClosurePct =
    totalMistakeCards > 0 ? Math.round((masteredMistakeCards / totalMistakeCards) * 100) : 0;

  const minutesBySubject = new Map<string, number>();
  for (const s of periodSessions) {
    const subj = s.dersAdi || 'Genel';
    minutesBySubject.set(subj, (minutesBySubject.get(subj) ?? 0) + Math.max(0, s.gerceklesenSure));
  }
  const topSubject =
    Array.from(minutesBySubject.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  const narrativeHighlights: string[] = [];
  narrativeHighlights.push(
    `Son ${params.rangeMonths === 1 ? '30' : '90'} günde toplam ${totalFocusedMinutes} dakika (${(
      totalFocusedMinutes / 60
    ).toFixed(1)} saat) odaklanma biriktirildi.`
  );
  if (netDelta !== null) {
    narrativeHighlights.push(
      netDelta >= 0
        ? `Deneme performansı dönem içinde +${netDelta} net artış gösterdi.`
        : `Deneme dalgalanmasına rağmen (${netDelta} net) düzenli tekrar ritmi sürdürüldü.`
    );
  }
  if (totalMistakeCards > 0) {
    narrativeHighlights.push(
      `Yanlış kutusundaki ${totalMistakeCards} sorunun %${mistakeClosurePct} kadarı (${masteredMistakeCards} kart) pekiştirildi.`
    );
  }
  if (topSubject) {
    narrativeHighlights.push(`En istikrarlı odak yatırımı ${topSubject} dersinde gerçekleşti.`);
  }

  return {
    rangeMonths: params.rangeMonths,
    rangeLabel: params.rangeMonths === 1 ? 'Son 1 Ay' : 'Son 3 Ay',
    studentName: params.profile.adSoyad,
    targetExam: params.profile.hedefSinav,
    totalFocusedMinutes,
    completedBlocks,
    plannedBlocks,
    consistencyPct,
    firstNet,
    latestNet,
    netDelta,
    totalMistakeCards,
    masteredMistakeCards,
    mistakeClosurePct,
    topSubject,
    narrativeHighlights,
    generatedAt: ref.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// 7) Öğretmenler İçin "Akran Eşleştirme / Sessiz Çalışma İkilisi"
// ---------------------------------------------------------------------------

export function buildSilentStudyPairRecommendations(
  classGroups: ClassGroupSummary[],
  peerProfiles: Record<number, PeerStudentRecord>
): SilentStudyPairRecommendation[] {
  const recommendations: SilentStudyPairRecommendation[] = [];

  for (const grp of classGroups) {
    const members = grp.uyeler ?? [];
    if (members.length < 2) continue;

    // Ders/konu bazında zorlanan veya düşük tamamlama gösteren öğrencileri grupla
    const bySubject = new Map<
      string,
      Array<{ userId: number; adSoyad: string; topic: string }>
    >();

    for (const m of members) {
      const peer = peerProfiles[m.userId];
      if (!peer) continue;

      const dueCards = (peer.academicState?.mistakeCards ?? []).filter((c) => c.stage < 3);
      if (dueCards.length > 0) {
        const primaryCard = dueCards[0];
        const key = primaryCard.dersAdi;
        const arr = bySubject.get(key) ?? [];
        arr.push({
          userId: m.userId,
          adSoyad: m.adSoyad,
          topic: primaryCard.konu,
        });
        bySubject.set(key, arr);
      } else {
        // Yanlış kartı yoksa bekleyen blok dersinden eşleştir
        const pendingBlk = peer.blocks.find((b) => b.durum === 'bekliyor');
        if (pendingBlk) {
          const arr = bySubject.get(pendingBlk.dersAdi) ?? [];
          arr.push({
            userId: m.userId,
            adSoyad: m.adSoyad,
            topic: pendingBlk.konuNotu || 'Ortak Pomodoro Tekrarı',
          });
          bySubject.set(pendingBlk.dersAdi, arr);
        }
      }
    }

    for (const [dersAdi, candidates] of bySubject.entries()) {
      if (candidates.length < 2) continue;
      const pair = candidates.slice(0, 3);
      const uniqueIds = Array.from(new Set(pair.map((p) => p.userId)));
      if (uniqueIds.length < 2) continue;
      const pairNames = uniqueIds.map(
        (id) => pair.find((p) => p.userId === id)?.adSoyad ?? `Öğrenci #${id}`
      );
      const sharedTopic = pair[0].topic || 'Genel Odak';
      recommendations.push({
        id: `pair-${grp.grupId}-${dersAdi.toLocaleLowerCase('tr-TR').replace(/\s+/g, '_')}`,
        grupId: grp.grupId,
        grupAdi: grp.grupAdi,
        dersAdi,
        konu: sharedTopic,
        studentIds: uniqueIds,
        studentNames: pairNames,
        recommendedDurationMin: 40,
        reason: `${pairNames.join(' & ')} aynı dönemde ${dersAdi} odak desteğine ihtiyaç duyuyor.`,
      });
    }

    // Yeterli ders eşleşmesi oluşmadıysa sınıftan ilk 2 üyeyi genel sessiz ikili olarak öner
    if (!recommendations.some((r) => r.grupId === grp.grupId)) {
      const firstTwo = members.slice(0, 2);
      recommendations.push({
        id: `pair-${grp.grupId}-genel`,
        grupId: grp.grupId,
        grupAdi: grp.grupAdi,
        dersAdi: 'Genel Odak',
        konu: 'Sohbetsiz Pomodoro Eşleşmesi',
        studentIds: firstTwo.map((m) => m.userId),
        studentNames: firstTwo.map((m) => m.adSoyad),
        recommendedDurationMin: 40,
        reason: 'Sohbet kapalı ortak zamanlayıcı ile düzenli masa başı ritmi kurmak için.',
      });
    }
  }

  return recommendations.slice(0, 6);
}

// ---------------------------------------------------------------------------
// 8) Konu Bazlı "Soru Kaçırma Kök Neden" Radarı
// ---------------------------------------------------------------------------

const REASON_PRESCRIPTIONS: Record<
  MistakeReason,
  { text: string; actionLabel: string; durationMin: number }
> = {
  dikkat_hatasi: {
    text: 'Soruyu bildiğin halde okuma veya işlem dikkati yüzünden puan kaybı oluşuyor. Altını çizme ve kontrol adımıyla kısa antrenman önerilir.',
    actionLabel: '20 dk Dikkat Antrenmanı Ekle',
    durationMin: 20,
  },
  zaman_yonetimi: {
    text: 'Süre baskısı yüzünden son sorularda kayıp yaşanıyor. Turlama tekniği ve soru başı kronometre provası en hızlı net getirisini sağlar.',
    actionLabel: '25 dk Tempo Antrenmanı Ekle',
    durationMin: 25,
  },
  bilgi_eksigi: {
    text: 'Temel kural veya formül boşluğu var. Yeni soru yüklemeden önce 20 dakikalık konu özeti + 3 ikiz soru çözümü önerilir.',
    actionLabel: '25 dk Konu Telafisi Ekle',
    durationMin: 25,
  },
  yorum_hatasi: {
    text: 'Soru kökündeki koşul veya çıkarım bağlantısında takılma görülüyor. Önce soru kökünü kendi cümlenle kurma pratiği önerilir.',
    actionLabel: '20 dk Yorum Pratiği Ekle',
    durationMin: 20,
  },
};

export function buildMistakeRootCauseRadar(
  mistakeCards: MistakeCard[]
): MistakeRootCauseRadar {
  if (mistakeCards.length === 0) {
    return {
      totalCards: 0,
      globalDominantReason: null,
      globalDominantLabel: 'Henüz veri yok',
      globalDominantPct: 0,
      subjects: [],
    };
  }

  const globalCounts: Record<MistakeReason, number> = {
    bilgi_eksigi: 0,
    dikkat_hatasi: 0,
    zaman_yonetimi: 0,
    yorum_hatasi: 0,
  };

  const bySubject = new Map<string, MistakeCard[]>();
  for (const card of mistakeCards) {
    globalCounts[card.hataNedeni] = (globalCounts[card.hataNedeni] ?? 0) + 1;
    const list = bySubject.get(card.dersAdi) ?? [];
    list.push(card);
    bySubject.set(card.dersAdi, list);
  }

  const sortedGlobal = (Object.entries(globalCounts) as Array<[MistakeReason, number]>).sort(
    (a, b) => b[1] - a[1]
  );
  const globalDominantReason = sortedGlobal[0][0];
  const globalDominantPct = Math.round((sortedGlobal[0][1] / mistakeCards.length) * 100);

  const subjects: MistakeRootCauseSubjectStat[] = Array.from(bySubject.entries())
    .map(([dersAdi, cards]) => {
      const counts: Record<MistakeReason, number> = {
        bilgi_eksigi: 0,
        dikkat_hatasi: 0,
        zaman_yonetimi: 0,
        yorum_hatasi: 0,
      };
      let dueCards = 0;
      for (const c of cards) {
        counts[c.hataNedeni] = (counts[c.hataNedeni] ?? 0) + 1;
        if (c.stage < 3) dueCards += 1;
      }
      const dom = (Object.entries(counts) as Array<[MistakeReason, number]>).sort(
        (a, b) => b[1] - a[1]
      )[0];
      const dominantReason = dom[0];
      const dominantPct = Math.round((dom[1] / cards.length) * 100);
      const rx = REASON_PRESCRIPTIONS[dominantReason];

      return {
        dersAdi,
        totalCards: cards.length,
        dueCards,
        counts,
        dominantReason,
        dominantReasonLabel: MISTAKE_REASON_LABELS[dominantReason],
        dominantPct,
        prescription: rx.text,
        recommendedActionLabel: rx.actionLabel,
        recommendedDurationMin: rx.durationMin,
      };
    })
    .sort((a, b) => b.totalCards - a.totalCards);

  return {
    totalCards: mistakeCards.length,
    globalDominantReason,
    globalDominantLabel: MISTAKE_REASON_LABELS[globalDominantReason],
    globalDominantPct,
    subjects,
  };
}
