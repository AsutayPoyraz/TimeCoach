// src/utils/timecoach.test.ts
// Saf iş mantığı modülleri (yerel planlayıcı, odak modu hesaplayıcı, AI koç analizörü) için birim testleri.

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCoachRecoveryBlock,
  generateWeeklySchedule,
  parseTimeToMinutes,
} from './planner';
import {
  calculateSessionOutcome,
  formatTimerClock,
  matchesDistractionSite,
} from './focus';
import { analyzeLast7Days, buildCoachPrompt } from './coach';
import { createDemoState, DEFAULT_AVAILABILITY } from './demoSeed';
import { decryptApiKey, encryptApiKey, maskApiKey } from '../lib/crypto';
import { applyScheduleOperations, computeParentSummaryFromData } from './guide';
import {
  AI_PROVIDER_CATALOG,
  DEFAULT_LIVE_MODEL,
  GRADE_OPTIONS,
  LIVE_COACH_MODELS,
  mergeNvidiaDynamicModels,
  PRESET_MESSAGES_100,
  sanitizeLiveModel,
} from './aiCatalog';
import {
  parseGuideJsonResponse,
  resolveStrictProviderModel,
  supportsGeminiThinkingLevel,
} from '../lib/aiProviders';
import {
  calculateRuleSchedulePreview,
  clampBoxGlassPct,
  clampGridOpacityPct,
  computeBoxGlassStyle,
  computeGridAlpha,
  DEFAULT_BOX_GLASS_PCT,
  DEFAULT_GRID_OPACITY_PCT,
  EMPATHETIC_COACH_SCENARIOS,
  ROLE_SHOWCASE_DATA,
} from './visionPreview';
import {
  buildGemmaVoiceSystemInstruction,
  buildLiveCoachSystemInstruction,
  executeLiveToolAction,
  parseGemmaVoiceResponse,
  sanitizeVoiceName,
} from './liveCoachTools';
import {
  base64ToInt16Float32,
  computeRmsLevel,
  float32ToInt16Base64,
} from './pcmAudio';

test('supportsGeminiThinkingLevel detects Gemini 3/4 text models and excludes Gemma, Lite, TTS, Live, 2.5, and null', () => {
  assert.equal(supportsGeminiThinkingLevel('gemini-4-hydrogen'), true);
  assert.equal(supportsGeminiThinkingLevel('gemini-3.8-flash'), true);
  assert.equal(supportsGeminiThinkingLevel('gemini-3.5-pro'), true);
  assert.equal(supportsGeminiThinkingLevel('gemini-3.5-flash-lite'), false);
  assert.equal(supportsGeminiThinkingLevel('gemma-4-31b-it'), false);
  assert.equal(supportsGeminiThinkingLevel('gemma-4-26b-a4b-it'), false);
  assert.equal(supportsGeminiThinkingLevel('gemini-3.8-flash-lite-tts'), false);
  assert.equal(supportsGeminiThinkingLevel('gemini-4-live'), false);
  assert.equal(supportsGeminiThinkingLevel('gemini-2.5-flash'), false);
  assert.equal(supportsGeminiThinkingLevel(null), false);
});

test('AI_PROVIDER_CATALOG & LIVE_COACH_MODELS expose requested Gemini, Flash, and Gemma 4 models with strict selection', () => {
  const geminiIds = AI_PROVIDER_CATALOG.gemini.models.map((m) => m.id);
  assert.deepEqual(geminiIds, [
    'gemini-4-hydrogen',
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite',
  ]);
  assert.equal(AI_PROVIDER_CATALOG.gemini.defaultModel, 'gemini-4-hydrogen');

  assert.equal(resolveStrictProviderModel('gemini', 'gemini-3.8-flash'), 'gemini-3.8-flash');
  assert.equal(
    resolveStrictProviderModel('gemini', 'gemini-3.5-flash-lite'),
    'gemini-3.5-flash-lite'
  );
  assert.equal(resolveStrictProviderModel('gemini', 'gemini-4-hydrogen'), 'gemini-4-hydrogen');
  assert.equal(resolveStrictProviderModel('gemini', null), 'gemini-4-hydrogen');

  const liveIds = LIVE_COACH_MODELS.map((m) => m.id);
  assert.deepEqual(liveIds, ['gemma-4-26b-a4b-it', 'gemma-4-31b-it', 'gemini-4-live']);
  assert.equal(DEFAULT_LIVE_MODEL, 'gemma-4-26b-a4b-it');
  assert.equal(sanitizeLiveModel('gemma-4-31b-it'), 'gemma-4-31b-it');
  assert.equal(sanitizeLiveModel('gemma-4-26b-a4b-it'), 'gemma-4-26b-a4b-it');
  assert.equal(sanitizeLiveModel('gemini-4-live'), 'gemini-4-live');
  assert.equal(sanitizeLiveModel('unknown-model'), 'gemma-4-26b-a4b-it');
});

