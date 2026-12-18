// src/utils/powerSuite.ts
// Yeni Öğrenci (#1–#4), Veli (#5–#7), Öğretmen (#8–#10) ve Haftalık Karşılaştırma (#13)
// için saf TypeScript mantık + yerel depolama yardımcıları.

import type {
  CurriculumTopicStatus,
  ExamCalendarEvent,
  FocusSession,
  MistakeCard,
  StudyBlock,
  TrialExamRecord,
  TrialExamType,
} from '../types/timecoach.ts';

function safeHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function readPowerJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writePowerJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // depolama kapalıysa sessizce geç
  }
}

export function getLocalDateKey(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function normalizeTrKey(value: string): string {
  return String(value ?? '').trim().toLocaleLowerCase('tr-TR');
}

function escapeIcsText(value: string): string {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

// ============================================================
// #1: Sesli / Flashcard Konu Kartları (SM-2 Aktif Hatırlama)
// ============================================================

export interface FlashcardItem {
  id: string;
  dersAdi: string;
  front: string;
  back: string;
  source: 'mistake' | 'curriculum' | 'custom';
  intervalDays: number;
  easeFactor: number;
  repetitions: number;
  dueAt: string; // ISO
  lastRatedAt?: string | null;
}

export type FlashcardRating = 'again' | 'hard' | 'good';

export function rateFlashcardSM2(
  card: FlashcardItem,
  rating: FlashcardRating,
  now: Date = new Date()
): FlashcardItem {
  let ease = Number.isFinite(card.easeFactor) ? card.easeFactor : 2.5;
  let reps = Number.isFinite(card.repetitions) ? card.repetitions : 0;
  let interval = Number.isFinite(card.intervalDays) ? card.intervalDays : 1;

  if (rating === 'again') {
    reps = 0;
    interval = 1;
    ease = Math.max(1.3, Number((ease - 0.2).toFixed(2)));
  } else if (rating === 'hard') {
    reps = reps + 1;
    interval = reps === 1 ? 1 : Math.max(2, Math.round(interval * 1.25));
    ease = Math.max(1.3, Number((ease - 0.08).toFixed(2)));
  } else {
    reps = reps + 1;
    if (reps === 1) interval = 2;
    else if (reps === 2) interval = 5;
    else interval = Math.min(60, Math.round(interval * ease));
    ease = Math.min(3.0, Number((ease + 0.08).toFixed(2)));
  }

  const due = new Date(now.getTime() + interval * 24 * 60 * 60 * 1000);
  return {
    ...card,
    easeFactor: ease,
    repetitions: reps,
    intervalDays: interval,
    dueAt: due.toISOString(),
    lastRatedAt: now.toISOString(),
  };
}

export function isFlashcardDue(card: FlashcardItem, now: Date = new Date()): boolean {
  const ts = Date.parse(card.dueAt);
  if (Number.isNaN(ts)) return true;
  return ts <= now.getTime();
}

export function generateFlashcardsFromSources(params: {
  existing: FlashcardItem[];
  mistakeCards: MistakeCard[];
  curriculumStatus: Record<string, CurriculumTopicStatus>;
  now?: Date;
}): FlashcardItem[] {
  const now = params.now ?? new Date();
  const seen = new Set(
    params.existing.map((c) => `${normalizeTrKey(c.dersAdi)}::${normalizeTrKey(c.front)}`)
  );
  const added: FlashcardItem[] = [];

  for (const m of params.mistakeCards) {
    const front = `${m.konu} — Hangi noktada dikkat etmeliyim?`;
    const key = `${normalizeTrKey(m.dersAdi)}::${normalizeTrKey(front)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    added.push({
      id: `fc-m-${m.id}`,
      dersAdi: m.dersAdi,
      front,
      back: `${m.notMetni}${m.ipucu ? ` · İpucu: ${m.ipucu}` : ''}`,
      source: 'mistake',
      intervalDays: 1,
      easeFactor: 2.5,
      repetitions: 0,
      dueAt: now.toISOString(),
    });
  }

  const reviewTopics = Object.entries(params.curriculumStatus).filter(
    ([, status]) => status === 'tekrar_gerekli'
  );
  for (const [topicId] of reviewTopics.slice(0, 6)) {
    const pretty = topicId.replace(/[-_]+/g, ' ').replace(/\b\w/g, (ch) => ch.toLocaleUpperCase('tr-TR'));
    const front = `${pretty} konusunun temel kuralı nedir?`;
    const key = `${normalizeTrKey('Genel Tekrar')}::${normalizeTrKey(front)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    added.push({
      id: `fc-c-${topicId}`,
      dersAdi: 'Genel Tekrar',
      front,
      back: 'Bu konu müfredatta "Tekrar Gerekli" olarak işaretlendi. Kendi özetini arka yüze ekleyerek aktif hatırlamayı güçlendir.',
      source: 'curriculum',
      intervalDays: 1,
      easeFactor: 2.5,
      repetitions: 0,
      dueAt: now.toISOString(),
    });
  }

  return [...added, ...params.existing];
}

// ============================================================
// #2: Sınav Günü & Optik Form Provası
// ============================================================

export interface OpticalSectionConfig {
  id: string;
  dersAdi: string;
  questionCount: number;
  startNumber: number;
}

export type OpticalChoice = 'A' | 'B' | 'C' | 'D' | 'E' | null;

export interface OpticalExamScoreSummary {
  totalQuestions: number;
  markedCount: number;
  flaggedCount: number;
  blankCount: number;
  correctCount: number;
  wrongCount: number;
  netScore: number;
  bySubject: Array<{
    dersAdi: string;
    total: number;
    marked: number;
    blank: number;
    flagged: number;
  }>;
}

export function buildOpticalSections(examType: TrialExamType): OpticalSectionConfig[] {
  if (examType === 'LGS') {
    const raw = [
      { id: 'turkce', dersAdi: 'Türkçe', questionCount: 20 },
      { id: 'mat', dersAdi: 'Matematik', questionCount: 20 },
      { id: 'fen', dersAdi: 'Fen Bilimleri', questionCount: 20 },
      { id: 'inkilap', dersAdi: 'İnkılap Tarihi', questionCount: 10 },
      { id: 'din', dersAdi: 'Din Kültürü', questionCount: 10 },
      { id: 'ing', dersAdi: 'İngilizce', questionCount: 10 },
    ];
    let cursor = 1;
    return raw.map((r) => {
      const item = { ...r, startNumber: cursor };
      cursor += r.questionCount;
      return item;
    });
  }

  if (examType === 'AYT') {
    const raw = [
      { id: 'mat', dersAdi: 'Matematik', questionCount: 40 },
      { id: 'fiz', dersAdi: 'Fizik', questionCount: 14 },
      { id: 'kim', dersAdi: 'Kimya', questionCount: 13 },
      { id: 'biy', dersAdi: 'Biyoloji', questionCount: 13 },
    ];
    let cursor = 1;
    return raw.map((r) => {
      const item = { ...r, startNumber: cursor };
      cursor += r.questionCount;
      return item;
    });
  }

  const raw = [
    { id: 'turkce', dersAdi: 'Türkçe', questionCount: 40 },
    { id: 'sosyal', dersAdi: 'Sosyal Bilimler', questionCount: 20 },
    { id: 'mat', dersAdi: 'Matematik', questionCount: 40 },
    { id: 'fen', dersAdi: 'Fen Bilimleri', questionCount: 20 },
  ];
  let cursor = 1;
  return raw.map((r) => {
    const item = { ...r, startNumber: cursor };
    cursor += r.questionCount;
    return item;
  });
}

export function computeOpticalExamSummary(params: {
  examType: TrialExamType;
  sections: OpticalSectionConfig[];
  answers: Record<number, OpticalChoice>;
  flagged: Record<number, boolean>;
  answerKey?: Record<number, OpticalChoice>;
}): OpticalExamScoreSummary {
  const penaltyDivisor = params.examType === 'LGS' ? 3 : 4;
  let totalQuestions = 0;
  let markedCount = 0;
  let flaggedCount = 0;
  let correctCount = 0;
  let wrongCount = 0;

  const bySubject = params.sections.map((sec) => {
    let marked = 0;
    let flagged = 0;
    for (let i = 0; i < sec.questionCount; i += 1) {
      const qNum = sec.startNumber + i;
      totalQuestions += 1;
      const ans = params.answers[qNum] ?? null;
      if (ans) {
        marked += 1;
        markedCount += 1;
        const keyAns = params.answerKey?.[qNum] ?? null;
        if (keyAns) {
          if (keyAns === ans) correctCount += 1;
          else wrongCount += 1;
        }
      }
      if (params.flagged[qNum]) {
        flagged += 1;
        flaggedCount += 1;
      }
    }
    return {
      dersAdi: sec.dersAdi,
      total: sec.questionCount,
      marked,
      blank: sec.questionCount - marked,
      flagged,
    };
  });

  const hasKey = params.answerKey && Object.keys(params.answerKey).length > 0;
  const netScore = hasKey
    ? Number((correctCount - wrongCount / penaltyDivisor).toFixed(2))
    : 0;

  return {
    totalQuestions,
    markedCount,
    flaggedCount,
    blankCount: Math.max(0, totalQuestions - markedCount),
    correctCount,
    wrongCount,
    netScore,
    bySubject,
  };
}

// ============================================================
// #3: Konu Başına Kaynak / Kitap Takibi
// ============================================================

export interface StudyBookResource {
  id: string;
  dersAdi: string;
  title: string; // Örn: "3D TYT Matematik"
  currentUnit: string;
  completedTests: number;
  totalTests: number;
  updatedAt: string;
}

export function calcBookProgressPct(book: StudyBookResource): number {
  if (!book.totalTests || book.totalTests <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((book.completedTests / book.totalTests) * 100)));
}

// ============================================================
// #4: Haftalık Ders İçi Not / Formül Kağıdı
// ============================================================

export interface SubjectNoteSheet {
  id: string;
  dersAdi: string;
  title: string;
  content: string;
  updatedAt: string;
}

export function buildPrintableFormulaSheetHtml(params: {
  studentName: string;
  dersAdi: string;
  notes: SubjectNoteSheet[];
  mistakeTips: MistakeCard[];
}): string {
  const noteHtml = params.notes.length
    ? params.notes
        .map(
          (n) =>
            `<div class="card"><h3>${safeHtml(n.title)}</h3><pre>${safeHtml(n.content)}</pre></div>`
        )
        .join('')
    : `<p class="muted">Bu ders için henüz kayıtlı not veya formül bulunmuyor.</p>`;

  const tipsHtml = params.mistakeTips.length
    ? `<ul>${params.mistakeTips
        .slice(0, 8)
        .map((m) => `<li><strong>${safeHtml(m.konu)}:</strong> ${safeHtml(m.notMetni)}</li>`)
        .join('')}</ul>`
    : `<p class="muted">Henüz yanlış kutusu notu eklenmemiş.</p>`;

  return `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8" />
<title>${safeHtml(params.dersAdi)} · Özet & Formül Kağıdı</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; max-width: 820px; margin: 28px auto; padding: 0 20px; }
  h1 { margin: 0 0 4px; font-size: 22px; }
  .meta { color: #475569; font-size: 13px; margin-bottom: 20px; }
  h2 { font-size: 15px; border-bottom: 1px solid #cbd5e1; padding-bottom: 6px; margin-top: 22px; }
  .card { border: 1px solid #cbd5e1; border-radius: 10px; padding: 12px 14px; margin-bottom: 10px; background: #f8fafc; }
  .card h3 { margin: 0 0 6px; font-size: 14px; }
  pre { margin: 0; white-space: pre-wrap; font-family: inherit; font-size: 13px; line-height: 1.5; }
  .muted { color: #64748b; font-size: 13px; }
  ul { padding-left: 18px; font-size: 13px; line-height: 1.6; }
  @media print { body { margin: 12px; } }
</style>
</head>
<body>
  <h1>${safeHtml(params.dersAdi)} — Tek Sayfalık Özet &amp; Formül Kağıdı</h1>
  <div class="meta">${safeHtml(params.studentName)} · TimeCoach AI · ${new Date().toLocaleDateString('tr-TR')}</div>
  <h2>Formüller ve Kısa Notlar</h2>
  ${noteHtml}
  <h2>Dikkat Edilecek Hata Notları</h2>
  ${tipsHtml}
</body>
</html>`;
}

// ============================================================
// #5: Veli Olumlu Başarı & Dönüm Noktası Takvimi (Son 30 Gün)
// ============================================================

export interface PositiveMilestoneEntry {
  id: string;
  dateLabel: string;
  title: string;
  detail: string;
  category: 'streak' | 'block' | 'exam' | 'goal';
}

export function buildPositiveMilestoneTimeline(params: {
  blocks: StudyBlock[];
  sessions: FocusSession[];
  exams?: TrialExamRecord[];
  streakDays?: number;
  now?: Date;
}): PositiveMilestoneEntry[] {
  const now = params.now ?? new Date();
  const thirtyDaysAgo = now.getTime() - 30 * 24 * 60 * 60 * 1000;
  const entries: PositiveMilestoneEntry[] = [];

  if ((params.streakDays ?? 0) >= 3) {
    entries.push({
      id: `streak-${params.streakDays}`,
      dateLabel: 'Aktif Seri',
      title: `${params.streakDays} günlük çalışma ritmi korundu`,
      detail: 'Düzenli küçük adımlar kalıcı başarıyı güçlendiriyor.',
      category: 'streak',
    });
  }

  const completedBlocks = params.blocks
    .filter((b) => {
      const ts = Date.parse(b.baslangicZamani);
      return b.durum === 'tamamlandi' && (!Number.isNaN(ts) ? ts >= thirtyDaysAgo : true);
    })
    .sort((a, b) => (Date.parse(b.baslangicZamani) || 0) - (Date.parse(a.baslangicZamani) || 0));

  if (completedBlocks.length >= 3) {
    entries.push({
      id: `goal-blocks-${completedBlocks.length}`,
      dateLabel: 'Son 30 Gün',
      title: `${completedBlocks.length} çalışma bloğu tamamlandı`,
      detail: `Toplam ${completedBlocks.reduce((acc, b) => acc + b.sureDk, 0)} dakikalık planlı emek kaydedildi.`,
      category: 'goal',
    });
  }

  for (const b of completedBlocks.slice(0, 4)) {
    const dt = new Date(b.baslangicZamani);
    entries.push({
      id: `blk-${b.blockId}`,
      dateLabel: Number.isNaN(dt.getTime())
        ? 'Tamamlandı'
        : dt.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' }),
      title: `${b.dersAdi} bloğu tamamlandı`,
      detail: `${b.sureDk} dk odak${b.konuNotu ? ` · ${b.konuNotu}` : ''}`,
      category: 'block',
    });
  }

  if (params.exams && params.exams.length >= 2) {
    const sorted = [...params.exams].sort(
      (a, b) => (Date.parse(b.tarih) || 0) - (Date.parse(a.tarih) || 0)
    );
    const latest = sorted[0];
    const prev = sorted[1];
    const delta = Number((latest.toplamNet - prev.toplamNet).toFixed(2));
    if (delta > 0) {
      entries.push({
        id: `exam-gain-${latest.id}`,
        dateLabel: latest.tarih,
        title: `Deneme netinde +${delta} artış`,
        detail: `${latest.sinavAdi} sınavında ${latest.toplamNet} nete ulaşıldı.`,
        category: 'exam',
      });
    }
  }

  const focusedMin = params.sessions
    .filter((s) => {
      const ts = Date.parse(s.bitisZamani ?? s.baslangicZamani ?? '');
      return !Number.isNaN(ts) && ts >= thirtyDaysAgo;
    })
    .reduce((sum, s) => sum + (s.gerceklesenSure || 0), 0);

  if (focusedMin >= 120 && entries.length < 6) {
    entries.push({
      id: `focus-sum-${focusedMin}`,
      dateLabel: 'Son 30 Gün',
      title: `${focusedMin} dk kesintisiz odak süresi`,
      detail: 'Çalışma masasında geçirilen kaliteli zaman istikrarlı biçimde artıyor.',
      category: 'goal',
    });
  }

  return entries.slice(0, 7);
}

// ============================================================
// #6: Veli Sınav Haftası Sessiz Ev Planı
// ============================================================

export interface ExamWeekHomePlanDay {
  id: string;
  dayLabel: string;
  tempoLabel: 'Hafif Tempo' | 'Yüksek Destek' | 'Tam Dinlenme';
  suggestion: string;
  checklist: string[];
}

export function buildExamWeekHomePlan(
  exams: Array<{ title: string; date: string; subject?: string }>,
  now: Date = new Date()
): ExamWeekHomePlanDay[] {
  const upcoming = [...exams]
    .map((e) => ({ ...e, diffDays: Math.ceil((Date.parse(e.date) - now.getTime()) / (24 * 60 * 60 * 1000)) }))
    .filter((e) => Number.isFinite(e.diffDays) && e.diffDays >= 0 && e.diffDays <= 14)
    .sort((a, b) => a.diffDays - b.diffDays);

  const nextExam = upcoming[0];
  const examLabel = nextExam ? `${nextExam.title}${nextExam.subject ? ` (${nextExam.subject})` : ''}` : 'Yaklaşan Sınav Haftası';
  const countdownPrefix = nextExam
    ? nextExam.diffDays === 0
      ? 'Bugün'
      : `Sınava ${nextExam.diffDays} Gün Kala`
    : '1. Gün';

  return [
    {
      id: 'd-3',
      dayLabel: nextExam ? `${countdownPrefix} · ${examLabel}` : '1. Gün · Hazırlık',
      tempoLabel: 'Yüksek Destek',
      suggestion: 'Kısa konu tekrarlarına alan açın; akşam saatlerinde ev gürültüsünü düşürün.',
      checklist: [
        '17:00–20:00 arası TV / yüksek sesli etkinlikleri azalt',
        'Çalışma masasında su ve kısa mola atıştırmalığı hazırla',
      ],
    },
    {
      id: 'd-1',
      dayLabel: nextExam ? 'Sınavdan 1 Gün Önce' : '2. Gün · Hafifleme',
      tempoLabel: 'Hafif Tempo',
      suggestion: 'Yeni konu yüklemek yerine sakin motivasyon ve erken uyku düzenine odaklanın.',
      checklist: [
        'Sınav araç-gereçlerini akşamdan hazırla',
        'Ekran kullanımını 22:00 civarında sonlandır, uyku düzenini koru',
      ],
    },
    {
      id: 'd-0',
      dayLabel: nextExam ? 'Sınav Günü Akşamı' : '3. Gün · Toparlanma',
      tempoLabel: 'Tam Dinlenme',
      suggestion: 'Hata saymak yerine emeği takdir edin; zihinsel dinlenme için serbest zaman tanıyın.',
      checklist: [
        '“Nasıl geçti?” yerine “Sana nasıl iyi gelir?” sorusuyla karşıla',
        'Kısa yürüyüş veya sevilen bir aile aktivitesi planla',
      ],
    },
  ];
}

// ============================================================
// #7: Kısa Öğretmen–Veli 15 dk Randevu Talebi
// ============================================================

export type AppointmentStatus = 'bekliyor' | 'onaylandi' | 'reddedildi';

export interface ParentTeacherAppointment {
  id: string;
  studentId?: number;
  studentName: string;
  parentName: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  topic: string;
  status: AppointmentStatus;
  teacherNote?: string;
  createdAt: string;
}

export function createAppointmentIcsContent(appt: ParentTeacherAppointment): string {
  const cleanDate = appt.date.replace(/-/g, '');
  const [hhRaw = '16', mmRaw = '00'] = appt.time.split(':');
  const hh = hhRaw.padStart(2, '0');
  const mm = mmRaw.padStart(2, '0');
  const pad = (n: number) => String(n).padStart(2, '0');
  const parsedStart = new Date(`${appt.date}T${hh}:${mm}:00`);
  const startDate = Number.isNaN(parsedStart.getTime()) ? new Date() : parsedStart;
  const endDate = new Date(startDate.getTime() + 15 * 60 * 1000);
  const start = Number.isNaN(parsedStart.getTime())
    ? `${startDate.getFullYear()}${pad(startDate.getMonth() + 1)}${pad(startDate.getDate())}T${pad(startDate.getHours())}${pad(startDate.getMinutes())}00`
    : `${cleanDate}T${hh}${mm}00`;
  const end = `${endDate.getFullYear()}${pad(endDate.getMonth() + 1)}${pad(endDate.getDate())}T${pad(endDate.getHours())}${pad(endDate.getMinutes())}00`;

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TimeCoach AI//TR',
    'BEGIN:VEVENT',
    `UID:${appt.id}@timecoach.local`,
    `DTSTART:${start}`,
    `DTEND:${end}`,
    `SUMMARY:${escapeIcsText(`15 dk Veli–Öğretmen Görüşmesi (${appt.studentName})`)}`,
    `DESCRIPTION:${escapeIcsText(appt.topic)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

// ============================================================
// #8: Sınıf İçi Anlık Yoklama & Ödev Checklist
// ============================================================

export type AttendanceStatus = 'katildi' | 'gec' | 'yok';

export interface ClassAttendanceEntry {
  studentId: number;
  status: AttendanceStatus;
  homeworkDone: boolean;
}

export interface ClassAttendanceSummary {
  total: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  homeworkDoneCount: number;
  missingHomeworkStudentIds: number[];
}

export function summarizeAttendance(entries: ClassAttendanceEntry[]): ClassAttendanceSummary {
  let presentCount = 0;
  let lateCount = 0;
  let absentCount = 0;
  let homeworkDoneCount = 0;
  const missingHomeworkStudentIds: number[] = [];

  for (const e of entries) {
    if (e.status === 'katildi') presentCount += 1;
    else if (e.status === 'gec') lateCount += 1;
    else absentCount += 1;

    if (e.homeworkDone) homeworkDoneCount += 1;
    else missingHomeworkStudentIds.push(e.studentId);
  }

  return {
    total: entries.length,
    presentCount,
    lateCount,
    absentCount,
    homeworkDoneCount,
    missingHomeworkStudentIds,
  };
}

// ============================================================
// #9: Sınav Kağıdı / Konu Dağılımı Şablonu
// ============================================================

export interface ExamBlueprintQuestion {
  number: number;
  topic: string;
  dersAdi: string;
  wrongCount: number;
  totalStudents: number;
}

export interface ExamBlueprintTemplate {
  id: string;
  title: string;
  createdAt: string;
  questions: ExamBlueprintQuestion[];
}

export function analyzeBlueprintErrors(questions: ExamBlueprintQuestion[]) {
  const ranked = questions.map((q) => {
    const total = Math.max(1, q.totalStudents);
    const errorPct = Math.min(100, Math.round((Math.max(0, q.wrongCount) / total) * 100));
    return { ...q, errorPct };
  });
  ranked.sort((a, b) => b.errorPct - a.errorPct);

  const byTopic = new Map<string, { topic: string; avgErrorPct: number; count: number; sum: number }>();
  for (const q of ranked) {
    const cur = byTopic.get(q.topic) ?? { topic: q.topic, avgErrorPct: 0, count: 0, sum: 0 };
    cur.count += 1;
    cur.sum += q.errorPct;
    cur.avgErrorPct = Math.round(cur.sum / cur.count);
    byTopic.set(q.topic, cur);
  }

  return {
    ranked,
    hardestQuestion: ranked[0] ?? null,
    weakTopics: [...byTopic.values()].sort((a, b) => b.avgErrorPct - a.avgErrorPct),
  };
}

// ============================================================
// #10: Bireysel Öğrenci Gelişim Notu & Müdahale Geçmişi
// ============================================================

export interface TeacherStudentNote {
  id: string;
  studentId: number;
  text: string;
  createdAt: string;
}

export interface RemedialImpactEntry {
  id: string;
  studentId: number;
  topic: string;
  assignedDate: string;
  beforePct: number;
  afterPct: number;
}

export function summarizeRemedialImpact(entries: RemedialImpactEntry[]) {
  if (entries.length === 0) {
    return { count: 0, avgDeltaPct: 0, improvedCount: 0 };
  }
  const deltas = entries.map((e) => e.afterPct - e.beforePct);
  const sum = deltas.reduce((a, b) => a + b, 0);
  return {
    count: entries.length,
    avgDeltaPct: Math.round(sum / entries.length),
    improvedCount: deltas.filter((d) => d > 0).length,
  };
}

// ============================================================
// #13: Haftalık Veri Karşılaştırma (Bu Hafta vs Geçen Hafta)
// ============================================================

export interface WeeklyComparisonSummary {
  thisWeekFocusMin: number;
  lastWeekFocusMin: number;
  focusDeltaMin: number;
  focusDeltaPct: number | null;
  thisWeekCompletedBlocks: number;
  lastWeekCompletedBlocks: number;
  blocksDelta: number;
  thisWeekWarnings: number;
  lastWeekWarnings: number;
  warningsDelta: number;
}

export function computeWeeklyComparison(params: {
  blocks: StudyBlock[];
  sessions: FocusSession[];
  now?: Date;
}): WeeklyComparisonSummary {
  const now = params.now ?? new Date();
  const msDay = 24 * 60 * 60 * 1000;
  const startThisWeek = now.getTime() - 7 * msDay;
  const startLastWeek = now.getTime() - 14 * msDay;

  let thisWeekFocusMin = 0;
  let lastWeekFocusMin = 0;
  let thisWeekWarnings = 0;
  let lastWeekWarnings = 0;

  for (const s of params.sessions) {
    const ts = Date.parse(s.bitisZamani ?? s.baslangicZamani ?? '');
    if (Number.isNaN(ts)) continue;
    if (ts >= startThisWeek && ts <= now.getTime() + msDay) {
      thisWeekFocusMin += s.gerceklesenSure || 0;
      thisWeekWarnings += s.engellenenUygulamaSayisi || 0;
    } else if (ts >= startLastWeek && ts < startThisWeek) {
      lastWeekFocusMin += s.gerceklesenSure || 0;
      lastWeekWarnings += s.engellenenUygulamaSayisi || 0;
    }
  }

  let thisWeekCompletedBlocks = 0;
  let lastWeekCompletedBlocks = 0;
  for (const b of params.blocks) {
    if (b.durum !== 'tamamlandi') continue;
    const ts = Date.parse(b.baslangicZamani);
    if (Number.isNaN(ts)) continue;
    if (ts >= startThisWeek && ts <= now.getTime() + msDay) {
      thisWeekCompletedBlocks += 1;
    } else if (ts >= startLastWeek && ts < startThisWeek) {
      lastWeekCompletedBlocks += 1;
    }
  }

  const focusDeltaMin = thisWeekFocusMin - lastWeekFocusMin;
  const focusDeltaPct =
    lastWeekFocusMin > 0 ? Math.round((focusDeltaMin / lastWeekFocusMin) * 100) : null;

  return {
    thisWeekFocusMin,
    lastWeekFocusMin,
    focusDeltaMin,
    focusDeltaPct,
    thisWeekCompletedBlocks,
    lastWeekCompletedBlocks,
    blocksDelta: thisWeekCompletedBlocks - lastWeekCompletedBlocks,
    thisWeekWarnings,
    lastWeekWarnings,
    warningsDelta: thisWeekWarnings - lastWeekWarnings,
  };
}

export function extractExamEventsForHomePlan(
  events?: ExamCalendarEvent[]
): Array<{ title: string; date: string; subject?: string }> {
  if (!events || events.length === 0) return [];
  return events.map((e) => ({
    title: e.baslik,
    date: e.tarih,
    subject: e.dersAdi,
  }));
}

// ============================================================
// Yeni Eklemeler: Cevap Anahtarı, Hız Kronometresi, Toplu ICS,
// CSV Dışa/İçe Aktarım, Müsaitlik Slotları, Şube Karşılaştırma
// ============================================================

export function parseOpticalAnswerKey(raw: string): Record<number, OpticalChoice> {
  const cleaned = String(raw ?? '')
    .toUpperCase()
    .replace(/\d+\s*[.):\-]/g, ' ')
    .replace(/[^ABCDE\s,;|\-/]/g, '');
  const tokens = cleaned
    .split(/[\s,;|\-/]+/)
    .flatMap((tok) => (tok.length > 1 ? tok.split('') : tok ? [tok] : []))
    .filter((ch): ch is Exclude<OpticalChoice, null> =>
      ch === 'A' || ch === 'B' || ch === 'C' || ch === 'D' || ch === 'E'
    );
  const map: Record<number, OpticalChoice> = {};
  tokens.forEach((ch, idx) => {
    map[idx + 1] = ch;
  });
  return map;
}

export interface OpticalHistoryEntry {
  id: string;
  examType: TrialExamType;
  date: string;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  blankCount: number;
  netScore: number;
  wrongNumbers: number[];
}

export function buildOpticalWrongNumbers(params: {
  sections: OpticalSectionConfig[];
  answers: Record<number, OpticalChoice>;
  answerKey: Record<number, OpticalChoice>;
}): Array<{ questionNumber: number; dersAdi: string; studentAnswer: OpticalChoice; correctAnswer: OpticalChoice }> {
  const wrongs: Array<{
    questionNumber: number;
    dersAdi: string;
    studentAnswer: OpticalChoice;
    correctAnswer: OpticalChoice;
  }> = [];
  for (const sec of params.sections) {
    for (let i = 0; i < sec.questionCount; i += 1) {
      const qNum = sec.startNumber + i;
      const ans = params.answers[qNum] ?? null;
      const key = params.answerKey[qNum] ?? null;
      if (ans && key && ans !== key) {
        wrongs.push({ questionNumber: qNum, dersAdi: sec.dersAdi, studentAnswer: ans, correctAnswer: key });
      }
    }
  }
  return wrongs;
}

export function createWeeklyScheduleIcsContent(params: {
  blocks: StudyBlock[];
  exams?: ExamCalendarEvent[];
  studentName?: string;
}): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const formatDt = (d: Date) =>
    `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TimeCoach AI//TR',
    `X-WR-CALNAME:${escapeIcsText(`TimeCoach Program — ${params.studentName || 'Öğrenci'}`)}`,
  ];

  for (const blk of params.blocks) {
    const start = new Date(blk.baslangicZamani);
    if (Number.isNaN(start.getTime())) continue;
    const end = new Date(start.getTime() + Math.max(5, blk.sureDk || 45) * 60 * 1000);
    lines.push(
      'BEGIN:VEVENT',
      `UID:block-${blk.blockId}@timecoach.local`,
      `DTSTART:${formatDt(start)}`,
      `DTEND:${formatDt(end)}`,
      `SUMMARY:${escapeIcsText(`${blk.dersAdi} (${blk.sureDk} dk)`)}`,
      `DESCRIPTION:${escapeIcsText(blk.konuNotu || 'TimeCoach çalışma bloğu')}`,
      'END:VEVENT'
    );
  }

  for (const ex of params.exams ?? []) {
    const cleanDate = String(ex.tarih ?? '').replace(/-/g, '');
    if (!/^\d{8}$/.test(cleanDate)) continue;
    lines.push(
      'BEGIN:VEVENT',
      `UID:exam-${ex.id}@timecoach.local`,
      `DTSTART;VALUE=DATE:${cleanDate}`,
      `SUMMARY:${escapeIcsText(`Sınav: ${ex.baslik} (${ex.dersAdi})`)}`,
      `DESCRIPTION:${escapeIcsText(ex.not || 'Yaklaşan sınav')}`,
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export interface PaceLapEntry {
  id: string;
  label: string;
  seconds: number;
  createdAt: string;
}

export function computePaceStats(laps: PaceLapEntry[]) {
  if (laps.length === 0) {
    return { count: 0, totalSec: 0, avgSec: 0, fastestSec: 0, slowestSec: 0 };
  }
  const secs = laps.map((l) => Math.max(0, l.seconds));
  const totalSec = secs.reduce((a, b) => a + b, 0);
  return {
    count: secs.length,
    totalSec,
    avgSec: Math.round(totalSec / secs.length),
    fastestSec: Math.min(...secs),
    slowestSec: Math.max(...secs),
  };
}

export interface TeacherAvailabilitySlot {
  id: string;
  dayOfWeek: number; // 0=Pzt ... 6=Paz
  time: string; // HH:mm
}

export const TURKISH_WEEKDAYS_SHORT = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

export function getNextDateForWeekday(dayOfWeek: number, from: Date = new Date()): string {
  const jsTarget = (dayOfWeek + 1) % 7; // JS: 0=Sun..6=Sat
  const result = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  let diff = (jsTarget - result.getDay() + 7) % 7;
  if (diff === 0) diff = 7;
  result.setDate(result.getDate() + diff);
  return getLocalDateKey(result);
}

function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  // CSV formül enjeksiyonuna karşı baştaki tehlikeli karakterleri nötrle
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r;]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildCsvDocument(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const r of rows) {
    lines.push(r.map(escapeCsvCell).join(','));
  }
  return `\uFEFF${lines.join('\r\n')}`;
}

export function parseStudentRosterCsv(csvText: string): Array<{ adSoyad: string; email: string }> {
  const lines = String(csvText ?? '')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const result: Array<{ adSoyad: string; email: string }> = [];
  for (let i = 0; i < lines.length; i += 1) {
    const parts = lines[i].split(/[;,]/).map((p) => p.replace(/^"|"$/g, '').trim());
    if (parts.length === 0) continue;
    const first = parts[0] ?? '';
    const second = parts[1] ?? '';
    if (i === 0 && /ad|isim|name|email|e-posta/i.test(`${first} ${second}`)) continue;
    if (!first) continue;
    result.push({ adSoyad: first, email: second });
  }
  return result;
}

export interface ClassComparisonMetric {
  grupId: number;
  grupAdi: string;
  studentCount: number;
  avgFocusMin: number;
  avgCompletionPct: number;
  avgWarnings: number;
}

export function buildClassComparisonMetrics(params: {
  groups: Array<{ grupId: number; grupAdi: string; studentIds: number[] }>;
  studentStats: Record<number, { weeklyFocusMin: number; completionPct: number; warningCount: number }>;
}): ClassComparisonMetric[] {
  return params.groups.map((g) => {
    const count = g.studentIds.length;
    if (count === 0) {
      return { grupId: g.grupId, grupAdi: g.grupAdi, studentCount: 0, avgFocusMin: 0, avgCompletionPct: 0, avgWarnings: 0 };
    }
    let focusSum = 0;
    let pctSum = 0;
    let warnSum = 0;
    for (const id of g.studentIds) {
      const st = params.studentStats[id];
      if (!st) continue;
      focusSum += st.weeklyFocusMin;
      pctSum += st.completionPct;
      warnSum += st.warningCount;
    }
    return {
      grupId: g.grupId,
      grupAdi: g.grupAdi,
      studentCount: count,
      avgFocusMin: Math.round(focusSum / count),
      avgCompletionPct: Math.round(pctSum / count),
      avgWarnings: Number((warnSum / count).toFixed(1)),
    };
  });
}

