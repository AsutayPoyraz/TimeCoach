// src/utils/smartFeatures.ts
// 1. Akıllı Telafi & Net Getirisi (ROI) Otopilotu
// 2. Fotoğraftan Otomatik "Yanlış Kutusu" & Kazanım Etiketleme yardımcıları
// 3. Kişisel "Dikkat Röntgeni" (Ritim & Yorgunluk Haritası)
// 4. Sözleşmeye Bağlı "Ödül & Serbest Zaman Ekonomisi"

import type {
  AcademicToolkitState,
  AutopilotPlanPreview,
  AutopilotPlanSlot,
  ContractRewardProgress,
  FocusSession,
  FocusXrayHourBucket,
  FocusXrayReport,
  FocusXraySubjectInsight,
  MistakeCard,
  MistakeDifficulty,
  MistakeExtractionResult,
  MistakeReason,
  ParentGoalContract,
  ParentRecoveryProposal,
  StudyBlock,
  SubjectRoiScore,
  TeacherMicroIntervention,
  UserProfile,
  WeeklyAvailability,
} from '../types/timecoach.ts';
import {
  CURRICULUM_CATALOG,
  getCurriculumCatalogForProfile,
  isMistakeReviewDue,
  summarizeTrialExams,
} from './academicFeatures.ts';

