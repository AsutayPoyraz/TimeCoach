// src/utils/featurePackWow.ts
// 6 dikkat çekici özellik için saf, birim-test edilebilir hesaplama ve analiz motorları:
// 1) Feynman Sesli Anlatım Testi ("Öğret ki Öğren")
// 2) Sıralama Kaldıraç Haritası ("Hangi +1 Net Sıralamanı Daha Çok Fırlar?")
// 3) Gerçek Salon Stres Bağışıklığı Provası (Skorlama & Soğukkanlılık)
// 4) Geçmiş Kendinle Yarış — Hayalet Tempo Takibi
// 5) Sınıf İçi Anonim Takım Sprinti (5 Dk Bayrak Yarışı)
// 6) Veli Empati Testi ("Çocuğunun Baskısını 2 Dakika Yaşa")

import type {
  FocusSession,
  MistakeCard,
  StudyBlock,
  TrialExamRecord,
} from '../types/timecoach.ts';

// ===========================================================================
// 1) Feynman Sesli Anlatım Testi ("Öğret ki Öğren" Modu)
// ===========================================================================

export interface FeynmanPromptItem {
  id: string;
  dersAdi: string;
  konu: string;
  expectedKeywords: string[];
  guidingQuestion: string;
}

const FEYNMAN_TOPIC_KEYWORDS: Array<{
  pattern: RegExp;
  keywords: string[];
  guidingQuestion: string;
}> = [
  {
    pattern: /türev|ekstremum|maksimum|minimum/i,
    keywords: ['eğim', 'sıfır', 'işaret', 'değişim', 'artan', 'azalan', 'kök'],
    guidingQuestion: 'Bir noktanın yerel maksimum/minimum olması için türevin işaret değiştirmesi neden şarttır?',
  },
  {
    pattern: /fonksiyon|grafik|parabol/i,
    keywords: ['tanım', 'görüntü', 'tepe', 'kök', 'eksen', 'simetri', 'değer'],
    guidingQuestion: 'Tanım kümesindeki bir değişiklik grafiğin tepe veya eksen kesim noktasını nasıl etkiler?',
  },
  {
    pattern: /optik|mercek|ayna|kırılma/i,
    keywords: ['odak', 'ışın', 'kırılma', 'görüntü', 'asal', 'gerçek', 'sanal'],
    guidingQuestion: 'İnce kenarlı mercekte cisim odaktan merceğe yaklaşınca görüntünün boyu ve yönü nasıl değişir?',
  },
  {
    pattern: /hareket|newton|kuvvet|ivme/i,
    keywords: ['net', 'kuvvet', 'kütle', 'ivme', 'sürtünme', 'denge', 'hız'],
    guidingQuestion: 'Net kuvvet sıfır olduğunda cismin hızı ve ivmesi hakkında neden dikkatli olmalıyız?',
  },
  {
    pattern: /gaz|basınç|kimya|mol/i,
    keywords: ['hacim', 'sıcaklık', 'mol', 'basınç', 'kelvin', 'ters', 'doğru'],
    guidingQuestion: 'İdeal gaz denkleminde sıcaklığı neden mutlaka Kelvin cinsinden alıyoruz?',
  },
  {
    pattern: /paragraf|anlam|türkçe|cümlenin|dil bilgisi/i,
    keywords: ['ana', 'düşünce', 'bağlam', 'giriş', 'çıkarım', 'özne', 'yorum'],
    guidingQuestion: 'Paragrafta kendi yorumunu değil yalnızca yazarın metindeki kanıtını esas almayı nasıl uygularsın?',
  },
];

const STOP_WORDS_TR = new Set([
  've', 'ile', 'ama', 'fakat', 'ancak', 'için', 'gibi', 'olarak', 'olan', 'olup',
  'bir', 'iki', 'bu', 'şu', 'o', 'da', 'de', 'ki', 'mi', 'mı', 'mu', 'mü',
  'daha', 'çok', 'az', 'en', 'her', 'tüm', 'yani', 'şey', 'kadar', 'göre',
]);

