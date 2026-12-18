// src/utils/coachingSuite2.ts
// Özellik 1-10 arası paylaşılan saf iş mantığı yardımcıları:
// #1 Sabit Okul/Dershane Haftalık Şablonu, #2 Odak Öncesi Kişisel Hata İpucu,
// #3 İnteraktif Çıkış Testi & Telafi Puanlama, #4 Branş Denemesi & Süre Analizi,
// #5 Haftalık Sakin Veli Raporu Otomasyonu, #6 Saat & Ders Bazlı Dikkat Denge Analizi,
// #7 Çoklu Çocuk Hızlı Geçiş Özeti, #8 Kapalı Döngü Isı Haritası Veri Birleştirme,
// #9 Soru Bazlı Çeldirici Analizi, #10 Zümre Şablon Paylaşım Kodu Yardımcıları.

import type {
  AcademicToolkitState,
  ClassGroupSummary,
  CurriculumTopicStatus,
  FamilyBusyWindow,
  InteractiveQuizAttempt,
  MasteryHeatmapStudentRow,
  MasteryHeatmapTopicCol,
  MistakeCard,
  MistakeReason,
  ParentCheerBadge,
  ParentGoalContract,
  ParentStudentSummary,
  PreFocusMistakeTip,
  QuestionDistractorSummary,
  RecurringFixedSlot,
  StructuredQuizPayload,
  SubjectDistractionBalance,
  TeacherStudentDetail,
  TimeOfDayDistractionAnalysis,
  TimeOfDayDistractionBucket,
  TrialExamRecord,
  WeeklyParentDigest,
} from '../types/timecoach.ts';
import {
  CURRICULUM_CATALOG,
  MISTAKE_REASON_LABELS,
  escapeHtml,
  isMistakeReviewDue,
  toYmdLocal,
} from './academicFeatures.ts';
import { getMondayBasedDayIndex, parseTimeToMinutes } from './planner.ts';

// ---------------------------------------------------------------------------
// #1 Sabit Okul / Dershane Haftalık Şablonu (Yinelenen Kilitli Saatler)
// ---------------------------------------------------------------------------

export const FIXED_CATEGORY_LABELS: Record<RecurringFixedSlot['category'], string> = {
  okul: 'Okul',
  dershane: 'Dershane / Kurs',
  etut: 'Etüt / Kulüp',
  diger: 'Sabit Program',
};

export const WEEKDAY_SHORT_LABELS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'] as const;

export function sanitizeRecurringFixedSlots(raw: unknown): RecurringFixedSlot[] {
  if (!Array.isArray(raw)) return [];
  const validCategories = new Set(['okul', 'dershane', 'etut', 'diger']);
  const out: RecurringFixedSlot[] = [];

  for (let idx = 0; idx < raw.length && out.length < 24; idx++) {
    const item = raw[idx];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<RecurringFixedSlot>;
    const label = typeof obj.label === 'string' ? obj.label.trim().slice(0, 60) : '';
    const startTime = typeof obj.startTime === 'string' ? obj.startTime.trim() : '';
    const endTime = typeof obj.endTime === 'string' ? obj.endTime.trim() : '';
    if (!label || !/^\d{1,2}:\d{2}$/.test(startTime) || !/^\d{1,2}:\d{2}$/.test(endTime)) {
      continue;
    }
    if (parseTimeToMinutes(endTime) <= parseTimeToMinutes(startTime)) continue;
    const days = Array.isArray(obj.days)
      ? Array.from(
          new Set(
            obj.days
              .map((d) => Number(d))
              .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
          )
        ).sort((a, b) => a - b)
      : [];
    if (days.length === 0) continue;

    out.push({
      id: typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim().slice(0, 64) : `fixed-${idx + 1}`,
      label,
      days,
      startTime,
      endTime,
      category:
        typeof obj.category === 'string' && validCategories.has(obj.category)
          ? (obj.category as RecurringFixedSlot['category'])
          : 'okul',
    });
  }

  return out;
}

export function expandRecurringFixedSlotsToBusyWindows(
  slots: RecurringFixedSlot[] | undefined | null
): FamilyBusyWindow[] {
  if (!slots || slots.length === 0) return [];
  const windows: FamilyBusyWindow[] = [];
  for (const slot of slots) {
    const prefix = FIXED_CATEGORY_LABELS[slot.category] ?? 'Sabit';
    for (const dayIdx of slot.days) {
      if (!Number.isInteger(dayIdx) || dayIdx < 0 || dayIdx > 6) continue;
      windows.push({
        id: `${slot.id}-d${dayIdx}`,
        label: `${prefix}: ${slot.label}`,
        dayOfWeek: dayIdx,
        startTime: slot.startTime,
        endTime: slot.endTime,
        createdAt: new Date(0).toISOString(),
      });
    }
  }
  return windows;
}

