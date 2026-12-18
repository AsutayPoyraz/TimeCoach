// src/utils/focusCoachingSuite3.ts
// TimeCoach AI — 9 yeni amaca uygun özelliğin saf (pure) iş mantığı ve yerel depolama yardımcıları:
// 1) Sakin "Tek Görev / Sadece Bugün" Modu (Zen Today)
// 2) Konu "Unutma / Soğuma" Risk Radarı
// 3) Ekran Dışı Sesli Tekrar Oynatıcısı (Yolculuk Modu) veri hazırlayıcısı
// 4) Çözüm Sırası Stratejisi Kıyaslayıcısı
// 5) Odak Öncesi 20 Saniyelik Hazırlık Ritüeli & Etki Analizi
// 6) Son 7 Gün Sınav Sabahı Biyoritim Uyum Planı
// 7) Karşılıklı "Ev Huzuru" Sınırları & Veli Haftalık Ayna Kontrolü
// 8) Gerçek Ödev Süresi Geri Bildirimi & Zümre Sınav Çakışma Radarı
// 9) Gelişmiş Okuma Desteği ayarları (Disleksi Dostu, Satır Vurgusu/Geniş Aralık, Renk Körü Güvenli Palet)

import type {
  CurriculumTopicStatus,
  FocusSession,
  MistakeCard,
  StudyBlock,
  TrialExamRecord,
} from '../types/timecoach.ts';
import { getCurriculumCatalogForProfile, toYmdLocal } from './academicFeatures.ts';
import { getMondayBasedDayIndex } from './planner.ts';

function readJsonSafe<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJsonSafe<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // depolama kapalıysa sessizce geç
  }
}

function normalizeTr(value: string): string {
  return String(value ?? '').trim().toLocaleLowerCase('tr-TR');
}

// ===========================================================================
// 1) Sakin "Tek Görev / Sadece Bugün" Modu (Zen Today)
// ===========================================================================

export interface ZenTodaySnapshot {
  todayDateKey: string;
  activeBlock: StudyBlock | null;
  nextBreakMinutes: number;
  remainingTodayCount: number;
  completedTodayCount: number;
  todayFocusedMinutes: number;
  microGoalText: string;
}

export function buildZenTodaySnapshot(params: {
  blocks: StudyBlock[];
  sessions: FocusSession[];
  referenceDate?: Date;
}): ZenTodaySnapshot {
  const ref = params.referenceDate ?? new Date();
  const todayKey = toYmdLocal(ref);

  const todayBlocks = params.blocks
    .filter((b) => toYmdLocal(new Date(b.baslangicZamani)) === todayKey)
    .sort(
      (a, b) => new Date(a.baslangicZamani).getTime() - new Date(b.baslangicZamani).getTime()
    );

  const pendingToday = todayBlocks.filter(
    (b) => b.durum === 'bekliyor' || b.durum === 'kurtarildi'
  );
  const completedTodayCount = todayBlocks.filter((b) => b.durum === 'tamamlandi').length;

  const activeBlock = pendingToday[0] ?? null;
  const nextBreakMinutes = activeBlock ? Math.max(5, Math.min(20, activeBlock.molaDk || 10)) : 0;

  const todayFocusedMinutes = params.sessions
    .filter((s) => toYmdLocal(new Date(s.baslangicZamani)) === todayKey)
    .reduce((sum, s) => sum + Math.max(0, Number(s.gerceklesenSure) || 0), 0);

  const microGoalText = activeBlock
    ? `İlk 2 dakikayı yalnızca ${activeBlock.dersAdi}${
        activeBlock.konuNotu ? ` (${activeBlock.konuNotu.replace(/^\[Yumuşak Mod\]\s*/i, '').slice(0, 48)})` : ''
      } notunu açmaya ayır.`
    : todayBlocks.length > 0
      ? 'Bugünkü planlanan tüm bloklar tamamlandı. Zihnini dinlendir.'
      : 'Bugün için bekleyen blok yok. İstersen tek bir 20 dakikalık hafif tekrar başlat.';

  return {
    todayDateKey: todayKey,
    activeBlock,
    nextBreakMinutes,
    remainingTodayCount: pendingToday.length,
    completedTodayCount,
    todayFocusedMinutes,
    microGoalText,
  };
}

// ===========================================================================
// 2) Konu "Unutma / Soğuma" Risk Radarı
// ===========================================================================