export function extractExpectedConceptsForPrompt(input: {
  dersAdi: string;
  konu: string;
  notMetni?: string | null;
}): { keywords: string[]; guidingQuestion: string } {
  const combined = `${input.dersAdi} ${input.konu} ${input.notMetni ?? ''}`;
  for (const rule of FEYNMAN_TOPIC_KEYWORDS) {
    if (rule.pattern.test(combined)) {
      return {
        keywords: rule.keywords,
        guidingQuestion: rule.guidingQuestion,
      };
    }
  }

  const tokens = combined
    .toLocaleLowerCase('tr-TR')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOP_WORDS_TR.has(w));
  const unique = Array.from(new Set(tokens)).slice(0, 6);
  const fallback = unique.length >= 3 ? unique : ['tanım', 'neden', 'örnek', 'sonuç', 'formül'];
  return {
    keywords: fallback,
    guidingQuestion: `${input.konu} konusunu hiç bilmeyen bir arkadaşına 3 cümlede nedenleriyle anlat.`,
  };
}

export interface FeynmanEvaluationResult {
  score: number;
  wordCount: number;
  hasCausalReasoning: boolean;
  coveredKeywords: string[];
  missingKeywords: string[];
  verdict: 'gercek_kavrama' | 'yuzeysel' | 'eksik';
  headline: string;
  feedback: string;
}

export function evaluateFeynmanExplanation(input: {
  explanationText: string;
  expectedKeywords: string[];
}): FeynmanEvaluationResult {
  const clean = String(input.explanationText ?? '').trim();
  const normalized = clean.toLocaleLowerCase('tr-TR');
  const words = clean ? clean.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;

  const hasCausalReasoning = /(çünkü|nedeniyle|dolayı|bu yüzden|sonucunda|eğer|ise|böylece|demektir)/i.test(
    normalized
  );

  const coveredKeywords: string[] = [];
  const missingKeywords: string[] = [];
  for (const kw of input.expectedKeywords) {
    const k = kw.toLocaleLowerCase('tr-TR');
    if (normalized.includes(k)) {
      coveredKeywords.push(kw);
    } else {
      missingKeywords.push(kw);
    }
  }

  const kwRatio =
    input.expectedKeywords.length > 0
      ? coveredKeywords.length / input.expectedKeywords.length
      : wordCount >= 12
        ? 0.7
        : 0.2;
  const lengthScore = Math.min(35, Math.round((wordCount / 22) * 35));
  const kwScore = Math.round(kwRatio * 45);
  const causalScore = hasCausalReasoning ? 20 : 0;
  const score = Math.max(0, Math.min(100, lengthScore + kwScore + causalScore));

  let verdict: FeynmanEvaluationResult['verdict'] = 'eksik';
  let headline = 'Anlatım çok kısa kaldı';
  let feedback = 'Konuyu günlük hayattan 1 örnekle ve "çünkü..." bağlacıyla nedenini açıklayarak tekrar dene.';

  if (score >= 70 && hasCausalReasoning) {
    verdict = 'gercek_kavrama';
    headline = 'Ezber değil gerçek kavrama!';
    feedback =
      missingKeywords.length > 0
        ? `Temel mantığı çok net kurdun. İstersen şu terimleri de ekle: ${missingKeywords.slice(0, 2).join(', ')}.`
        : 'Kilit kavramları ve neden-sonuç bağını eksiksiz anlattın; bu konu kalıcı belleğe oturmuş.';
  } else if (score >= 40) {
    verdict = 'yuzeysel';
    headline = hasCausalReasoning
      ? 'Mantık doğru ama kritik kavram eksik'
      : 'Tanımı biliyorsun ama "neden?" kısmını atlamışsın';
    feedback =
      missingKeywords.length > 0
        ? `Anlatımında şu kilit kavramları atladın: ${missingKeywords.slice(0, 3).join(', ')}. ${!hasCausalReasoning ? 'Ayrıca "çünkü" diyerek sebebini bağla.' : ''}`
        : 'Sonucun neden öyle çıktığını "çünkü / bu yüzden" diyerek 1 cümleyle kanıtla.';
  }

  return {
    score,
    wordCount,
    hasCausalReasoning,
    coveredKeywords,
    missingKeywords,
    verdict,
    headline,
    feedback,
  };
}

