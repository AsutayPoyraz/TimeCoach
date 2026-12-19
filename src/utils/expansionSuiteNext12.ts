// src/utils/expansionSuiteNext12.ts
// 12 yeni özellik için saf, DOM-bağımsız, XSS-güvenli ve test edilebilir iş mantığı modülü.

import type {
  ClassGroupMember,
  CurriculumTopicStatus,
  ExamCalendarEvent,
  MistakeCard,
  StudyBlock,
} from '../types/timecoach';

function escapeHtml(raw: string): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ===========================================================================
// #1 Tercih Listesi & Hedef Simülatörü (YKS / LGS)
// ===========================================================================

export type PreferenceTier = 'hayal' | 'hedef' | 'guvenli';

export interface PreferenceOptionItem {
  id: string;
  kurumAdi: string;
  programAdi: string;
  sehir: string;
  tabanPuan: number;
  kontenjan: number | null;
  not?: string;
}

export function classifyPreferenceOption(
  studentScore: number,
  tabanPuan: number
): { tier: PreferenceTier; gap: number; label: string } {
  const safeStudent = Number.isFinite(studentScore) ? studentScore : 0;
  const safeBase = Number.isFinite(tabanPuan) ? tabanPuan : 0;
  const gap = Math.round((safeStudent - safeBase) * 100) / 100;

  if (gap < -15) {
    return { tier: 'hayal', gap, label: 'Hayal' };
  }
  if (gap >= 10) {
    return { tier: 'guvenli', gap, label: 'Güvenli' };
  }
  return { tier: 'hedef', gap, label: 'Hedef' };
}

export function summarizePreferenceList(
  studentScore: number,
  items: PreferenceOptionItem[]
): {
  enriched: Array<PreferenceOptionItem & { tier: PreferenceTier; gap: number; label: string }>;
  counts: Record<PreferenceTier, number>;
  warning: string | null;
} {
  const counts: Record<PreferenceTier, number> = { hayal: 0, hedef: 0, guvenli: 0 };
  const enriched = items
    .map((item) => {
      const cls = classifyPreferenceOption(studentScore, item.tabanPuan);
      counts[cls.tier] += 1;
      return { ...item, ...cls };
    })
    .sort((a, b) => b.tabanPuan - a.tabanPuan);

  let warning: string | null = null;
  if (items.length >= 2 && counts.guvenli === 0) {
    warning = 'Listende henüz güvenli bantta bir tercih yok. En az 1–2 güvenli seçenek eklemeni öneririz.';
  } else if (items.length >= 3 && counts.hayal === items.length) {
    warning = 'Tüm tercihlerin mevcut puanının 15 puan üzerinde. Hedef ve güvenli bant dengesi kurmalısın.';
  }

  return { enriched, counts, warning };
}

// ===========================================================================
// #2 Yazdırılabilir Haftalık Duvar Planı (A4 Yatay HTML)
// ===========================================================================

const TR_WEEKDAYS = [
  { key: 1, label: 'Pazartesi' },
  { key: 2, label: 'Salı' },
  { key: 3, label: 'Çarşamba' },
  { key: 4, label: 'Perşembe' },
  { key: 5, label: 'Cuma' },
  { key: 6, label: 'Cumartesi' },
  { key: 0, label: 'Pazar' },
];

