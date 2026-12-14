// src/utils/coachingInsights.ts
// Öğrenci, Veli ve Öğretmen panelleri için saf (pure) koçluk içgörüleri:
// 1) Ders Bazlı Haftalık Hedef Dengesi
// 2) Yanlış Kutusu Hata Kök Neden Radarı ("Neden Net Kaybediyorum?")
// 3) Veli Yaklaşan Sınavlar & Hata Eğilimi Özeti
// 4) Öğretmen Sınıf Ödev Teslim Matrisi & Erken Uyarı Radarı

import type {
  AcademicToolkitState,
  ClassGroupSummary,
  FocusSession,
  MistakeCard,
  MistakeReason,
  ParentMistakePatternSummary,
  ParentUpcomingExamItem,
  StudyBlock,
  SubjectPreference,
} from '../types/timecoach.ts';
import {
  MISTAKE_REASON_LABELS,
  isMistakeReviewDue,
  toYmdLocal,
} from './academicFeatures.ts';

function normalizeSubjectKey(name: string): string {
  return name.trim().toLocaleLowerCase('tr-TR');
}

export interface SubjectWeeklyBalanceItem {
  dersAdi: string;
  oncelik: SubjectPreference['oncelik'];
  targetHours: number;
  targetMinutes: number;
  completedMinutes: number;
  plannedMinutes: number;
  totalScheduledMinutes: number;
  remainingMinutes: number;
  completionPct: number;
  scheduledPct: number;
  status: 'tamamlandi' | 'planli' | 'eksik';
}

export interface SubjectWeeklyBalanceSummary {
  items: SubjectWeeklyBalanceItem[];
  totalTargetMinutes: number;
  totalCompletedMinutes: number;
  totalPlannedMinutes: number;
  underTargetCount: number;
}

export function computeSubjectWeeklyBalance(params: {
  blocks: StudyBlock[];
  sessions: FocusSession[];
  subjectTargets: SubjectPreference[];
  referenceDate?: Date;
}): SubjectWeeklyBalanceSummary {
  const {
    blocks,
    sessions,
    subjectTargets,
    referenceDate = new Date(),
  } = params;

  const refMidnight = new Date(referenceDate);
  refMidnight.setHours(0, 0, 0, 0);
  const windowStartMs = refMidnight.getTime() - 6 * 86400000;
  const windowEndMs = refMidnight.getTime() + 8 * 86400000 - 1;

  const blockSubjectById = new Map<number, string>();
  for (const blk of blocks) {
    blockSubjectById.set(blk.blockId, blk.dersAdi);
  }

  const completedMinByKey = new Map<string, number>();
  const plannedMinByKey = new Map<string, number>();
  const sessionBlockIds = new Set<number>();

  for (const sess of sessions) {
    const startMs = new Date(sess.baslangicZamani).getTime();
    if (!Number.isFinite(startMs) || startMs < windowStartMs || startMs > windowEndMs) {
      continue;
    }
    const rawSubject = sess.dersAdi || blockSubjectById.get(sess.blockId);
    if (!rawSubject) continue;
    const key = normalizeSubjectKey(rawSubject);
    completedMinByKey.set(
      key,
      (completedMinByKey.get(key) ?? 0) + Math.max(0, Math.round(sess.gerceklesenSure || 0))
    );
    if (sess.blockId) {
      sessionBlockIds.add(sess.blockId);
    }
  }

  for (const blk of blocks) {
    const startMs = new Date(blk.baslangicZamani).getTime();
    if (!Number.isFinite(startMs) || startMs < windowStartMs || startMs > windowEndMs) {
      continue;
    }
    const key = normalizeSubjectKey(blk.dersAdi);
    if (blk.durum === 'tamamlandi' && !sessionBlockIds.has(blk.blockId)) {
      completedMinByKey.set(
        key,
        (completedMinByKey.get(key) ?? 0) + Math.max(0, Math.round(blk.sureDk || 0))
      );
    } else if (blk.durum === 'bekliyor' || blk.durum === 'kurtarildi') {
      plannedMinByKey.set(
        key,
        (plannedMinByKey.get(key) ?? 0) + Math.max(0, Math.round(blk.sureDk || 0))
      );
    }
  }

  const priorityRank: Record<SubjectPreference['oncelik'], number> = {
    yuksek: 0,
    orta: 1,
    normal: 2,
  };

  const items: SubjectWeeklyBalanceItem[] = subjectTargets.map((target) => {
    const key = normalizeSubjectKey(target.dersAdi);
    const targetHours = Math.max(1, Number(target.haftalikSaatHedefi || 1));
    const targetMinutes = Math.round(targetHours * 60);
    const completedMinutes = completedMinByKey.get(key) ?? 0;
    const plannedMinutes = plannedMinByKey.get(key) ?? 0;
    const totalScheduledMinutes = completedMinutes + plannedMinutes;
    const remainingMinutes = Math.max(0, targetMinutes - totalScheduledMinutes);
    const completionPct = Math.min(100, Math.round((completedMinutes / targetMinutes) * 100));
    const scheduledPct = Math.min(100, Math.round((totalScheduledMinutes / targetMinutes) * 100));

    const status: SubjectWeeklyBalanceItem['status'] =
      completedMinutes >= targetMinutes
        ? 'tamamlandi'
        : totalScheduledMinutes >= targetMinutes
        ? 'planli'
        : 'eksik';

    return {
      dersAdi: target.dersAdi,
      oncelik: target.oncelik,
      targetHours,
      targetMinutes,
      completedMinutes,
      plannedMinutes,
      totalScheduledMinutes,
      remainingMinutes,
      completionPct,
      scheduledPct,
      status,
    };
  });

  items.sort((a, b) => {
    const gapDiff = b.remainingMinutes - a.remainingMinutes;
    if (gapDiff !== 0) return gapDiff;
    return priorityRank[a.oncelik] - priorityRank[b.oncelik];
  });

  return {
    items,
    totalTargetMinutes: items.reduce((sum, item) => sum + item.targetMinutes, 0),
    totalCompletedMinutes: items.reduce((sum, item) => sum + item.completedMinutes, 0),
    totalPlannedMinutes: items.reduce((sum, item) => sum + item.plannedMinutes, 0),
    underTargetCount: items.filter((item) => item.status === 'eksik').length,
  };
}