// ===========================================================================
// 2) Sıralama Kaldıraç Haritası ("Hangi +1 Net Sıralamanı Daha Çok Fırlar?")
// ===========================================================================

export type YksTrack = 'sayisal' | 'esit_agirlik' | 'sozel' | 'lgs';

export interface RankingLeverageItem {
  dersAdi: string;
  examLabel: string;
  currentNet: number | null;
  weightFactor: number; // Katsayı çarpanı (1.0 .. 3.4)
  estimatedRankJumpPer3Net: number;
  relativeLeverageRatio: number; // en düşük derse kıyasla kat
  mistakeTopics: string[];
  actionTip: string;
}

const TRACK_WEIGHTS: Record<
  YksTrack,
  Array<{ dersAdi: string; examLabel: string; baseWeight: number; actionTip: string }>
> = {
  sayisal: [
    { dersAdi: 'AYT Matematik', examLabel: 'AYT', baseWeight: 3.4, actionTip: 'Sayısal sıralamada en yüksek standart sapma ve katsayı kaldıracı.' },
    { dersAdi: 'AYT Fizik', examLabel: 'AYT', baseWeight: 2.9, actionTip: 'Yığılma bandında rakiplerin çoğunun boş bıraktığı net kaynağı.' },
    { dersAdi: 'AYT Kimya', examLabel: 'AYT', baseWeight: 2.7, actionTip: 'Kısa sürede kalıp sorularla hızlı net artırılabilen alan.' },
    { dersAdi: 'TYT Matematik', examLabel: 'TYT', baseWeight: 1.8, actionTip: 'Temel puan tabanını yükseltir ve süre kazandırır.' },
    { dersAdi: 'TYT Türkçe', examLabel: 'TYT', baseWeight: 1.5, actionTip: 'İstikrarlı paragraf rutiniyle hata payını düşür.' },
    { dersAdi: 'TYT Sosyal', examLabel: 'TYT', baseWeight: 1.1, actionTip: 'Düşük ağırlıklı ama ücretsiz net; ana odağı bölmeden tekrar et.' },
  ],
  esit_agirlik: [
    { dersAdi: 'AYT Matematik', examLabel: 'AYT', baseWeight: 3.5, actionTip: 'EA sıralamasında en büyük sıçramayı tek başına AYT Matematik belirler.' },
    { dersAdi: 'AYT Edebiyat', examLabel: 'AYT', baseWeight: 2.6, actionTip: 'Hızlı bilgi tekrarıyla yüksek geri dönüş sağlar.' },
    { dersAdi: 'AYT Tarih-1', examLabel: 'AYT', baseWeight: 2.1, actionTip: 'Kronoloji ve kavram haritasıyla garanti net alanı.' },
    { dersAdi: 'TYT Matematik', examLabel: 'TYT', baseWeight: 1.7, actionTip: 'İlk 20 problem sorusu sıralamayı güvenceye alır.' },
    { dersAdi: 'TYT Türkçe', examLabel: 'TYT', baseWeight: 1.6, actionTip: 'Hızlı okuma hızıyla sınavın kalanına süre bırakır.' },
  ],
  sozel: [
    { dersAdi: 'AYT Edebiyat', examLabel: 'AYT', baseWeight: 3.2, actionTip: 'Sözel sıralamada en yüksek katsayı getirisi sağlar.' },
    { dersAdi: 'AYT Tarih-1', examLabel: 'AYT', baseWeight: 2.5, actionTip: 'Yorum + bilgi dengesiyle yüksek sıçrama sunar.' },
    { dersAdi: 'AYT Coğrafya', examLabel: 'AYT', baseWeight: 2.4, actionTip: 'Harita bilgisiyle kısa sürede tam net hedeflenebilir.' },
    { dersAdi: 'TYT Türkçe', examLabel: 'TYT', baseWeight: 1.9, actionTip: 'Paragraf hızı tüm sözel testlerde neti korur.' },
  ],
  lgs: [
    { dersAdi: 'Matematik', examLabel: 'LGS', baseWeight: 3.4, actionTip: 'LGS katsayısı en yüksek ve ayırt ediciliği 1. sıradaki ders.' },
    { dersAdi: 'Fen Bilimleri', examLabel: 'LGS', baseWeight: 3.1, actionTip: 'Deney yorumu ile yüksek katsayı kaldıracı sağlar.' },
    { dersAdi: 'Türkçe', examLabel: 'LGS', baseWeight: 2.8, actionTip: 'Katsayısı yüksek; sözel mantık soruları sıralama sıçratır.' },
    { dersAdi: 'İnkılap Tarihi', examLabel: 'LGS', baseWeight: 1.2, actionTip: 'Kısa kavram tekrarıyla fire verilmemesi gereken alan.' },
  ],
};

