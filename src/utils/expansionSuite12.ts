// src/utils/expansionSuite12.ts
// 12 yeni öğrenci, veli, öğretmen ve ortak özellik için saf (pure), güvenlik odaklı ve test edilebilir iş mantığı:
// #1 OBP & Yerleştirme Puanı Hesaplayıcı
// #2 Okul Yazılı Notu & Dönem Ortalaması (Karne Takibi)
// #3 Deneme Sonuç Fişi / Karne Metni Ayrıştırıcısı
// #4 Paragraf & Okuma Hızı (WPM) Antrenörü
// #5 İnteraktif Kavram Haritası Normalleştirici
// #6 Birebir Çalışma Arkadaşı (İkili Taahhüt) İlerleme Özeti
// #7 Hafta Sonu Ritim & Uyku Dengesi Hesaplayıcı
// #8 Yazılı Notu ↔ Deneme Korelasyon Özeti
// #9 Toplu Veli Toplantısı Dosyası HTML Üretici (HTML escaped, XSS güvenli)
// #10 Canlı Konu Güven Yoklaması (1–5) Analizi
// #11 QR Kod Metni Güvenli Üretici
// #12 Ders Bazlı "Soru Kaçak Trendi" Analizi

import type { MistakeCard, MistakeReason, TrialExamRecord } from '../types/timecoach.ts';
import { escapeHtml, toYmdLocal } from './academicFeatures.ts';

// ===========================================================================
// #1 OBP & Yerleştirme Puanı Hesaplayıcı (Ham → Yerleştirme)
// ===========================================================================

export interface ObpPlacementResult {
  examType: 'TYT' | 'AYT' | 'LGS';
  rawScore: number;
  obpPoints: number;
  diplomaScore: number;
  brokenObp: boolean;
  placementScore: number;
  targetScore: number;
  scoreGap: number;
  netPerSubjectImpact: Array<{ dersAdi: string; gainPerNet: number }>;
  estimatedExtraNetsNeeded: number;
}

const OBPP_NET_IMPACT: Record<'TYT' | 'AYT' | 'LGS', Array<{ dersAdi: string; gainPerNet: number }>> = {
  TYT: [
    { dersAdi: 'Türkçe', gainPerNet: 3.3 },
    { dersAdi: 'Matematik', gainPerNet: 3.3 },
    { dersAdi: 'Fen Bilimleri', gainPerNet: 3.4 },
    { dersAdi: 'Sosyal Bilimler', gainPerNet: 3.4 },
  ],
  AYT: [
    { dersAdi: 'Matematik', gainPerNet: 3.0 },
    { dersAdi: 'Fizik', gainPerNet: 2.85 },
    { dersAdi: 'Kimya', gainPerNet: 3.07 },
    { dersAdi: 'Biyoloji', gainPerNet: 3.07 },
  ],
  LGS: [
    { dersAdi: 'Türkçe', gainPerNet: 4.3 },
    { dersAdi: 'Matematik', gainPerNet: 4.3 },
    { dersAdi: 'Fen Bilimleri', gainPerNet: 4.1 },
    { dersAdi: 'İnkılap Tarihi', gainPerNet: 1.7 },
  ],
};

