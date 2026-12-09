// src/db/users.ts
// Kullanıcı profili kayıt ve güncelleme yardımcıları (PostgreSQL + Drizzle ORM).

import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { users, type WeeklyAvailability } from './schema.ts';
import { DEFAULT_AVAILABILITY } from '../utils/demoSeed.ts';
import type { UserRole } from '../types/timecoach.ts';

const VALID_ROLES: UserRole[] = ['ogrenci', 'veli', 'ogretmen'];

export async function getOrCreateUser(
  uid: string,
  email: string,
  options?: {
    adSoyad?: string;
    rol?: UserRole;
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
      return existing[0];
    }

    const fallbackName = options?.adSoyad?.trim() || email.split('@')[0] || 'Kullanıcı';
    const role: UserRole =
      options?.rol && VALID_ROLES.includes(options.rol) ? options.rol : 'ogrenci';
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
        abonelikTipi: 'ucretsiz',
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
    rol?: UserRole;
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
        ...(payload.rol !== undefined && VALID_ROLES.includes(payload.rol)
          ? { rol: payload.rol }
          : {}),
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