export function findBlockedIntervalOverlap(params: {
  dayIndex: number; // 0 = Pazartesi .. 6 = Pazar
  startMinute: number;
  endMinute: number;
  recurringSlots?: RecurringFixedSlot[] | null;
  familyBusyWindows?: FamilyBusyWindow[] | null;
}): { label: string; startMin: number; endMin: number; rangeLabel: string } | null {
  const { dayIndex, startMinute, endMinute } = params;
  const combined = [
    ...expandRecurringFixedSlotsToBusyWindows(params.recurringSlots),
    ...(params.familyBusyWindows ?? []),
  ];

  for (const win of combined) {
    if (win.dayOfWeek !== 'all' && win.dayOfWeek !== dayIndex) continue;
    const winStart = parseTimeToMinutes(win.startTime);
    const winEnd = parseTimeToMinutes(win.endTime);
    if (winEnd <= winStart) continue;
    if (startMinute < winEnd && endMinute > winStart) {
      return {
        label: win.label,
        startMin: winStart,
        endMin: winEnd,
        rangeLabel: `${win.startTime}–${win.endTime}`,
      };
    }
  }

  return null;
}

export function checkTimestampOverlapsFixedWindows(params: {
  startIso: string;
  durationMin: number;
  recurringSlots?: RecurringFixedSlot[] | null;
  familyBusyWindows?: FamilyBusyWindow[] | null;
}): { label: string; rangeLabel: string } | null {
  const dt = new Date(params.startIso);
  if (Number.isNaN(dt.getTime())) return null;
  const dayIndex = getMondayBasedDayIndex(dt);
  const startMin = dt.getHours() * 60 + dt.getMinutes();
  const endMin = startMin + Math.max(15, params.durationMin || 50);
  const hit = findBlockedIntervalOverlap({
    dayIndex,
    startMinute: startMin,
    endMinute: endMin,
    recurringSlots: params.recurringSlots,
    familyBusyWindows: params.familyBusyWindows,
  });
  return hit ? { label: hit.label, rangeLabel: hit.rangeLabel } : null;
}

// ---------------------------------------------------------------------------
// #2 Odak Öncesi Kişisel Hata İpucu (MistakeCard -> FocusModeView)
// ---------------------------------------------------------------------------

function normalizeText(value: string): string {
  return value.trim().toLocaleLowerCase('tr-TR');
}

export function buildPreFocusMistakeTip(
  mistakeCards: MistakeCard[] | undefined | null,
  subjectName: string | null | undefined,
  referenceDate: Date = new Date()
): PreFocusMistakeTip | null {
  if (!mistakeCards || mistakeCards.length === 0 || !subjectName?.trim()) return null;
  const targetNorm = normalizeText(subjectName);

  const matching = mistakeCards.filter((card) => {
    const cardNorm = normalizeText(card.dersAdi);
    return (
      cardNorm === targetNorm ||
      cardNorm.includes(targetNorm) ||
      targetNorm.includes(cardNorm)
    );
  });

  if (matching.length === 0) return null;

  const reasonCounts = new Map<MistakeReason, number>();
  let dueCount = 0;
  for (const card of matching) {
    reasonCounts.set(card.hataNedeni, (reasonCounts.get(card.hataNedeni) ?? 0) + 1);
    if (isMistakeReviewDue(card, referenceDate)) {
      dueCount += 1;
    }
  }

  let dominantReason: MistakeReason = matching[0].hataNedeni;
  let maxCount = -1;
  for (const [reason, count] of reasonCounts.entries()) {
    if (count > maxCount) {
      maxCount = count;
      dominantReason = reason;
    }
  }

  const sortedRecent = [...matching].sort((a, b) =>
    (b.createdAt || '').localeCompare(a.createdAt || '')
  );
  const latestCard =
    sortedRecent.find((c) => Boolean(c.ipucu?.trim() || c.notMetni?.trim())) ?? sortedRecent[0];

  const dominantLabel = MISTAKE_REASON_LABELS[dominantReason] ?? 'Genel Tekrar';
  const customNote = latestCard.ipucu?.trim() || latestCard.notMetni?.trim() || '';

  const fallbackByReason: Record<MistakeReason, string> = {
    dikkat_hatasi: 'İşlem adımlarını, işaretleri ve soru kökündeki "değildir/olamaz" ifadelerini kalemle işaretle.',
    bilgi_eksigi: 'Soru çözümüne geçmeden önce 5 dk temel formül ve tanım notuna göz at.',
    zaman_yonetimi: 'İlk 90 saniyede ilerleyemediğin soruyu turlama işaretine alıp sonra dön.',
    yorum_hatasi: 'Verilenleri ve isteneni tek cümlelik özetle çıkarıp şıkları eleyerek ilerle.',
  };

  const hintText = customNote
    ? `${fallbackByReason[dominantReason]} Son notun: "${customNote.slice(0, 120)}"`
    : fallbackByReason[dominantReason];

  return {
    subject: subjectName.trim(),
    totalCards: matching.length,
    dueCount,
    dominantReason,
    dominantLabel,
    recentTopic: latestCard.konu,
    hintText,
  };
}

// ---------------------------------------------------------------------------
// #3 İnteraktif Çıkış Testi & Telafi Çözücü + #9 Çeldirici Analizi
// ---------------------------------------------------------------------------

