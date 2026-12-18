// src/utils/academicFeatures.ts
// Deneme Sınavı & Net hesaplama, Yanlış Soru Kutusu (3-7-21 gün aralıklı tekrar),
// MEB/YKS-LGS müfredat ilerleme haritası, Sınav takvimi geri sayım,
// 30 günlük çalışma ritmi ısı haritası, senkron oda zamanlayıcısı ve yazdırılabilir HTML raporlar.

import type {
  AcademicToolkitState,
  AssignmentAiReviewResult,
  ClassAssignmentSubmission,
  CurriculumTopicStatus,
  ExamCalendarEvent,
  FocusSession,
  MiniQuizQuestion,
  MistakeCard,
  MistakeDifficulty,
  MistakeReason,
  ParentStudentSummary,
  RoomTimerState,
  StudyBlock,
  TeacherPilotStats,
  TrialExamRecord,
  TrialExamSubjectScore,
  TrialExamType,
} from '../types/timecoach.ts';
import type { SmartScheduleBoost } from './planner.ts';
import { formatDate24h, formatDateTime24h, formatTime24h } from './timeFormat.ts';

export const SPACED_REPETITION_OFFSETS_DAYS = [3, 7, 21] as const;

export const MISTAKE_REASON_LABELS: Record<MistakeReason, string> = {
  bilgi_eksigi: 'Bilgi Eksiği',
  dikkat_hatasi: 'Dikkat Hatası',
  zaman_yonetimi: 'Zaman Yönetimi',
  yorum_hatasi: 'Yorum / Okuma Hatası',
};

export type CurriculumTrackGroup =
  | 'TYT'
  | 'AYT_Sayisal'
  | 'AYT_EA'
  | 'AYT'
  | 'LGS'
  | 'Lise_Temel'
  | 'Ortak';

export interface CurriculumTopicItem {
  id: string;
  dersAdi: string;
  konu: string;
  sinavGrubu: CurriculumTrackGroup;
}

export const CURRICULUM_CATALOG: CurriculumTopicItem[] = [
  // TYT
  { id: 'mat-tyt-1', dersAdi: 'Matematik', konu: 'Temel Kavramlar ve Sayı Basamakları', sinavGrubu: 'TYT' },
  { id: 'mat-tyt-2', dersAdi: 'Matematik', konu: 'Problemler (Oran-Orantı, Yüzde, Hareket)', sinavGrubu: 'TYT' },
  { id: 'mat-tyt-3', dersAdi: 'Matematik', konu: 'Üslü ve Köklü İfadeler', sinavGrubu: 'TYT' },
  { id: 'mat-tyt-4', dersAdi: 'Matematik', konu: 'Üçgenler ve Temel Geometri', sinavGrubu: 'TYT' },
  { id: 'tur-tyt-1', dersAdi: 'Türkçe', konu: 'Paragraf Anlam ve Yapı Bütünlüğü', sinavGrubu: 'TYT' },
  { id: 'tur-tyt-2', dersAdi: 'Türkçe', konu: 'Dil Bilgisi (Yazım, Noktalama, Cümle)', sinavGrubu: 'TYT' },
  { id: 'fiz-tyt-1', dersAdi: 'Fizik', konu: 'Hareket, Kuvvet ve Newton Yasaları', sinavGrubu: 'TYT' },
  { id: 'fiz-tyt-2', dersAdi: 'Fizik', konu: 'Optik (Aynalar ve Mercekler)', sinavGrubu: 'TYT' },
  { id: 'kim-tyt-1', dersAdi: 'Kimya', konu: 'Atom Yapısı ve Periyodik Sistem', sinavGrubu: 'TYT' },
  { id: 'biy-tyt-1', dersAdi: 'Biyoloji', konu: 'Hücre Organelleri ve Madde Geçişleri', sinavGrubu: 'TYT' },

  // AYT Sayısal & Ortak AYT Matematik
  { id: 'mat-ayt-1', dersAdi: 'Matematik', konu: 'Fonksiyonlar ve Polinomlar', sinavGrubu: 'AYT' },
  { id: 'mat-ayt-2', dersAdi: 'Matematik', konu: 'Limit ve Süreklilik', sinavGrubu: 'AYT' },
  { id: 'mat-ayt-3', dersAdi: 'Matematik', konu: 'Türev ve Uygulamaları', sinavGrubu: 'AYT' },
  { id: 'mat-ayt-4', dersAdi: 'Matematik', konu: 'İntegral ve Alan Hesabı', sinavGrubu: 'AYT' },
  { id: 'fiz-ayt-1', dersAdi: 'Fizik', konu: 'Elektrik Alan ve Manyetizma', sinavGrubu: 'AYT_Sayisal' },
  { id: 'fiz-ayt-2', dersAdi: 'Fizik', konu: 'Çembersel Hareket ve Basit Harmonik', sinavGrubu: 'AYT_Sayisal' },
  { id: 'kim-ayt-1', dersAdi: 'Kimya', konu: 'Kimyasal Tepkimelerde Denge ve Asit-Baz', sinavGrubu: 'AYT_Sayisal' },
  { id: 'kim-ayt-2', dersAdi: 'Kimya', konu: 'Organik Kimya ve Fonksiyonel Gruplar', sinavGrubu: 'AYT_Sayisal' },
  { id: 'biy-ayt-1', dersAdi: 'Biyoloji', konu: 'Sistemler ve Genetik Şifre', sinavGrubu: 'AYT_Sayisal' },
  { id: 'biy-ayt-2', dersAdi: 'Biyoloji', konu: 'Fotosentez ve Hücresel Solunum', sinavGrubu: 'AYT_Sayisal' },

  // AYT Eşit Ağırlık
  { id: 'edb-ayt-1', dersAdi: 'Edebiyat', konu: 'Divan ve Halk Edebiyatı Nazım Biçimleri', sinavGrubu: 'AYT_EA' },
  { id: 'edb-ayt-2', dersAdi: 'Edebiyat', konu: 'Tanzimat, Servetifünun ve Cumhuriyet Romanı', sinavGrubu: 'AYT_EA' },
  { id: 'tar-ayt-1', dersAdi: 'Tarih', konu: 'İlk ve Orta Çağ Uygarlıkları & Osmanlı Kültür Medeniyeti', sinavGrubu: 'AYT_EA' },
  { id: 'cog-ayt-1', dersAdi: 'Coğrafya', konu: 'Türkiye Ekonomik Coğrafyası ve Küresel Ticaret', sinavGrubu: 'AYT_EA' },

  // Ortak YKS Sosyal
  { id: 'tar-ort-1', dersAdi: 'Tarih', konu: 'Kurtuluş Savaşı ve İnkılap Tarihi', sinavGrubu: 'Ortak' },
  { id: 'cog-ort-1', dersAdi: 'Coğrafya', konu: 'İklim Bilgisi ve Türkiye Harita Okuma', sinavGrubu: 'Ortak' },

  // LGS (8. Sınıf)
  { id: 'tur-lgs-1', dersAdi: 'Türkçe', konu: 'Fiilimsiler, Cümlenin Ögeleri ve Sözel Mantık', sinavGrubu: 'LGS' },
  { id: 'tur-lgs-2', dersAdi: 'Türkçe', konu: 'Paragraf Yorumlama ve Yazım-Noktalama', sinavGrubu: 'LGS' },
  { id: 'mat-lgs-1', dersAdi: 'Matematik', konu: 'Çarpanlar ve Katlar · EBOB-EKOK', sinavGrubu: 'LGS' },
  { id: 'mat-lgs-2', dersAdi: 'Matematik', konu: 'Üslü ve Kareköklü İfadeler', sinavGrubu: 'LGS' },
  { id: 'mat-lgs-3', dersAdi: 'Matematik', konu: 'Olasılık, Cebirsel İfadeler ve Doğrusal Denklemler', sinavGrubu: 'LGS' },
  { id: 'fen-lgs-1', dersAdi: 'Fen Bilimleri', konu: 'Mevsimler ve İklim · DNA ve Genetik Kod', sinavGrubu: 'LGS' },
  { id: 'fen-lgs-2', dersAdi: 'Fen Bilimleri', konu: 'Basınç, Madde ve Endüstri · Basit Makineler', sinavGrubu: 'LGS' },
  { id: 'ink-lgs-1', dersAdi: 'T.C. İnkılap', konu: 'Bir Kahraman Doğuyor ve Milli Uyanış', sinavGrubu: 'LGS' },
  { id: 'din-lgs-1', dersAdi: 'Din Kültürü', konu: 'Kader İnancı, Zekat ve İslam’ın Paylaşma İlkeleri', sinavGrubu: 'LGS' },
  { id: 'ing-lgs-1', dersAdi: 'Yabancı Dil', konu: 'Friendship, Teen Life ve Okuma Anlama Kelimeleri', sinavGrubu: 'LGS' },

  // Lise Temel (9–11. Sınıf Yazılı & Okul Takibi)
  { id: 'mat-lise-1', dersAdi: 'Matematik', konu: 'Mantık, Kümeler, Denklemler ve Eşitsizlikler', sinavGrubu: 'Lise_Temel' },
  { id: 'mat-lise-2', dersAdi: 'Matematik', konu: 'İkinci Dereceden Denklemler ve Trigonometri Giriş', sinavGrubu: 'Lise_Temel' },
  { id: 'fiz-lise-1', dersAdi: 'Fizik', konu: 'Madde ve Özellikleri, İş-Güç-Enerji ve Elektrik Akımı', sinavGrubu: 'Lise_Temel' },
  { id: 'kim-lise-1', dersAdi: 'Kimya', konu: 'Kimyasal Türler Arası Etkileşimler ve Mol Kavramı', sinavGrubu: 'Lise_Temel' },
  { id: 'biy-lise-1', dersAdi: 'Biyoloji', konu: 'Canlıların Temel Bileşenleri ve Mitoz-Mayoz Bölünme', sinavGrubu: 'Lise_Temel' },
  { id: 'edb-lise-1', dersAdi: 'Türk Dili ve Edebiyatı', konu: 'Şiir Bilgisi, Hikaye Türleri ve Anlatım Biçimleri', sinavGrubu: 'Lise_Temel' },
];