export type TopicCoolingLevel = 'fresh' | 'cooling' | 'stale';

export interface TopicCoolingItem {
  topicId: string;
  dersAdi: string;
  konu: string;
  daysSinceLastTouch: number;
  lastTouchDate: string; // YYYY-MM-DD
  coolingLevel: TopicCoolingLevel;
  coolingLabel: string;
  suggestedDurationMin: number;
}

const TOPIC_TOUCH_STORAGE_PREFIX = 'timecoach_topic_touch_v1_';

export function readTopicTouchMap(userUid: string): Record<string, string> {
  return readJsonSafe<Record<string, string>>(`${TOPIC_TOUCH_STORAGE_PREFIX}${userUid}`, {});
}

export function markTopicTouchedToday(userUid: string, topicId: string, now: Date = new Date()): void {
  if (!userUid || !topicId) return;
  const map = readTopicTouchMap(userUid);
  map[topicId] = toYmdLocal(now);
  writeJsonSafe(`${TOPIC_TOUCH_STORAGE_PREFIX}${userUid}`, map);
}

export function buildTopicCoolingRadar(params: {
  curriculumStatus: Record<string, CurriculumTopicStatus>;
  sessions: FocusSession[];
  mistakeCards: MistakeCard[];
  topicTouchDates?: Record<string, string>;
  sinifDuzeyi?: string;
  hedefSinav?: string;
  referenceDate?: Date;
}): TopicCoolingItem[] {
  const ref = params.referenceDate ?? new Date();
  const refMid = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate()).getTime();
  const catalog = getCurriculumCatalogForProfile(params.sinifDuzeyi, params.hedefSinav);
  const touchMap = params.topicTouchDates ?? {};

  const latestSessionBySubject = new Map<string, number>();
  for (const s of params.sessions) {
    const rawIso = s.bitisZamani || s.baslangicZamani;
    if (!rawIso) continue;
    const ms = new Date(rawIso).getTime();
    if (!Number.isFinite(ms)) continue;
    const key = normalizeTr(s.dersAdi ?? '');
    if (ms > (latestSessionBySubject.get(key) ?? 0)) {
      latestSessionBySubject.set(key, ms);
    }
  }

  const latestMistakeByTopic = new Map<string, number>();
  for (const m of params.mistakeCards) {
    const ms = new Date(m.lastReviewedAt || m.createdAt).getTime();
    if (!Number.isFinite(ms)) continue;
    if (m.curriculumTopicId) {
      if (ms > (latestMistakeByTopic.get(m.curriculumTopicId) ?? 0)) {
        latestMistakeByTopic.set(m.curriculumTopicId, ms);
      }
    }
    const subjTopicKey = `${normalizeTr(m.dersAdi)}::${normalizeTr(m.konu)}`;
    if (ms > (latestMistakeByTopic.get(subjTopicKey) ?? 0)) {
      latestMistakeByTopic.set(subjTopicKey, ms);
    }
  }

  const items: TopicCoolingItem[] = [];
  for (const topic of catalog.topics) {
    const status = params.curriculumStatus[topic.id];
    if (status !== 'tamamlandi' && status !== 'tekrar_gerekli') continue;

    const explicitYmd = touchMap[topic.id];
    const explicitMs = explicitYmd ? new Date(`${explicitYmd}T12:00:00`).getTime() : 0;
    const mistakeMs = Math.max(
      latestMistakeByTopic.get(topic.id) ?? 0,
      latestMistakeByTopic.get(`${normalizeTr(topic.dersAdi)}::${normalizeTr(topic.konu)}`) ?? 0
    );
    const subjMs = latestSessionBySubject.get(normalizeTr(topic.dersAdi)) ?? 0;

    // Eğer hiç tarih yoksa ve konu 'tamamlandi' ise 16 gün önce, 'tekrar_gerekli' ise 21 gün önce varsay
    const bestMs = Math.max(explicitMs, mistakeMs, explicitMs === 0 && mistakeMs === 0 ? subjMs : 0);
    const fallbackDays = status === 'tekrar_gerekli' ? 21 : 16;
    const daysSinceLastTouch =
      bestMs > 0
        ? Math.max(0, Math.floor((refMid - new Date(bestMs).setHours(0, 0, 0, 0)) / 86_400_000))
        : fallbackDays;

    const adjustedDays = status === 'tekrar_gerekli' ? Math.max(daysSinceLastTouch, 14) : daysSinceLastTouch;

    let coolingLevel: TopicCoolingLevel = 'fresh';
    let coolingLabel = 'Taze';
    if (adjustedDays >= 14) {
      coolingLevel = 'stale';
      coolingLabel = 'Tekrar Zamanı';
    } else if (adjustedDays >= 7) {
      coolingLevel = 'cooling';
      coolingLabel = 'Soğuyor';
    }

    const lastDate =
      bestMs > 0 ? toYmdLocal(new Date(bestMs)) : toYmdLocal(new Date(refMid - fallbackDays * 86_400_000));

    items.push({
      topicId: topic.id,
      dersAdi: topic.dersAdi,
      konu: topic.konu,
      daysSinceLastTouch: adjustedDays,
      lastTouchDate: lastDate,
      coolingLevel,
      coolingLabel,
      suggestedDurationMin: coolingLevel === 'stale' ? 20 : 15,
    });
  }

  return items.sort((a, b) => b.daysSinceLastTouch - a.daysSinceLastTouch);
}

