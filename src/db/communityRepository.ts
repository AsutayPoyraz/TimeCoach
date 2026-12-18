// src/db/communityRepository.ts
// A3 (Odak Oturumu Veli Onayı), C2 (25 Hazır Mesaj), D1 (Sosyal Odak Odaları + Moderasyon)
// ve D4 (Sınıf/Dershane Grupları + Ödevler) için PostgreSQL veritabanı işlemleri.

import { randomBytes } from 'node:crypto';
import { and, desc, eq, inArray, ne } from 'drizzle-orm';
import { db, getOdakOnayColumns, schemaCapabilities } from './index.ts';
import {
  assignmentQuizMeta,
  grupUyeleri,
  hazirMesajlar,
  odaMesajlari,
  odaSikayetleri,
  odaUyeleri,
  odakOdalari,
  odakOnayIstekleri,
  odevCevaplari,
  odevler,
  sinifDuyurulari,
  sinifGruplari,
  studyBlocks,
  submissionQuizAttempts,
  teacherTemplates,
  users,
  veliOgrenciBaglantilari,
} from './schema.ts';
import { PRESET_MESSAGES_100 } from '../utils/aiCatalog.ts';
import { recordFocusSession } from './studyRepository.ts';
import {
  sanitizeInteractiveQuizAttempt,
  sanitizeStructuredQuizPayload,
} from '../utils/coachingSuite2.ts';
import type {
  ClassAssignment,
  ClassAssignmentSubmission,
  ClassGroupMember,
  ClassGroupSummary,
  FocusApprovalRequest,
  FocusRoomDetail,
  InteractiveQuizAttempt,
  PresetMessage,
  StructuredQuizPayload,
} from '../types/timecoach.ts';

function generateInviteToken(prefix: string): string {
  return `${prefix}-${randomBytes(3).toString('hex').toUpperCase()}`;
}

// ==========================================
// C2: 100 HAZIR MESAJ (Hazir_Mesajlar)
// ==========================================

export async function ensureAndListPresetMessages(): Promise<PresetMessage[]> {
  try {
    const existing = await db.select().from(hazirMesajlar).orderBy(hazirMesajlar.mesajId);
    const needsSync =
      existing.length < PRESET_MESSAGES_100.length ||
      existing[0]?.cevapMetni !== PRESET_MESSAGES_100[0]?.cevapMetni ||
      existing[PRESET_MESSAGES_100.length - 1]?.baslik !==
        PRESET_MESSAGES_100[PRESET_MESSAGES_100.length - 1]?.baslik;

    if (!needsSync) {
      return existing.slice(0, PRESET_MESSAGES_100.length).map((m, idx) => ({
        mesajId: idx + 1,
        baslik: m.baslik,
        cevapMetni: m.cevapMetni,
        kategori: m.kategori as PresetMessage['kategori'],
      }));
    }

    const updateCount = Math.min(existing.length, PRESET_MESSAGES_100.length);
    for (let i = 0; i < updateCount; i += 1) {
      const target = PRESET_MESSAGES_100[i];
      const current = existing[i];
      if (
        current.baslik !== target.baslik ||
        current.cevapMetni !== target.cevapMetni ||
        current.kategori !== target.kategori
      ) {
        await db
          .update(hazirMesajlar)
          .set({
            baslik: target.baslik,
            cevapMetni: target.cevapMetni,
            kategori: target.kategori,
          })
          .where(eq(hazirMesajlar.mesajId, current.mesajId));
      }
    }

    if (existing.length < PRESET_MESSAGES_100.length) {
      await db.insert(hazirMesajlar).values(
        PRESET_MESSAGES_100.slice(existing.length).map((m) => ({
          baslik: m.baslik,
          cevapMetni: m.cevapMetni,
          kategori: m.kategori,
        }))
      );
    }

    const synced = await db.select().from(hazirMesajlar).orderBy(hazirMesajlar.mesajId);
    return synced.slice(0, PRESET_MESSAGES_100.length).map((m, idx) => ({
      mesajId: idx + 1,
      baslik: m.baslik,
      cevapMetni: m.cevapMetni,
      kategori: m.kategori as PresetMessage['kategori'],
    }));
  } catch (error) {
    console.error('Database error in ensureAndListPresetMessages:', error);
    return PRESET_MESSAGES_100;
  }
}

// ==========================================
// A3: VELİ ONAYLI ODAK OTURUMU BİTİRME
// ==========================================

export async function getLinkedParentIdsForStudent(studentUserId: number): Promise<number[]> {
  const rows = await db
    .select({ veliUserId: veliOgrenciBaglantilari.veliUserId })
    .from(veliOgrenciBaglantilari)
    .where(
      and(
        eq(veliOgrenciBaglantilari.ogrenciUserId, studentUserId),
        eq(veliOgrenciBaglantilari.onayDurumu, 'onaylandi')
      )
    );
  return rows.map((r) => r.veliUserId).filter((id): id is number => id !== null);
}

export async function createFocusApprovalRequest(params: {
  ogrenciUserId: number;
  blockId: number;
  hedefSureDk: number;
  gerceklesenSure: number;
  gerceklesenSaniye: number;
  molaVerilenDk?: number;
  engellenenUygulamaSayisi: number;
  kesintiNedeni: string | null;
  markCompleted: boolean;
}): Promise<FocusApprovalRequest | null> {
  const blockRows = await db
    .select({ blockId: studyBlocks.blockId, dersAdi: studyBlocks.dersAdi })
    .from(studyBlocks)
    .where(
      and(
        eq(studyBlocks.blockId, params.blockId),
        eq(studyBlocks.userId, params.ogrenciUserId)
      )
    )
    .limit(1);

  if (blockRows.length === 0) {
    return null;
  }

  // Önceki bekleyen aynı blok isteklerini temizle, sonra yeni isteği ekle
  const row = await db.transaction(async (tx) => {
    await tx
      .delete(odakOnayIstekleri)
      .where(
        and(
          eq(odakOnayIstekleri.ogrenciUserId, params.ogrenciUserId),
          eq(odakOnayIstekleri.blockId, params.blockId),
          eq(odakOnayIstekleri.durum, 'bekliyor')
        )
      );

    const insertValues = {
      ogrenciUserId: params.ogrenciUserId,
      blockId: params.blockId,
      hedefSureDk: params.hedefSureDk,
      gerceklesenSure: params.gerceklesenSure,
      gerceklesenSaniye: params.gerceklesenSaniye,
      ...(schemaCapabilities.odakOnayMolaVerilenDk
        ? { molaVerilenDk: Math.max(0, Math.round(params.molaVerilenDk ?? 0)) }
        : {}),
      engellenenUygulamaSayisi: params.engellenenUygulamaSayisi,
      kesintiNedeni: params.kesintiNedeni,
      markCompleted: params.markCompleted,
      durum: 'bekliyor',
    };

    const inserted = await tx
      .insert(odakOnayIstekleri)
      .values(insertValues)
      .returning(getOdakOnayColumns());

    return inserted[0];
  });

  const rowMola = 'molaVerilenDk' in row ? (row.molaVerilenDk as number | null | undefined) : 0;

  return {
    istekId: row.istekId,
    ogrenciUserId: row.ogrenciUserId,
    blockId: row.blockId,
    dersAdi: blockRows[0].dersAdi,
    hedefSureDk: row.hedefSureDk,
    gerceklesenSure: row.gerceklesenSure,
    gerceklesenSaniye: row.gerceklesenSaniye,
    molaVerilenDk: rowMola ?? 0,
    engellenenUygulamaSayisi: row.engellenenUygulamaSayisi,
    kesintiNedeni: row.kesintiNedeni,
    markCompleted: row.markCompleted,
    durum: 'bekliyor',
    veliNotu: row.veliNotu,
    createdAt: (row.createdAt ?? new Date()).toISOString(),
  };
}