export interface ExamRowTemplate {
  key: 'TYT_FULL' | 'AYT_SAY' | 'AYT_EA' | 'LGS_FULL' | 'OKUL';
  label: string;
  shortLabel: string;
  sinavTipi: TrialExamType;
  rows: Array<{ dersAdi: string; maxSoru: number }>;
}

export const EXAM_ROW_TEMPLATES: ExamRowTemplate[] = [
  {
    key: 'TYT_FULL',
    label: 'TYT Tam Deneme (120 Soru)',
    shortLabel: 'TYT Tam (120)',
    sinavTipi: 'TYT',
    rows: [
      { dersAdi: 'Türkçe', maxSoru: 40 },
      { dersAdi: 'Sosyal Bilimler', maxSoru: 20 },
      { dersAdi: 'Matematik', maxSoru: 40 },
      { dersAdi: 'Fen Bilimleri', maxSoru: 20 },
    ],
  },
  {
    key: 'AYT_SAY',
    label: 'AYT Sayısal (80 Soru)',
    shortLabel: 'AYT Sayısal (80)',
    sinavTipi: 'AYT',
    rows: [
      { dersAdi: 'Matematik', maxSoru: 40 },
      { dersAdi: 'Fizik', maxSoru: 14 },
      { dersAdi: 'Kimya', maxSoru: 13 },
      { dersAdi: 'Biyoloji', maxSoru: 13 },
    ],
  },
  {
    key: 'AYT_EA',
    label: 'AYT Eşit Ağırlık (80 Soru)',
    shortLabel: 'AYT EA (80)',
    sinavTipi: 'AYT',
    rows: [
      { dersAdi: 'Matematik', maxSoru: 40 },
      { dersAdi: 'Edebiyat', maxSoru: 24 },
      { dersAdi: 'Tarih-1', maxSoru: 10 },
      { dersAdi: 'Coğrafya-1', maxSoru: 6 },
    ],
  },
  {
    key: 'LGS_FULL',
    label: 'LGS Tam Deneme (90 Soru)',
    shortLabel: 'LGS Tam (90)',
    sinavTipi: 'LGS',
    rows: [
      { dersAdi: 'Türkçe', maxSoru: 20 },
      { dersAdi: 'Matematik', maxSoru: 20 },
      { dersAdi: 'Fen Bilimleri', maxSoru: 20 },
      { dersAdi: 'T.C. İnkılap', maxSoru: 10 },
      { dersAdi: 'Din Kültürü', maxSoru: 10 },
      { dersAdi: 'Yabancı Dil', maxSoru: 10 },
    ],
  },
  {
    key: 'OKUL',
    label: 'Okul Denemesi',
    shortLabel: 'Okul Denemesi',
    sinavTipi: 'Okul Denemesi',
    rows: [
      { dersAdi: 'Matematik', maxSoru: 20 },
      { dersAdi: 'Türkçe', maxSoru: 20 },
      { dersAdi: 'Fen Bilimleri', maxSoru: 20 },
    ],
  },
];

export function getCurriculumCatalogForProfile(
  sinifDuzeyi?: string,
  hedefSinav?: string
): {
  trackKey: 'lgs' | 'tyt_only' | 'ayt_ea' | 'ayt_sayisal' | 'lise_temel';
  trackLabel: string;
  topics: CurriculumTopicItem[];
} {
  const grade = (sinifDuzeyi ?? '').toLocaleLowerCase('tr-TR');
  const goal = (hedefSinav ?? '').toLocaleLowerCase('tr-TR');

  if (grade.includes('8') || goal.includes('lgs')) {
    return {
      trackKey: 'lgs',
      trackLabel: 'LGS (8. Sınıf Müfredatı)',
      topics: CURRICULUM_CATALOG.filter((t) => t.sinavGrubu === 'LGS'),
    };
  }

  if (goal.includes('eşit ağırlık') || goal.includes('ea') || goal.includes('sözel')) {
    return {
      trackKey: 'ayt_ea',
      trackLabel: 'YKS · TYT + AYT Eşit Ağırlık',
      topics: CURRICULUM_CATALOG.filter(
        (t) =>
          t.sinavGrubu === 'TYT' ||
          t.sinavGrubu === 'AYT' ||
          t.sinavGrubu === 'AYT_EA' ||
          t.sinavGrubu === 'Ortak'
      ),
    };
  }

  if (goal.includes('tyt') && !goal.includes('ayt') && !goal.includes('yks')) {
    return {
      trackKey: 'tyt_only',
      trackLabel: 'TYT Odaklı Müfredat',
      topics: CURRICULUM_CATALOG.filter(
        (t) => t.sinavGrubu === 'TYT' || t.sinavGrubu === 'Ortak'
      ),
    };
  }

  if (
    (grade.includes('9') || grade.includes('10') || grade.includes('11')) &&
    (goal.includes('okul') || goal.includes('yazılı') || goal.includes('lise'))
  ) {
    return {
      trackKey: 'lise_temel',
      trackLabel: 'Lise (9–11. Sınıf Temel & Yazılı)',
      topics: CURRICULUM_CATALOG.filter(
        (t) => t.sinavGrubu === 'Lise_Temel' || t.sinavGrubu === 'Ortak'
      ),
    };
  }

  return {
    trackKey: 'ayt_sayisal',
    trackLabel: 'YKS · TYT + AYT Sayısal',
    topics: CURRICULUM_CATALOG.filter(
      (t) =>
        t.sinavGrubu === 'TYT' ||
        t.sinavGrubu === 'AYT' ||
        t.sinavGrubu === 'AYT_Sayisal' ||
        t.sinavGrubu === 'Ortak'
    ),
  };
}


export function toYmdLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isValidYmdDate(ymd: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return false;
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return (
    dt.getFullYear() === y &&
    dt.getMonth() === m - 1 &&
    dt.getDate() === d
  );
}

export function addDaysYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + days);
  return toYmdLocal(dt);
}

/**
 * YKS / TYT / AYT / Okul denemelerinde 4 yanlış 1 doğruyu götürür; LGS'de 3 yanlış 1 doğruyu götürür.
 */
export function calculateSubjectNet(
  dogru: number,
  yanlis: number,
  sinavTipi: TrialExamType
): number {
  const safeD = Math.max(0, Math.round(Number(dogru) || 0));
  const safeY = Math.max(0, Math.round(Number(yanlis) || 0));
  const divisor = sinavTipi === 'LGS' ? 3 : 4;
  const raw = safeD - safeY / divisor;
  return Math.round(raw * 100) / 100;
}

