// src/lib/aiV2Schemas.ts
// Tüm v2 AI yanıtları için strict runtime type guard doğrulayıcıları (zero `any`)
// ve ağ/kota hatalarında zarif kural tabanlı fallback üreticileri.

import type {
  ExitTicketPayload,
  ExitTicketQuestion,
  MicroStartStep,
  ParsedExamScheduleItem,
  ProofQuizQuestionItem,
  RemedialPackagePayload,
  RescuedBlockSuggestion,
  StudyBlock,
  TwinQuestionItem,
} from '../types/timecoach';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asNonEmptyString(value: unknown, fallback = ''): string {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : fallback;
}

function asBoundedNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

// 1. Exam Scanner Contract & Guard
export interface ExamScannerResponsePayload {
  exams: ParsedExamScheduleItem[];
  source: 'ai' | 'fallback';
  warning?: string;
}

export function validateExamScannerJson(raw: unknown): ParsedExamScheduleItem[] | null {
  if (!isRecord(raw) || !Array.isArray(raw.exams)) return null;
  const items: ParsedExamScheduleItem[] = [];
  raw.exams.forEach((entry, idx) => {
    if (!isRecord(entry)) return;
    const subject = asNonEmptyString(entry.subject, 'Genel');
    const examTitle = asNonEmptyString(entry.examTitle, `${subject} Sınavı`);
    const rawDate = asNonEmptyString(entry.date);
    const date = /^\d{4}-\d{2}-\d{2}/.test(rawDate)
      ? rawDate.slice(0, 10)
      : new Date(Date.now() + (idx + 7) * 86400000).toISOString().slice(0, 10);
    const topics = Array.isArray(entry.topics)
      ? entry.topics.map((t) => asNonEmptyString(t)).filter(Boolean).slice(0, 8)
      : [];
    const confidence = Math.round(asBoundedNumber(entry.confidence, 0, 1, 0.75) * 100) / 100;
    const needsReview = Boolean(entry.needsReview) || confidence < 0.8;
    items.push({
      id: `scan-${Date.now()}-${idx}`,
      subject,
      examTitle,
      date,
      topics: topics.length > 0 ? topics : ['Genel Tekrar'],
      confidence,
      needsReview,
    });
  });
  return items.length > 0 ? items : null;
}

