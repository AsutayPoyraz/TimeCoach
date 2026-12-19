// src/utils/featurePack11.ts
// 11 yeni özellik için saf (pure), güvenlik odaklı ve test edilebilir iş mantığı:
// 1) Gerçek Saatli Tam Sınav Simülasyonu (TYT / AYT / LGS bölüm ve süre şablonları)
// 2) Soru Ağırlıklı Öncelik Haritası (ROI: net getirisi / çalışma saati)
// 3) Özel Etiketleme & Tek Kutu Küresel Arama
// 5) Çevrimdışı Çalışma Paketi (kendi kendine yeten HTML, harici betik yok, XSS kaçışlı)
// 6) Veli Duruma Özel İletişim Rehberi (6 senaryo, Ne Demeli / Ne Dememeli)
// 7) Tüm Branşlar Tek Görüşme Takviminde (.ics dışa aktarım + CRLF kaçış)
// 8) Öğretmen Kişiye Özel Öğrenci Görüşme Kartı (yardımcı özetleyici)
// 9) Haftalık Anonim Sınıf Nabzı (isim saklamadan sınıf bazlı ortalama & dağılım)
// 10) Rutin Ödev Şablonları & Toplu Tarih Kaydırma
// 11) "Sade / Detaylı" Görünüm Profili
// 12) Otomatik Haftalık Özet Bülteni (Pazar hatırlatıcısı, metin + yazdırılabilir HTML)

import type {
  MistakeCard,
  StudyBlock,
  TeacherStudentDetail,
  TrialExamRecord,
  TrialExamType,
} from '../types/timecoach.ts';
import { escapeHtml, toYmdLocal } from './academicFeatures.ts';
import type { FlashcardItem } from './powerSuite.ts';

// ===========================================================================
// 1) Gerçek Saatli Tam Sınav Simülasyonu
// ===========================================================================

export interface ExamSimSection {
  id: string;
  label: string;
  questionCount: number;
  recommendedMinutes: number;
}

export interface ExamSimBlueprint {
  id: 'TYT' | 'AYT_SAY' | 'AYT_EA' | 'LGS_SOZEL' | 'LGS_SAYISAL';
  label: string;
  examType: TrialExamType;
  totalMinutes: number;
  readingCheckMinutes: number;
  sections: ExamSimSection[];
}

export const EXAM_SIM_BLUEPRINTS: ExamSimBlueprint[] = [
  {
    id: 'TYT',
    label: 'TYT Tam Sınav (165 dk)',
    examType: 'TYT',
    totalMinutes: 165,
    readingCheckMinutes: 2,
    sections: [
      { id: 'tr', label: 'Türkçe', questionCount: 40, recommendedMinutes: 50 },
      { id: 'sos', label: 'Sosyal Bilimler', questionCount: 20, recommendedMinutes: 20 },
      { id: 'mat', label: 'Matematik', questionCount: 40, recommendedMinutes: 65 },
      { id: 'fen', label: 'Fen Bilimleri', questionCount: 20, recommendedMinutes: 30 },
    ],
  },
  {
    id: 'AYT_SAY',
    label: 'AYT Sayısal (180 dk)',
    examType: 'AYT',
    totalMinutes: 180,
    readingCheckMinutes: 2,
    sections: [
      { id: 'mat', label: 'Matematik', questionCount: 40, recommendedMinutes: 95 },
      { id: 'fiz', label: 'Fizik', questionCount: 14, recommendedMinutes: 35 },
      { id: 'kim', label: 'Kimya', questionCount: 13, recommendedMinutes: 25 },
      { id: 'biyo', label: 'Biyoloji', questionCount: 13, recommendedMinutes: 25 },
    ],
  },
  {
    id: 'AYT_EA',
    label: 'AYT Eşit Ağırlık (180 dk)',
    examType: 'AYT',
    totalMinutes: 180,
    readingCheckMinutes: 2,
    sections: [
      { id: 'edeb', label: 'Edebiyat', questionCount: 24, recommendedMinutes: 40 },
      { id: 'tar1', label: 'Tarih-1', questionCount: 10, recommendedMinutes: 18 },
      { id: 'cog1', label: 'Coğrafya-1', questionCount: 6, recommendedMinutes: 12 },
      { id: 'mat', label: 'Matematik', questionCount: 40, recommendedMinutes: 110 },
    ],
  },
  {
    id: 'LGS_SOZEL',
    label: 'LGS Sözel Bölüm (75 dk)',
    examType: 'LGS',
    totalMinutes: 75,
    readingCheckMinutes: 2,
    sections: [
      { id: 'tr', label: 'Türkçe', questionCount: 20, recommendedMinutes: 35 },
      { id: 'ink', label: 'İnkılap Tarihi', questionCount: 10, recommendedMinutes: 13 },
      { id: 'din', label: 'Din Kültürü', questionCount: 10, recommendedMinutes: 12 },
      { id: 'ing', label: 'İngilizce', questionCount: 10, recommendedMinutes: 15 },
    ],
  },
  {
    id: 'LGS_SAYISAL',
    label: 'LGS Sayısal Bölüm (80 dk)',
    examType: 'LGS',
    totalMinutes: 80,
    readingCheckMinutes: 2,
    sections: [
      { id: 'mat', label: 'Matematik', questionCount: 20, recommendedMinutes: 45 },
      { id: 'fen', label: 'Fen Bilimleri', questionCount: 20, recommendedMinutes: 35 },
    ],
  },
];