export interface MistakeRootCauseSlice {
  reason: MistakeReason;
  label: string;
  count: number;
  percentage: number;
}

export interface MistakeRootCauseReport {
  hasData: boolean;
  totalCards: number;
  dueCards: number;
  dominantReason: MistakeReason | null;
  dominantLabel: string | null;
  dominantPct: number;
  topSubject: string | null;
  slices: MistakeRootCauseSlice[];
  adviceText: string;
  parentSupportTip: string;
  recommendedDurationDk: number;
  recommendedBlockNote: string;
}

const ALL_MISTAKE_REASONS: MistakeReason[] = [
  'dikkat_hatasi',
  'bilgi_eksigi',
  'zaman_yonetimi',
  'yorum_hatasi',
];

const REASON_ADVICE: Record<
  MistakeReason,
  {
    studentAdvice: string;
    parentTip: string;
    durationDk: number;
    blockNote: string;
  }
> = {
  dikkat_hatasi: {
    studentAdvice:
      'Net kayıplarının ana kaynağı dikkat ve işlem hataları. 25 dakikalık kısa sprintlerde soru kökünün altını çizip son 3 dakikayı işlem kontrolüne ayır.',
    parentTip:
      'Hatalar çoğunlukla bilgi eksikliğinden değil dikkat dağılmasından kaynaklanıyor; masa başında telefonsuz, 25-35 dakikalık kısa odak blokları çok daha verimli olur.',
    durationDk: 25,
    blockNote: 'Dikkat & İşlem Kontrolü Sprinti',
  },
  bilgi_eksigi: {
    studentAdvice:
      'Kayıpların çoğu temel kavram ve formül boşluklarından geliyor. Yeni test çözmeden önce 50 dakikalık konu özeti ve çözümlü örnek tekrarı yap.',
    parentTip:
      'Sorular çoğunlukla konu anlatımı ve formül pekiştirme ihtiyacına işaret ediyor; seri testten önce kısa konu tekrar bloklarını destekleyebilirsiniz.',
    durationDk: 50,
    blockNote: 'Bilgi Eksiği Giderme · Konu & Örnek Tekrarı',
  },
  zaman_yonetimi: {
    studentAdvice:
      'Süre baskısı netleri düşürüyor. Kronometre açık 35 dakikalık karma setler çözerek takıldığın soruda 90 saniye kuralıyla turlamayı uygula.',
    parentTip:
      'Öğrenci konuyu bilmesine rağmen süre baskısı yaşıyor; evde deneme benzeri sessiz ve kronometreli kısa pratikler özgüveni hızlıca artırır.',
    durationDk: 35,
    blockNote: 'Zaman Yönetimi · Kronometreli Turlama Pratiği',
  },
  yorum_hatasi: {
    studentAdvice:
      'Öncüllü ve paragraf tabanlı sorularda kök yorumlama kaybı öne çıkıyor. 40 dakikalık yavaş-derin analiz bloğunda yanlış şık eleme pratiği yap.',
    parentTip:
      'Soru kökünü doğru yorumlama ve okuduğunu anlama odağı öne çıkıyor; acele etmeden günlük düzenli paragraf/öncül analizi faydalı olacaktır.',
    durationDk: 40,
    blockNote: 'Yorum & Öncül Analizi Pratiği',
  },
};

