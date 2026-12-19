// src/utils/advancedSuite.ts
// Yeni ileri düzey özellikler için saf (pure), güvenlik odaklı ve test edilebilir iş mantığı:
// - Hedef Net / Puan Kapatma Planı
// - Yazdırılabilir Kişisel Yanlış Kitapçığı (HTML escaping ile XSS güvenli)
// - 90 Günlük Çalışma Isı Haritası & Ortam Sesi / Saat Verimlilik Özeti
// - Güvenli Video / Oynatma Listesi URL doğrulayıcısı (yalnızca http/https)
// - Öğretmen Ödev/Blok Tarihi ↔ Zümre Sınav Çakışma Dedektörü
// - Sınıf Davet Kodu ile Toplu Davet CSV & Mesaj Üretici (CSV formül enjeksiyon korumalı)
// - Takım Odak Maratonu (rekabetsiz ortak haftalık hedef & rozet)
// - JSON Yedekten Geri Yükleme şema doğrulayıcı & temizleyici (ayrıcalıklı alanları reddeder)

import type {
  FocusSession,
  MistakeCard,
  MistakeDifficulty,
  StudyBlock,
  TrialExamRecord,
} from '../types/timecoach.ts';
import { escapeHtml, toYmdLocal } from './academicFeatures.ts';
import type { CrossSubjectExamItem } from './focusCoachingSuite3.ts';
import { buildCsvDocument } from './powerSuite.ts';

// ===========================================================================
// 1) Güvenli URL Doğrulayıcı (Video / Oynatma Listesi Kaynakları)
// ===========================================================================

