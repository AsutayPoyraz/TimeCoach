// src/utils/examResultMedia.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFallbackExamResultMedia,
  normalizeDetectedExamType,
  validateExamResultMediaJson,
} from './examResultMedia.ts';

test('normalizeDetectedExamType maps strings reliably', () => {
  assert.equal(normalizeDetectedExamType('ayt sayısal'), 'AYT');
  assert.equal(normalizeDetectedExamType('LGS Deneme 4'), 'LGS');
  assert.equal(normalizeDetectedExamType('Okul Sınavı'), 'Okul Denemesi');
  assert.equal(normalizeDetectedExamType(undefined), 'TYT');
});

test('validateExamResultMediaJson sanitizes valid rows and rejects empty payloads', () => {
  const valid = validateExamResultMediaJson({
    sinavAdi: 'Özdebir TYT #5',
    sinavTipi: 'TYT',
    rows: [
      { dersAdi: 'Türkçe', dogru: 31.6, yanlis: 5, bos: 3 },
      { dersAdi: 'Matematik', dogru: 28, yanlis: -2, bos: 12 },
      { dersAdi: '', dogru: 10, yanlis: 0, bos: 0 },
    ],
  });

  assert.ok(valid);
  assert.equal(valid.sinavAdi, 'Özdebir TYT #5');
  assert.equal(valid.sinavTipi, 'TYT');
  assert.equal(valid.rows.length, 2);
  assert.deepEqual(valid.rows[0], { dersAdi: 'Türkçe', dogru: 32, yanlis: 5, bos: 3 });
  assert.deepEqual(valid.rows[1], { dersAdi: 'Matematik', dogru: 28, yanlis: 0, bos: 12 });

  assert.equal(validateExamResultMediaJson({ rows: [] }), null);
  assert.equal(validateExamResultMediaJson(null), null);
});

test('buildFallbackExamResultMedia parses rawText when present and generates editable template otherwise', () => {
  const fromText = buildFallbackExamResultMedia({
    rawText: 'Türkçe D: 30 Y: 4 B: 6\nMatematik 25 5 10',
    fileName: 'deneme_ayt_sonuc.png',
    defaultExamType: 'TYT',
  });
  assert.equal(fromText.source, 'fallback');
  assert.equal(fromText.result.sinavTipi, 'AYT');
  assert.equal(fromText.result.rows.length, 2);

  const template = buildFallbackExamResultMedia({
    fileName: 'lgs_karne.pdf',
    defaultExamType: 'LGS',
  });
  assert.equal(template.result.sinavTipi, 'LGS');
  assert.ok(template.result.rows.length >= 3);
});
