// src/utils/phase3Features.ts
// Faz 3 saf iş mantığı yardımcıları:
// - Veli günlük/haftalık odak trendi ve planlanan vs. gerçekleşen blok süreleri
// - Öğretmen sınıf bazlı pilot metrik filtreleme
// - Odak sayacı sıfırlama durumu
// - Sayfa yenileme (F5) oturum kalıcılığı (sessionStorage + localStorage)

import type {
  BlockStatus,
  ClassGroupSummary,
  FocusSession,
  ParentDailyFocusPoint,
  ParentStudentSummary,
  StudyBlock,
  TeacherPilotStats,
  UserRole,
} from '../types/timecoach.ts';
import { toYmdLocal } from './academicFeatures.ts';

const SHORT_TR_DAYS = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'] as const;

export function buildParentBlocksWithActualDuration(params: {
  blocks: Array<{
    blockId: number;
    dersAdi: string;
    baslangicZamani: string;
    sureDk: number;
    durum: BlockStatus;
  }>;
  sessions: Array<Pick<FocusSession, 'blockId' | 'gerceklesenSure' | 'veliOnayDurumu'>>;
}): ParentStudentSummary['haftalikBloklar'] {
  const actualByBlock = new Map<number, number>();
  for (const s of params.sessions) {
    if (s.veliOnayDurumu === 'reddedildi') continue;
    actualByBlock.set(
      s.blockId,
      (actualByBlock.get(s.blockId) ?? 0) + Math.max(0, Math.round(s.gerceklesenSure || 0))
    );
  }

  return params.blocks.map((b) => {
    const recorded = actualByBlock.get(b.blockId);
    const gerceklesenSureDk =
      recorded !== undefined && recorded > 0
        ? recorded
        : b.durum === 'tamamlandi'
        ? Math.max(0, Math.round(b.sureDk || 0))
        : null;
    return {
      blockId: b.blockId,
      dersAdi: b.dersAdi,
      baslangicZamani: b.baslangicZamani,
      sureDk: b.sureDk,
      gerceklesenSureDk,
      durum: b.durum,
    };
  });
}

export function buildParentDailyFocusTrend(params: {
  gunlukHedefDk: number;
  blocks: Array<Pick<StudyBlock, 'blockId' | 'baslangicZamani' | 'sureDk' | 'durum'>>;
  sessions: Array<
    Pick<FocusSession, 'blockId' | 'gerceklesenSure' | 'baslangicZamani' | 'bitisZamani' | 'veliOnayDurumu'>
  >;
  referenceDate?: Date;
  days?: number;
}): ParentDailyFocusPoint[] {
  const days = Math.max(1, Math.min(14, params.days ?? 7));
  const ref = params.referenceDate ? new Date(params.referenceDate) : new Date();
  ref.setHours(0, 0, 0, 0);

  const targetMinutes = Math.max(30, Math.round(params.gunlukHedefDk || 150));

  const points: ParentDailyFocusPoint[] = [];
  const pointByKey = new Map<string, ParentDailyFocusPoint>();

  for (let offset = -(days - 1); offset <= 0; offset += 1) {
    const d = new Date(ref);
    d.setDate(ref.getDate() + offset);
    const dateKey = toYmdLocal(d);
    const label =
      offset === 0 ? 'Bugün' : `${SHORT_TR_DAYS[d.getDay()]} ${String(d.getDate()).padStart(2, '0')}`;
    const point: ParentDailyFocusPoint = {
      dateKey,
      label,
      plannedMinutes: 0,
      actualMinutes: 0,
      targetMinutes,
    };
    points.push(point);
    pointByKey.set(dateKey, point);
  }

  const blockIdsWithSessions = new Set<number>();
  for (const s of params.sessions) {
    if (s.veliOnayDurumu === 'reddedildi') continue;
    blockIdsWithSessions.add(s.blockId);
    const ts = new Date(s.bitisZamani || s.baslangicZamani);
    if (Number.isNaN(ts.getTime())) continue;
    const key = toYmdLocal(ts);
    const bucket = pointByKey.get(key);
    if (bucket) {
      bucket.actualMinutes += Math.max(0, Math.round(s.gerceklesenSure || 0));
    }
  }

  for (const blk of params.blocks) {
    const ts = new Date(blk.baslangicZamani);
    if (Number.isNaN(ts.getTime())) continue;
    const key = toYmdLocal(ts);
    const bucket = pointByKey.get(key);
    if (!bucket) continue;
    bucket.plannedMinutes += Math.max(0, Math.round(blk.sureDk || 0));
    if (blk.durum === 'tamamlandi' && !blockIdsWithSessions.has(blk.blockId)) {
      bucket.actualMinutes += Math.max(0, Math.round(blk.sureDk || 0));
    }
  }

  return points;
}