export function buildPrintableWallPlanHtml(input: {
  studentName: string;
  targetExam: string;
  blocks: StudyBlock[];
  exams?: ExamCalendarEvent[];
}): string {
  const byDay = new Map<number, StudyBlock[]>();
  for (const d of TR_WEEKDAYS) byDay.set(d.key, []);

  for (const blk of input.blocks) {
    const dt = new Date(blk.baslangicZamani);
    if (Number.isNaN(dt.getTime())) continue;
    const list = byDay.get(dt.getDay()) ?? [];
    list.push(blk);
    byDay.set(dt.getDay(), list);
  }

  const columnsHtml = TR_WEEKDAYS.map((day) => {
    const dayBlocks = (byDay.get(day.key) ?? []).sort(
      (a, b) => new Date(a.baslangicZamani).getTime() - new Date(b.baslangicZamani).getTime()
    );
    const itemsHtml =
      dayBlocks.length === 0
        ? '<p class="empty">Dinlenme / Esnek</p>'
        : dayBlocks
            .map((b) => {
              const dt = new Date(b.baslangicZamani);
              const hh = String(dt.getHours()).padStart(2, '0');
              const mm = String(dt.getMinutes()).padStart(2, '0');
              return `<div class="blk">
                <div class="time">${hh}:${mm} · ${escapeHtml(String(b.sureDk))} dk</div>
                <div class="subj">${escapeHtml(b.dersAdi)}</div>
                ${b.konuNotu ? `<div class="note">${escapeHtml(b.konuNotu)}</div>` : ''}
              </div>`;
            })
            .join('');
    return `<section class="col"><h3>${escapeHtml(day.label)}</h3>${itemsHtml}</section>`;
  }).join('');

  const upcomingExams = (input.exams ?? []).slice(0, 5);
  const examStrip =
    upcomingExams.length > 0
      ? `<div class="exams"><strong>Yaklaşan Sınavlar:</strong> ${upcomingExams
          .map((e) => `${escapeHtml(e.baslik)} (${escapeHtml(e.tarih)})`)
          .join(' · ')}</div>`
      : '';

  return `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="utf-8" />
<title>Haftalık Duvar Planı - ${escapeHtml(input.studentName)}</title>
<style>
  @page { size: A4 landscape; margin: 10mm; }
  body { font-family: Inter, Arial, sans-serif; color: #0f172a; margin: 0; padding: 12px; }
  header { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 2px solid #0284c7; padding-bottom: 6px; margin-bottom: 10px; }
  h1 { font-size: 18px; margin: 0; }
  .meta { font-size: 12px; color: #475569; }
  .exams { font-size: 11px; background: #f0f9ff; border: 1px solid #bae6fd; padding: 6px 10px; border-radius: 6px; margin-bottom: 10px; }
  .grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 8px; }
  .col { border: 1px solid #cbd5e1; border-radius: 8px; padding: 6px; min-height: 220px; }
  h3 { font-size: 12px; margin: 0 0 6px; text-align: center; background: #e2e8f0; padding: 4px; border-radius: 4px; }
  .blk { border-left: 3px solid #0284c7; background: #f8fafc; padding: 4px 6px; margin-bottom: 6px; border-radius: 4px; font-size: 10px; }
  .time { font-weight: 700; color: #0369a1; }
  .subj { font-weight: 600; margin-top: 1px; }
  .note { color: #475569; margin-top: 1px; }
  .empty { font-size: 10px; color: #94a3b8; text-align: center; margin-top: 18px; }
</style>
</head>
<body>
  <header>
    <h1>Haftalık Çalışma Duvar Planı</h1>
    <div class="meta">${escapeHtml(input.studentName)} · ${escapeHtml(input.targetExam)}</div>
  </header>
  ${examStrip}
  <main class="grid">${columnsHtml}</main>
</body>
</html>`;
}

// ===========================================================================
// #3 Konu Ön Koşul (Bağımlılık) Haritası
// ===========================================================================

export interface TopicPrerequisiteNode {
  id: string;
  dersAdi: string;
  konu: string;
  prerequisites: Array<{ dersAdi: string; konu: string; reason: string }>;
}