export function sanitizeStructuredQuizPayload(raw: unknown): StructuredQuizPayload | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Partial<StructuredQuizPayload>;
  if (!Array.isArray(obj.questions) || obj.questions.length === 0) return null;

  const validQuestions = obj.questions
    .filter((q) => {
      if (!q || typeof q !== 'object') return false;
      const item = q as StructuredQuizPayload['questions'][number];
      return (
        typeof item.q === 'string' &&
        item.q.trim().length > 0 &&
        Array.isArray(item.options) &&
        item.options.length >= 2 &&
        item.options.every((opt) => typeof opt === 'string') &&
        Number.isInteger(item.correct_index) &&
        item.correct_index >= 0 &&
        item.correct_index < item.options.length
      );
    })
    .slice(0, 15)
    .map((q) => ({
      q: q.q.trim().slice(0, 400),
      options: q.options.map((opt) => opt.trim().slice(0, 200)),
      correct_index: q.correct_index,
      explanation: typeof q.explanation === 'string' ? q.explanation.trim().slice(0, 400) : '',
    }));

  if (validQuestions.length === 0) return null;

  const kind: StructuredQuizPayload['kind'] =
    obj.kind === 'exit_ticket' || obj.kind === 'remedial' || obj.kind === 'custom_quiz'
      ? obj.kind
      : 'custom_quiz';

  return {
    kind,
    subject:
      typeof obj.subject === 'string' && obj.subject.trim()
        ? obj.subject.trim().slice(0, 60)
        : 'Genel',
    ...(typeof obj.topicId === 'string' && obj.topicId.trim()
      ? { topicId: obj.topicId.trim().slice(0, 80) }
      : {}),
    topicName:
      typeof obj.topicName === 'string' && obj.topicName.trim()
        ? obj.topicName.trim().slice(0, 120)
        : 'Konu Taraması',
    ...(typeof obj.studyGuide === 'string' && obj.studyGuide.trim()
      ? { studyGuide: obj.studyGuide.trim().slice(0, 600) }
      : {}),
    estimatedMinutes:
      typeof obj.estimatedMinutes === 'number' && Number.isFinite(obj.estimatedMinutes)
        ? Math.max(2, Math.min(60, Math.round(obj.estimatedMinutes)))
        : validQuestions.length <= 3
        ? 5
        : 15,
    questions: validQuestions,
  };
}

export function gradeInteractiveQuizAttempt(
  quiz: StructuredQuizPayload,
  selectedAnswers: number[],
  completedAt: Date = new Date()
): InteractiveQuizAttempt {
  const totalQuestions = quiz.questions.length;
  const normalizedAnswers = quiz.questions.map((_, idx) => {
    const val = Number(selectedAnswers[idx]);
    return Number.isInteger(val) && val >= 0 && val < quiz.questions[idx].options.length ? val : -1;
  });

  let correctCount = 0;
  quiz.questions.forEach((q, idx) => {
    if (normalizedAnswers[idx] === q.correct_index) {
      correctCount += 1;
    }
  });

  const scorePct =
    totalQuestions > 0 ? Math.round((correctCount / totalQuestions) * 100) : 0;

  return {
    selectedAnswers: normalizedAnswers,
    correctCount,
    totalQuestions,
    scorePct,
    completedAt: completedAt.toISOString(),
  };
}

export function buildInteractiveSubmissionSummaryText(
  quiz: StructuredQuizPayload,
  attempt: InteractiveQuizAttempt
): string {
  const detailTokens = quiz.questions.map((q, idx) => {
    const picked = attempt.selectedAnswers[idx];
    const pickedLetter = picked >= 0 ? String.fromCharCode(65 + picked) : 'Boş';
    const isOk = picked === q.correct_index;
    return `S${idx + 1}:${pickedLetter}(${isOk ? '✓' : '✗'})`;
  });
  return `İnteraktif Test Sonucu: ${attempt.correctCount}/${attempt.totalQuestions} doğru (%${attempt.scorePct}) · ${detailTokens.join(' ')}`;
}

export function sanitizeInteractiveQuizAttempt(raw: unknown): InteractiveQuizAttempt | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Partial<InteractiveQuizAttempt>;
  if (!Array.isArray(obj.selectedAnswers)) return null;
  const selectedAnswers = obj.selectedAnswers
    .slice(0, 20)
    .map((n) => (Number.isInteger(Number(n)) ? Number(n) : -1));
  const totalQuestions = Math.max(
    selectedAnswers.length,
    Number.isFinite(Number(obj.totalQuestions)) ? Math.round(Number(obj.totalQuestions)) : 0
  );
  if (totalQuestions <= 0) return null;
  const correctCount = Math.max(
    0,
    Math.min(
      totalQuestions,
      Number.isFinite(Number(obj.correctCount)) ? Math.round(Number(obj.correctCount)) : 0
    )
  );
  const scorePct = Math.max(
    0,
    Math.min(
      100,
      Number.isFinite(Number(obj.scorePct))
        ? Math.round(Number(obj.scorePct))
        : Math.round((correctCount / totalQuestions) * 100)
    )
  );
  return {
    selectedAnswers,
    correctCount,
    totalQuestions,
    scorePct,
    completedAt:
      typeof obj.completedAt === 'string' && obj.completedAt.trim()
        ? obj.completedAt
        : new Date().toISOString(),
  };
}