export function calculateObpPlacementScore(params: {
  examType: 'TYT' | 'AYT' | 'LGS';
  currentNet: number;
  diplomaScore: number; // 0-100
  targetScore: number; // 100-560
  brokenObp?: boolean;
}): ObpPlacementResult {
  const examType = params.examType;
  const maxNet = examType === 'LGS' ? 90 : examType === 'AYT' ? 80 : 120;
  const clampedNet = Math.max(0, Math.min(maxNet, Number(params.currentNet) || 0));
  const diplomaScore = Math.max(50, Math.min(100, Number(params.diplomaScore) || 85));
  const brokenObp = Boolean(params.brokenObp);

  const baseScore = examType === 'LGS' ? 195 : examType === 'AYT' ? 130 : 100;
  const avgWeight = examType === 'LGS' ? 3.38 : examType === 'AYT' ? 3.0 : 3.33;
  const rawScore = Number(Math.min(500, baseScore + clampedNet * avgWeight).toFixed(2));

  // LGS'de OBP eklenmez; YKS'de diplomaNotu * 0.6 (kırık OBP ise yarısı * 0.3)
  const obpPoints =
    examType === 'LGS'
      ? 0
      : Number((diplomaScore * (brokenObp ? 0.3 : 0.6)).toFixed(2));

  const maxPlacement = examType === 'LGS' ? 500 : 560;
  const placementScore = Number(Math.min(maxPlacement, rawScore + obpPoints).toFixed(2));
  const targetScore = Math.max(baseScore, Math.min(maxPlacement, Number(params.targetScore) || 400));
  const scoreGap = Number(Math.max(0, targetScore - placementScore).toFixed(2));
  const estimatedExtraNetsNeeded = Number((scoreGap / avgWeight).toFixed(1));

  return {
    examType,
    rawScore,
    obpPoints,
    diplomaScore,
    brokenObp,
    placementScore,
    targetScore,
    scoreGap,
    netPerSubjectImpact: OBPP_NET_IMPACT[examType],
    estimatedExtraNetsNeeded,
  };
}

// ===========================================================================
// #2 Okul Yazılı Notu & Dönem Ortalaması (Karne Takibi)
// ===========================================================================

export interface SchoolGradeEntry {
  id: string;
  dersAdi: string;
  written1: number | null;
  written2: number | null;
  oral: number | null;
  project: number | null;
  updatedAt: string;
}

export interface SchoolGradesSummary {
  rows: Array<SchoolGradeEntry & { average: number | null }>;
  overallAverage: number | null;
  estimatedObpContribution: number | null;
  strongestSubject: string | null;
  needsFocusSubject: string | null;
}

export function computeSchoolGradesSummary(entries: SchoolGradeEntry[]): SchoolGradesSummary {
  const clampScore = (val: number | null): number | null => {
    if (val === null || val === undefined || !Number.isFinite(Number(val))) return null;
    return Math.max(0, Math.min(100, Number(val)));
  };

  const rows = entries.map((e) => {
    const valid = [
      clampScore(e.written1),
      clampScore(e.written2),
      clampScore(e.oral),
      clampScore(e.project),
    ].filter((v): v is number => v !== null);
    const average =
      valid.length > 0
        ? Number((valid.reduce((sum, v) => sum + v, 0) / valid.length).toFixed(1))
        : null;
    return {
      ...e,
      written1: clampScore(e.written1),
      written2: clampScore(e.written2),
      oral: clampScore(e.oral),
      project: clampScore(e.project),
      average,
    };
  });

  const scored = rows.filter((r): r is SchoolGradeEntry & { average: number } => r.average !== null);
  const overallAverage =
    scored.length > 0
      ? Number((scored.reduce((s, r) => s + r.average, 0) / scored.length).toFixed(2))
      : null;
  const estimatedObpContribution =
    overallAverage !== null ? Number((overallAverage * 0.6).toFixed(2)) : null;

  const sorted = [...scored].sort((a, b) => b.average - a.average);
  return {
    rows,
    overallAverage,
    estimatedObpContribution,
    strongestSubject: sorted[0]?.dersAdi ?? null,
    needsFocusSubject: sorted.length > 1 ? sorted[sorted.length - 1].dersAdi : null,
  };
}

// ===========================================================================
// #3 Deneme Sonuç Fişi / Karne Metni Ayrıştırıcısı
// ===========================================================================

export interface ParsedExamSubjectRow {
  dersAdi: string;
  dogru: number;
  yanlis: number;
  bos: number;
}

const KNOWN_EXAM_SUBJECTS: Array<{ match: RegExp; canonical: string }> = [
  { match: /t[uü]rk[cç]e/i, canonical: 'Türkçe' },
  { match: /edebiyat/i, canonical: 'Edebiyat' },
  { match: /matematik/i, canonical: 'Matematik' },
  { match: /geometri/i, canonical: 'Geometri' },
  { match: /fizik/i, canonical: 'Fizik' },
  { match: /kimya/i, canonical: 'Kimya' },
  { match: /biyoloji/i, canonical: 'Biyoloji' },
  { match: /fen/i, canonical: 'Fen Bilimleri' },
  { match: /sosyal/i, canonical: 'Sosyal Bilimler' },
  { match: /tarih|ink[iı]lap/i, canonical: 'Tarih' },
  { match: /co[gğ]rafya/i, canonical: 'Coğrafya' },
  { match: /felsefe/i, canonical: 'Felsefe' },
  { match: /din/i, canonical: 'Din Kültürü' },
  { match: /ingilizce/i, canonical: 'İngilizce' },
];

