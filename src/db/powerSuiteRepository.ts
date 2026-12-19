// src/db/powerSuiteRepository.ts
// Power Suite çoklu cihaz senkronizasyonu ve Veli–Öğretmen randevu veri katmanı.

import { and, desc, eq, inArray, or } from 'drizzle-orm';
import { db } from './index.ts';
import {
  grupUyeleri,
  parentTeacherAppointments,
  powerSuiteStates,
  sinifGruplari,
  veliOgrenciBaglantilari,
} from './schema.ts';

export const ALLOWED_POWER_SUITE_SCOPES = new Set([
  'flashcards',
  'books',
  'notes',
  'video_resources',
  'optical_history',
  'lap_history',
  'home_plan',
  'attendance',
  'blueprints',
  'private_notes',
  'remedial_impacts',
  'teacher_availability',
  'team_goals',
  'push_subscriptions',
  'push_preferences',
  'school_grades',
  'reading_history',
  'concept_maps',
  'buddy_commitments',
  'weekend_rhythm',
  'confidence_polls',
  'preference_list',
  'habit_chains',
  'exam_prep_checklist',
  'term_reflections',
  'assignment_rubrics',
  'exam_pacing_plans',
  'custom_tags',
  'teacher_meetings',
  'class_pulse_polls',
  'homework_templates',
  'ui_density',
  'weekly_digest_prefs',
]);

export async function getPowerSuiteStateDb(
  userId: number,
  scope: string
): Promise<{ found: boolean; data: unknown }> {
  const [row] = await db
    .select({ dataJson: powerSuiteStates.dataJson })
    .from(powerSuiteStates)
    .where(and(eq(powerSuiteStates.userId, userId), eq(powerSuiteStates.scope, scope)))
    .limit(1);

  if (!row) return { found: false, data: null };
  return { found: true, data: row.dataJson };
}

export async function upsertPowerSuiteStateDb(
  userId: number,
  scope: string,
  data: unknown
): Promise<unknown> {
  const [row] = await db
    .insert(powerSuiteStates)
    .values({
      userId,
      scope,
      dataJson: data,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: [powerSuiteStates.userId, powerSuiteStates.scope],
      set: {
        dataJson: data,
        updatedAt: new Date(),
      },
    })
    .returning({ dataJson: powerSuiteStates.dataJson });

  return row?.dataJson ?? data;
}

export async function listAppointmentsForUserDb(user: { id: number; rol: string }) {
  if (user.rol === 'veli') {
    const links = await db
      .select({ ogrenciUserId: veliOgrenciBaglantilari.ogrenciUserId })
      .from(veliOgrenciBaglantilari)
      .where(eq(veliOgrenciBaglantilari.veliUserId, user.id));
    const studentIds = links.map((l) => l.ogrenciUserId);

    const rows =
      studentIds.length > 0
        ? await db
            .select()
            .from(parentTeacherAppointments)
            .where(
              or(
                eq(parentTeacherAppointments.parentUserId, user.id),
                inArray(parentTeacherAppointments.studentUserId, studentIds)
              )
            )
            .orderBy(desc(parentTeacherAppointments.createdAt))
            .limit(100)
        : await db
            .select()
            .from(parentTeacherAppointments)
            .where(eq(parentTeacherAppointments.parentUserId, user.id))
            .orderBy(desc(parentTeacherAppointments.createdAt))
            .limit(100);

    return rows.map(mapAppointmentRow);
  }

  if (user.rol === 'ogretmen') {
    const groups = await db
      .select({ grupId: sinifGruplari.grupId })
      .from(sinifGruplari)
      .where(eq(sinifGruplari.ogretmenUserId, user.id));
    const groupIds = groups.map((g) => g.grupId);
    const members =
      groupIds.length > 0
        ? await db
            .select({ userId: grupUyeleri.ogrenciUserId })
            .from(grupUyeleri)
            .where(inArray(grupUyeleri.grupId, groupIds))
        : [];
    const studentIds = [...new Set(members.map((m) => m.userId))];

    const rows =
      studentIds.length > 0
        ? await db
            .select()
            .from(parentTeacherAppointments)
            .where(
              or(
                eq(parentTeacherAppointments.teacherUserId, user.id),
                inArray(parentTeacherAppointments.studentUserId, studentIds)
              )
            )
            .orderBy(desc(parentTeacherAppointments.createdAt))
            .limit(150)
        : await db
            .select()
            .from(parentTeacherAppointments)
            .where(eq(parentTeacherAppointments.teacherUserId, user.id))
            .orderBy(desc(parentTeacherAppointments.createdAt))
            .limit(150);

    return rows.map(mapAppointmentRow);
  }

  return [];
}

