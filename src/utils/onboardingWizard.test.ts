// src/utils/onboardingWizard.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSmartOnboardingPlan,
  clampOnboardingMinutes,
  getSuggestedExamForGrade,
  markOnboardingCompleted,
  readOnboardingCompleted,
  shouldAutoPromptOnboarding,
} from './onboardingWizard.ts';

function makeMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

test('getSuggestedExamForGrade maps grade levels appropriately', () => {
  assert.equal(getSuggestedExamForGrade('8. Sınıf'), 'LGS');
  assert.equal(getSuggestedExamForGrade('11. Sınıf'), 'YKS (TYT + AYT)');
  assert.equal(getSuggestedExamForGrade('Mezun'), 'YKS (TYT + AYT)');
  assert.equal(getSuggestedExamForGrade('6. Sınıf'), 'Okul Sınavları + Bursluluk');
});

test('buildSmartOnboardingPlan prioritizes weak subjects and sets energy window', () => {
  const ref = new Date('2026-12-19T10:00:00');
  const plan = buildSmartOnboardingPlan(
    {
      sinifDuzeyi: '12. Sınıf',
      hedefSinav: 'YKS (TYT + AYT)',
      targetGoal: 'tip',
      dailyMinutes: 205,
      energySlot: 'sabah',
      weakSubjects: ['Fizik', 'Matematik', 'Kimya'],
    },
    ref
  );

  assert.equal(plan.gunlukHedefDk, 210);
  assert.equal(plan.oturumSuresiDk, 50);
  assert.equal(plan.recommendedNet, 102);
  assert.equal(plan.haftalikMusaitlik.peakEnergySlot, 'sabah');
  assert.equal(plan.haftalikMusaitlik.baslangicSaati, '08:30');
  assert.equal(plan.starterBlocks.length, 2);
  assert.deepEqual(
    plan.starterBlocks.map((b) => b.dersAdi),
    ['Fizik', 'Matematik']
  );

  const highPriority = plan.haftalikMusaitlik.dersler
    .filter((d) => d.oncelik === 'yuksek')
    .map((d) => d.dersAdi);
  assert.deepEqual(highPriority, ['Fizik', 'Matematik']);
});

test('buildSmartOnboardingPlan adapts LGS presets for 8th grade', () => {
  const plan = buildSmartOnboardingPlan({
    sinifDuzeyi: '8. Sınıf',
    hedefSinav: 'LGS',
    targetGoal: 'fen_lisesi',
    dailyMinutes: 85,
    energySlot: 'aksam',
    weakSubjects: ['Fen Bilimleri'],
  });

  assert.equal(plan.gunlukHedefDk, 90);
  assert.equal(plan.oturumSuresiDk, 35);
  assert.equal(plan.recommendedNet, 82);
  assert.equal(plan.haftalikMusaitlik.peakEnergySlot, 'aksam');
  assert.equal(plan.starterBlocks[0]?.dersAdi, 'Fen Bilimleri');
  assert.equal(clampOnboardingMinutes(999), 300);
  assert.equal(clampOnboardingMinutes(10), 60);
});

test('shouldAutoPromptOnboarding respects autostart guard, role, blocks, and completion persistence', () => {
  const storage = makeMemoryStorage();

  assert.equal(
    shouldAutoPromptOnboarding({
      authMode: 'demo',
      role: 'ogrenci',
      uid: 'u1',
      blocksCount: 0,
      storage,
    }),
    false
  );

  assert.equal(
    shouldAutoPromptOnboarding({
      authMode: 'supabase',
      role: 'ogrenci',
      uid: 'u1',
      blocksCount: 0,
      search: '?autostart=1',
      storage,
    }),
    false
  );

  assert.equal(
    shouldAutoPromptOnboarding({
      authMode: 'supabase',
      role: 'ogrenci',
      uid: 'u1',
      blocksCount: 0,
      search: '',
      storage,
    }),
    true
  );

  markOnboardingCompleted('u1', storage);
  assert.equal(readOnboardingCompleted('u1', storage), true);
  assert.equal(
    shouldAutoPromptOnboarding({
      authMode: 'supabase',
      role: 'ogrenci',
      uid: 'u1',
      blocksCount: 0,
      storage,
    }),
    false
  );
});