export function parseExamResultCardText(rawText: string): ParsedExamSubjectRow[] {
  const lines = String(rawText ?? '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .slice(0, 60);

  const bySubject = new Map<string, ParsedExamSubjectRow>();

  for (const line of lines) {
    const subjDef = KNOWN_EXAM_SUBJECTS.find((s) => s.match.test(line));
    if (!subjDef) continue;

    // Etiketli biçim: "D: 30 Y: 5 B: 5" (öncelikli) veya "30D 5Y 5B"
    const colonD = line.match(/\bd\s*[:=]\s*(\d{1,3})\b/i);
    const colonY = line.match(/\by\s*[:=]\s*(\d{1,3})\b/i);
    const colonB = line.match(/\bb\s*[:=]\s*(\d{1,3})\b/i);
    const suffixD = line.match(/\b(\d{1,3})\s*d\b/i);
    const suffixY = line.match(/\b(\d{1,3})\s*y\b/i);
    const suffixB = line.match(/\b(\d{1,3})\s*b\b/i);

    let dogru: number | null = null;
    let yanlis: number | null = null;
    let bos: number | null = null;

    if (colonD && colonY) {
      dogru = Number(colonD[1]);
      yanlis = Number(colonY[1]);
      bos = colonB ? Number(colonB[1]) : 0;
    } else if (suffixD && suffixY) {
      dogru = Number(suffixD[1]);
      yanlis = Number(suffixY[1]);
      bos = suffixB ? Number(suffixB[1]) : 0;
    } else {
      // Sıralı biçim: "Matematik 28 6 6" veya "Türkçe | 32 | 4 | 4"
      const nums = line.match(/\d{1,3}/g)?.map(Number) ?? [];
      if (nums.length >= 2) {
        dogru = nums[0];
        yanlis = nums[1];
        bos = nums[2] ?? 0;
      }
    }

    if (dogru === null || yanlis === null || bos === null) continue;
    if (dogru < 0 || yanlis < 0 || bos < 0 || dogru + yanlis + bos > 120) continue;

    bySubject.set(subjDef.canonical, {
      dersAdi: subjDef.canonical,
      dogru: Math.round(dogru),
      yanlis: Math.round(yanlis),
      bos: Math.round(bos),
    });
  }

  return Array.from(bySubject.values());
}

// ===========================================================================
// #4 Paragraf & Okuma Hızı (WPM) Antrenörü
// ===========================================================================

export interface ReadingPassage {
  id: string;
  title: string;
  text: string;
  question: string;
  options: string[];
  correctIndex: number;
}

export const READING_PASSAGES: ReadingPassage[] = [
  {
    id: 'rp-1',
    title: 'Dikkat Ekonomisi ve Derin Okuma',
    text: 'Dijital bildirimlerin sıklaştığı bir dünyada zihnimiz kısa uyaranlara hızla alışır. Ancak karmaşık bir paragrafı veya yeni nesil bir matematik problemini çözebilmek için kesintisiz derin okuma kası gerekir. Araştırmalar, günlük yalnızca on beş dakikalık bildirim kapalı okuma rutininin bile sınav anında anlama doğruluğunu belirgin biçimde artırdığını göstermektedir. Önemli olan yalnızca hızlı göz gezdirmek değil, yazarın kurduğu neden sonuç bağını tek okumada yakalayabilmektir.',
    question: 'Parçaya göre sınavda anlama doğruluğunu artıran temel alışkanlık hangisidir?',
    options: [
      'Her satırın altını çizerek okumak',
      'Günlük kısa ama bildirim kapalı derin okuma yapmak',
      'Sadece soru köküne bakıp metni atlamak',
      'Metni yüksek sesle iki kez tekrarlamak',
    ],
    correctIndex: 1,
  },
  {
    id: 'rp-2',
    title: 'Aralıklı Tekrarın Bilimsel Gücü',
    text: 'Bir konuyu tek gecede beş kez okumak kısa süreli bir aşinalık hissi oluşturur fakat bilgiyi uzun süreli belleğe taşımakta yetersiz kalır. Ebbinghaus unutma eğrisine göre öğrenilen bilgilerin en kritik kısmı ilk yirmi dört saat içinde hızla silinir. Bu nedenle aynı konuyu birinci, üçüncü ve yedinci günlerde kısa aktif hatırlama sorularıyla yoklamak hem toplam çalışma süresini azaltır hem de sınav kaygısını düşürür.',
    question: 'Parçada vurgulanan aktif hatırlamanın en önemli sonucu nedir?',
    options: [
      'Tek gecede tüm konuları bitirmek',
      'Ezber süresini uzatarak daha çok not yazmak',
      'Çalışma süresini azaltırken kalıcılığı artırmak',
      'Deneme sınavı çözme ihtiyacını tamamen kaldırmak',
    ],
    correctIndex: 2,
  },
  {
    id: 'rp-3',
    title: 'Hata Analizi ve Öz-Farkındalık',
    text: 'Deneme sınavlarında netleri yükselten asıl sıçrama daha fazla soru çözmekten çok yapılan hataları doğru sınıflandırmaktan geçer. Bilgi eksiğinden kaynaklanan yanlış ile zaman baskısı ya da dikkat dağılması yüzünden kaçan soru aynı yöntemle telafi edilemez. Kendi hata örüntüsünü fark eden öğrenci enerjisini en çok puan getirecek alana yönlendirerek istikrarlı bir ilerleme grafiği çizer.',
    question: 'Yazarın net artışı için öncelikli gördüğü adım hangisidir?',
    options: [
      'Yalnızca zor kaynakları tercih etmek',
      'Hataların gerçek nedenini sınıflandırıp doğru telafi seçmek',
      'Günde çözülen toplam test sayısını ikiye katlamak',
      'Yanlış soruları tekrar çözmeden kenara ayırmak',
    ],
    correctIndex: 1,
  },
];

export interface ReadingHistoryEntry {
  id: string;
  passageId: string;
  passageTitle: string;
  wordCount: number;
  elapsedSeconds: number;
  wpm: number;
  comprehensionCorrect: boolean;
  dateKey: string;
}

export function countWordsTr(text: string): number {
  const words = String(text ?? '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return words.length;
}

export function computeReadingSpeedStats(history: ReadingHistoryEntry[]): {
  attempts: number;
  avgWpm: number;
  bestWpm: number;
  accuracyPct: number;
  trendDeltaWpm: number;
} {
  if (history.length === 0) {
    return { attempts: 0, avgWpm: 0, bestWpm: 0, accuracyPct: 0, trendDeltaWpm: 0 };
  }
  const wpms = history.map((h) => Math.max(10, Number(h.wpm) || 0));
  const avgWpm = Math.round(wpms.reduce((s, v) => s + v, 0) / wpms.length);
  const bestWpm = Math.max(...wpms);
  const correctCount = history.filter((h) => h.comprehensionCorrect).length;
  const accuracyPct = Math.round((correctCount / history.length) * 100);
  const trendDeltaWpm =
    history.length >= 2 ? Math.round(history[0].wpm - history[history.length - 1].wpm) : 0;
  return { attempts: history.length, avgWpm, bestWpm, accuracyPct, trendDeltaWpm };
}

// ===========================================================================
// #5 İnteraktif Kavram Haritası Normalleştirici
// ===========================================================================

export interface ConceptNode {
  id: string;
  label: string;
  x: number; // 0..100 yüzde
  y: number; // 0..100 yüzde
}

export interface ConceptEdge {
  id: string;
  fromId: string;
  toId: string;
  label?: string;
}

export interface ConceptMapDocument {
  id: string;
  dersAdi: string;
  title: string;
  nodes: ConceptNode[];
  edges: ConceptEdge[];
  updatedAt: string;
}

export function normalizeConceptMap(doc: ConceptMapDocument): ConceptMapDocument {
  const safeNodes = (doc.nodes ?? [])
    .filter((n) => n && typeof n.id === 'string' && typeof n.label === 'string' && n.label.trim())
    .slice(0, 30)
    .map((n) => ({
      id: n.id,
      label: n.label.trim().slice(0, 48),
      x: Math.max(8, Math.min(92, Number(n.x) || 50)),
      y: Math.max(10, Math.min(90, Number(n.y) || 50)),
    }));
  const nodeIds = new Set(safeNodes.map((n) => n.id));
  const seenEdgeKeys = new Set<string>();
  const safeEdges: ConceptEdge[] = [];
  for (const e of doc.edges ?? []) {
    if (!e || !nodeIds.has(e.fromId) || !nodeIds.has(e.toId) || e.fromId === e.toId) continue;
    const key = [e.fromId, e.toId].sort().join('->');
    if (seenEdgeKeys.has(key)) continue;
    seenEdgeKeys.add(key);
    safeEdges.push({
      id: e.id || `edge-${key}`,
      fromId: e.fromId,
      toId: e.toId,
      label: e.label ? e.label.trim().slice(0, 24) : undefined,
    });
  }
  return {
    ...doc,
    title: doc.title.trim().slice(0, 80) || 'Kavram Haritası',
    nodes: safeNodes,
    edges: safeEdges,
  };
}

// ===========================================================================
// #6 Birebir Çalışma Arkadaşı (İkili Taahhüt)
// ===========================================================================

export interface BuddyCommitmentState {
  partnerName: string;
  inviteCode: string;
  dateKey: string;
  myGoalBlocks: number;
  myCompletedBlocks: number;
  myCheckedIn: boolean;
  partnerGoalBlocks: number;
  partnerCompletedBlocks: number;
  partnerCheckedIn: boolean;
  streakDays: number;
}

export function computeBuddyProgress(state: BuddyCommitmentState): {
  myPct: number;
  partnerPct: number;
  mutualComplete: boolean;
  statusMessage: string;
} {
  const myGoal = Math.max(1, Math.round(Number(state.myGoalBlocks) || 1));
  const pGoal = Math.max(1, Math.round(Number(state.partnerGoalBlocks) || 1));
  const myPct = Math.min(100, Math.round((Math.max(0, state.myCompletedBlocks) / myGoal) * 100));
  const partnerPct = Math.min(
    100,
    Math.round((Math.max(0, state.partnerCompletedBlocks) / pGoal) * 100)
  );
  const mutualComplete = state.myCheckedIn && state.partnerCheckedIn;
  const statusMessage = mutualComplete
    ? 'Harika! İkiniz de bugünkü sözünüzü tamamladınız.'
    : state.myCheckedIn
      ? `${state.partnerName} gün sonu onayını bekliyor.`
      : myPct >= 100
        ? 'Hedefine ulaştın, gün sonu onayını işaretleyebilirsin.'
        : 'Bugünkü bloklarını tamamlayıp arkadaşına destek ol.';
  return { myPct, partnerPct, mutualComplete, statusMessage };
}

// ===========================================================================
// #7 Hafta Sonu Ritim & Uyku Dengesi
// ===========================================================================

export interface WeekendRhythmPlan {
  restHours: number;
  hobbyHours: number;
  recoveryHours: number;
  sleepStart: string; // HH:mm
  wakeTime: string; // HH:mm
  note: string;
}

export function computeWeekendBalance(plan: WeekendRhythmPlan): {
  totalPlannedHours: number;
  restRatioPct: number;
  sleepDurationHours: number;
  balanceLabel: 'Dengeli' | 'Yoğun' | 'Çok Rahat';
} {
  const rest = Math.max(0, Math.min(20, Number(plan.restHours) || 0));
  const hobby = Math.max(0, Math.min(20, Number(plan.hobbyHours) || 0));
  const recovery = Math.max(0, Math.min(20, Number(plan.recoveryHours) || 0));
  const total = rest + hobby + recovery;
  const restRatioPct = total > 0 ? Math.round(((rest + hobby) / total) * 100) : 0;

  const toMinutes = (hhmm: string, fallback: number) => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm ?? '').trim());
    if (!m) return fallback;
    return Number(m[1]) * 60 + Number(m[2]);
  };
  const startMin = toMinutes(plan.sleepStart, 23 * 60);
  const wakeMin = toMinutes(plan.wakeTime, 8 * 60);
  const diffMin = wakeMin > startMin ? wakeMin - startMin : 24 * 60 - startMin + wakeMin;
  const sleepDurationHours = Number((diffMin / 60).toFixed(1));

  const balanceLabel: 'Dengeli' | 'Yoğun' | 'Çok Rahat' =
    recovery > 8 && restRatioPct < 40
      ? 'Yoğun'
      : restRatioPct > 82
        ? 'Çok Rahat'
        : 'Dengeli';

  return {
    totalPlannedHours: Number(total.toFixed(1)),
    restRatioPct,
    sleepDurationHours,
    balanceLabel,
  };
}

