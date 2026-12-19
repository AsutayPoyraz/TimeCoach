// src/utils/examResultMedia.ts
// Deneme sonuç belgesi / karne görsel ve PDF ayrıştırma yardımcıları.

import type { TrialExamType } from '../types/timecoach.ts';
import { parseExamResultCardText } from './expansionSuite12.ts';

export interface ExamResultRow {
  dersAdi: string;
  dogru: number;
  yanlis: number;
  bos: number;
}

export interface ParsedExamResultMediaPayload {
  sinavAdi: string;
  sinavTipi: TrialExamType;
  rows: ExamResultRow[];
}

const VALID_EXAM_TYPES: TrialExamType[] = ['TYT', 'AYT', 'LGS', 'Okul Denemesi'];

function clampCount(val: unknown): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(120, Math.round(n));
}

export function normalizeDetectedExamType(raw?: unknown): TrialExamType {
  if (typeof raw !== 'string') return 'TYT';
  const upper = raw.trim().toUpperCase();
  if (upper.includes('AYT')) return 'AYT';
  if (upper.includes('LGS')) return 'LGS';
  if (upper.includes('OKUL')) return 'Okul Denemesi';
  if (VALID_EXAM_TYPES.includes(raw.trim() as TrialExamType)) {
    return raw.trim() as TrialExamType;
  }
  return 'TYT';
}

export function validateExamResultMediaJson(raw: unknown): ParsedExamResultMediaPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const rawRows = Array.isArray(obj.rows) ? obj.rows : [];
  const rows: ExamResultRow[] = rawRows
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .map((item) => ({
      dersAdi: typeof item.dersAdi === 'string' ? item.dersAdi.trim().slice(0, 48) : '',
      dogru: clampCount(item.dogru),
      yanlis: clampCount(item.yanlis),
      bos: clampCount(item.bos),
    }))
    .filter((row) => row.dersAdi.length > 0 && (row.dogru > 0 || row.yanlis > 0 || row.bos > 0));

  if (rows.length === 0) return null;

  const sinavTipi = normalizeDetectedExamType(obj.sinavTipi);
  const sinavAdi =
    typeof obj.sinavAdi === 'string' && obj.sinavAdi.trim()
      ? obj.sinavAdi.trim().slice(0, 80)
      : `${sinavTipi} Deneme Karnesi`;

  return { sinavAdi, sinavTipi, rows };
}

export function buildFallbackExamResultMedia(params: {
  rawText?: string;
  fileName?: string;
  defaultExamType?: TrialExamType;
}): {
  result: ParsedExamResultMediaPayload;
  source: 'fallback';
  warning: string;
} {
  const fromText = params.rawText ? parseExamResultCardText(params.rawText) : [];
  const combinedHint = `${params.fileName ?? ''} ${params.rawText ?? ''}`.trim();
  const detectedType = combinedHint
    ? normalizeDetectedExamType(combinedHint)
    : params.defaultExamType ?? 'TYT';

  if (fromText.length > 0) {
    return {
      result: {
        sinavAdi: params.fileName
          ? params.fileName.replace(/\.[^.]+$/, '').slice(0, 60)
          : `${detectedType} Sonuç Fişi`,
        sinavTipi: detectedType,
        rows: fromText,
      },
      source: 'fallback',
      warning: 'Metin satırları yerel ayrıştırıcı ile okundu; aktarılacak değerleri kontrol edebilirsin.',
    };
  }

  const templateRows: ExamResultRow[] =
    detectedType === 'LGS'
      ? [
          { dersAdi: 'Türkçe', dogru: 15, yanlis: 3, bos: 2 },
          { dersAdi: 'Matematik', dogru: 13, yanlis: 4, bos: 3 },
          { dersAdi: 'Fen Bilimleri', dogru: 15, yanlis: 3, bos: 2 },
        ]
      : detectedType === 'AYT'
      ? [
          { dersAdi: 'Matematik', dogru: 24, yanlis: 5, bos: 11 },
          { dersAdi: 'Fizik', dogru: 9, yanlis: 3, bos: 2 },
          { dersAdi: 'Kimya', dogru: 10, yanlis: 2, bos: 1 },
        ]
      : [
          { dersAdi: 'Türkçe', dogru: 30, yanlis: 6, bos: 4 },
          { dersAdi: 'Matematik', dogru: 25, yanlis: 5, bos: 10 },
          { dersAdi: 'Fen Bilimleri', dogru: 14, yanlis: 3, bos: 3 },
        ];

  return {
    result: {
      sinavAdi: params.fileName
        ? params.fileName.replace(/\.[^.]+$/, '').slice(0, 60)
        : `${detectedType} Örnek Karne Taslağı`,
      sinavTipi: detectedType,
      rows: templateRows,
    },
    source: 'fallback',
    warning:
      'Görsel/PDF otomatik okuması için aktif AI anahtarı bağlı değil; düzenlenebilir taslak satırlar yüklendi.',
  };
}