export function buildTrialExamRecord(params: {
  id: string;
  sinavAdi: string;
  sinavTipi: TrialExamType;
  tarih: string;
  rows: Array<{ dersAdi: string; dogru: number; yanlis: number; bos: number }>;
  createdAt?: string;
  isBranchExam?: boolean;
  branchSubject?: string | null;
  durationMin?: number | null;
  totalQuestions?: number | null;
  cozumSirasi?: string[];
}): TrialExamRecord {
  const dersSonuclari: TrialExamSubjectScore[] = params.rows
    .filter((r) => r.dersAdi.trim().length > 0)
    .map((r) => {
      const dogru = Math.max(0, Math.round(Number(r.dogru) || 0));
      const yanlis = Math.max(0, Math.round(Number(r.yanlis) || 0));
      const bos = Math.max(0, Math.round(Number(r.bos) || 0));
      return {
        dersAdi: r.dersAdi.trim(),
        dogru,
        yanlis,
        bos,
        net: calculateSubjectNet(dogru, yanlis, params.sinavTipi),
      };
    });

  const toplamNet =
    Math.round(dersSonuclari.reduce((acc, s) => acc + s.net, 0) * 100) / 100;

  return {
    id: params.id,
    sinavAdi: params.sinavAdi.trim(),
    sinavTipi: params.sinavTipi,
    tarih: params.tarih,
    dersSonuclari,
    toplamNet,
    createdAt: params.createdAt ?? new Date().toISOString(),
    ...(params.isBranchExam ? { isBranchExam: true } : {}),
    ...(params.branchSubject ? { branchSubject: params.branchSubject.trim() } : {}),
    ...(typeof params.durationMin === 'number' && params.durationMin > 0
      ? { durationMin: Math.round(params.durationMin) }
      : {}),
    ...(typeof params.totalQuestions === 'number' && params.totalQuestions > 0
      ? { totalQuestions: Math.round(params.totalQuestions) }
      : {}),
    ...(Array.isArray(params.cozumSirasi) && params.cozumSirasi.length >= 2
      ? { cozumSirasi: params.cozumSirasi.map((s) => s.trim()).filter(Boolean) }
      : {}),
  };
}

export interface TrialExamSummary {
  totalExams: number;
  latestExam: TrialExamRecord | null;
  latestTotalNet: number;
  previousTotalNet: number | null;
  netDelta: number | null;
  subjectAverages: Array<{ dersAdi: string; avgNet: number; lastNet: number }>;
  weakestSubject: string | null;
}

export function summarizeTrialExams(exams: TrialExamRecord[]): TrialExamSummary {
  if (exams.length === 0) {
    return {
      totalExams: 0,
      latestExam: null,
      latestTotalNet: 0,
      previousTotalNet: null,
      netDelta: null,
      subjectAverages: [],
      weakestSubject: null,
    };
  }

  const sorted = [...exams].sort(
    (a, b) => a.tarih.localeCompare(b.tarih) || a.createdAt.localeCompare(b.createdAt)
  );
  const latest = sorted[sorted.length - 1];
  const previous = sorted.length >= 2 ? sorted[sorted.length - 2] : null;
  const netDelta = previous
    ? Math.round((latest.toplamNet - previous.toplamNet) * 100) / 100
    : null;

  const subjectMap = new Map<string, { sum: number; count: number; lastNet: number }>();
  for (const exam of sorted) {
    for (const s of exam.dersSonuclari) {
      const prev = subjectMap.get(s.dersAdi) ?? { sum: 0, count: 0, lastNet: s.net };
      prev.sum += s.net;
      prev.count += 1;
      prev.lastNet = s.net;
      subjectMap.set(s.dersAdi, prev);
    }
  }

  const subjectAverages = Array.from(subjectMap.entries())
    .map(([dersAdi, v]) => ({
      dersAdi,
      avgNet: Math.round((v.sum / v.count) * 100) / 100,
      lastNet: v.lastNet,
    }))
    .sort((a, b) => a.lastNet - b.lastNet);

  return {
    totalExams: sorted.length,
    latestExam: latest,
    latestTotalNet: latest.toplamNet,
    previousTotalNet: previous ? previous.toplamNet : null,
    netDelta,
    subjectAverages,
    weakestSubject: subjectAverages[0]?.dersAdi ?? null,
  };
}

const DEFAULT_MAX_QUESTIONS_BY_TYPE: Record<TrialExamType, Record<string, number>> = {
  TYT: {
    'türkçe': 40,
    'sosyal bilimler': 20,
    'matematik': 40,
    'fen bilimleri': 20,
    'fizik': 20,
    'kimya': 20,
    'biyoloji': 20,
  },
  AYT: {
    'matematik': 40,
    'fizik': 14,
    'kimya': 13,
    'biyoloji': 13,
    'edebiyat': 24,
    'tarih-1': 10,
    'tarih': 10,
    'coğrafya-1': 6,
    'coğrafya': 6,
  },
  LGS: {
    'türkçe': 20,
    'matematik': 20,
    'fen bilimleri': 20,
    't.c. inkılap': 10,
    'inkılap tarihi': 10,
    'din kültürü': 10,
    'yabancı dil': 10,
    'ingilizce': 10,
  },
  'Okul Denemesi': {},
};

export function getTrialExamRowMaxQuestions(sinavTipi: TrialExamType, dersAdi: string): number {
  const norm = dersAdi.trim().toLocaleLowerCase('tr-TR');
  const tplMatch = EXAM_ROW_TEMPLATES.find((t) => t.sinavTipi === sinavTipi)?.rows.find(
    (r) => r.dersAdi.toLocaleLowerCase('tr-TR') === norm
  );
  if (tplMatch) return tplMatch.maxSoru;
  const fallback = DEFAULT_MAX_QUESTIONS_BY_TYPE[sinavTipi]?.[norm];
  if (fallback) return fallback;
  return 120;
}

export function validateTrialExamRows(
  sinavTipi: TrialExamType,
  rows: Array<{ dersAdi: string; dogru: number; yanlis: number; bos: number }>
): { ok: boolean; error?: string } {
  for (const r of rows) {
    if (
      !Number.isFinite(r.dogru) ||
      !Number.isFinite(r.yanlis) ||
      !Number.isFinite(r.bos) ||
      r.dogru < 0 ||
      r.yanlis < 0 ||
      r.bos < 0
    ) {
      return {
        ok: false,
        error: `${r.dersAdi} satırında Doğru, Yanlış ve Boş sayıları 0 veya daha büyük olmalıdır.`,
      };
    }
    const maxSoru = getTrialExamRowMaxQuestions(sinavTipi, r.dersAdi);
    const sum = r.dogru + r.yanlis + r.bos;
    if (sum > maxSoru) {
      return {
        ok: false,
        error: `${r.dersAdi} satırında Doğru + Yanlış + Boş toplamı (${sum}) ${sinavTipi} ders üst sınırını (${maxSoru} soru) aşamaz.`,
      };
    }
  }
  return { ok: true };
}

export function createMistakeCard(params: {
  id: string;
  dersAdi: string;
  konu: string;
  hataNedeni: MistakeReason;
  zorlukSeviyesi?: MistakeDifficulty;
  ipucu?: string | null;
  notMetni: string;
  gorselUrl?: string | null;
  referenceDate?: Date;
}): MistakeCard {
  const ref = params.referenceDate ?? new Date();
  const baseYmd = toYmdLocal(ref);
  return {
    id: params.id,
    dersAdi: params.dersAdi.trim(),
    konu: params.konu.trim(),
    hataNedeni: params.hataNedeni,
    ...(params.zorlukSeviyesi ? { zorlukSeviyesi: params.zorlukSeviyesi } : {}),
    ...(params.ipucu ? { ipucu: params.ipucu.trim() } : {}),
    notMetni: params.notMetni.trim(),
    gorselUrl: params.gorselUrl ?? null,
    stage: 0,
    nextReviewDate: addDaysYmd(baseYmd, SPACED_REPETITION_OFFSETS_DAYS[0]),
    createdAt: ref.toISOString(),
    lastReviewedAt: null,
  };
}

export function advanceMistakeReviewStage(
  card: MistakeCard,
  referenceDate: Date = new Date()
): MistakeCard {
  const baseYmd = toYmdLocal(referenceDate);
  if (card.stage === 0) {
    return {
      ...card,
      stage: 1,
      nextReviewDate: addDaysYmd(baseYmd, SPACED_REPETITION_OFFSETS_DAYS[1]),
      lastReviewedAt: referenceDate.toISOString(),
    };
  }
  if (card.stage === 1) {
    return {
      ...card,
      stage: 2,
      nextReviewDate: addDaysYmd(baseYmd, SPACED_REPETITION_OFFSETS_DAYS[2]),
      lastReviewedAt: referenceDate.toISOString(),
    };
  }
  return {
    ...card,
    stage: 3,
    nextReviewDate: baseYmd,
    lastReviewedAt: referenceDate.toISOString(),
  };
}