export async function listPendingFocusApprovalsForStudent(
  studentUserId: number
): Promise<FocusApprovalRequest[]> {
  const rows = await db
    .select(getOdakOnayColumns())
    .from(odakOnayIstekleri)
    .where(
      and(
        eq(odakOnayIstekleri.ogrenciUserId, studentUserId),
        eq(odakOnayIstekleri.durum, 'bekliyor')
      )
    )
    .orderBy(desc(odakOnayIstekleri.createdAt));

  if (rows.length === 0) return [];

  const blockRows = await db
    .select({ blockId: studyBlocks.blockId, dersAdi: studyBlocks.dersAdi })
    .from(studyBlocks)
    .where(inArray(studyBlocks.blockId, rows.map((r) => r.blockId)));
  const blockMap = new Map(blockRows.map((b) => [b.blockId, b.dersAdi]));

  return rows.map((row) => ({
    istekId: row.istekId,
    ogrenciUserId: row.ogrenciUserId,
    blockId: row.blockId,
    dersAdi: blockMap.get(row.blockId) ?? undefined,
    hedefSureDk: row.hedefSureDk,
    gerceklesenSure: row.gerceklesenSure,
    gerceklesenSaniye: row.gerceklesenSaniye,
    molaVerilenDk: ('molaVerilenDk' in row ? (row.molaVerilenDk as number | null | undefined) : 0) ?? 0,
    engellenenUygulamaSayisi: row.engellenenUygulamaSayisi,
    kesintiNedeni: row.kesintiNedeni,
    markCompleted: row.markCompleted,
    durum: row.durum as FocusApprovalRequest['durum'],
    veliNotu: row.veliNotu,
    createdAt: (row.createdAt ?? new Date()).toISOString(),
  }));
}

export async function listRecentFocusApprovalHistoryForStudent(
  studentUserId: number
): Promise<FocusApprovalRequest[]> {
  const rows = await db
    .select(getOdakOnayColumns())
    .from(odakOnayIstekleri)
    .where(
      and(
        eq(odakOnayIstekleri.ogrenciUserId, studentUserId),
        ne(odakOnayIstekleri.durum, 'bekliyor')
      )
    )
    .orderBy(desc(odakOnayIstekleri.yanitlanmaZamani), desc(odakOnayIstekleri.istekId))
    .limit(15);

  if (rows.length === 0) return [];

  const blockRows = await db
    .select({ blockId: studyBlocks.blockId, dersAdi: studyBlocks.dersAdi })
    .from(studyBlocks)
    .where(inArray(studyBlocks.blockId, rows.map((r) => r.blockId)));
  const blockMap = new Map(blockRows.map((b) => [b.blockId, b.dersAdi]));

  return rows.map((row) => ({
    istekId: row.istekId,
    ogrenciUserId: row.ogrenciUserId,
    blockId: row.blockId,
    dersAdi: blockMap.get(row.blockId) ?? undefined,
    hedefSureDk: row.hedefSureDk,
    gerceklesenSure: row.gerceklesenSure,
    gerceklesenSaniye: row.gerceklesenSaniye,
    molaVerilenDk: ('molaVerilenDk' in row ? (row.molaVerilenDk as number | null | undefined) : 0) ?? 0,
    engellenenUygulamaSayisi: row.engellenenUygulamaSayisi,
    kesintiNedeni: row.kesintiNedeni,
    markCompleted: row.markCompleted,
    durum: row.durum as FocusApprovalRequest['durum'],
    veliNotu: row.veliNotu,
    createdAt: (row.createdAt ?? new Date()).toISOString(),
    yanitlanmaZamani: row.yanitlanmaZamani ? row.yanitlanmaZamani.toISOString() : null,
  }));
}

export async function listPendingFocusApprovalsForParent(
  parentUserId: number
): Promise<FocusApprovalRequest[]> {
  const links = await db
    .select({ ogrenciUserId: veliOgrenciBaglantilari.ogrenciUserId })
    .from(veliOgrenciBaglantilari)
    .where(
      and(
        eq(veliOgrenciBaglantilari.veliUserId, parentUserId),
        eq(veliOgrenciBaglantilari.onayDurumu, 'onaylandi')
      )
    );

  const studentIds = links.map((l) => l.ogrenciUserId);
  if (studentIds.length === 0) return [];

  const rows = await db
    .select(getOdakOnayColumns())
    .from(odakOnayIstekleri)
    .where(
      and(
        inArray(odakOnayIstekleri.ogrenciUserId, studentIds),
        eq(odakOnayIstekleri.durum, 'bekliyor')
      )
    )
    .orderBy(desc(odakOnayIstekleri.createdAt));

  if (rows.length === 0) return [];

  const [studentUsers, blockRows] = await Promise.all([
    db.select({ id: users.id, adSoyad: users.adSoyad }).from(users).where(inArray(users.id, studentIds)),
    db
      .select({ blockId: studyBlocks.blockId, dersAdi: studyBlocks.dersAdi })
      .from(studyBlocks)
      .where(
        inArray(
          studyBlocks.blockId,
          rows.map((r) => r.blockId)
        )
      ),
  ]);

  const userMap = new Map(studentUsers.map((u) => [u.id, u.adSoyad]));
  const blockMap = new Map(blockRows.map((b) => [b.blockId, b.dersAdi]));

  return rows.map((row) => ({
    istekId: row.istekId,
    ogrenciUserId: row.ogrenciUserId,
    ogrenciAdSoyad: userMap.get(row.ogrenciUserId) ?? 'Öğrenci',
    blockId: row.blockId,
    dersAdi: blockMap.get(row.blockId) ?? 'Çalışma Bloğu',
    hedefSureDk: row.hedefSureDk,
    gerceklesenSure: row.gerceklesenSure,
    gerceklesenSaniye: row.gerceklesenSaniye,
    molaVerilenDk: ('molaVerilenDk' in row ? (row.molaVerilenDk as number | null | undefined) : 0) ?? 0,
    engellenenUygulamaSayisi: row.engellenenUygulamaSayisi,
    kesintiNedeni: row.kesintiNedeni,
    markCompleted: row.markCompleted,
    durum: row.durum as FocusApprovalRequest['durum'],
    veliNotu: row.veliNotu,
    createdAt: (row.createdAt ?? new Date()).toISOString(),
    yanitlanmaZamani: row.yanitlanmaZamani ? row.yanitlanmaZamani.toISOString() : null,
  }));
}

