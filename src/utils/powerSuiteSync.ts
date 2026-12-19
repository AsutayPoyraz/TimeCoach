// src/utils/powerSuiteSync.ts
// Power Suite modülleri için Cloud SQL senkronizasyon istemcisi + localStorage önbelleği.
// Gerçek oturumlarda sunucu API'leri ile çoklu cihaz eşitlemesi yapar; demo modunda yerel çalışır.

import { supabase } from '../lib/supabase.ts';
import type { ParentTeacherAppointment, TeacherAvailabilitySlot } from './powerSuite.ts';
import { readPowerJson, writePowerJson } from './powerSuite.ts';

export type PowerSuiteScope =
  | 'flashcards'
  | 'books'
  | 'notes'
  | 'video_resources'
  | 'optical_history'
  | 'lap_history'
  | 'home_plan'
  | 'attendance'
  | 'blueprints'
  | 'private_notes'
  | 'remedial_impacts'
  | 'teacher_availability'
  | 'team_goals'
  | 'push_subscriptions'
  | 'push_preferences'
  | 'school_grades'
  | 'reading_history'
  | 'concept_maps'
  | 'buddy_commitments'
  | 'weekend_rhythm'
  | 'confidence_polls'
  | 'preference_list'
  | 'habit_chains'
  | 'exam_prep_checklist'
  | 'term_reflections'
  | 'assignment_rubrics'
  | 'exam_pacing_plans'
  | 'custom_tags'
  | 'teacher_meetings'
  | 'class_pulse_polls'
  | 'homework_templates'
  | 'ui_density'
  | 'weekly_digest_prefs'
  | 'class_team_sprints';

export async function getPowerSuiteAuthHeaders(): Promise<Record<string, string> | null> {
  if (!supabase) return null;
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return null;
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };
  } catch {
    return null;
  }
}

const getAuthHeaders = getPowerSuiteAuthHeaders;

export async function fetchPowerSuiteScopeResult<T>(
  scope: PowerSuiteScope,
  localKey: string,
  fallback: T
): Promise<{ found: boolean; data: T }> {
  const localVal = readPowerJson<T>(localKey, fallback);
  const headers = await getAuthHeaders();
  if (!headers) return { found: false, data: localVal };

  try {
    const res = await fetch(`/api/power-suite/${encodeURIComponent(scope)}`, {
      method: 'GET',
      headers,
    });
    if (!res.ok) return { found: false, data: localVal };
    const json = (await res.json()) as { found?: boolean; data?: T };
    if (json.found && json.data !== undefined && json.data !== null) {
      writePowerJson(localKey, json.data);
      return { found: true, data: json.data };
    }
    return { found: false, data: localVal };
  } catch {
    return { found: false, data: localVal };
  }
}

export async function fetchPowerSuiteScope<T>(
  scope: PowerSuiteScope,
  localKey: string,
  fallback: T
): Promise<T> {
  const result = await fetchPowerSuiteScopeResult<T>(scope, localKey, fallback);
  return result.data;
}