export function isMistakeReviewDue(
  card: MistakeCard,
  referenceDate: Date = new Date()
): boolean {
  if (card.stage >= 3) return false;
  return card.nextReviewDate <= toYmdLocal(referenceDate);
}

export function getMistakeStageLabel(stage: MistakeCard['stage']): string {
  if (stage === 0) return '1. Tekrar (3. Gün)';
  if (stage === 1) return '2. Tekrar (7. Gün)';
  if (stage === 2) return '3. Tekrar (21. Gün)';
  return 'Pekiştirildi';
}

export function buildSpacedReviewBlockDraft(
  card: MistakeCard,
  referenceDate: Date = new Date()
): {
  dersAdi: string;
  konuNotu: string;
  baslangicZamani: string;
  sureDk: number;
  molaDk: number;
} {
  const target = new Date(referenceDate);
  target.setMinutes(0, 0, 0);
  if (target.getHours() < 16) {
    target.setHours(17, 30, 0, 0);
  } else {
    target.setHours(Math.min(22, target.getHours() + 1), 0, 0, 0);
  }

  return {
    dersAdi: card.dersAdi,
    konuNotu: `Yanlış Soru Tekrarı (${getMistakeStageLabel(card.stage)}): ${card.konu}`,
    baslangicZamani: target.toISOString(),
    sureDk: 25,
    molaDk: 5,
  };
}

export interface CurriculumProgressSummary {
  totalTopics: number;
  completedCount: number;
  reviewNeededCount: number;
  inProgressCount: number;
  completionPct: number;
  bySubject: Array<{
    dersAdi: string;
    total: number;
    completed: number;
    pct: number;
  }>;
}

export function computeCurriculumProgress(
  topics: CurriculumTopicItem[],
  statusMap: Record<string, CurriculumTopicStatus>
): CurriculumProgressSummary {
  let completedCount = 0;
  let reviewNeededCount = 0;
  let inProgressCount = 0;

  const subjectMap = new Map<string, { total: number; completed: number }>();

  for (const t of topics) {
    const status = statusMap[t.id] ?? 'baslanmadi';
    if (status === 'tamamlandi') completedCount += 1;
    else if (status === 'tekrar_gerekli') reviewNeededCount += 1;
    else if (status === 'calisiliyor') inProgressCount += 1;

    const bucket = subjectMap.get(t.dersAdi) ?? { total: 0, completed: 0 };
    bucket.total += 1;
    if (status === 'tamamlandi') bucket.completed += 1;
    subjectMap.set(t.dersAdi, bucket);
  }

  const bySubject = Array.from(subjectMap.entries()).map(([dersAdi, v]) => ({
    dersAdi,
    total: v.total,
    completed: v.completed,
    pct: v.total > 0 ? Math.round((v.completed / v.total) * 100) : 0,
  }));

  return {
    totalTopics: topics.length,
    completedCount,
    reviewNeededCount,
    inProgressCount,
    completionPct: topics.length > 0 ? Math.round((completedCount / topics.length) * 100) : 0,
    bySubject,
  };
}

export interface UpcomingExamItem extends ExamCalendarEvent {
  daysLeft: number;
  isExamWeek: boolean;
}

export function computeOfficialExamDateYmd(
  hedefSinav: string,
  referenceDate: Date = new Date()
): { baslik: string; tarih: string } {
  const isLgs = hedefSinav.toUpperCase().includes('LGS');
  const year = referenceDate.getFullYear();
  const targetMonth = isLgs ? 5 : 5; // Haziran (0-index 5)
  const targetDay = isLgs ? 14 : 21;
  let candidate = new Date(year, targetMonth, targetDay);
  if (toYmdLocal(candidate) < toYmdLocal(referenceDate)) {
    candidate = new Date(year + 1, targetMonth, targetDay);
  }
  return {
    baslik: isLgs ? `${candidate.getFullYear()} LGS Sınavı` : `${candidate.getFullYear()} YKS (TYT + AYT)`,
    tarih: toYmdLocal(candidate),
  };
}

export function getUpcomingExamsWithCountdown(
  customEvents: ExamCalendarEvent[],
  hedefSinav: string,
  referenceDate: Date = new Date()
): { items: UpcomingExamItem[]; isExamWeekActive: boolean } {
  const todayYmd = toYmdLocal(referenceDate);
  const [ty, tm, td] = todayYmd.split('-').map(Number);
  const todayMidnight = Date.UTC(ty, (tm || 1) - 1, td || 1);

  const official = computeOfficialExamDateYmd(hedefSinav, referenceDate);
  const combined: ExamCalendarEvent[] = [
    {
      id: 'official-target',
      baslik: official.baslik,
      dersAdi: 'Genel',
      tarih: official.tarih,
      tur: 'resmi_sinav',
      not: 'Resmî hedef sınav geri sayımı',
    },
    ...customEvents,
  ];

  const items: UpcomingExamItem[] = combined
    .filter((ev) => isValidYmdDate(ev.tarih))
    .map((ev) => {
      const [ey, em, ed] = ev.tarih.split('-').map(Number);
      const evMidnight = Date.UTC(ey, em - 1, ed);
      const daysLeft = Math.round((evMidnight - todayMidnight) / (1000 * 60 * 60 * 24));
      return {
        ...ev,
        daysLeft,
        isExamWeek: daysLeft >= 0 && daysLeft <= 7,
      };
    })
    .filter((ev) => Number.isFinite(ev.daysLeft) && ev.daysLeft >= 0)
    .sort((a, b) => a.daysLeft - b.daysLeft);

  const isExamWeekActive = items.some(
    (ev) => ev.tur !== 'resmi_sinav' && ev.daysLeft >= 0 && ev.daysLeft <= 7
  );

  return { items, isExamWeekActive };
}

export interface HeatmapDayCell {
  dateKey: string;
  label: string;
  minutes: number;
  intensity: 0 | 1 | 2 | 3 | 4;
}

export function build30DayHeatmap(
  sessions: Array<Pick<FocusSession, 'gerceklesenSure' | 'bitisZamani' | 'baslangicZamani'>>,
  blocks: Array<Pick<StudyBlock, 'durum' | 'sureDk' | 'baslangicZamani'>>,
  referenceDate: Date = new Date()
): {
  days: HeatmapDayCell[];
  activeDaysCount: number;
  currentStreakDays: number;
  totalMinutes30d: number;
} {
  const minutesByDay = new Map<string, number>();

  for (const sess of sessions) {
    const iso = sess.bitisZamani || sess.baslangicZamani;
    if (!iso) continue;
    const key = toYmdLocal(new Date(iso));
    minutesByDay.set(key, (minutesByDay.get(key) ?? 0) + Math.max(0, sess.gerceklesenSure || 0));
  }

  // Oturumu kayıtlı olmayan ama tamamlandı işaretli blokları da kapsa (minimum garantisi)
  for (const blk of blocks) {
    if (blk.durum !== 'tamamlandi') continue;
    const key = toYmdLocal(new Date(blk.baslangicZamani));
    if (!minutesByDay.has(key)) {
      minutesByDay.set(key, Math.max(0, blk.sureDk || 0));
    }
  }

  const days: HeatmapDayCell[] = [];
  const today = new Date(referenceDate);
  today.setHours(0, 0, 0, 0);

  let activeDaysCount = 0;
  let totalMinutes30d = 0;

  for (let offset = 29; offset >= 0; offset -= 1) {
    const d = new Date(today);
    d.setDate(today.getDate() - offset);
    const key = toYmdLocal(d);
    const minutes = minutesByDay.get(key) ?? 0;
    let intensity: 0 | 1 | 2 | 3 | 4 = 0;
    if (minutes >= 120) intensity = 4;
    else if (minutes >= 75) intensity = 3;
    else if (minutes >= 40) intensity = 2;
    else if (minutes > 0) intensity = 1;

    if (minutes > 0) activeDaysCount += 1;
    totalMinutes30d += minutes;

    days.push({
      dateKey: key,
      label: formatDate24h(d),
      minutes,
      intensity,
    });
  }

  let currentStreakDays = 0;
  for (let idx = days.length - 1; idx >= 0; idx -= 1) {
    if (days[idx].minutes > 0) {
      currentStreakDays += 1;
    } else if (idx === days.length - 1) {
      // Bugün henüz çalışılmadıysa dünkü seriyi koru
      continue;
    } else {
      break;
    }
  }

  return {
    days,
    activeDaysCount,
    currentStreakDays,
    totalMinutes30d,
  };
}