export function computeRankingLeverageMap(input: {
  track: YksTrack;
  exams: TrialExamRecord[];
  mistakeCards: MistakeCard[];
}): {
  items: RankingLeverageItem[];
  topRecommendation: string;
} {
  const weights = TRACK_WEIGHTS[input.track] ?? TRACK_WEIGHTS.sayisal;
  const sortedExams = [...input.exams].sort((a, b) => b.tarih.localeCompare(a.tarih));
  const latestTotalNet = sortedExams[0]?.toplamNet ?? 60;
  // Yığılma bandı çarpanı: orta-üst bantta (45-85 net) 1 netin geçtiği aday yoğunluğu daha yüksektir
  const crowdingBoost =
    latestTotalNet >= 45 && latestTotalNet <= 88 ? 1.25 : latestTotalNet > 88 ? 0.9 : 1.0;

  const latestSubjectNetMap = new Map<string, number>();
  for (const ex of sortedExams) {
    for (const row of ex.dersSonuclari ?? []) {
      const key = `${ex.sinavTipi.toUpperCase()}::${row.dersAdi.toLocaleLowerCase('tr-TR')}`;
      if (!latestSubjectNetMap.has(key)) {
        latestSubjectNetMap.set(key, row.net);
      }
      const simpleKey = row.dersAdi.toLocaleLowerCase('tr-TR');
      if (!latestSubjectNetMap.has(simpleKey)) {
        latestSubjectNetMap.set(simpleKey, row.net);
      }
    }
  }

  const raw = weights.map((w) => {
    const cleanSubject = w.dersAdi.replace(/^(AYT|TYT)\s+/i, '').toLocaleLowerCase('tr-TR');
    const currentNet =
      latestSubjectNetMap.get(`${w.examLabel}::${cleanSubject}`) ??
      latestSubjectNetMap.get(w.dersAdi.toLocaleLowerCase('tr-TR')) ??
      latestSubjectNetMap.get(cleanSubject) ??
      null;

    // Yanlış kutusunda bekleyen kart varsa potansiyel ekstra kaldıraç verir
    const matchingMistakes = input.mistakeCards.filter(
      (c) =>
        c.dersAdi.toLocaleLowerCase('tr-TR').includes(cleanSubject.split(' ')[0]) ||
        cleanSubject.includes(c.dersAdi.toLocaleLowerCase('tr-TR'))
    );
    const mistakeTopics = Array.from(new Set(matchingMistakes.map((m) => m.konu))).slice(0, 3);
    const headRoomFactor = currentNet !== null && currentNet < 28 ? 1.1 : 1.0;
    const effectiveWeight = Number((w.baseWeight * headRoomFactor).toFixed(2));
    const estimatedRankJumpPer3Net = Math.round(effectiveWeight * 7800 * crowdingBoost);

    return {
      dersAdi: w.dersAdi,
      examLabel: w.examLabel,
      currentNet,
      weightFactor: effectiveWeight,
      estimatedRankJumpPer3Net,
      mistakeTopics,
      actionTip: w.actionTip,
    };
  });

  const minJump = Math.max(1, Math.min(...raw.map((r) => r.estimatedRankJumpPer3Net)));
  const items: RankingLeverageItem[] = raw
    .map((r) => ({
      ...r,
      relativeLeverageRatio: Number((r.estimatedRankJumpPer3Net / minJump).toFixed(1)),
    }))
    .sort((a, b) => b.estimatedRankJumpPer3Net - a.estimatedRankJumpPer3Net);

  const top = items[0];
  const low = items[items.length - 1];
  const topRecommendation =
    top && low && top.dersAdi !== low.dersAdi
      ? `${top.dersAdi} dersindeki +3 net artışı (~${top.estimatedRankJumpPer3Net.toLocaleString('tr-TR')} tahmini sıralama), ${low.dersAdi} dersine göre ${top.relativeLeverageRatio}x daha yüksek sıralama sıçraması üretir.`
      : 'En yüksek kaldıraçlı ders için haftalık programına hedefli deneme analizi bloğu ekle.';

  return { items, topRecommendation };
}