export function analyzeAssignmentQuestionDistractors(
  quiz: StructuredQuizPayload | null | undefined,
  submissions: Array<{ quizAttempt?: InteractiveQuizAttempt | null }> | undefined
): QuestionDistractorSummary[] {
  if (!quiz || !submissions || submissions.length === 0) return [];
  const attempts = submissions
    .map((s) => s.quizAttempt)
    .filter((a): a is InteractiveQuizAttempt => Boolean(a && Array.isArray(a.selectedAnswers)));
  if (attempts.length === 0) return [];

  return quiz.questions.map((q, qIdx) => {
    let answeredCount = 0;
    let wrongCount = 0;
    const wrongOptionCounts = new Map<number, number>();

    for (const att of attempts) {
      const picked = att.selectedAnswers[qIdx];
      if (typeof picked !== 'number' || picked < 0) continue;
      answeredCount += 1;
      if (picked !== q.correct_index) {
        wrongCount += 1;
        wrongOptionCounts.set(picked, (wrongOptionCounts.get(picked) ?? 0) + 1);
      }
    }

    let topWrongIdx: number | null = null;
    let topWrongCount = 0;
    for (const [optIdx, count] of wrongOptionCounts.entries()) {
      if (count > topWrongCount) {
        topWrongCount = count;
        topWrongIdx = optIdx;
      }
    }

    const total = answeredCount || attempts.length;
    const wrongPct = total > 0 ? Math.round((wrongCount / total) * 100) : 0;
    const topWrongPct = total > 0 ? Math.round((topWrongCount / total) * 100) : 0;

    return {
      questionIndex: qIdx,
      questionText: q.q,
      totalAttempts: total,
      wrongCount,
      wrongPct,
      topWrongOptionIndex: topWrongIdx,
      topWrongOptionLetter: topWrongIdx !== null ? String.fromCharCode(65 + topWrongIdx) : null,
      topWrongOptionText: topWrongIdx !== null ? q.options[topWrongIdx] ?? null : null,
      topWrongCount,
      topWrongPct,
      correctOptionLetter: String.fromCharCode(65 + q.correct_index),
    };
  });
}

// ---------------------------------------------------------------------------
// #4 Branş Denemesi & Soru Hızı (sn/soru) Takibi
// ---------------------------------------------------------------------------

export function calculateQuestionPaceSec(
  durationMin: number | null | undefined,
  totalQuestions: number | null | undefined
): number | null {
  const mins = Number(durationMin);
  const qCount = Number(totalQuestions);
  if (!Number.isFinite(mins) || !Number.isFinite(qCount) || mins <= 0 || qCount <= 0) {
    return null;
  }
  return Math.round(((mins * 60) / qCount) * 10) / 10;
}

export interface BranchExamSummary {
  exams: TrialExamRecord[];
  subjects: string[];
  totalCount: number;
  latestNet: number | null;
  avgNet: number | null;
  bestNet: number | null;
  netDelta: number | null;
  avgPaceSecPerQ: number | null;
}

export function summarizeBranchTrialExams(
  allExams: TrialExamRecord[],
  subjectFilter: string = 'all'
): BranchExamSummary {
  const branchAll = allExams.filter((e) => e.isBranchExam === true);
  const subjects = Array.from(
    new Set(
      branchAll
        .map((e) => e.branchSubject || e.dersSonuclari[0]?.dersAdi || '')
        .filter((s) => s.trim().length > 0)
    )
  ).sort((a, b) => a.localeCompare(b, 'tr-TR'));

  const filtered =
    subjectFilter === 'all'
      ? branchAll
      : branchAll.filter(
          (e) =>
            normalizeText(e.branchSubject || e.dersSonuclari[0]?.dersAdi || '') ===
            normalizeText(subjectFilter)
        );

  const sorted = [...filtered].sort(
    (a, b) => a.tarih.localeCompare(b.tarih) || a.createdAt.localeCompare(b.createdAt)
  );

  if (sorted.length === 0) {
    return {
      exams: [],
      subjects,
      totalCount: 0,
      latestNet: null,
      avgNet: null,
      bestNet: null,
      netDelta: null,
      avgPaceSecPerQ: null,
    };
  }

  const latest = sorted[sorted.length - 1];
  const prev = sorted.length >= 2 ? sorted[sorted.length - 2] : null;
  const avgNet =
    Math.round((sorted.reduce((sum, e) => sum + e.toplamNet, 0) / sorted.length) * 100) / 100;
  const bestNet = Math.max(...sorted.map((e) => e.toplamNet));
  const netDelta = prev ? Math.round((latest.toplamNet - prev.toplamNet) * 100) / 100 : null;

  const paces = sorted
    .map((e) => {
      const qCount =
        e.totalQuestions ??
        e.dersSonuclari.reduce((s, r) => s + r.dogru + r.yanlis + r.bos, 0);
      return calculateQuestionPaceSec(e.durationMin, qCount);
    })
    .filter((v): v is number => v !== null);

  const avgPaceSecPerQ =
    paces.length > 0
      ? Math.round((paces.reduce((s, v) => s + v, 0) / paces.length) * 10) / 10
      : null;

  return {
    exams: [...sorted].reverse(),
    subjects,
    totalCount: sorted.length,
    latestNet: latest.toplamNet,
    avgNet,
    bestNet,
    netDelta,
    avgPaceSecPerQ,
  };
}