test('parseTimeToMinutes converts HH:mm strings accurately', () => {
  assert.equal(parseTimeToMinutes('16:30'), 990);
  assert.equal(parseTimeToMinutes('08:05'), 485);
});

test('generateWeeklySchedule respects daily goal, 50+10 rule, and rotates subjects', () => {
  const monday = new Date('2026-12-07T09:00:00');
  const blocks = generateWeeklySchedule({
    availability: DEFAULT_AVAILABILITY,
    gunlukHedefDk: 150,
    oturumSuresiDk: 50,
    molaSuresiDk: 10,
    weekStartDate: monday,
    includePastDays: true,
  });

  // 6 müsait gün * günde 3 blok (3 * 50 = 150 dk) = 18 blok
  assert.equal(blocks.length, 18);
  assert.equal(blocks[0].sureDk, 50);
  assert.equal(blocks[0].molaDk, 10);
  assert.equal(blocks[0].kaynak, 'kural_motoru');
  // Aynı gün ardışık iki blok aynı ders olmamalı
  assert.notEqual(blocks[0].dersAdi, blocks[1].dersAdi);
});

test('generateWeeklySchedule builds full rolling 7-day plan even when triggered on Saturday', () => {
  const saturday = new Date('2026-12-05T10:00:00');
  const blocks = generateWeeklySchedule({
    availability: DEFAULT_AVAILABILITY,
    gunlukHedefDk: 150,
    oturumSuresiDk: 50,
    molaSuresiDk: 10,
    weekStartDate: saturday,
    includePastDays: false,
  });

  // Cumartesi'den sonraki 7 günde 6 müsait gün * 3 blok = 18 blok
  assert.equal(blocks.length, 18);
});

test('buildCoachRecoveryBlock creates a 25-minute micro-block from AI Coach', () => {
  const block = buildCoachRecoveryBlock({
    dersAdi: 'Fizik',
    sureDk: 25,
    now: new Date('2026-12-04T15:00:00'),
  });
  assert.equal(block.dersAdi, 'Fizik');
  assert.equal(block.sureDk, 25);
  assert.equal(block.kaynak, 'ai_oneri');
});

test('focus helpers format clock, match distraction sites, and compute session outcome', () => {
  assert.equal(formatTimerClock(1505), '25:05');
  assert.equal(matchesDistractionSite('https://www.instagram.com/reels', ['instagram.com', 'tiktok.com']), 'instagram.com');
  assert.equal(matchesDistractionSite('khanacademy.org', ['instagram.com', 'tiktok.com']), null);

  const outcome = calculateSessionOutcome({
    targetMinutes: 50,
    elapsedSeconds: 2700,
    distractionCount: 2,
  });
  assert.equal(outcome.completed, true);
  assert.equal(outcome.gerceklesenSure, 45);
  assert.equal(outcome.engellenenUygulamaSayisi, 2);
});

test('analyzeLast7Days detects inactive yesterday and triggers 25-min empathetic recovery', () => {
  const refDate = new Date('2026-12-04T12:00:00');
  const demo = createDemoState(refDate);
  const analysis = analyzeLast7Days(demo.blocks, demo.sessions, refDate);

  assert.equal(analysis.inactiveYesterday, true);
  assert.equal(analysis.trigger, 'pasif_gun');
  assert.equal(analysis.recommendedDurationDk, 25);
  assert.equal(analysis.yesterdaySessionsCount, 0);
  assert.equal(analysis.totalSessions, 3);

  const prompt = buildCoachPrompt({
    analysis,
    user: demo.profile,
    mode: 'coaching',
  });
  assert.match(prompt.systemInstruction, /yargılayıcı olmayan/i);
  assert.match(prompt.userPrompt, /25 dk/);
});

test('encryptApiKey, decryptApiKey, and maskApiKey protect API secrets', () => {
  const raw = 'sk-test-secret-key-9876';
  const encrypted = encryptApiKey(raw);
  assert.notEqual(encrypted, raw);
  assert.equal(encrypted.includes('9876'), false);
  assert.equal(decryptApiKey(encrypted), raw);
  assert.equal(maskApiKey(raw), '••••9876');
});