export const TOPIC_PREREQUISITE_GRAPH: TopicPrerequisiteNode[] = [
  {
    id: 'mat-integral',
    dersAdi: 'Matematik',
    konu: 'İntegral',
    prerequisites: [
      { dersAdi: 'Matematik', konu: 'Türev', reason: 'Değişken değiştirme ve alan yorumu için şart.' },
      { dersAdi: 'Matematik', konu: 'Fonksiyonlar', reason: 'Grafik okuma ve bölge sınırı çizimi için.' },
      { dersAdi: 'Matematik', konu: 'Limit', reason: 'Süreklilik ve belirsizlik kavramlarını taşır.' },
    ],
  },
  {
    id: 'mat-turev',
    dersAdi: 'Matematik',
    konu: 'Türev',
    prerequisites: [
      { dersAdi: 'Matematik', konu: 'Limit', reason: 'Türevin tanımı ve teğet eğimi limit üzerine kurulur.' },
      { dersAdi: 'Matematik', konu: 'Fonksiyonlar', reason: 'Artan/azalan aralık ve bileşke türev için.' },
      { dersAdi: 'Matematik', konu: 'Polinomlar', reason: 'Hızlı türev alma ve kök incelemesi için.' },
    ],
  },
  {
    id: 'mat-problemler',
    dersAdi: 'Matematik',
    konu: 'Problemler',
    prerequisites: [
      { dersAdi: 'Matematik', konu: 'Oran Orantı', reason: 'Karışım, hız ve yüzde sorularının temel iskeleti.' },
      { dersAdi: 'Matematik', konu: 'Birinci Dereceden Denklemler', reason: 'Metni cebirsel denkleme dönüştürmek için.' },
      { dersAdi: 'Türkçe', konu: 'Paragrafta Anlam', reason: 'Uzun yeni nesil soru kökünü doğru çözmek için.' },
    ],
  },
  {
    id: 'fiz-elektrik',
    dersAdi: 'Fizik',
    konu: 'Elektrik Devreleri',
    prerequisites: [
      { dersAdi: 'Matematik', konu: 'Oran Orantı', reason: 'Ohm yasası ve eşdeğer direnç bölüşümü için.' },
      { dersAdi: 'Fizik', konu: 'Temel Kavramlar ve Birimler', reason: 'Akım, gerilim ve güç birim dönüşümü için.' },
    ],
  },
  {
    id: 'fiz-atislar',
    dersAdi: 'Fizik',
    konu: 'Atışlar ve Hareket',
    prerequisites: [
      { dersAdi: 'Fizik', konu: 'Vektörler', reason: 'Eğik atış bileşenlerini ayırmak için.' },
      { dersAdi: 'Matematik', konu: 'İkinci Dereceden Denklemler', reason: 'Konum-zaman ve uçuş süresi hesapları için.' },
    ],
  },
  {
    id: 'kim-denge',
    dersAdi: 'Kimya',
    konu: 'Kimyasal Denge',
    prerequisites: [
      { dersAdi: 'Kimya', konu: 'Mol Kavramı', reason: 'Derişim ve stokiyometrik katsayı hesabı için.' },
      { dersAdi: 'Kimya', konu: 'Tepkime Hızı', reason: 'İleri/geri hız eşitliğini yorumlamak için.' },
    ],
  },
];

function normalizeTr(text: string): string {
  return text.toLocaleLowerCase('tr-TR').trim();
}

export function findMissingPrerequisites(
  nodeId: string,
  curriculumStatus: Record<string, CurriculumTopicStatus>
): Array<{ dersAdi: string; konu: string; reason: string; isCompleted: boolean }> {
  const node = TOPIC_PREREQUISITE_GRAPH.find((n) => n.id === nodeId);
  if (!node) return [];

  const completedKeys = Object.entries(curriculumStatus)
    .filter(([, status]) => status === 'tamamlandi')
    .map(([key]) => normalizeTr(key));

  return node.prerequisites.map((pre) => {
    const token = normalizeTr(pre.konu);
    const isCompleted = completedKeys.some((k) => k.includes(token));
    return { ...pre, isCompleted };
  });
}

// ===========================================================================
// #4 Deneme Öncesi Kişisel Tuzak Kontrol Listesi
// ===========================================================================