export async function fetchSharedTeamGoalHours(scopeKey: string): Promise<number | null> {
  const headers = await getAuthHeaders();
  if (!headers) return null;
  try {
    const res = await fetch(`/api/team-goals/${encodeURIComponent(scopeKey)}`, {
      method: 'GET',
      headers,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { found?: boolean; goalHours?: number | null };
    return json.found && typeof json.goalHours === 'number' ? json.goalHours : null;
  } catch {
    return null;
  }
}

export async function saveSharedTeamGoalHours(
  scopeKey: string,
  goalHours: number
): Promise<boolean> {
  const headers = await getAuthHeaders();
  if (!headers) return false;
  try {
    const res = await fetch(`/api/team-goals/${encodeURIComponent(scopeKey)}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ goalHours }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

function parseClassGroupIdFromKey(classKey: string): number | null {
  const m = /^class_(\d+)$/.exec(String(classKey ?? '').trim());
  if (!m) return null;
  const id = Number(m[1]);
  return Number.isInteger(id) && id > 0 ? id : null;
}

export async function fetchClassPulseEntries<T>(
  classKey: string,
  localKey: string
): Promise<T[]> {
  const localVal = readPowerJson<T[]>(localKey, []);
  const grupId = parseClassGroupIdFromKey(classKey);
  const headers = await getAuthHeaders();
  if (!headers || !grupId) {
    return Array.isArray(localVal) ? localVal : [];
  }
  try {
    const res = await fetch(`/api/class-pulse/${encodeURIComponent(String(grupId))}`, {
      method: 'GET',
      headers,
    });
    if (!res.ok) return Array.isArray(localVal) ? localVal : [];
    const json = (await res.json()) as { entries?: T[] };
    if (Array.isArray(json.entries)) {
      writePowerJson(localKey, json.entries);
      return json.entries;
    }
    return Array.isArray(localVal) ? localVal : [];
  } catch {
    return Array.isArray(localVal) ? localVal : [];
  }
}

export async function submitAnonymousClassPulse<T>(
  classKey: string,
  localKey: string,
  entry: T & { understanding: number; workload: number; stress: number; comment?: string; weekKey: string }
): Promise<{ ok: boolean; error?: string }> {
  const grupId = parseClassGroupIdFromKey(classKey);
  const headers = await getAuthHeaders();
  if (!headers || !grupId) {
    const existing = readPowerJson<T[]>(localKey, []);
    const next = [...(Array.isArray(existing) ? existing : []), entry].slice(-200);
    writePowerJson(localKey, next);
    return { ok: true };
  }
  try {
    const res = await fetch(`/api/class-pulse/${encodeURIComponent(String(grupId))}`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        understanding: entry.understanding,
        workload: entry.workload,
        stress: entry.stress,
        comment: entry.comment,
        weekKey: entry.weekKey,
      }),
    });
    if (!res.ok) {
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      return { ok: false, error: json.error || 'Anonim yanıt sunucuya kaydedilemedi.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Sunucuya ulaşılamadığı için yanıt gönderilemedi.' };
  }
}

export interface ClassTeamSprintState {
  sprintId: string;
  grupId: number;
  topicId: string;
  dersAdi: string;
  konu: string;
  durationMin: number;
  startedAt: string;
  endsAt: string;
  teamA: { score: number; submissions: number };
  teamB: { score: number; submissions: number };
  myTeam?: 'A' | 'B';
  alreadySubmitted?: boolean;
}

function classSprintLocalKey(grupId: number): string {
  return `timecoach_class_sprint_v1_${grupId}`;
}

export async function fetchClassSprint(
  grupId: number,
  fallbackSeed = 1
): Promise<ClassTeamSprintState | null> {
  if (!Number.isInteger(grupId) || grupId <= 0) return null;
  const localKey = classSprintLocalKey(grupId);
  const localVal = readPowerJson<ClassTeamSprintState | null>(localKey, null);
  const headers = await getAuthHeaders();
  if (!headers) {
    if (!localVal) return null;
    return {
      ...localVal,
      myTeam: localVal.myTeam ?? (Math.abs(Math.round(fallbackSeed)) % 2 === 0 ? 'A' : 'B'),
    };
  }
  try {
    const res = await fetch(`/api/class-sprint/${encodeURIComponent(String(grupId))}`, {
      method: 'GET',
      headers,
    });
    if (!res.ok) return localVal;
    const json = (await res.json()) as { sprint?: ClassTeamSprintState | null };
    if (json.sprint) {
      writePowerJson(localKey, json.sprint);
      return json.sprint;
    }
    return null;
  } catch {
    return localVal;
  }
}

export async function startTeacherClassSprint(
  grupId: number,
  payload: { topicId: string; dersAdi: string; konu: string; durationMin?: number }
): Promise<{ ok: boolean; sprint?: ClassTeamSprintState; error?: string }> {
  if (!Number.isInteger(grupId) || grupId <= 0) {
    return { ok: false, error: 'Geçersiz sınıf seçimi.' };
  }
  const durationMin = Math.max(2, Math.min(15, Math.round(payload.durationMin ?? 5)));
  const now = new Date();
  const endsAt = new Date(now.getTime() + durationMin * 60_000);
  const localKey = classSprintLocalKey(grupId);
  const localSprint: ClassTeamSprintState = {
    sprintId: `sprint-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    grupId,
    topicId: payload.topicId,
    dersAdi: payload.dersAdi,
    konu: payload.konu,
    durationMin,
    startedAt: now.toISOString(),
    endsAt: endsAt.toISOString(),
    teamA: { score: 0, submissions: 0 },
    teamB: { score: 0, submissions: 0 },
  };

  const headers = await getAuthHeaders();
  if (!headers) {
    writePowerJson(localKey, localSprint);
    return { ok: true, sprint: localSprint };
  }

  try {
    const res = await fetch(`/api/class-sprint/${encodeURIComponent(String(grupId))}`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        topicId: payload.topicId,
        dersAdi: payload.dersAdi,
        konu: payload.konu,
        durationMin,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      sprint?: ClassTeamSprintState;
      error?: string;
    };
    if (!res.ok || !json.sprint) {
      return { ok: false, error: json.error || 'Takım sprinti başlatılamadı.' };
    }
    writePowerJson(localKey, json.sprint);
    return { ok: true, sprint: json.sprint };
  } catch {
    return { ok: false, error: 'Sunucuya ulaşılamadığı için sprint başlatılamadı.' };
  }
}

export async function submitStudentClassSprint(
  grupId: number,
  payload: {
    sprintId: string;
    correctCount: number;
    elapsedSec: number;
    fallbackSeed?: number;
  }
): Promise<{
  ok: boolean;
  sprint?: ClassTeamSprintState;
  earnedPoints?: number;
  team?: 'A' | 'B';
  error?: string;
}> {
  if (!Number.isInteger(grupId) || grupId <= 0) {
    return { ok: false, error: 'Geçersiz sınıf seçimi.' };
  }
  const localKey = classSprintLocalKey(grupId);
  const headers = await getAuthHeaders();
  if (!headers) {
    const existing = readPowerJson<ClassTeamSprintState | null>(localKey, null);
    if (!existing || existing.sprintId !== payload.sprintId) {
      return { ok: false, error: 'Aktif sprint bulunamadı.' };
    }
    const team: 'A' | 'B' =
      existing.myTeam ?? (Math.abs(Math.round(payload.fallbackSeed ?? 1)) % 2 === 0 ? 'A' : 'B');
    const safeCorrect = Math.max(0, Math.min(10, Math.round(payload.correctCount)));
    const safeSec = Math.max(5, Math.min(600, Math.round(payload.elapsedSec)));
    const speedBonus = safeCorrect > 0 ? Math.max(0, Math.round((120 - Math.min(120, safeSec)) / 6)) : 0;
    const earnedPoints = safeCorrect * 25 + speedBonus;
    const updated: ClassTeamSprintState = {
      ...existing,
      teamA:
        team === 'A'
          ? { score: existing.teamA.score + earnedPoints, submissions: existing.teamA.submissions + 1 }
          : existing.teamA,
      teamB:
        team === 'B'
          ? { score: existing.teamB.score + earnedPoints, submissions: existing.teamB.submissions + 1 }
          : existing.teamB,
      myTeam: team,
      alreadySubmitted: true,
    };
    writePowerJson(localKey, updated);
    return { ok: true, sprint: updated, earnedPoints, team };
  }

  try {
    const res = await fetch(`/api/class-sprint/${encodeURIComponent(String(grupId))}/submit`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        sprintId: payload.sprintId,
        correctCount: payload.correctCount,
        elapsedSec: payload.elapsedSec,
      }),
    });
    const json = (await res.json().catch(() => ({}))) as {
      sprint?: ClassTeamSprintState;
      earnedPoints?: number;
      team?: 'A' | 'B';
      error?: string;
    };
    if (!res.ok || !json.sprint) {
      return { ok: false, error: json.error || 'Sprint puanı gönderilemedi.' };
    }
    writePowerJson(localKey, json.sprint);
    return {
      ok: true,
      sprint: json.sprint,
      earnedPoints: json.earnedPoints,
      team: json.team,
    };
  } catch {
    return { ok: false, error: 'Sunucuya ulaşılamadığı için sprint skoru kaydedilemedi.' };
  }
}

