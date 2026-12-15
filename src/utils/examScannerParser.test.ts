import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFallbackExamScanner } from '../lib/aiV2Schemas';

test('buildFallbackExamScanner strips date from examTitle and extracts real topics', () => {
  const input = [
    '2026-12-22 Matematik 1. Dönem 2. Yazılı — Fonksiyonlar, Polinomlar',
    '26.12.2026 Fizik Ortak Sınav (Newton Hareket Yasaları, İş Güç Enerji)',
  ].join('\n');

  const res = buildFallbackExamScanner(input);
  assert.equal(res.exams.length, 2);

  assert.equal(res.exams[0].date, '2026-12-22');
  assert.equal(res.exams[0].subject, 'Matematik');
  assert.equal(res.exams[0].examTitle.includes('2026-12-22'), false);
  assert.equal(res.exams[0].examTitle, 'Matematik 1. Dönem 2. Yazılı');
  assert.deepEqual(res.exams[0].topics, ['Fonksiyonlar', 'Polinomlar']);

  assert.equal(res.exams[1].date, '2026-12-26');
  assert.equal(res.exams[1].subject, 'Fizik');
  assert.equal(res.exams[1].examTitle.includes('26.12.2026'), false);
  assert.equal(res.exams[1].examTitle, 'Fizik Ortak Sınav');
  assert.deepEqual(res.exams[1].topics, ['Newton Hareket Yasaları', 'İş Güç Enerji']);
});