export interface TrapChecklistItem {
  id: string;
  title: string;
  count: number;
}

const KEYWORD_TRAPS: Array<{ id: string; terms: string[]; title: string }> = [
  {
    id: 'negative-root',
    terms: ['değildir', 'olamaz', 'yanlıştır', 'olumsuz', 'altı çizili'],
    title: 'Olumsuz soru köklerini (“değildir / olamaz”) daire içine al.',
  },
  {
    id: 'sign-error',
    terms: ['işaret', 'eksi', 'artı', 'negatif'],
    title: 'Denklem ve çarpanlara ayırma adımlarında işaret (+/-) kontrolü yap.',
  },
  {
    id: 'unit-error',
    terms: ['birim', 'metre', 'saniye', 'dakika', 'cm', 'kg'],
    title: 'Sayısal şıklara gitmeden önce birim dönüşümünü (cm→m, dk→sa) doğrula.',
  },
  {
    id: 'graph-reading',
    terms: ['grafik', 'eksen', 'tablo', 'ölçek'],
    title: 'Grafik sorularında önce x ve y eksen isimlerini ve başlangıç değerini oku.',
  },
  {
    id: 'slip-overread',
    terms: ['acele', 'dikkat', 'kaydırma', 'yanlış okuma'],
    title: 'Emin olduğun sorularda bile 3 saniye son satırı ve soru cümlesini tekrar kontrol et.',
  },
];

export function buildPersonalTrapChecklist(cards: MistakeCard[]): TrapChecklistItem[] {
  const hits = new Map<string, TrapChecklistItem>();

  const bump = (id: string, title: string, amount = 1) => {
    const prev = hits.get(id);
    if (prev) {
      prev.count += amount;
    } else {
      hits.set(id, { id, title, count: amount });
    }
  };

  for (const card of cards) {
    const text = normalizeTr(`${card.konu} ${card.notMetni}`);
    for (const kw of KEYWORD_TRAPS) {
      if (kw.terms.some((t) => text.includes(t))) {
        bump(kw.id, kw.title);
      }
    }
    if (card.hataNedeni === 'dikkat_hatasi') {
      bump('reason-dikkat', `${card.dersAdi} sorularında şık işaretlemeden önce istenen ifadeyi teyit et.`);
    } else if (card.hataNedeni === 'zaman_yonetimi') {
      bump('reason-zaman', 'Bir soruda 2 dakikadan fazla takılırsan yuvarlağa alıp turlama kuralına geç.');
    } else if (card.hataNedeni === 'yorum_hatasi') {
      bump('reason-yorum', 'Öncüllü (I-II-III) sorularda her öncülü kendi metninden bağımsız kanıtla.');
    } else if (card.hataNedeni === 'bilgi_eksigi') {
      bump('reason-bilgi', `${card.dersAdi} (${card.konu}) için temel kural/formülü 10 saniye hatırla.`);
    }
  }

  const list = Array.from(hits.values()).sort((a, b) => b.count - a.count).slice(0, 6);

  if (list.length === 0) {
    return [
      { id: 'def-1', title: 'Soru kökündeki olumsuz ifadeleri (“değildir / söylenemez”) çiz.', count: 0 },
      { id: 'def-2', title: 'Takıldığın soruda 2 dakikayı geçmeden işaretle ve turlamaya bırak.', count: 0 },
      { id: 'def-3', title: 'Her 10 soruda bir optik form kaydırma kontrolü yap.', count: 0 },
      { id: 'def-4', title: 'İşlem bitince soru gerçekten x’i mi yoksa 2x’i mi soruyor diye bak.', count: 0 },
    ];
  }

  return list;
}

// ===========================================================================
// #5 Günlük Paragraf & Problem Rutin Zinciri
// ===========================================================================

export interface DailyHabitItem {
  id: string;
  label: string;
  targetText: string;
  completedDates: string[]; // YYYY-MM-DD
  freezeDates: string[]; // YYYY-MM-DD (haftalık seri koruma)
}