// ---------------------------------------------------------------------------
// #5 Haftalık Sakin Özet Raporu Otomasyonu & Konsolide Aile Özeti
// ---------------------------------------------------------------------------

export function getWeeklyDigestAutomationStatus(now: Date = new Date()): {
  isSundayOrWeekendReady: boolean;
  cycleLabel: string;
  badgeText: string;
  helperText: string;
} {
  const day = now.getDay(); // 0 = Pazar, 6 = Cumartesi, 5 = Cuma
  const hour = now.getHours();
  const isSunday = day === 0;
  const isSaturdayEvening = day === 6 && hour >= 16;
  const isReady = isSunday || isSaturdayEvening;

  const monday = new Date(now);
  const mondayOffset = (now.getDay() + 6) % 7;
  monday.setDate(now.getDate() - mondayOffset);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const fmt = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short' });
  const cycleLabel = `${fmt.format(monday)} – ${fmt.format(sunday)}`;

  return {
    isSundayOrWeekendReady: isReady,
    cycleLabel,
    badgeText: isSunday
      ? 'Pazar Akşamı Özeti Hazır'
      : isSaturdayEvening
      ? 'Hafta Sonu Özeti Hazır'
      : 'Hafta İçi Canlı Özet',
    helperText: isReady
      ? `${cycleLabel} dönemi kapanış verileri birleştirildi; tek tıkla indirebilir veya WhatsApp'tan paylaşabilirsiniz.`
      : `${cycleLabel} haftası için canlı çaba özeti. Her Pazar akşamı kapanış raporu otomatik güncellenir.`,
  };
}

export function buildConsolidatedWeeklyFamilyReportHtml(params: {
  student: ParentStudentSummary;
  digest: WeeklyParentDigest;
  goalContract?: ParentGoalContract | null;
  cheers?: ParentCheerBadge[];
  cycleLabel?: string;
}): string {
  const { student, digest, goalContract, cheers = [], cycleLabel } = params;
  const safeName = escapeHtml(student.adSoyad);
  const safeCycle = escapeHtml(cycleLabel || digest.weekStart || toYmdLocal(new Date()));
  const contractTargetMin = goalContract?.haftalikOdakHedefDk ?? student.haftalikHedefDk ?? 600;
  const contractPct =
    student.haftalikHedefTamamlanmaYuzdesi ??
    Math.min(100, Math.round((student.toplamOdakDakika / Math.max(60, contractTargetMin)) * 100));

  const recentCheers = cheers
    .filter((c) => String(c.studentId) === String(student.ogrenciUserId))
    .slice(0, 4);

  const highlightsHtml = digest.highlights.map((h) => `<li>${escapeHtml(h)}</li>`).join('');
  const cheersHtml =
    recentCheers.length > 0
      ? recentCheers
          .map(
            (c) =>
              `<li><strong>${escapeHtml(c.badgeType.replace(/_/g, ' '))}:</strong> ${escapeHtml(c.message)}</li>`
          )
          .join('')
      : '<li>Bu hafta henüz ek rozet gönderilmedi.</li>';

  return `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8" />
<title>${safeName} · Haftalık Aile Özeti</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; padding: 32px; max-width: 760px; margin: auto; line-height: 1.55; }
  h1 { font-size: 22px; margin: 0 0 4px; }
  .meta { color: #475569; font-size: 13px; margin: 0 0 20px; }
  .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-bottom: 18px; }
  .card { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 10px; padding: 12px; }
  .card span { display: block; font-size: 11px; color: #64748b; }
  .card strong { font-size: 18px; }
  .box { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 10px; padding: 14px 16px; margin-top: 14px; }
  h2 { font-size: 14px; margin: 0 0 8px; }
  ul { margin: 6px 0 0 18px; padding: 0; font-size: 13px; }
  @media print { body { padding: 12px; } }
</style>
</head>
<body>
  <h1>${safeName} · Haftalık Sakin Aile Özeti</h1>
  <p class="meta">Dönem: ${safeCycle} · ${escapeHtml(student.sinifDuzeyi)} · ${escapeHtml(student.hedefSinav)}</p>
  <div class="grid">
    <div class="card"><span>İstikrar Skoru</span><strong>%${digest.consistencyScore}</strong></div>
    <div class="card"><span>Hedef Sözleşmesi</span><strong>%${contractPct} (${student.toplamOdakDakika}/${contractTargetMin} dk)</strong></div>
    <div class="card"><span>Tamamlanan Oturum</span><strong>${student.tamamlananOturumSayisi} oturum</strong></div>
  </div>
  <div class="box">
    <h2>Bu Haftanın Öne Çıkan Çabaları</h2>
    <ul>${highlightsHtml}</ul>
  </div>
  <div class="box">
    <h2>Enerji ve Denge Notu</h2>
    <p style="margin:0;font-size:13px">${escapeHtml(digest.energyNote)}</p>
  </div>
  <div class="box">
    <h2>Akşam Yemeği Sohbet Başlatıcısı</h2>
    <p style="margin:0;font-size:13px;font-style:italic">“${escapeHtml(digest.conversationStarter)}”</p>
  </div>
  ${
    goalContract
      ? `<div class="box"><h2>Aile Sözleşmesi Notu</h2><p style="margin:0;font-size:13px">Hedef: ${goalContract.haftalikBlokHedef} blok · ${goalContract.haftalikOdakHedefDk} dk${goalContract.odulHedefi ? ` · Ödül: ${escapeHtml(goalContract.odulHedefi)}` : ''}</p></div>`
      : ''
  }
  <div class="box">
    <h2>Gönderilen Takdir ve Teşvik Rozetleri</h2>
    <ul>${cheersHtml}</ul>
  </div>
</body>
</html>`;
}