export function computeSyncedRoomRemainingSeconds(
  timer: RoomTimerState | null | undefined,
  nowMs: number = Date.now()
): number {
  if (!timer) return 50 * 60;
  if (timer.status === 'running' && timer.phaseEndsAt) {
    const endMs = new Date(timer.phaseEndsAt).getTime();
    return Math.max(0, Math.ceil((endMs - nowMs) / 1000));
  }
  return Math.max(0, Math.round(timer.remainingSecondsOnPause));
}

export function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function buildPrintableScheduleHtml(params: {
  studentName: string;
  sinifDuzeyi: string;
  hedefSinav: string;
  blocks: StudyBlock[];
}): string {
  const sorted = [...params.blocks].sort((a, b) =>
    a.baslangicZamani.localeCompare(b.baslangicZamani)
  );
  const rows = sorted
    .map((b) => {
      const durumLabel =
        b.durum === 'tamamlandi'
          ? 'Tamamlandı'
          : b.durum === 'atlandi'
          ? 'Atlandı'
          : 'Planlandı';
      return `<tr>
        <td>${escapeHtml(formatDate24h(b.baslangicZamani))}</td>
        <td>${escapeHtml(formatTime24h(b.baslangicZamani))}</td>
        <td><strong>${escapeHtml(b.dersAdi)}</strong></td>
        <td>${escapeHtml(b.konuNotu || '—')}</td>
        <td>${b.sureDk} dk</td>
        <td>${escapeHtml(durumLabel)}</td>
      </tr>`;
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <title>TimeCoach AI — Haftalık Çalışma Programı</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 32px; }
    h1 { margin: 0 0 6px; font-size: 22px; }
    p { margin: 0 0 18px; color: #475569; font-size: 13px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
    th { background: #f1f5f9; font-weight: 600; }
    @media print { body { margin: 12px; } }
  </style>
</head>
<body>
  <h1>TimeCoach AI · Haftalık Çalışma Programı</h1>
  <p>${escapeHtml(params.studentName)} · ${escapeHtml(params.sinifDuzeyi)} · ${escapeHtml(
    params.hedefSinav
  )} · Oluşturulma: ${escapeHtml(formatDateTime24h(new Date()))}</p>
  <table>
    <thead>
      <tr><th>Tarih</th><th>Saat</th><th>Ders</th><th>Konu</th><th>Süre</th><th>Durum</th></tr>
    </thead>
    <tbody>${rows || '<tr><td colspan="6">Kayıtlı çalışma bloğu yok.</td></tr>'}</tbody>
  </table>
</body>
</html>`;
}

export function buildWeeklyProgressReportHtml(params: {
  title: string;
  subtitle: string;
  studentSummary?: ParentStudentSummary;
  teacherStats?: TeacherPilotStats | null;
}): string {
  const s = params.studentSummary;
  const t = params.teacherStats;

  const bodySection = s
    ? `<div class="grid">
        <div class="card"><span>Tamamlanan Blok</span><strong>${
          s.haftalikBloklar.filter((b) => b.durum === 'tamamlandi').length
        }</strong></div>
        <div class="card"><span>Toplam Blok</span><strong>${s.haftalikBloklar.length}</strong></div>
        <div class="card"><span>Toplam Odak</span><strong>${s.toplamOdakDakika} dk</strong></div>
      </div>
      <table>
        <thead><tr><th>Ders</th><th>Başlangıç</th><th>Süre</th><th>Durum</th></tr></thead>
        <tbody>${s.haftalikBloklar
          .map(
            (b) =>
              `<tr><td>${escapeHtml(b.dersAdi)}</td><td>${escapeHtml(
                formatDateTime24h(b.baslangicZamani)
              )}</td><td>${b.sureDk} dk</td><td>${escapeHtml(b.durum)}</td></tr>`
          )
          .join('')}</tbody>
      </table>`
    : t
    ? `<div class="grid">
        <div class="card"><span>Öğrenci</span><strong>${t.toplamOgrenci}</strong></div>
        <div class="card"><span>Tamamlanan Oturum</span><strong>${t.toplamTamamlananOturum}</strong></div>
        <div class="card"><span>Ort. Tamamlanma</span><strong>%${t.ortalamaTamamlanmaOrani}</strong></div>
        <div class="card"><span>Ort. Haftalık Odak</span><strong>${t.ortalamaHaftalikOdakDk} dk</strong></div>
      </div>
      <table>
        <thead><tr><th>Ders</th><th>Tamamlanan</th><th>Toplam Oturum</th></tr></thead>
        <tbody>${t.dersDagilimi
          .map(
            (r) =>
              `<tr><td>${escapeHtml(r.dersAdi)}</td><td>${r.tamamlananSayisi}</td><td>${
                r.blokSayisi
              }</td></tr>`
          )
          .join('')}</tbody>
      </table>`
    : '<p>Rapor verisi bulunamadı.</p>';

  return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(params.title)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 32px; }
    h1 { margin: 0 0 6px; font-size: 22px; }
    p { margin: 0 0 18px; color: #475569; font-size: 13px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 12px; margin-bottom: 20px; }
    .card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; }
    .card span { display: block; font-size: 12px; color: #475569; }
    .card strong { font-size: 20px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
    th { background: #f1f5f9; }
    @media print { body { margin: 12px; } }
  </style>
</head>
<body>
  <h1>${escapeHtml(params.title)}</h1>
  <p>${escapeHtml(params.subtitle)} · ${escapeHtml(formatDateTime24h(new Date()))}</p>
  ${bodySection}
</body>
</html>`;
}

export interface ExamTrendPoint {
  id: string;
  sinavAdi: string;
  sinavTipi: TrialExamType;
  tarih: string;
  toplamNet: number;
  deltaFromPrev: number | null;
}

export interface ExamSubjectTrendStat {
  dersAdi: string;
  avgNet: number;
  lastNet: number;
  bestNet: number;
  examCount: number;
}

export function computeExamTrendAndTarget(
  exams: TrialExamRecord[],
  hedefNet?: number | null
): {
  points: ExamTrendPoint[];
  subjectStats: ExamSubjectTrendStat[];
  latestTotalNet: number;
  targetNet: number | null;
  targetGap: number | null;
  targetReachedPct: number | null;
} {
  const sorted = [...exams].sort(
    (a, b) => a.tarih.localeCompare(b.tarih) || a.createdAt.localeCompare(b.createdAt)
  );
  const points: ExamTrendPoint[] = sorted.map((exam, idx) => ({
    id: exam.id,
    sinavAdi: exam.sinavAdi,
    sinavTipi: exam.sinavTipi,
    tarih: exam.tarih,
    toplamNet: exam.toplamNet,
    deltaFromPrev:
      idx > 0
        ? Math.round((exam.toplamNet - sorted[idx - 1].toplamNet) * 100) / 100
        : null,
  }));

  const subjectMap = new Map<
    string,
    { sum: number; count: number; lastNet: number; bestNet: number }
  >();
  for (const exam of sorted) {
    for (const row of exam.dersSonuclari) {
      const prev = subjectMap.get(row.dersAdi) ?? {
        sum: 0,
        count: 0,
        lastNet: row.net,
        bestNet: row.net,
      };
      prev.sum += row.net;
      prev.count += 1;
      prev.lastNet = row.net;
      prev.bestNet = Math.max(prev.bestNet, row.net);
      subjectMap.set(row.dersAdi, prev);
    }
  }

  const subjectStats: ExamSubjectTrendStat[] = Array.from(subjectMap.entries())
    .map(([dersAdi, v]) => ({
      dersAdi,
      avgNet: Math.round((v.sum / v.count) * 100) / 100,
      lastNet: v.lastNet,
      bestNet: v.bestNet,
      examCount: v.count,
    }))
    .sort((a, b) => a.lastNet - b.lastNet);

  const latestTotalNet = points.length > 0 ? points[points.length - 1].toplamNet : 0;
  const cleanTarget =
    hedefNet !== undefined && hedefNet !== null && Number.isFinite(Number(hedefNet))
      ? Math.max(0, Math.round(Number(hedefNet) * 100) / 100)
      : null;

  return {
    points,
    subjectStats,
    latestTotalNet,
    targetNet: cleanTarget,
    targetGap:
      cleanTarget !== null ? Math.round((cleanTarget - latestTotalNet) * 100) / 100 : null,
    targetReachedPct:
      cleanTarget !== null && cleanTarget > 0
        ? Math.min(100, Math.max(0, Math.round((latestTotalNet / cleanTarget) * 100)))
        : null,
  };
}

export function buildSmartBoostFromAcademicState(
  state: AcademicToolkitState | null | undefined,
  referenceDate: Date = new Date()
): SmartScheduleBoost {
  if (!state) {
    return { enabled: true };
  }
  const examSummary = summarizeTrialExams(state.trialExams ?? []);
  const dueMistakeCountsBySubject: Record<string, number> = {};
  for (const card of state.mistakeCards ?? []) {
    if (isMistakeReviewDue(card, referenceDate)) {
      const key = card.dersAdi.trim();
      if (key) {
        dueMistakeCountsBySubject[key] = (dueMistakeCountsBySubject[key] ?? 0) + 1;
      }
    }
  }

  const todayYmd = toYmdLocal(referenceDate);
  const weekLimitYmd = addDaysYmd(todayYmd, 7);
  const upcomingExamSubjects = Array.from(
    new Set(
      (state.examEvents ?? [])
        .filter((ev) => ev.tarih >= todayYmd && ev.tarih <= weekLimitYmd)
        .map((ev) => ev.dersAdi.trim())
        .filter((s) => s.length > 0 && s.toLocaleLowerCase('tr-TR') !== 'genel')
    )
  );

  return {
    enabled: true,
    weakestSubject: examSummary.weakestSubject,
    dueMistakeCountsBySubject,
    upcomingExamSubjects,
  };
}

export function buildDeterministicMiniQuiz(params: {
  dersAdi: string;
  konu: string;
  notMetni?: string;
  hataNedeni?: MistakeReason;
}): MiniQuizQuestion[] {
  const ders = params.dersAdi.trim() || 'Matematik';
  const konu = params.konu.trim() || 'Temel Konu';
  const reasonLabel = params.hataNedeni
    ? MISTAKE_REASON_LABELS[params.hataNedeni]
    : 'Konu Pekiştirme';
  const rawNote = (params.notMetni ?? '').trim();
  const shortNote = rawNote.length > 72 ? `${rawNote.slice(0, 69)}...` : rawNote;

  const q1AnswerText =
    shortNote.length > 0
      ? `Karttaki kritik uyarıyı uygularım: "${shortNote}"`
      : `${konu} konusunda tanım ve temel formülü adım adım yazarım.`;

  const q2Target =
    params.hataNedeni === 'dikkat_hatasi'
      ? 'Soru kökündeki olumsuz ifadeleri ve işaret değişimlerini çift kontrol etmek'
      : params.hataNedeni === 'zaman_yonetimi'
      ? 'İlk 45 saniyede çözüm yolu görünmüyorsa turlama tekniğiyle geçmek'
      : params.hataNedeni === 'yorum_hatasi'
      ? 'Verilen öncül ve çıkarımı kendi cümlelerimle özetleyip şıklara dönmek'
      : `${konu} başlığındaki temel kavramı tek bir örnek üzerinde sıfırdan türetmek`;

  return [
    {
      id: 'mq-1',
      soru: `${ders} — "${konu}" (${reasonLabel}) çalışmasında aynı hatayı tekrarlamamak için çözüm anında ilk hangi adımı atmalısın?`,
      secenekler: [
        q1AnswerText,
        'Çözüm adımlarını yazmadan şıkları hızlıca tahmin ederim.',
        'Sadece zor görünen kısmı atlayıp cevaba odaklanırım.',
        'Konuyu incelemeden rastgele farklı ders testine geçerim.',
      ],
      dogruIndex: 0,
      aciklama:
        shortNote.length > 0
          ? `Doğru yaklaşım kendi hata notunu (${shortNote}) çözüm anında kontrol listesine dönüştürmektir.`
          : 'Aktif geri çağırmada temel adımı yazarak doğrulamak hata tekrarını azaltır.',
    },
    {
      id: 'mq-2',
      soru: `"${konu}" konusunu aktif geri çağırma ile kalıcılaştırmak için en etkili yöntem hangisidir?`,
      secenekler: [
        'Deftere bakmadan başlığı özetleyip benzer bir soruyu yeniden çözmek',
        q2Target,
        'Çözümü yalnızca okuyup kalem oynatmadan geçmek',
        'Aynı gün aynı soruya bakmadan 10 farklı başlık taramak',
      ].map((item, idx) => (idx === 1 ? item : item)),
      dogruIndex: params.hataNedeni ? 1 : 0,
      aciklama: params.hataNedeni
        ? `${reasonLabel} kaynaklı hatalarda odaklanman gereken kritik nokta: ${q2Target}.`
        : 'Aktif geri çağırmada notlara bakmadan üretmek öğrenmeyi kalıcı kılar.',
    },
    {
      id: 'mq-3',
      soru: `3-7-21 günlük aralıklı tekrar döngüsünde "${konu}" kartını doğru çözdüğünde ne yapmalısın?`,
      secenekler: [
        'Tekrarı erteleyip aynı hatayı unutana kadar beklemek',
        'Aynı gün 50 kez mekanik olarak kopyalamak',
        'Tekrar aşamasını bir ileri güne (3 → 7 → 21) geçirerek hafıza izini güçlendirmek',
        'Kartı tamamen silip bir daha gözden geçirmemek',
      ],
      dogruIndex: 2,
      aciklama:
        'Aralıklı tekrar (3-7-21 gün) bilginin uzun süreli belleğe geçmesini en verimli şekilde destekler.',
    },
  ];
}

export function parseMiniQuizJsonResponse(
  rawText: string,
  fallbackParams: {
    dersAdi: string;
    konu: string;
    notMetni?: string;
    hataNedeni?: MistakeReason;
  }
): { questions: MiniQuizQuestion[]; usedFallback: boolean } {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    const startIdx = cleaned.indexOf('{');
    const endIdx = cleaned.lastIndexOf('}');
    const slice =
      startIdx >= 0 && endIdx > startIdx ? cleaned.slice(startIdx, endIdx + 1) : cleaned;
    const parsed = JSON.parse(slice) as { questions?: Array<Partial<MiniQuizQuestion>> };
    const list = Array.isArray(parsed.questions) ? parsed.questions : [];
    const normalized: MiniQuizQuestion[] = list
      .filter(
        (q) =>
          typeof q.soru === 'string' &&
          q.soru.trim().length > 0 &&
          Array.isArray(q.secenekler) &&
          q.secenekler.length >= 2
      )
      .slice(0, 5)
      .map((q, idx) => {
        const opts = (q.secenekler as unknown[])
          .map((o) => String(o ?? '').trim())
          .filter((o) => o.length > 0)
          .slice(0, 4);
        const rawIdx = Number(q.dogruIndex);
        const safeIdx =
          Number.isInteger(rawIdx) && rawIdx >= 0 && rawIdx < opts.length ? rawIdx : 0;
        return {
          id: `ai-mq-${idx + 1}`,
          soru: String(q.soru).trim(),
          secenekler: opts,
          dogruIndex: safeIdx,
          aciklama:
            typeof q.aciklama === 'string' && q.aciklama.trim()
              ? q.aciklama.trim()
              : 'Çözüm adımını tekrar kartına göre kontrol edebilirsin.',
        };
      });

    if (normalized.length >= 2) {
      return { questions: normalized, usedFallback: false };
    }
  } catch {
    // JSON parse edilemezse kart-bazlı deterministik quize düş
  }

  return {
    questions: buildDeterministicMiniQuiz(fallbackParams),
    usedFallback: true,
  };
}

export function buildAssignmentAiReviewHeuristic(params: {
  odevId: number;
  baslik: string;
  aciklama?: string | null;
  submissions: ClassAssignmentSubmission[];
}): AssignmentAiReviewResult {
  const { odevId, baslik, aciklama, submissions } = params;
  const issuePatterns: Array<{
    regex: RegExp;
    konu: string;
    oneri: string;
  }> = [
    {
      regex: /(türev|ekstremum|eğim|limit|integral)/i,
      konu: 'Türev / Limit İşlem Adımları',
      oneri: 'Derste işaret tablosu ve kritik nokta kontrolü üzerine 10 dakikalık mini örnek çözümü yapın.',
    },
    {
      regex: /(işaret|hata|yanlış|dikkat|unuttum|eksi|artı)/i,
      konu: 'İşaret ve İşlem Dikkati',
      oneri: 'Öğrencilerden her ara adımda parantez ve işaret doğrulaması yapmalarını isteyin.',
    },
    {
      regex: /(zaman|yetişmedi|süre|yarım|eksik|boş)/i,
      konu: 'Süre Yönetimi ve Tamamlama',
      oneri: 'Ödev tesliminden önce 25 dakikalık odak bloklarıyla soruları iki parçaya bölmelerini önerin.',
    },
    {
      regex: /(paragraf|yorum|anlam|neden|açıkla)/i,
      konu: 'Kavramsal Yorum ve Gerekçelendirme',
      oneri: 'Sadece sonuç yazmak yerine her çözümün altına 1 cümlelik gerekçe eklemelerini isteyin.',
    },
  ];

  const topicHits = new Map<string, { frekans: number; oneri: string }>();
  const onerilenGeriBildirimler = submissions.map((sub) => {
    const text = (sub.cevapMetni ?? '').trim();
    const hasFile = Boolean(sub.cevapDosyaUrl || sub.cevapDosyaAdi);
    const wordCount = text.split(/\s+/).filter(Boolean).length;

    let detectedConcept = '';
    for (const pat of issuePatterns) {
      if (pat.regex.test(text) || (!text && !hasFile && pat.konu.includes('Süre'))) {
        const cur = topicHits.get(pat.konu) ?? { frekans: 0, oneri: pat.oneri };
        cur.frekans += 1;
        topicHits.set(pat.konu, cur);
        if (!detectedConcept) detectedConcept = pat.konu;
      }
    }

    if (!detectedConcept && wordCount < 6 && !hasFile) {
      const k = 'Çözüm Detayı Eksikliği';
      const cur = topicHits.get(k) ?? {
        frekans: 0,
        oneri: 'Öğrencilerden çözüm adımlarını yazılı veya dosya eki olarak paylaşmalarını isteyin.',
      };
      cur.frekans += 1;
      topicHits.set(k, cur);
      detectedConcept = k;
    }

    let onerilenPuan = '80/100';
    let taslakGeriBildirim = '';
    if (wordCount >= 18 || (wordCount >= 8 && hasFile)) {
      onerilenPuan = '90/100';
      taslakGeriBildirim = `${baslik} tesliminde çözüm adımlarını düzenli paylaşmışsın. ${
        detectedConcept
          ? `${detectedConcept} noktasını da Yanlış Kutusunda pekiştirirsen tam puana çıkabilirsin.`
          : 'Kavramsal akışın tutarlı, sonraki derste hız pratiğine geçebilirsin.'
      }`;
    } else if (wordCount >= 6 || hasFile) {
      onerilenPuan = '78/100';
      taslakGeriBildirim = `Teslimin için teşekkürler. ${
        detectedConcept
          ? `Özellikle ${detectedConcept} kısmında ara işlem adımlarını biraz daha netleştirmen faydalı olur.`
          : 'Sonucu destekleyen ara adımları da eklersen değerlendirme çok daha net olur.'
      }`;
    } else {
      onerilenPuan = '60/100';
      taslakGeriBildirim =
        'Çözüm yanıtı oldukça kısa kalmış. Lütfen ara işlem basamaklarını veya çözüm fotoğrafını ekleyerek güncelle.';
    }

    return {
      cevapId: sub.cevapId,
      ogrenciAdSoyad: sub.ogrenciAdSoyad,
      onerilenPuan,
      taslakGeriBildirim,
    };
  });

  if (topicHits.size === 0 && submissions.length > 0) {
    topicHits.set(`${baslik} — Genel Kavram Pekiştirmesi`, {
      frekans: submissions.length,
      oneri: aciklama
        ? `"${aciklama.slice(0, 60)}" kapsamında örnek soru incelemesi yapın.`
        : 'Sınıf genelinde doğru adımları paylaşarak akran öğrenmesini destekleyin.',
    });
  }

  const zayifKonular = Array.from(topicHits.entries())
    .map(([konu, val]) => ({ konu, frekans: val.frekans, oneri: val.oneri }))
    .sort((a, b) => b.frekans - a.frekans)
    .slice(0, 4);

  const genelOzet =
    submissions.length === 0
      ? 'Henüz öğrenci teslimi olmadığı için konu haritası çıkarılamadı.'
      : `${submissions.length} öğrenci teslimi incelendi. ${
          zayifKonular[0]
            ? `En sık öne çıkan odak noktası: ${zayifKonular[0].konu}.`
            : 'Teslimler genel olarak dengeli görünüyor.'
        } Aşağıdaki taslakları forma aktarıp düzenleyebilirsiniz.`;

  return {
    odevId,
    baslik,
    genelOzet,
    zayifKonular,
    onerilenGeriBildirimler,
    source: 'heuristic',
  };
}

export function parseAssignmentAiReviewJson(
  rawText: string,
  fallbackParams: {
    odevId: number;
    baslik: string;
    aciklama?: string | null;
    submissions: ClassAssignmentSubmission[];
  }
): { review: AssignmentAiReviewResult; usedFallback: boolean } {
  const fallback = buildAssignmentAiReviewHeuristic(fallbackParams);
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    const startIdx = cleaned.indexOf('{');
    const endIdx = cleaned.lastIndexOf('}');
    const slice =
      startIdx >= 0 && endIdx > startIdx ? cleaned.slice(startIdx, endIdx + 1) : cleaned;
    const parsed = JSON.parse(slice) as Partial<AssignmentAiReviewResult>;
    const zayif = Array.isArray(parsed.zayifKonular)
      ? parsed.zayifKonular
          .filter((z) => z && typeof z.konu === 'string' && z.konu.trim().length > 0)
          .slice(0, 5)
          .map((z) => ({
            konu: z.konu.trim(),
            frekans: Math.max(1, Number(z.frekans) || 1),
            oneri: String(z.oneri ?? '').trim() || 'Sınıf içi kısa tekrar önerilir.',
          }))
      : fallback.zayifKonular;

    const feedbackById = new Map(
      (Array.isArray(parsed.onerilenGeriBildirimler) ? parsed.onerilenGeriBildirimler : []).map(
        (item) => [Number(item.cevapId), item]
      )
    );

    const mergedFeedbacks = fallbackParams.submissions.map((sub) => {
      const aiItem = feedbackById.get(sub.cevapId);
      const fbItem = fallback.onerilenGeriBildirimler.find((f) => f.cevapId === sub.cevapId);
      return {
        cevapId: sub.cevapId,
        ogrenciAdSoyad: sub.ogrenciAdSoyad,
        onerilenPuan:
          aiItem && typeof aiItem.onerilenPuan === 'string' && aiItem.onerilenPuan.trim()
            ? aiItem.onerilenPuan.trim()
            : fbItem?.onerilenPuan ?? '80/100',
        taslakGeriBildirim:
          aiItem &&
          typeof aiItem.taslakGeriBildirim === 'string' &&
          aiItem.taslakGeriBildirim.trim()
            ? aiItem.taslakGeriBildirim.trim()
            : fbItem?.taslakGeriBildirim ?? 'Teslim incelendi.',
      };
    });

    if (typeof parsed.genelOzet === 'string' && parsed.genelOzet.trim().length > 0) {
      return {
        review: {
          odevId: fallbackParams.odevId,
          baslik: fallbackParams.baslik,
          genelOzet: parsed.genelOzet.trim(),
          zayifKonular: zayif.length > 0 ? zayif : fallback.zayifKonular,
          onerilenGeriBildirimler: mergedFeedbacks,
          source: 'ai',
        },
        usedFallback: false,
      };
    }
  } catch {
    // Geçersiz JSON durumunda sezgisel haritaya düş
  }
  return { review: fallback, usedFallback: true };
}

export function computeParentWeeklyMetrics(params: {
  gunlukHedefDk: number;
  sessions: Array<
    Pick<
      FocusSession,
      'gerceklesenSure' | 'engellenenUygulamaSayisi' | 'baslangicZamani' | 'bitisZamani'
    >
  >;
  blocks: Array<Pick<StudyBlock, 'durum' | 'sureDk' | 'baslangicZamani'>>;
  referenceDate?: Date;
}): {
  haftalikHedefDk: number;
  haftalikHedefTamamlanmaYuzdesi: number;
  toplamDikkatUyarisi: number;
  dikkatTrendi: 'iyilesiyor' | 'stabil' | 'artiyor';
} {
  const ref = params.referenceDate ?? new Date();
  const weekCutoff = ref.getTime() - 7 * 24 * 60 * 60 * 1000;
  const haftalikHedefDk = Math.max(60, Math.round(params.gunlukHedefDk || 150) * 7);

  let weeklyMinutes = 0;
  let toplamDikkatUyarisi = 0;
  const recentSessions = params.sessions
    .filter((s) => {
      const ts = new Date(s.bitisZamani || s.baslangicZamani).getTime();
      return Number.isFinite(ts) && ts >= weekCutoff;
    })
    .sort((a, b) => a.baslangicZamani.localeCompare(b.baslangicZamani));

  for (const s of recentSessions) {
    weeklyMinutes += Math.max(0, s.gerceklesenSure || 0);
    toplamDikkatUyarisi += Math.max(0, s.engellenenUygulamaSayisi || 0);
  }

  if (weeklyMinutes === 0) {
    for (const blk of params.blocks) {
      if (blk.durum !== 'tamamlandi') continue;
      const ts = new Date(blk.baslangicZamani).getTime();
      if (Number.isFinite(ts) && ts >= weekCutoff) {
        weeklyMinutes += Math.max(0, blk.sureDk || 0);
      }
    }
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
    Math.max(0, Math.round((weeklyMinutes / haftalikHedefDk) * 100))
  );

  return {
    haftalikHedefDk,
    haftalikHedefTamamlanmaYuzdesi,
    toplamDikkatUyarisi,
    dikkatTrendi,
  };
}

export interface StudentWeeklyReportMetrics {
  studentName: string;
  sinifDuzeyi: string;
  hedefSinav: string;
  weekRangeLabel: string;
  completedBlocksCount: number;
  totalBlocksCount: number;
  weeklyFocusMinutes: number;
  weeklyTargetMinutes: number;
  focusCompletionPct: number;
  totalMistakeCards: number;
  reviewedMistakeCards: number;
  masteredMistakeCards: number;
  dueMistakeCards: number;
  mistakeReviewRatePct: number;
  examPoints: ExamTrendPoint[];
  latestExamNet: number | null;
  bestExamNet: number | null;
  overallNetChange: number | null;
  targetNet: number | null;
}

export function computeStudentWeeklyReportMetrics(params: {
  studentName: string;
  sinifDuzeyi: string;
  hedefSinav: string;
  gunlukHedefDk: number;
  weeklyGoalOverrideDk?: number | null;
  blocks: StudyBlock[];
  sessions: FocusSession[];
  academicState: AcademicToolkitState;
  referenceDate?: Date;
}): StudentWeeklyReportMetrics {
  const ref = params.referenceDate ?? new Date();
  const weekStart = new Date(ref);
  const mondayOffset = (weekStart.getDay() + 6) % 7;
  weekStart.setDate(weekStart.getDate() - mondayOffset);
  weekStart.setHours(0, 0, 0, 0);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekStart.getDate() + 6);
  weekEnd.setHours(23, 59, 59, 999);

  const dateFmt = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short' });
  const weekRangeLabel = `${dateFmt.format(weekStart)} – ${dateFmt.format(weekEnd)}`;

  const weekBlocks = params.blocks.filter((b) => {
    const ms = new Date(b.baslangicZamani).getTime();
    return Number.isFinite(ms) && ms >= weekStart.getTime() && ms <= weekEnd.getTime();
  });
  const effectiveBlocks = weekBlocks.length > 0 ? weekBlocks : params.blocks;
  const completedBlocksCount = effectiveBlocks.filter((b) => b.durum === 'tamamlandi').length;
  const totalBlocksCount = effectiveBlocks.length;

  const weekSessions = params.sessions.filter((s) => {
    const ms = new Date(s.bitisZamani || s.baslangicZamani).getTime();
    return Number.isFinite(ms) && ms >= weekStart.getTime() - 2 * 86_400_000;
  });
  let weeklyFocusMinutes = weekSessions.reduce(
    (sum, s) => sum + Math.max(0, s.gerceklesenSure || 0),
    0
  );
  if (weeklyFocusMinutes === 0) {
    weeklyFocusMinutes = effectiveBlocks
      .filter((b) => b.durum === 'tamamlandi')
      .reduce((sum, b) => sum + Math.max(0, b.sureDk || 0), 0);
  }

  const weeklyTargetMinutes = Math.max(
    60,
    Math.round(params.weeklyGoalOverrideDk || (params.gunlukHedefDk || 150) * 7)
  );
  const focusCompletionPct = Math.min(
    100,
    Math.max(0, Math.round((weeklyFocusMinutes / weeklyTargetMinutes) * 100))
  );

  const cards = params.academicState.mistakeCards ?? [];
  const totalMistakeCards = cards.length;
  const reviewedMistakeCards = cards.filter(
    (c) => c.stage > 0 || Boolean(c.lastReviewedAt)
  ).length;
  const masteredMistakeCards = cards.filter((c) => c.stage >= 3).length;
  const dueMistakeCards = cards.filter((c) => isMistakeReviewDue(c, ref)).length;
  const mistakeReviewRatePct =
    totalMistakeCards > 0
      ? Math.round((reviewedMistakeCards / totalMistakeCards) * 100)
      : 100;

  const examTrend = computeExamTrendAndTarget(
    params.academicState.trialExams ?? [],
    params.academicState.hedefNet
  );
  const firstPoint = examTrend.points[0] ?? null;
  const lastPoint = examTrend.points[examTrend.points.length - 1] ?? null;
  const overallNetChange =
    firstPoint && lastPoint && examTrend.points.length >= 2
      ? Math.round((lastPoint.toplamNet - firstPoint.toplamNet) * 100) / 100
      : null;

  return {
    studentName: params.studentName,
    sinifDuzeyi: params.sinifDuzeyi,
    hedefSinav: params.hedefSinav,
    weekRangeLabel,
    completedBlocksCount,
    totalBlocksCount,
    weeklyFocusMinutes,
    weeklyTargetMinutes,
    focusCompletionPct,
    totalMistakeCards,
    reviewedMistakeCards,
    masteredMistakeCards,
    dueMistakeCards,
    mistakeReviewRatePct,
    examPoints: examTrend.points,
    latestExamNet: examTrend.latestTotalNet,
    bestExamNet:
      examTrend.points.length > 0
        ? Math.max(...examTrend.points.map((pt) => pt.toplamNet))
        : 0,
    overallNetChange,
    targetNet: examTrend.targetNet,
  };
}