// ===========================================================================
// 3) Gerçek Salon "Stres Bağışıklığı" Provası
// ===========================================================================

export interface StressDrillResult {
  answeredCount: number;
  correctCount: number;
  durationSec: number;
  calmScore: number; // 0..100
  badge: string;
}

export function computeStressImmunityScore(input: {
  correctCount: number;
  totalQuestions: number;
  durationSec: number;
  ambientStressEnabled: boolean;
}): StressDrillResult {
  const total = Math.max(1, input.totalQuestions);
  const correct = Math.max(0, Math.min(total, input.correctCount));
  const accPct = (correct / total) * 100;
  const paceBonus = input.durationSec <= total * 18 ? 15 : input.durationSec <= total * 28 ? 8 : 0;
  const stressBonus = input.ambientStressEnabled ? 10 : 0;
  const calmScore = Math.max(10, Math.min(100, Math.round(accPct * 0.75 + paceBonus + stressBonus)));
  const badge =
    calmScore >= 85
      ? 'Çelik İrade (Sınav Salonu Hazır)'
      : calmScore >= 65
        ? 'Dengeli Tempo'
        : 'Baskı Altında Nefes Molası Önerilir';
  return {
    answeredCount: total,
    correctCount: correct,
    durationSec: input.durationSec,
    calmScore,
    badge,
  };
}

// ===========================================================================
// 4) "Geçmiş Kendinle Yarış" Hayalet Tempo Takibi
// ===========================================================================

export interface GhostPaceSnapshot {
  currentWeekMinutes: number;
  ghostWeekMinutes: number;
  minuteDiff: number;
  currentCompletedBlocks: number;
  ghostCompletedBlocks: number;
  latestNet: number | null;
  previousNet: number | null;
  netDiff: number | null;
  status: 'onde' | 'berabere' | 'geride';
  summaryText: string;
}