export async function listFocusApprovalHistoryForParent(
  parentUserId: number
): Promise<FocusApprovalRequest[]> {
  const links = await db
    .select({ ogrenciUserId: veliOgrenciBaglantilari.ogrenciUserId })
    .from(veliOgrenciBaglantilari)
    .where(
      and(
        eq(veliOgrenciBaglantilari.veliUserId, parentUserId),
        eq(veliOgrenciBaglantilari.onayDurumu, 'onaylandi')
      )
    );

  const studentIds = links.map((l) => l.ogrenciUserId);
  if (studentIds.length === 0) return [];

  const rows = await db
    .select(getOdakOnayColumns())
    .from(odakOnayIstekleri)
    .where(
      and(
        inArray(odakOnayIstekleri.ogrenciUserId, studentIds),
        ne(odakOnayIstekleri.durum, 'bekliyor')
      )
    )
    .orderBy(desc(odakOnayIstekleri.yanitlanmaZamani), desc(odakOnayIstekleri.istekId))
    .limit(30);

  if (rows.length === 0) return [];

  const [studentUsers, blockRows] = await Promise.all([
    db.select({ id: users.id, adSoyad: users.adSoyad }).from(users).where(inArray(users.id, studentIds)),
    db
      .select({ blockId: studyBlocks.blockId, dersAdi: studyBlocks.dersAdi })
      .from(studyBlocks)
      .where(
        inArray(
          studyBlocks.blockId,
          rows.map((r) => r.blockId)
        )
      ),
  ]);

  const userMap = new Map(studentUsers.map((u) => [u.id, u.adSoyad]));
  const blockMap = new Map(blockRows.map((b) => [b.blockId, b.dersAdi]));

  return rows.map((row) => ({
    istekId: row.istekId,
    ogrenciUserId: row.ogrenciUserId,
    ogrenciAdSoyad: userMap.get(row.ogrenciUserId) ?? 'Öğrenci',
    blockId: row.blockId,
    dersAdi: blockMap.get(row.blockId) ?? 'Çalışma Bloğu',
    hedefSureDk: row.hedefSureDk,
    gerceklesenSure: row.gerceklesenSure,
    gerceklesenSaniye: row.gerceklesenSaniye,
    molaVerilenDk: ('molaVerilenDk' in row ? (row.molaVerilenDk as number | null | undefined) : 0) ?? 0,
    engellenenUygulamaSayisi: row.engellenenUygulamaSayisi,
    kesintiNedeni: row.kesintiNedeni,
    markCompleted: row.markCompleted,
    durum: row.durum as FocusApprovalRequest['durum'],
    veliNotu: row.veliNotu,
    createdAt: (row.createdAt ?? new Date()).toISOString(),
    yanitlanmaZamani: row.yanitlanmaZamani ? row.yanitlanmaZamani.toISOString() : null,
  }));
}

export async function resolveFocusApprovalRequest(params: {
  parentUserId: number;
  istekId: number;
  decision: 'onaylandi' | 'reddedildi';
  veliNotu?: string;
}) {
  const rows = await db
    .select(getOdakOnayColumns())
    .from(odakOnayIstekleri)
    .where(eq(odakOnayIstekleri.istekId, params.istekId))
    .limit(1);

  if (rows.length === 0) return null;
  const reqRow = rows[0];

  // Velinin bu öğrenciye gerçekten bağlı olduğunu önce doğrula
  const linkRows = await db
    .select()
    .from(veliOgrenciBaglantilari)
    .where(
      and(
        eq(veliOgrenciBaglantilari.veliUserId, params.parentUserId),
        eq(veliOgrenciBaglantilari.ogrenciUserId, reqRow.ogrenciUserId),
        eq(veliOgrenciBaglantilari.onayDurumu, 'onaylandi')
      )
    )
    .limit(1);

  if (linkRows.length === 0) {
    throw new Error('Bu onay isteğini yanıtlama yetkiniz yok.');
  }

  if (reqRow.durum !== 'bekliyor') {
    return { alreadyResolved: true as const, request: reqRow };
  }

  const updatedRows = await db
    .update(odakOnayIstekleri)
    .set({
      durum: params.decision,
      veliNotu: params.veliNotu?.trim() || null,
      yanitlanmaZamani: new Date(),
    })
    .where(
      and(
        eq(odakOnayIstekleri.istekId, params.istekId),
        eq(odakOnayIstekleri.durum, 'bekliyor')
      )
    )
    .returning(getOdakOnayColumns());

  if (updatedRows.length === 0) {
    return { alreadyResolved: true as const, request: reqRow };
  }

  const reqMola =
    'molaVerilenDk' in reqRow ? (reqRow.molaVerilenDk as number | null | undefined) : 0;

  let recorded: Awaited<ReturnType<typeof recordFocusSession>> = null;
  if (params.decision === 'onaylandi') {
    recorded = await recordFocusSession({
      userId: reqRow.ogrenciUserId,
      blockId: reqRow.blockId,
      hedefSureDk: reqRow.hedefSureDk,
      gerceklesenSure: reqRow.gerceklesenSure,
      gerceklesenSaniye: reqRow.gerceklesenSaniye,
      molaVerilenDk: reqMola ?? 0,
      engellenenUygulamaSayisi: reqRow.engellenenUygulamaSayisi,
      kesintiNedeni: reqRow.kesintiNedeni,
      veliOnayDurumu: 'onaylandi',
      markCompleted: Boolean(reqRow.markCompleted),
    });
  }

  return {
    alreadyResolved: false as const,
    request: updatedRows[0],
    recorded,
  };
}

export async function expireFocusApprovalRequestOnTimeout(params: {
  studentUserId: number;
  istekId: number;
}): Promise<FocusApprovalRequest | null> {
  const rows = await db
    .select(getOdakOnayColumns())
    .from(odakOnayIstekleri)
    .where(
      and(
        eq(odakOnayIstekleri.istekId, params.istekId),
        eq(odakOnayIstekleri.ogrenciUserId, params.studentUserId),
        eq(odakOnayIstekleri.durum, 'bekliyor')
      )
    )
    .limit(1);

  if (rows.length === 0) return null;

  const updated = await db
    .update(odakOnayIstekleri)
    .set({
      durum: 'zaman_asimi',
      veliNotu: '5 dk içinde veli yanıtı gelmediği için doğrulama soruları ile tamamlandı',
      yanitlanmaZamani: new Date(),
    })
    .where(eq(odakOnayIstekleri.istekId, params.istekId))
    .returning(getOdakOnayColumns());

  const row = updated[0];
  if (!row) return null;
  return {
    istekId: row.istekId,
    ogrenciUserId: row.ogrenciUserId,
    blockId: row.blockId,
    hedefSureDk: row.hedefSureDk,
    gerceklesenSure: row.gerceklesenSure,
    gerceklesenSaniye: row.gerceklesenSaniye,
    molaVerilenDk: ('molaVerilenDk' in row ? (row.molaVerilenDk as number | null | undefined) : 0) ?? 0,
    engellenenUygulamaSayisi: row.engellenenUygulamaSayisi,
    kesintiNedeni: row.kesintiNedeni,
    markCompleted: row.markCompleted,
    durum: 'zaman_asimi',
    veliNotu: row.veliNotu,
    createdAt: (row.createdAt ?? new Date()).toISOString(),
    yanitlanmaZamani: row.yanitlanmaZamani ? row.yanitlanmaZamani.toISOString() : null,
  };
}

// ==========================================
// D1: SOSYAL ODAK ODALARI + MODERASYON
// ==========================================

export async function createFocusRoom(params: {
  kurucuUserId: number;
  kurucuAdSoyad: string;
  odaAdi: string;
}): Promise<FocusRoomDetail> {
  const code = generateInviteToken('ODA');
  const inserted = await db
    .insert(odakOdalari)
    .values({
      kurucuUserId: params.kurucuUserId,
      odaAdi: params.odaAdi.trim(),
      davetKodu: code,
      durum: 'aktif',
    })
    .returning();

  const room = inserted[0];
  await db.insert(odaUyeleri).values({
    odaId: room.odaId,
    userId: params.kurucuUserId,
    rol: 'kurucu',
    onayDurumu: 'onaylandi',
    susturulduMu: false,
  });

  await db.insert(odaMesajlari).values({
    odaId: room.odaId,
    userId: null,
    gonderenTipi: 'sistem',
    gonderenAd: 'TimeCoach AI Katılımcı',
    icerik: `"${room.odaAdi}" odak odası açıldı. Davet kodu ile katılan üyeler kurucu onayından sonra sohbete katılabilir. Bana @ai yazarak soru sorabilirsiniz.`,
  });

  const detail = await getFocusRoomDetail(room.odaId, params.kurucuUserId);
  return detail!;
}