export async function fetchClassCommonTraps<T>(grupId: number): Promise<T[] | null> {
  const headers = await getAuthHeaders();
  if (!headers || !Number.isInteger(grupId) || grupId <= 0) return null;
  try {
    const res = await fetch(`/api/teacher/class-common-traps/${encodeURIComponent(String(grupId))}`, {
      method: 'GET',
      headers,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { topics?: T[] };
    return Array.isArray(json.topics) ? json.topics : null;
  } catch {
    return null;
  }
}

export async function savePowerSuiteScope<T>(
  scope: PowerSuiteScope,
  localKey: string,
  data: T
): Promise<void> {
  writePowerJson(localKey, data);
  const headers = await getAuthHeaders();
  if (!headers) return;

  try {
    await fetch(`/api/power-suite/${encodeURIComponent(scope)}`, {
      method: 'PUT',
      headers,
      body: JSON.stringify({ data }),
    });
  } catch {
    // Çevrimdışı ise yerel önbellekte kalır
  }
}

export async function fetchSyncedAppointments(
  localKey: string
): Promise<ParentTeacherAppointment[]> {
  const localVal = readPowerJson<ParentTeacherAppointment[]>(localKey, []);
  const headers = await getAuthHeaders();
  if (!headers) return localVal;

  try {
    const res = await fetch('/api/appointments', { method: 'GET', headers });
    if (!res.ok) return localVal;
    const json = (await res.json()) as { appointments?: ParentTeacherAppointment[] };
    if (Array.isArray(json.appointments)) {
      writePowerJson(localKey, json.appointments);
      return json.appointments;
    }
    return localVal;
  } catch {
    return localVal;
  }
}

export async function createSyncedAppointment(
  localKey: string,
  payload: Omit<ParentTeacherAppointment, 'id' | 'status' | 'createdAt'>
): Promise<ParentTeacherAppointment> {
  const fallbackItem: ParentTeacherAppointment = {
    ...payload,
    id: `apt-${Date.now()}`,
    status: 'bekliyor',
    createdAt: new Date().toISOString(),
  };

  const headers = await getAuthHeaders();
  if (!headers) {
    const latest = readPowerJson<ParentTeacherAppointment[]>(localKey, []);
    const next = [fallbackItem, ...latest];
    writePowerJson(localKey, next);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('timecoach-appointments-updated'));
    }
    return fallbackItem;
  }

  try {
    const res = await fetch('/api/appointments', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error('API failed');
    const json = (await res.json()) as { appointment?: ParentTeacherAppointment };
    const saved = json.appointment ?? fallbackItem;
    const latest = readPowerJson<ParentTeacherAppointment[]>(localKey, []);
    const next = [saved, ...latest.filter((a) => a.id !== saved.id)];
    writePowerJson(localKey, next);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('timecoach-appointments-updated'));
    }
    return saved;
  } catch {
    const latest = readPowerJson<ParentTeacherAppointment[]>(localKey, []);
    const next = [fallbackItem, ...latest];
    writePowerJson(localKey, next);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('timecoach-appointments-updated'));
    }
    return fallbackItem;
  }
}

