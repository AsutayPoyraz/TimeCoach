// src/utils/parentLinkCodes.ts
// Demo ve çoklu rol testi için 15 dakika TTL'li 6 haneli veli bağlantı kodu deposu.

import type { UserProfile } from '../types/timecoach';

export const PARENT_LINK_TTL_MS = 15 * 60 * 1000;
export const DEMO_PARENT_INVITES_STORAGE_KEY = 'timecoach_demo_parent_invites_v1';

export interface DemoParentInviteRecord {
  baglantiId: number;
  davetKodu: string;
  ogrenciUserId: number;
  adSoyad: string;
  sinifDuzeyi: string;
  hedefSinav: string;
  gunlukHedefDk: number;
  createdAt: string;
  kodSonGecerlilik: string;
  usedAt: string | null;
}

export function createDemoParentInviteRecord(params: {
  student: Pick<UserProfile, 'id' | 'adSoyad' | 'sinifDuzeyi' | 'hedefSinav' | 'gunlukHedefDk'>;
  code?: string;
  now?: Date;
}): DemoParentInviteRecord {
  const now = params.now ?? new Date();
  const code = params.code ?? String(Math.floor(100000 + Math.random() * 900000));
  const expiresAt = new Date(now.getTime() + PARENT_LINK_TTL_MS);

  return {
    baglantiId: now.getTime(),
    davetKodu: code,
    ogrenciUserId: params.student.id || now.getTime(),
    adSoyad: params.student.adSoyad?.trim() || 'Öğrenci',
    sinifDuzeyi: params.student.sinifDuzeyi || '11. Sınıf',
    hedefSinav: params.student.hedefSinav || 'YKS (TYT + AYT)',
    gunlukHedefDk: Math.max(30, Number(params.student.gunlukHedefDk) || 150),
    createdAt: now.toISOString(),
    kodSonGecerlilik: expiresAt.toISOString(),
    usedAt: null,
  };
}

export type RedeemDemoCodeOutcome =
  | {
      ok: true;
      record: DemoParentInviteRecord;
      updatedRecords: DemoParentInviteRecord[];
    }
  | {
      ok: false;
      reason: 'invalid_format' | 'not_found' | 'already_used' | 'expired';
      error: string;
    };

/**
 * Girilen 6 haneli kodu paylaşılan davet kayıtlarıyla doğrular;
 * eşleşmeyen, süresi dolan (15 dk TTL) veya kullanılmış kodlarda açık hata döndürür.
 */
export function redeemDemoParentInviteRecord(params: {
  records: DemoParentInviteRecord[];
  code: string;
  now?: Date;
}): RedeemDemoCodeOutcome {
  const cleanCode = params.code.trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    return {
      ok: false,
      reason: 'invalid_format',
      error: 'Lütfen 6 haneli sayısal bağlantı kodunu girin.',
    };
  }

  const now = params.now ?? new Date();
  const nowMs = now.getTime();

  // En güncel eşleşen kaydı bul
  const matching = params.records
    .filter((r) => r.davetKodu === cleanCode)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  if (matching.length === 0) {
    return {
      ok: false,
      reason: 'not_found',
      error:
        'Geçersiz veya bulunmayan 6 haneli bağlantı kodu. Öğrencinin Profilim sekmesinden ürettiği kodu kontrol edin.',
    };
  }

  const target = matching[0];
  if (target.usedAt) {
    return {
      ok: false,
      reason: 'already_used',
      error: 'Bu bağlantı kodu daha önce kullanılmış. Öğrenciden yeni bir kod isteyin.',
    };
  }

  const expiresMs = new Date(target.kodSonGecerlilik).getTime();
  if (!Number.isFinite(expiresMs) || nowMs > expiresMs) {
    return {
      ok: false,
      reason: 'expired',
      error:
        'Bu bağlantı kodunun 15 dakikalık geçerlilik süresi dolmuş. Öğrenciden yeni bir kod üretmesini isteyin.',
    };
  }

  const usedIso = now.toISOString();
  const consumed: DemoParentInviteRecord = { ...target, usedAt: usedIso };
  const updatedRecords = params.records.map((r) =>
    r.baglantiId === target.baglantiId && r.davetKodu === target.davetKodu ? consumed : r
  );

  return {
    ok: true,
    record: consumed,
    updatedRecords,
  };
}

export function loadDemoParentInvites(): DemoParentInviteRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(DEMO_PARENT_INVITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DemoParentInviteRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveDemoParentInvite(record: DemoParentInviteRecord): DemoParentInviteRecord[] {
  const current = loadDemoParentInvites();
  // Aynı öğrencinin eski kullanılmamış davetlerini temizle (öğrenci başına tek aktif davet)
  const filtered = current.filter(
    (r) => r.ogrenciUserId !== record.ogrenciUserId || r.usedAt !== null
  );
  const next = [record, ...filtered].slice(0, 20);
  writeDemoParentInvites(next);
  return next;
}

export function writeDemoParentInvites(records: DemoParentInviteRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DEMO_PARENT_INVITES_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // depolama kapalıysa yoksay
  }
}

export function clearDemoParentInvites(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(DEMO_PARENT_INVITES_STORAGE_KEY);
  } catch {
    // yoksay
  }
}