export async function createAppointmentDb(input: {
  appointmentId: string;
  studentUserId: number | null;
  studentName: string;
  parentUserId: number;
  parentName: string;
  teacherUserId: number | null;
  date: string;
  time: string;
  topic: string;
}) {
  let resolvedTeacherId = input.teacherUserId;
  if (!resolvedTeacherId && input.studentUserId) {
    const [member] = await db
      .select({ ogretmenUserId: sinifGruplari.ogretmenUserId })
      .from(grupUyeleri)
      .innerJoin(sinifGruplari, eq(grupUyeleri.grupId, sinifGruplari.grupId))
      .where(eq(grupUyeleri.ogrenciUserId, input.studentUserId))
      .limit(1);
    resolvedTeacherId = member?.ogretmenUserId ?? null;
  }

  const [row] = await db
    .insert(parentTeacherAppointments)
    .values({
      appointmentId: input.appointmentId,
      studentUserId: input.studentUserId,
      studentName: input.studentName,
      parentUserId: input.parentUserId,
      parentName: input.parentName,
      teacherUserId: resolvedTeacherId,
      date: input.date,
      time: input.time,
      topic: input.topic,
      status: 'bekliyor',
      updatedAt: new Date(),
    })
    .returning();

  return mapAppointmentRow(row);
}

export async function updateAppointmentStatusDb(input: {
  appointmentId: string;
  teacherUserId: number;
  status: 'onaylandi' | 'reddedildi';
  teacherNote?: string | null;
}) {
  const [existing] = await db
    .select()
    .from(parentTeacherAppointments)
    .where(eq(parentTeacherAppointments.appointmentId, input.appointmentId))
    .limit(1);
  if (!existing) return null;

  // Öğretmen kendi atanmış randevusunu veya öğrencisinin sınıfına ait randevuyu onaylayabilir
  let allowed = existing.teacherUserId === input.teacherUserId;
  if (!allowed && existing.studentUserId) {
    const [match] = await db
      .select({ grupId: sinifGruplari.grupId })
      .from(grupUyeleri)
      .innerJoin(sinifGruplari, eq(grupUyeleri.grupId, sinifGruplari.grupId))
      .where(
        and(
          eq(grupUyeleri.ogrenciUserId, existing.studentUserId),
          eq(sinifGruplari.ogretmenUserId, input.teacherUserId)
        )
      )
      .limit(1);
    allowed = Boolean(match);
  }
  if (!allowed) {
    return 'forbidden' as const;
  }

  const [updated] = await db
    .update(parentTeacherAppointments)
    .set({
      status: input.status,
      teacherNote: input.teacherNote ?? existing.teacherNote,
      teacherUserId: existing.teacherUserId ?? input.teacherUserId,
      updatedAt: new Date(),
    })
    .where(eq(parentTeacherAppointments.appointmentId, input.appointmentId))
    .returning();

  return mapAppointmentRow(updated);
}

export async function getTeacherAvailabilityForUserDb(user: { id: number; rol: string }) {
  if (user.rol === 'ogretmen') {
    const state = await getPowerSuiteStateDb(user.id, 'teacher_availability');
    return Array.isArray(state.data) ? state.data : [];
  }

  if (user.rol === 'veli') {
    const links = await db
      .select({ ogrenciUserId: veliOgrenciBaglantilari.ogrenciUserId })
      .from(veliOgrenciBaglantilari)
      .where(eq(veliOgrenciBaglantilari.veliUserId, user.id));
    const studentIds = links.map((l) => l.ogrenciUserId);
    if (studentIds.length === 0) return [];

    const [teacherLink] = await db
      .select({ ogretmenUserId: sinifGruplari.ogretmenUserId })
      .from(grupUyeleri)
      .innerJoin(sinifGruplari, eq(grupUyeleri.grupId, sinifGruplari.grupId))
      .where(inArray(grupUyeleri.ogrenciUserId, studentIds))
      .limit(1);

    if (!teacherLink) return [];
    const state = await getPowerSuiteStateDb(teacherLink.ogretmenUserId, 'teacher_availability');
    return Array.isArray(state.data) ? state.data : [];
  }

  return [];
}

function mapAppointmentRow(row: typeof parentTeacherAppointments.$inferSelect) {
  return {
    id: row.appointmentId,
    studentId: row.studentUserId ?? undefined,
    studentName: row.studentName,
    parentName: row.parentName,
    date: row.date,
    time: row.time,
    topic: row.topic,
    status: row.status as 'bekliyor' | 'onaylandi' | 'reddedildi',
    teacherNote: row.teacherNote ?? undefined,
    createdAt: row.createdAt ? row.createdAt.toISOString() : new Date().toISOString(),
  };
}