// ===========================================================================
// 3) Ekran Dışı Sesli Tekrar Oynatıcısı (Yolculuk Modu)
// ===========================================================================

export interface AudioReviewItem {
  id: string;
  dersAdi: string;
  prompt: string;
  answer: string;
  sourceLabel: string;
}

export function buildAudioReviewQueue(params: {
  mistakeCards: MistakeCard[];
  subjectFilter?: string;
}): AudioReviewItem[] {
  const filterNorm = params.subjectFilter ? normalizeTr(params.subjectFilter) : '';
  const filtered = params.mistakeCards.filter((c) => {
    if (!filterNorm || filterNorm === 'tümü') return true;
    return normalizeTr(c.dersAdi) === filterNorm;
  });

  return filtered.map((c) => ({
    id: c.id,
    dersAdi: c.dersAdi,
    prompt: `${c.dersAdi} dersi, ${c.konu} konusu. Bu soruda hangi noktaya dikkat etmelisin?`,
    answer: [c.ipucu?.trim(), c.notMetni?.trim()]
      .filter(Boolean)
      .join(' ')
      .trim() || 'Temel formülü ve soru kökünü yeniden kontrol et.',
    sourceLabel: 'Yanlış Kutusu',
  }));
}

// ===========================================================================
// 4) Çözüm Sırası Stratejisi Kıyaslayıcısı
// ===========================================================================

export const SOLUTION_ORDER_PRESETS: Array<{ id: string; label: string; order: string[] }> = [
  {
    id: 'tr-sos-mat-fen',
    label: 'Türkçe → Sosyal → Mat → Fen',
    order: ['Türkçe', 'Sosyal', 'Matematik', 'Fen'],
  },
  {
    id: 'mat-tr-fen-sos',
    label: 'Mat → Türkçe → Fen → Sosyal',
    order: ['Matematik', 'Türkçe', 'Fen', 'Sosyal'],
  },
  {
    id: 'tr-mat-fen-sos',
    label: 'Türkçe → Mat → Fen → Sosyal',
    order: ['Türkçe', 'Matematik', 'Fen', 'Sosyal'],
  },
  {
    id: 'fen-mat-tr-sos',
    label: 'Fen → Mat → Türkçe → Sosyal',
    order: ['Fen', 'Matematik', 'Türkçe', 'Sosyal'],
  },
];

export interface SolutionOrderStat {
  orderKey: string;
  orderLabel: string;
  examCount: number;
  avgNet: number;
  bestNet: number;
  isBest: boolean;
}

export function formatSolutionOrder(order: string[] | undefined | null): string {
  if (!order || order.length === 0) return '';
  return order.map((s) => s.trim()).filter(Boolean).join(' → ');
}

