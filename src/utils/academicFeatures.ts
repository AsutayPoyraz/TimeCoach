// src/utils/academicFeatures.ts
// Deneme Sınavı & Net hesaplama, Yanlış Soru Kutusu (3-7-21 gün aralıklı tekrar),
// MEB/YKS-LGS müfredat ilerleme haritası, Sınav takvimi geri sayım,
// 30 günlük çalışma ritmi ısı haritası, senkron oda zamanlayıcısı ve yazdırılabilir HTML raporlar.

import type {
  CurriculumTopicStatus,
  ExamCalendarEvent,
  FocusSession,
  MistakeCard,
  MistakeReason,
  ParentStudentSummary,
  RoomTimerState,
  StudyBlock,
  TeacherPilotStats,
  TrialExamRecord,
  TrialExamSubjectScore,
  TrialExamType,
} from '../types/timecoach.ts';
import { formatDate24h, formatDateTime24h, formatTime24h } from './timeFormat.ts';

export const SPACED_REPETITION_OFFSETS_DAYS = [3, 7, 21] as const;

export const MISTAKE_REASON_LABELS: Record<MistakeReason, string> = {
  bilgi_eksigi: 'Bilgi Eksiği',
  dikkat_hatasi: 'Dikkat Hatası',
  zaman_yonetimi: 'Zaman Yönetimi',
  yorum_hatasi: 'Yorum / Okuma Hatası',
};

export interface CurriculumTopicItem {
  id: string;
  dersAdi: string;
  konu: string;
  sinavGrubu: 'TYT' | 'AYT' | 'LGS' | 'Ortak';
}

export const CURRICULUM_CATALOG: CurriculumTopicItem[] = [
  { id: 'mat-tyt-1', dersAdi: 'Matematik', konu: 'Temel Kavramlar ve Sayı Basamakları', sinavGrubu: 'TYT' },
  { id: 'mat-tyt-2', dersAdi: 'Matematik', konu: 'Problemler (Oran-Orantı, Yüzde, Hareket)', sinavGrubu: 'TYT' },
  { id: 'mat-ayt-1', dersAdi: 'Matematik', konu: 'Fonksiyonlar ve Polinomlar', sinavGrubu: 'AYT' },
  { id: 'mat-ayt-2', dersAdi: 'Matematik', konu: 'Limit ve Süreklilik', sinavGrubu: 'AYT' },
  { id: 'mat-ayt-3', dersAdi: 'Matematik', konu: 'Türev ve Uygulamaları', sinavGrubu: 'AYT' },
  { id: 'mat-ayt-4', dersAdi: 'Matematik', konu: 'İntegral ve Alan Hesabı', sinavGrubu: 'AYT' },
  { id: 'fiz-tyt-1', dersAdi: 'Fizik', konu: 'Hareket, Kuvvet ve Newton Yasaları', sinavGrubu: 'TYT' },
  { id: 'fiz-tyt-2', dersAdi: 'Fizik', konu: 'Optik (Aynalar ve Mercekler)', sinavGrubu: 'TYT' },
  { id: 'fiz-ayt-1', dersAdi: 'Fizik', konu: 'Elektrik Alan ve Manyetizma', sinavGrubu: 'AYT' },
  { id: 'fiz-ayt-2', dersAdi: 'Fizik', konu: 'Çembersel Hareket ve Basit Harmonik', sinavGrubu: 'AYT' },
  { id: 'kim-tyt-1', dersAdi: 'Kimya', konu: 'Atom Yapısı ve Periyodik Sistem', sinavGrubu: 'TYT' },
  { id: 'kim-ayt-1', dersAdi: 'Kimya', konu: 'Kimyasal Tepkimelerde Denge ve Asit-Baz', sinavGrubu: 'AYT' },
  { id: 'biy-tyt-1', dersAdi: 'Biyoloji', konu: 'Hücre Organelleri ve Madde Geçişleri', sinavGrubu: 'TYT' },
  { id: 'biy-ayt-1', dersAdi: 'Biyoloji', konu: 'Sistemler ve Genetik Şifre', sinavGrubu: 'AYT' },
  { id: 'tur-tyt-1', dersAdi: 'Türkçe', konu: 'Paragraf Anlam ve Yapı Bütünlüğü', sinavGrubu: 'TYT' },
  { id: 'tur-tyt-2', dersAdi: 'Türkçe', konu: 'Dil Bilgisi (Yazım, Noktalama, Cümle)', sinavGrubu: 'TYT' },
  { id: 'tar-ort-1', dersAdi: 'Tarih', konu: 'Kurtuluş Savaşı ve İnkılap Tarihi', sinavGrubu: 'Ortak' },
  { id: 'cog-ort-1', dersAdi: 'Coğrafya', konu: 'İklim Bilgisi ve Türkiye Harita Okuma', sinavGrubu: 'Ortak' },
];

export function toYmdLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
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

export function createMistakeCard(params: {
  id: string;
  dersAdi: string;
  konu: string;
  hataNedeni: MistakeReason;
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
    .map((ev) => {
      const [ey, em, ed] = ev.tarih.split('-').map(Number);
      const evMidnight = Date.UTC(ey, (em || 1) - 1, ed || 1);
      const daysLeft = Math.round((evMidnight - todayMidnight) / (1000 * 60 * 60 * 24));
      return {
        ...ev,
        daysLeft,
        isExamWeek: daysLeft >= 0 && daysLeft <= 7,
      };
    })
    .filter((ev) => ev.daysLeft >= 0)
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

function escapeHtml(raw: string): string {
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