export function resolveExamSimSectionAtElapsed(
  blueprint: ExamSimBlueprint,
  elapsedSeconds: number
): {
  currentSection: ExamSimSection;
  sectionIndex: number;
  sectionElapsedSec: number;
  sectionRemainingSec: number;
  remainingTotalSec: number;
  isFinished: boolean;
  progressPct: number;
} {
  const totalSec = Math.max(60, blueprint.totalMinutes * 60);
  const clamped = Math.max(0, Math.min(totalSec, Math.floor(elapsedSeconds)));
  let accSec = 0;
  let sectionIndex = blueprint.sections.length - 1;
  let sectionElapsedSec = 0;
  let sectionRemainingSec = 0;

  for (let i = 0; i < blueprint.sections.length; i += 1) {
    const sSec = Math.max(60, blueprint.sections[i].recommendedMinutes * 60);
    if (clamped < accSec + sSec || i === blueprint.sections.length - 1) {
      sectionIndex = i;
      sectionElapsedSec = Math.max(0, clamped - accSec);
      sectionRemainingSec = Math.max(0, accSec + sSec - clamped);
      break;
    }
    accSec += sSec;
  }

  return {
    currentSection: blueprint.sections[sectionIndex],
    sectionIndex,
    sectionElapsedSec,
    sectionRemainingSec,
    remainingTotalSec: Math.max(0, totalSec - clamped),
    isFinished: clamped >= totalSec,
    progressPct: Math.min(100, Math.round((clamped / totalSec) * 100)),
  };
}