export const DEFAULT_DAILY_HABITS: DailyHabitItem[] = [
  { id: 'h-paragraf', label: 'Paragraf Rutini', targetText: '15 soru', completedDates: [], freezeDates: [] },
  { id: 'h-problem', label: 'Problem Rutini', targetText: '10 soru', completedDates: [], freezeDates: [] },
  { id: 'h-tekrar', label: 'Kısa Tekrar', targetText: '15 dk', completedDates: [], freezeDates: [] },
];

export function toggleHabitDate(habit: DailyHabitItem, ymd: string): DailyHabitItem {
  const exists = habit.completedDates.includes(ymd);
  const completedDates = exists
    ? habit.completedDates.filter((d) => d !== ymd)
    : [...habit.completedDates, ymd].sort().slice(-120);
  return {
    ...habit,
    completedDates,
    freezeDates: exists ? habit.freezeDates : habit.freezeDates.filter((d) => d !== ymd),
  };
}

export function computeHabitChainStats(
  habit: DailyHabitItem,
  todayYmd: string
): { streakDays: number; doneToday: boolean; frozenToday: boolean; last7Count: number } {
  const doneSet = new Set(habit.completedDates);
  const freezeSet = new Set(habit.freezeDates);
  const doneToday = doneSet.has(todayYmd);
  const frozenToday = freezeSet.has(todayYmd);

  const today = new Date(`${todayYmd}T12:00:00Z`);
  if (Number.isNaN(today.getTime())) {
    return { streakDays: 0, doneToday, frozenToday, last7Count: 0 };
  }

  const fmt = (d: Date) => d.toISOString().slice(0, 10);

  let streakDays = 0;
  for (let i = 0; i < 90; i++) {
    const cur = new Date(today);
    cur.setUTCDate(today.getUTCDate() - i);
    const key = fmt(cur);
    if (doneSet.has(key)) {
      streakDays += 1;
    } else if (freezeSet.has(key)) {
      // Koruma günü seriyi bozmaz ama +1 de eklemez
      continue;
    } else if (i === 0) {
      // Bugün henüz işaretlenmemişse dünkü seriyi koru
      continue;
    } else {
      break;
    }
  }

  let last7Count = 0;
  for (let i = 0; i < 7; i++) {
    const cur = new Date(today);
    cur.setUTCDate(today.getUTCDate() - i);
    if (doneSet.has(fmt(cur))) last7Count += 1;
  }

  return { streakDays, doneToday, frozenToday, last7Count };
}

// ===========================================================================
// #6 Veli Sınav Hazırlık & Ev Desteği Kontrol Listesi
// ===========================================================================

export interface ExamPrepCheckItem {
  id: string;
  category: 'belge' | 'beslenme_uyku' | 'ortam' | 'iletisim';
  label: string;
  done: boolean;
}

export const DEFAULT_EXAM_PREP_CHECKLIST: ExamPrepCheckItem[] = [
  { id: 'prep-1', category: 'belge', label: 'Sınav giriş belgesi ve kimlik çıktısı çantada hazır', done: false },
  { id: 'prep-2', category: 'belge', label: 'Kalem, silgi, su (etiketsiz) akşamdan masaya bırakıldı', done: false },
  { id: 'prep-3', category: 'beslenme_uyku', label: 'Sınavdan önceki 3 gece sabit uyku saati korundu', done: false },
  { id: 'prep-4', category: 'beslenme_uyku', label: 'Sınav sabahı alışık olunan hafif ve dengeli kahvaltı planlandı', done: false },
  { id: 'prep-5', category: 'ortam', label: 'Evde sessiz ve bildirimlerin kısıldığı çalışma ortamı sağlandı', done: false },
  { id: 'prep-6', category: 'iletisim', label: '“Puan” yerine “emek ve çaba” odaklı destekleyici konuşma yapıldı', done: false },
];