// ---------------------------------------------------------------------------
// #6 Veli Ekran / Dikkat Denge Analizi (Saat Dilimi & Ders Yoğunluğu)
// ---------------------------------------------------------------------------

function resolveTimeBucketKey(hour: number): TimeOfDayDistractionBucket['key'] {
  if (hour >= 6 && hour < 12) return 'sabah';
  if (hour >= 12 && hour < 17) return 'ogle';
  if (hour >= 17 && hour < 21) return 'aksam';
  return 'gece';
}

export function buildParentTimeOfDayDistractionAnalysis(
  student: ParentStudentSummary
): TimeOfDayDistractionAnalysis {
  const buckets: TimeOfDayDistractionBucket[] = [
    { key: 'sabah', label: 'Sabah', rangeLabel: '06:00–12:00', plannedCount: 0, completedCount: 0, focusMinutes: 0, distractionEvents: 0, completionPct: 0 },
    { key: 'ogle', label: 'Öğle', rangeLabel: '12:00–17:00', plannedCount: 0, completedCount: 0, focusMinutes: 0, distractionEvents: 0, completionPct: 0 },
    { key: 'aksam', label: 'Akşam', rangeLabel: '17:00–21:00', plannedCount: 0, completedCount: 0, focusMinutes: 0, distractionEvents: 0, completionPct: 0 },
    { key: 'gece', label: 'Gece 21+', rangeLabel: '21:00–06:00', plannedCount: 0, completedCount: 0, focusMinutes: 0, distractionEvents: 0, completionPct: 0 },
  ];
  const bucketByKey = new Map(buckets.map((b) => [b.key, b]));
  const subjectMap = new Map<string, SubjectDistractionBalance>();

  const blocks = student.haftalikBloklar ?? [];
  const totalWarnings = Math.max(0, student.toplamDikkatUyarisi ?? 0);
  const events = student.distractionEvents ?? [];

  for (const blk of blocks) {
    const dt = new Date(blk.baslangicZamani);
    const hour = Number.isNaN(dt.getTime()) ? 17 : dt.getHours();
    const bucket = bucketByKey.get(resolveTimeBucketKey(hour))!;
    bucket.plannedCount += 1;
    const isCompleted = blk.durum === 'tamamlandi';
    if (isCompleted) {
      bucket.completedCount += 1;
      bucket.focusMinutes += Math.max(0, blk.gerceklesenSureDk ?? blk.sureDk ?? 0);
    }

    const subjName = blk.dersAdi || 'Genel';
    const subjEntry = subjectMap.get(subjName) ?? {
      dersAdi: subjName,
      blocksCount: 0,
      completedCount: 0,
      focusMinutes: 0,
      estimatedWarnings: 0,
    };
    subjEntry.blocksCount += 1;
    if (isCompleted) {
      subjEntry.completedCount += 1;
      subjEntry.focusMinutes += Math.max(0, blk.gerceklesenSureDk ?? blk.sureDk ?? 0);
    }
    subjectMap.set(subjName, subjEntry);
  }

  // Eğer gerçek telemetri event'leri varsa saat dilimine ekle; yoksa blok saatlerine göre dengeli dağıt
  if (events.length > 0) {
    for (const ev of events) {
      const dt = new Date(ev.createdAt);
      const hour = Number.isNaN(dt.getTime()) ? 21 : dt.getHours();
      const bucket = bucketByKey.get(resolveTimeBucketKey(hour))!;
      bucket.distractionEvents += 1;
    }
  } else if (totalWarnings > 0 && blocks.length > 0) {
    // Akşam ve gece 21+ ya da atlanan blokların yoğunlaştığı saatlere oranla dağıt
    const weights = buckets.map((b) => {
      const missed = Math.max(0, b.plannedCount - b.completedCount);
      const base = b.plannedCount > 0 ? 1 : 0;
      const lateWeight = b.key === 'gece' ? 2 : b.key === 'aksam' ? 1.5 : 1;
      return (base + missed * 2) * lateWeight;
    });
    const weightSum = weights.reduce((s, w) => s + w, 0) || 1;
    let assigned = 0;
    buckets.forEach((b, idx) => {
      if (idx === buckets.length - 1) {
        b.distractionEvents = Math.max(0, totalWarnings - assigned);
      } else {
        const share = Math.round((weights[idx] / weightSum) * totalWarnings);
        b.distractionEvents = share;
        assigned += share;
      }
    });
  }

  // Ders bazlı dikkat yoğunluğu tahmini
  const subjectList = Array.from(subjectMap.values());
  if (totalWarnings > 0 && subjectList.length > 0) {
    const subjWeights = subjectList.map((s) => {
      const uncompleted = Math.max(0, s.blocksCount - s.completedCount);
      return Math.max(1, uncompleted * 2 + s.blocksCount);
    });
    const totalSubjWeight = subjWeights.reduce((sum, w) => sum + w, 0) || 1;
    let distributed = 0;
    subjectList.forEach((s, idx) => {
      if (idx === subjectList.length - 1) {
        s.estimatedWarnings = Math.max(0, totalWarnings - distributed);
      } else {
        const share = Math.round((subjWeights[idx] / totalSubjWeight) * totalWarnings);
        s.estimatedWarnings = share;
        distributed += share;
      }
    });
  }

  for (const b of buckets) {
    b.completionPct =
      b.plannedCount > 0 ? Math.round((b.completedCount / b.plannedCount) * 100) : 0;
  }

  const activeBuckets = buckets.filter((b) => b.plannedCount > 0 || b.distractionEvents > 0);
  const peakBucket =
    [...activeBuckets].sort(
      (a, b) => b.completionPct - a.completionPct || b.focusMinutes - a.focusMinutes
    )[0] ?? null;
  const sensitiveBucket =
    [...activeBuckets]
      .filter((b) => b.distractionEvents > 0 || b.plannedCount > b.completedCount)
      .sort(
        (a, b) =>
          b.distractionEvents - a.distractionEvents ||
          (b.plannedCount - b.completedCount) - (a.plannedCount - a.completedCount)
      )[0] ?? null;

  const totalDistractionEvents =
    events.length > 0
      ? events.length
      : Math.max(totalWarnings, buckets.reduce((s, b) => s + b.distractionEvents, 0));

  const calmSummaryText =
    blocks.length === 0 && events.length === 0
      ? 'Henüz saat dilimi analizi oluşturacak kadar oturum kaydı birikmedi.'
      : peakBucket && sensitiveBucket && sensitiveBucket.key !== peakBucket.key
      ? `${student.adSoyad} en yüksek odak verimini ${peakBucket.label} (${peakBucket.rangeLabel}) saatlerinde yakalıyor. ${sensitiveBucket.label} (${sensitiveBucket.rangeLabel}) diliminde ise zihinsel yorgunluk veya bildirim bölünmesi daha belirgin; zor konuları ${peakBucket.label.toLowerCase()} dilimine almak dengeyi güçlendirebilir.`
      : peakBucket
      ? `${student.adSoyad} bu hafta özellikle ${peakBucket.label} (${peakBucket.rangeLabel}) diliminde düzenli bir tempo sürdürdü.`
      : 'Odak ve dikkat verileri dengeli ilerliyor.';

  return {
    hasData: blocks.length > 0 || totalDistractionEvents > 0,
    buckets,
    bySubject: subjectList.sort((a, b) => b.focusMinutes - a.focusMinutes),
    peakFocusBucketLabel: peakBucket ? `${peakBucket.label} (${peakBucket.rangeLabel})` : null,
    sensitiveBucketLabel: sensitiveBucket
      ? `${sensitiveBucket.label} (${sensitiveBucket.rangeLabel})`
      : null,
    totalDistractionEvents,
    calmSummaryText,
  };
}