export async function listMyFocusRooms(userId: number): Promise<FocusRoomDetail[]> {
  const memberships = await db
    .select()
    .from(odaUyeleri)
    .where(eq(odaUyeleri.userId, userId));

  if (memberships.length === 0) return [];
  const roomIds = memberships.map((m) => m.odaId);
  const details: FocusRoomDetail[] = [];

  for (const rId of roomIds) {
    const detail = await getFocusRoomDetail(rId, userId);
    if (detail && detail.durum === 'aktif' && detail.myStatus !== 'engellendi') {
      details.push(detail);
    }
  }
  return details.sort((a, b) => b.odaId - a.odaId);
}

export async function joinFocusRoomByCode(params: {
  userId: number;
  adSoyad: string;
  davetKodu: string;
}): Promise<{ ok: true; room: FocusRoomDetail } | { ok: false; error: string }> {
  const cleanCode = params.davetKodu.trim().toUpperCase();
  const roomRows = await db
    .select()
    .from(odakOdalari)
    .where(and(eq(odakOdalari.davetKodu, cleanCode), eq(odakOdalari.durum, 'aktif')))
    .limit(1);

  if (roomRows.length === 0) {
    return { ok: false, error: 'Bu davet koduna ait aktif bir odak odası bulunamadı.' };
  }

  const room = roomRows[0];
  const existing = await db
    .select()
    .from(odaUyeleri)
    .where(and(eq(odaUyeleri.odaId, room.odaId), eq(odaUyeleri.userId, params.userId)))
    .limit(1);

  if (existing.length > 0) {
    if (existing[0].onayDurumu === 'engellendi') {
      return { ok: false, error: 'Bu odaya erişiminiz kurucu tarafından kısıtlanmış.' };
    }
    const detail = await getFocusRoomDetail(room.odaId, params.userId);
    return { ok: true, room: detail! };
  }

  await db.insert(odaUyeleri).values({
    odaId: room.odaId,
    userId: params.userId,
    rol: 'uye',
    onayDurumu: 'bekliyor', // Güvenlik gereği kurucu onayı zorunlu
    susturulduMu: false,
  });

  await db.insert(odaMesajlari).values({
    odaId: room.odaId,
    userId: null,
    gonderenTipi: 'sistem',
    gonderenAd: 'Moderasyon',
    icerik: `${params.adSoyad} odaya katılmak için kurucu onayı bekliyor.`,
  });

  const detail = await getFocusRoomDetail(room.odaId, params.userId);
  return { ok: true, room: detail! };
}

export async function getFocusRoomDetail(
  odaId: number,
  viewerUserId: number
): Promise<FocusRoomDetail | null> {
  const roomRows = await db
    .select()
    .from(odakOdalari)
    .where(eq(odakOdalari.odaId, odaId))
    .limit(1);

  if (roomRows.length === 0) return null;
  const room = roomRows[0];

  const memberRows = await db
    .select()
    .from(odaUyeleri)
    .where(eq(odaUyeleri.odaId, odaId));

  const viewerMembership = memberRows.find((m) => m.userId === viewerUserId) ?? null;
  if (!viewerMembership) return null;

  const memberUserIds = memberRows.map((m) => m.userId);
  const memberUsers =
    memberUserIds.length > 0
      ? await db
          .select({ id: users.id, adSoyad: users.adSoyad })
          .from(users)
          .where(inArray(users.id, memberUserIds))
      : [];
  const nameMap = new Map(memberUsers.map((u) => [u.id, u.adSoyad]));

  // Onay bekleyen üye mesaj geçmişini göremez (güvenlik)
  const msgRows =
    viewerMembership.onayDurumu === 'onaylandi'
      ? await db
          .select()
          .from(odaMesajlari)
          .where(eq(odaMesajlari.odaId, odaId))
          .orderBy(odaMesajlari.mesajId)
      : [];

  return {
    odaId: room.odaId,
    kurucuUserId: room.kurucuUserId,
    odaAdi: room.odaAdi,
    davetKodu: room.davetKodu,
    durum: room.durum as FocusRoomDetail['durum'],
    createdAt: (room.createdAt ?? new Date()).toISOString(),
    myRole: viewerMembership.rol as 'kurucu' | 'uye',
    myStatus: viewerMembership.onayDurumu as FocusRoomDetail['myStatus'],
    members: memberRows
      .filter((m) => m.onayDurumu !== 'engellendi')
      .map((m) => ({
        id: m.id,
        odaId: m.odaId,
        userId: m.userId,
        adSoyad: nameMap.get(m.userId) ?? 'Öğrenci',
        rol: m.rol as 'kurucu' | 'uye',
        onayDurumu: m.onayDurumu as 'bekliyor' | 'onaylandi' | 'engellendi',
        susturulduMu: m.susturulduMu,
      })),
    messages: msgRows.slice(-60).map((msg) => ({
      mesajId: msg.mesajId,
      odaId: msg.odaId,
      userId: msg.userId,
      gonderenTipi: msg.gonderenTipi as 'kullanici' | 'ai' | 'sistem',
      gonderenAd: msg.gonderenAd,
      icerik: msg.icerik,
      createdAt: (msg.createdAt ?? new Date()).toISOString(),
    })),
  };
}

export async function moderateRoomMember(params: {
  actorUserId: number;
  odaId: number;
  targetUserId: number;
  action: 'approve' | 'reject' | 'mute' | 'unmute' | 'kick';
}) {
  const roomRows = await db
    .select()
    .from(odakOdalari)
    .where(eq(odakOdalari.odaId, params.odaId))
    .limit(1);

  if (roomRows.length === 0 || roomRows[0].kurucuUserId !== params.actorUserId) {
    throw new Error('Bu odada moderasyon yetkisi yalnızca oda kurucusuna aittir.');
  }
  if (params.targetUserId === params.actorUserId) {
    throw new Error('Kurucu kendi üyeliği üzerinde bu işlemi yapamaz.');
  }

  if (params.action === 'approve') {
    await db
      .update(odaUyeleri)
      .set({ onayDurumu: 'onaylandi' })
      .where(and(eq(odaUyeleri.odaId, params.odaId), eq(odaUyeleri.userId, params.targetUserId)));
  } else if (params.action === 'reject' || params.action === 'kick') {
    await db
      .update(odaUyeleri)
      .set({ onayDurumu: 'engellendi' })
      .where(and(eq(odaUyeleri.odaId, params.odaId), eq(odaUyeleri.userId, params.targetUserId)));
  } else if (params.action === 'mute' || params.action === 'unmute') {
    await db
      .update(odaUyeleri)
      .set({ susturulduMu: params.action === 'mute' })
      .where(and(eq(odaUyeleri.odaId, params.odaId), eq(odaUyeleri.userId, params.targetUserId)));
  }

  return getFocusRoomDetail(params.odaId, params.actorUserId);
}

