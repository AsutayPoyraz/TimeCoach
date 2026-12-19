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
  | 'weekly_digest_prefs';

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