test('applyScheduleOperations lightens a weekday and moves subject blocks to morning', () => {
  const ref = new Date('2026-12-07T08:00:00'); // Pazartesi
  const tuesday1 = new Date('2026-12-08T16:30:00').toISOString(); // Salı (dayIndex=1)
  const tuesday2 = new Date('2026-12-08T17:30:00').toISOString();
  const tuesday3 = new Date('2026-12-08T18:30:00').toISOString();

  const blocks = [
    { blockId: 1, userId: 1, dersAdi: 'Matematik', konuNotu: 'Konu', baslangicZamani: tuesday1, sureDk: 50, molaDk: 10, durum: 'bekliyor' as const, kaynak: 'kural_motoru' as const },
    { blockId: 2, userId: 1, dersAdi: 'Fizik', konuNotu: 'Konu', baslangicZamani: tuesday2, sureDk: 50, molaDk: 10, durum: 'bekliyor' as const, kaynak: 'kural_motoru' as const },
    { blockId: 3, userId: 1, dersAdi: 'Kimya', konuNotu: 'Konu', baslangicZamani: tuesday3, sureDk: 50, molaDk: 10, durum: 'bekliyor' as const, kaynak: 'kural_motoru' as const },
  ];

  const result = applyScheduleOperations(
    blocks,
    [
      { type: 'lighten_day', dayIndex: 1, targetDurationDk: 30, maxBlocks: 2 },
      { type: 'move_subject_time', dersAdi: 'Matematik', hour: 9, minute: 0 },
    ],
    ref
  );

  assert.equal(result.deletedBlockIds.length, 1);
  assert.equal(result.updatedBlocks.length, 2);
  assert.equal(result.updatedBlocks[0].sureDk, 30);
  assert.equal(new Date(result.updatedBlocks[0].baslangicZamani).getHours(), 9);
});

test('computeParentSummaryFromData aggregates completed and missed counts cleanly', () => {
  const ref = new Date('2026-12-04T12:00:00');
  const demo = createDemoState(ref);
  const summary = computeParentSummaryFromData({
    blocks: demo.blocks,
    sessions: demo.sessions,
    referenceDate: ref,
  });

  assert.equal(summary.tamamlananOturumSayisi, 3);
  assert.equal(summary.kacirilanOturumSayisi, 2); // Dünkü 2 bekleyen blok
  assert.equal(summary.toplamOdakDakika, 145);
});

test('GRADE_OPTIONS covers grades 1 through 12 plus Mezun', () => {
  assert.equal(GRADE_OPTIONS.length, 13);
  assert.equal(GRADE_OPTIONS[0], '1. Sınıf');
  assert.equal(GRADE_OPTIONS[11], '12. Sınıf');
  assert.equal(GRADE_OPTIONS[12], 'Mezun');
});

test('PRESET_MESSAGES_100 provides 100 deep zero-API educational answers across 5 categories', () => {
  assert.equal(PRESET_MESSAGES_100.length, 100);
  const categories = new Set(PRESET_MESSAGES_100.map((m) => m.kategori));
  assert.equal(categories.size, 5);
  for (const cat of categories) {
    assert.equal(PRESET_MESSAGES_100.filter((m) => m.kategori === cat).length, 20);
  }
  const uniqueTitles = new Set(PRESET_MESSAGES_100.map((m) => m.baslik));
  assert.equal(uniqueTitles.size, 100);
  assert.ok(PRESET_MESSAGES_100.every((m) => m.baslik.length > 8 && m.cevapMetni.length > 200));
});

test('AI_PROVIDER_CATALOG includes EVREN with e-Devlet/18- warning and grouped models', () => {
  const evren = AI_PROVIDER_CATALOG.evren;
  assert.equal(evren.id, 'evren');
  assert.match(evren.portalUrl, /evren\.ssyz\.org\.tr/);
  assert.ok(evren.ageOrAuthWarning && evren.ageOrAuthWarning.includes('e-Devlet'));
  assert.equal(evren.models.length, 3);
});

test('mergeNvidiaDynamicModels filters embed/guard models and marks 70b+ as recommended', () => {
  const merged = mergeNvidiaDynamicModels([
    'nvidia/llama-3.1-nemotron-70b-instruct',
    'nvidia/nv-embedqa-e5-v5',
    'meta/llama-3.1-8b-instruct',
  ]);
  assert.equal(merged.some((m) => m.id.includes('embed')), false);
  const nemotron = merged.find((m) => m.id === 'nvidia/llama-3.1-nemotron-70b-instruct');
  assert.equal(nemotron?.tier, 'recommended');
  assert.equal(nemotron?.recommended, true);
});