export function computeMistakeRootCauseReport(
  mistakeCards: MistakeCard[],
  referenceDate: Date = new Date()
): MistakeRootCauseReport {
  const totalCards = mistakeCards.length;
  const dueCards = mistakeCards.filter((card) => isMistakeReviewDue(card, referenceDate)).length;

  if (totalCards === 0) {
    return {
      hasData: false,
      totalCards: 0,
      dueCards: 0,
      dominantReason: null,
      dominantLabel: null,
      dominantPct: 0,
      topSubject: null,
      slices: ALL_MISTAKE_REASONS.map((reason) => ({
        reason,
        label: MISTAKE_REASON_LABELS[reason],
        count: 0,
        percentage: 0,
      })),
      adviceText:
        'Yanlış Kutusuna soru ekledikçe hangi hata tipinden net kaybettiğin otomatik analiz edilir.',
      parentSupportTip:
        'Henüz yeterli yanlış soru kaydı birikmediği için hata eğilimi nötr görünüyor.',
      recommendedDurationDk: 40,
      recommendedBlockNote: 'Genel Yanlış Tekrar Bloğu',
    };
  }

  const counts = new Map<MistakeReason, number>();
  for (const r of ALL_MISTAKE_REASONS) counts.set(r, 0);

  const subjectCounts = new Map<string, number>();
  for (const card of mistakeCards) {
    counts.set(card.hataNedeni, (counts.get(card.hataNedeni) ?? 0) + 1);
    const subj = card.dersAdi.trim();
    if (subj) {
      subjectCounts.set(subj, (subjectCounts.get(subj) ?? 0) + 1);
    }
  }

  const slices: MistakeRootCauseSlice[] = ALL_MISTAKE_REASONS.map((reason) => {
    const count = counts.get(reason) ?? 0;
    return {
      reason,
      label: MISTAKE_REASON_LABELS[reason],
      count,
      percentage: Math.round((count / totalCards) * 100),
    };
  }).sort((a, b) => b.count - a.count);

  const dominant = slices[0];
  const dominantSubjectCounts = new Map<string, number>();
  for (const card of mistakeCards) {
    if (card.hataNedeni === dominant.reason && card.dersAdi.trim()) {
      dominantSubjectCounts.set(
        card.dersAdi.trim(),
        (dominantSubjectCounts.get(card.dersAdi.trim()) ?? 0) + 1
      );
    }
  }
  const topSubjectEntry =
    Array.from(dominantSubjectCounts.entries()).sort((a, b) => b[1] - a[1])[0] ??
    Array.from(subjectCounts.entries()).sort((a, b) => b[1] - a[1])[0] ??
    null;

  const meta = REASON_ADVICE[dominant.reason];

  return {
    hasData: true,
    totalCards,
    dueCards,
    dominantReason: dominant.reason,
    dominantLabel: dominant.label,
    dominantPct: dominant.percentage,
    topSubject: topSubjectEntry ? topSubjectEntry[0] : null,
    slices,
    adviceText: meta.studentAdvice,
    parentSupportTip: meta.parentTip,
    recommendedDurationDk: meta.durationDk,
    recommendedBlockNote: meta.blockNote,
  };
}