export async function postRoomMessage(params: {
  odaId: number;
  userId: number | null;
  gonderenTipi: 'kullanici' | 'ai' | 'sistem';
  gonderenAd: string;
  icerik: string;
}) {
  if (params.gonderenTipi === 'kullanici' && params.userId !== null) {
    const mem = await db
      .select()
      .from(odaUyeleri)
      .where(and(eq(odaUyeleri.odaId, params.odaId), eq(odaUyeleri.userId, params.userId)))
      .limit(1);
    if (mem.length === 0 || mem[0].onayDurumu !== 'onaylandi') {
      throw new Error('Bu odaya mesaj göndermek için onaylı üye olmalısınız.');
    }
    if (mem[0].susturulduMu) {
      throw new Error('Oda kurucusu tarafından geçici olarak susturuldunuz.');
    }
  }

  const inserted = await db
    .insert(odaMesajlari)
    .values({
      odaId: params.odaId,
      userId: params.userId,
      gonderenTipi: params.gonderenTipi,
      gonderenAd: params.gonderenAd,
      icerik: params.icerik.trim(),
    })
    .returning();

  return inserted[0];
}

export async function reportRoomMember(params: {
  odaId: number;
  sikayetEdenUserId: number;
  hedefUserId: number;
  neden: string;
}) {
  if (params.sikayetEdenUserId === params.hedefUserId) {
    throw new Error('Kendi hesabınızı şikayet edemezsiniz.');
  }
  const cleanReason = params.neden.trim();
  if (!cleanReason) {
    throw new Error('Şikayet nedeni boş bırakılamaz.');
  }

  const members = await db
    .select()
    .from(odaUyeleri)
    .where(eq(odaUyeleri.odaId, params.odaId));

  const reporter = members.find(
    (m) => m.userId === params.sikayetEdenUserId && m.onayDurumu === 'onaylandi'
  );
  if (!reporter) {
    throw new Error('Şikayet bildirimi için bu odanın onaylı üyesi olmalısınız.');
  }

  const target = members.find((m) => m.userId === params.hedefUserId);
  if (!target) {
    throw new Error('Şikayet edilen kullanıcı bu odada bulunamadı.');
  }

  await db.insert(odaSikayetleri).values({
    odaId: params.odaId,
    sikayetEdenUserId: params.sikayetEdenUserId,
    hedefUserId: params.hedefUserId,
    neden: cleanReason.slice(0, 300),
  });
}

// ==========================================
// D4: SINIF / DERSHANE GRUPLARI VE ÖDEVLER
// ==========================================

export async function createClassGroup(params: {
  ogretmenUserId: number;
  grupAdi: string;
}) {
  const code = generateInviteToken('SNF');
  const inserted = await db
    .insert(sinifGruplari)
    .values({
      ogretmenUserId: params.ogretmenUserId,
      grupAdi: params.grupAdi.trim(),
      davetKodu: code,
    })
    .returning();
  return inserted[0];
}

export async function joinClassGroupByCode(params: {
  ogrenciUserId: number;
  davetKodu: string;
}) {
  const clean = params.davetKodu.trim().toUpperCase();
  const found = await db
    .select()
    .from(sinifGruplari)
    .where(eq(sinifGruplari.davetKodu, clean))
    .limit(1);

  if (found.length === 0) {
    return { ok: false as const, error: 'Bu davet koduna ait sınıf grubu bulunamadı.' };
  }

  const group = found[0];
  const existing = await db
    .select()
    .from(grupUyeleri)
    .where(
      and(
        eq(grupUyeleri.grupId, group.grupId),
        eq(grupUyeleri.ogrenciUserId, params.ogrenciUserId)
      )
    )
    .limit(1);

  if (existing.length === 0) {
    await db.insert(grupUyeleri).values({
      grupId: group.grupId,
      ogrenciUserId: params.ogrenciUserId,
    });
  }

  return { ok: true as const, group };
}

export async function listClassGroupsForUser(
  userId: number,
  role: 'ogrenci' | 'veli' | 'ogretmen'
): Promise<ClassGroupSummary[]> {
  let groupRows: Array<typeof sinifGruplari.$inferSelect> = [];

  if (role === 'ogretmen') {
    groupRows = await db
      .select()
      .from(sinifGruplari)
      .where(eq(sinifGruplari.ogretmenUserId, userId))
      .orderBy(desc(sinifGruplari.createdAt));
  } else if (role === 'ogrenci') {
    const mems = await db
      .select()
      .from(grupUyeleri)
      .where(eq(grupUyeleri.ogrenciUserId, userId));
    const ids = mems.map((m) => m.grupId);
    if (ids.length > 0) {
      groupRows = await db
        .select()
        .from(sinifGruplari)
        .where(inArray(sinifGruplari.grupId, ids))
        .orderBy(desc(sinifGruplari.createdAt));
    }
  }

  if (groupRows.length === 0) return [];

  const groupIds = groupRows.map((g) => g.grupId);
  const teacherIds = Array.from(new Set(groupRows.map((g) => g.ogretmenUserId)));

  const [teacherRows, memberRows, assignmentRows] = await Promise.all([
    db.select({ id: users.id, adSoyad: users.adSoyad }).from(users).where(inArray(users.id, teacherIds)),
    db.select().from(grupUyeleri).where(inArray(grupUyeleri.grupId, groupIds)),
    db.select().from(odevler).where(inArray(odevler.grupId, groupIds)).orderBy(desc(odevler.createdAt)),
  ]);

  const teacherMap = new Map(teacherRows.map((t) => [t.id, t.adSoyad]));
  const assignmentIds = assignmentRows.map((a) => a.odevId);
  const subRows =
    assignmentIds.length > 0
      ? await db
          .select()
          .from(odevCevaplari)
          .where(inArray(odevCevaplari.odevId, assignmentIds))
          .orderBy(desc(odevCevaplari.createdAt))
      : [];

  const subStudentIds = Array.from(
    new Set([
      ...subRows.map((s) => s.ogrenciUserId),
      ...memberRows.map((m) => m.ogrenciUserId),
    ])
  );
  const subStudentUsers =
    subStudentIds.length > 0
      ? await db
          .select({ id: users.id, adSoyad: users.adSoyad })
          .from(users)
          .where(inArray(users.id, subStudentIds))
      : [];
  const subStudentMap = new Map(subStudentUsers.map((u) => [u.id, u.adSoyad]));

  const quizByAssignmentId = new Map<number, StructuredQuizPayload>();
  const attemptBySubId = new Map<number, InteractiveQuizAttempt>();
  if (schemaCapabilities.assignmentQuizTables && assignmentIds.length > 0) {
    try {
      const subIds = subRows.map((s) => s.cevapId);
      const [quizRows, attemptRows] = await Promise.all([
        db
          .select()
          .from(assignmentQuizMeta)
          .where(inArray(assignmentQuizMeta.odevId, assignmentIds)),
        subIds.length > 0
          ? db
              .select()
              .from(submissionQuizAttempts)
              .where(inArray(submissionQuizAttempts.cevapId, subIds))
          : Promise.resolve([]),
      ]);
      for (const q of quizRows) {
        const clean = sanitizeStructuredQuizPayload(q.structuredQuizJson);
        if (clean) quizByAssignmentId.set(q.odevId, clean);
      }
      for (const att of attemptRows) {
        const clean = sanitizeInteractiveQuizAttempt(att.attemptJson);
        if (clean) attemptBySubId.set(att.cevapId, clean);
      }
    } catch {
      // Tablo henüz yoksa temel akış bozulmasın
    }
  }

  return groupRows.map((g) => {
    const groupMembers = memberRows.filter((m) => m.grupId === g.grupId);
    const uyeler: ClassGroupMember[] | undefined =
      role === 'ogretmen'
        ? groupMembers.map((m) => ({
            userId: m.ogrenciUserId,
            adSoyad: subStudentMap.get(m.ogrenciUserId) ?? 'Öğrenci',
            joinedAt: (m.createdAt ?? new Date()).toISOString(),
          }))
        : undefined;
    const gAssignments: ClassAssignment[] = assignmentRows
      .filter((a) => a.grupId === g.grupId)
      .map((a) => {
        const mappedSubs: ClassAssignmentSubmission[] = subRows
          .filter((s) => s.odevId === a.odevId)
          .map((s) => ({
            cevapId: s.cevapId,
            odevId: s.odevId,
            ogrenciUserId: s.ogrenciUserId,
            ogrenciAdSoyad: subStudentMap.get(s.ogrenciUserId) ?? 'Öğrenci',
            cevapMetni: s.cevapMetni,
            cevapDosyaUrl: s.cevapDosyaUrl,
            cevapDosyaAdi: s.cevapDosyaAdi,
            notPuan: s.notPuan,
            ogretmenGeriBildirimi: s.ogretmenGeriBildirimi,
            createdAt: (s.createdAt ?? new Date()).toISOString(),
            quizAttempt: attemptBySubId.get(s.cevapId) ?? null,
          }));

        return {
          odevId: a.odevId,
          grupId: a.grupId,
          baslik: a.baslik,
          aciklama: a.aciklama,
          dosyaUrl: a.dosyaUrl,
          dosyaAdi: a.dosyaAdi,
          sonTarih: a.sonTarih ? a.sonTarih.toISOString() : null,
          createdAt: (a.createdAt ?? new Date()).toISOString(),
          structuredQuiz: quizByAssignmentId.get(a.odevId) ?? null,
          mySubmission:
            role === 'ogrenci'
              ? mappedSubs.find((s) => s.ogrenciUserId === userId) ?? null
              : null,
          submissions: role === 'ogretmen' ? mappedSubs : undefined,
        };
      });

    return {
      grupId: g.grupId,
      ogretmenUserId: g.ogretmenUserId,
      ogretmenAdSoyad: teacherMap.get(g.ogretmenUserId) ?? 'Öğretmen',
      grupAdi: g.grupAdi,
      davetKodu: g.davetKodu,
      uyeSayisi: groupMembers.length,
      ...(uyeler ? { uyeler } : {}),
      createdAt: (g.createdAt ?? new Date()).toISOString(),
      assignments: gAssignments,
    };
  });
}