export function buildFallbackExamScanner(rawText?: string): ExamScannerResponsePayload {
  const lines = (rawText ?? '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 3);

  const parsed: ParsedExamScheduleItem[] = [];
  const knownSubjects = ['Matematik', 'Fizik', 'Kimya', 'Biyoloji', 'Türkçe', 'Edebiyat', 'Tarih', 'Coğrafya', 'İngilizce', 'Fen Bilimleri'];

  for (let i = 0; i < lines.length && parsed.length < 6; i += 1) {
    const line = lines[i];
    const dateMatch = line.match(/\b(\d{4}-\d{2}-\d{2}|\d{1,2}[./-]\d{1,2}[./-]\d{2,4})\b/);
    if (!dateMatch && lines.length > 1) continue;
    let isoDate = new Date(Date.now() + (parsed.length + 5) * 86400000).toISOString().slice(0, 10);
    let confidence = 0.68;
    let remainder = line;
    if (dateMatch) {
      const token = dateMatch[1];
      if (/^\d{4}-\d{2}-\d{2}$/.test(token)) {
        isoDate = token;
        confidence = 0.86;
      } else {
        const parts = token.split(/[./-]/).map(Number);
        if (parts.length === 3) {
          const year = parts[2] < 100 ? 2000 + parts[2] : parts[2];
          const month = String(parts[1]).padStart(2, '0');
          const day = String(parts[0]).padStart(2, '0');
          isoDate = `${year}-${month}-${day}`;
          confidence = 0.82;
        }
      }
      remainder = line
        .replace(token, ' ')
        .replace(/^[\s\-–—:|,]+/, '')
        .replace(/\s+/g, ' ')
        .trim();
    }

    const matchedSubject =
      knownSubjects.find((s) => line.toLocaleLowerCase('tr-TR').includes(s.toLocaleLowerCase('tr-TR'))) ??
      'Genel';

    let extractedTopics: string[] = [];
    let titleCandidate = remainder;

    const parenMatch = /\(([^)]+)\)/.exec(remainder);
    if (parenMatch) {
      extractedTopics = parenMatch[1]
        .split(/[,;/]+/)
        .map((t) => t.trim())
        .filter(Boolean);
      titleCandidate = remainder.replace(parenMatch[0], ' ').replace(/\s+/g, ' ').trim();
    }

    const sepMatch = /\s(?:—|–|-|:)\s+(.+)$/.exec(titleCandidate);
    if (sepMatch) {
      const rightTopics = sepMatch[1]
        .split(/[,;/]+/)
        .map((t) => t.trim())
        .filter(Boolean);
      if (rightTopics.length > 0) {
        extractedTopics = rightTopics;
        titleCandidate = titleCandidate.slice(0, sepMatch.index).trim();
      }
    }

    const cleanTitle =
      titleCandidate.replace(/^[\s\-–—:|,]+|[\s\-–—:|,]+$/g, '').slice(0, 60) ||
      `${matchedSubject} Sınavı`;

    parsed.push({
      id: `fallback-exam-${i}`,
      subject: matchedSubject,
      examTitle: cleanTitle,
      date: isoDate,
      topics: extractedTopics.length > 0 ? extractedTopics.slice(0, 8) : ['Genel Konu Tekrarı'],
      confidence,
      needsReview: confidence < 0.8,
    });
  }

  if (parsed.length === 0) {
    const in10Days = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
    const in14Days = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
    parsed.push(
      {
        id: 'fallback-exam-1',
        subject: 'Matematik',
        examTitle: '1. Dönem Matematik Yazılısı (Kontrol Gerekli)',
        date: in10Days,
        topics: ['Fonksiyonlar', 'Denklemler'],
        confidence: 0.65,
        needsReview: true,
      },
      {
        id: 'fallback-exam-2',
        subject: 'Fizik',
        examTitle: 'Fizik Ortak Sınav (Kontrol Gerekli)',
        date: in14Days,
        topics: ['Hareket ve Kuvvet'],
        confidence: 0.62,
        needsReview: true,
      }
    );
  }

  return {
    exams: parsed,
    source: 'fallback',
    warning: 'AI tarayıcı şu an çevrimdışı; taslak satırlar yerel kural motoruyla çıkarıldı. Lütfen sarı satırları kontrol edin.',
  };
}

// 2. Micro-Start 2-Minute Steps Contract & Guard
export interface MicroStepsResponsePayload {
  steps: MicroStartStep[];
  source: 'ai' | 'fallback';
  warning?: string;
}

export function validateMicroStepsJson(raw: unknown): MicroStartStep[] | null {
  if (!isRecord(raw) || !Array.isArray(raw.steps)) return null;
  const steps: MicroStartStep[] = [];
  raw.steps.slice(0, 3).forEach((s, idx) => {
    if (!isRecord(s)) return;
    const action = asNonEmptyString(s.action);
    if (!action) return;
    steps.push({
      step: idx + 1,
      action,
      seconds: Math.round(asBoundedNumber(s.seconds, 15, 70, 40)),
    });
  });
  return steps.length >= 2 ? steps : null;
}

export function buildFallbackMicroSteps(subject: string, topic?: string | null): MicroStepsResponsePayload {
  const cleanTopic = topic?.trim() || `${subject} ana başlığı`;
  return {
    steps: [
      {
        step: 1,
        action: `${subject} defterini ve kalemini masaya aç, telefonu sessize alıp uzaklaştır.`,
        seconds: 30,
      },
      {
        step: 2,
        action: `"${cleanTopic}" konusundan en kolay görünen 1 örnek veya özet satırı yüksek sesle oku.`,
        seconds: 45,
      },
      {
        step: 3,
        action: 'Sadece ilk sorunun verilenlerini kağıda yaz ve ilk ara adımı başlat.',
        seconds: 45,
      },
    ],
    source: 'fallback',
  };
}

// 3. Rescue Week Contract & Guard
export interface RescueWeekResponsePayload {
  rescuedBlocks: RescuedBlockSuggestion[];
  summary: string;
  source: 'ai' | 'fallback';
  warning?: string;
}