export function buildParentAcademicSignals(params: {
  academicState?: AcademicToolkitState | null;
  blocks: StudyBlock[];
  referenceDate?: Date;
}): {
  yaklasanSinavlar: ParentUpcomingExamItem[];
  hataPaternOzeti: ParentMistakePatternSummary;
} {
  const { academicState, blocks, referenceDate = new Date() } = params;
  const todayYmd = toYmdLocal(referenceDate);
  const todayMs = new Date(`${todayYmd}T00:00:00`).getTime();

  const yaklasanSinavlar: ParentUpcomingExamItem[] = (academicState?.examEvents ?? [])
    .map((ev) => {
      const targetMs = new Date(`${ev.tarih}T00:00:00`).getTime();
      const daysLeft = Number.isFinite(targetMs)
        ? Math.round((targetMs - todayMs) / 86400000)
        : -1;
      const subjectNorm = normalizeSubjectKey(ev.dersAdi);
      const hazirlikBlokSayisi = blocks.filter((b) => {
        if (b.durum === 'atlandi') return false;
        const bSubj = normalizeSubjectKey(b.dersAdi);
        return (
          bSubj === subjectNorm ||
          (ev.tur === 'resmi_sinav' &&
            (bSubj === 'matematik' || bSubj === 'türkçe' || bSubj === 'fen bilimleri'))
        );
      }).length;
      return {
        id: ev.id,
        baslik: ev.baslik,
        dersAdi: ev.dersAdi,
        tarih: ev.tarih,
        tur: ev.tur,
        daysLeft,
        hazirlikBlokSayisi,
      };
    })
    .filter((item) => item.daysLeft >= 0 && item.daysLeft <= 60)
    .sort((a, b) => a.daysLeft - b.daysLeft)
    .slice(0, 5);

  const cards = academicState?.mistakeCards ?? [];
  const rootReport = computeMistakeRootCauseReport(cards, referenceDate);
  const pekistirilenKart = cards.filter((c) => c.stage >= 3).length;

  const hataPaternOzeti: ParentMistakePatternSummary = {
    toplamKart: rootReport.totalCards,
    tekrariGelenKart: rootReport.dueCards,
    pekistirilenKart,
    baskinNeden: rootReport.dominantReason,
    baskinNedenEtiketi: rootReport.dominantLabel,
    baskinYuzde: rootReport.dominantPct,
    enCokHataDersi: rootReport.topSubject,
    veliDestekOnerisi: rootReport.parentSupportTip,
  };

  return {
    yaklasanSinavlar,
    hataPaternOzeti,
  };
}

export type AssignmentCellStatus = 'graded' | 'submitted' | 'late' | 'pending';

export interface ClassAssignmentMatrixCell {
  odevId: number;
  status: AssignmentCellStatus;
  scoreText: string | null;
}

export interface ClassAssignmentMatrixRow {
  userId: number;
  adSoyad: string;
  cells: ClassAssignmentMatrixCell[];
  submittedCount: number;
  totalAssignments: number;
  completionPct: number;
  missingCount: number;
  lateCount: number;
}

export interface ClassAssignmentMatrix {
  grupId: number;
  grupAdi: string;
  assignments: Array<{
    odevId: number;
    baslik: string;
    sonTarih: string | null;
    isOverdue: boolean;
  }>;
  rows: ClassAssignmentMatrixRow[];
  overallSubmissionPct: number;
  totalPossibleCells: number;
  totalSubmittedCells: number;
  missingCellsCount: number;
}