export async function updateClassGroupName(params: {
  ogretmenUserId: number;
  grupId: number;
  grupAdi: string;
}) {
  const cleanName = params.grupAdi.trim().slice(0, 80);
  if (!cleanName) {
    throw new Error('Sınıf grubu adı boş bırakılamaz.');
  }
  const updated = await db
    .update(sinifGruplari)
    .set({ grupAdi: cleanName })
    .where(
      and(
        eq(sinifGruplari.grupId, params.grupId),
        eq(sinifGruplari.ogretmenUserId, params.ogretmenUserId)
      )
    )
    .returning();
  if (updated.length === 0) {
    throw new Error('Bu sınıf grubunu düzenleme yetkiniz yok veya grup bulunamadı.');
  }
  return updated[0];
}

export async function deleteClassGroup(params: {
  ogretmenUserId: number;
  grupId: number;
}) {
  const grp = await db
    .select()
    .from(sinifGruplari)
    .where(
      and(
        eq(sinifGruplari.grupId, params.grupId),
        eq(sinifGruplari.ogretmenUserId, params.ogretmenUserId)
      )
    )
    .limit(1);
  if (grp.length === 0) {
    throw new Error('Bu sınıf grubunu silme yetkiniz yok veya grup bulunamadı.');
  }

  await db.transaction(async (tx) => {
    const odevRows = await tx
      .select({ odevId: odevler.odevId })
      .from(odevler)
      .where(eq(odevler.grupId, params.grupId));
    const odevIds = odevRows.map((o) => o.odevId);
    if (odevIds.length > 0) {
      await tx.delete(odevCevaplari).where(inArray(odevCevaplari.odevId, odevIds));
    }
    await tx.delete(odevler).where(eq(odevler.grupId, params.grupId));
    await tx.delete(sinifDuyurulari).where(eq(sinifDuyurulari.grupId, params.grupId));
    await tx.delete(grupUyeleri).where(eq(grupUyeleri.grupId, params.grupId));
    await tx
      .delete(sinifGruplari)
      .where(
        and(
          eq(sinifGruplari.grupId, params.grupId),
          eq(sinifGruplari.ogretmenUserId, params.ogretmenUserId)
        )
      );
  });
}

export async function removeClassGroupMember(params: {
  ogretmenUserId: number;
  grupId: number;
  ogrenciUserId: number;
}) {
  const grp = await db
    .select()
    .from(sinifGruplari)
    .where(
      and(
        eq(sinifGruplari.grupId, params.grupId),
        eq(sinifGruplari.ogretmenUserId, params.ogretmenUserId)
      )
    )
    .limit(1);
  if (grp.length === 0) {
    throw new Error('Bu sınıf grubunun üyelerini yönetme yetkiniz yok.');
  }

  const deleted = await db
    .delete(grupUyeleri)
    .where(
      and(
        eq(grupUyeleri.grupId, params.grupId),
        eq(grupUyeleri.ogrenciUserId, params.ogrenciUserId)
      )
    )
    .returning();
  if (deleted.length === 0) {
    throw new Error('Öğrenci bu sınıf grubunda bulunamadı.');
  }
  return deleted[0];
}

export async function updateClassAssignment(params: {
  ogretmenUserId: number;
  odevId: number;
  baslik: string;
  aciklama?: string | null;
  sonTarih?: string | null;
}) {
  const odevRows = await db.select().from(odevler).where(eq(odevler.odevId, params.odevId)).limit(1);
  if (odevRows.length === 0) {
    throw new Error('Güncellenecek ödev bulunamadı.');
  }
  const grp = await db
    .select()
    .from(sinifGruplari)
    .where(
      and(
        eq(sinifGruplari.grupId, odevRows[0].grupId),
        eq(sinifGruplari.ogretmenUserId, params.ogretmenUserId)
      )
    )
    .limit(1);
  if (grp.length === 0) {
    throw new Error('Bu ödevi düzenleme yetkiniz yok.');
  }
  const cleanTitle = params.baslik.trim().slice(0, 120);
  if (!cleanTitle) {
    throw new Error('Ödev başlığı boş bırakılamaz.');
  }

  let parsedDueDate: Date | null = null;
  if (params.sonTarih && params.sonTarih.trim()) {
    const candidate = new Date(params.sonTarih);
    if (Number.isNaN(candidate.getTime())) {
      throw new Error('Geçersiz son teslim tarihi formatı.');
    }
    parsedDueDate = candidate;
  }

  const updated = await db
    .update(odevler)
    .set({
      baslik: cleanTitle,
      aciklama: params.aciklama?.trim() ? params.aciklama.trim().slice(0, 800) : null,
      sonTarih: parsedDueDate,
    })
    .where(eq(odevler.odevId, params.odevId))
    .returning();
  return updated[0];
}