export function validateRescueWeekJson(raw: unknown): {
  rescuedBlocks: RescuedBlockSuggestion[];
  summary: string;
} | null {
  if (!isRecord(raw) || !Array.isArray(raw.rescuedBlocks)) return null;
  const list: RescuedBlockSuggestion[] = [];
  raw.rescuedBlocks.forEach((b) => {
    if (!isRecord(b)) return;
    const originalBlockId = Number(b.originalBlockId);
    const newStartIso = asNonEmptyString(b.newStartIso);
    if (!Number.isFinite(originalBlockId) || Number.isNaN(Date.parse(newStartIso))) return;
    list.push({
      originalBlockId,
      dersAdi: asNonEmptyString(b.dersAdi, 'Genel Tekrar'),
      konuNotu: asNonEmptyString(b.konuNotu, 'Kurtarma Bloğu'),
      originalStartIso: asNonEmptyString(b.originalStartIso, newStartIso),
      newStartIso,
      durationMin: Math.round(asBoundedNumber(b.durationMin, 15, 60, 30)),
      compressionRatio: Math.round(asBoundedNumber(b.compressionRatio, 0.5, 1.0, 0.7) * 100) / 100,
      strategy: asNonEmptyString(b.strategy, '%70 Sıkıştırılmış Kurtarma'),
      reason: asNonEmptyString(b.reason, 'Son 48 saatlik enerji düzeyine göre bilişsel yük sınırı (+60 dk/gün) korunarak taşındı.'),
    });
  });
  if (list.length === 0) return null;
  return {
    rescuedBlocks: list,
    summary: asNonEmptyString(
      raw.summary,
      'Kaçırılan bloklar suçluluk yaratmadan %70 süreye sıkıştırılarak dengeli şekilde dağıtıldı.'
    ),
  };
}

export function buildFallbackRescueWeek(params: {
  missedBlocks: StudyBlock[];
  existingBlocks: StudyBlock[];
  energyScore: number; // 1..5
}): RescueWeekResponsePayload {
  const compressionRatio = params.energyScore <= 2 ? 0.65 : 0.7;
  const dailyAddedMinutes = new Map<string, number>();
  const now = new Date();

  const suggestions: RescuedBlockSuggestion[] = [];

  for (let i = 0; i < params.missedBlocks.length; i += 1) {
    const blk = params.missedBlocks[i];
    const compressedMin = Math.max(20, Math.round((blk.sureDk || 45) * compressionRatio));

    // Günlük +60 dk bilişsel yük tavanını koru
    let chosenDate = new Date(now);
    chosenDate.setDate(now.getDate() + 1 + Math.floor(i / 2));
    chosenDate.setHours(18 + (i % 2), 0, 0, 0);

    for (let dayOffset = 0; dayOffset < 6; dayOffset += 1) {
      const candidate = new Date(now);
      candidate.setDate(now.getDate() + dayOffset);
      if (dayOffset === 0 && candidate.getHours() >= 21) continue;
      const ymd = candidate.toISOString().slice(0, 10);
      const currentAdded = dailyAddedMinutes.get(ymd) ?? 0;
      if (currentAdded + compressedMin <= 60) {
        const hour = dayOffset === 0 ? Math.max(17, Math.min(20, now.getHours() + 1)) : 17 + Math.floor(currentAdded / 30);
        candidate.setHours(hour, 30, 0, 0);
        chosenDate = candidate;
        dailyAddedMinutes.set(ymd, currentAdded + compressedMin);
        break;
      }
    }

    suggestions.push({
      originalBlockId: blk.blockId,
      dersAdi: blk.dersAdi,
      konuNotu: blk.konuNotu || `${blk.dersAdi} Toparlanma Tekrarı`,
      originalStartIso: blk.baslangicZamani,
      newStartIso: chosenDate.toISOString(),
      durationMin: compressedMin,
      compressionRatio,
      strategy: `%${Math.round(compressionRatio * 100)} Odaklı Kurtarma`,
      reason:
        params.energyScore <= 2
          ? 'Düşük enerji bildirdiğin için süre %35 hafifletildi ve günde +60 dk sınırı korundu.'
          : 'Blok %70 süreye sıkıştırılarak haftanın boş pencerelerine dengeli dağıtıldı.',
    });
  }

  return {
    rescuedBlocks: suggestions,
    summary: `${suggestions.length} geciken blok günde en fazla +60 dk yük ekleyecek şekilde yeniden planlandı.`,
    source: 'fallback',
  };
}