export function buildStudentWeeklyProgressReportHtml(
  metrics: StudentWeeklyReportMetrics
): string {
  const examRows = metrics.examPoints
    .map((pt) => {
      const deltaStr =
        pt.deltaFromPrev === null
          ? '—'
          : pt.deltaFromPrev >= 0
          ? `+${pt.deltaFromPrev}`
          : `${pt.deltaFromPrev}`;
      return `<tr>
        <td>${escapeHtml(pt.tarih)}</td>
        <td>${escapeHtml(pt.sinavAdi)} (${escapeHtml(pt.sinavTipi)})</td>
        <td><strong>${pt.toplamNet}</strong></td>
        <td>${escapeHtml(deltaStr)}</td>
      </tr>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <title>TimeCoach AI · Haftalık İlerleme Karnesi</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; margin: 32px; line-height: 1.5; }
    h1 { margin: 0 0 4px; font-size: 22px; }
    .sub { margin: 0 0 20px; color: #475569; font-size: 13px; }
    .grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-bottom: 22px; }
    .card { border: 1px solid #cbd5e1; border-radius: 10px; padding: 12px 14px; background: #f8fafc; }
    .card span { display: block; font-size: 12px; color: #475569; }
    .card strong { font-size: 20px; color: #0f172a; }
    h2 { font-size: 15px; margin: 18px 0 8px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; }
    th { background: #f1f5f9; }
    @media print { body { margin: 12px; } }
  </style>
</head>
<body>
  <h1>TimeCoach AI · Haftalık İlerleme Karnesi</h1>
  <p class="sub">${escapeHtml(metrics.studentName)} · ${escapeHtml(metrics.sinifDuzeyi)} · ${escapeHtml(metrics.hedefSinav)} · ${escapeHtml(metrics.weekRangeLabel)}</p>
  <div class="grid">
    <div class="card"><span>Haftalık Odak / Hedef</span><strong>${metrics.weeklyFocusMinutes} / ${metrics.weeklyTargetMinutes} dk (%${metrics.focusCompletionPct})</strong></div>
    <div class="card"><span>Yanlış Kutusu Tekrar Oranı</span><strong>%${metrics.mistakeReviewRatePct} (${metrics.reviewedMistakeCards}/${metrics.totalMistakeCards} kart)</strong></div>
    <div class="card"><span>Son Deneme Neti</span><strong>${metrics.latestExamNet !== null ? metrics.latestExamNet : '—'}${metrics.targetNet ? ` / Hedef ${metrics.targetNet}` : ''}</strong></div>
  </div>
  <h2>Deneme Net Gelişimi</h2>
  <table>
    <thead><tr><th>Tarih</th><th>Deneme</th><th>Toplam Net</th><th>Değişim</th></tr></thead>
    <tbody>${examRows || '<tr><td colspan="4">Henüz deneme kaydı bulunmuyor.</td></tr>'}</tbody>
  </table>
</body>
</html>`;
}