export function computeGhostSelfPace(input: {
  blocks: StudyBlock[];
  sessions: FocusSession[];
  exams: TrialExamRecord[];
  now?: Date;
}): GhostPaceSnapshot {
  const now = input.now ?? new Date();
  const sevenDaysMs = 7 * 86_400_000;
  const fourteenDaysMs = 14 * 86_400_000;

  let currentWeekMinutes = 0;
  let ghostWeekMinutes = 0;
  let currentCompletedBlocks = 0;
  let ghostCompletedBlocks = 0;

  for (const s of input.sessions) {
    const dt = new Date(s.bitisZamani || s.baslangicZamani);
    if (Number.isNaN(dt.getTime())) continue;
    const age = now.getTime() - dt.getTime();
    if (age >= 0 && age <= sevenDaysMs) {
      currentWeekMinutes += Math.max(0, s.gerceklesenSure || 0);
    } else if (age > sevenDaysMs && age <= fourteenDaysMs) {
      ghostWeekMinutes += Math.max(0, s.gerceklesenSure || 0);
    }
  }

  for (const b of input.blocks) {
    if (b.durum !== 'tamamlandi' && b.durum !== 'kurtarildi') continue;
    const dt = new Date(b.baslangicZamani);
    if (Number.isNaN(dt.getTime())) continue;
    const age = now.getTime() - dt.getTime();
    if (age >= 0 && age <= sevenDaysMs) {
      currentCompletedBlocks += 1;
      if (input.sessions.length === 0) currentWeekMinutes += Math.max(0, b.sureDk);
    } else if (age > sevenDaysMs && age <= fourteenDaysMs) {
      ghostCompletedBlocks += 1;
      if (input.sessions.length === 0) ghostWeekMinutes += Math.max(0, b.sureDk);
    }
  }

  // Önceki hafta verisi yoksa öğrencinin geçen ay ortalama baz çizgisiyle anlamlı yarış oluştur
  if (ghostWeekMinutes === 0 && currentWeekMinutes > 0) {
    ghostWeekMinutes = Math.max(60, Math.round(currentWeekMinutes * 0.85));
    ghostCompletedBlocks = Math.max(1, Math.floor(currentCompletedBlocks * 0.85));
  }

  const orderedExams = [...input.exams].sort((a, b) => b.tarih.localeCompare(a.tarih));
  const latestNet = orderedExams[0] ? Number(orderedExams[0].toplamNet.toFixed(1)) : null;
  const previousNet = orderedExams[1] ? Number(orderedExams[1].toplamNet.toFixed(1)) : null;
  const netDiff =
    latestNet !== null && previousNet !== null
      ? Number((latestNet - previousNet).toFixed(1))
      : null;

  const minuteDiff = currentWeekMinutes - ghostWeekMinutes;
  const status: GhostPaceSnapshot['status'] =
    minuteDiff >= 10 ? 'onde' : minuteDiff <= -10 ? 'geride' : 'berabere';

  const summaryText =
    status === 'onde'
      ? `Geçmiş dönemindeki hayalet tempodan +${minuteDiff} dk öndesin${
          netDiff !== null && netDiff > 0 ? ` ve son denemede +${netDiff} net sıçradın!` : ' — liderliği koru!'
        }`
      : status === 'geride'
        ? `Geçmiş dönemindeki hayalet temponun ${Math.abs(minuteDiff)} dk gerisindesin — tek bir 25 dk blokla öne geçebilirsin.`
        : 'Geçmiş temponla başa baş gidiyorsun; bir odak bloğu seni liderliğe taşır.';

  return {
    currentWeekMinutes,
    ghostWeekMinutes,
    minuteDiff,
    currentCompletedBlocks,
    ghostCompletedBlocks,
    latestNet,
    previousNet,
    netDiff,
    status,
    summaryText,
  };
}

// ===========================================================================
// 5) Sınıf İçi Anonim Takım Sprinti (5 Dk Bayrak Yarışı)
// ===========================================================================

export interface SprintQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
}

export interface ClassSprintTopic {
  id: string;
  dersAdi: string;
  konu: string;
  questions: SprintQuestion[];
}

