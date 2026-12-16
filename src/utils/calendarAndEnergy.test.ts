import test from 'node:test';
import assert from 'node:assert/strict';
import type { StudyBlock, WeeklyAvailability } from '../types/timecoach';
import {
  buildWeeklyScheduleIcs,
  classifySubjectCognitiveLoad,
  optimizeBlocksForEnergyWindow,
} from './calendarAndEnergy';

test('buildWeeklyScheduleIcs emits valid RFC 5545 VCALENDAR with VEVENTs and excludes skipped blocks', () => {
  const blocks: StudyBlock[] = [
    {
      blockId: 101,
      userId: 1,
      dersAdi: 'Matematik',
      konuNotu: 'Türev; maksimum-minimum, grafikler',
      baslangicZamani: '2026-12-17T09:00:00.000Z',
      sureDk: 50,
      molaDk: 10,
      durum: 'bekliyor',
      kaynak: 'kural_motoru',
    },
    {
      blockId: 102,
      userId: 1,
      dersAdi: 'Fizik',
      konuNotu: 'Atlandı',
      baslangicZamani: '2026-12-17T11:00:00.000Z',
      sureDk: 40,
      molaDk: 10,
      durum: 'atlandi',
      kaynak: 'manuel',
    },
  ];

  const ics = buildWeeklyScheduleIcs({ blocks, studentName: 'Deniz Yılmaz' });
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('END:VCALENDAR'));
  assert.ok(ics.includes('UID:timecoach-block-101@timecoach.app'));
  assert.ok(!ics.includes('timecoach-block-102@timecoach.app'));
  assert.ok(ics.includes('SUMMARY:Matematik (50 dk)'));
  assert.ok(ics.includes('TRIGGER:-PT15M'));
  assert.ok(ics.includes('Türev\\; maksimum-minimum\\, grafikler'));
});

test('optimizeBlocksForEnergyWindow swaps heavy subject into peak window without overlaps', () => {
  const now = new Date(2026, 11, 17, 7, 0, 0); // 17 Ara 2026 07:00 yerel
  const dayStart = (hour: number) => new Date(2026, 11, 17, hour, 0, 0).toISOString();

  const availability: WeeklyAvailability = {
    musaitGunler: [0, 1, 2, 3, 4],
    baslangicSaati: '08:00',
    bitisSaati: '21:00',
    dersler: [
      { dersAdi: 'Matematik', haftalikSaatHedefi: 5, oncelik: 'yuksek' },
      { dersAdi: 'Felsefe', haftalikSaatHedefi: 2, oncelik: 'normal' },
    ],
    dikkatDagiticiSiteler: [],
    peakEnergySlot: 'sabah', // 08:00 - 12:00
  };

  const blocks: StudyBlock[] = [
    {
      blockId: 1,
      userId: 1,
      dersAdi: 'Felsefe',
      konuNotu: 'Kavram özeti',
      baslangicZamani: dayStart(9), // Sabah zirve penceresinde hafif ders
      sureDk: 50,
      molaDk: 10,
      durum: 'bekliyor',
      kaynak: 'kural_motoru',
    },
    {
      blockId: 2,
      userId: 1,
      dersAdi: 'Matematik',
      konuNotu: 'İntegral test',
      baslangicZamani: dayStart(19), // Akşamda ağır ders
      sureDk: 50,
      molaDk: 10,
      durum: 'bekliyor',
      kaynak: 'kural_motoru',
    },
  ];

  assert.equal(classifySubjectCognitiveLoad('Matematik'), 'yuksek_bilissel');
  assert.equal(classifySubjectCognitiveLoad('Felsefe'), 'hafif');

  const plan = optimizeBlocksForEnergyWindow({ blocks, availability, now });
  assert.equal(plan.swappedCount, 1);
  assert.equal(plan.updates.length, 2);

  const mathUpdate = plan.updates.find((u) => u.blockId === 2);
  const philUpdate = plan.updates.find((u) => u.blockId === 1);
  assert.ok(mathUpdate && philUpdate);
  assert.equal(new Date(mathUpdate.newIso).getHours(), 9);
  assert.equal(new Date(philUpdate.newIso).getHours(), 19);
});