export function computeChecklistProgress(items: ExamPrepCheckItem[]): {
  doneCount: number;
  totalCount: number;
  pct: number;
} {
  const totalCount = items.length;
  const doneCount = items.filter((i) => i.done).length;
  return {
    doneCount,
    totalCount,
    pct: totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0,
  };
}

// ===========================================================================
// #7 Dönem Sonu Ortak Değerlendirme Kartı
// ===========================================================================

export interface TermReflectionEntry {
  id: string;
  donemAdi: string;
  iyiGiden: string;
  zorlanilan: string;
  gelecekHedef: string;
  studentSigned: boolean;
  parentSigned: boolean;
  updatedAt: string;
}

export function summarizeTermReflections(entries: TermReflectionEntry[]): {
  total: number;
  bothSignedCount: number;
  latest: TermReflectionEntry | null;
} {
  const sorted = [...entries].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
  return {
    total: sorted.length,
    bothSignedCount: sorted.filter((e) => e.studentSigned && e.parentSigned).length,
    latest: sorted[0] ?? null,
  };
}

// ===========================================================================
// #8 Ödev Rubriği & Hızlı Geri Bildirim Şablonları
// ===========================================================================

export interface RubricScores {
  dogruluk: number; // 0..4
  cozumYolu: number; // 0..4
  duzen: number; // 0..4
}

export const RUBRIC_FEEDBACK_TEMPLATES = [
  'Çözüm adımların oldukça açık ve düzenli, bu istikrarı koru.',
  'Sonuç doğru; bir sonraki ödevde ara işlemleri de kısaca yazarsan çok daha sağlam olur.',
  'Konu mantığını kavramışsın, sadece birkaç işlem/dikkat hatasını gözden geçirmeni öneririm.',
  'Eksik kalan soruları sınıf içinde birlikte tekrar çözelim, güzel bir başlangıç.',
];

export function computeRubricScore(scores: RubricScores): {
  totalPoints: number;
  score100: number;
  levelLabel: string;
} {
  const clamp = (n: number) => Math.max(0, Math.min(4, Number.isFinite(n) ? Math.round(n) : 0));
  const totalPoints = clamp(scores.dogruluk) + clamp(scores.cozumYolu) + clamp(scores.duzen);
  const score100 = Math.round((totalPoints / 12) * 100);
  const levelLabel =
    score100 >= 85 ? 'Çok İyi' : score100 >= 65 ? 'İyi' : score100 >= 45 ? 'Gelişiyor' : 'Destek Gerekli';
  return { totalPoints, score100, levelLabel };
}

export function formatRubricFeedbackText(scores: RubricScores, customNote?: string): string {
  const summary = computeRubricScore(scores);
  const base = `Rubrik Puanı: ${summary.score100}/100 (${summary.levelLabel}) · Doğruluk: ${scores.dogruluk}/4, Çözüm Yolu: ${scores.cozumYolu}/4, Düzen: ${scores.duzen}/4.`;
  const cleanNote = customNote?.trim();
  return cleanNote ? `${base} ${cleanNote}` : base;
}

// ===========================================================================
// #9 Bireysel / Sınıf Çalışma Programı (Koçluk Reçetesi) Şablonları
// ===========================================================================

export interface CoachingPrescriptionPack {
  id: string;
  title: string;
  summary: string;
  blocks: Array<{ dayOffset: number; hour: number; minute: number; dersAdi: string; konuNotu: string; sureDk: number }>;
}