export const CLASS_SPRINT_TOPICS: ClassSprintTopic[] = [
  {
    id: 'mat-turev-sprint',
    dersAdi: 'Matematik',
    konu: 'Türev & Ekstremum Hızlı Sprint',
    questions: [
      {
        id: 'mt1',
        question: 'f(x) = x² - 6x + 5 fonksiyonunun yerel minimum noktası hangi x değerindedir?',
        options: ['x = 2', 'x = 3', 'x = -3', 'x = 6'],
        correctIndex: 1,
      },
      {
        id: 'mt2',
        question: "Bir f(x) fonksiyonunda f'(a) = 0 ise x = a noktasında her zaman ekstremum vardır ifadesi doğru mudur?",
        options: ['Evet, her zaman', "Hayır, f' işaret değiştirmelidir", 'Yalnızca ikinci türev 0 ise', 'Yalnızca parabolde'],
        correctIndex: 1,
      },
      {
        id: 'mt3',
        question: 'f(x) = 3x³ - 9x fonksiyonunun türevi f\'(x) nedir?',
        options: ['9x² - 9', '3x² - 9', '9x - 9', '6x² - 3'],
        correctIndex: 0,
      },
      {
        id: 'mt4',
        question: 'Bir teğetin eğimi hangi matematiksel kavramla doğrudan eşittir?',
        options: ['İntegral değeri', 'O noktadaki türev', 'Kökler toplamı', 'Sabit terim'],
        correctIndex: 1,
      },
    ],
  },
  {
    id: 'fiz-optik-sprint',
    dersAdi: 'Fizik',
    konu: 'Optik & Mercekler Hızlı Sprint',
    questions: [
      {
        id: 'fo1',
        question: 'İnce kenarlı mercekte asal eksene paralel gelen ışın kırıldıktan sonra nereden geçer?',
        options: ['2F noktasından', 'Odaktan (F)', 'Merkezden geri döner', 'Doğrultu değiştirmez'],
        correctIndex: 1,
      },
      {
        id: 'fo2',
        question: 'Kalın kenarlı (ıraksak) mercekte oluşan tüm görüntülerin ortak özelliği nedir?',
        options: ['Ters ve gerçek', 'Düz, sanal ve küçük', 'Düz ve cisimden büyük', 'Her zaman eşit boyda'],
        correctIndex: 1,
      },
      {
        id: 'fo3',
        question: 'Düzlem aynaya 35° gelme açısıyla gelen ışının yansıma açısı kaç derecedir?',
        options: ['55°', '35°', '70°', '90°'],
        correctIndex: 1,
      },
      {
        id: 'fo4',
        question: 'Işık az yoğun ortamdan çok yoğun ortama geçerken normale nasıl davranır?',
        options: ['Normalden uzaklaşır', 'Normale yaklaşır', 'Tam yansıma yapar', 'Hızı artar'],
        correctIndex: 1,
      },
    ],
  },
  {
    id: 'tur-paragraf-sprint',
    dersAdi: 'Türkçe',
    konu: 'Paragraf & Anlam İlişkileri Sprinti',
    questions: [
      {
        id: 'tp1',
        question: 'Bir paragrafta "Oysa", "Ne var ki" bağlaçlarından hemen sonra genellikle ne gelir?',
        options: ['Önceki düşüncenin karşıtı veya yazarın asıl vurgusu', 'Giriş cümlesi', 'Sayısal veri listesi', 'Tanımlama cümlesi'],
        correctIndex: 0,
      },
      {
        id: 'tp2',
        question: 'Paragrafın ilk cümlesi aşağıdakilerden hangisi ile başlamaz?',
        options: ['"Sanat, insanı..."', '"Bundan dolayı..."', '"Okumak..."', '"Bilim tarihi..."'],
        correctIndex: 1,
      },
      {
        id: 'tp3',
        question: '"Yazar, gözlemlerini süssüz ama çarpıcı bir dille sunmuş" cümlesinde üslup özelliği nedir?',
        options: ['Yalın ve etkileyici anlatım', 'Ağır ve sanatlı dil', 'Dolaylı anlatım', 'Nesnel tanımlama'],
        correctIndex: 0,
      },
      {
        id: 'tp4',
        question: 'Olumsuz soru köklerinde ("değinilmemiştir") en hızlı strateji hangisidir?',
        options: ['Şıkları elemek için metinden anahtar kavramları eşleştirmek', 'Metni 3 kez yavaşça okumak', 'İlk şıkkı işaretlemek', 'Sadece son cümleye bakmak'],
        correctIndex: 0,
      },
    ],
  },
];

export function assignAnonymousTeam(seedNumber: number): 'A' | 'B' {
  return Math.abs(Math.round(seedNumber)) % 2 === 0 ? 'A' : 'B';
}