export function buildClassAssignmentMatrix(
  group: ClassGroupSummary,
  referenceDate: Date = new Date()
): ClassAssignmentMatrix {
  const startOfToday = new Date(referenceDate);
  startOfToday.setHours(0, 0, 0, 0);
  const todayMs = startOfToday.getTime();

  const assignmentsMeta = (group.assignments ?? []).map((a) => {
    const dueMs = a.sonTarih ? new Date(a.sonTarih).getTime() : NaN;
    const isOverdue = Number.isFinite(dueMs) && dueMs < todayMs;
    return {
      odevId: a.odevId,
      baslik: a.baslik,
      sonTarih: a.sonTarih,
      isOverdue,
      raw: a,
    };
  });

  const members = group.uyeler ?? [];
  const rows: ClassAssignmentMatrixRow[] = members.map((member) => {
    let submittedCount = 0;
    let missingCount = 0;
    let lateCount = 0;

    const cells: ClassAssignmentMatrixCell[] = assignmentsMeta.map((meta) => {
      const sub = (meta.raw.submissions ?? []).find(
        (s) => s.ogrenciUserId === member.userId
      );
      if (sub) {
        submittedCount += 1;
        if (sub.notPuan && sub.notPuan.trim().length > 0) {
          return { odevId: meta.odevId, status: 'graded', scoreText: sub.notPuan };
        }
        return { odevId: meta.odevId, status: 'submitted', scoreText: null };
      }
      missingCount += 1;
      if (meta.isOverdue) {
        lateCount += 1;
        return { odevId: meta.odevId, status: 'late', scoreText: null };
      }
      return { odevId: meta.odevId, status: 'pending', scoreText: null };
    });

    const totalAssignments = assignmentsMeta.length;
    const completionPct =
      totalAssignments > 0 ? Math.round((submittedCount / totalAssignments) * 100) : 100;

    return {
      userId: member.userId,
      adSoyad: member.adSoyad,
      cells,
      submittedCount,
      totalAssignments,
      completionPct,
      missingCount,
      lateCount,
    };
  });

  const totalPossibleCells = rows.length * assignmentsMeta.length;
  const totalSubmittedCells = rows.reduce((sum, r) => sum + r.submittedCount, 0);
  const missingCellsCount = Math.max(0, totalPossibleCells - totalSubmittedCells);
  const overallSubmissionPct =
    totalPossibleCells > 0
      ? Math.round((totalSubmittedCells / totalPossibleCells) * 100)
      : 100;

  return {
    grupId: group.grupId,
    grupAdi: group.grupAdi,
    assignments: assignmentsMeta.map(({ raw: _raw, ...rest }) => rest),
    rows,
    overallSubmissionPct,
    totalPossibleCells,
    totalSubmittedCells,
    missingCellsCount,
  };
}

export function buildMissingAssignmentReminderDraft(matrix: ClassAssignmentMatrix): {
  baslik: string;
  icerik: string;
} {
  const missingNames = matrix.rows
    .filter((r) => r.missingCount > 0)
    .map((r) => r.adSoyad);
  const openTitles = matrix.assignments.map((a) => `"${a.baslik}"`).slice(0, 2).join(', ');
  const previewNames =
    missingNames.length > 3
      ? `${missingNames.slice(0, 3).join(', ')} ve +${missingNames.length - 3} öğrenci`
      : missingNames.join(', ');

  return {
    baslik: `${matrix.grupAdi} · Eksik Ödev Teslim Hatırlatması`,
    icerik: `${openTitles || 'Güncel ödevler'} için henüz teslimi görünmeyen öğrenciler (${previewNames}): En kısa sürede yanıtlarınızı Sınıf Panelinden yüklemeyi unutmayın.`,
  };
}

export interface TeacherEarlyWarningItem {
  studentId: number;
  adSoyad: string;
  grupId: number;
  grupAdi: string;
  riskLevel: 'yuksek' | 'orta';
  missingAssignmentsCount: number;
  lateAssignmentsCount: number;
  lowScoreCount: number;
  reasons: string[];
  suggestedParentMessageTitle: string;
  suggestedParentMessageBody: string;
}