// 4. Proof-of-Study Quiz Contract & Guard
export interface ProofQuizResponsePayload {
  questions: ProofQuizQuestionItem[];
  source: 'ai' | 'fallback';
  warning?: string;
}

export function validateProofQuizJson(raw: unknown): ProofQuizQuestionItem[] | null {
  if (!isRecord(raw) || !Array.isArray(raw.questions)) return null;
  const out: ProofQuizQuestionItem[] = [];
  raw.questions.slice(0, 5).forEach((q) => {
    if (!isRecord(q) || !Array.isArray(q.options)) return;
    const questionText = asNonEmptyString(q.q);
    const options = q.options.map((o) => asNonEmptyString(o)).filter(Boolean).slice(0, 4);
    if (!questionText || options.length < 2) return;
    const idx = Math.round(asBoundedNumber(q.correct_index, 0, options.length - 1, 0));
    out.push({
      q: questionText,
      options,
      correct_index: idx,
      explanation: asNonEmptyString(q.explanation, 'Çalışılan konunun temel tanımına göre doğrulanır.'),
    });
  });
  return out.length >= 3 ? out.slice(0, 3) : null;
}

export function buildFallbackProofQuiz(subject: string, topic?: string | null): ProofQuizResponsePayload {
  const cleanTopic = topic?.trim() || `${subject} temel kavramları`;
  return {
    questions: [
      {
        q: `"${cleanTopic}" (${subject}) oturumunu tamamladıktan sonra bilginin kalıcı olduğunu doğrulayan en güçlü kanıt hangisidir?`,
        options: [
          'Notlara bakmadan temel formülü/ilkeyi yazıp yeni bir örnek çözmek',
          'Konu başlığını 3 kez sessizce tekrar okumak',
          'Sadece çözülmüş örneklerin cevap şıkkını ezberlemek',
          'Ekranı kapatıp konuyu bir daha gözden geçirmemek',
        ],
        correct_index: 0,
        explanation: 'Aktif geri çağırma (notlara bakmadan üretme) öğrenmeyi kalıcılaştırır.',
      },
      {
        q: `${subject} çalışırken "${cleanTopic}" konusunda işlem veya yorum hatası yaptığında ilk kontrol etmen gereken adım nedir?`,
        options: [
          'Soruyu tamamen bırakıp başka derse geçmek',
          'Verilen koşulu, birimi ve soru kökündeki kritik ifadeyi yeniden doğrulamak',
          'Çözüm adımlarını yazmadan tahmin yürütmek',
          'Hata nedenini not etmeden sonraki teste geçmek',
        ],
        correct_index: 1,
        explanation: 'Soru kökü ve verilen koşulları kontrol etmek dikkat hatalarının çoğunu önler.',
      },
      {
        q: `Bu oturumda çalıştığın "${cleanTopic}" konusunu 1 gün ve 3 gün sonra tekrar etmenin temel faydası nedir?`,
        options: [
          'Aynı gün aşırı yükleme yaparak uykuyu azaltmak',
          'Unutma eğrisini kırarak bilgiyi uzun süreli belleğe aktarmak',
          'Sadece çalışma saatini kağıt üzerinde artırmak',
          'Yeni konulara geçmeyi tamamen durdurmak',
        ],
        correct_index: 1,
        explanation: 'Aralıklı tekrar unutma eğrisini yavaşlatır ve sınav anında hatırlama hızını artırır.',
      },
    ],
    source: 'fallback',
  };
}

// 5. Twin Question & OCR Mistake Box 2.0 Contract & Guard
export interface TwinQuestionResponsePayload {
  ocrText: string;
  solutionSteps: string[];
  twinQuestion: TwinQuestionItem;
  source: 'ai' | 'fallback';
  warning?: string;
}

export function validateTwinQuestionJson(raw: unknown): Omit<TwinQuestionResponsePayload, 'source'> | null {
  if (!isRecord(raw) || !isRecord(raw.twinQuestion)) return null;
  const tq = raw.twinQuestion;
  const qText = asNonEmptyString(tq.q);
  const options = Array.isArray(tq.options)
    ? tq.options.map((o) => asNonEmptyString(o)).filter(Boolean).slice(0, 4)
    : [];
  if (!qText || options.length < 2) return null;
  const steps = Array.isArray(raw.solutionSteps)
    ? raw.solutionSteps.map((s) => asNonEmptyString(s)).filter(Boolean).slice(0, 6)
    : [];
  return {
    ocrText: asNonEmptyString(raw.ocrText, 'Görseldeki soru metni çözümlendi.'),
    solutionSteps: steps.length > 0 ? steps : ['Verilenleri listele', 'Temel kuralı uygula', 'Sonucu kontrol et'],
    twinQuestion: {
      q: qText,
      options,
      correct_index: Math.round(asBoundedNumber(tq.correct_index, 0, options.length - 1, 0)),
      explanation: asNonEmptyString(tq.explanation, 'Çözüm adımlarını takip ederek doğru cevaba ulaşabilirsin.'),
    },
  };
}