test('parseGuideJsonResponse parses fenced JSON and handles plain text fallback', () => {
  const fenced = parseGuideJsonResponse(
    '```json\n{"reply":"Salı günü hafifletildi.","operations":[{"type":"lighten_day","dayIndex":1}]}\n```'
  );
  assert.equal(fenced.reply, 'Salı günü hafifletildi.');
  assert.equal(fenced.operations.length, 1);

  const plain = parseGuideJsonResponse('Matematik için günde 20 soru çözebilirsin.');
  assert.equal(plain.operations.length, 0);
  assert.match(plain.reply, /Matematik/);
});

test('calculateRuleSchedulePreview scales focus and rest buffers from energy and exam load', () => {
  const lowEnergy = calculateRuleSchedulePreview(30, 85);
  const highEnergy = calculateRuleSchedulePreview(90, 40);

  assert.equal(lowEnergy.badgeLabel, 'Koruyucu Ritim');
  assert.equal(lowEnergy.breakDk, 15);
  assert.ok(highEnergy.block1Dk > lowEnergy.block1Dk);
  assert.equal(highEnergy.items.length, 3);
  assert.equal(EMPATHETIC_COACH_SCENARIOS.length, 3);
  assert.equal(ROLE_SHOWCASE_DATA.ogrenci.cards.length, 3);
  assert.equal(ROLE_SHOWCASE_DATA.veli.cards.length, 3);
  assert.equal(ROLE_SHOWCASE_DATA.ogretmen.cards.length, 3);
});

test('clampGridOpacityPct and computeGridAlpha map 0-100% cleanly', () => {
  assert.equal(clampGridOpacityPct(-10), 0);
  assert.equal(clampGridOpacityPct(145), 100);
  assert.equal(clampGridOpacityPct(Number.NaN), DEFAULT_GRID_OPACITY_PCT);
  assert.deepEqual(computeGridAlpha(0), { pct: 0, darkAlpha: 0, lightAlpha: 0 });
  assert.deepEqual(computeGridAlpha(25), { pct: 25, darkAlpha: 0.03, lightAlpha: 0.04 });
  assert.deepEqual(computeGridAlpha(100), { pct: 100, darkAlpha: 0.12, lightAlpha: 0.16 });
});

test('clampBoxGlassPct and computeBoxGlassStyle map 0-100% from opaque to frosted to clear glass', () => {
  assert.equal(clampBoxGlassPct(-5), 0);
  assert.equal(clampBoxGlassPct(130), 100);
  assert.equal(clampBoxGlassPct(Number.NaN), DEFAULT_BOX_GLASS_PCT);

  const opaque = computeBoxGlassStyle(0);
  const frosted = computeBoxGlassStyle(50);
  const clear = computeBoxGlassStyle(100);

  assert.equal(opaque.pct, 0);
  assert.equal(opaque.blurPx, 0);
  assert.ok(opaque.darkAlpha > frosted.darkAlpha && frosted.darkAlpha > clear.darkAlpha);
  assert.ok(opaque.lightAlpha > frosted.lightAlpha && frosted.lightAlpha > clear.lightAlpha);
  assert.ok(opaque.oledAlpha > frosted.oledAlpha && frosted.oledAlpha > clear.oledAlpha);
  assert.ok(frosted.blurPx > clear.blurPx && clear.blurPx > 0);
  assert.ok(clear.darkModalAlpha >= 0.88 && clear.lightModalAlpha >= 0.9 && clear.oledModalAlpha >= 0.92);
});