function normalizeTurkish(text: string): string {
  return String(text || '')
    .toLowerCase()
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ş/g, 's')
    .replace(/ı/g, 'i')
    .replace(/İ/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isMissedOrOverdueBlock(block: StudyBlock, referenceDate: Date): boolean {
  if (block.durum === 'atlandi') return true;
  if (block.durum !== 'bekliyor') return false;
  const startMs = new Date(block.baslangicZamani).getTime();
  if (!Number.isFinite(startMs)) return false;
  const endMs = startMs + Math.max(15, block.sureDk || 45) * 60_000;
  return endMs < referenceDate.getTime() - 15 * 60_000;
}

function hasSlotCollision(
  candidateStart: Date,
  durationDk: number,
  existingBlocks: Array<{ baslangicZamani: string; sureDk: number }>
): boolean {
  const candStartMs = candidateStart.getTime();
  const candEndMs = candStartMs + durationDk * 60_000;
  for (const blk of existingBlocks) {
    const blkStartMs = new Date(blk.baslangicZamani).getTime();
    if (!Number.isFinite(blkStartMs)) continue;
    const blkEndMs = blkStartMs + Math.max(15, blk.sureDk || 45) * 60_000;
    // 10 dakikalık tampon ile çakışma kontrolü
    if (candStartMs < blkEndMs + 10 * 60_000 && candEndMs + 10 * 60_000 > blkStartMs) {
      return true;
    }
  }
  return false;
}

function findNextAvailableRecoverySlot(params: {
  referenceDate: Date;
  durationDk: number;
  existingBlocks: Array<{ baslangicZamani: string; sureDk: number }>;
  availability?: WeeklyAvailability | null;
  preferWeekend?: boolean;
  offsetSlotIndex?: number;
}): Date {
  const { referenceDate, durationDk, existingBlocks, availability, preferWeekend = false, offsetSlotIndex = 0 } = params;
  const baseDay = new Date(referenceDate);
  baseDay.setHours(0, 0, 0, 0);

  const candidateHours = preferWeekend
    ? [14, 16, 18, 11, 20]
    : [18, 19, 17, 14, 16, 20, 11];

  const foundSlots: Date[] = [];

  for (let dayOffset = 0; dayOffset <= 7; dayOffset += 1) {
    const dayDate = new Date(baseDay);
    dayDate.setDate(baseDay.getDate() + dayOffset);
    const jsDay = dayDate.getDay(); // 0=Sun, 6=Sat
    const mondayFirstDay = (jsDay + 6) % 7;

    // İlk gün geç saatlere kadar müsait slotları kontrol et, hafta sonunu önceliklendirebilir
    const isWeekend = jsDay === 0 || jsDay === 6;
    if (preferWeekend && dayOffset < 3 && !isWeekend && availability?.musaitGunler?.length) {
      // Yine de hafta sonu yoksa düşebilmek için 2. geçişte alacağız
      continue;
    }

    for (const hour of candidateHours) {
      const candidate = new Date(dayDate);
      candidate.setHours(hour, 0, 0, 0);
      if (candidate.getTime() <= referenceDate.getTime() + 30 * 60_000) {
        continue;
      }
      if (!hasSlotCollision(candidate, durationDk, existingBlocks)) {
        const collidesWithPicked = foundSlots.some(
          (picked) => Math.abs(picked.getTime() - candidate.getTime()) < 70 * 60_000
        );
        if (!collidesWithPicked) {
          foundSlots.push(candidate);
          if (foundSlots.length > offsetSlotIndex) {
            return candidate;
          }
        }
      }
    }

    // Müsaitlik uyumu kontrolü (yalnız bilgi amaçlı)
    void mondayFirstDay;
  }

  // Fallback: herhangi bir gelecek gün saat 18:00/19:30/20:30
  for (let dayOffset = 1; dayOffset <= 9; dayOffset += 1) {
    for (const hour of [14, 18, 20, 11]) {
      const candidate = new Date(baseDay);
      candidate.setDate(baseDay.getDate() + dayOffset);
      candidate.setHours(hour, 0, 0, 0);
      if (!hasSlotCollision(candidate, durationDk, existingBlocks)) {
        const collidesWithPicked = foundSlots.some(
          (picked) => Math.abs(picked.getTime() - candidate.getTime()) < 70 * 60_000
        );
        if (!collidesWithPicked) {
          foundSlots.push(candidate);
          if (foundSlots.length > offsetSlotIndex) {
            return candidate;
          }
        }
      }
    }
  }

  const fallback = new Date(baseDay);
  fallback.setDate(baseDay.getDate() + 1 + offsetSlotIndex);
  fallback.setHours(18, 0, 0, 0);
  return fallback;
}

// =========================================================================
// ÖZELLİK 1: AKILLI TELAFİ & NET GETİRİSİ (ROI) OTOPİLOTU
// =========================================================================

export function computeSubjectRoiScores(params: {
  blocks: StudyBlock[];
  sessions: FocusSession[];
  academicState?: AcademicToolkitState | null;
  referenceDate?: Date;
}): SubjectRoiScore[] {
  const referenceDate = params.referenceDate ?? new Date();
  const blocks = params.blocks ?? [];
  const sessions = params.sessions ?? [];
  const academic = params.academicState;

  const weekAgoMs = referenceDate.getTime() - 7 * 24 * 60 * 60 * 1000;
  const recentSessions = sessions.filter((s) => {
    const ms = new Date(s.bitisZamani || s.baslangicZamani).getTime();
    return Number.isFinite(ms) && ms >= weekAgoMs;
  });
  const totalRecentMinutes = recentSessions.reduce(
    (sum, s) => sum + Math.max(0, s.gerceklesenSure || 0),
    0
  );
  const paceBoost = totalRecentMinutes >= 180 ? 1.12 : totalRecentMinutes >= 90 ? 1.0 : 0.92;

  const subjectMap = new Map<
    string,
    {
      dersAdi: string;
      konular: string[];
      missedCount: number;
      pendingMistakesCount: number;
      dueMistakesCount: number;
      examGapScore: number;
    }
  >();

  const ensureSubject = (dersAdi: string) => {
    const clean = dersAdi.trim() || 'Matematik';
    const key = normalizeTurkish(clean);
    const existing = subjectMap.get(key);
    if (existing) return existing;
    const created = {
      dersAdi: clean,
      konular: [],
      missedCount: 0,
      pendingMistakesCount: 0,
      dueMistakesCount: 0,
      examGapScore: 0,
    };
    subjectMap.set(key, created);
    return created;
  };

  for (const blk of blocks) {
    if (isMissedOrOverdueBlock(blk, referenceDate)) {
      const entry = ensureSubject(blk.dersAdi);
      entry.missedCount += 1;
      if (blk.konuNotu) entry.konular.push(blk.konuNotu);
    }
  }

  for (const card of academic?.mistakeCards ?? []) {
    if (card.stage < 3) {
      const entry = ensureSubject(card.dersAdi);
      entry.pendingMistakesCount += 1;
      if (isMistakeReviewDue(card, referenceDate)) {
        entry.dueMistakesCount += 1;
      }
      if (card.konu) entry.konular.unshift(card.konu);
    }
  }

  const examSummary = summarizeTrialExams(academic?.trialExams ?? []);
  if (examSummary.latestExam) {
    for (const row of examSummary.latestExam.dersSonuclari) {
      const entry = ensureSubject(row.dersAdi);
      const errorPenalty = row.yanlis * 0.9 + row.bos * 0.45;
      entry.examGapScore = Math.max(entry.examGapScore, Number(errorPenalty.toFixed(2)));
    }
  }

  // Eğer hiç ders birikmediyse varsayılan yüksek getirili dersler ekle
  if (subjectMap.size === 0) {
    ensureSubject('Matematik').konular.push('Temel Problemler & Hız Pekiştirme');
    ensureSubject('Fizik').konular.push('Kuvvet ve Hareket Tekrarı');
    ensureSubject('Türkçe').konular.push('Paragraf Strateji Çözümü');
  }

  const xray = analyzeFocusRhythm({ sessions, blocks });
  const xrayBySubject = new Map<string, FocusXraySubjectInsight>();
  for (const item of xray.subjectInsights) {
    xrayBySubject.set(normalizeTurkish(item.dersAdi), item);
  }

  const results: SubjectRoiScore[] = [];
  for (const [key, item] of subjectMap.entries()) {
    const rawScore =
      item.missedCount * 2.4 +
      item.dueMistakesCount * 2.2 +
      item.pendingMistakesCount * 1.1 +
      item.examGapScore * 0.45 +
      1.2;

    const roiNetPerHour = Number(Math.min(4.8, Math.max(0.7, (rawScore / 4.2) * paceBoost)).toFixed(1));
    const priorityScore = Number((rawScore * paceBoost).toFixed(2));
    const xrayInsight = xrayBySubject.get(key);
    const suggestedDurationDk = xrayInsight?.recommendedBlockDk ?? 45;

    const reasonParts: string[] = [];
    if (item.missedCount > 0) reasonParts.push(`${item.missedCount} geciken/kaçırılan blok`);
    if (item.pendingMistakesCount > 0) reasonParts.push(`${item.pendingMistakesCount} yanlış kartı`);
    if (item.examGapScore >= 2) reasonParts.push('deneme net açığı yüksek');
    if (reasonParts.length === 0) reasonParts.push('düzenli net artışı fırsatı');

    results.push({
      dersAdi: item.dersAdi,
      konu: item.konular[0] || `${item.dersAdi} Yüksek Getirili Telafi Tekrarı`,
      roiNetPerHour,
      priorityScore,
      missedCount: item.missedCount,
      pendingMistakesCount: item.pendingMistakesCount,
      examGapScore: item.examGapScore,
      suggestedDurationDk,
      reason: reasonParts.join(' · '),
    });
  }

  return results.sort((a, b) => b.priorityScore - a.priorityScore || b.roiNetPerHour - a.roiNetPerHour);
}

export function buildAutopilotRebalancePlan(params: {
  blocks: StudyBlock[];
  sessions: FocusSession[];
  academicState?: AcademicToolkitState | null;
  availability?: WeeklyAvailability | null;
  referenceDate?: Date;
}): AutopilotPlanPreview {
  const referenceDate = params.referenceDate ?? new Date();
  const blocks = params.blocks ?? [];
  const scores = computeSubjectRoiScores({
    blocks,
    sessions: params.sessions ?? [],
    academicState: params.academicState,
    referenceDate,
  });

  const missedBlocksCount = blocks.filter((b) => isMissedOrOverdueBlock(b, referenceDate)).length;
  const dueMistakesCount = (params.academicState?.mistakeCards ?? []).filter((c) =>
    isMistakeReviewDue(c, referenceDate)
  ).length;

  const topThree = scores.slice(0, 3);
  const occupiedBlocks: Array<{ baslangicZamani: string; sureDk: number }> = blocks.map((b) => ({
    baslangicZamani: b.baslangicZamani,
    sureDk: b.sureDk,
  }));

  const slots: AutopilotPlanSlot[] = [];
  for (let i = 0; i < topThree.length; i += 1) {
    const score = topThree[i];
    const slotDate = findNextAvailableRecoverySlot({
      referenceDate,
      durationDk: score.suggestedDurationDk,
      existingBlocks: occupiedBlocks,
      availability: params.availability,
      preferWeekend: i === 0,
      offsetSlotIndex: 0,
    });
    occupiedBlocks.push({
      baslangicZamani: slotDate.toISOString(),
      sureDk: score.suggestedDurationDk,
    });
    const estimatedNetGain = Number(((score.roiNetPerHour * score.suggestedDurationDk) / 60).toFixed(1));
    slots.push({
      id: `autopilot-slot-${i + 1}`,
      dersAdi: score.dersAdi,
      konuNotu: `${score.konu} (AI Telafi)`,
      baslangicZamani: slotDate.toISOString(),
      sureDk: score.suggestedDurationDk,
      molaDk: score.suggestedDurationDk <= 35 ? 5 : 10,
      roiNetPerHour: score.roiNetPerHour,
      estimatedNetGain,
      reason: score.reason,
    });
  }

  const totalEstimatedNetGain = Number(
    slots.reduce((acc, s) => acc + s.estimatedNetGain, 0).toFixed(1)
  );

  return {
    slots,
    scores,
    totalEstimatedNetGain,
    missedBlocksCount,
    dueMistakesCount,
    emptyReason: slots.length === 0 ? 'Tüm dersler dengeli görünüyor; ek telafi bloğu gerekmiyor.' : undefined,
  };
}

export function buildParentRecoveryProposal(params: {
  ogrenciUserId: number;
  blocks: Array<Pick<StudyBlock, 'blockId' | 'dersAdi' | 'baslangicZamani' | 'sureDk' | 'durum'>>;
  sessions: FocusSession[];
  academicState?: AcademicToolkitState | null;
  referenceDate?: Date;
}): ParentRecoveryProposal | null {
  const referenceDate = params.referenceDate ?? new Date();
  const normalizedBlocks: StudyBlock[] = params.blocks.map((b) => ({
    blockId: b.blockId,
    userId: params.ogrenciUserId,
    dersAdi: b.dersAdi,
    konuNotu: null,
    baslangicZamani: b.baslangicZamani,
    sureDk: b.sureDk,
    molaDk: 10,
    durum: b.durum,
    kaynak: 'kural_motoru',
  }));

  const missedBlocks = normalizedBlocks.filter((b) => isMissedOrOverdueBlock(b, referenceDate));
  if (missedBlocks.length === 0) return null;

  const scores = computeSubjectRoiScores({
    blocks: normalizedBlocks,
    sessions: params.sessions,
    academicState: params.academicState,
    referenceDate,
  });
  const top = scores[0];
  const sureDk = Math.min(60, Math.max(30, top.suggestedDurationDk || 45));

  // Bir sonraki Pazar 14:00 (veya çakışmasız ilk uygun akşam/hafta sonu) slotu
  const baseDay = new Date(referenceDate);
  baseDay.setHours(0, 0, 0, 0);
  const daysUntilSunday = (7 - baseDay.getDay()) % 7 || 7;
  const sundaySlot = new Date(baseDay);
  sundaySlot.setDate(baseDay.getDate() + daysUntilSunday);
  sundaySlot.setHours(14, 0, 0, 0);

  const chosenDate = hasSlotCollision(sundaySlot, sureDk, normalizedBlocks)
    ? findNextAvailableRecoverySlot({
        referenceDate,
        durationDk: sureDk,
        existingBlocks: normalizedBlocks,
        preferWeekend: true,
      })
    : sundaySlot;

  const dayFmt = new Intl.DateTimeFormat('tr-TR', {
    weekday: 'long',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const cleanTopic = top.konu.replace(/\s*\(AI Telafi\)\s*/gi, '').slice(0, 80);

  return {
    id: `parent-rec-${params.ogrenciUserId}-${missedBlocks.length}`,
    ogrenciUserId: params.ogrenciUserId,
    missedCount: missedBlocks.length,
    dersAdi: top.dersAdi,
    konuNotu: `${cleanTopic} · Veli Onaylı Telafi`,
    baslangicZamani: chosenDate.toISOString(),
    sureDk,
    roiNetPerHour: top.roiNetPerHour,
    summaryText: `${missedBlocks.length} blok kaçırıldı · ${dayFmt.format(chosenDate)} için ${sureDk} dk ${top.dersAdi} telafisi önerildi (+${top.roiNetPerHour} net/saat ROI)`,
  };
}

// =========================================================================
// ÖZELLİK 2: FOTOĞRAFTAN YANLIŞ KUTUSU & MÜFREDAT EŞLEŞTİRME
// =========================================================================

export function matchCurriculumTopicForMistake(
  dersAdi: string,
  konu: string,
  sinifDuzeyi?: string,
  hedefSinav?: string
): { id: string; dersAdi: string; konu: string } | null {
  const normDers = normalizeTurkish(dersAdi);
  const normKonu = normalizeTurkish(konu);
  if (!normDers && !normKonu) return null;

  const tokens = normKonu
    .split(' ')
    .filter((t) => t.length >= 3);

  const prioritizedCatalog =
    sinifDuzeyi || hedefSinav
      ? getCurriculumCatalogForProfile(sinifDuzeyi, hedefSinav).topics
      : CURRICULUM_CATALOG;

  const searchPool = [
    ...prioritizedCatalog,
    ...CURRICULUM_CATALOG.filter((t) => !prioritizedCatalog.some((p) => p.id === t.id)),
  ];

  let best: { item: (typeof CURRICULUM_CATALOG)[number]; score: number } | null = null;

  for (const topic of searchPool) {
    const topicDers = normalizeTurkish(topic.dersAdi);
    const topicKonu = normalizeTurkish(topic.konu);
    let score = 0;
    if (normDers && (topicDers.includes(normDers) || normDers.includes(topicDers))) {
      score += 5;
    } else if (normDers && topicDers !== normDers) {
      continue;
    }

    for (const token of tokens) {
      if (topicKonu.includes(token)) {
        score += 4;
      }
    }
    if (normKonu && topicKonu.includes(normKonu)) {
      score += 6;
    }

    if (score >= 7 && (!best || score > best.score)) {
      best = { item: topic, score };
    }
  }

  return best
    ? { id: best.item.id, dersAdi: best.item.dersAdi, konu: best.item.konu }
    : null;
}

const VALID_MISTAKE_REASONS: MistakeReason[] = [
  'bilgi_eksigi',
  'dikkat_hatasi',
  'zaman_yonetimi',
  'yorum_hatasi',
];

const VALID_DIFFICULTIES: MistakeDifficulty[] = ['kolay', 'orta', 'zor'];

export function parseAndValidateMistakeExtraction(
  rawJsonOrObject: string | Record<string, unknown>,
  meta: {
    sinifDuzeyi?: string;
    hedefSinav?: string;
    source: 'ai' | 'heuristic';
    modelUsed?: string;
  }
): MistakeExtractionResult {
  let parsed: Record<string, unknown>;
  if (typeof rawJsonOrObject === 'string') {
    const cleaned = rawJsonOrObject
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    parsed = JSON.parse(cleaned) as Record<string, unknown>;
  } else {
    parsed = rawJsonOrObject;
  }

  const dersAdi = String(parsed.dersAdi ?? '').trim().slice(0, 60) || 'Matematik';
  const konu = String(parsed.konu ?? '').trim().slice(0, 140) || `${dersAdi} Soru Tekrarı`;
  const rawReason = String(parsed.hataNedeni ?? '').trim() as MistakeReason;
  const hataNedeni: MistakeReason = VALID_MISTAKE_REASONS.includes(rawReason)
    ? rawReason
    : 'bilgi_eksigi';
  const rawDiff = String(parsed.zorlukSeviyesi ?? '').trim().toLowerCase() as MistakeDifficulty;
  const zorlukSeviyesi: MistakeDifficulty = VALID_DIFFICULTIES.includes(rawDiff)
    ? rawDiff
    : 'orta';
  const ipucu =
    String(parsed.ipucu ?? '').trim().slice(0, 400) ||
    'Verilen bilgileri adım adım yazıp ana formülü sorunun köküne uygula.';
  const notMetni =
    String(parsed.notMetni ?? '').trim().slice(0, 900) ||
    `${dersAdi} — ${konu}: Temel adımı kontrol ederek soruyu yeniden çöz.`;

  const match = matchCurriculumTopicForMistake(dersAdi, konu, meta.sinifDuzeyi, meta.hedefSinav);

  return {
    dersAdi,
    konu,
    hataNedeni,
    zorlukSeviyesi,
    ipucu,
    notMetni,
    matchedTopicId: match?.id ?? null,
    matchedTopicLabel: match ? `${match.dersAdi} · ${match.konu}` : null,
    source: meta.source,
    modelUsed: meta.modelUsed,
  };
}

export function buildHeuristicMistakeExtractionFromHint(params: {
  hintText?: string;
  fileName?: string;
  sinifDuzeyi?: string;
  hedefSinav?: string;
}): MistakeExtractionResult {
  const combined = `${params.hintText ?? ''} ${params.fileName ?? ''}`.trim();
  const norm = normalizeTurkish(combined);

  let dersAdi = 'Matematik';
  let konu = 'Türev ve Uygulamaları';
  let zorlukSeviyesi: MistakeDifficulty = 'orta';
  let hataNedeni: MistakeReason = 'bilgi_eksigi';
  let ipucu = 'Önce f\'(x)=0 köklerini bulup işaret tablosuyla artan/azalan aralıkları ayır.';
  let notMetni =
    'Kökleri işaret tablosuna yerleştirirken çift katlı köklerde işaretin değişmediğini unutma; ardından istenen uç değeri kontrol et.';

  if (norm.includes('fizik') || norm.includes('optik') || norm.includes('elektrik') || norm.includes('kuvvet') || norm.includes('hareket')) {
    dersAdi = 'Fizik';
    konu = norm.includes('elektrik')
      ? 'Elektrik Alan ve Manyetizma'
      : norm.includes('optik') || norm.includes('mercek')
      ? 'Optik (Aynalar ve Mercekler)'
      : 'Hareket, Kuvvet ve Newton Yasaları';
    ipucu = 'Serbest cisim diyagramı çizip net kuvvet yönünü birimlerle birlikte işaretle.';
    notMetni = 'Soruda verilen vektörel büyüklükleri bileşenlerine ayırıp işaret kuralını koruyarak denklem kur.';
  } else if (norm.includes('kimya') || norm.includes('gaz') || norm.includes('mol') || norm.includes('asit')) {
    dersAdi = 'Kimya';
    konu = norm.includes('denge') || norm.includes('asit')
      ? 'Kimyasal Tepkimelerde Denge ve Asit-Baz'
      : 'Atom Yapısı ve Mol Kavramı';
    ipucu = 'Verilen kütle ve basınç değerlerini önce mol birimine (n = m/MA) çevir.';
    notMetni = 'Tepkime denklemini denkleştirdikten sonra sınırlayıcı bileşeni belirleyip oran kur.';
  } else if (norm.includes('turkce') || norm.includes('paragraf') || norm.includes('cumle') || norm.includes('dil')) {
    dersAdi = 'Türkçe';
    konu = norm.includes('dil') || norm.includes('cumle')
      ? 'Dil Bilgisi (Yazım, Noktalama, Cümle)'
      : 'Paragraf Anlam ve Yapı Bütünlüğü';
    hataNedeni = 'yorum_hatasi';
    ipucu = 'Önce soru kökündeki olumsuz ifadeyi ("değinilmemiştir / çıkarılamaz") yuvarlak içine al.';
    notMetni = 'Paragraftaki ana düşünce cümlesini belirle; çeldiricilerdeki genelleme kelimelerini ("her zaman", "yalnızca") ele.';
  } else if (norm.includes('biyoloji') || norm.includes('hucre') || norm.includes('genetik') || norm.includes('fotosentez')) {
    dersAdi = 'Biyoloji';
    konu = norm.includes('fotosentez')
      ? 'Fotosentez ve Hücresel Solunum'
      : 'Hücre Organelleri ve Madde Geçişleri';
    ipucu = 'Aktif taşıma ve pasif geçiş arasındaki ATP kullanımı farkını kontrol et.';
    notMetni = 'Ortam yoğunluğunu (hipertonik/hipotonik) doğru belirleyip su geçiş yönünü işaretle.';
  } else if (norm.includes('integral') || norm.includes('alan')) {
    dersAdi = 'Matematik';
    konu = 'İntegral ve Alan Hesabı';
    zorlukSeviyesi = 'zor';
    ipucu = 'Eğrilerin x ekseninin altında kalan bölgesinde alanın mutlak değerini almayı unutma.';
    notMetni = 'Kesişim sınırlarını eşitleyerek belirledikten sonra üstteki fonksiyondan alttakini çıkarıp belirli integrali hesapla.';
  } else if (norm.includes('problem') || norm.includes('oran')) {
    dersAdi = 'Matematik';
    konu = 'Problemler (Oran-Orantı, Yüzde, Hareket)';
    hataNedeni = 'zaman_yonetimi';
    ipucu = 'Bilinmeyen sayısını azaltmak için başlangıç değerine 100x veya ekok katı ver.';
    notMetni = 'Metindeki zaman veya yüzde değişimlerini tek tek tabloya dökerek iki bilinmeyenli sade denklem kur.';
  }

  return parseAndValidateMistakeExtraction(
    {
      dersAdi,
      konu,
      hataNedeni,
      zorlukSeviyesi,
      ipucu,
      notMetni,
    },
    {
      sinifDuzeyi: params.sinifDuzeyi,
      hedefSinav: params.hedefSinav,
      source: 'heuristic',
    }
  );
}

// =========================================================================
// ÖZELLİK 3: KİŞİSEL "DİKKAT RÖNTGENİ" (RİTİM & YORGUNLUK HARİTASI)
// =========================================================================

const MIN_SESSIONS_FOR_XRAY = 3;

const HOUR_SLOTS = [
  { startHour: 8, endHour: 10, label: '08-10' },
  { startHour: 10, endHour: 12, label: '10-12' },
  { startHour: 12, endHour: 14, label: '12-14' },
  { startHour: 14, endHour: 16, label: '14-16' },
  { startHour: 16, endHour: 18, label: '16-18' },
  { startHour: 18, endHour: 20, label: '18-20' },
  { startHour: 20, endHour: 22, label: '20-22' },
  { startHour: 22, endHour: 24, label: '22-24' },
];

export function analyzeFocusRhythm(params: {
  sessions: FocusSession[];
  blocks: Array<Pick<StudyBlock, 'blockId' | 'dersAdi' | 'baslangicZamani' | 'sureDk'>>;
}): FocusXrayReport {
  const sessions = params.sessions ?? [];
  const blocks = params.blocks ?? [];
  const blockSubjectMap = new Map<number, string>();
  for (const b of blocks) {
    blockSubjectMap.set(b.blockId, b.dersAdi);
  }

  const bucketAccum = HOUR_SLOTS.map((slot) => ({
    slotLabel: `${String(slot.startHour).padStart(2, '0')}:00-${String(slot.endHour === 24 ? '00' : slot.endHour).padStart(2, '0')}:00`,
    startHour: slot.startHour,
    focusedMinutes: 0,
    targetMinutes: 0,
    sessionsCount: 0,
    warningCount: 0,
  }));

  const subjectAccum = new Map<
    string,
    {
      dersAdi: string;
      sessionsCount: number;
      totalFocusedMin: number;
      totalTargetMin: number;
      totalDropoffMin: number;
      totalWarnings: number;
    }
  >();

  for (const s of sessions) {
    const startDate = new Date(s.baslangicZamani);
    const hour = Number.isNaN(startDate.getTime()) ? 17 : startDate.getHours();
    const dersAdi = s.dersAdi || blockSubjectMap.get(s.blockId) || 'Genel';
    const focused = Math.max(0, s.gerceklesenSure || 0);
    const target = Math.max(15, s.hedefSureDk || 50);
    const warnings = Math.max(0, s.engellenenUygulamaSayisi || 0);
    const pauseMin = Math.max(0, s.molaVerilenDk || 0);

    // Yorgunluk düşüş dakikası tahmini: hedeflenen süreyi tamamladıysa & uyarı azsa yüksek, erken kesti veya çok uyarı/mola varsa düşüş dakikası erken
    const dropoffMin = Math.max(
      18,
      Math.min(
        target,
        Math.round(
          focused - warnings * 4 - pauseMin * 0.5 + (warnings === 0 && focused >= target ? 0 : 0)
        )
      )
    );

    const subj = subjectAccum.get(dersAdi) ?? {
      dersAdi,
      sessionsCount: 0,
      totalFocusedMin: 0,
      totalTargetMin: 0,
      totalDropoffMin: 0,
      totalWarnings: 0,
    };
    subj.sessionsCount += 1;
    subj.totalFocusedMin += focused;
    subj.totalTargetMin += target;
    subj.totalDropoffMin += dropoffMin;
    subj.totalWarnings += warnings;
    subjectAccum.set(dersAdi, subj);

    let slotIdx = HOUR_SLOTS.findIndex((sl) => hour >= sl.startHour && hour < sl.endHour);
    if (slotIdx === -1) {
      slotIdx = hour < 8 ? 0 : HOUR_SLOTS.length - 1;
    }
    bucketAccum[slotIdx].focusedMinutes += focused;
    bucketAccum[slotIdx].targetMinutes += target;
    bucketAccum[slotIdx].sessionsCount += 1;
    bucketAccum[slotIdx].warningCount += warnings;
  }

  const maxBucketMinutes = Math.max(1, ...bucketAccum.map((b) => b.focusedMinutes));
  const hourBuckets: FocusXrayHourBucket[] = bucketAccum.map((b) => {
    const completionRatio = b.targetMinutes > 0 ? Math.min(1, b.focusedMinutes / b.targetMinutes) : 0;
    const warningPenalty = b.sessionsCount > 0 ? Math.min(40, (b.warningCount / b.sessionsCount) * 14) : 0;
    const efficiencyScore =
      b.sessionsCount > 0
        ? Math.max(20, Math.min(99, Math.round(completionRatio * 96 - warningPenalty)))
        : 0;
    const rel = b.focusedMinutes / maxBucketMinutes;
    const intensity: 0 | 1 | 2 | 3 | 4 =
      b.focusedMinutes === 0 ? 0 : rel >= 0.78 ? 4 : rel >= 0.52 ? 3 : rel >= 0.25 ? 2 : 1;

    return {
      slotLabel: b.slotLabel,
      startHour: b.startHour,
      focusedMinutes: b.focusedMinutes,
      sessionsCount: b.sessionsCount,
      warningCount: b.warningCount,
      efficiencyScore,
      intensity,
    };
  });

  const subjectInsights: FocusXraySubjectInsight[] = Array.from(subjectAccum.values())
    .map((s) => {
      const avgFocusedMin = Math.round(s.totalFocusedMin / Math.max(1, s.sessionsCount));
      const avgDropoffMin = Math.round(s.totalDropoffMin / Math.max(1, s.sessionsCount));
      const rawIdeal = Math.max(25, Math.min(55, Math.round(avgDropoffMin / 5) * 5));
      const recommendedBlockDk = rawIdeal;
      const recommendedBreakDk = rawIdeal <= 35 ? 5 : 10;

      const insightText =
        s.totalWarnings >= 2 || avgDropoffMin < 40
          ? `${s.dersAdi} dersinde ortalama ${avgDropoffMin}. dakikada odağın düşüyor; senin için ideal blok: ${recommendedBlockDk} dk çalışma + ${recommendedBreakDk} dk mola.`
          : `${s.dersAdi} dersinde odak istikrarın güçlü (ortalama ${avgFocusedMin} dk); ideal blok: ${recommendedBlockDk} dk çalışma + ${recommendedBreakDk} dk mola.`;

      return {
        dersAdi: s.dersAdi,
        sessionsCount: s.sessionsCount,
        avgFocusedMin,
        avgDropoffMin,
        totalWarnings: s.totalWarnings,
        recommendedBlockDk,
        recommendedBreakDk,
        insightText,
      };
    })
    .sort((a, b) => b.sessionsCount - a.sessionsCount || b.avgFocusedMin - a.avgFocusedMin);

  const unlocked = sessions.length >= MIN_SESSIONS_FOR_XRAY;

  const activeBuckets = hourBuckets.filter((b) => b.sessionsCount > 0);
  const bestBucket =
    activeBuckets.sort(
      (a, b) =>
        b.efficiencyScore + Math.min(20, b.focusedMinutes / 6) -
        (a.efficiencyScore + Math.min(20, a.focusedMinutes / 6))
    )[0] ?? hourBuckets[5]; // varsayılan 18:00-20:00

  const primarySubject = subjectInsights[0];
  const overallSummary = unlocked
    ? primarySubject
      ? `${primarySubject.dersAdi} dersinde ortalama ${primarySubject.avgDropoffMin}. dakikada odağın düşüyor; en verimli saatin ${bestBucket.slotLabel} arası.`
      : `En verimli odak penceren ${bestBucket.slotLabel} arası (%${bestBucket.efficiencyScore} verim).`
    : `Dikkat Röntgeni için ${MIN_SESSIONS_FOR_XRAY - sessions.length} odak oturumu daha tamamla (${sessions.length}/${MIN_SESSIONS_FOR_XRAY}).`;

  const parentSummaryText = unlocked
    ? primarySubject
      ? `${primarySubject.dersAdi} dersinde ortalama ${primarySubject.avgDropoffMin}. dakikadan sonra kısa mola verimi koruyor; en verimli zaman dilimi ${bestBucket.slotLabel}.`
      : `Öğrencinin en yüksek odak verimliliği ${bestBucket.slotLabel} aralığında ölçülüyor.`
    : `Ritim haritası ${MIN_SESSIONS_FOR_XRAY}. oturum sonunda aktifleşecek.`;

  return {
    unlocked,
    sessionsCount: sessions.length,
    minSessionsRequired: MIN_SESSIONS_FOR_XRAY,
    peakWindowLabel: bestBucket.slotLabel,
    peakEfficiencyScore: bestBucket.efficiencyScore || 82,
    overallSummary,
    parentSummaryText,
    subjectInsights,
    hourBuckets,
  };
}

export function recommendIdealBlockForSubject(params: {
  dersAdi: string;
  sessions: FocusSession[];
  blocks: Array<Pick<StudyBlock, 'blockId' | 'dersAdi' | 'baslangicZamani' | 'sureDk'>>;
  profile?: Pick<UserProfile, 'oturumSuresiDk' | 'molaSuresiDk'> | null;
}): {
  sureDk: number;
  molaDk: number;
  fromXray: boolean;
  bannerText: string;
} {
  const report = analyzeFocusRhythm({ sessions: params.sessions, blocks: params.blocks });
  const targetNorm = normalizeTurkish(params.dersAdi);
  const matched = report.subjectInsights.find((i) => normalizeTurkish(i.dersAdi) === targetNorm);

  if (report.unlocked && matched) {
    return {
      sureDk: matched.recommendedBlockDk,
      molaDk: matched.recommendedBreakDk,
      fromXray: true,
      bannerText: `Senin için ideal blok: ${matched.recommendedBlockDk} dk çalışma + ${matched.recommendedBreakDk} dk mola (${matched.dersAdi} ortalama ${matched.avgDropoffMin}. dk odak eğrisi).`,
    };
  }

  if (report.unlocked && report.subjectInsights[0]) {
    const top = report.subjectInsights[0];
    return {
      sureDk: top.recommendedBlockDk,
      molaDk: top.recommendedBreakDk,
      fromXray: true,
      bannerText: `Senin için ideal blok: ${top.recommendedBlockDk} dk çalışma + ${top.recommendedBreakDk} dk mola (genel verimli pencere: ${report.peakWindowLabel}).`,
    };
  }

  const fallbackSure = params.profile?.oturumSuresiDk || 45;
  const fallbackMola = params.profile?.molaSuresiDk || 10;
  return {
    sureDk: fallbackSure,
    molaDk: fallbackMola,
    fromXray: false,
    bannerText: `Önerilen başlangıç bloğu: ${fallbackSure} dk çalışma + ${fallbackMola} dk mola (3. oturumda kişisel ritim kalibrasyonu açılır).`,
  };
}

// =========================================================================
// ÖZELLİK 4: SÖZLEŞMEYE BAĞLI ÖDÜL & SERBEST ZAMAN EKONOMİSİ
// =========================================================================

export function computeContractRewardProgress(params: {
  goalContract?: ParentGoalContract | null;
  totalFocusedMinutes: number;
  gunlukHedefDk?: number | null;
}): ContractRewardProgress {
  const contractGoal = Number(params.goalContract?.haftalikOdakHedefDk);
  const targetDk =
    Number.isFinite(contractGoal) && contractGoal > 0
      ? Math.round(contractGoal)
      : Math.max(120, Math.round((params.gunlukHedefDk || 150) * 7));
  const actualDk = Math.max(0, Math.round(params.totalFocusedMinutes || 0));
  const remainingDk = Math.max(0, targetDk - actualDk);
  const pct = Math.min(100, Math.max(0, Math.round((actualDk / Math.max(1, targetDk)) * 100)));
  const isGoalReached = actualDk >= targetDk;
  const odulHedefi =
    String(params.goalContract?.odulHedefi ?? '').trim() ||
    'Hafta sonu 2 saat serbest zaman / film keyfi';
  const odulTeslimEdildi = Boolean(params.goalContract?.odulTeslimEdildi);
  const odulTeslimTarihi = params.goalContract?.odulTeslimTarihi ?? null;

  return {
    targetDk,
    actualDk,
    remainingDk,
    pct,
    isGoalReached,
    odulHedefi,
    odulTeslimEdildi,
    odulTeslimTarihi,
    canParentDeliver: isGoalReached && !odulTeslimEdildi,
  };
}

export function validateGoalContractInput(params: {
  haftalikOdakHedefDk: number;
  haftalikBlokHedef: number;
  odulHedefi?: string | null;
}): { ok: boolean; error?: string } {
  const dk = Number(params.haftalikOdakHedefDk);
  const blok = Number(params.haftalikBlokHedef);
  if (!Number.isFinite(dk) || dk < 60 || dk > 4200) {
    return { ok: false, error: 'Haftalık odak hedefi 60 ile 4200 dakika arasında olmalıdır.' };
  }
  if (!Number.isFinite(blok) || blok < 1 || blok > 70) {
    return { ok: false, error: 'Haftalık blok hedefi 1 ile 70 arasında olmalıdır.' };
  }
  const odul = String(params.odulHedefi ?? '').trim();
  if (params.odulHedefi !== undefined && odul.length < 3) {
    return {
      ok: false,
      error: 'Haftalık ödül / serbest zaman hedefi boş bırakılamaz (en az 3 karakter).',
    };
  }
  if (odul.length > 140) {
    return {
      ok: false,
      error: 'Ödül / serbest zaman hedefi en fazla 140 karakter olabilir.',
    };
  }
  return { ok: true };
}

export function buildMicroInterventionAssignmentDraft(
  item: TeacherMicroIntervention,
  referenceDate: Date = new Date()
): {
  grupId: number;
  baslik: string;
  aciklama: string;
  sonTarih: string;
} {
  const due = new Date(referenceDate);
  due.setDate(due.getDate() + 3);
  due.setHours(21, 0, 0, 0);
  const studentsText =
    item.studentNames.length > 0 ? `Öncelikli grup: ${item.studentNames.join(', ')}. ` : '';
  return {
    grupId: item.grupId,
    baslik: `${item.dersAdi} Telafi Testi: ${item.konu}`.slice(0, 120),
    aciklama: `${studentsText}Ortak Yanlış Kutusu kümesinde tespit edilen "${item.konu}" kazanımı için ${item.recommendedDurationDk} dk odaklı mini telafi testi ve çözüm yüklemesi.`.slice(
      0,
      600
    ),
    sonTarih: due.toISOString(),
  };
}

export function checkGoalReachedTransition(params: {
  prevMinutes: number;
  nextMinutes: number;
  weeklyTargetDk: number;
}): boolean {
  return (
    params.weeklyTargetDk > 0 &&
    params.prevMinutes < params.weeklyTargetDk &&
    params.nextMinutes >= params.weeklyTargetDk
  );
}
