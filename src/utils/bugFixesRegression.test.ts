// src/utils/bugFixesRegression.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDatabaseUrlConfig } from '../db/index.ts';
import { resolveAuthoritativeSyncRole } from '../db/users.ts';
import {
  canCompleteFocusSession,
  getMinimumCompletionElapsedSeconds,
} from './focus.ts';
import {
  appendLiveTranscriptItem,
  finalizeLiveTranscriptTurn,
} from '../hooks/useGeminiLiveCoach.ts';
import { buildRescueAvailableSlots } from '../lib/v2Service.ts';
import { validateRescueWeekJson } from '../lib/aiV2Schemas.ts';
import {
  hasExceededScrubDragThreshold,
  shouldCommitScrubNavigation,
} from './liquidGlassScrub.ts';

test('parseDatabaseUrlConfig handles cloud SSL, sslmode=disable, and localhost safely', () => {
  const cloud = parseDatabaseUrlConfig('postgresql://postgres:pw@db.example.supabase.co:5432/postgres');
  assert.ok(cloud);
  assert.equal(cloud.useSsl, true);

  const disabled = parseDatabaseUrlConfig('postgresql://postgres:pw@db.example.com:5432/postgres?sslmode=disable');
  assert.ok(disabled);
  assert.equal(disabled.useSsl, false);

  const local = parseDatabaseUrlConfig('postgresql://postgres:pw@localhost:5432/timecoach');
  assert.ok(local);
  assert.equal(local.useSsl, false);

  assert.equal(parseDatabaseUrlConfig('   '), null);
});

test('resolveAuthoritativeSyncRole enforces JWT role claim precedence over untrusted body role', () => {
  assert.equal(
    resolveAuthoritativeSyncRole({
      verifiedTokenRole: 'ogretmen',
      requestedBodyRole: 'veli',
    }),
    'ogretmen'
  );

  assert.equal(
    resolveAuthoritativeSyncRole({
      verifiedTokenRole: 'ogrenci',
      requestedBodyRole: 'ogretmen',
    }),
    'ogrenci'
  );

  assert.equal(
    resolveAuthoritativeSyncRole({
      verifiedTokenRole: undefined,
      requestedBodyRole: 'veli',
    }),
    'veli'
  );

  assert.equal(resolveAuthoritativeSyncRole({}), undefined);
});

test('canCompleteFocusSession blocks instant 0s completion and allows valid elapsed duration or approval timeout', () => {
  assert.equal(getMinimumCompletionElapsedSeconds(50), 60);
  assert.equal(getMinimumCompletionElapsedSeconds(1), 15);

  const blocked = canCompleteFocusSession({ targetMinutes: 50, elapsedSeconds: 0 });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.message && blocked.message.includes('60'));

  const allowedElapsed = canCompleteFocusSession({ targetMinutes: 50, elapsedSeconds: 60 });
  assert.equal(allowedElapsed.allowed, true);

  const allowedTimeout = canCompleteFocusSession({
    targetMinutes: 50,
    elapsedSeconds: 0,
    timeoutApprovalIstekId: 42,
  });
  assert.equal(allowedTimeout.allowed, true);
});

test('live transcript coalesces active streaming chunks but separates distinct non-streaming turns', () => {
  let list = appendLiveTranscriptItem([], {
    role: 'user',
    text: 'Merhaba',
    streaming: true,
  });
  list = appendLiveTranscriptItem(list, {
    role: 'user',
    text: 'koç nasılsın?',
    streaming: true,
  });
  assert.equal(list.length, 1);
  assert.equal(list[0].text, 'Merhaba koç nasılsın?');

  list = finalizeLiveTranscriptTurn(list);
  list = appendLiveTranscriptItem(list, {
    role: 'user',
    text: 'Matematik planı yapalım.',
    streaming: false,
  });
  assert.equal(list.length, 2);
  assert.equal(list[1].text, 'Matematik planı yapalım.');

  // Consecutive non-streaming assistant turns must remain separate bubbles
  list = appendLiveTranscriptItem(list, { role: 'assistant', text: 'Birinci yanıt', streaming: false });
  list = appendLiveTranscriptItem(list, { role: 'assistant', text: 'İkinci yanıt', streaming: false });
  assert.equal(list.length, 4);
});

test('buildRescueAvailableSlots avoids busy slots and validateRescueWeekJson accepts rescuedBlocks contract', () => {
  const futureBusy = new Date();
  futureBusy.setDate(futureBusy.getDate() + 1);
  futureBusy.setHours(18, 30, 0, 0);

  const slots = buildRescueAvailableSlots([
    {
      blockId: 1,
      userId: 1,
      dersAdi: 'Fizik',
      konuNotu: 'Optik',
      baslangicZamani: futureBusy.toISOString(),
      sureDk: 40,
      molaDk: 10,
      durum: 'bekliyor',
      kaynak: 'manuel',
    },
  ]);
  assert.ok(slots.length > 0);
  assert.equal(
    slots.some((s) => Math.abs(Date.parse(s.startIso) - futureBusy.getTime()) < 60_000),
    false
  );

  const validated = validateRescueWeekJson({
    summary: 'Kurtarıldı',
    rescuedBlocks: [
      {
        originalBlockId: 101,
        dersAdi: 'Matematik',
        konuNotu: 'Türev',
        originalStartIso: futureBusy.toISOString(),
        newStartIso: slots[0].startIso,
        durationMin: 30,
        compressionRatio: 0.7,
        strategy: 'core_summary',
        reason: 'Yük dengelendi',
      },
    ],
  });
  assert.ok(validated);
  assert.equal(validated.rescuedBlocks.length, 1);
  assert.equal(validated.rescuedBlocks[0].originalBlockId, 101);
});

test('mobile drawer touch drag commits scrub navigation without requiring hold delay', () => {
  assert.equal(hasExceededScrubDragThreshold(0, 12), true);
  assert.equal(
    shouldCommitScrubNavigation({
      didDrag: true,
      didHold: false,
      targetId: 'focus',
      currentId: 'dashboard',
    }),
    true
  );
});