export const COACHING_PRESCRIPTION_PACKS: CoachingPrescriptionPack[] = [
  {
    id: 'rx-recovery',
    title: 'Hafif Toparlanma (3 Blok)',
    summary: 'Yorgunluk sonrası tempoyu yumuşak biçimde geri kazandırır.',
    blocks: [
      { dayOffset: 1, hour: 17, minute: 30, dersAdi: 'Türkçe', konuNotu: 'Koçluk Reçetesi: 15 Paragraf', sureDk: 25 },
      { dayOffset: 2, hour: 17, minute: 30, dersAdi: 'Matematik', konuNotu: 'Koçluk Reçetesi: Temel Tekrar', sureDk: 30 },
      { dayOffset: 3, hour: 17, minute: 30, dersAdi: 'Fen Bilimleri', konuNotu: 'Koçluk Reçetesi: Yanlış İnceleme', sureDk: 25 },
    ],
  },
  {
    id: 'rx-exam-week',
    title: 'Yazılı Haftası Hızlı Tekrar',
    summary: 'Sınav öncesi özet, çıkmış soru ve hafif kontrol ritmi.',
    blocks: [
      { dayOffset: 1, hour: 18, minute: 0, dersAdi: 'Matematik', konuNotu: 'Yazılı Provası (Çözümlü)', sureDk: 40 },
      { dayOffset: 2, hour: 18, minute: 0, dersAdi: 'Fizik', konuNotu: 'Formül & Örnek Soru Tarama', sureDk: 35 },
      { dayOffset: 3, hour: 18, minute: 0, dersAdi: 'Türkçe', konuNotu: 'Dil Bilgisi Hızlı Kontrol', sureDk: 30 },
    ],
  },
  {
    id: 'rx-tyt-boost',
    title: 'TYT Süre & Net Kampı',
    summary: 'Paragraf, problem ve branş denemesi odaklı 3 günlük plan.',
    blocks: [
      { dayOffset: 1, hour: 16, minute: 30, dersAdi: 'Türkçe', konuNotu: 'TYT Paragraf Süre Çalışması', sureDk: 35 },
      { dayOffset: 2, hour: 16, minute: 30, dersAdi: 'Matematik', konuNotu: 'TYT Problem Seti (15 Soru)', sureDk: 40 },
      { dayOffset: 3, hour: 16, minute: 30, dersAdi: 'Genel', konuNotu: 'Hız Analizi & Yanlış Kutusu', sureDk: 30 },
    ],
  },
];

export function buildPrescriptionSchedule(
  packId: string,
  baseDateIso: string
): Array<{ dersAdi: string; konuNotu: string; baslangicZamani: string; sureDk: number }> {
  const pack = COACHING_PRESCRIPTION_PACKS.find((p) => p.id === packId);
  if (!pack) return [];
  const base = new Date(baseDateIso);
  if (Number.isNaN(base.getTime())) return [];

  return pack.blocks.map((b) => {
    const dt = new Date(base);
    dt.setDate(dt.getDate() + b.dayOffset);
    dt.setHours(b.hour, b.minute, 0, 0);
    return {
      dersAdi: b.dersAdi,
      konuNotu: b.konuNotu,
      baslangicZamani: dt.toISOString(),
      sureDk: b.sureDk,
    };
  });
}

// ===========================================================================
// #10 Dengeli Etüt / Çalışma Grubu Oluşturucu (Yılan Dağıtım)
// ===========================================================================

export function buildBalancedStudyGroups(
  members: ClassGroupMember[],
  scoresByStudentId: Record<number, number>,
  groupCount: number
): Array<{ groupLabel: string; avgScore: number; members: Array<ClassGroupMember & { score: number }> }> {
  const safeCount = Math.max(2, Math.min(8, Math.round(groupCount || 2)));
  if (members.length === 0) return [];

  const actualCount = Math.min(safeCount, members.length);
  const ranked = members
    .map((m) => ({
      ...m,
      score: Number.isFinite(scoresByStudentId[m.userId]) ? Math.round(scoresByStudentId[m.userId]) : 0,
    }))
    .sort((a, b) => b.score - a.score || a.adSoyad.localeCompare(b.adSoyad, 'tr-TR'));

  const buckets: Array<Array<ClassGroupMember & { score: number }>> = Array.from(
    { length: actualCount },
    () => []
  );

  // Snake-draft: 0..k-1, k-1..0, ...
  ranked.forEach((student, idx) => {
    const round = Math.floor(idx / actualCount);
    const pos = idx % actualCount;
    const targetIdx = round % 2 === 0 ? pos : actualCount - 1 - pos;
    buckets[targetIdx].push(student);
  });

  return buckets.map((list, idx) => ({
    groupLabel: `Grup ${idx + 1}`,
    avgScore:
      list.length > 0 ? Math.round(list.reduce((sum, s) => sum + s.score, 0) / list.length) : 0,
    members: list,
  }));
}