// ---------------------------------------------------------------------------
// #8 Gerçek Öğrenci Verisiyle Beslenen Kapalı Döngü Isı Haritası Birleştirici
// ---------------------------------------------------------------------------

export function matchAssignmentOrTopicToCol(
  text: string,
  cols: MasteryHeatmapTopicCol[]
): MasteryHeatmapTopicCol | null {
  const norm = normalizeText(text);
  if (!norm) return null;

  // Direkt konu başlığı / ID eşleşmesi
  for (const col of cols) {
    if (norm.includes(normalizeText(col.topicId))) return col;
    const topicWords = normalizeText(col.topicName)
      .split(/[\s,·()]+/)
      .filter((w) => w.length >= 4);
    if (topicWords.some((w) => norm.includes(w))) {
      return col;
    }
  }

  // Ders adına göre ilk sütuna düş
  for (const col of cols) {
    if (norm.includes(normalizeText(col.subject))) return col;
  }

  return null;
}

export function curriculumStatusToBaselineScore(status: CurriculumTopicStatus): number {
  if (status === 'tamamlandi') return 88;
  if (status === 'calisiliyor') return 62;
  if (status === 'tekrar_gerekli') return 42;
  return 28;
}

export function mergeRealDataIntoMasteryHeatmap(params: {
  topics: MasteryHeatmapTopicCol[];
  baseRows: MasteryHeatmapStudentRow[];
  classGroups?: ClassGroupSummary[];
  studentDetailsById?: Record<number, TeacherStudentDetail | undefined>;
}): {
  rows: MasteryHeatmapStudentRow[];
  liveCellCount: number;
  hasRealSignals: boolean;
} {
  const { topics, baseRows, classGroups = [], studentDetailsById = {} } = params;
  const scoreSamples = new Map<string, { sum: number; count: number; extraMistakes: number }>();
  let liveCellCount = 0;

  const pushSample = (
    studentId: number,
    topicId: string,
    scorePct: number | null,
    mistakesDelta: number
  ) => {
    const key = `${studentId}:${topicId}`;
    const cur = scoreSamples.get(key) ?? { sum: 0, count: 0, extraMistakes: 0 };
    if (scorePct !== null && Number.isFinite(scorePct)) {
      cur.sum += Math.max(0, Math.min(100, Math.round(scorePct)));
      cur.count += 1;
    }
    if (mistakesDelta > 0) {
      cur.extraMistakes += mistakesDelta;
    }
    scoreSamples.set(key, cur);
  };

  // 1) İnteraktif quiz / notlandırılmış ödev teslimlerinden gelen gerçek skorlar
  for (const group of classGroups) {
    for (const assignment of group.assignments ?? []) {
      const topicIdToFind = assignment.structuredQuiz?.topicId;
      const matchedCol =
        (topicIdToFind ? topics.find((t) => t.topicId === topicIdToFind) : undefined) ??
        matchAssignmentOrTopicToCol(
          `${assignment.structuredQuiz?.subject ?? ''} ${assignment.structuredQuiz?.topicName ?? ''} ${assignment.baslik} ${assignment.aciklama ?? ''}`,
          topics
        );
      if (!matchedCol) continue;

      for (const sub of assignment.submissions ?? []) {
        let scorePct: number | null = null;
        let wrongCount = 0;
        if (sub.quizAttempt) {
          scorePct = sub.quizAttempt.scorePct;
          wrongCount = Math.max(0, sub.quizAttempt.totalQuestions - sub.quizAttempt.correctCount);
        } else if (sub.notPuan) {
          const m = /(\d+(?:[.,]\d+)?)/.exec(sub.notPuan);
          if (m) {
            const val = Number(m[1].replace(',', '.'));
            if (Number.isFinite(val)) {
              scorePct = val <= 10 ? val * 10 : Math.min(100, val);
              wrongCount = scorePct < 50 ? 2 : scorePct < 75 ? 1 : 0;
            }
          }
        }
        if (scorePct !== null) {
          pushSample(sub.ogrenciUserId, matchedCol.topicId, scorePct, wrongCount);
        }
      }
    }
  }

  // 2) Öğrenci detayındaki Yanlış Kutusu & Müfredat durumu
  for (const [rawId, detail] of Object.entries(studentDetailsById)) {
    if (!detail) continue;
    const studentId = Number(rawId);
    if (!Number.isInteger(studentId)) continue;

    for (const card of detail.yanlisKutusuOzeti?.sonKartlar ?? []) {
      const col = matchAssignmentOrTopicToCol(`${card.dersAdi} ${card.konu}`, topics);
      if (!col) continue;
      // Tekrar edilmeyen yeni kart puanı düşürür, pekiştirilen kart destekler
      const score = card.stage >= 3 ? 82 : card.stage === 2 ? 68 : card.stage === 1 ? 52 : 35;
      pushSample(studentId, col.topicId, score, card.stage >= 3 ? 0 : 1);
    }

    for (const top of detail.mufredatOzeti?.sonKonular ?? []) {
      const col =
        topics.find((t) => t.topicId === top.id) ??
        matchAssignmentOrTopicToCol(`${top.dersAdi} ${top.konu}`, topics);
      if (!col) continue;
      if (top.durum !== 'baslanmadi') {
        pushSample(studentId, col.topicId, curriculumStatusToBaselineScore(top.durum), 0);
      }
    }
  }

  const rows = baseRows.map((row) => {
    const nextScores: Record<string, { score: number; mistakeCount: number }> = {
      ...row.scoresByTopic,
    };

    for (const col of topics) {
      const key = `${row.studentId}:${col.topicId}`;
      const sample = scoreSamples.get(key);
      if (sample && (sample.count > 0 || sample.extraMistakes > 0)) {
        liveCellCount += 1;
        const baseCell = nextScores[col.topicId] ?? { score: 65, mistakeCount: 0 };
        const computedScore =
          sample.count > 0 ? Math.round(sample.sum / sample.count) : baseCell.score;
        nextScores[col.topicId] = {
          score: computedScore,
          mistakeCount: Math.max(sample.extraMistakes, computedScore < 40 ? 3 : computedScore < 75 ? 1 : 0),
        };
      }
    }

    return {
      ...row,
      scoresByTopic: nextScores,
    };
  });

  return {
    rows,
    liveCellCount,
    hasRealSignals: liveCellCount > 0,
  };
}

export function resolveHeatmapTopicColumnsFromCatalog(
  existingCols: MasteryHeatmapTopicCol[],
  academicState?: AcademicToolkitState | null
): MasteryHeatmapTopicCol[] {
  if (!academicState?.curriculumStatus) return existingCols;
  const activeIds = Object.keys(academicState.curriculumStatus);
  if (activeIds.length === 0) return existingCols;
  const extra = CURRICULUM_CATALOG.filter(
    (c) =>
      activeIds.includes(c.id) && !existingCols.some((ex) => ex.topicId === c.id)
  )
    .slice(0, 2)
    .map((c) => ({ topicId: c.id, subject: c.dersAdi, topicName: c.konu }));
  return [...existingCols, ...extra];
}