test('executeLiveToolAction generates weekly schedule, adds/deletes blocks, updates profile, and starts focus', () => {
  const ref = new Date('2026-12-07T09:00:00');
  const demo = createDemoState(ref, 'ogrenci');
  const snapshot = {
    profile: demo.profile,
    blocks: demo.blocks,
    sessions: demo.sessions,
  };

  const generated = executeLiveToolAction({
    name: 'generate_weekly_plan',
    args: {
      musaitGunler: [0, 2, 4],
      baslangicSaati: '18:00',
      bitisSaati: '21:00',
      gunlukHedefDk: 100,
      oturumSuresiDk: 50,
      molaSuresiDk: 10,
      dersler: [
        { dersAdi: 'Matematik', haftalikSaatHedefi: 5, oncelik: 'yuksek' },
        { dersAdi: 'Fizik', haftalikSaatHedefi: 3, oncelik: 'orta' },
      ],
    },
    snapshot,
    now: ref,
  });

  assert.equal(generated.mutatedProfile, true);
  assert.equal(generated.mutatedBlocks, true);
  assert.ok((generated.replacedRulePlan?.length ?? 0) >= 6);
  assert.equal(generated.nextProfile.gunlukHedefDk, 100);

  const afterAdd = executeLiveToolAction({
    name: 'add_study_block',
    args: { dersAdi: 'Biyoloji', dayIndex: 1, hour: 19, minute: 30, sureDk: 40 },
    snapshot: { profile: generated.nextProfile, blocks: generated.nextBlocks, sessions: demo.sessions },
    now: ref,
  });
  assert.equal(afterAdd.mutatedBlocks, true);
  assert.ok(afterAdd.nextBlocks.some((b) => b.dersAdi === 'Biyoloji' && b.sureDk === 40));

  const focusOutcome = executeLiveToolAction({
    name: 'start_focus_block',
    args: { dersAdi: 'Biyoloji' },
    snapshot: { profile: afterAdd.nextProfile, blocks: afterAdd.nextBlocks, sessions: demo.sessions },
    now: ref,
  });
  assert.equal(focusOutcome.focusBlock?.dersAdi, 'Biyoloji');

  const afterDelete = executeLiveToolAction({
    name: 'delete_study_block',
    args: { dersAdi: 'Biyoloji' },
    snapshot: { profile: afterAdd.nextProfile, blocks: afterAdd.nextBlocks, sessions: demo.sessions },
    now: ref,
  });
  assert.equal(afterDelete.mutatedBlocks, true);
  assert.equal(afterDelete.nextBlocks.some((b) => b.dersAdi === 'Biyoloji'), false);

  const profileOutcome = executeLiveToolAction({
    name: 'update_study_profile',
    args: { hedefSinav: 'AYT Sayısal', gunlukHedefDk: 200 },
    snapshot,
    now: ref,
  });
  assert.equal(profileOutcome.nextProfile.hedefSinav, 'AYT Sayısal');
  assert.equal(profileOutcome.nextProfile.gunlukHedefDk, 200);
});

test('buildLiveCoachSystemInstruction and sanitizeVoiceName handle live voice context', () => {
  const demo = createDemoState(new Date('2026-12-07T09:00:00'), 'ogrenci');
  const prompt = buildLiveCoachSystemInstruction({
    profile: demo.profile,
    blocks: demo.blocks,
    sessions: demo.sessions,
  });
  assert.match(prompt, /TimeCoach AI/);
  assert.match(prompt, /generate_weekly_plan|start_focus_block/);
  assert.equal(sanitizeVoiceName('Kore'), 'Kore');
  assert.equal(sanitizeVoiceName('InvalidVoice'), 'Zephyr');
});

test('PCM audio helpers round-trip 16-bit audio and clamp RMS level', () => {
  const samples = new Float32Array([0, 0.5, -0.5, 0.25, -0.25]);
  const b64 = float32ToInt16Base64(samples);
  const decoded = base64ToInt16Float32(b64);
  assert.equal(decoded.length, samples.length);
  assert.ok(Math.abs(decoded[1] - 0.5) < 0.001);
  assert.ok(Math.abs(decoded[2] + 0.5) < 0.001);
  const rms = computeRmsLevel(samples);
  assert.ok(rms > 0 && rms <= 1);
});

test('Gemma 4 Live Voice prompt and JSON tool parser handle structured & plain-text replies', () => {
  const demo = createDemoState(new Date('2026-12-07T09:00:00'), 'ogrenci');
  const gemmaPrompt = buildGemmaVoiceSystemInstruction({
    profile: demo.profile,
    blocks: demo.blocks,
    sessions: demo.sessions,
  });
  assert.match(gemmaPrompt, /toolCalls/);

  const parsedJson = parseGemmaVoiceResponse(
    '```json\n{"reply":"Perşembeye 45 dk Fizik ekledim.","toolCalls":[{"name":"add_study_block","args":{"dersAdi":"Fizik","sureDk":45}}]}\n```'
  );
  assert.equal(parsedJson.reply, 'Perşembeye 45 dk Fizik ekledim.');
  assert.equal(parsedJson.toolCalls.length, 1);
  assert.equal(parsedJson.toolCalls[0].name, 'add_study_block');

  const parsedPlain = parseGemmaVoiceResponse('Merhaba! Bugün 25 dakikalık kısa bir tekrar ile başlayalım.');
  assert.equal(parsedPlain.toolCalls.length, 0);
  assert.match(parsedPlain.reply, /tekrar ile başlayalım/);
});
