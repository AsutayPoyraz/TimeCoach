// src/db/users.ts
// Kullanıcı profili kayıt ve güncelleme yardımcıları (PostgreSQL + Drizzle ORM).

import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  focusSessions,
  grupUyeleri,
  sinifGruplari,
  studyBlocks,
  users,
  veliOgrenciBaglantilari,
  type WeeklyAvailability,
} from './schema.ts';
import { DEFAULT_AVAILABILITY } from '../utils/demoSeed.ts';
import type { UserRole } from '../types/timecoach.ts';

const VALID_ROLES: UserRole[] = ['ogrenci', 'veli', 'ogretmen'];
const INITIAL_ROLE_RACE_WINDOW_MS = 2 * 60 * 1000;

export function resolveAuthoritativeSyncRole(params: {
  verifiedTokenRole?: UserRole;
  requestedBodyRole?: UserRole;
}): UserRole | undefined {
  if (params.verifiedTokenRole && VALID_ROLES.includes(params.verifiedTokenRole)) {
    return params.verifiedTokenRole;
  }
  if (params.requestedBodyRole && VALID_ROLES.includes(params.requestedBodyRole)) {
    return params.requestedBodyRole;
  }
  return undefined;
}

export async function getOrCreateUser(
  uid: string,
  email: string,
  options?: {
    adSoyad?: string;
    rol?: UserRole;
    verifiedTokenRole?: UserRole;
    sinifDuzeyi?: string;
    telefon?: string;
  }
) {
  try {
    const existing = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);

    if (existing.length > 0) {
      const current = existing[0];
      const verifiedRole =
        options?.verifiedTokenRole && VALID_ROLES.includes(options.verifiedTokenRole)
          ? options.verifiedTokenRole
          : null;
      const requestedRole =
        options?.rol && VALID_ROLES.includes(options.rol) ? options.rol : null;
      // Verified JWT role always overrides untrusted client body role;
      // only if JWT has no role claim (e.g. brand-new OAuth user hitting race) is requestedRole considered inside the short race window.
      const candidateRole = verifiedRole ?? requestedRole;
      const hasTrustedOrEmptyRacePermission =
        Boolean(verifiedRole && verifiedRole === candidateRole) ||
        (!verifiedRole && requestedRole !== null);

      if (
        hasTrustedOrEmptyRacePermission &&
        candidateRole &&
        candidateRole !== current.rol &&
        current.rol === 'ogrenci'
      ) {
        const createdAtMs = current.createdAt ? new Date(current.createdAt).getTime() : 0;
        const withinRaceWindow =
          Number.isFinite(createdAtMs) &&
          Date.now() - createdAtMs <= INITIAL_ROLE_RACE_WINDOW_MS;

        if (withinRaceWindow) {
          const [blocks, sessions, studentLinks, groupMemberships, teacherGroups] =
            await Promise.all([
              db.select({ id: studyBlocks.blockId }).from(studyBlocks).where(eq(studyBlocks.userId, current.id)).limit(1),
              db.select({ id: focusSessions.sessionId }).from(focusSessions).where(eq(focusSessions.userId, current.id)).limit(1),
              db.select({ id: veliOgrenciBaglantilari.baglantiId }).from(veliOgrenciBaglantilari).where(eq(veliOgrenciBaglantilari.ogrenciUserId, current.id)).limit(1),
              db.select({ id: grupUyeleri.id }).from(grupUyeleri).where(eq(grupUyeleri.ogrenciUserId, current.id)).limit(1),
              db.select({ id: sinifGruplari.grupId }).from(sinifGruplari).where(eq(sinifGruplari.ogretmenUserId, current.id)).limit(1),
            ]);

          const hasNoWorkspaceData =
            blocks.length === 0 &&
            sessions.length === 0 &&
            studentLinks.length === 0 &&
            groupMemberships.length === 0 &&
            teacherGroups.length === 0;

          if (hasNoWorkspaceData) {
            const updatedRows = await db
              .update(users)
              .set({
                rol: candidateRole,
                ...(options?.adSoyad?.trim() ? { adSoyad: options.adSoyad.trim() } : {}),
                ...(options?.sinifDuzeyi?.trim() ? { sinifDuzeyi: options.sinifDuzeyi.trim() } : {}),
                ...(options?.telefon?.trim() ? { telefon: options.telefon.trim() } : {}),
              })
              .where(eq(users.id, current.id))
              .returning();
            if (updatedRows[0]) {
              return updatedRows[0];
            }
          }
        }
      }

      return current;
    }

    const fallbackName = options?.adSoyad?.trim() || email.split('@')[0] || 'Kullanıcı';
    const role: UserRole =
      resolveAuthoritativeSyncRole({
        verifiedTokenRole: options?.verifiedTokenRole,
        requestedBodyRole: options?.rol,
      }) ?? 'ogrenci';
    const grade = options?.sinifDuzeyi?.trim() || '11. Sınıf';
    const phone = options?.telefon?.trim() || null;

    const inserted = await db
      .insert(users)
      .values({
        uid,
        email,
        adSoyad: fallbackName,
        rol: role,
        telefon: phone,
        sinifDuzeyi: grade,
        hedefSinav: 'YKS (TYT + AYT)',
        gunlukHedefDk: 150,
        oturumSuresiDk: 50,
        molaSuresiDk: 10,
        abonelikTipi: 'standart',
        haftalikMusaitlik: DEFAULT_AVAILABILITY,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email },
      })
      .returning();

    return inserted[0];
  } catch (error) {
    console.error('Database error in getOrCreateUser:', error);
    throw new Error('Kullanıcı profili okunamadı.', { cause: error });
  }
}