export function buildFallbackTwinQuestion(params: {
  subject: string;
  topic: string;
  noteText?: string;
}): TwinQuestionResponsePayload {
  const note = params.noteText?.trim() || `${params.subject} — ${params.topic}`;
  return {
    ocrText: note,
    solutionSteps: [
      `1. Adım: "${params.topic}" başlığındaki verilen büyüklükleri ve isteneni ayrı satırlara yaz.`,
      '2. Adım: Temel bağıntıyı veya tanımı işaret hatası yapmadan kur.',
      '3. Adım: Bulduğun sonucu soru kökündeki koşulla karşılaştırarak doğrula.',
    ],
    twinQuestion: {
      q: `[İkiz Pekiştirme · ${params.subject}] "${params.topic}" konusunda bir soruyu çözerken ilk işlem adımından sonra ters sonuç bulursan en doğru düzeltme hangisidir?`,
      options: [
        'Verilen değerleri ve işaret değişimlerini başlangıç denkleminde tekrar kontrol etmek',
        'İlk bulduğun şıkkı işaretleyip kontrol etmeden geçmek',
        'Soru kökündeki koşulu değiştirmek',
        'Çözüm adımlarını silip rastgele sayı denemek',
      ],
      correct_index: 0,
      explanation: `${params.topic} sorularında ilk denklemi ve işaret kontrolünü doğrulamak ikiz soru hatasını ortadan kaldırır.`,
    },
    source: 'fallback',
  };
}

// 6. Parent Trust Digest Contract & Guard
export interface ParentDigestResponsePayload {
  consistencyScore: number;
  highlights: string[];
  energyNote: string;
  conversationStarter: string;
  source: 'ai' | 'fallback';
  warning?: string;
}

export function validateParentDigestJson(raw: unknown): Omit<ParentDigestResponsePayload, 'source'> | null {
  if (!isRecord(raw) || !Array.isArray(raw.highlights)) return null;
  const highlights = raw.highlights.map((h) => asNonEmptyString(h)).filter(Boolean).slice(0, 3);
  if (highlights.length === 0) return null;
  const energyNote = asNonEmptyString(raw.energyNote);
  const conversationStarter = asNonEmptyString(raw.conversationStarter);
  if (!energyNote || !conversationStarter) return null;
  return {
    consistencyScore: Math.round(asBoundedNumber(raw.consistencyScore, 0, 100, 78)),
    highlights,
    energyNote,
    conversationStarter,
  };
}

export function buildFallbackParentDigest(params: {
  studentName: string;
  completedSessions: number;
  totalMinutes: number;
  topSubject?: string;
}): ParentDigestResponsePayload {
  const firstName = params.studentName.split(' ')[0] || 'Öğrenciniz';
  const score = Math.min(98, Math.max(45, 55 + params.completedSessions * 8));
  return {
    consistencyScore: score,
    highlights: [
      `${firstName} bu hafta ${params.completedSessions} odak oturumu tamamlayarak toplam ${params.totalMinutes} dakika çalışma ritmi oluşturdu.`,
      `${params.topSubject || 'Matematik'} dersindeki bloklara düzenli devam ederek sorumluluk bilincini korudu.`,
      'Zorlandığı oturumlarda tamamen bırakmak yerine kısa molalarla toparlanmayı tercih etti.',
    ],
    energyNote:
      params.totalMinutes >= 180
        ? 'Haftalık tempo dengeli; hafta sonu kısa bir dinlenme alanı açmak motivasyonunu korur.'
        : 'Tempo sakin seyrediyor; baskı kurmadan küçük 25 dakikalık başlangıçları takdir etmek ivme kazandırır.',
    conversationStarter: `"Bu hafta ${params.topSubject || 'çalıştığın'} konularda en çok hangisi seni şaşırttı veya keyifli geldi? Beraber kısa bir kahve molasında dinlemek isterim."`,
    source: 'fallback',
  };
}