export async function updateSyncedAppointmentStatus(
  localKey: string,
  appointmentId: string,
  status: 'onaylandi' | 'reddedildi',
  teacherNote?: string
): Promise<ParentTeacherAppointment[]> {
  const latest = readPowerJson<ParentTeacherAppointment[]>(localKey, []);
  const optimistic = latest.map((a) =>
    a.id === appointmentId ? { ...a, status, teacherNote: teacherNote ?? a.teacherNote } : a
  );
  writePowerJson(localKey, optimistic);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('timecoach-appointments-updated'));
  }

  const headers = await getAuthHeaders();
  if (!headers) return optimistic;

  try {
    await fetch(`/api/appointments/${encodeURIComponent(appointmentId)}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ status, teacherNote }),
    });
  } catch {
    // Çevrimdışıysa yerel durum korunur
  }
  return optimistic;
}

export const TEACHER_AVAILABILITY_KEY = 'timecoach_teacher_availability_v1';

export async function fetchTeacherAvailability(): Promise<TeacherAvailabilitySlot[]> {
  const localVal = readPowerJson<TeacherAvailabilitySlot[]>(TEACHER_AVAILABILITY_KEY, []);
  const headers = await getAuthHeaders();
  if (!headers) return localVal;

  try {
    const res = await fetch('/api/appointments/availability', { method: 'GET', headers });
    if (!res.ok) return localVal;
    const json = (await res.json()) as { slots?: TeacherAvailabilitySlot[] };
    if (Array.isArray(json.slots)) {
      writePowerJson(TEACHER_AVAILABILITY_KEY, json.slots);
      return json.slots;
    }
    return localVal;
  } catch {
    return localVal;
  }
}

export async function saveTeacherAvailability(
  slots: TeacherAvailabilitySlot[]
): Promise<void> {
  writePowerJson(TEACHER_AVAILABILITY_KEY, slots);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('timecoach-availability-updated'));
  }
  const headers = await getAuthHeaders();
  if (!headers) return;

  try {
    await fetch('/api/appointments/availability', {
      method: 'PUT',
      headers,
      body: JSON.stringify({ slots }),
    });
  } catch {
    // Çevrimdışıysa yerel önbellekte kalır
  }
}

export const BACKUP_IMPORTED_EVENT = 'timecoach-backup-imported';
export const PUSH_PREFS_UPDATED_EVENT = 'timecoach-push-prefs-updated';

const POWER_SUITE_LOCAL_KEY_PREFIX: Record<string, string> = {
  lap_history: 'pace_laps',
  video_resources: 'videos',
  home_plan: 'home_plan_checks',
  reading_history: 'reading_speed',
  buddy_commitments: 'buddy',
  exam_pacing_plans: 'exam_pacing',
  blueprints: 'exam_blueprints',
  ui_density: 'ui_density',
  weekly_digest_prefs: 'weekly_digest_prefs',
};

export function resolvePowerSuiteLocalKey(scope: string, userSuffix: string): string {
  const mapped = POWER_SUITE_LOCAL_KEY_PREFIX[scope] ?? scope;
  return `timecoach_${mapped}_v1_${userSuffix}`;
}

export async function fetchPushPreferences<T>(storageKey: string, fallback: T): Promise<T> {
  const localVal = readPowerJson<T>(storageKey, fallback);
  const headers = await getAuthHeaders();
  if (!headers) return localVal;
  try {
    const res = await fetch('/api/push/preferences', { method: 'GET', headers });
    if (!res.ok) return localVal;
    const json = (await res.json()) as { prefs?: T };
    if (json.prefs && typeof json.prefs === 'object') {
      writePowerJson(storageKey, json.prefs);
      return json.prefs;
    }
    return localVal;
  } catch {
    return localVal;
  }
}

export async function savePushPreferences<T>(storageKey: string, prefs: T): Promise<void> {
  writePowerJson(storageKey, prefs);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(PUSH_PREFS_UPDATED_EVENT));
  }
  const headers = await getAuthHeaders();
  if (!headers) return;
  try {
    await fetch('/api/push/preferences', {
      method: 'PUT',
      headers,
      body: JSON.stringify(prefs),
    });
  } catch {
    // Çevrimdışıysa yerel önbellekte kalır
  }
}

export async function sendTestWebPush(): Promise<{
  ok: boolean;
  sentCount: number;
  configured: boolean;
  message: string;
}> {
  const headers = await getAuthHeaders();
  if (!headers) {
    return {
      ok: false,
      sentCount: 0,
      configured: false,
      message: 'Demo modunda sunucu push testi yerine tarayıcı bildirimi gösterildi.',
    };
  }
  try {
    const res = await fetch('/api/push/test', {
      method: 'POST',
      headers,
      body: JSON.stringify({}),
    });
    const json = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      sentCount?: number;
      configured?: boolean;
      message?: string;
      error?: string;
    };
    if (!res.ok) {
      return {
        ok: false,
        sentCount: 0,
        configured: Boolean(json.configured),
        message: json.error || json.message || 'Test bildirimi gönderilemedi.',
      };
    }
    return {
      ok: Boolean(json.ok),
      sentCount: Number(json.sentCount ?? 0),
      configured: Boolean(json.configured),
      message: json.message || 'Test bildirimi gönderildi.',
    };
  } catch {
    return {
      ok: false,
      sentCount: 0,
      configured: false,
      message: 'Sunucuya ulaşılamadığı için test bildirimi gönderilemedi.',
    };
  }
}