// ===========================================================================
// #11 Çevrimdışı Senkronizasyon Durumu Özeti
// ===========================================================================

export function summarizeOfflineSyncStatus(input: {
  isOnline: boolean;
  pendingCount: number;
}): {
  state: 'online_clean' | 'offline_clean' | 'offline_pending' | 'online_pending';
  visible: boolean;
  label: string;
  canRetry: boolean;
} {
  const count = Math.max(0, Math.round(input.pendingCount || 0));
  if (input.isOnline && count === 0) {
    return { state: 'online_clean', visible: false, label: 'Çevrimiçi ve eşit', canRetry: false };
  }
  if (!input.isOnline && count > 0) {
    return {
      state: 'offline_pending',
      visible: true,
      label: `Çevrimdışı · ${count} değişiklik bekliyor`,
      canRetry: false,
    };
  }
  if (!input.isOnline) {
    return {
      state: 'offline_clean',
      visible: true,
      label: 'Çevrimdışı mod aktif · Kayıtlar cihazda tutuluyor',
      canRetry: false,
    };
  }
  return {
    state: 'online_pending',
    visible: true,
    label: `${count} bekleyen değişiklik eşitlenmeye hazır`,
    canRetry: true,
  };
}

// ===========================================================================
// #12 Akıllı Deneme Süre Dağılım Planlayıcısı
// ===========================================================================

export interface ExamSectionPace {
  dersAdi: string;
  plannedMin: number;
  actualMin: number | null;
}

export function compareExamPacing(
  sections: ExamSectionPace[],
  totalBudgetMin: number
): {
  totalPlanned: number;
  totalActual: number;
  budgetDiff: number;
  rows: Array<
    ExamSectionPace & {
      diffMin: number | null;
      status: 'pending' | 'on_track' | 'fast' | 'over';
      tip: string;
    }
  >;
} {
  const totalPlanned = sections.reduce((s, r) => s + Math.max(0, Number(r.plannedMin) || 0), 0);
  const totalActual = sections.reduce(
    (s, r) => s + (r.actualMin !== null && Number.isFinite(r.actualMin) ? Math.max(0, r.actualMin) : 0),
    0
  );
  const budgetDiff = totalPlanned - Math.max(0, Number(totalBudgetMin) || 0);

  const rows = sections.map((r) => {
    if (r.actualMin === null || !Number.isFinite(r.actualMin)) {
      return { ...r, diffMin: null, status: 'pending' as const, tip: 'Henüz girilmedi' };
    }
    const diffMin = Math.round(r.actualMin - r.plannedMin);
    const overThreshold = Math.max(3, Math.round(r.plannedMin * 0.15));
    if (diffMin > overThreshold) {
      return {
        ...r,
        diffMin,
        status: 'over' as const,
        tip: `Süre aşıldı (+${diffMin} dk) — turlama eşiğini erken devreye al.`,
      };
    }
    if (diffMin < -overThreshold) {
      return {
        ...r,
        diffMin,
        status: 'fast' as const,
        tip: `Planlanan süreden ${Math.abs(diffMin)} dk erken bitti — kontrol payı oluştu.`,
      };
    }
    return {
      ...r,
      diffMin,
      status: 'on_track' as const,
      tip: 'Tempo dengeli.',
    };
  });

  return { totalPlanned, totalActual, budgetDiff, rows };
}