export function computeGroupFilteredTeacherStats(params: {
  overallStats: TeacherPilotStats | null;
  selectedGroupId: number | 'all';
  groups: ClassGroupSummary[];
  perGroupStatsMap?: Record<number, TeacherPilotStats> | null;
}): TeacherPilotStats | null {
  if (!params.overallStats) return null;
  if (params.selectedGroupId === 'all') {
    return params.overallStats;
  }

  const group = params.groups.find((g) => g.grupId === params.selectedGroupId);
  if (!group) return params.overallStats;

  const currentMemberCount =
    Array.isArray(group.uyeler) && group.uyeler.length >= 0
      ? group.uyeler.length
      : Math.max(0, group.uyeSayisi);

  const preset = params.perGroupStatsMap?.[group.grupId];
  if (preset) {
    const originalStudents = Math.max(1, preset.toplamOgrenci || currentMemberCount || 1);
    const ratio =
      currentMemberCount === originalStudents
        ? 1
        : Math.max(0, currentMemberCount) / originalStudents;
    const scaledDers = preset.dersDagilimi.map((row) => ({
      dersAdi: row.dersAdi,
      blokSayisi: Math.max(0, Math.round(row.blokSayisi * ratio)),
      tamamlananSayisi: Math.max(0, Math.round(row.tamamlananSayisi * ratio)),
    }));
    const scaledTotalSessions = scaledDers.reduce((acc, r) => acc + r.tamamlananSayisi, 0);
    return {
      ...preset,
      toplamOgrenci: currentMemberCount,
      toplamTamamlananOturum: scaledTotalSessions,
      ortalamaHaftalikOdakDk: currentMemberCount === 0 ? 0 : preset.ortalamaHaftalikOdakDk,
      ortalamaTamamlanmaOrani: currentMemberCount === 0 ? 0 : preset.ortalamaTamamlanmaOrani,
      ortalamaDikkatUyarisi: currentMemberCount === 0 ? 0 : preset.ortalamaDikkatUyarisi,
      dersDagilimi: scaledDers,
    };
  }

  const submittedCount = group.assignments.reduce(
    (acc, a) => acc + (a.submissions?.length ?? 0),
    0
  );
  return {
    toplamOgrenci: currentMemberCount,
    toplamTamamlananOturum: submittedCount,
    ortalamaTamamlanmaOrani:
      currentMemberCount > 0 && group.assignments.length > 0
        ? Math.min(100, Math.round((submittedCount / (currentMemberCount * group.assignments.length)) * 100))
        : 0,
    ortalamaHaftalikOdakDk: currentMemberCount > 0 ? Math.max(40, submittedCount * 25) : 0,
    ortalamaDikkatUyarisi: currentMemberCount > 0 ? 1.8 : 0,
    dersDagilimi:
      submittedCount > 0
        ? [
            {
              dersAdi: 'Sınıf Ödev & Odak',
              blokSayisi: Math.max(submittedCount, currentMemberCount * Math.max(1, group.assignments.length)),
              tamamlananSayisi: submittedCount,
            },
          ]
        : [],
  };
}

export function validateAssignmentDueDate(sonTarih?: string | null): {
  ok: boolean;
  isoValue: string | null;
  error?: string;
} {
  const trimmed = (sonTarih ?? '').trim();
  if (!trimmed) {
    return { ok: true, isoValue: null };
  }
  const parsed = new Date(trimmed.length === 10 ? `${trimmed}T23:59:00` : trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return { ok: false, isoValue: null, error: 'Lütfen geçerli bir son teslim tarihi seçin.' };
  }
  return { ok: true, isoValue: parsed.toISOString() };
}