// 7. Remedial Package Contract & Guard
export function validateRemedialPackageJson(
  raw: unknown,
  fallbackSubject: string,
  fallbackTopicId: string,
  fallbackTopicName: string
): RemedialPackagePayload | null {
  if (!isRecord(raw) || !Array.isArray(raw.questions)) return null;
  const questions: ProofQuizQuestionItem[] = [];
  raw.questions.slice(0, 5).forEach((q) => {
    if (!isRecord(q) || !Array.isArray(q.options)) return;
    const text = asNonEmptyString(q.q);
    const options = q.options.map((o) => asNonEmptyString(o)).filter(Boolean).slice(0, 4);
    if (!text || options.length < 2) return;
    questions.push({
      q: text,
      options,
      correct_index: Math.round(asBoundedNumber(q.correct_index, 0, options.length - 1, 0)),
      explanation: asNonEmptyString(q.explanation, 'Konu anlatımındaki temel ilke uygulanır.'),
    });
  });
  if (questions.length < 3) return null;
  return {
    title: asNonEmptyString(raw.title, `${fallbackTopicName} — 25 Dk Telafi Paketi`),
    subject: fallbackSubject,
    topicId: fallbackTopicId,
    topicName: fallbackTopicName,
    studyGuide: asNonEmptyString(
      raw.studyGuide,
      'İlk 10 dakikada temel kavram özetini çıkar, ardından aşağıdaki pekiştirme sorularını çöz.'
    ),
    studyDurationMin: Math.round(asBoundedNumber(raw.studyDurationMin, 15, 45, 25)),
    questions,
    source: 'ai',
  };
}

export function buildFallbackRemedialPackage(params: {
  subject: string;
  topicId: string;
  topicName: string;
}): RemedialPackagePayload {
  const { subject, topicId, topicName } = params;
  return {
    title: `${topicName} · Telafi Çalışma Paketi`,
    subject,
    topicId,
    topicName,
    studyGuide: `25 dakikalık telafi planı: İlk 10 dk "${topicName}" ana formüllerini ve kritik uyarılarını özetle; sonraki 15 dk aşağıdaki 5 tarama sorusunu süreli çöz ve yanlışlarını Yanlış Kutusuna ekle.`,
    studyDurationMin: 25,
    questions: [
      {
        q: `1) ${subject} — "${topicName}" konusunda ilk adım olarak hangi kavramı doğrulamak gerekir?`,
        options: [
          'Tanım ve geçerlilik koşullarını',
          'Yalnızca şıklardaki en büyük sayıyı',
          'Sonucu tahmin etmeyi',
          'Önceki konuyu silmeyi',
        ],
        correct_index: 0,
        explanation: 'Her konunun temel tanımı ve sınır koşulları doğru çözümün başlangıcıdır.',
      },
      {
        q: `2) "${topicName}" sorularında en sık yapılan dikkat hatası hangisidir?`,
        options: [
          'Soru kökünü dikkatli okumak',
          'İşaret ve birim dönüşümlerini ara adımda atlamak',
          'Verilenleri listelemek',
          'Sağlama yapmak',
        ],
        correct_index: 1,
        explanation: 'Ara adımda işaret ve birim kontrolü hataları büyük ölçüde engeller.',
      },
      {
        q: `3) Bu telafi paketindeki 25 dakikalık blokta zamanı nasıl yönetmelisin?`,
        options: [
          'Tek soruda 20 dakika harcamak',
          '10 dk özet + 15 dk aktif soru çözümü şeklinde bölmek',
          'Sadece okuyup kalem kullanmamak',
          'Soruları atlayarak bitirmek',
        ],
        correct_index: 1,
        explanation: 'Özet ve aktif çözüm dengesi konuyu kısa sürede toparlar.',
      },
      {
        q: `4) Çözemediğin bir "${topicName}" sorusunu gördüğünde en verimli aksiyon nedir?`,
        options: [
          'Soruyu tamamen unutmak',
          'Hata nedenini etiketleyip Yanlış Kutusuna ve SM-2 tekrarına almak',
          'Sadece cevaba bakıp kapatmak',
          'Başka bir derse geçmek',
        ],
        correct_index: 1,
        explanation: 'SM-2 tekrar kuyruğuna eklenen sorular unutulmadan pekiştirilir.',
      },
      {
        q: `5) "${topicName}" telafisi tamamlandığında hedeflenen kazanım nedir?`,
        options: [
          'Konu hakimiyet puanını %75 üzerine çıkarmak',
          'Hiç soru çözmeden geçmek',
          'Sadece tanımı ezberlemek',
          'Tekrarı ertelemek',
        ],
        correct_index: 0,
        explanation: 'Amaç kavramı anlayarak sınıf yeterlilik eşiğini %75 üstüne taşımaktır.',
      },
    ],
    source: 'fallback',
  };
}