export async function updateUserProfile(
  uid: string,
  payload: {
    adSoyad?: string;
    telefon?: string | null;
    sinifDuzeyi?: string;
    hedefSinav?: string;
    gunlukHedefDk?: number;
    oturumSuresiDk?: number;
    molaSuresiDk?: number;
    odakSesiTercihi?: string;
    haftalikMusaitlik?: WeeklyAvailability;
  }
) {
  try {
    const updated = await db
      .update(users)
      .set({
        ...(payload.adSoyad !== undefined ? { adSoyad: payload.adSoyad.trim() } : {}),
        ...(payload.telefon !== undefined ? { telefon: payload.telefon } : {}),
        ...(payload.sinifDuzeyi !== undefined ? { sinifDuzeyi: payload.sinifDuzeyi } : {}),
        ...(payload.hedefSinav !== undefined ? { hedefSinav: payload.hedefSinav } : {}),
        ...(payload.gunlukHedefDk !== undefined ? { gunlukHedefDk: payload.gunlukHedefDk } : {}),
        ...(payload.oturumSuresiDk !== undefined ? { oturumSuresiDk: payload.oturumSuresiDk } : {}),
        ...(payload.molaSuresiDk !== undefined ? { molaSuresiDk: payload.molaSuresiDk } : {}),
        ...(payload.odakSesiTercihi !== undefined
          ? { odakSesiTercihi: payload.odakSesiTercihi }
          : {}),
        ...(payload.haftalikMusaitlik !== undefined
          ? { haftalikMusaitlik: payload.haftalikMusaitlik }
          : {}),
      })
      .where(eq(users.uid, uid))
      .returning();

    return updated[0] ?? null;
  } catch (error) {
    console.error('Database error in updateUserProfile:', error);
    throw new Error('Kullanıcı profili güncellenemedi.', { cause: error });
  }
}

export async function deleteUserByUid(uid: string): Promise<{ deleted: boolean; userId: number | null }> {
  try {
    const deleted = await db
      .delete(users)
      .where(eq(users.uid, uid))
      .returning({ id: users.id });
    return {
      deleted: deleted.length > 0,
      userId: deleted[0]?.id ?? null,
    };
  } catch (error) {
    console.error('Database error in deleteUserByUid:', error);
    throw new Error('Kullanıcı hesabı silinemedi.', { cause: error });
  }
}