export function analyzeSolutionOrderStrategies(exams: TrialExamRecord[]): SolutionOrderStat[] {
  const buckets = new Map<string, { label: string; nets: number[] }>();
  for (const ex of exams) {
    if (!ex.cozumSirasi || ex.cozumSirasi.length < 2) continue;
    const clean = ex.cozumSirasi.map((s) => s.trim()).filter(Boolean);
    if (clean.length < 2) continue;
    const label = formatSolutionOrder(clean);
    const key = normalizeTr(label);
    const existing = buckets.get(key) ?? { label, nets: [] };
    existing.nets.push(Number(ex.toplamNet) || 0);
    buckets.set(key, existing);
  }

  const stats: SolutionOrderStat[] = Array.from(buckets.entries()).map(([orderKey, data]) => {
    const avgNet = Number(
      (data.nets.reduce((sum, n) => sum + n, 0) / data.nets.length).toFixed(2)
    );
    const bestNet = Number(Math.max(...data.nets).toFixed(2));
    return {
      orderKey,
      orderLabel: data.label,
      examCount: data.nets.length,
      avgNet,
      bestNet,
      isBest: false,
    };
  });

  stats.sort((a, b) => b.avgNet - a.avgNet);
  if (stats.length > 0 && stats.length >= 1) {
    stats[0].isBest = true;
  }
  return stats;
}

// ===========================================================================
// 5) Odak Öncesi 20 Saniyelik Hazırlık Ritüeli & Etki Analizi
// ===========================================================================

export interface FocusRitualItem {
  id: string;
  label: string;
  shortHint: string;
}

export const FOCUS_PREP_RITUAL_ITEMS: FocusRitualItem[] = [
  {
    id: 'phone_away',
    label: 'Telefon sessizde ve görüş alanım dışında',
    shortHint: 'En büyük dikkat bölünmesini başlangıçta keser',
  },
  {
    id: 'water_ready',
    label: 'Su bardağım hazır',
    shortHint: 'Oturum ortasında kalkma ihtiyacını azaltır',
  },
  {
    id: 'single_desk',
    label: 'Masada yalnızca bu dersin kaynağı var',
    shortHint: 'Görsel dağınıklığı ve konu atlamasını önler',
  },
  {
    id: 'two_breaths',
    label: '2 derin nefes aldım, hazırım',
    shortHint: 'Zihni dinlenme modundan odak moduna geçirir',
  },
];

export interface FocusRitualLogEntry {
  dateIso: string;
  completedAll: boolean;
  checkedCount: number;
  distractionCount?: number;
  completedFocus?: boolean;
}

export interface FocusRitualImpactSummary {
  totalLogged: number;
  withFullRitualCount: number;
  avgDistractionsWithRitual: number | null;
  avgDistractionsWithoutRitual: number | null;
  message: string;
}

const FOCUS_RITUAL_KEY_PREFIX = 'timecoach_focus_ritual_log_v1_';

export function readFocusRitualLog(userUid: string): FocusRitualLogEntry[] {
  return readJsonSafe<FocusRitualLogEntry[]>(`${FOCUS_RITUAL_KEY_PREFIX}${userUid}`, []);
}

export function appendFocusRitualLog(
  userUid: string,
  entry: FocusRitualLogEntry
): FocusRitualLogEntry[] {
  const existing = readFocusRitualLog(userUid);
  const next = [entry, ...existing].slice(0, 60);
  writeJsonSafe(`${FOCUS_RITUAL_KEY_PREFIX}${userUid}`, next);
  return next;
}

export function computeRitualImpactStats(logs: FocusRitualLogEntry[]): FocusRitualImpactSummary {
  const withRitual = logs.filter((l) => l.completedAll && typeof l.distractionCount === 'number');
  const withoutRitual = logs.filter((l) => !l.completedAll && typeof l.distractionCount === 'number');

  const avgWith =
    withRitual.length > 0
      ? Number(
          (
            withRitual.reduce((sum, l) => sum + (l.distractionCount ?? 0), 0) / withRitual.length
          ).toFixed(1)
        )
      : null;
  const avgWithout =
    withoutRitual.length > 0
      ? Number(
          (
            withoutRitual.reduce((sum, l) => sum + (l.distractionCount ?? 0), 0) /
            withoutRitual.length
          ).toFixed(1)
        )
      : null;

  let message =
    'Kısa hazırlık ritüelini tamamladıkça dikkatin üzerindeki etkisi burada görünecek.';
  if (avgWith !== null && avgWithout !== null) {
    if (avgWith < avgWithout) {
      message = `Ritüel yaptığın oturumlarda ortalama ${avgWith} dikkat bölünmesi yaşandı (yapmadıklarında ${avgWithout}).`;
    } else {
      message = `Ritüelli ${withRitual.length} oturumda ortalama ${avgWith} dikkat uyarısı kaydedildi.`;
    }
  } else if (withRitual.length > 0) {
    message = `Ritüelli ${withRitual.length} oturumda ortalama ${avgWith} dikkat uyarısı kaydedildi.`;
  }

  return {
    totalLogged: logs.length,
    withFullRitualCount: logs.filter((l) => l.completedAll).length,
    avgDistractionsWithRitual: avgWith,
    avgDistractionsWithoutRitual: avgWithout,
    message,
  };
}