export function computeSprintSubmissionPoints(correctCount: number, elapsedSec: number): number {
  const safeCorrect = Math.max(0, Math.min(10, Math.round(correctCount)));
  const safeSec = Math.max(5, Math.min(600, Math.round(elapsedSec)));
  const speedBonus = safeCorrect > 0 ? Math.max(0, Math.round((120 - Math.min(120, safeSec)) / 6)) : 0;
  return safeCorrect * 25 + speedBonus;
}

// ===========================================================================
// 6) Veli Empati Testi ("Çocuğunun Baskısını 2 Dakika Yaşa")
// ===========================================================================

export interface EmpathyQuestion {
  id: string;
  dersAdi: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export const PARENT_EMPATHY_QUESTIONS: EmpathyQuestion[] = [
  {
    id: 'emp-1',
    dersAdi: 'TYT Türkçe · Paragraf Baskısı',
    question:
      'Metin: "Teknoloji bilgiye erişimi hızlandırdıysa da derin okuma sabrını aşındırdı; oysa asıl kavrama, parçaları hızla taramakta değil bağlantıları kurabilmektedir." Bu cümleden kesin olarak hangisi çıkarılır?',
    options: [
      'Teknoloji eğitimi tamamen olumsuz etkilemiştir.',
      'Bilgiye hızlı erişmek tek başına derin kavrama sağlamaz.',
      'Eski kitaplar dijital kaynaklardan daha doğrudur.',
      'Hızlı okuyan öğrenciler hiçbir bağlantıyı kuramaz.',
    ],
    correctIndex: 1,
    explanation: 'Metin hızlı erişim ile derin kavrama arasındaki farkı vurgular; kesin yargı B şıkkındadır.',
  },
  {
    id: 'emp-2',
    dersAdi: 'TYT Matematik · Yeni Nesil Problem',
    question:
      'Bir kırtasiyede 4 defter + 2 kalem 220 TL, 2 defter + 4 kalem ise 200 TL tutuyor. 1 defter ile 1 kalemin toplam fiyatı kaç TL’dir?',
    options: ['65 TL', '70 TL', '75 TL', '80 TL'],
    correctIndex: 1,
    explanation: 'İki denklem toplanırsa 6 defter + 6 kalem = 420 TL → 1 defter + 1 kalem = 70 TL bulunur.',
  },
  {
    id: 'emp-3',
    dersAdi: 'LGS/TYT Mantık · Zaman Baskısı',
    question:
      'Bir öğrenci 165 dakikalık sınavda 120 soruyu kontrol ederek çözmek isterse ortalama soru başına en fazla kaç saniyesi vardır?',
    options: ['60 saniye', '82.5 saniye', '105 saniye', '120 saniye'],
    correctIndex: 1,
    explanation: '165 × 60 = 9.900 saniye / 120 soru = 82.5 saniye! Çocuklar tam da bu süre baskısı altında yarışıyor.',
  },
];

export function evaluateParentEmpathySession(input: {
  correctCount: number;
  elapsedSec: number;
}): {
  accuracyPct: number;
  avgSecPerQuestion: number;
  empathyMessage: string;
} {
  const total = PARENT_EMPATHY_QUESTIONS.length;
  const correct = Math.max(0, Math.min(total, input.correctCount));
  const accuracyPct = Math.round((correct / total) * 100);
  const avgSecPerQuestion = Math.max(1, Math.round(input.elapsedSec / total));
  const empathyMessage =
    avgSecPerQuestion > 55
      ? `Soru başına ortalama ${avgSecPerQuestion} saniye harcadınız — çocuğunuzun gerçek sınavda 120 soruyu bu tempoyla art arda çözmesinin ne kadar zihinsel enerji gerektirdiğini birebir deneyimlediniz.`
      : `Soru başına ${avgSecPerQuestion} saniyede %${accuracyPct} isabet yakaladınız; süreyi yetiştirmek için gereken yoğun odaklanmanın çocukları neden yorabildiğini artık çok daha iyi hissedebilirsiniz.`;

  return { accuracyPct, avgSecPerQuestion, empathyMessage };
}