export function buildTeacherEarlyWarningRadar(params: {
  groups: ClassGroupSummary[];
  selectedGroupId?: number | 'all';
  referenceDate?: Date;
}): {
  items: TeacherEarlyWarningItem[];
  evaluatedStudentCount: number;
} {
  const { groups, selectedGroupId = 'all', referenceDate = new Date() } = params;
  const scopedGroups =
    selectedGroupId === 'all'
      ? groups
      : groups.filter((g) => g.grupId === selectedGroupId);

  const itemsByStudentId = new Map<number, TeacherEarlyWarningItem>();
  const evaluatedIds = new Set<number>();

  for (const grp of scopedGroups) {
    const matrix = buildClassAssignmentMatrix(grp, referenceDate);
    for (const row of matrix.rows) {
      evaluatedIds.add(row.userId);
      const lowScoreAssignments: string[] = [];
      for (const cell of row.cells) {
        if (cell.scoreText) {
          const parsed = parseFloat(cell.scoreText.replace(',', '.'));
          if (Number.isFinite(parsed) && parsed < 60) {
            const title =
              matrix.assignments.find((a) => a.odevId === cell.odevId)?.baslik ?? 'Ödev';
            lowScoreAssignments.push(`${title} (${cell.scoreText})`);
          }
        }
      }

      if (row.missingCount === 0 && lowScoreAssignments.length === 0) {
        continue;
      }

      const reasons: string[] = [];
      if (row.lateCount > 0) {
        reasons.push(`${row.lateCount} gecikmiş ödev teslimi`);
      }
      if (row.missingCount > row.lateCount) {
        reasons.push(`${row.missingCount - row.lateCount} bekleyen ödev`);
      }
      if (lowScoreAssignments.length > 0) {
        reasons.push(`Düşük ödev puanı: ${lowScoreAssignments[0]}`);
      }

      const riskLevel: TeacherEarlyWarningItem['riskLevel'] =
        row.lateCount > 0 || row.missingCount >= 2 || lowScoreAssignments.length > 0
          ? 'yuksek'
          : 'orta';

      const existing = itemsByStudentId.get(row.userId);
      if (existing) {
        existing.missingAssignmentsCount += row.missingCount;
        existing.lateAssignmentsCount += row.lateCount;
        existing.lowScoreCount += lowScoreAssignments.length;
        existing.reasons = Array.from(new Set([...existing.reasons, ...reasons]));
        if (riskLevel === 'yuksek') existing.riskLevel = 'yuksek';
      } else {
        itemsByStudentId.set(row.userId, {
          studentId: row.userId,
          adSoyad: row.adSoyad,
          grupId: grp.grupId,
          grupAdi: grp.grupAdi,
          riskLevel,
          missingAssignmentsCount: row.missingCount,
          lateAssignmentsCount: row.lateCount,
          lowScoreCount: lowScoreAssignments.length,
          reasons,
          suggestedParentMessageTitle: `${grp.grupAdi} · Ödev ve Çalışma Takibi`,
          suggestedParentMessageBody: `Merhaba, ${row.adSoyad} için ${grp.grupAdi} grubunda ${reasons.join(' ve ')} görünüyor. Bu hafta kısa bir telafi bloğu ile tamamlamasına destek olabilir misiniz?`,
        });
      }
    }
  }

  const items = Array.from(itemsByStudentId.values()).sort((a, b) => {
    if (a.riskLevel !== b.riskLevel) {
      return a.riskLevel === 'yuksek' ? -1 : 1;
    }
    return (
      b.lateAssignmentsCount * 2 +
      b.missingAssignmentsCount -
      (a.lateAssignmentsCount * 2 + a.missingAssignmentsCount)
    );
  });

  return {
    items,
    evaluatedStudentCount: evaluatedIds.size,
  };
}

export function pickNextOpenStudySlot(params: {
  existingBlocks: StudyBlock[];
  durationDk: number;
  dayOffset?: number;
  preferredStartHour?: number;
  referenceDate?: Date;
}): Date {
  const {
    existingBlocks,
    durationDk,
    dayOffset = 0,
    preferredStartHour = 17,
    referenceDate = new Date(),
  } = params;

  const durationMs = Math.max(15, durationDk) * 60000;
  const activeIntervals = existingBlocks
    .filter((b) => b.durum !== 'atlandi')
    .map((b) => {
      const startMs = new Date(b.baslangicZamani).getTime();
      const endMs = startMs + Math.max(15, b.sureDk || 45) * 60000;
      return { startMs, endMs };
    })
    .filter((x) => Number.isFinite(x.startMs) && Number.isFinite(x.endMs));

  const overlaps = (candidateStartMs: number): boolean => {
    const candidateEndMs = candidateStartMs + durationMs;
    return activeIntervals.some(
      (iv) => candidateStartMs < iv.endMs && candidateEndMs > iv.startMs
    );
  };

  for (let d = dayOffset; d <= dayOffset + 6; d += 1) {
    const dayDate = new Date(referenceDate);
    dayDate.setDate(referenceDate.getDate() + d);
    const startHourMin =
      d === 0
        ? Math.max(preferredStartHour, Math.min(21, referenceDate.getHours() + 1))
        : preferredStartHour;

    for (let hour = startHourMin; hour <= 22; hour += 1) {
      const candidate = new Date(dayDate);
      candidate.setHours(hour, 0, 0, 0);
      if (!overlaps(candidate.getTime())) {
        return candidate;
      }
    }
  }

  const fallback = new Date(referenceDate);
  fallback.setDate(referenceDate.getDate() + dayOffset);
  fallback.setHours(Math.min(22, Math.max(17, preferredStartHour)), 0, 0, 0);
  return fallback;
}