// ===========================================================================
// #8 Yazılı Notu ↔ Deneme Korelasyon Özeti (Veli)
// ===========================================================================

export function correlateSchoolVsTrialExams(params: {
  schoolAverage: number | null; // 0..100
  exams: TrialExamRecord[];
}): {
  status: 'aligned' | 'school_stronger' | 'trial_stronger' | 'insufficient';
  headline: string;
  guidance: string;
  schoolAvg: number | null;
  trialRatePct: number | null;
} {
  const validExams = params.exams.filter((e) => !e.isBranchExam);
  const latest = validExams[0] ?? params.exams[0] ?? null;
  if (params.schoolAverage === null || !latest) {
    return {
      status: 'insufficient',
      headline: 'Karşılaştırma için yazılı notu ve deneme kaydı bekleniyor.',
      guidance: 'Öğrenci en az bir yazılı ortalaması ve bir genel deneme girdiğinde özet burada oluşur.',
      schoolAvg: params.schoolAverage,
      trialRatePct: null,
    };
  }

  const maxNet = latest.sinavTipi === 'LGS' ? 90 : latest.sinavTipi === 'AYT' ? 80 : 120;
  const trialRatePct = Math.min(100, Math.round((Math.max(0, latest.toplamNet) / maxNet) * 100));
  const diff = Number((params.schoolAverage - trialRatePct).toFixed(1));

  if (diff >= 15) {
    return {
      status: 'school_stronger',
      headline: 'Okul yazılıları deneme hızından daha güçlü görünüyor.',
      guidance: 'Konu bilgisi sağlam; süre tutarak yeni nesil soru ve branş denemesi pratiği bu farkı kapatmaya yardımcı olur.',
      schoolAvg: params.schoolAverage,
      trialRatePct,
    };
  }
  if (diff <= -15) {
    return {
      status: 'trial_stronger',
      headline: 'Merkezi deneme performansı okul yazılılarının önünde.',
      guidance: 'Test becerisi yüksek; yazılı haftalarında açık uçlu soru ve ders notu özetlerine kısa tekrar eklemek OBP puanını korur.',
      schoolAvg: params.schoolAverage,
      trialRatePct,
    };
  }
  return {
    status: 'aligned',
    headline: 'Okul başarısı ile deneme ritmi dengeli ilerliyor.',
    guidance: 'Mevcut düzen korunabilir; takdir odaklı ve yargısız geri bildirim motivasyonu destekleyecektir.',
    schoolAvg: params.schoolAverage,
    trialRatePct,
  };
}