export function isSafeHttpUrl(rawUrl: string): boolean {
  const trimmed = String(rawUrl ?? '').trim();
  if (!trimmed || trimmed.length > 2048) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isSafePushEndpointUrl(rawUrl: string): boolean {
  const trimmed = String(rawUrl ?? '').trim();
  if (!trimmed || trimmed.length > 2048) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '[::1]' ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
      /^169\.254\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function normalizeSafeHttpUrl(rawUrl: string): string | null {
  const trimmed = String(rawUrl ?? '').trim();
  if (!isSafeHttpUrl(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.toString();
  } catch {
    return null;
  }
}

export interface VideoResourceItem {
  id: string;
  dersAdi: string;
  title: string;
  url: string;
  channel?: string;
  watched: boolean;
  createdAt: string;
}

// ===========================================================================
// 2) Hedef Net / Puan Kapatma Önerisi (YKS / LGS)
// ===========================================================================

export interface TargetGapSuggestion {
  dersAdi: string;
  suggestedNetGain: number;
  estimatedScoreGain: number;
  weightFactor: number;
}

export interface TargetScoreRoadmap {
  examType: 'TYT' | 'AYT' | 'LGS';
  currentNet: number;
  targetNet: number;
  remainingNet: number;
  estimatedCurrentScore: number;
  estimatedTargetScore: number;
  estimatedScoreGap: number;
  suggestions: TargetGapSuggestion[];
}

const EXAM_COEFFICIENTS: Record<'TYT' | 'AYT' | 'LGS', Record<string, number>> = {
  TYT: {
    Matematik: 3.3,
    Türkçe: 3.3,
    Fen: 3.4,
    'Fen Bilimleri': 3.4,
    Sosyal: 3.4,
    'Sosyal Bilimler': 3.4,
  },
  AYT: {
    Matematik: 3.0,
    Fizik: 2.85,
    Kimya: 3.07,
    Biyoloji: 3.07,
    Edebiyat: 3.0,
    Tarih: 2.8,
    Coğrafya: 3.33,
  },
  LGS: {
    Matematik: 4.3,
    'Fen Bilimleri': 4.1,
    Türkçe: 4.3,
    'İnkılap Tarihi': 1.7,
    'İngilizce': 1.6,
    'Din Kültürü': 1.8,
  },
};

export function inferRoadmapExamType(targetExam: string, exams: TrialExamRecord[]): 'TYT' | 'AYT' | 'LGS' {
  const latest = exams[0]?.sinavTipi;
  if (latest === 'TYT' || latest === 'AYT' || latest === 'LGS') return latest;
  const upper = String(targetExam ?? '').toUpperCase();
  if (upper.includes('LGS')) return 'LGS';
  if (upper.includes('AYT') && !upper.includes('TYT')) return 'AYT';
  return 'TYT';
}

export function buildTargetScoreRoadmap(params: {
  targetExam: string;
  hedefNet: number | null;
  exams: TrialExamRecord[];
}): TargetScoreRoadmap | null {
  const targetNet = Number(params.hedefNet);
  if (!Number.isFinite(targetNet) || targetNet <= 0) return null;

  const examType = inferRoadmapExamType(params.targetExam, params.exams);
  const latest = params.exams.find((e) => !e.isBranchExam) ?? params.exams[0] ?? null;
  const currentNet = latest ? Number(latest.toplamNet) || 0 : 0;
  const remainingNet = Math.max(0, Number((targetNet - currentNet).toFixed(2)));
  const coeffs = EXAM_COEFFICIENTS[examType];

  const baseScore = examType === 'LGS' ? 195 : examType === 'AYT' ? 130 : 100;
  const maxScore = 500;
  const avgWeight = examType === 'LGS' ? 3.4 : examType === 'AYT' ? 3.0 : 3.33;

  const estimatedCurrentScore = Math.min(maxScore, Math.round(baseScore + currentNet * avgWeight));
  const estimatedTargetScore = Math.min(maxScore, Math.round(baseScore + targetNet * avgWeight));
  const estimatedScoreGap = Math.max(0, estimatedTargetScore - estimatedCurrentScore);

  const rankedEntries = Object.entries(coeffs)
    .filter(([k]) => k !== 'Fen' && k !== 'Sosyal')
    .sort(([, a], [, b]) => b - a)
    .slice(0, 3);

  const suggestions: TargetGapSuggestion[] = [];
  if (remainingNet > 0 && rankedEntries.length > 0) {
    let left = remainingNet;
    rankedEntries.forEach(([dersAdi, weight], idx) => {
      const share =
        idx === rankedEntries.length - 1
          ? left
          : Number((remainingNet / rankedEntries.length).toFixed(1));
      const gain = Math.max(0, Number(share.toFixed(1)));
      left = Math.max(0, Number((left - gain).toFixed(1)));
      suggestions.push({
        dersAdi,
        suggestedNetGain: gain,
        estimatedScoreGain: Number((gain * weight).toFixed(1)),
        weightFactor: weight,
      });
    });
  }

  return {
    examType,
    currentNet: Number(currentNet.toFixed(2)),
    targetNet: Number(targetNet.toFixed(2)),
    remainingNet,
    estimatedCurrentScore,
    estimatedTargetScore,
    estimatedScoreGap,
    suggestions,
  };
}

// ===========================================================================
// 3) Kişisel Yanlış Kitapçığı (Yazdırılabilir HTML/PDF)
// ===========================================================================

export interface MistakeBookletFilter {
  subject: string; // 'ALL' veya ders adı
  difficulty: 'ALL' | MistakeDifficulty;
  onlyDue: boolean;
  includeHints: boolean;
  includeAnswerKey: boolean;
}

export function filterMistakesForBooklet(
  cards: MistakeCard[],
  filter: MistakeBookletFilter,
  referenceDate: Date = new Date()
): MistakeCard[] {
  const refMs = referenceDate.getTime();
  return cards.filter((c) => {
    if (filter.subject !== 'ALL' && c.dersAdi !== filter.subject) return false;
    if (filter.difficulty !== 'ALL' && (c.zorlukSeviyesi ?? 'orta') !== filter.difficulty) {
      return false;
    }
    if (filter.onlyDue) {
      if (c.stage >= 3) return false;
      const dueMs = new Date(c.nextReviewDate).getTime();
      if (Number.isFinite(dueMs) && dueMs > refMs) return false;
    }
    return true;
  });
}

export function buildPrintableMistakeBookletHtml(params: {
  studentName: string;
  targetExam: string;
  cards: MistakeCard[];
  includeHints: boolean;
  includeAnswerKey: boolean;
  generatedDate?: Date;
}): string {
  const generated = params.generatedDate ?? new Date();
  const safeStudent = escapeHtml(params.studentName || 'Öğrenci');
  const safeExam = escapeHtml(params.targetExam || 'Sınav Hazırlık');
  const safeDate = escapeHtml(toYmdLocal(generated));

  const questionsHtml = params.cards
    .map((card, idx) => {
      const safeDers = escapeHtml(card.dersAdi);
      const safeKonu = escapeHtml(card.konu);
      const safeDiff = escapeHtml(card.zorlukSeviyesi ?? 'orta');
      const safeHint = card.ipucu ? escapeHtml(card.ipucu) : '';
      const safeNote = escapeHtml(card.notMetni || 'Kendi çözüm alanını kullan.');

      return `<article class="q-card">
        <header class="q-head">
          <span class="q-num">Soru ${idx + 1}</span>
          <span class="q-meta">${safeDers} · ${safeKonu} · Zorluk: ${safeDiff}</span>
        </header>
        <p class="q-prompt">${safeNote}</p>
        ${
          params.includeHints && safeHint
            ? `<p class="q-hint"><strong>İpucu:</strong> ${safeHint}</p>`
            : ''
        }
        <div class="workspace">Çözüm Alanı</div>
      </article>`;
    })
    .join('\n');

  const answerKeyHtml = params.includeAnswerKey
    ? `<section class="answer-key">
        <h2>Tekrar Özeti &amp; Hata Nedeni Anahtarı</h2>
        <ol>
          ${params.cards
            .map(
              (c) =>
                `<li><strong>${escapeHtml(c.dersAdi)} — ${escapeHtml(c.konu)}:</strong> ${escapeHtml(
                  c.hataNedeni
                )}${c.ipucu ? ` · Hatırlatma: ${escapeHtml(c.ipucu)}` : ''}</li>`
            )
            .join('\n')}
        </ol>
      </section>`
    : '';

  return `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8" />
<title>${safeStudent} - Kişisel Yanlış Kitapçığı</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; max-width: 820px; margin: 0 auto; padding: 28px; }
  .cover { border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 20px; }
  .cover h1 { margin: 0; font-size: 22px; }
  .cover p { margin: 4px 0 0; font-size: 12px; color: #475569; }
  .q-card { border: 1px solid #cbd5e1; border-radius: 10px; padding: 14px; margin-bottom: 16px; break-inside: avoid; }
  .q-head { display: flex; justify-content: space-between; gap: 12px; border-bottom: 1px dashed #cbd5e1; padding-bottom: 6px; margin-bottom: 8px; }
  .q-num { font-weight: 700; font-size: 13px; color: #0369a1; }
  .q-meta { font-size: 11px; color: #475569; }
  .q-prompt { font-size: 13px; line-height: 1.5; margin: 6px 0; white-space: pre-wrap; }
  .q-hint { font-size: 12px; color: #0f766e; background: #f0fdfa; border-left: 3px solid #14b8a6; padding: 6px 10px; margin: 8px 0; }
  .workspace { height: 110px; border: 1px dashed #94a3b8; border-radius: 8px; margin-top: 10px; padding: 8px; font-size: 11px; color: #94a3b8; }
  .answer-key { page-break-before: always; border-top: 2px solid #0f172a; padding-top: 16px; margin-top: 24px; }
  .answer-key h2 { font-size: 16px; margin-bottom: 10px; }
  .answer-key li { font-size: 12px; margin-bottom: 6px; line-height: 1.5; }
  @media print { body { padding: 10px; } }
</style>
</head>
<body>
  <div class="cover">
    <h1>${safeStudent} · Kişisel Yanlış Kitapçığı</h1>
    <p>Hedef: ${safeExam} · Soru Sayısı: ${params.cards.length} · Tarih: ${safeDate}</p>
  </div>
  ${questionsHtml || '<p>Seçilen filtrelere uygun yanlış kartı bulunamadı.</p>'}
  ${answerKeyHtml}
</body>
</html>`;
}

// ===========================================================================
// 4) 90 Günlük Çalışma Isı Haritası & Ortam Sesi / Saat Verimlilik İstatistikleri
// ===========================================================================

export interface HeatmapDayCell {
  dateKey: string;
  minutes: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface FocusHeatmap90Result {
  days: HeatmapDayCell[];
  totalMinutes90d: number;
  activeDays90d: number;
  longestStreakDays: number;
  currentStreakDays: number;
}

export function build90DayFocusHeatmap(
  sessions: FocusSession[],
  blocks: StudyBlock[] = [],
  referenceDate: Date = new Date()
): FocusHeatmap90Result {
  const minutesByDate = new Map<string, number>();

  for (const s of sessions) {
    const dt = new Date(s.baslangicZamani);
    if (Number.isNaN(dt.getTime())) continue;
    const key = toYmdLocal(dt);
    minutesByDate.set(key, (minutesByDate.get(key) ?? 0) + Math.max(0, Number(s.gerceklesenSure) || 0));
  }

  // Oturum kaydı yoksa tamamlanan bloklardan da kaba katkı ekle
  if (sessions.length === 0) {
    for (const b of blocks) {
      if (b.durum !== 'tamamlandi') continue;
      const dt = new Date(b.baslangicZamani);
      if (Number.isNaN(dt.getTime())) continue;
      const key = toYmdLocal(dt);
      minutesByDate.set(key, (minutesByDate.get(key) ?? 0) + Math.max(0, Number(b.sureDk) || 0));
    }
  }

  const days: HeatmapDayCell[] = [];
  const end = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  let totalMinutes90d = 0;
  let activeDays90d = 0;
  let longestStreakDays = 0;
  let runningStreak = 0;

  for (let i = 89; i >= 0; i -= 1) {
    const d = new Date(end);
    d.setDate(end.getDate() - i);
    const dateKey = toYmdLocal(d);
    const minutes = Math.round(minutesByDate.get(dateKey) ?? 0);
    const level: HeatmapDayCell['level'] =
      minutes === 0 ? 0 : minutes < 30 ? 1 : minutes < 75 ? 2 : minutes < 135 ? 3 : 4;
    days.push({ dateKey, minutes, level });
    totalMinutes90d += minutes;
    if (minutes > 0) {
      activeDays90d += 1;
      runningStreak += 1;
      if (runningStreak > longestStreakDays) longestStreakDays = runningStreak;
    } else {
      runningStreak = 0;
    }
  }

  let currentStreakDays = 0;
  for (let i = days.length - 1; i >= 0; i -= 1) {
    if (days[i].minutes > 0) currentStreakDays += 1;
    else if (i < days.length - 1) break;
  }

  return {
    days,
    totalMinutes90d,
    activeDays90d,
    longestStreakDays,
    currentStreakDays,
  };
}

export interface EfficiencyBucket {
  key: string;
  label: string;
  sessionsCount: number;
  totalMinutes: number;
  avgMinutes: number;
  completionRatePct: number;
}

export function summarizeFocusBySoundAndHour(
  sessions: FocusSession[],
  blocks: StudyBlock[] = []
): {
  bySound: EfficiencyBucket[];
  byPeriod: EfficiencyBucket[];
  bestSoundLabel: string | null;
  bestPeriodLabel: string | null;
} {
  const soundLabels: Record<string, string> = {
    sessiz: 'Sessiz',
    yagmur: 'Yağmur Sesi',
    beyaz_gurultu: 'Beyaz Gürültü',
    lofi: 'Lo-fi Müzik',
  };

  const blockSubjectById = new Map<number, string>();
  for (const b of blocks) {
    if (b.blockId && b.dersAdi?.trim()) {
      blockSubjectById.set(b.blockId, b.dersAdi.trim());
    }
  }

  const soundAcc = new Map<string, { count: number; total: number; targetSum: number }>();
  const periodAcc = new Map<string, { count: number; total: number; targetSum: number }>();

  const periodOf = (hour: number): { key: string; label: string } => {
    if (hour >= 5 && hour < 12) return { key: 'sabah', label: 'Sabah (05–12)' };
    if (hour >= 12 && hour < 17) return { key: 'ogle', label: 'Öğle (12–17)' };
    if (hour >= 17 && hour < 22) return { key: 'aksam', label: 'Akşam (17–22)' };
    return { key: 'gece', label: 'Gece (22–05)' };
  };

  for (const s of sessions) {
    const actual = Math.max(0, Number(s.gerceklesenSure) || 0);
    const target = Math.max(actual || 1, Number(s.hedefSureDk) || actual || 25);

    const bucketKey = s.dersAdi?.trim() || blockSubjectById.get(s.blockId) || 'Genel';
    const sa = soundAcc.get(bucketKey) ?? { count: 0, total: 0, targetSum: 0 };
    sa.count += 1;
    sa.total += actual;
    sa.targetSum += target;
    soundAcc.set(bucketKey, sa);

    const dt = new Date(s.baslangicZamani);
    if (!Number.isNaN(dt.getTime())) {
      const p = periodOf(dt.getHours());
      const pa = periodAcc.get(p.key) ?? { count: 0, total: 0, targetSum: 0 };
      pa.count += 1;
      pa.total += actual;
      pa.targetSum += target;
      periodAcc.set(p.key, pa);
    }
  }

  const toBuckets = (
    map: Map<string, { count: number; total: number; targetSum: number }>,
    labelMap: Record<string, string>
  ): EfficiencyBucket[] =>
    Array.from(map.entries())
      .map(([key, val]) => ({
        key,
        label: labelMap[key] ?? key,
        sessionsCount: val.count,
        totalMinutes: Math.round(val.total),
        avgMinutes: val.count > 0 ? Math.round(val.total / val.count) : 0,
        completionRatePct:
          val.targetSum > 0 ? Math.min(100, Math.round((val.total / val.targetSum) * 100)) : 0,
      }))
      .sort((a, b) => b.totalMinutes - a.totalMinutes);

  const bySound = toBuckets(soundAcc, soundLabels);
  const byPeriod = toBuckets(periodAcc, {
    sabah: 'Sabah (05–12)',
    ogle: 'Öğle (12–17)',
    aksam: 'Akşam (17–22)',
    gece: 'Gece (22–05)',
  });

  return {
    bySound,
    byPeriod,
    bestSoundLabel: bySound[0]?.label ?? null,
    bestPeriodLabel: byPeriod[0]?.label ?? null,
  };
}

// ===========================================================================
// 5) Öğretmen Ödev/Blok Tarihi ↔ Zümre Sınav Çakışma Dedektörü
// ===========================================================================

export interface DateClashMatch {
  item: CrossSubjectExamItem;
  dayDiff: number;
  kind: 'same_day' | 'previous_day' | 'same_week';
}

export function detectAssignmentDateClash(
  targetDateYmd: string,
  exams: CrossSubjectExamItem[]
): DateClashMatch[] {
  const target = new Date(`${targetDateYmd}T12:00:00`);
  if (Number.isNaN(target.getTime())) return [];

  const matches: DateClashMatch[] = [];
  for (const item of exams) {
    const dt = new Date(`${item.tarih}T12:00:00`);
    if (Number.isNaN(dt.getTime())) continue;
    const diffDays = Math.round((dt.getTime() - target.getTime()) / (24 * 60 * 60 * 1000));
    if (diffDays === 0) {
      matches.push({ item, dayDiff: 0, kind: 'same_day' });
    } else if (diffDays === 1) {
      matches.push({ item, dayDiff: 1, kind: 'previous_day' });
    } else if (Math.abs(diffDays) <= 3) {
      matches.push({ item, dayDiff: diffDays, kind: 'same_week' });
    }
  }

  return matches.sort((a, b) => Math.abs(a.dayDiff) - Math.abs(b.dayDiff));
}

// ===========================================================================
// 6) CSV Öğrenci Listesinden Toplu Davet CSV & Mesaj Üretici
// ===========================================================================

export function buildClassInviteBatchCsv(params: {
  grupAdi: string;
  davetKodu: string;
  roster: Array<{ adSoyad: string; email?: string }>;
}): string {
  const rows = params.roster.map((r) => {
    const message = `Merhaba ${r.adSoyad}, ${params.grupAdi} sınıfımıza katılmak için TimeCoach AI davet kodun: ${params.davetKodu}`;
    return [params.grupAdi, r.adSoyad, r.email ?? '', params.davetKodu, message];
  });
  return buildCsvDocument(['Sınıf', 'Öğrenci', 'E-posta', 'Davet Kodu', 'Davet Mesajı'], rows);
}

export function buildClassInviteMessageText(params: {
  grupAdi: string;
  davetKodu: string;
  count: number;
}): string {
  return `${params.grupAdi} sınıfına (${params.count} öğrenci) katılım için davet kodu: ${params.davetKodu}\nUygulamada "Sınıflar / Gruplar → Kodla Katıl" bölümüne bu kodu girerek katılabilirsiniz.`;
}

// ===========================================================================
// 7) Takım Hedefi & Ortak Odak Maratonu (Rekabetsiz)
// ===========================================================================

export interface TeamFocusMarathonSummary {
  goalHours: number;
  goalMinutes: number;
  completedMinutes: number;
  completedHours: number;
  remainingHours: number;
  progressPct: number;
  milestoneBadges: Array<{ id: string; label: string; achieved: boolean }>;
}

export function mergeTeamGoalMap(
  base: Record<string, number> | null | undefined,
  incoming: Record<string, number> | null | undefined,
  patch?: { scopeKey: string; goalHours: number }
): Record<string, number> {
  const next: Record<string, number> = {};
  for (const source of [base, incoming]) {
    if (!source || typeof source !== 'object' || Array.isArray(source)) continue;
    for (const [k, v] of Object.entries(source)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) {
        next[k] = Math.max(5, Math.min(500, Math.round(v)));
      }
    }
  }
  if (patch) {
    next[patch.scopeKey] = Math.max(5, Math.min(500, Math.round(Number(patch.goalHours) || 50)));
  }
  return next;
}

export function computeTeamFocusMarathon(params: {
  goalHours: number;
  completedMinutes: number;
}): TeamFocusMarathonSummary {
  const goalHours = Math.max(5, Math.min(500, Math.round(Number(params.goalHours) || 50)));
  const goalMinutes = goalHours * 60;
  const completedMinutes = Math.max(0, Math.round(Number(params.completedMinutes) || 0));
  const completedHours = Number((completedMinutes / 60).toFixed(1));
  const remainingHours = Math.max(0, Number(((goalMinutes - completedMinutes) / 60).toFixed(1)));
  const progressPct = Math.min(100, Math.round((completedMinutes / goalMinutes) * 100));

  return {
    goalHours,
    goalMinutes,
    completedMinutes,
    completedHours,
    remainingHours,
    progressPct,
    milestoneBadges: [
      { id: 'start', label: 'İlk Kıvılcım (%25)', achieved: progressPct >= 25 },
      { id: 'half', label: 'Yarı Yol (%50)', achieved: progressPct >= 50 },
      { id: 'strong', label: 'Güçlü Ritim (%75)', achieved: progressPct >= 75 },
      { id: 'finish', label: 'Takım Hedefi Tamam (%100)', achieved: progressPct >= 100 },
    ],
  };
}

// ===========================================================================
// 8) JSON Yedekten Geri Yükleme Doğrulayıcı & Temizleyici
// ===========================================================================

export interface SanitizedStudyBlockImport {
  dersAdi: string;
  konuNotu: string | null;
  baslangicZamani: string;
  sureDk: number;
  molaDk: number;
  durum: 'bekliyor' | 'tamamlandi' | 'atlandi' | 'kurtarildi';
}

export interface SanitizedProfilePreferencesImport {
  gunlukHedefDk?: number;
  tercihEdilenSaatler?: string;
  odakSuresiDk?: number;
  molaSuresiDk?: number;
  hedefSinav?: string;
  sinifDuzeyi?: string;
}

export interface ValidatedBackupImport {
  ok: true;
  preferences: SanitizedProfilePreferencesImport;
  studyBlocks: SanitizedStudyBlockImport[];
  powerSuiteScopes: Record<string, unknown>;
  droppedFieldsCount: number;
  summaryText: string;
}

export interface RejectedBackupImport {
  ok: false;
  error: string;
}

const ALLOWED_BLOCK_STATUSES = new Set(['bekliyor', 'tamamlandi', 'atlandi', 'kurtarildi']);
export const ALLOWED_IMPORT_SCOPES = new Set([
  'flashcards',
  'books',
  'notes',
  'video_resources',
  'optical_history',
  'lap_history',
  'home_plan',
  'team_goals',
  'school_grades',
  'reading_history',
  'concept_maps',
  'buddy_commitments',
  'weekend_rhythm',
  'confidence_polls',
  'preference_list',
  'habit_chains',
  'exam_prep_checklist',
  'term_reflections',
  'assignment_rubrics',
  'exam_pacing_plans',
  'custom_tags',
  'teacher_meetings',
  'class_pulse_polls',
  'homework_templates',
  'ui_density',
  'weekly_digest_prefs',
]);

export function validateBackupImportPayload(
  raw: unknown
): ValidatedBackupImport | RejectedBackupImport {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Geçersiz yedek dosyası biçimi. Bir JSON nesnesi bekleniyor.' };
  }

  let serializedLen = 0;
  try {
    serializedLen = JSON.stringify(raw).length;
  } catch {
    return { ok: false, error: 'Yedek dosyası okunamadı.' };
  }
  if (serializedLen > 2_000_000) {
    return { ok: false, error: 'Yedek dosyası çok büyük (en fazla 2 MB).' };
  }

  const record = raw as Record<string, unknown>;
  let droppedFieldsCount = 0;

  // Ayrıcalıklı / güvenlik alanlarını asla geri yükleme
  for (const forbidden of ['rol', 'role', 'id', 'uid', 'email', 'apiConnections', 'apiKeys', 'password', 'token']) {
    if (forbidden in record) droppedFieldsCount += 1;
  }

  const preferences: SanitizedProfilePreferencesImport = {};
  const rawProfile =
    (record.profil && typeof record.profil === 'object' ? record.profil : null) ??
    (record.profile && typeof record.profile === 'object' ? record.profile : null);

  if (rawProfile && !Array.isArray(rawProfile)) {
    const p = rawProfile as Record<string, unknown>;
    if (typeof p.gunlukHedefDk === 'number' && Number.isFinite(p.gunlukHedefDk)) {
      preferences.gunlukHedefDk = Math.min(720, Math.max(30, Math.round(p.gunlukHedefDk)));
    }
    if (typeof p.odakSuresiDk === 'number' && Number.isFinite(p.odakSuresiDk)) {
      preferences.odakSuresiDk = Math.min(120, Math.max(15, Math.round(p.odakSuresiDk)));
    }
    if (typeof p.molaSuresiDk === 'number' && Number.isFinite(p.molaSuresiDk)) {
      preferences.molaSuresiDk = Math.min(45, Math.max(5, Math.round(p.molaSuresiDk)));
    }
    if (typeof p.tercihEdilenSaatler === 'string') {
      preferences.tercihEdilenSaatler = p.tercihEdilenSaatler.trim().slice(0, 64);
    }
    if (typeof p.hedefSinav === 'string' && p.hedefSinav.trim().length > 0) {
      preferences.hedefSinav = p.hedefSinav.trim().slice(0, 60);
    }
    if (typeof p.sinifDuzeyi === 'string' && p.sinifDuzeyi.trim().length > 0) {
      preferences.sinifDuzeyi = p.sinifDuzeyi.trim().slice(0, 40);
    }
    for (const forbidden of ['rol', 'role', 'id', 'uid', 'email']) {
      if (forbidden in p) droppedFieldsCount += 1;
    }
  }

  const rawBlocks = Array.isArray(record.calismaBloklari)
    ? record.calismaBloklari
    : Array.isArray(record.blocks)
      ? record.blocks
      : [];

  const studyBlocks: SanitizedStudyBlockImport[] = [];
  for (const item of rawBlocks.slice(0, 200)) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const b = item as Record<string, unknown>;
    const dersAdi = typeof b.dersAdi === 'string' ? b.dersAdi.trim().slice(0, 80) : '';
    const startRaw = typeof b.baslangicZamani === 'string' ? b.baslangicZamani : '';
    const startDate = new Date(startRaw);
    if (!dersAdi || Number.isNaN(startDate.getTime())) continue;
    const sureDk = Math.min(180, Math.max(10, Math.round(Number(b.sureDk) || 40)));
    const molaDk = Math.min(45, Math.max(5, Math.round(Number(b.molaDk) || 10)));
    const durumRaw =
      typeof b.durum === 'string' && b.durum === 'kacirildi'
        ? 'atlandi'
        : typeof b.durum === 'string'
          ? b.durum
          : 'bekliyor';
    const durum = ALLOWED_BLOCK_STATUSES.has(durumRaw)
      ? (durumRaw as SanitizedStudyBlockImport['durum'])
      : 'bekliyor';
    const konuNotu =
      typeof b.konuNotu === 'string' && b.konuNotu.trim()
        ? b.konuNotu.trim().slice(0, 200)
        : null;
    studyBlocks.push({
      dersAdi,
      konuNotu,
      baslangicZamani: startDate.toISOString(),
      sureDk,
      molaDk,
      durum,
    });
  }

  const powerSuiteScopes: Record<string, unknown> = {};
  if (record.powerSuite && typeof record.powerSuite === 'object' && !Array.isArray(record.powerSuite)) {
    for (const [scope, data] of Object.entries(record.powerSuite as Record<string, unknown>)) {
      if (!ALLOWED_IMPORT_SCOPES.has(scope)) {
        droppedFieldsCount += 1;
        continue;
      }
      try {
        if (JSON.stringify(data).length <= 400_000) {
          powerSuiteScopes[scope] = data;
        }
      } catch {
        droppedFieldsCount += 1;
      }
    }
  }

  const prefCount = Object.keys(preferences).length;
  const scopeCount = Object.keys(powerSuiteScopes).length;
  if (prefCount === 0 && studyBlocks.length === 0 && scopeCount === 0) {
    return {
      ok: false,
      error: 'Yedek dosyasında geri yüklenebilir profil tercihi, çalışma bloğu veya araç verisi bulunamadı.',
    };
  }

  return {
    ok: true,
    preferences,
    studyBlocks,
    powerSuiteScopes,
    droppedFieldsCount,
    summaryText: `${prefCount} tercih, ${studyBlocks.length} çalışma bloğu${
      scopeCount > 0 ? `, ${scopeCount} araç alanı` : ''
    } geri yüklemeye hazır.`,
  };
}