export async function deleteClassAssignment(params: {
  ogretmenUserId: number;
  odevId: number;
}) {
  const odevRows = await db.select().from(odevler).where(eq(odevler.odevId, params.odevId)).limit(1);
  if (odevRows.length === 0) {
    throw new Error('Silinecek ödev bulunamadı.');
  }
  const grp = await db
    .select()
    .from(sinifGruplari)
    .where(
      and(
        eq(sinifGruplari.grupId, odevRows[0].grupId),
        eq(sinifGruplari.ogretmenUserId, params.ogretmenUserId)
      )
    )
    .limit(1);
  if (grp.length === 0) {
    throw new Error('Bu ödevi silme yetkiniz yok.');
  }

  await db.transaction(async (tx) => {
    await tx.delete(odevCevaplari).where(eq(odevCevaplari.odevId, params.odevId));
    await tx.delete(odevler).where(eq(odevler.odevId, params.odevId));
  });
}

export async function createClassAssignment(params: {
  ogretmenUserId: number;
  grupId: number;
  baslik: string;
  aciklama?: string;
  dosyaUrl?: string | null;
  dosyaAdi?: string | null;
  sonTarih?: string | null;
  structuredQuiz?: StructuredQuizPayload | null;
}) {
  const grp = await db
    .select()
    .from(sinifGruplari)
    .where(
      and(
        eq(sinifGruplari.grupId, params.grupId),
        eq(sinifGruplari.ogretmenUserId, params.ogretmenUserId)
      )
    )
    .limit(1);

  if (grp.length === 0) {
    throw new Error('Bu sınıf grubuna ödev atama yetkiniz yok.');
  }

  let parsedDueDate: Date | null = null;
  if (params.sonTarih) {
    const candidate = new Date(params.sonTarih);
    if (Number.isNaN(candidate.getTime())) {
      throw new Error('Geçersiz son teslim tarihi formatı.');
    }
    parsedDueDate = candidate;
  }

  const inserted = await db
    .insert(odevler)
    .values({
      grupId: params.grupId,
      baslik: params.baslik.trim(),
      aciklama: params.aciklama?.trim() || null,
      dosyaUrl: params.dosyaUrl ?? null,
      dosyaAdi: params.dosyaAdi ?? null,
      sonTarih: parsedDueDate,
    })
    .returning();

  const created = inserted[0];
  const cleanQuiz = sanitizeStructuredQuizPayload(params.structuredQuiz);
  if (created && cleanQuiz && schemaCapabilities.assignmentQuizTables) {
    try {
      await db.insert(assignmentQuizMeta).values({
        odevId: created.odevId,
        structuredQuizJson: cleanQuiz,
      });
    } catch {
      // yoksay
    }
  }

  return created;
}

export async function submitAssignmentAnswer(params: {
  ogrenciUserId: number;
  odevId: number;
  cevapMetni?: string;
  cevapDosyaUrl?: string | null;
  cevapDosyaAdi?: string | null;
  quizAttempt?: InteractiveQuizAttempt | null;
}) {
  const odevRows = await db
    .select()
    .from(odevler)
    .where(eq(odevler.odevId, params.odevId))
    .limit(1);

  if (odevRows.length === 0) {
    throw new Error('Ödev bulunamadı.');
  }

  const mem = await db
    .select()
    .from(grupUyeleri)
    .where(
      and(
        eq(grupUyeleri.grupId, odevRows[0].grupId),
        eq(grupUyeleri.ogrenciUserId, params.ogrenciUserId)
      )
    )
    .limit(1);

  if (mem.length === 0) {
    throw new Error('Bu ödeve yanıt göndermek için ilgili sınıf grubunun üyesi olmalısınız.');
  }

  const cleanAttempt = sanitizeInteractiveQuizAttempt(params.quizAttempt);
  const autoGradeStr = cleanAttempt ? `${cleanAttempt.scorePct}/100` : null;

  const existing = await db
    .select()
    .from(odevCevaplari)
    .where(
      and(
        eq(odevCevaplari.odevId, params.odevId),
        eq(odevCevaplari.ogrenciUserId, params.ogrenciUserId)
      )
    )
    .limit(1);

  let savedSubmission: typeof odevCevaplari.$inferSelect;

  if (existing.length > 0) {
    const updated = await db
      .update(odevCevaplari)
      .set({
        cevapMetni: params.cevapMetni?.trim() || null,
        cevapDosyaUrl: params.cevapDosyaUrl ?? existing[0].cevapDosyaUrl,
        cevapDosyaAdi: params.cevapDosyaAdi ?? existing[0].cevapDosyaAdi,
        ...(autoGradeStr ? { notPuan: autoGradeStr } : {}),
      })
      .where(eq(odevCevaplari.cevapId, existing[0].cevapId))
      .returning();
    savedSubmission = updated[0];
  } else {
    const inserted = await db
      .insert(odevCevaplari)
      .values({
        odevId: params.odevId,
        ogrenciUserId: params.ogrenciUserId,
        cevapMetni: params.cevapMetni?.trim() || null,
        cevapDosyaUrl: params.cevapDosyaUrl ?? null,
        cevapDosyaAdi: params.cevapDosyaAdi ?? null,
        ...(autoGradeStr ? { notPuan: autoGradeStr } : {}),
      })
      .returning();
    savedSubmission = inserted[0];
  }

  if (savedSubmission && cleanAttempt && schemaCapabilities.assignmentQuizTables) {
    try {
      const existingAtt = await db
        .select()
        .from(submissionQuizAttempts)
        .where(eq(submissionQuizAttempts.cevapId, savedSubmission.cevapId))
        .limit(1);
      if (existingAtt.length > 0) {
        await db
          .update(submissionQuizAttempts)
          .set({ attemptJson: cleanAttempt })
          .where(eq(submissionQuizAttempts.cevapId, savedSubmission.cevapId));
      } else {
        await db.insert(submissionQuizAttempts).values({
          cevapId: savedSubmission.cevapId,
          attemptJson: cleanAttempt,
        });
      }
    } catch {
      // yoksay
    }
  }

  return savedSubmission;
}

export async function gradeAssignmentSubmission(params: {
  ogretmenUserId: number;
  cevapId: number;
  notPuan: string;
  ogretmenGeriBildirimi: string;
}) {
  const subRows = await db
    .select()
    .from(odevCevaplari)
    .where(eq(odevCevaplari.cevapId, params.cevapId))
    .limit(1);
  if (subRows.length === 0) {
    throw new Error('Öğrenci yanıtı bulunamadı.');
  }

  const odevRows = await db
    .select()
    .from(odevler)
    .where(eq(odevler.odevId, subRows[0].odevId))
    .limit(1);
  if (odevRows.length === 0) {
    throw new Error('İlişkili ödev bulunamadı.');
  }

  const grpRows = await db
    .select()
    .from(sinifGruplari)
    .where(
      and(
        eq(sinifGruplari.grupId, odevRows[0].grupId),
        eq(sinifGruplari.ogretmenUserId, params.ogretmenUserId)
      )
    )
    .limit(1);

  if (grpRows.length === 0) {
    throw new Error('Bu yanıtı notlandırma yetkiniz yok.');
  }

  const updated = await db
    .update(odevCevaplari)
    .set({
      notPuan: params.notPuan.trim().slice(0, 20),
      ogretmenGeriBildirimi: params.ogretmenGeriBildirimi.trim().slice(0, 500),
    })
    .where(eq(odevCevaplari.cevapId, params.cevapId))
    .returning();

  return updated[0];
}