export function formatMmSs(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

// ===========================================================================
// 2) Soru Ağırlıklı Öncelik Haritası (ROI Prioritizer)
// ===========================================================================

export interface TopicRoiCatalogItem {
  id: string;
  examType: 'TYT' | 'AYT' | 'LGS';
  dersAdi: string;
  konu: string;
  avgQuestions: number;
  estStudyHours: number;
}

export const TOPIC_ROI_CATALOG: TopicRoiCatalogItem[] = [
  // TYT
  { id: 'tyt-tr-parag', examType: 'TYT', dersAdi: 'Türkçe', konu: 'Paragrafta Anlam', avgQuestions: 24, estStudyHours: 8 },
  { id: 'tyt-tr-dilb', examType: 'TYT', dersAdi: 'Türkçe', konu: 'Dil Bilgisi & Yazım', avgQuestions: 8, estStudyHours: 6 },
  { id: 'tyt-mat-prob', examType: 'TYT', dersAdi: 'Matematik', konu: 'Problemler', avgQuestions: 12, estStudyHours: 10 },
  { id: 'tyt-mat-temel', examType: 'TYT', dersAdi: 'Matematik', konu: 'Temel Kavramlar & Sayılar', avgQuestions: 8, estStudyHours: 6 },
  { id: 'tyt-geo-ucgen', examType: 'TYT', dersAdi: 'Matematik', konu: 'Üçgenler & Geometri', avgQuestions: 7, estStudyHours: 7 },
  { id: 'tyt-fen-fiz', examType: 'TYT', dersAdi: 'Fen Bilimleri', konu: 'Optik & Elektrik Temeli', avgQuestions: 4, estStudyHours: 5 },
  { id: 'tyt-fen-kim', examType: 'TYT', dersAdi: 'Fen Bilimleri', konu: 'Atom, Periyodik & Mol', avgQuestions: 4, estStudyHours: 4 },
  { id: 'tyt-fen-biyo', examType: 'TYT', dersAdi: 'Fen Bilimleri', konu: 'Hücre & Kalıtım', avgQuestions: 4, estStudyHours: 4 },
  { id: 'tyt-sos-tar', examType: 'TYT', dersAdi: 'Sosyal Bilimler', konu: 'Atatürk İlkeleri & Yorum', avgQuestions: 5, estStudyHours: 3 },
  { id: 'tyt-sos-cog', examType: 'TYT', dersAdi: 'Sosyal Bilimler', konu: 'Harita & İklim Bilgisi', avgQuestions: 5, estStudyHours: 3 },
  // AYT
  { id: 'ayt-mat-turev', examType: 'AYT', dersAdi: 'Matematik', konu: 'Türev & Uygulamaları', avgQuestions: 6, estStudyHours: 9 },
  { id: 'ayt-mat-int', examType: 'AYT', dersAdi: 'Matematik', konu: 'İntegral', avgQuestions: 5, estStudyHours: 8 },
  { id: 'ayt-mat-log', examType: 'AYT', dersAdi: 'Matematik', konu: 'Logaritma & Diziler', avgQuestions: 5, estStudyHours: 5 },
  { id: 'ayt-mat-trig', examType: 'AYT', dersAdi: 'Matematik', konu: 'Trigonometri', avgQuestions: 5, estStudyHours: 7 },
  { id: 'ayt-fiz-mek', examType: 'AYT', dersAdi: 'Fizik', konu: 'Kuvvet, Hareket & Enerji', avgQuestions: 6, estStudyHours: 7 },
  { id: 'ayt-kim-denge', examType: 'AYT', dersAdi: 'Kimya', konu: 'Kimyasal Denge & Asit-Baz', avgQuestions: 5, estStudyHours: 6 },
  { id: 'ayt-biyo-sis', examType: 'AYT', dersAdi: 'Biyoloji', konu: 'İnsan Sistemleri', avgQuestions: 6, estStudyHours: 7 },
  { id: 'ayt-edeb-siir', examType: 'AYT', dersAdi: 'Edebiyat', konu: 'Şiir & Cumhuriyet Edebiyatı', avgQuestions: 10, estStudyHours: 7 },
  // LGS
  { id: 'lgs-mat-carpan', examType: 'LGS', dersAdi: 'Matematik', konu: 'Çarpanlar, Üslü & Köklü', avgQuestions: 7, estStudyHours: 5 },
  { id: 'lgs-mat-olasi', examType: 'LGS', dersAdi: 'Matematik', konu: 'Veri Analizi & Olasılık', avgQuestions: 4, estStudyHours: 3 },
  { id: 'lgs-mat-ceb', examType: 'LGS', dersAdi: 'Matematik', konu: 'Cebirsel İfadeler & Denklemler', avgQuestions: 5, estStudyHours: 5 },
  { id: 'lgs-tr-parag', examType: 'LGS', dersAdi: 'Türkçe', konu: 'Paragraf & Sözel Mantık', avgQuestions: 12, estStudyHours: 6 },
  { id: 'lgs-fen-dna', examType: 'LGS', dersAdi: 'Fen Bilimleri', konu: 'DNA, Genetik & Basınç', avgQuestions: 8, estStudyHours: 5 },
  { id: 'lgs-fen-madde', examType: 'LGS', dersAdi: 'Fen Bilimleri', konu: 'Madde ve Endüstri', avgQuestions: 6, estStudyHours: 4 },
];

export interface TopicRoiRankedItem extends TopicRoiCatalogItem {
  weaknessMultiplier: number;
  mistakeCount: number;
  roiScore: number; // Yüksek => 1 saatlik çalışmayla daha yüksek net potansiyeli
  tier: 'kritik' | 'yuksek' | 'destek';
  reason: string;
}

export function inferRoiExamType(targetExam: string): 'TYT' | 'AYT' | 'LGS' {
  const upper = String(targetExam ?? '').toUpperCase();
  if (upper.includes('LGS')) return 'LGS';
  if (upper.includes('AYT') && !upper.includes('TYT')) return 'AYT';
  return 'TYT';
}

export function computeTopicRoiRanking(input: {
  examType: 'TYT' | 'AYT' | 'LGS';
  exams: TrialExamRecord[];
  mistakeCards: MistakeCard[];
}): TopicRoiRankedItem[] {
  const catalog = TOPIC_ROI_CATALOG.filter((item) => item.examType === input.examType);
  const latest = input.exams[0] ?? null;

  const subjectLossMap = new Map<string, number>();
  if (latest?.dersSonuclari) {
    for (const r of latest.dersSonuclari) {
      const loss = Math.max(0, (r.yanlis || 0) * 1.25 + (r.bos || 0));
      subjectLossMap.set(r.dersAdi.toLocaleLowerCase('tr-TR'), loss);
    }
  }

  return catalog
    .map((item) => {
      const subjLower = item.dersAdi.toLocaleLowerCase('tr-TR');
      const konuTokens = item.konu
        .toLocaleLowerCase('tr-TR')
        .split(/[\s,&]+/)
        .filter((t) => t.length >= 4);

      const mistakeCount = input.mistakeCards.filter((m) => {
        if (m.stage >= 3) return false;
        const mSubj = m.dersAdi.toLocaleLowerCase('tr-TR');
        const mKonu = m.konu.toLocaleLowerCase('tr-TR');
        if (mSubj.includes(subjLower) || subjLower.includes(mSubj)) {
          return konuTokens.some((tok) => mKonu.includes(tok)) || konuTokens.length === 0;
        }
        return false;
      }).length;

      const subjectLoss = subjectLossMap.get(subjLower) ?? 0;
      const weaknessMultiplier = Number(
        Math.min(2.4, 1 + mistakeCount * 0.28 + Math.min(0.8, subjectLoss * 0.04)).toFixed(2)
      );
      const roiScore = Number(
        ((item.avgQuestions / Math.max(1, item.estStudyHours)) * weaknessMultiplier).toFixed(2)
      );

      const tier: TopicRoiRankedItem['tier'] =
        roiScore >= 3.2 ? 'kritik' : roiScore >= 1.8 ? 'yuksek' : 'destek';

      const reasonParts = [`Ort. ${item.avgQuestions} soru`, `~${item.estStudyHours} sa`];
      if (mistakeCount > 0) reasonParts.push(`${mistakeCount} aktif yanlış`);
      else if (subjectLoss > 3) reasonParts.push('son denemede açık var');

      return {
        ...item,
        weaknessMultiplier,
        mistakeCount,
        roiScore,
        tier,
        reason: reasonParts.join(' · '),
      };
    })
    .sort((a, b) => b.roiScore - a.roiScore || b.avgQuestions - a.avgQuestions);
}

// ===========================================================================
// 3) Özel Etiketleme & Tek Kutu Küresel Arama
// ===========================================================================

export interface CustomTagStore {
  availableTags: string[];
  blockTags: Record<string, string[]>;
  mistakeTags: Record<string, string[]>;
}

export const DEFAULT_CUSTOM_TAG_STORE: CustomTagStore = {
  availableTags: ['Zor Soru', 'Deneme Hatası', 'Son Hafta', 'Hızlı Tekrar', 'Önemli'],
  blockTags: {},
  mistakeTags: {},
};

export function normalizeTagLabel(raw: string): string {
  return String(raw ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/^#+/, '')
    .slice(0, 24);
}

export function normalizeCustomTagStore(raw: unknown): CustomTagStore {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      availableTags: [...DEFAULT_CUSTOM_TAG_STORE.availableTags],
      blockTags: {},
      mistakeTags: {},
    };
  }
  const obj = raw as Record<string, unknown>;
  const available = Array.isArray(obj.availableTags)
    ? Array.from(
        new Set(
          obj.availableTags
            .map((t) => normalizeTagLabel(String(t)))
            .filter((t) => t.length > 0)
        )
      ).slice(0, 30)
    : [...DEFAULT_CUSTOM_TAG_STORE.availableTags];

  const sanitizeMap = (m: unknown): Record<string, string[]> => {
    const out: Record<string, string[]> = {};
    if (!m || typeof m !== 'object' || Array.isArray(m)) return out;
    for (const [k, v] of Object.entries(m as Record<string, unknown>).slice(0, 300)) {
      if (!Array.isArray(v)) continue;
      const cleaned = Array.from(
        new Set(v.map((t) => normalizeTagLabel(String(t))).filter(Boolean))
      ).slice(0, 8);
      if (cleaned.length > 0) out[k] = cleaned;
    }
    return out;
  };

  return {
    availableTags: available.length > 0 ? available : [...DEFAULT_CUSTOM_TAG_STORE.availableTags],
    blockTags: sanitizeMap(obj.blockTags),
    mistakeTags: sanitizeMap(obj.mistakeTags),
  };
}