// ===========================================================================
// #9 Toplu Veli Toplantısı Dosyası (HTML/PDF, XSS güvenli)
// ===========================================================================

export interface ParentMeetingStudentSnapshot {
  adSoyad: string;
  grupAdi: string;
  focusMinutes: number;
  completedAssignments: number;
  totalAssignments: number;
  strengths: string[];
  actionPlan: string;
}

export function buildBatchParentMeetingHtml(params: {
  className: string;
  students: ParentMeetingStudentSnapshot[];
  generatedDate?: Date;
}): string {
  const safeClass = escapeHtml(params.className || 'Sınıf');
  const safeDate = escapeHtml(toYmdLocal(params.generatedDate ?? new Date()));

  const pages = params.students
    .map((st) => {
      const hours = (Math.max(0, st.focusMinutes) / 60).toFixed(1);
      const rate =
        st.totalAssignments > 0
          ? Math.round((st.completedAssignments / st.totalAssignments) * 100)
          : 0;
      const strengthsHtml = (st.strengths.length > 0 ? st.strengths : ['Düzenli katılım gösteriyor.'])
        .map((s) => `<li>${escapeHtml(s)}</li>`)
        .join('');
      return `<section class="card">
        <header class="head">
          <div>
            <h1>${escapeHtml(st.adSoyad)}</h1>
            <p>${safeClass} · Veli Toplantısı Özet Kartı · ${safeDate}</p>
          </div>
          <span class="badge">${hours} sa odak</span>
        </header>
        <div class="metrics">
          <div><strong>Odak Yatırımı</strong><span>${hours} saat (${Math.round(st.focusMinutes)} dk)</span></div>
          <div><strong>Ödev Tamamlama</strong><span>${st.completedAssignments}/${st.totalAssignments} (%${rate})</span></div>
        </div>
        <h2>Güçlü Yönler</h2>
        <ul>${strengthsHtml}</ul>
        <h2>Önümüzdeki 2 Hafta İçin Eylem Planı</h2>
        <p class="plan">${escapeHtml(st.actionPlan || 'Kısa ve sürdürülebilir günlük tekrar ritmiyle devam edilmesi önerilir.')}</p>
      </section>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8" />
<title>${safeClass} — Toplu Veli Toplantısı Dosyası</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 0; padding: 24px; background: #fff; }
  .card { border: 1px solid #cbd5e1; border-radius: 12px; padding: 24px; margin-bottom: 24px; page-break-after: always; }
  .card:last-child { page-break-after: auto; }
  .head { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 16px; }
  .head h1 { margin: 0; font-size: 22px; }
  .head p { margin: 4px 0 0; font-size: 12px; color: #475569; }
  .badge { font-size: 12px; font-weight: 700; color: #0369a1; border: 1px solid #bae6fd; background: #f0f9ff; padding: 4px 10px; border-radius: 8px; }
  .metrics { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 16px; }
  .metrics div { border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px; }
  .metrics strong { display: block; font-size: 11px; color: #475569; }
  .metrics span { font-size: 16px; font-weight: 700; }
  h2 { font-size: 14px; margin: 14px 0 6px; color: #0f172a; }
  ul { margin: 0; padding-left: 18px; font-size: 13px; line-height: 1.5; }
  .plan { font-size: 13px; line-height: 1.5; background: #f8fafc; border-left: 3px solid #0284c7; padding: 10px 12px; border-radius: 6px; }
</style>
</head>
<body>${pages || '<p>Bu sınıfta henüz öğrenci bulunmuyor.</p>'}</body>
</html>`;
}

// ===========================================================================
// #10 Canlı Konu Güven Yoklaması (1–5)
// ===========================================================================

export interface ConfidencePollItem {
  id: string;
  dersAdi: string;
  konu: string;
  votes: number[]; // 1..5 arası oylar
  createdAt: string;
}

export function summarizeConfidencePolls(polls: ConfidencePollItem[]): {
  summaries: Array<{
    id: string;
    dersAdi: string;
    konu: string;
    voteCount: number;
    avgScore: number;
    needsRemedial: boolean;
  }>;
  remedialTopics: Array<{ dersAdi: string; konu: string; avgScore: number }>;
} {
  const summaries = polls.map((p) => {
    const cleanVotes = (p.votes ?? [])
      .map((v) => Math.max(1, Math.min(5, Math.round(Number(v) || 0))))
      .filter((v) => v >= 1 && v <= 5);
    const avgScore =
      cleanVotes.length > 0
        ? Number((cleanVotes.reduce((s, v) => s + v, 0) / cleanVotes.length).toFixed(2))
        : 0;
    return {
      id: p.id,
      dersAdi: p.dersAdi,
      konu: p.konu,
      voteCount: cleanVotes.length,
      avgScore,
      needsRemedial: cleanVotes.length > 0 && avgScore < 3.2,
    };
  });

  const remedialTopics = summaries
    .filter((s) => s.needsRemedial)
    .sort((a, b) => a.avgScore - b.avgScore)
    .map((s) => ({ dersAdi: s.dersAdi, konu: s.konu, avgScore: s.avgScore }));

  return { summaries, remedialTopics };
}

// ===========================================================================
// #11 Güvenli QR Davet Metni Üretici
// ===========================================================================

export function buildSafeQrInviteText(kind: 'class' | 'room' | 'parent', code: string): string {
  const cleanCode = String(code ?? '')
    .trim()
    .replace(/[^A-Za-z0-9_-]/g, '')
    .slice(0, 32);
  if (!cleanCode) return '';
  if (kind === 'parent') return `timecoach://parent-link?code=${cleanCode}`;
  if (kind === 'room') return `timecoach://room-join?code=${cleanCode}`;
  return `timecoach://class-join?code=${cleanCode}`;
}

// ===========================================================================
// #12 Ders Bazlı "Soru Kaçak Trendi" Analizi
// ===========================================================================

export interface MistakeTrendPoint {
  periodLabel: string;
  total: number;
  byReason: Record<MistakeReason, number>;
}

const REASON_KEYS: MistakeReason[] = [
  'bilgi_eksigi',
  'dikkat_hatasi',
  'zaman_yonetimi',
  'yorum_hatasi',
];

export function buildMistakeTrendSeries(
  cards: MistakeCard[],
  subjectFilter: string = 'ALL'
): {
  points: MistakeTrendPoint[];
  dominantReason: MistakeReason | null;
  totalCards: number;
  trendNote: string;
} {
  const filtered = cards.filter((c) => subjectFilter === 'ALL' || c.dersAdi === subjectFilter);
  const buckets = new Map<string, Record<MistakeReason, number>>();

  const sorted = [...filtered].sort(
    (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  for (const card of sorted) {
    const dt = new Date(card.createdAt);
    const label = Number.isNaN(dt.getTime())
      ? 'Genel'
      : `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    const counts: Record<MistakeReason, number> = buckets.get(label) ?? {
      bilgi_eksigi: 0,
      dikkat_hatasi: 0,
      zaman_yonetimi: 0,
      yorum_hatasi: 0,
    };
    const key = REASON_KEYS.includes(card.hataNedeni) ? card.hataNedeni : 'bilgi_eksigi';
    counts[key] += 1;
    buckets.set(label, counts);
  }

  const points: MistakeTrendPoint[] = Array.from(buckets.entries()).map(([periodLabel, byReason]) => ({
    periodLabel,
    total: Object.values(byReason).reduce((s, v) => s + v, 0),
    byReason,
  }));

  const totals: Record<MistakeReason, number> = {
    bilgi_eksigi: 0,
    dikkat_hatasi: 0,
    zaman_yonetimi: 0,
    yorum_hatasi: 0,
  };
  for (const p of points) {
    for (const r of REASON_KEYS) totals[r] += p.byReason[r];
  }

  let dominantReason: MistakeReason | null = null;
  let maxCount = 0;
  for (const r of REASON_KEYS) {
    if (totals[r] > maxCount) {
      maxCount = totals[r];
      dominantReason = r;
    }
  }

  let trendNote = 'Trend analizi için en az iki farklı dönemden yanlış kartı gerekiyor.';
  if (points.length >= 2) {
    const prev = points[points.length - 2].total;
    const curr = points[points.length - 1].total;
    if (curr < prev) {
      trendNote = `Son dönemde toplam hata sayısı ${prev} → ${curr} seviyesine geriledi.`;
    } else if (curr > prev) {
      trendNote = `Son dönemde ${curr - prev} yeni hata kartı daha eklendi; baskın nedene odaklanabilirsin.`;
    } else {
      trendNote = `Hata sayısı son iki dönemde sabit kaldı (${curr} kart).`;
    }
  }

  return {
    points,
    dominantReason,
    totalCards: filtered.length,
    trendNote,
  };
}