export async function getAssignmentWithSubmissionsForTeacher(
  teacherUserId: number,
  odevId: number
): Promise<{
  odevId: number;
  grupId: number;
  baslik: string;
  aciklama: string | null;
  submissions: ClassAssignmentSubmission[];
} | null> {
  const odevRows = await db
    .select()
    .from(odevler)
    .where(eq(odevler.odevId, odevId))
    .limit(1);
  if (odevRows.length === 0) return null;
  const odev = odevRows[0];

  const grpRows = await db
    .select()
    .from(sinifGruplari)
    .where(
      and(
        eq(sinifGruplari.grupId, odev.grupId),
        eq(sinifGruplari.ogretmenUserId, teacherUserId)
      )
    )
    .limit(1);
  if (grpRows.length === 0) {
    throw new Error('Bu ödevin teslimlerini inceleme yetkiniz yok.');
  }

  const subRows = await db
    .select()
    .from(odevCevaplari)
    .where(eq(odevCevaplari.odevId, odevId))
    .orderBy(desc(odevCevaplari.createdAt));

  const studentIds = Array.from(new Set(subRows.map((s) => s.ogrenciUserId)));
  const studentRows =
    studentIds.length > 0
      ? await db
          .select({ id: users.id, adSoyad: users.adSoyad })
          .from(users)
          .where(inArray(users.id, studentIds))
      : [];
  const nameMap = new Map(studentRows.map((u) => [u.id, u.adSoyad]));

  return {
    odevId: odev.odevId,
    grupId: odev.grupId,
    baslik: odev.baslik,
    aciklama: odev.aciklama,
    submissions: subRows.map((s) => ({
      cevapId: s.cevapId,
      odevId: s.odevId,
      ogrenciUserId: s.ogrenciUserId,
      ogrenciAdSoyad: nameMap.get(s.ogrenciUserId) ?? 'Öğrenci',
      cevapMetni: s.cevapMetni,
      cevapDosyaUrl: s.cevapDosyaUrl,
      cevapDosyaAdi: s.cevapDosyaAdi,
      notPuan: s.notPuan,
      ogretmenGeriBildirimi: s.ogretmenGeriBildirimi,
      createdAt: (s.createdAt ?? new Date()).toISOString(),
    })),
  };
}

// ==========================================
// ÖĞRETMEN BULUT ŞABLON KÜTÜPHANESİ & ZÜMRE PAYLAŞIMI
// ==========================================

export async function listTeacherTemplatesDb(teacherUserId: number): Promise<Array<Record<string, unknown>>> {
  if (!schemaCapabilities.teacherTemplatesTable) return [];
  try {
    const rows = await db
      .select()
      .from(teacherTemplates)
      .where(eq(teacherTemplates.ogretmenUserId, teacherUserId))
      .orderBy(desc(teacherTemplates.createdAt));

    return rows.map((r) => ({
      ...(r.payloadJson ?? {}),
      id: r.templateId,
      kind: r.kind,
      name: r.name,
      shareCode: r.shareCode,
      authorName: r.authorName,
      syncedToCloud: true,
      createdAt: (r.createdAt ?? new Date()).toISOString(),
    }));
  } catch {
    return [];
  }
}

export async function upsertTeacherTemplateDb(params: {
  teacherUserId: number;
  authorName: string;
  template: Record<string, unknown> & {
    id: string;
    kind: string;
    name: string;
    shareCode?: string | null;
    isShared?: boolean;
  };
}) {
  if (!schemaCapabilities.teacherTemplatesTable) return null;
  const { teacherUserId, authorName, template } = params;
  const cleanId = String(template.id).trim().slice(0, 100);
  const existing = await db
    .select()
    .from(teacherTemplates)
    .where(eq(teacherTemplates.templateId, cleanId))
    .limit(1);

  if (existing.length > 0) {
    if (existing[0].ogretmenUserId !== teacherUserId) {
      throw new Error('Bu şablonu güncelleme yetkiniz yok.');
    }
    const updated = await db
      .update(teacherTemplates)
      .set({
        kind: String(template.kind).slice(0, 40),
        name: String(template.name).trim().slice(0, 120),
        shareCode: template.shareCode ?? existing[0].shareCode,
        isShared: Boolean(template.shareCode || template.isShared || existing[0].isShared),
        payloadJson: { ...template, syncedToCloud: true },
        updatedAt: new Date(),
      })
      .where(eq(teacherTemplates.templateId, cleanId))
      .returning();
    return updated[0];
  }

  const inserted = await db
    .insert(teacherTemplates)
    .values({
      ogretmenUserId: teacherUserId,
      templateId: cleanId,
      kind: String(template.kind).slice(0, 40),
      name: String(template.name).trim().slice(0, 120),
      authorName,
      shareCode: template.shareCode ?? null,
      isShared: Boolean(template.shareCode || template.isShared),
      payloadJson: { ...template, syncedToCloud: true },
    })
    .returning();
  return inserted[0];
}

export async function deleteTeacherTemplateDb(teacherUserId: number, templateId: string) {
  if (!schemaCapabilities.teacherTemplatesTable) return false;
  const deleted = await db
    .delete(teacherTemplates)
    .where(
      and(
        eq(teacherTemplates.ogretmenUserId, teacherUserId),
        eq(teacherTemplates.templateId, templateId.trim())
      )
    )
    .returning();
  return deleted.length > 0;
}

export async function createTeacherTemplateShareCodeDb(params: {
  teacherUserId: number;
  authorName: string;
  template: Record<string, unknown> & {
    id: string;
    kind: string;
    name: string;
    shareCode?: string | null;
  };
}): Promise<{ shareCode: string }> {
  if (!schemaCapabilities.teacherTemplatesTable) {
    throw new Error('Bulut şablon paylaşım tablosu şu an kullanılamıyor.');
  }
  const cleanId = String(params.template.id).trim().slice(0, 100);
  const existing = await db
    .select()
    .from(teacherTemplates)
    .where(
      and(
        eq(teacherTemplates.ogretmenUserId, params.teacherUserId),
        eq(teacherTemplates.templateId, cleanId)
      )
    )
    .limit(1);

  const shareCode =
    existing[0]?.shareCode || params.template.shareCode || generateInviteToken('ZMR');

  await upsertTeacherTemplateDb({
    teacherUserId: params.teacherUserId,
    authorName: params.authorName,
    template: {
      ...params.template,
      shareCode,
      authorName: params.authorName,
      isShared: true,
    },
  });

  return { shareCode };
}

export async function importTeacherTemplateByShareCodeDb(params: {
  teacherUserId: number;
  shareCode: string;
}): Promise<Record<string, unknown> | null> {
  if (!schemaCapabilities.teacherTemplatesTable) return null;
  const cleanCode = params.shareCode.trim().toUpperCase();
  if (!cleanCode) return null;

  const found = await db
    .select()
    .from(teacherTemplates)
    .where(eq(teacherTemplates.shareCode, cleanCode))
    .limit(1);

  if (found.length === 0) return null;
  const src = found[0];
  const importedId = `tpl-zumre-${Date.now()}`;
  const importedName = `${src.name} (Zümre)`;
  const payload = {
    ...(src.payloadJson ?? {}),
    id: importedId,
    name: importedName,
    kind: src.kind,
    shareCode: cleanCode,
    authorName: src.authorName ?? 'Zümre Öğretmeni',
    syncedToCloud: true,
    createdAt: new Date().toISOString(),
  };

  await db.insert(teacherTemplates).values({
    ogretmenUserId: params.teacherUserId,
    templateId: importedId,
    kind: src.kind,
    name: importedName,
    authorName: src.authorName ?? 'Zümre Öğretmeni',
    shareCode: cleanCode,
    isShared: true,
    payloadJson: payload,
  });

  return payload;
}