// 8. 5-Minute Exit Ticket Contract & Guard
export function validateExitTicketJson(
  raw: unknown,
  fallbackSubject: string,
  fallbackTopicId: string,
  fallbackTopicName: string
): ExitTicketPayload | null {
  if (!isRecord(raw) || !Array.isArray(raw.questions)) return null;
  const questions: ExitTicketQuestion[] = [];
  raw.questions.slice(0, 3).forEach((q) => {
    if (!isRecord(q) || !Array.isArray(q.options)) return;
    const text = asNonEmptyString(q.q);
    const options = q.options.map((o) => asNonEmptyString(o)).filter(Boolean).slice(0, 4);
    if (!text || options.length < 2) return;
    questions.push({
      q: text,
      options,
      correct_index: Math.round(asBoundedNumber(q.correct_index, 0, options.length - 1, 0)),
      explanation: asNonEmptyString(q.explanation, 'Konunun temel kuralına göre kontrol edilir.'),
    });
  });
  if (questions.length < 2) return null;
  return {
    title: asNonEmptyString(raw.title, `${fallbackTopicName} — 5 Dk Çıkış Testi`),
    subject: fallbackSubject,
    topicId: fallbackTopicId,
    topicName: fallbackTopicName,
    estimatedMinutes: Math.round(asBoundedNumber(raw.estimatedMinutes, 3, 10, 5)),
    questions,
    source: 'ai',
  };
}

export function buildFallbackExitTicket(params: {
  subject: string;
  topicId: string;
  topicName: string;
}): ExitTicketPayload {
  const { subject, topicId, topicName } = params;
  return {
    title: `${topicName} · 5 Dk Çıkış Testi`,
    subject,
    topicId,
    topicName,
    estimatedMinutes: 5,
    questions: [
      {
        q: `1) [${subject}] "${topicName}" konusunda bir soruyu çözmeye başlamadan önce ilk kontrol edilmesi gereken kritik bilgi nedir?`,
        options: [
          'Verilen tanım kümesi ve sınır koşullarını netleştirmek',
          'İlk gördüğün sayıları doğrudan çarpmak',
          'Soru kökündeki olumsuz ifadeleri atlamak',
          'Çözüm adımı yazmadan şık seçmek',
        ],
        correct_index: 0,
        explanation: 'Tanım kümesi ve koşullar netleştirilmeden yapılan işlemler yanıltıcı sonuç üretir.',
      },
      {
        q: `2) "${topicName}" ders çıkış testinde doğru strateji hangisidir?`,
        options: [
          'Ara adımları kontrol ederek tek bir temel ilkeyi uygulamak',
          'Tüm formülleri rastgele denemek',
          'Birim ve işaret kontrolünü atlamak',
          'Çözümü yarım bırakmak',
        ],
        correct_index: 0,
        explanation: 'Tek temel ilke ve işaret kontrolü çıkış testinde kavramayı doğrudan ölçer.',
      },
      {
        q: `3) Bu 5 dakikalık "${topicName}" çıkış testinden sonra bir soruda takılırsan sonraki adımın ne olmalı?`,
        options: [
          'Soruyu Yanlış Kutusuna ekleyip 15 dk konu özeti tekrar etmek',
          'Konuyu tamamen kapatıp tekrar etmemek',
          'Sadece cevap anahtarını ezberlemek',
          'Hiç not almadan geçmek',
        ],
        correct_index: 0,
        explanation: 'Anında yanlış etiketi ve kısa özet, bilginin kalıcı olmasını sağlar.',
      },
    ],
    source: 'fallback',
  };
}