export interface GlobalSearchHit {
  id: string;
  kind: 'block' | 'mistake' | 'tag';
  title: string;
  subtitle: string;
  tags: string[];
  targetScreen: 'planner' | 'review';
}

export function runGlobalStudySearch(input: {
  query: string;
  blocks: StudyBlock[];
  mistakeCards: MistakeCard[];
  tagStore: CustomTagStore;
}): GlobalSearchHit[] {
  const q = input.query.trim().toLocaleLowerCase('tr-TR').replace(/^#+/, '');
  if (!q) return [];

  const hits: GlobalSearchHit[] = [];

  for (const b of input.blocks) {
    const key = String(b.blockId);
    const tags = input.tagStore.blockTags[key] ?? [];
    const hay = `${b.dersAdi} ${b.konuNotu ?? ''} ${tags.join(' ')}`.toLocaleLowerCase('tr-TR');
    if (hay.includes(q)) {
      const dt = new Date(b.baslangicZamani);
      const dateStr = Number.isNaN(dt.getTime()) ? 'Tarih yok' : toYmdLocal(dt);
      hits.push({
        id: `blk-${b.blockId}`,
        kind: 'block',
        title: `${b.dersAdi}${b.konuNotu ? ` — ${b.konuNotu}` : ''}`,
        subtitle: `${b.sureDk} dk · ${dateStr}`,
        tags,
        targetScreen: 'planner',
      });
    }
  }

  for (const m of input.mistakeCards) {
    const tags = input.tagStore.mistakeTags[m.id] ?? [];
    const hay = `${m.dersAdi} ${m.konu} ${m.notMetni} ${m.hataNedeni} ${tags.join(' ')}`.toLocaleLowerCase('tr-TR');
    if (hay.includes(q)) {
      hits.push({
        id: `ms-${m.id}`,
        kind: 'mistake',
        title: `${m.dersAdi} · ${m.konu}`,
        subtitle: (m.notMetni || m.hataNedeni).slice(0, 72),
        tags,
        targetScreen: 'review',
      });
    }
  }

  return hits.slice(0, 20);
}

// ===========================================================================
// 5) Çevrimdışı Çalışma Paketi (Tek Dosya HTML — Sıfır Harici Betik)
// ===========================================================================

export function buildOfflineStudyPackHtml(input: {
  studentName: string;
  targetExam: string;
  blocks: StudyBlock[];
  mistakeCards: MistakeCard[];
  flashcards?: FlashcardItem[];
  topRoiTopics?: TopicRoiRankedItem[];
  generatedDate?: Date;
}): string {
  const gen = input.generatedDate ?? new Date();
  const safeName = escapeHtml(input.studentName || 'Öğrenci');
  const safeExam = escapeHtml(input.targetExam || 'Sınav Hazırlık');
  const safeDate = escapeHtml(
    new Intl.DateTimeFormat('tr-TR', { dateStyle: 'long' }).format(gen)
  );

  const upcomingBlocks = input.blocks
    .filter((b) => b.durum === 'bekliyor')
    .sort((a, b) => new Date(a.baslangicZamani).getTime() - new Date(b.baslangicZamani).getTime())
    .slice(0, 20);

  const blockRows = upcomingBlocks.length
    ? upcomingBlocks
        .map((b) => {
          const dt = new Date(b.baslangicZamani);
          const dateLabel = Number.isNaN(dt.getTime())
            ? '—'
            : new Intl.DateTimeFormat('tr-TR', {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
                hour12: false,
              }).format(dt);
          return `<tr><td>${escapeHtml(dateLabel)}</td><td><strong>${escapeHtml(b.dersAdi)}</strong></td><td>${escapeHtml(b.konuNotu || '—')}</td><td>${Math.max(0, Math.round(b.sureDk))} dk</td></tr>`;
        })
        .join('')
    : '<tr><td colspan="4">Bekleyen çalışma bloğu yok.</td></tr>';

  const mistakeRows = input.mistakeCards.slice(0, 25).length
    ? input.mistakeCards
        .slice(0, 25)
        .map(
          (m, idx) =>
            `<article class="card"><h3>${idx + 1}. ${escapeHtml(m.dersAdi)} — ${escapeHtml(m.konu)}</h3><p>${escapeHtml(m.notMetni || 'Tekrar notu eklenmemiş.')}</p>${
              m.ipucu ? `<p class="hint"><strong>İpucu:</strong> ${escapeHtml(m.ipucu)}</p>` : ''
            }</article>`
        )
        .join('')
    : '<p>Henüz kayıtlı yanlış kartı yok.</p>';

  const fcItems = (input.flashcards ?? []).slice(0, 25);
  const flashcardHtml = fcItems.length
    ? fcItems
        .map(
          (fc) =>
            `<article class="card"><h3>${escapeHtml(fc.dersAdi)} · ${escapeHtml(fc.front)}</h3><p class="answer"><strong>Yanıt:</strong> ${escapeHtml(fc.back)}</p></article>`
        )
        .join('')
    : '<p>Henüz kayıtlı flashcard yok.</p>';

  const roiHtml = (input.topRoiTopics ?? []).slice(0, 6).length
    ? `<ol>${(input.topRoiTopics ?? [])
        .slice(0, 6)
        .map(
          (r) =>
            `<li><strong>${escapeHtml(r.dersAdi)} — ${escapeHtml(r.konu)}</strong> (${escapeHtml(r.reason)})</li>`
        )
        .join('')}</ol>`
    : '<p>Öncelik önerisi için deneme sonucu eklenebilir.</p>';

  return `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${safeName} — Çevrimdışı Çalışma Paketi</title>
<style>
  body { font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; color: #0f172a; background: #f8fafc; margin: 0; padding: 20px; line-height: 1.5; }
  main { max-width: 860px; margin: 0 auto; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 14px; padding: 24px; }
  header { border-bottom: 2px solid #0284c7; padding-bottom: 12px; margin-bottom: 18px; }
  h1 { margin: 0; font-size: 22px; }
  h2 { font-size: 16px; margin: 22px 0 10px; color: #0369a1; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
  h3 { font-size: 13px; margin: 0 0 6px; }
  p { margin: 4px 0; font-size: 13px; }
  .meta { font-size: 12px; color: #475569; margin-top: 4px; }
  table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  th, td { text-align: left; border-bottom: 1px solid #e2e8f0; padding: 8px 6px; }
  th { background: #f1f5f9; font-weight: 600; }
  .card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; margin-bottom: 10px; break-inside: avoid; }
  .hint { color: #0f766e; background: #f0fdfa; padding: 4px 8px; border-radius: 6px; font-size: 12px; }
  .answer { color: #1e293b; }
  @media print { body { background: #fff; padding: 0; } main { border: none; padding: 0; } }
</style>
</head>
<body>
<main>
  <header>
    <h1>${safeName} · Çevrimdışı Çalışma Paketi</h1>
    <p class="meta">Hedef: ${safeExam} · Oluşturma: ${safeDate} · İnternet bağlantısı gerektirmez</p>
  </header>
  <h2>1. Haftalık Bekleyen Program</h2>
  <table>
    <thead><tr><th>Tarih / Saat</th><th>Ders</th><th>Konu</th><th>Süre</th></tr></thead>
    <tbody>${blockRows}</tbody>
  </table>
  <h2>2. En Yüksek Getirili Öncelik Konuları</h2>
  ${roiHtml}
  <h2>3. Yanlış Kutusu Tekrar Özeti (${Math.min(25, input.mistakeCards.length)} kart)</h2>
  ${mistakeRows}
  <h2>4. Flashcard Hızlı Hatırlatma (${fcItems.length} kart)</h2>
  ${flashcardHtml}
</main>
</body>
</html>`;
}

// ===========================================================================
// 6) Veli Duruma Özel İletişim Rehberi
// ===========================================================================

export interface ParentSituationScenario {
  id: string;
  title: string;
  emotionHint: string;
  sayThis: string[];
  avoidThis: string[];
  actionTip: string;
}

export const PARENT_SITUATION_SCENARIOS: ParentSituationScenario[] = [
  {
    id: 'bad-exam',
    title: 'Deneme neti düştü / morali bozuk',
    emotionHint: 'Hayal kırıklığı ve yetersizlik hissi yüksek olabilir.',
    sayThis: [
      'Bu sonucun seni üzdüğünü görüyorum. İstersen bugün sadece dinlenelim, yarın hangi konuda takıldığını sakince birlikte bakalım.',
      'Bir tek deneme tüm emeğini belirlemez; eksik kalan 2 konuyu erken görmek büyük avantaj.',
    ],
    avoidThis: [
      'Bu kadar çalıştın neden hâlâ düşük geldi?',
      'Arkadaşın şu kadar net yapmış, senin ne eksiğin var?',
    ],
    actionTip: 'İlk 2 saat boyunca net konuşma; önce kısa bir yürüyüş veya sevdiği bir mola ver.',
  },
  {
    id: 'screen-time',
    title: 'Telefon / oyun süresi uzuyor',
    emotionHint: 'Zihinsel yorgunluktan kaçış tepkisi olabilir.',
    sayThis: [
      'Gözlerinin yorulduğunu fark ettim. 15 dakika sonra kısa bir mola verip telefonunu yan odaya bırakıp 30 dakikalık bir blok denemek ister misin?',
      'Ekran molasını birlikte belirleyelim; başlama saatini sen seç.',
    ],
    avoidThis: [
      'Bütün gün elinden telefon düşmüyor, böyle sınav kazanılmaz.',
      'Telefonu şimdi elinden alıyorum!',
    ],
    actionTip: 'Yasak yerine ortak belirlenen “25 dk odak + 10 dk serbest ekran” anlaşması daha etkilidir.',
  },
  {
    id: 'procrastination',
    title: 'Ders çalışmaya başlamaktan kaçınıyor',
    emotionHint: 'Görev gözünde büyüdüğünde beyin erteleme yapar.',
    sayThis: [
      'Bugün sadece 15 dakikalık küçük bir başlangıç yapalım mı? Devam etmek istemezsen bırakabiliriz.',
      'En zor gelen ders yerine sevdiğin dersten ısınarak başlayabilirsin.',
    ],
    avoidThis: [
      'Hemen masaya otur, saat kaç oldu farkında mısın?',
      'Planına hiç uymuyorsun.',
    ],
    actionTip: 'İlk 10 dakikanın aşılması motivasyonun kendiliğinden gelmesini sağlar.',
  },
  {
    id: 'high-anxiety',
    title: 'Aşırı stresli / sınav kaygısı yüksek',
    emotionHint: 'Mükemmeliyetçilik veya gelecek endişesi tetiklenebilir.',
    sayThis: [
      'Sonucun ne olursa olsun yanındayız. Senin sağlığın ve huzurun her sınavdan daha değerli.',
      'İstersen 2 dakika derin nefes alıp bugünün yükünü yarıya indirelim.',
    ],
    avoidThis: [
      'Stres yapacak bir şey yok, boşuna abartıyorsun.',
      'Her şey bu sınava bağlı, hata lüksün yok.',
    ],
    actionTip: 'Gece 22:30 sonrası yeni konu çalışmayı bırakmasını destekle.',
  },
  {
    id: 'perfectionism',
    title: 'Aşırı mükemmeliyetçilik / kendini suçlama',
    emotionHint: 'Küçük bir yanlışı tüm başarının kaybı gibi görebilir.',
    sayThis: [
      'Yanlış yapmak öğrenmenin en hızlı yolu; bu kartlar sayesinde sınavda aynı hatayı yapmayacaksın.',
      'Bugün yaptığın 4 doğru adımı da kutlamayı unutma.',
    ],
    avoidThis: [
      'Keşke o basit soruyu da kaçırmasaydın.',
      'Daha iyisini yapabilirdin.',
    ],
    actionTip: 'Haftada en az 1 kez sadece ilerlenen konuları konuşun.',
  },
  {
    id: 'burnout',
    title: 'Çalışma isteği tamamen azaldı / yorgun',
    emotionHint: 'Uzun süreli yüksek tempo tükenmişlik yaratabilir.',
    sayThis: [
      'Bu hafta çok efor harcadın. Yarın hafif bir gün ilan edip sevdiğin bir şey yapmaya ne dersin?',
      'Dinlenmek tembellik değil, bilgilerin kalıcı olması için gereken mola.',
    ],
    avoidThis: [
      'Şimdi gevşersen geri kalırsın.',
      'Başkaları gece gündüz çalışıyor.',
    ],
    actionTip: 'Kısa süreli tam dinlenme günü, verimsiz 3 günden çok daha kazançlıdır.',
  },
];

// ===========================================================================
// 7) Tüm Branşlar Tek Görüşme Takviminde (.ics Dışa Aktarım)
// ===========================================================================

export type MultiBranchMeetingStatus = 'planlandi' | 'tamamlandi' | 'ertelendi';

export interface MultiBranchMeetingItem {
  id: string;
  branch: string;
  teacherName: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  topic: string;
  actionItems: string;
  status: MultiBranchMeetingStatus;
  createdAt: string;
}

function escapeIcsText(value: string): string {
  return String(value ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function parseLocalDateTime(dateYmd: string, timeHm: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateYmd.trim());
  const tm = /^(\d{1,2}):(\d{2})$/.exec(timeHm.trim());
  if (!m || !tm) return null;
  const hour = Number(tm[1]);
  const minute = Number(tm[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), hour, minute, 0);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function formatIcsUtcStamp(dt: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${dt.getUTCFullYear()}${p(dt.getUTCMonth() + 1)}${p(dt.getUTCDate())}T${p(
    dt.getUTCHours()
  )}${p(dt.getUTCMinutes())}00Z`;
}

export function buildMeetingsIcsContent(meetings: MultiBranchMeetingItem[]): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//TimeCoach AI//Veli Ogretmen Gorusme Takvimi//TR',
    'CALSCALE:GREGORIAN',
  ];

  const nowStamp = formatIcsUtcStamp(new Date());

  for (const m of meetings) {
    if (m.status === 'ertelendi') continue;
    const startDt = parseLocalDateTime(m.date, m.time);
    if (!startDt) continue;
    const start = formatIcsUtcStamp(startDt);
    const endDt = new Date(startDt.getTime() + 30 * 60_000);
    const endStamp = formatIcsUtcStamp(endDt);

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${escapeIcsText(m.id)}@timecoach.local`);
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(`DTSTART:${start}`);
    lines.push(`DTEND:${endStamp}`);
    lines.push(`SUMMARY:${escapeIcsText(`${m.branch} Görüşmesi — ${m.teacherName}`)}`);
    lines.push(
      `DESCRIPTION:${escapeIcsText(
        `${m.topic}${m.actionItems ? `\nAlınan Kararlar: ${m.actionItems}` : ''}`
      )}`
    );
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

// ===========================================================================
// 8) Öğretmen Kişiye Özel Öğrenci Görüşme Kartı Özeti
// ===========================================================================

export function buildIndividualStudentMeetingPayload(input: {
  studentName: string;
  className: string;
  detail: TeacherStudentDetail | null;
  teacherNote: string;
}) {
  const blocks = input.detail?.haftalikBloklar ?? [];
  const totalBlocks = blocks.length;
  const completedBlocks = blocks.filter(
    (b) => b.durum === 'tamamlandi' || b.durum === 'kurtarildi'
  ).length;
  const missedBlocks = blocks.filter((b) => b.durum === 'atlandi').length;
  const completionRatePct =
    totalBlocks > 0 ? Math.round((completedBlocks / totalBlocks) * 100) : 0;
  const weeklyAvgMinutes = input.detail?.toplamOdakDakika ?? 0;

  const subjectMap = new Map<string, { total: number; done: number }>();
  for (const b of blocks) {
    const s = subjectMap.get(b.dersAdi) ?? { total: 0, done: 0 };
    s.total += 1;
    if (b.durum === 'tamamlandi' || b.durum === 'kurtarildi') s.done += 1;
    subjectMap.set(b.dersAdi, s);
  }
  const rankedSubjects = Array.from(subjectMap.entries()).map(([dersAdi, v]) => ({
    dersAdi,
    rate: v.total > 0 ? Math.round((v.done / v.total) * 100) : 0,
    total: v.total,
  }));

  const strengths = rankedSubjects
    .filter((s) => s.rate >= 70)
    .sort((a, b) => b.rate - a.rate)
    .slice(0, 3)
    .map((s) => `${s.dersAdi}: %${s.rate} plan uyumu`);
  const growthAreas = rankedSubjects
    .filter((s) => s.rate < 70)
    .sort((a, b) => a.rate - b.rate)
    .slice(0, 3)
    .map((s) => `${s.dersAdi}: %${s.rate} tamamlanma (${s.total} blok)`);

  const sonDeneme = input.detail?.sonDenemeOzeti;
  const examTrendLabel = sonDeneme
    ? `Son deneme: ${sonDeneme.sinavAdi} (${sonDeneme.sinavTipi}) — ${sonDeneme.toplamNet.toFixed(1)} net${
        sonDeneme.hedefNet ? ` / Hedef: ${sonDeneme.hedefNet}` : ''
      }`
    : 'Henüz kayıtlı deneme özeti bulunmuyor.';

  return {
    studentName: input.studentName,
    className: input.className,
    targetExam: input.detail?.hedefSinav || 'Genel Sınav Hazırlığı',
    periodLabel: 'Kişiye Özel Görüşme Kartı',
    weeklyAvgMinutes,
    completionRatePct,
    completedBlocks,
    totalBlocks,
    missedBlocks,
    examTrendLabel,
    strengths: strengths.length > 0 ? strengths : ['Düzenli takip ve derse katılım'],
    growthAreas: growthAreas.length > 0 ? growthAreas : ['Haftalık kısa tekrar bloklarını sabit tutma'],
    teacherNote: input.teacherNote,
  };
}

// ===========================================================================
// 9) Haftalık Anonim Sınıf Nabzı (Öğrenci İsimleri Asla Saklanmaz)
// ===========================================================================

export interface AnonymousPulseEntry {
  id: string;
  weekKey: string; // ör. 2026-W51
  classKey: string;
  understanding: number; // 1-5
  workload: number; // 1-5 (5 = çok ağır)
  stress: number; // 1-5 (5 = çok yüksek)
  comment?: string;
  createdAt: string;
}

export interface ClassPulseAggregate {
  weekKey: string;
  responseCount: number;
  avgUnderstanding: number;
  avgWorkload: number;
  avgStress: number;
  comments: string[];
  signal: 'dengeli' | 'izle' | 'mudahale';
}

export function getIsoWeekKey(date: Date = new Date()): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function sanitizePulseEntry(raw: {
  classKey: string;
  understanding: number;
  workload: number;
  stress: number;
  comment?: string;
  weekKey?: string;
}): AnonymousPulseEntry {
  const clamp15 = (v: number) => Math.max(1, Math.min(5, Math.round(Number(v) || 3)));
  const cleanComment = String(raw.comment ?? '')
    .trim()
    .slice(0, 240);
  return {
    id: `pulse-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    weekKey: raw.weekKey || getIsoWeekKey(),
    classKey: String(raw.classKey || 'genel').trim().slice(0, 64),
    understanding: clamp15(raw.understanding),
    workload: clamp15(raw.workload),
    stress: clamp15(raw.stress),
    comment: cleanComment || undefined,
    createdAt: new Date().toISOString(),
  };
}

export function aggregateClassPulse(
  entries: AnonymousPulseEntry[],
  weekKey?: string
): ClassPulseAggregate {
  const targetWeek = weekKey || getIsoWeekKey();
  const filtered = entries.filter((e) => e.weekKey === targetWeek);
  const count = filtered.length;
  if (count === 0) {
    return {
      weekKey: targetWeek,
      responseCount: 0,
      avgUnderstanding: 0,
      avgWorkload: 0,
      avgStress: 0,
      comments: [],
      signal: 'dengeli',
    };
  }
  const avg = (fn: (e: AnonymousPulseEntry) => number) =>
    Number((filtered.reduce((s, e) => s + fn(e), 0) / count).toFixed(1));
  const avgUnderstanding = avg((e) => e.understanding);
  const avgWorkload = avg((e) => e.workload);
  const avgStress = avg((e) => e.stress);
  const signal: ClassPulseAggregate['signal'] =
    avgStress >= 3.8 || avgWorkload >= 4.0 || avgUnderstanding <= 2.3
      ? 'mudahale'
      : avgStress >= 3.2 || avgWorkload >= 3.4 || avgUnderstanding <= 3.0
        ? 'izle'
        : 'dengeli';

  return {
    weekKey: targetWeek,
    responseCount: count,
    avgUnderstanding,
    avgWorkload,
    avgStress,
    comments: filtered.map((e) => e.comment ?? '').filter(Boolean),
    signal,
  };
}

// ===========================================================================
// 10) Rutin Ödev Şablonları & Toplu Tarih Kaydırma
// ===========================================================================

export interface RecurringHomeworkTemplate {
  id: string;
  title: string;
  description: string;
  dersAdi: string;
  defaultDayOfWeek: number; // 1=Pzt ... 7=Paz
  defaultDurationMin: number;
}

export const DEFAULT_HOMEWORK_TEMPLATES: RecurringHomeworkTemplate[] = [
  {
    id: 'hw-paragraf',
    title: 'Haftalık 20 Paragraf Rutini',
    description: 'Zaman tutarak 20 paragraf sorusu çöz ve yanlışlarını yanlış kutusuna ekle.',
    dersAdi: 'Türkçe',
    defaultDayOfWeek: 1,
    defaultDurationMin: 35,
  },
  {
    id: 'hw-problem',
    title: '15 Problem Isınma Seti',
    description: 'Oran-orantı ve sayı problemlerinden 15 soruluk karma set.',
    dersAdi: 'Matematik',
    defaultDayOfWeek: 3,
    defaultDurationMin: 40,
  },
  {
    id: 'hw-brans',
    title: 'Hafta Sonu Branş Denemesi',
    description: 'Süre tutarak 1 branş denemesi çöz ve analizini yükle.',
    dersAdi: 'Genel',
    defaultDayOfWeek: 6,
    defaultDurationMin: 50,
  },
];

export function shiftDateYmdByDays(dateYmd: string, deltaDays: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateYmd ?? '').trim());
  if (!m) return dateYmd;
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
  if (Number.isNaN(dt.getTime())) return dateYmd;
  dt.setDate(dt.getDate() + Math.round(deltaDays));
  return toYmdLocal(dt);
}

// ===========================================================================
// 11) "Sade / Detaylı" Görünüm Profili
// ===========================================================================

export type UiDensityMode = 'sade' | 'detayli';
export const UI_DENSITY_STORAGE_KEY = 'timecoach_ui_density_v1';

// ===========================================================================
// 12) Otomatik Haftalık Özet Bülteni (Rol Bazlı)
// ===========================================================================

export interface WeeklyDigestPrefs {
  sundayReminderEnabled: boolean;
  lastViewedWeekKey: string | null;
}

export const DEFAULT_WEEKLY_DIGEST_PREFS: WeeklyDigestPrefs = {
  sundayReminderEnabled: true,
  lastViewedWeekKey: null,
};

export interface WeeklyDigestSummary {
  weekKey: string;
  title: string;
  roleLabel: string;
  metrics: Array<{ label: string; value: string }>;
  highlights: string[];
  nextWeekFocus: string[];
  plainText: string;
}

export function buildWeeklyDigestSummary(input: {
  role: 'ogrenci' | 'veli' | 'ogretmen';
  displayName: string;
  completedMinutes: number;
  completedBlocks: number;
  totalBlocks: number;
  latestNet?: number | null;
  topSubject?: string | null;
  nextPriorities?: string[];
  referenceDate?: Date;
}): WeeklyDigestSummary {
  const weekKey = getIsoWeekKey(input.referenceDate ?? new Date());
  const compRate =
    input.totalBlocks > 0
      ? Math.round((input.completedBlocks / input.totalBlocks) * 100)
      : 0;
  const hours = (Math.max(0, input.completedMinutes) / 60).toFixed(1);
  const roleLabel =
    input.role === 'veli' ? 'Veli Özeti' : input.role === 'ogretmen' ? 'Öğretmen Özeti' : 'Öğrenci Özeti';

  const metrics: Array<{ label: string; value: string }> = [
    { label: 'Toplam Odak', value: `${hours} sa (${Math.round(input.completedMinutes)} dk)` },
    { label: 'Blok Tamamlama', value: `${input.completedBlocks} / ${input.totalBlocks} (%${compRate})` },
  ];
  if (typeof input.latestNet === 'number' && Number.isFinite(input.latestNet)) {
    metrics.push({ label: 'Son Deneme Neti', value: input.latestNet.toFixed(1) });
  }
  if (input.topSubject) {
    metrics.push({ label: 'Öne Çıkan Ders', value: input.topSubject });
  }

  const highlights: string[] = [
    compRate >= 75
      ? `Haftalık plan uyumu %${compRate} ile oldukça istikrarlı ilerledi.`
      : compRate >= 45
        ? `Bu hafta %${compRate} tamamlama sağlandı; küçük adımlarla tempo korunuyor.`
        : 'Bu hafta tempo biraz hafifti; yeni haftaya kısa 30 dakikalık bloklarla başlamak iyi olur.',
  ];
  if (input.topSubject) {
    highlights.push(`En yoğun odaklanma ${input.topSubject} alanında gerçekleşti.`);
  }

  const nextWeekFocus =
    input.nextPriorities && input.nextPriorities.length > 0
      ? input.nextPriorities.slice(0, 3)
      : input.role === 'veli'
        ? [
            'Baskısız bir hafta başı sohbetiyle haftalık hedefi birlikte gözden geçirin.',
            'En az 1 tam dinlenme akşamı planlayın.',
            'Branş öğretmenleriyle varsa görüşme notlarını güncelleyin.',
          ]
        : input.role === 'ogretmen'
          ? [
              'Haftalık anonim sınıf nabzı sonuçlarına göre ödev yoğunluğunu dengeleyin.',
              'Eksik teslimleri olan öğrencilere kısa hatırlatma bloğu atayın.',
              'Zümre sınav takvimiyle çakışan tarihleri kontrol edin.',
            ]
          : [
              'En yüksek getirili 2 konu için Pazartesi–Çarşamba bloklarını sabitle.',
              'Birikmiş yanlış kartlarından en az 5 tanesini tekrar et.',
              'Hafta sonu 1 gerçek saatli deneme provası yap.',
            ];

  const plainText = [
    `${input.displayName} — Haftalık Özet Bülteni (${weekKey} · ${roleLabel})`,
    '',
    ...metrics.map((m) => `• ${m.label}: ${m.value}`),
    '',
    'Öne Çıkanlar:',
    ...highlights.map((h) => `- ${h}`),
    '',
    'Gelecek Hafta Öncelikleri:',
    ...nextWeekFocus.map((f, i) => `${i + 1}. ${f}`),
  ].join('\n');

  return {
    weekKey,
    title: `Haftalık Özet Bülteni · ${weekKey}`,
    roleLabel,
    metrics,
    highlights,
    nextWeekFocus,
    plainText,
  };
}

export function buildWeeklyDigestPrintableHtml(summary: WeeklyDigestSummary, name: string): string {
  const safeName = escapeHtml(name || 'Kullanıcı');
  return `<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(summary.title)}</title>
<style>
  @page { size: A4 portrait; margin: 16mm; }
  body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; line-height: 1.5; }
  h1 { margin: 0 0 4px; font-size: 20px; }
  .sub { font-size: 12px; color: #475569; margin-bottom: 16px; border-bottom: 2px solid #0284c7; padding-bottom: 10px; }
  .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 10px; margin-bottom: 16px; }
  .kpi { border: 1px solid #cbd5e1; border-radius: 10px; padding: 10px 12px; background: #f8fafc; }
  .kpi .lbl { font-size: 11px; color: #64748b; }
  .kpi .val { font-size: 17px; font-weight: 700; margin-top: 2px; }
  h2 { font-size: 14px; color: #0369a1; margin: 16px 0 8px; }
  ul, ol { margin: 0; padding-left: 18px; font-size: 13px; }
  li { margin-bottom: 5px; }
</style>
</head>
<body>
  <h1>${escapeHtml(summary.title)}</h1>
  <div class="sub">${safeName} · ${escapeHtml(summary.roleLabel)}</div>
  <div class="grid">
    ${summary.metrics
      .map(
        (m) =>
          `<div class="kpi"><div class="lbl">${escapeHtml(m.label)}</div><div class="val">${escapeHtml(m.value)}</div></div>`
      )
      .join('')}
  </div>
  <h2>Öne Çıkanlar</h2>
  <ul>${summary.highlights.map((h) => `<li>${escapeHtml(h)}</li>`).join('')}</ul>
  <h2>Gelecek Hafta Öncelikleri</h2>
  <ol>${summary.nextWeekFocus.map((f) => `<li>${escapeHtml(f)}</li>`).join('')}</ol>
</body>
</html>`;
}