// ===========================================================================
// 6) Son 7 Gün Sınav Sabahı Biyoritim Uyum Planı
// ===========================================================================

export interface ExamBioDayStep {
  dayOffset: number; // -7 .. -1 (0 = Sınav günü)
  label: string;
  wakeTime: string;
  sleepTime: string;
  firstStudyTime: string;
  tip: string;
}

function formatMinutesHHMM(totalMin: number): string {
  const normalized = ((Math.round(totalMin) % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function buildExamMorningBioPlan(params: {
  targetExam: string;
  currentWakeTime: string; // "HH:MM"
  examStartTime?: string; // "HH:MM"
}): {
  examStartTime: string;
  targetWakeTime: string;
  steps: ExamBioDayStep[];
} {
  const upperExam = (params.targetExam || '').toUpperCase();
  const examStart = params.examStartTime ?? (upperExam.includes('LGS') ? '09:30' : '10:15');
  const [exH, exM] = examStart.split(':').map((n) => Number(n) || 0);
  const examStartMin = exH * 60 + exM;
  // Sınavdan 2 saat 15 dk önce uyanmak ideal zihinsel açıklık penceresidir
  const targetWakeMin = examStartMin - 135;

  const [curH, curM] = (params.currentWakeTime || '09:30').split(':').map((n) => Number(n) || 0);
  const currentWakeMin = curH * 60 + curM;

  const steps: ExamBioDayStep[] = [];
  for (let i = 0; i < 7; i += 1) {
    const progress = (i + 1) / 7;
    const wakeMin = Math.round((currentWakeMin + (targetWakeMin - currentWakeMin) * progress) / 15) * 15;
    // Hedef 8 saat uyku
    const sleepMin = wakeMin - 8 * 60;
    const firstStudyMin = wakeMin + 90;
    const daysLeft = 7 - i;

    const tip =
      daysLeft === 1
        ? 'Akşam ekranı erken kapat, ağır konu yerine kısa rahatlama rutini uygula.'
        : daysLeft <= 3
          ? `Tam ${examStart} saatinde hafif bir branş denemesiyle zihnini sınav ritmine kilitle.`
          : 'Uyanınca gün ışığı al ve ilk 20 dakika telefon bildirimlerini kapalı tut.';

    steps.push({
      dayOffset: -daysLeft,
      label: daysLeft === 1 ? 'Sınavdan 1 Gün Önce' : `${daysLeft} Gün Kala`,
      wakeTime: formatMinutesHHMM(wakeMin),
      sleepTime: formatMinutesHHMM(sleepMin),
      firstStudyTime: formatMinutesHHMM(firstStudyMin),
      tip,
    });
  }

  return {
    examStartTime: examStart,
    targetWakeTime: formatMinutesHHMM(targetWakeMin),
    steps,
  };
}

// ===========================================================================
// 7) Karşılıklı "Ev Huzuru" Sınırları & Veli Haftalık Ayna Kontrolü
// ===========================================================================

export interface HomePeacePreset {
  id: string;
  label: string;
  detail: string;
}

export const HOME_PEACE_BOUNDARY_PRESETS: HomePeacePreset[] = [
  {
    id: 'no_late_questions',
    label: '21:00 sonrası ders/net sorusu yok',
    detail: 'Akşam saatleri dinlenme ve güvenli aile zamanı olarak korunur.',
  },
  {
    id: 'one_gentle_nudge',
    label: 'Günde en fazla 1 nazik hatırlatma',
    detail: 'Tekrarlı hatırlatmalar yerine ortak plan saatine güvenilir.',
  },
  {
    id: 'mealtime_peace',
    label: 'Yemek masasında sınav konuşulmaz',
    detail: 'Sofrada yalnızca günlük sohbet ve merak paylaşılır.',
  },
  {
    id: 'effort_first',
    label: 'Sonuçtan önce çaba ve düzen konuşulur',
    detail: 'Deneme netinden önce haftalık oturum sürekliliği takdir edilir.',
  },
];

const HOME_PEACE_KEY_PREFIX = 'timecoach_home_peace_boundaries_v1_';
const PARENT_MIRROR_KEY_PREFIX = 'timecoach_parent_mirror_v1_';

export interface HomePeaceBoundaryState {
  selectedIds: string[];
  customRule: string;
  updatedAt: string;
}

export function readHomePeaceBoundaries(studentKey: string): HomePeaceBoundaryState {
  return readJsonSafe<HomePeaceBoundaryState>(`${HOME_PEACE_KEY_PREFIX}${studentKey}`, {
    selectedIds: ['no_late_questions', 'effort_first'],
    customRule: '',
    updatedAt: '',
  });
}

export function saveHomePeaceBoundaries(
  studentKey: string,
  state: Omit<HomePeaceBoundaryState, 'updatedAt'>
): HomePeaceBoundaryState {
  const next: HomePeaceBoundaryState = {
    selectedIds: state.selectedIds,
    customRule: state.customRule.trim().slice(0, 140),
    updatedAt: new Date().toISOString(),
  };
  writeJsonSafe(`${HOME_PEACE_KEY_PREFIX}${studentKey}`, next);
  return next;
}

export interface ParentWeeklyMirrorEntry {
  weekKey: string;
  curiosityScore: 1 | 2 | 3; // 1: Gergindi, 2: Dengeli, 3: Destekleyici
  nudgeBalance: 'low' | 'balanced' | 'high';
  note: string;
  savedAt: string;
}

export function getParentMirrorFeedback(entry: Pick<ParentWeeklyMirrorEntry, 'curiosityScore' | 'nudgeBalance'>): string {
  if (entry.curiosityScore === 3 && entry.nudgeBalance !== 'high') {
    return 'Harika bir güven iklimi! Bu sakin yaklaşım öğrencinin iç motivasyonunu güçlendiriyor.';
  }
  if (entry.nudgeBalance === 'high') {
    return 'Bu hafta hatırlatmalar biraz artmış olabilir. Önümüzdeki hafta tek bir sessiz ortak kontrol saati belirlemek ikinize de iyi gelir.';
  }
  return 'Farkındalık en önemli adım. Bu akşam ders yerine "Bugün seni en çok ne yordu?" sorusuyla kısa bir sohbet açabilirsin.';
}

export function readParentMirrorHistory(parentUid: string): ParentWeeklyMirrorEntry[] {
  return readJsonSafe<ParentWeeklyMirrorEntry[]>(`${PARENT_MIRROR_KEY_PREFIX}${parentUid}`, []);
}

export function saveParentMirrorEntry(
  parentUid: string,
  entry: Omit<ParentWeeklyMirrorEntry, 'savedAt'>
): ParentWeeklyMirrorEntry[] {
  const list = readParentMirrorHistory(parentUid).filter((item) => item.weekKey !== entry.weekKey);
  const next = [{ ...entry, savedAt: new Date().toISOString() }, ...list].slice(0, 12);
  writeJsonSafe(`${PARENT_MIRROR_KEY_PREFIX}${parentUid}`, next);
  return next;
}

// ===========================================================================
// 8) Gerçek Ödev Süresi Geri Bildirimi & Zümre Sınav Çakışma Radarı
// ===========================================================================

export const ASSIGNMENT_DURATION_OPTIONS = [15, 30, 45, 60, 90] as const;

const ASSIGNMENT_DURATION_KEY = 'timecoach_assignment_duration_feedback_v1';

export interface AssignmentDurationFeedbackMap {
  [odevId: string]: Record<string, number>; // studentKey -> minutes
}

export function readAssignmentDurationFeedback(): AssignmentDurationFeedbackMap {
  return readJsonSafe<AssignmentDurationFeedbackMap>(ASSIGNMENT_DURATION_KEY, {});
}

export function recordAssignmentDurationFeedback(
  odevId: number,
  studentKey: string,
  minutes: number
): AssignmentDurationFeedbackMap {
  const all = readAssignmentDurationFeedback();
  const clamped = Math.max(5, Math.min(240, Math.round(minutes)));
  const key = String(odevId);
  all[key] = {
    ...(all[key] ?? {}),
    [studentKey]: clamped,
  };
  writeJsonSafe(ASSIGNMENT_DURATION_KEY, all);
  return all;
}

export function computeAssignmentDurationReality(
  minutesList: number[],
  plannedMinutes: number = 35
): {
  responseCount: number;
  avgMinutes: number | null;
  deltaMinutes: number | null;
  verdict: 'on_target' | 'heavier' | 'lighter' | 'empty';
  message: string;
} {
  const clean = minutesList.filter((m) => Number.isFinite(m) && m > 0);
  if (clean.length === 0) {
    return {
      responseCount: 0,
      avgMinutes: null,
      deltaMinutes: null,
      verdict: 'empty',
      message: 'Henüz öğrencilerden gerçek süre geri bildirimi gelmedi.',
    };
  }
  const avgMinutes = Math.round(clean.reduce((s, m) => s + m, 0) / clean.length);
  const deltaMinutes = avgMinutes - plannedMinutes;
  if (deltaMinutes >= 12) {
    return {
      responseCount: clean.length,
      avgMinutes,
      deltaMinutes,
      verdict: 'heavier',
      message: `Bu ödev öğrencilere ortalama ${avgMinutes} dk sürdü (+${deltaMinutes} dk daha uzun).`,
    };
  }
  if (deltaMinutes <= -12) {
    return {
      responseCount: clean.length,
      avgMinutes,
      deltaMinutes,
      verdict: 'lighter',
      message: `Öğrenciler ortalama ${avgMinutes} dk’da bitirdi (${Math.abs(deltaMinutes)} dk daha kısa).`,
    };
  }
  return {
    responseCount: clean.length,
    avgMinutes,
    deltaMinutes,
    verdict: 'on_target',
    message: `Süre tahmini gerçekçi: ortalama ${avgMinutes} dk (${clean.length} geri bildirim).`,
  };
}

export interface CrossSubjectExamItem {
  id: string;
  dersAdi: string;
  baslik: string;
  tarih: string; // YYYY-MM-DD
  tur: 'yazili' | 'proje' | 'deneme';
}

export interface ExamClashWeekSummary {
  weekStartYmd: string;
  weekLabel: string;
  items: CrossSubjectExamItem[];
  severity: 'ok' | 'warning' | 'heavy';
  advice: string;
}

const CROSS_EXAM_KEY_PREFIX = 'timecoach_cross_subject_exams_v1_';

export function readCrossSubjectExams(teacherUid: string): CrossSubjectExamItem[] {
  return readJsonSafe<CrossSubjectExamItem[]>(`${CROSS_EXAM_KEY_PREFIX}${teacherUid}`, []);
}

export function saveCrossSubjectExams(
  teacherUid: string,
  items: CrossSubjectExamItem[]
): void {
  writeJsonSafe(`${CROSS_EXAM_KEY_PREFIX}${teacherUid}`, items);
}

export function detectCrossSubjectExamClashes(
  items: CrossSubjectExamItem[]
): ExamClashWeekSummary[] {
  const byWeek = new Map<string, CrossSubjectExamItem[]>();
  for (const item of items) {
    const dt = new Date(`${item.tarih}T12:00:00`);
    if (Number.isNaN(dt.getTime())) continue;
    const mondayOffset = getMondayBasedDayIndex(dt);
    const mon = new Date(dt);
    mon.setDate(dt.getDate() - mondayOffset);
    const weekStartYmd = toYmdLocal(mon);
    const list = byWeek.get(weekStartYmd) ?? [];
    list.push(item);
    byWeek.set(weekStartYmd, list);
  }

  return Array.from(byWeek.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([weekStartYmd, weekItems]) => {
      const sorted = [...weekItems].sort((a, b) => a.tarih.localeCompare(b.tarih));
      const mon = new Date(`${weekStartYmd}T12:00:00`);
      const sun = new Date(mon);
      sun.setDate(mon.getDate() + 6);
      const weekLabel = `${mon.toLocaleDateString('tr-TR', {
        day: 'numeric',
        month: 'short',
      })} – ${sun.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })}`;

      const count = sorted.length;
      const severity: ExamClashWeekSummary['severity'] =
        count >= 3 ? 'heavy' : count === 2 ? 'warning' : 'ok';
      const advice =
        severity === 'heavy'
          ? `Aynı haftada ${count} sınav/proje çakışıyor! Ağır ödevleri hafifletmek veya proje teslimini bir hafta kaydırmak önerilir.`
          : severity === 'warning'
            ? 'Bu hafta 2 değerlendirme var; aynı güne denk gelmediklerinden emin olun.'
            : 'Sınav/proje dağılımı bu hafta dengeli görünüyor.';

      return {
        weekStartYmd,
        weekLabel,
        items: sorted,
        severity,
        advice,
      };
    });
}