export function toDateInputValue(isoOrDate?: string | null): string {
  if (!isoOrDate) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrDate.trim())) return isoOrDate.trim();
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return '';
  return toYmdLocal(d);
}

export function createResetFocusTimerSnapshot(targetMinutes: number): {
  isRunning: boolean;
  remainingSeconds: number;
  distractionCount: number;
  warnings: never[];
} {
  const safeMinutes = Math.max(1, Math.round(targetMinutes || 50));
  return {
    isRunning: false,
    remainingSeconds: safeMinutes * 60,
    distractionCount: 0,
    warnings: [],
  };
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface StoredActiveDemoSessionPayload {
  authMode: 'demo';
  role: UserRole;
  sinifDuzeyi?: string;
}

export const ACTIVE_DEMO_SESSION_STORAGE_KEY = 'timecoach_active_session_v1';
export const ACTIVE_TAB_SESSION_KEY = 'timecoach_active_tab_v1';

function resolveDefaultStorages(): {
  session: StorageLike | null;
  local: StorageLike | null;
} {
  if (typeof window === 'undefined') {
    return { session: null, local: null };
  }
  let session: StorageLike | null = null;
  let local: StorageLike | null = null;
  try {
    session = window.sessionStorage;
  } catch {
    session = null;
  }
  try {
    local = window.localStorage;
  } catch {
    local = null;
  }
  return { session, local };
}

export function writeStoredDemoSession(
  payload: StoredActiveDemoSessionPayload,
  storages?: { session?: StorageLike | null; local?: StorageLike | null }
): void {
  const defaults = storages ? null : resolveDefaultStorages();
  const sessionStore = storages ? storages.session : defaults?.session;
  const localStore = storages ? storages.local : defaults?.local;
  const serialized = JSON.stringify(payload);
  try {
    sessionStore?.setItem(ACTIVE_DEMO_SESSION_STORAGE_KEY, serialized);
  } catch {
    // sessiz geç
  }
  try {
    localStore?.setItem(ACTIVE_DEMO_SESSION_STORAGE_KEY, serialized);
  } catch {
    // sessiz geç
  }
}

export function readStoredDemoSession(storages?: {
  session?: StorageLike | null;
  local?: StorageLike | null;
}): StoredActiveDemoSessionPayload | null {
  const defaults = storages ? null : resolveDefaultStorages();
  const sessionStore = storages ? storages.session : defaults?.session;
  const localStore = storages ? storages.local : defaults?.local;

  for (const store of [sessionStore, localStore]) {
    if (!store) continue;
    try {
      const raw = store.getItem(ACTIVE_DEMO_SESSION_STORAGE_KEY);
      if (!raw) continue;
      const parsed = JSON.parse(raw) as Partial<StoredActiveDemoSessionPayload>;
      if (
        parsed?.authMode === 'demo' &&
        (parsed.role === 'ogrenci' || parsed.role === 'veli' || parsed.role === 'ogretmen')
      ) {
        return {
          authMode: 'demo',
          role: parsed.role,
          sinifDuzeyi: typeof parsed.sinifDuzeyi === 'string' ? parsed.sinifDuzeyi : undefined,
        };
      }
    } catch {
      // diğer depoyu dene
    }
  }
  return null;
}

export function clearStoredDemoSession(storages?: {
  session?: StorageLike | null;
  local?: StorageLike | null;
}): void {
  const defaults = storages ? null : resolveDefaultStorages();
  const sessionStore = storages ? storages.session : defaults?.session;
  const localStore = storages ? storages.local : defaults?.local;
  try {
    sessionStore?.removeItem(ACTIVE_DEMO_SESSION_STORAGE_KEY);
    sessionStore?.removeItem(ACTIVE_TAB_SESSION_KEY);
  } catch {
    // yoksay
  }
  try {
    localStore?.removeItem(ACTIVE_DEMO_SESSION_STORAGE_KEY);
    localStore?.removeItem(ACTIVE_TAB_SESSION_KEY);
  } catch {
    // yoksay
  }
}
