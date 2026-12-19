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
  | 'exam_pacing_plans';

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

export async function fetchPowerSuiteScope<T>(
  scope: PowerSuiteScope,
  localKey: string,
  fallback: T
): Promise<T> {
  const localVal = readPowerJson<T>(localKey, fallback);
  const headers = await getAuthHeaders();
  if (!headers) return localVal;

  try {
    const res = await fetch(`/api/power-suite/${encodeURIComponent(scope)}`, {
      method: 'GET',
      headers,
    });
    if (!res.ok) return localVal;
    const json = (await res.json()) as { found?: boolean; data?: T };
    if (json.found && json.data !== undefined && json.data !== null) {
      writePowerJson(localKey, json.data);
      return json.data;
    }
    return localVal;
  } catch {
    return localVal;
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
