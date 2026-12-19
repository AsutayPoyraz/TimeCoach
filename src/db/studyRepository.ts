// src/db/studyRepository.ts
// Study_Blocks, Focus_Sessions, Coach_Logs, Api_Baglantilari, Veli_Ogrenci_Baglantilari
// ve Teacher Pilot istatistikleri için CRUD veritabanı işlemleri.

import { randomInt } from 'node:crypto';
import { and, desc, eq, inArray, or } from 'drizzle-orm';
import {
  db,
  getFocusSessionColumns,
  getGoalContractColumns,
  schemaCapabilities,
} from './index.ts';
import {
  academicToolkits,
  apiBaglantilari,
  coachLogs,
  focusSessions,
  grupUyeleri,
  sinifDuyurulari,
  sinifGruplari,
  studyBlocks,
  users,
  veliHedefSozlesmeleri,
  veliOgrenciBaglantilari,
  veliOgretmenMesajlari,
} from './schema.ts';
import type { GeneratedBlockDraft } from '../utils/planner.ts';
import { decryptApiKey, encryptApiKey, maskApiKey } from '../lib/crypto.ts';
import { computeParentSummaryFromData } from '../utils/guide.ts';
import {
  computeParentWeeklyMetrics,
  isMistakeReviewDue,
  summarizeTrialExams,
} from '../utils/academicFeatures.ts';
import {
  computeCurriculumProgressSummary,
  resolveEffectiveWeeklyGoal,
} from '../utils/crossRoleSync.ts';
import {
  buildParentBlocksWithActualDuration,
  buildParentDailyFocusTrend,
} from '../utils/phase3Features.ts';
import {
  analyzeFocusRhythm,
  buildParentRecoveryProposal,
} from '../utils/smartFeatures.ts';
import { buildParentAcademicSignals } from '../utils/coachingInsights.ts';
import { maskEmailAddress } from '../utils/security.ts';
import type {
  AcademicToolkitState,
  AiProviderName,
  ApiConnectionInfo,
  BlockSource,
  BlockStatus,
  CoachFeedback,
  CoachTrigger,
  DistractionTelemetryEvent,
  FamilyBusyWindow,
  FamilyRewardItem,
  FocusSelfReflection,
  FocusSession,
  ParentAutonomyLevel,
  ParentCheerBadge,
  ParentGoalContract,
  ParentStudentSummary,
  ParentTeacherMessage,
  RestDayFreezeState,
  StudyBlock,
  TeacherPilotStats,
  TeacherStudentDetail,
  WeeklyParentDigest,
} from '../types/timecoach.ts';

export async function getUserWorkspaceData(userId: number) {
  try {
    const [blocks, sessions, logs, connections] = await Promise.all([
      db
        .select()
        .from(studyBlocks)
        .where(eq(studyBlocks.userId, userId))
        .orderBy(studyBlocks.baslangicZamani),
      db
        .select(getFocusSessionColumns())
        .from(focusSessions)
        .where(eq(focusSessions.userId, userId))
        .orderBy(desc(focusSessions.baslangicZamani)),
      db
        .select()
        .from(coachLogs)
        .where(eq(coachLogs.userId, userId))
        .orderBy(desc(coachLogs.olusturulmaZamani))
        .limit(20),
      db
        .select({
          baglantiId: apiBaglantilari.baglantiId,
          saglayici: apiBaglantilari.saglayici,
          seciliModel: apiBaglantilari.seciliModel,
          anahtarSon4: apiBaglantilari.anahtarSon4,
          sifreliApiAnahtari: apiBaglantilari.sifreliApiAnahtari,
          aktifMi: apiBaglantilari.aktifMi,
        })
        .from(apiBaglantilari)
        .where(eq(apiBaglantilari.userId, userId))
        .orderBy(desc(apiBaglantilari.createdAt)),
    ]);

    const apiConnections: ApiConnectionInfo[] = connections.map((c) => {
      let requiresReconnect = false;
      try {
        decryptApiKey(c.sifreliApiAnahtari);
      } catch {
        requiresReconnect = true;
      }
      return {
        baglantiId: c.baglantiId,
        saglayici: c.saglayici as AiProviderName,
        seciliModel: c.seciliModel ?? null,
        maskeliAnahtar: c.anahtarSon4 === 'Sunucu' ? 'Sunucu Anahtarı' : c.anahtarSon4,
        useServerKey: c.anahtarSon4 === 'Sunucu',
        aktifMi: c.aktifMi,
        ...(requiresReconnect ? { requiresReconnect: true } : {}),
      };
    });

    return { blocks, sessions, coachLogs: logs, apiConnections };
  } catch (error) {
    console.error('Database error in getUserWorkspaceData:', error);
    throw new Error('Çalışma verileri veritabanından alınamadı.', { cause: error });
  }
}

export async function replacePendingRuleBlocks(
  userId: number,
  drafts: GeneratedBlockDraft[]
) {
  try {
    await db
      .delete(studyBlocks)
      .where(
        and(
          eq(studyBlocks.userId, userId),
          eq(studyBlocks.durum, 'bekliyor'),
          eq(studyBlocks.kaynak, 'kural_motoru')
        )
      );

    if (drafts.length === 0) {
      return [];
    }

    const inserted = await db
      .insert(studyBlocks)
      .values(
        drafts.map((d) => ({
          userId,
          dersAdi: d.dersAdi,
          konuNotu: d.konuNotu,
          baslangicZamani: new Date(d.baslangicZamani),
          sureDk: d.sureDk,
          molaDk: d.molaDk,
          durum: d.durum,
          kaynak: d.kaynak,
        }))
      )
      .returning();

    return inserted;
  } catch (error) {
    console.error('Database error in replacePendingRuleBlocks:', error);
    throw new Error('Haftalık çalışma blokları kaydedilemedi.', { cause: error });
  }
}

export async function createSingleBlock(
  userId: number,
  draft: Omit<GeneratedBlockDraft, 'durum'> & {
    durum: 'bekliyor' | 'tamamlandi' | 'kacirildi' | 'kurtarildi';
  }
) {
  try {
    const inserted = await db
      .insert(studyBlocks)
      .values({
        userId,
        dersAdi: draft.dersAdi,
        konuNotu: draft.konuNotu,
        baslangicZamani: new Date(draft.baslangicZamani),
        sureDk: draft.sureDk,
        molaDk: draft.molaDk,
        durum: draft.durum,
        kaynak: draft.kaynak,
      })
      .returning();
    return inserted[0];
  } catch (error) {
    console.error('Database error in createSingleBlock:', error);
    throw new Error('Çalışma bloğu oluşturulamadı.', { cause: error });
  }
}

export async function updateStudyBlock(
  userId: number,
  blockId: number,
  updates: {
    durum?: BlockStatus;
    dersAdi?: string;
    sureDk?: number;
    konuNotu?: string;
    baslangicZamani?: Date;
  }
) {
  try {
    if (Object.keys(updates).length === 0) {
      const existing = await db
        .select()
        .from(studyBlocks)
        .where(and(eq(studyBlocks.blockId, blockId), eq(studyBlocks.userId, userId)))
        .limit(1);
      return existing[0] ?? null;
    }
    const updated = await db
      .update(studyBlocks)
      .set(updates)
      .where(and(eq(studyBlocks.blockId, blockId), eq(studyBlocks.userId, userId)))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    console.error('Database error in updateStudyBlock:', error);
    throw new Error('Çalışma bloğu güncellenemedi.', { cause: error });
  }
}

export async function deleteStudyBlock(userId: number, blockId: number) {
  try {
    const deleted = await db
      .delete(studyBlocks)
      .where(and(eq(studyBlocks.blockId, blockId), eq(studyBlocks.userId, userId)))
      .returning();
    return deleted[0] ?? null;
  } catch (error) {
    console.error('Database error in deleteStudyBlock:', error);
    throw new Error('Çalışma bloğu silinemedi.', { cause: error });
  }
}

export async function applyGuideMutations(params: {
  userId: number;
  updatedBlocks: StudyBlock[];
  modifiedBlockIds: number[];
  deletedBlockIds: number[];
  createdDrafts: Array<Omit<StudyBlock, 'blockId' | 'userId'>>;
}) {
  try {
    if (params.deletedBlockIds.length > 0) {
      await db
        .delete(studyBlocks)
        .where(
          and(
            eq(studyBlocks.userId, params.userId),
            inArray(studyBlocks.blockId, params.deletedBlockIds)
          )
        );
    }

    for (const modId of params.modifiedBlockIds) {
      const item = params.updatedBlocks.find((b) => b.blockId === modId);
      if (!item) continue;
      await db
        .update(studyBlocks)
        .set({
          sureDk: item.sureDk,
          konuNotu: item.konuNotu,
          baslangicZamani: new Date(item.baslangicZamani),
        })
        .where(and(eq(studyBlocks.blockId, modId), eq(studyBlocks.userId, params.userId)));
    }

    if (params.createdDrafts.length > 0) {
      await db.insert(studyBlocks).values(
        params.createdDrafts.map((d) => ({
          userId: params.userId,
          dersAdi: d.dersAdi,
          konuNotu: d.konuNotu,
          baslangicZamani: new Date(d.baslangicZamani),
          sureDk: d.sureDk,
          molaDk: d.molaDk,
          durum: d.durum,
          kaynak: d.kaynak,
        }))
      );
    }
  } catch (error) {
    console.error('Database error in applyGuideMutations:', error);
    throw new Error('AI Rehber takvim değişiklikleri kaydedilemedi.', { cause: error });
  }
}

export async function recordFocusSession(params: {
  userId: number;
  blockId: number;
  hedefSureDk: number;
  gerceklesenSure: number;
  gerceklesenSaniye: number;
  molaVerilenDk?: number;
  engellenenUygulamaSayisi: number;
  kesintiNedeni: string | null;
  veliOnayDurumu?: 'bekliyor' | 'onaylandi' | 'reddedildi' | 'onay_gerekmiyor';
  markCompleted: boolean;
}) {
  try {
    const blockRows = await db
      .select()
      .from(studyBlocks)
      .where(
        and(eq(studyBlocks.blockId, params.blockId), eq(studyBlocks.userId, params.userId))
      )
      .limit(1);

    if (blockRows.length === 0) {
      return null;
    }

    const now = new Date();
    const startedAt = new Date(now.getTime() - params.gerceklesenSaniye * 1000);

    const sessionValues = {
      blockId: params.blockId,
      userId: params.userId,
      hedefSureDk: params.hedefSureDk,
      gerceklesenSure: params.gerceklesenSure,
      gerceklesenSaniye: params.gerceklesenSaniye,
      ...(schemaCapabilities.focusSessionsMolaVerilenDk
        ? { molaVerilenDk: Math.max(0, Math.round(params.molaVerilenDk ?? 0)) }
        : {}),
      engellenenUygulamaSayisi: params.engellenenUygulamaSayisi,
      kesintiNedeni: params.kesintiNedeni,
      veliOnayDurumu: params.veliOnayDurumu ?? 'onaylandi',
      baslangicZamani: startedAt,
      bitisZamani: now,
    };

    const insertedSession = await db
      .insert(focusSessions)
      .values(sessionValues)
      .returning(getFocusSessionColumns());

    let updatedBlock = blockRows[0];
    if (params.markCompleted) {
      const rows = await db
        .update(studyBlocks)
        .set({ durum: 'tamamlandi' })
        .where(
          and(eq(studyBlocks.blockId, params.blockId), eq(studyBlocks.userId, params.userId))
        )
        .returning();
      if (rows[0]) {
        updatedBlock = rows[0];
      }
    }

    return {
      session: insertedSession[0],
      block: updatedBlock,
    };
  } catch (error) {
    console.error('Database error in recordFocusSession:', error);
    throw new Error('Odak oturumu kaydedilemedi.', { cause: error });
  }
}

export async function createCoachLog(params: {
  userId: number;
  tetikleyiciDurum: CoachTrigger;
  uretilenMesaj: string;
  onerilenSureDk: number | null;
  onerilenDers: string | null;
}) {
  try {
    const inserted = await db
      .insert(coachLogs)
      .values({
        userId: params.userId,
        tetikleyiciDurum: params.tetikleyiciDurum,
        uretilenMesaj: params.uretilenMesaj,
        onerilenSureDk: params.onerilenSureDk,
        onerilenDers: params.onerilenDers,
      })
      .returning();
    return inserted[0];
  } catch (error) {
    console.error('Database error in createCoachLog:', error);
    throw new Error('AI Koç kaydı oluşturulamadı.', { cause: error });
  }
}

export async function updateCoachLogFeedback(
  userId: number,
  logId: number,
  feedback: CoachFeedback
) {
  try {
    const updated = await db
      .update(coachLogs)
      .set({ kullaniciTepkisi: feedback })
      .where(and(eq(coachLogs.logId, logId), eq(coachLogs.userId, userId)))
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    console.error('Database error in updateCoachLogFeedback:', error);
    throw new Error('AI Koç tepkisi kaydedilemedi.', { cause: error });
  }
}

// ==========================================
// ÇOKLU AI SAĞLAYICI BAĞLANTILARI (Api_Baglantilari)
// ==========================================

export async function listUserApiConnections(userId: number): Promise<ApiConnectionInfo[]> {
  try {
    const rows = await db
      .select({
        baglantiId: apiBaglantilari.baglantiId,
        saglayici: apiBaglantilari.saglayici,
        seciliModel: apiBaglantilari.seciliModel,
        anahtarSon4: apiBaglantilari.anahtarSon4,
        sifreliApiAnahtari: apiBaglantilari.sifreliApiAnahtari,
        aktifMi: apiBaglantilari.aktifMi,
      })
      .from(apiBaglantilari)
      .where(eq(apiBaglantilari.userId, userId))
      .orderBy(desc(apiBaglantilari.createdAt));

    return rows.map((r) => {
      let requiresReconnect = false;
      try {
        decryptApiKey(r.sifreliApiAnahtari);
      } catch {
        requiresReconnect = true;
      }
      return {
        baglantiId: r.baglantiId,
        saglayici: r.saglayici as AiProviderName,
        seciliModel: r.seciliModel ?? null,
        maskeliAnahtar: r.anahtarSon4 === 'Sunucu' ? 'Sunucu Anahtarı' : r.anahtarSon4,
        useServerKey: r.anahtarSon4 === 'Sunucu',
        aktifMi: r.aktifMi,
        ...(requiresReconnect ? { requiresReconnect: true } : {}),
      };
    });
  } catch (error) {
    console.error('Database error in listUserApiConnections:', error);
    throw new Error('AI sağlayıcı bağlantıları okunamadı.', { cause: error });
  }
}

export async function saveUserApiConnection(params: {
  userId: number;
  saglayici: AiProviderName;
  rawApiKey: string;
  seciliModel?: string | null;
}): Promise<ApiConnectionInfo> {
  try {
    const isServerManaged = params.rawApiKey === '__MANAGED_SERVER_GEMINI__';
    const encrypted = encryptApiKey(params.rawApiKey);
    const masked = isServerManaged ? 'Sunucu' : maskApiKey(params.rawApiKey);

    return await db.transaction(async (tx) => {
      await tx
        .update(apiBaglantilari)
        .set({ aktifMi: false })
        .where(eq(apiBaglantilari.userId, params.userId));

      const existing = await tx
        .select()
        .from(apiBaglantilari)
        .where(
          and(
            eq(apiBaglantilari.userId, params.userId),
            eq(apiBaglantilari.saglayici, params.saglayici)
          )
        )
        .limit(1);

      if (existing.length > 0) {
        const updated = await tx
          .update(apiBaglantilari)
          .set({
            sifreliApiAnahtari: encrypted,
            anahtarSon4: masked,
            seciliModel: params.seciliModel ?? existing[0].seciliModel ?? null,
            aktifMi: true,
          })
          .where(eq(apiBaglantilari.baglantiId, existing[0].baglantiId))
          .returning();

        return {
          baglantiId: updated[0].baglantiId,
          saglayici: updated[0].saglayici as AiProviderName,
          seciliModel: updated[0].seciliModel ?? null,
          maskeliAnahtar: updated[0].anahtarSon4 === 'Sunucu' ? 'Sunucu Anahtarı' : updated[0].anahtarSon4,
          useServerKey: updated[0].anahtarSon4 === 'Sunucu',
          aktifMi: updated[0].aktifMi,
        };
      }

      const inserted = await tx
        .insert(apiBaglantilari)
        .values({
          userId: params.userId,
          saglayici: params.saglayici,
          seciliModel: params.seciliModel ?? null,
          sifreliApiAnahtari: encrypted,
          anahtarSon4: masked,
          aktifMi: true,
        })
        .returning();

      return {
        baglantiId: inserted[0].baglantiId,
        saglayici: inserted[0].saglayici as AiProviderName,
        seciliModel: inserted[0].seciliModel ?? null,
        maskeliAnahtar: inserted[0].anahtarSon4 === 'Sunucu' ? 'Sunucu Anahtarı' : inserted[0].anahtarSon4,
        useServerKey: inserted[0].anahtarSon4 === 'Sunucu',
        aktifMi: inserted[0].aktifMi,
      };
    });
  } catch (error) {
    console.error('Database error in saveUserApiConnection:', error);
    throw new Error('API anahtarı güvenli şekilde kaydedilemedi.', { cause: error });
  }
}

export async function updateApiConnectionModel(
  userId: number,
  baglantiId: number,
  seciliModel: string
) {
  try {
    const updated = await db
      .update(apiBaglantilari)
      .set({ seciliModel: seciliModel.trim() })
      .where(
        and(
          eq(apiBaglantilari.baglantiId, baglantiId),
          eq(apiBaglantilari.userId, userId)
        )
      )
      .returning();
    return updated[0] ?? null;
  } catch (error) {
    console.error('Database error in updateApiConnectionModel:', error);
    throw new Error('Seçili model güncellenemedi.', { cause: error });
  }
}

export async function activateUserApiConnection(userId: number, baglantiId: number) {
  try {
    return await db.transaction(async (tx) => {
      const owned = await tx
        .select()
        .from(apiBaglantilari)
        .where(
          and(
            eq(apiBaglantilari.baglantiId, baglantiId),
            eq(apiBaglantilari.userId, userId)
          )
        )
        .limit(1);

      if (owned.length === 0) return null;

      await tx
        .update(apiBaglantilari)
        .set({ aktifMi: false })
        .where(eq(apiBaglantilari.userId, userId));

      const updated = await tx
        .update(apiBaglantilari)
        .set({ aktifMi: true })
        .where(eq(apiBaglantilari.baglantiId, baglantiId))
        .returning();

      return updated[0];
    });
  } catch (error) {
    console.error('Database error in activateUserApiConnection:', error);
    throw new Error('Sağlayıcı aktif hale getirilemedi.', { cause: error });
  }
}

export async function deleteUserApiConnection(userId: number, baglantiId: number) {
  try {
    const deleted = await db
      .delete(apiBaglantilari)
      .where(
        and(
          eq(apiBaglantilari.baglantiId, baglantiId),
          eq(apiBaglantilari.userId, userId)
        )
      )
      .returning();
    return deleted[0] ?? null;
  } catch (error) {
    console.error('Database error in deleteUserApiConnection:', error);
    throw new Error('API bağlantısı silinemedi.', { cause: error });
  }
}

export async function getActiveDecryptedApiConnection(userId: number): Promise<{
  saglayici: AiProviderName;
  seciliModel: string | null;
  apiKey: string;
} | null> {
  try {
    const rows = await db
      .select()
      .from(apiBaglantilari)
      .where(
        and(
          eq(apiBaglantilari.userId, userId),
          eq(apiBaglantilari.aktifMi, true)
        )
      )
      .limit(1);

    if (rows.length === 0) {
      return null;
    }

    try {
      const apiKey = decryptApiKey(rows[0].sifreliApiAnahtari);
      return {
        saglayici: rows[0].saglayici as AiProviderName,
        seciliModel: rows[0].seciliModel ?? null,
        apiKey,
      };
    } catch {
      throw new Error(
        'Kayıtlı API anahtarının şifresi çözülemedi. Lütfen Ayarlar bölümünden anahtarını yeniden bağla.'
      );
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('yeniden bağla')) {
      throw error;
    }
    console.error('Database error in getActiveDecryptedApiConnection:', error);
    throw new Error('AI sağlayıcı bilgisi okunamadı.', { cause: error });
  }
}

// ==========================================
// VELİ - ÖĞRENCİ BAĞLANTILARI (Veli_Ogrenci_Baglantilari)
// ==========================================

export async function createParentInviteCode(studentUserId: number) {
  try {
    // Eski bekleyen davet kodlarını temizle
    await db
      .delete(veliOgrenciBaglantilari)
      .where(
        and(
          eq(veliOgrenciBaglantilari.ogrenciUserId, studentUserId),
          eq(veliOgrenciBaglantilari.onayDurumu, 'bekliyor')
        )
      );

    const code = String(randomInt(100000, 999999));
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000); // 15 dakika geçerli

    const inserted = await db
      .insert(veliOgrenciBaglantilari)
      .values({
        ogrenciUserId: studentUserId,
        davetKodu: code,
        kodSonGecerlilik: expiresAt,
        onayDurumu: 'bekliyor',
      })
      .returning();

    return inserted[0];
  } catch (error) {
    console.error('Database error in createParentInviteCode:', error);
    throw new Error('Veli bağlantı kodu oluşturulamadı.', { cause: error });
  }
}

export async function getStudentParentLinks(studentUserId: number) {
  try {
    const links = await db
      .select()
      .from(veliOgrenciBaglantilari)
      .where(eq(veliOgrenciBaglantilari.ogrenciUserId, studentUserId))
      .orderBy(desc(veliOgrenciBaglantilari.olusturulmaTarihi));

    const approvedParentIds = links
      .map((l) => l.veliUserId)
      .filter((id): id is number => id !== null);

    const parentMap = new Map<number, { adSoyad: string; email: string }>();
    if (approvedParentIds.length > 0) {
      const parentRows = await db
        .select({ id: users.id, adSoyad: users.adSoyad, email: users.email })
        .from(users)
        .where(inArray(users.id, approvedParentIds));
      for (const p of parentRows) {
        parentMap.set(p.id, { adSoyad: p.adSoyad, email: p.email });
      }
    }

    const now = Date.now();
    const pendingInvite = links.find(
      (l) =>
        l.onayDurumu === 'bekliyor' &&
        l.davetKodu &&
        l.kodSonGecerlilik &&
        l.kodSonGecerlilik.getTime() > now
    );

    const approvedLinks = links
      .filter((l) => l.onayDurumu === 'onaylandi' && l.veliUserId !== null)
      .map((l) => ({
        baglantiId: l.baglantiId,
        veliAdSoyad: parentMap.get(l.veliUserId!)?.adSoyad ?? 'Veli',
        veliEmail: maskEmailAddress(parentMap.get(l.veliUserId!)?.email ?? ''),
        olusturulmaTarihi: (l.olusturulmaTarihi ?? new Date()).toISOString(),
      }));

    return {
      activeInvite: pendingInvite
        ? {
            baglantiId: pendingInvite.baglantiId,
            davetKodu: pendingInvite.davetKodu!,
            kodSonGecerlilik: pendingInvite.kodSonGecerlilik!.toISOString(),
            onayDurumu: 'bekliyor' as const,
          }
        : null,
      approvedParents: approvedLinks,
    };
  } catch (error) {
    console.error('Database error in getStudentParentLinks:', error);
    throw new Error('Veli bağlantı bilgileri alınamadı.', { cause: error });
  }
}

export async function deleteParentLinkForStudent(studentUserId: number, baglantiId: number) {
  try {
    const deleted = await db
      .delete(veliOgrenciBaglantilari)
      .where(
        and(
          eq(veliOgrenciBaglantilari.baglantiId, baglantiId),
          eq(veliOgrenciBaglantilari.ogrenciUserId, studentUserId)
        )
      )
      .returning();
    return deleted[0] ?? null;
  } catch (error) {
    console.error('Database error in deleteParentLinkForStudent:', error);
    throw new Error('Veli bağlantısı kaldırılamadı.', { cause: error });
  }
}

export async function deleteParentLinkForParent(parentUserId: number, baglantiId: number) {
  try {
    const deleted = await db
      .delete(veliOgrenciBaglantilari)
      .where(
        and(
          eq(veliOgrenciBaglantilari.baglantiId, baglantiId),
          eq(veliOgrenciBaglantilari.veliUserId, parentUserId)
        )
      )
      .returning();
    return deleted[0] ?? null;
  } catch (error) {
    console.error('Database error in deleteParentLinkForParent:', error);
    throw new Error('Öğrenci bağlantısı kaldırılamadı.', { cause: error });
  }
}

export async function redeemParentInviteCode(parentUserId: number, code: string) {
  try {
    const cleanCode = code.trim();
    const matches = await db
      .select()
      .from(veliOgrenciBaglantilari)
      .where(
        and(
          eq(veliOgrenciBaglantilari.davetKodu, cleanCode),
          eq(veliOgrenciBaglantilari.onayDurumu, 'bekliyor')
        )
      )
      .limit(1);

    if (matches.length === 0) {
      return { ok: false as const, error: 'Geçersiz veya kullanılmış bağlantı kodu.' };
    }

    const invite = matches[0];
    if (!invite.kodSonGecerlilik || invite.kodSonGecerlilik.getTime() < Date.now()) {
      return { ok: false as const, error: 'Bu bağlantı kodunun 15 dakikalık süresi dolmuş.' };
    }

    if (invite.ogrenciUserId === parentUserId) {
      return { ok: false as const, error: 'Kendi öğrenci kodunuzu veli olarak bağlayamazsınız.' };
    }

    // Aynı öğrenciye zaten bağlıysa yeni kayıt bırakma
    const existingApproved = await db
      .select()
      .from(veliOgrenciBaglantilari)
      .where(
        and(
          eq(veliOgrenciBaglantilari.veliUserId, parentUserId),
          eq(veliOgrenciBaglantilari.ogrenciUserId, invite.ogrenciUserId),
          eq(veliOgrenciBaglantilari.onayDurumu, 'onaylandi')
        )
      )
      .limit(1);

    if (existingApproved.length > 0) {
      await db
        .delete(veliOgrenciBaglantilari)
        .where(eq(veliOgrenciBaglantilari.baglantiId, invite.baglantiId));
      return { ok: true as const, link: existingApproved[0] };
    }

    const updated = await db
      .update(veliOgrenciBaglantilari)
      .set({
        veliUserId: parentUserId,
        onayDurumu: 'onaylandi',
        davetKodu: null,
      })
      .where(eq(veliOgrenciBaglantilari.baglantiId, invite.baglantiId))
      .returning();

    return { ok: true as const, link: updated[0] };
  } catch (error) {
    console.error('Database error in redeemParentInviteCode:', error);
    throw new Error('Bağlantı kodu doğrulanamadı.', { cause: error });
  }
}

export async function getLinkedStudentsForParent(
  parentUserId: number
): Promise<ParentStudentSummary[]> {
  try {
    const links = await db
      .select()
      .from(veliOgrenciBaglantilari)
      .where(
        and(
          eq(veliOgrenciBaglantilari.veliUserId, parentUserId),
          eq(veliOgrenciBaglantilari.onayDurumu, 'onaylandi')
        )
      );

    if (links.length === 0) {
      return [];
    }

    const summaries: ParentStudentSummary[] = [];
    for (const link of links) {
      const studentRows = await db
        .select({
          id: users.id,
          adSoyad: users.adSoyad,
          sinifDuzeyi: users.sinifDuzeyi,
          hedefSinav: users.hedefSinav,
          gunlukHedefDk: users.gunlukHedefDk,
        })
        .from(users)
        .where(eq(users.id, link.ogrenciUserId))
        .limit(1);

      if (studentRows.length === 0) continue;
      const student = studentRows[0];

      // Gizlilik kuralı: Yalnızca çalışma blokları, odak oturumu sayıları ve akademik sınav/duyuru özetleri alınır; coach_logs asla okunmaz.
      const [rawBlocks, rawSessions, toolkit, memberships, goalContract, v2Family] = await Promise.all([
        db
          .select()
          .from(studyBlocks)
          .where(eq(studyBlocks.userId, student.id))
          .orderBy(studyBlocks.baslangicZamani),
        db
          .select(getFocusSessionColumns())
          .from(focusSessions)
          .where(eq(focusSessions.userId, student.id)),
        getUserAcademicToolkit(student.id),
        db
          .select({ grupId: grupUyeleri.grupId })
          .from(grupUyeleri)
          .where(eq(grupUyeleri.ogrenciUserId, student.id)),
        getGoalContractByStudent(student.id),
        getStudentV2FamilyState(student.id),
      ]);

      const groupIds = memberships.map((m) => m.grupId);
      const rawAnnouncements =
        groupIds.length > 0
          ? await db
              .select()
              .from(sinifDuyurulari)
              .where(inArray(sinifDuyurulari.grupId, groupIds))
              .orderBy(desc(sinifDuyurulari.createdAt))
              .limit(3)
          : [];

      const blocks: StudyBlock[] = rawBlocks.map((b) => ({
        blockId: b.blockId,
        userId: b.userId,
        dersAdi: b.dersAdi,
        konuNotu: b.konuNotu,
        baslangicZamani: b.baslangicZamani.toISOString(),
        sureDk: b.sureDk,
        molaDk: b.molaDk,
        durum: b.durum as BlockStatus,
        kaynak: b.kaynak as StudyBlock['kaynak'],
      }));

      const sessions: FocusSession[] = rawSessions.map((s) => ({
        sessionId: s.sessionId,
        blockId: s.blockId,
        userId: s.userId,
        hedefSureDk: s.hedefSureDk,
        gerceklesenSure: s.gerceklesenSure,
        gerceklesenSaniye: s.gerceklesenSaniye,
        molaVerilenDk: ('molaVerilenDk' in s ? (s.molaVerilenDk as number | null | undefined) : 0) ?? 0,
        engellenenUygulamaSayisi: s.engellenenUygulamaSayisi,
        kesintiNedeni: s.kesintiNedeni,
        veliOnayDurumu: (s.veliOnayDurumu as FocusSession['veliOnayDurumu']) ?? 'onaylandi',
        baslangicZamani: (s.baslangicZamani ?? new Date()).toISOString(),
        bitisZamani: (s.bitisZamani ?? new Date()).toISOString(),
      }));

      const approvedSessions = sessions.filter((s) => s.veliOnayDurumu !== 'reddedildi');
      const visibleBlocks = blocks.slice(-12);
      const stats = computeParentSummaryFromData({ blocks, sessions: approvedSessions });
      const weeklyMetrics = computeParentWeeklyMetrics({
        gunlukHedefDk: student.gunlukHedefDk,
        sessions: approvedSessions,
        blocks,
      });
      const effectiveWeeklyGoal = resolveEffectiveWeeklyGoal({
        gunlukHedefDk: student.gunlukHedefDk,
        goalContract,
        fallbackWeeklyGoalDk: weeklyMetrics.haftalikHedefDk,
      });
      const weekCutoffMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
      let weeklyFocusedMinutes = approvedSessions.reduce((sum, s) => {
        const ts = new Date(s.bitisZamani || s.baslangicZamani).getTime();
        return Number.isFinite(ts) && ts >= weekCutoffMs
          ? sum + Math.max(0, s.gerceklesenSure || 0)
          : sum;
      }, 0);
      if (weeklyFocusedMinutes === 0) {
        weeklyFocusedMinutes = blocks.reduce((sum, b) => {
          if (b.durum !== 'tamamlandi') return sum;
          const ts = new Date(b.baslangicZamani).getTime();
          return Number.isFinite(ts) && ts >= weekCutoffMs
            ? sum + Math.max(0, b.sureDk || 0)
            : sum;
        }, 0);
      }
      const effectiveCompletionPct = Math.min(
        100,
        Math.max(0, Math.round((weeklyFocusedMinutes / effectiveWeeklyGoal) * 100))
      );
      const examSummary = toolkit ? summarizeTrialExams(toolkit.trialExams) : null;
      const mufredatOzeti = toolkit
        ? computeCurriculumProgressSummary({
            sinifDuzeyi: student.sinifDuzeyi,
            hedefSinav: student.hedefSinav,
            curriculumStatus: toolkit.curriculumStatus,
          })
        : computeCurriculumProgressSummary({
            sinifDuzeyi: student.sinifDuzeyi,
            hedefSinav: student.hedefSinav,
            curriculumStatus: {},
          });

      const xray = analyzeFocusRhythm({ sessions: approvedSessions, blocks });
      const recoveryProposal = buildParentRecoveryProposal({
        ogrenciUserId: student.id,
        blocks,
        sessions: approvedSessions,
        academicState: toolkit,
      });
      const parentSignals = buildParentAcademicSignals({
        academicState: toolkit,
        blocks,
      });

      summaries.push({
        baglantiId: link.baglantiId,
        ogrenciUserId: student.id,
        adSoyad: student.adSoyad,
        sinifDuzeyi: student.sinifDuzeyi,
        hedefSinav: student.hedefSinav,
        gunlukHedefDk: student.gunlukHedefDk,
        ...stats,
        ...weeklyMetrics,
        haftalikHedefDk: effectiveWeeklyGoal,
        haftalikHedefTamamlanmaYuzdesi: effectiveCompletionPct,
        dikkatRontgeniOzeti: xray.parentSummaryText,
        onerilenTelafiPlani: recoveryProposal,
        yaklasanSinavlar: parentSignals.yaklasanSinavlar,
        hataPaternOzeti: parentSignals.hataPaternOzeti,
        sonDenemeOzeti:
          examSummary && examSummary.latestExam
            ? {
                sinavAdi: examSummary.latestExam.sinavAdi,
                sinavTipi: examSummary.latestExam.sinavTipi,
                tarih: examSummary.latestExam.tarih,
                toplamNet: examSummary.latestTotalNet,
                zayifDers: examSummary.weakestSubject,
                hedefNet: toolkit?.hedefNet ?? null,
              }
            : null,
        sinifDuyuruOzetleri: rawAnnouncements.map((a) => ({
          baslik: a.baslik,
          icerik: a.icerik,
          oncelik: a.oncelik,
          createdAt: (a.createdAt ?? new Date()).toISOString(),
        })),
        goalContract,
        gunlukOdakTrendi: buildParentDailyFocusTrend({
          gunlukHedefDk: student.gunlukHedefDk,
          blocks,
          sessions,
        }),
        mufredatOzeti,
        autonomyLevel: v2Family.autonomyLevel ?? (v2Family.requireParentFocusApproval ? 'rehberli' : 'dengeli'),
        familyBusyWindows: v2Family.familyBusyWindows ?? [],
        restDayState: toolkit?.restDayState ?? null,
        recentReflections: (toolkit?.focusReflections ?? []).slice(0, 6),
        celebratedMilestoneIds: v2Family.celebratedMilestoneIds ?? [],
        distractionEvents: (v2Family.distractions ?? []).slice(0, 40),
        haftalikBloklar: buildParentBlocksWithActualDuration({
          blocks: visibleBlocks,
          sessions,
        }),
      });
    }

    return summaries;
  } catch (error) {
    console.error('Database error in getLinkedStudentsForParent:', error);
    throw new Error('Bağlı öğrenci özetleri alınamadı.', { cause: error });
  }
}

// ==========================================
// ÖĞRETMEN PİLOT İSTATİSTİKLERİ (Anonimleştirilmiş)
// ==========================================

export async function getTeacherPilotStats(
  teacherUserId: number,
  grupId?: number
): Promise<TeacherPilotStats> {
  try {
    const allOwnedGroups = await db
      .select({ grupId: sinifGruplari.grupId })
      .from(sinifGruplari)
      .where(eq(sinifGruplari.ogretmenUserId, teacherUserId));

    const ownedGroups =
      typeof grupId === 'number' && Number.isInteger(grupId)
        ? allOwnedGroups.filter((g) => g.grupId === grupId)
        : allOwnedGroups;

    if (ownedGroups.length === 0) {
      return {
        toplamOgrenci: 0,
        toplamTamamlananOturum: 0,
        ortalamaTamamlanmaOrani: 0,
        ortalamaHaftalikOdakDk: 0,
        ortalamaDikkatUyarisi: 0,
        dersDagilimi: [],
      };
    }

    const groupIds = ownedGroups.map((g) => g.grupId);
    const memberships = await db
      .select({ ogrenciUserId: grupUyeleri.ogrenciUserId })
      .from(grupUyeleri)
      .where(inArray(grupUyeleri.grupId, groupIds));

    const uniqueStudentIds = Array.from(new Set(memberships.map((m) => m.ogrenciUserId)));
    if (uniqueStudentIds.length === 0) {
      return {
        toplamOgrenci: 0,
        toplamTamamlananOturum: 0,
        ortalamaTamamlanmaOrani: 0,
        ortalamaHaftalikOdakDk: 0,
        ortalamaDikkatUyarisi: 0,
        dersDagilimi: [],
      };
    }

    const studentUsers = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.rol, 'ogrenci'), inArray(users.id, uniqueStudentIds)));

    if (studentUsers.length === 0) {
      return {
        toplamOgrenci: 0,
        toplamTamamlananOturum: 0,
        ortalamaTamamlanmaOrani: 0,
        ortalamaHaftalikOdakDk: 0,
        ortalamaDikkatUyarisi: 0,
        dersDagilimi: [],
      };
    }

    const studentIds = studentUsers.map((s) => s.id);
    const [allBlocks, allSessions] = await Promise.all([
      db.select().from(studyBlocks).where(inArray(studyBlocks.userId, studentIds)),
      db.select(getFocusSessionColumns()).from(focusSessions).where(inArray(focusSessions.userId, studentIds)),
    ]);

    const approvedSessions = allSessions.filter((s) => s.veliOnayDurumu !== 'reddedildi');
    const blockSubjectById = new Map<number, string>();
    const subjectStats = new Map<string, { blokSayisi: number; tamamlananSayisi: number }>();
    let completedBlocksCount = 0;

    for (const b of allBlocks) {
      blockSubjectById.set(b.blockId, b.dersAdi);
      const prev = subjectStats.get(b.dersAdi) ?? { blokSayisi: 0, tamamlananSayisi: 0 };
      prev.blokSayisi += 1;
      if (b.durum === 'tamamlandi') {
        completedBlocksCount += 1;
      }
      subjectStats.set(b.dersAdi, prev);
    }

    for (const sess of approvedSessions) {
      const subject = blockSubjectById.get(sess.blockId) ?? 'Diğer';
      const prev = subjectStats.get(subject) ?? { blokSayisi: 0, tamamlananSayisi: 0 };
      prev.tamamlananSayisi += 1;
      prev.blokSayisi = Math.max(prev.blokSayisi, prev.tamamlananSayisi);
      subjectStats.set(subject, prev);
    }

    const totalFocusMins = approvedSessions.reduce((acc, s) => acc + s.gerceklesenSure, 0);
    const totalWarnings = approvedSessions.reduce(
      (acc, s) => acc + s.engellenenUygulamaSayisi,
      0
    );

    const totalSessionsCount = approvedSessions.length;
    const avgCompletion =
      allBlocks.length > 0 ? Math.min(100, Math.round((completedBlocksCount / allBlocks.length) * 100)) : 0;

    return {
      toplamOgrenci: studentUsers.length,
      toplamTamamlananOturum: totalSessionsCount,
      ortalamaTamamlanmaOrani: avgCompletion,
      ortalamaHaftalikOdakDk: Math.round(totalFocusMins / studentUsers.length),
      ortalamaDikkatUyarisi: Number((totalWarnings / studentUsers.length).toFixed(1)),
      dersDagilimi: Array.from(subjectStats.entries())
        .map(([dersAdi, counts]) => ({ dersAdi, ...counts }))
        .sort((a, b) => b.tamamlananSayisi - a.tamamlananSayisi || b.blokSayisi - a.blokSayisi),
    };
  } catch (error) {
    console.error('Database error in getTeacherPilotStats:', error);
    throw new Error('Sınıf pilot istatistikleri alınamadı.', { cause: error });
  }
}

// ==========================================
// AKADEMİK ARAÇ TAKIMI & VELİ HEDEF SÖZLEŞMESİ
// ==========================================

export function normalizeAcademicToolkitPayload(raw: unknown): AcademicToolkitState {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Partial<AcademicToolkitState>;
  const rawHedef = input.hedefNet;
  const rawRest = input.restDayState;
  const normalizedRest: RestDayFreezeState | null =
    rawRest && typeof rawRest === 'object' && !Array.isArray(rawRest)
      ? {
          frozenDates: Array.isArray(rawRest.frozenDates)
            ? rawRest.frozenDates.filter((d): d is string => typeof d === 'string').slice(-16)
            : [],
          weeklyQuota:
            typeof rawRest.weeklyQuota === 'number' && Number.isFinite(rawRest.weeklyQuota)
              ? Math.max(1, Math.min(2, Math.round(rawRest.weeklyQuota)))
              : 1,
          lastActivatedDate:
            typeof rawRest.lastActivatedDate === 'string' ? rawRest.lastActivatedDate : null,
          reason: typeof rawRest.reason === 'string' ? rawRest.reason.slice(0, 120) : null,
        }
      : null;

  return {
    trialExams: Array.isArray(input.trialExams) ? input.trialExams.slice(0, 60) : [],
    mistakeCards: Array.isArray(input.mistakeCards) ? input.mistakeCards.slice(0, 120) : [],
    curriculumStatus:
      input.curriculumStatus && typeof input.curriculumStatus === 'object'
        ? input.curriculumStatus
        : {},
    examEvents: Array.isArray(input.examEvents) ? input.examEvents.slice(0, 60) : [],
    hedefNet:
      rawHedef !== undefined && rawHedef !== null && Number.isFinite(Number(rawHedef))
        ? Math.max(0, Math.min(120, Math.round(Number(rawHedef) * 100) / 100))
        : null,
    restDayState: normalizedRest,
    focusReflections: Array.isArray(input.focusReflections)
      ? input.focusReflections.slice(0, 40)
      : [],
    recurringFixedSlots: Array.isArray(input.recurringFixedSlots)
      ? input.recurringFixedSlots.slice(0, 24)
      : [],
  };
}

export async function getUserAcademicToolkit(
  userId: number
): Promise<AcademicToolkitState | null> {
  try {
    const rows = await db
      .select()
      .from(academicToolkits)
      .where(eq(academicToolkits.userId, userId))
      .limit(1);
    if (rows.length === 0) return null;
    return normalizeAcademicToolkitPayload(rows[0].payload);
  } catch (error) {
    console.error('Database error in getUserAcademicToolkit:', error);
    return null;
  }
}

export interface V2FamilyServerState {
  requireParentFocusApproval: boolean;
  autonomyLevel?: ParentAutonomyLevel;
  familyBusyWindows?: FamilyBusyWindow[];
  celebratedMilestoneIds?: string[];
  rewards?: FamilyRewardItem[];
  cheers?: ParentCheerBadge[];
  xpLedger?: Record<string, number>;
  distractions?: DistractionTelemetryEvent[];
  parentDigest?: WeeklyParentDigest | null;
  updatedAt: string;
}

export async function upsertUserAcademicToolkit(
  userId: number,
  payload: unknown
): Promise<AcademicToolkitState> {
  const normalized = normalizeAcademicToolkitPayload(payload);
  try {
    const existingRows = await db
      .select({ payload: academicToolkits.payload })
      .from(academicToolkits)
      .where(eq(academicToolkits.userId, userId))
      .limit(1);
    const existingObj =
      existingRows[0]?.payload && typeof existingRows[0].payload === 'object'
        ? (existingRows[0].payload as unknown as Record<string, unknown>)
        : null;
    const storedPayload =
      existingObj && existingObj.v2FamilyState && typeof existingObj.v2FamilyState === 'object'
        ? { ...normalized, v2FamilyState: existingObj.v2FamilyState }
        : normalized;

    await db
      .insert(academicToolkits)
      .values({
        userId,
        payload: storedPayload,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: academicToolkits.userId,
        set: {
          payload: storedPayload,
          updatedAt: new Date(),
        },
      });
    return normalized;
  } catch (error) {
    console.error('Database error in upsertUserAcademicToolkit:', error);
    throw new Error('Akademik araç verileri kaydedilemedi.', { cause: error });
  }
}

export async function getStudentV2FamilyState(
  studentUserId: number
): Promise<V2FamilyServerState> {
  try {
    const rows = await db
      .select({ payload: academicToolkits.payload })
      .from(academicToolkits)
      .where(eq(academicToolkits.userId, studentUserId))
      .limit(1);
    const rawPayload =
      rows[0]?.payload && typeof rows[0].payload === 'object'
        ? (rows[0].payload as unknown as Record<string, unknown>)
        : null;
    const rawV2 =
      rawPayload?.v2FamilyState && typeof rawPayload.v2FamilyState === 'object'
        ? (rawPayload.v2FamilyState as Partial<V2FamilyServerState>)
        : null;

    const validAutonomy = (val: unknown): ParentAutonomyLevel | undefined =>
      val === 'rehberli' || val === 'dengeli' || val === 'ozgur' ? val : undefined;

    return {
      requireParentFocusApproval:
        typeof rawV2?.requireParentFocusApproval === 'boolean'
          ? rawV2.requireParentFocusApproval
          : true,
      ...(validAutonomy(rawV2?.autonomyLevel) ? { autonomyLevel: validAutonomy(rawV2?.autonomyLevel) } : {}),
      ...(Array.isArray(rawV2?.familyBusyWindows) ? { familyBusyWindows: rawV2.familyBusyWindows } : {}),
      ...(Array.isArray(rawV2?.celebratedMilestoneIds)
        ? { celebratedMilestoneIds: rawV2.celebratedMilestoneIds }
        : {}),
      ...(Array.isArray(rawV2?.rewards) ? { rewards: rawV2.rewards } : {}),
      ...(Array.isArray(rawV2?.cheers) ? { cheers: rawV2.cheers } : {}),
      ...(rawV2?.xpLedger && typeof rawV2.xpLedger === 'object' && !Array.isArray(rawV2.xpLedger)
        ? { xpLedger: rawV2.xpLedger }
        : {}),
      ...(Array.isArray(rawV2?.distractions) ? { distractions: rawV2.distractions } : {}),
      ...(rawV2?.parentDigest !== undefined ? { parentDigest: rawV2.parentDigest } : {}),
      updatedAt:
        typeof rawV2?.updatedAt === 'string'
          ? rawV2.updatedAt
          : new Date(0).toISOString(),
    };
  } catch (error) {
    console.error('Database error in getStudentV2FamilyState:', error);
    return {
      requireParentFocusApproval: true,
      updatedAt: new Date(0).toISOString(),
    };
  }
}

export async function upsertStudentV2FamilyState(
  studentUserId: number,
  patch: Partial<V2FamilyServerState>
): Promise<V2FamilyServerState> {
  try {
    const existingRows = await db
      .select({ payload: academicToolkits.payload })
      .from(academicToolkits)
      .where(eq(academicToolkits.userId, studentUserId))
      .limit(1);
    const rawPayload =
      existingRows[0]?.payload && typeof existingRows[0].payload === 'object'
        ? (existingRows[0].payload as unknown as Record<string, unknown>)
        : {};
    const cleanAcademic = normalizeAcademicToolkitPayload(rawPayload);
    const prevV2 =
      rawPayload.v2FamilyState && typeof rawPayload.v2FamilyState === 'object'
        ? (rawPayload.v2FamilyState as Partial<V2FamilyServerState>)
        : {};

    const mergedXpLedger =
      patch.xpLedger && typeof patch.xpLedger === 'object' && !Array.isArray(patch.xpLedger)
        ? { ...(prevV2.xpLedger ?? {}), ...patch.xpLedger }
        : prevV2.xpLedger;

    const nextAutonomy: ParentAutonomyLevel | undefined =
      patch.autonomyLevel === 'rehberli' ||
      patch.autonomyLevel === 'dengeli' ||
      patch.autonomyLevel === 'ozgur'
        ? patch.autonomyLevel
        : prevV2.autonomyLevel === 'rehberli' ||
          prevV2.autonomyLevel === 'dengeli' ||
          prevV2.autonomyLevel === 'ozgur'
        ? prevV2.autonomyLevel
        : undefined;

    const nextV2: V2FamilyServerState = {
      requireParentFocusApproval:
        typeof patch.requireParentFocusApproval === 'boolean'
          ? patch.requireParentFocusApproval
          : typeof prevV2.requireParentFocusApproval === 'boolean'
          ? prevV2.requireParentFocusApproval
          : true,
      ...(nextAutonomy ? { autonomyLevel: nextAutonomy } : {}),
      ...(Array.isArray(patch.familyBusyWindows)
        ? { familyBusyWindows: patch.familyBusyWindows.slice(0, 20) }
        : Array.isArray(prevV2.familyBusyWindows)
        ? { familyBusyWindows: prevV2.familyBusyWindows }
        : {}),
      ...(Array.isArray(patch.celebratedMilestoneIds)
        ? { celebratedMilestoneIds: patch.celebratedMilestoneIds.slice(0, 24) }
        : Array.isArray(prevV2.celebratedMilestoneIds)
        ? { celebratedMilestoneIds: prevV2.celebratedMilestoneIds }
        : {}),
      ...(Array.isArray(patch.rewards)
        ? { rewards: patch.rewards.slice(0, 60) }
        : Array.isArray(prevV2.rewards)
        ? { rewards: prevV2.rewards }
        : {}),
      ...(Array.isArray(patch.cheers)
        ? { cheers: patch.cheers.slice(0, 40) }
        : Array.isArray(prevV2.cheers)
        ? { cheers: prevV2.cheers }
        : {}),
      ...(mergedXpLedger ? { xpLedger: mergedXpLedger } : {}),
      ...(Array.isArray(patch.distractions)
        ? { distractions: patch.distractions.slice(0, 100) }
        : Array.isArray(prevV2.distractions)
        ? { distractions: prevV2.distractions }
        : {}),
      ...(patch.parentDigest !== undefined
        ? { parentDigest: patch.parentDigest }
        : prevV2.parentDigest !== undefined
        ? { parentDigest: prevV2.parentDigest }
        : {}),
      updatedAt: new Date().toISOString(),
    };

    const nextPayload = {
      ...cleanAcademic,
      v2FamilyState: nextV2,
    };

    await db
      .insert(academicToolkits)
      .values({
        userId: studentUserId,
        payload: nextPayload,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: academicToolkits.userId,
        set: {
          payload: nextPayload,
          updatedAt: new Date(),
        },
      });

    return nextV2;
  } catch (error) {
    console.error('Database error in upsertStudentV2FamilyState:', error);
    throw new Error('Aile ve ödül verileri kaydedilemedi.', { cause: error });
  }
}

export async function getPrimaryStudentIdForParent(parentUserId: number): Promise<number | null> {
  const rows = await db
    .select({ ogrenciUserId: veliOgrenciBaglantilari.ogrenciUserId })
    .from(veliOgrenciBaglantilari)
    .where(
      and(
        eq(veliOgrenciBaglantilari.veliUserId, parentUserId),
        eq(veliOgrenciBaglantilari.onayDurumu, 'onaylandi')
      )
    )
    .limit(1);
  return rows[0]?.ogrenciUserId ?? null;
}

export async function isParentLinkedToStudent(
  parentUserId: number,
  studentUserId: number
): Promise<boolean> {
  const rows = await db
    .select({ baglantiId: veliOgrenciBaglantilari.baglantiId })
    .from(veliOgrenciBaglantilari)
    .where(
      and(
        eq(veliOgrenciBaglantilari.veliUserId, parentUserId),
        eq(veliOgrenciBaglantilari.ogrenciUserId, studentUserId),
        eq(veliOgrenciBaglantilari.onayDurumu, 'onaylandi')
      )
    )
    .limit(1);
  return rows.length > 0;
}

export async function getGoalContractByStudent(
  studentUserId: number
): Promise<ParentGoalContract | null> {
  try {
    const rows = await db
      .select(getGoalContractColumns())
      .from(veliHedefSozlesmeleri)
      .where(eq(veliHedefSozlesmeleri.ogrenciUserId, studentUserId))
      .limit(1);
    if (rows.length === 0) return null;
    const row = rows[0];
    const rowOdulHedefi = 'odulHedefi' in row ? (row.odulHedefi as string | null | undefined) : null;
    const rowOdulTeslimEdildi =
      'odulTeslimEdildi' in row ? Boolean(row.odulTeslimEdildi) : false;
    const rowOdulTeslimTarihi =
      'odulTeslimTarihi' in row && row.odulTeslimTarihi instanceof Date
        ? row.odulTeslimTarihi.toISOString()
        : null;
    return {
      sozlesmeId: row.sozlesmeId,
      ogrenciUserId: row.ogrenciUserId,
      haftalikOdakHedefDk: row.haftalikOdakHedefDk,
      haftalikBlokHedef: row.haftalikBlokHedef,
      ogrenciNotu: row.ogrenciNotu,
      veliNotu: row.veliNotu,
      ogrenciOnayi: row.ogrenciOnayi,
      veliOnayi: row.veliOnayi,
      odulHedefi: rowOdulHedefi ?? null,
      odulTeslimEdildi: rowOdulTeslimEdildi,
      odulTeslimTarihi: rowOdulTeslimTarihi,
      updatedAt: (row.updatedAt ?? new Date()).toISOString(),
    };
  } catch (error) {
    const pgCode =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code ?? '')
        : '';
    console.error('Database error in getGoalContractByStudent:', error);
    if (pgCode === '42P01' || pgCode === '42703') {
      return null;
    }
    throw new Error('Hedef sözleşmesi okunamadı.', { cause: error });
  }
}

export async function upsertGoalContract(params: {
  ogrenciUserId: number;
  veliUserId?: number | null;
  haftalikOdakHedefDk?: number;
  haftalikBlokHedef?: number;
  ogrenciNotu?: string;
  veliNotu?: string;
  ogrenciOnayi?: boolean;
  veliOnayi?: boolean;
  odulHedefi?: string | null;
  odulTeslimEdildi?: boolean;
}): Promise<ParentGoalContract> {
  const existing = await getGoalContractByStudent(params.ogrenciUserId);
  const nextMinutes =
    typeof params.haftalikOdakHedefDk === 'number' && Number.isFinite(params.haftalikOdakHedefDk)
      ? Math.max(60, Math.min(4200, Math.round(params.haftalikOdakHedefDk)))
      : existing?.haftalikOdakHedefDk ?? 600;
  const nextBlocks =
    typeof params.haftalikBlokHedef === 'number' && Number.isFinite(params.haftalikBlokHedef)
      ? Math.max(1, Math.min(70, Math.round(params.haftalikBlokHedef)))
      : existing?.haftalikBlokHedef ?? 10;
  const nextStudentNote =
    typeof params.ogrenciNotu === 'string'
      ? params.ogrenciNotu.trim().slice(0, 400)
      : existing?.ogrenciNotu ?? '';
  const nextParentNote =
    typeof params.veliNotu === 'string'
      ? params.veliNotu.trim().slice(0, 400)
      : existing?.veliNotu ?? '';
  const nextStudentApproved =
    typeof params.ogrenciOnayi === 'boolean'
      ? params.ogrenciOnayi
      : existing?.ogrenciOnayi ?? false;
  const nextParentApproved =
    typeof params.veliOnayi === 'boolean'
      ? params.veliOnayi
      : existing?.veliOnayi ?? false;
  const nextRewardTarget =
    params.odulHedefi !== undefined
      ? params.odulHedefi
        ? params.odulHedefi.trim().slice(0, 140)
        : null
      : existing?.odulHedefi ?? null;
  const nextDelivered =
    typeof params.odulTeslimEdildi === 'boolean'
      ? params.odulTeslimEdildi
      : existing?.odulTeslimEdildi ?? false;
  const now = new Date();
  const nextDeliveredAt =
    params.odulTeslimEdildi === true && !existing?.odulTeslimEdildi
      ? now
      : params.odulTeslimEdildi === false
      ? null
      : existing?.odulTeslimTarihi
      ? new Date(existing.odulTeslimTarihi)
      : null;

  const rewardColsPayload = schemaCapabilities.veliSozlesmeOdulCols
    ? {
        odulHedefi: nextRewardTarget,
        odulTeslimEdildi: nextDelivered,
        odulTeslimTarihi: nextDeliveredAt,
      }
    : {};

  const saved = await db
    .insert(veliHedefSozlesmeleri)
    .values({
      ogrenciUserId: params.ogrenciUserId,
      veliUserId: params.veliUserId ?? null,
      haftalikOdakHedefDk: nextMinutes,
      haftalikBlokHedef: nextBlocks,
      ogrenciNotu: nextStudentNote,
      veliNotu: nextParentNote,
      ogrenciOnayi: nextStudentApproved,
      veliOnayi: nextParentApproved,
      ...rewardColsPayload,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: veliHedefSozlesmeleri.ogrenciUserId,
      set: {
        ...(params.veliUserId !== undefined ? { veliUserId: params.veliUserId } : {}),
        haftalikOdakHedefDk: nextMinutes,
        haftalikBlokHedef: nextBlocks,
        ogrenciNotu: nextStudentNote,
        veliNotu: nextParentNote,
        ogrenciOnayi: nextStudentApproved,
        veliOnayi: nextParentApproved,
        ...rewardColsPayload,
        updatedAt: now,
      },
    })
    .returning(getGoalContractColumns());

  const row = saved[0];
  const savedOdulHedefi =
    'odulHedefi' in row ? (row.odulHedefi as string | null | undefined) : nextRewardTarget;
  const savedOdulTeslimEdildi =
    'odulTeslimEdildi' in row ? Boolean(row.odulTeslimEdildi) : nextDelivered;
  const savedOdulTeslimTarihi =
    'odulTeslimTarihi' in row && row.odulTeslimTarihi instanceof Date
      ? row.odulTeslimTarihi.toISOString()
      : null;
  return {
    sozlesmeId: row.sozlesmeId,
    ogrenciUserId: row.ogrenciUserId,
    haftalikOdakHedefDk: row.haftalikOdakHedefDk,
    haftalikBlokHedef: row.haftalikBlokHedef,
    ogrenciNotu: row.ogrenciNotu,
    veliNotu: row.veliNotu,
    ogrenciOnayi: row.ogrenciOnayi,
    veliOnayi: row.veliOnayi,
    odulHedefi: savedOdulHedefi ?? null,
    odulTeslimEdildi: savedOdulTeslimEdildi,
    odulTeslimTarihi: savedOdulTeslimTarihi,
    updatedAt: (row.updatedAt ?? now).toISOString(),
  };
}

export async function approveParentRecoveryBlock(
  parentUserId: number,
  params: {
    ogrenciUserId: number;
    dersAdi: string;
    konuNotu?: string;
    baslangicZamani: string;
    sureDk: number;
  }
) {
  const linked = await isParentLinkedToStudent(parentUserId, params.ogrenciUserId);
  if (!linked) {
    return null;
  }
  const inserted = await createSingleBlock(params.ogrenciUserId, {
    dersAdi: params.dersAdi.trim().slice(0, 80) || 'Matematik',
    konuNotu: (params.konuNotu ?? '').trim().slice(0, 300) || `${params.dersAdi} Veli Onaylı Telafi`,
    baslangicZamani: params.baslangicZamani,
    sureDk: Math.max(20, Math.min(120, Math.round(params.sureDk || 45))),
    molaDk: 10,
    durum: 'bekliyor',
    kaynak: 'ai_oneri',
  });
  return inserted;
}

// ==========================================
// ÖĞRETMEN ÖĞRENCİ DETAY, BLOK ATAMA & VELİ-ÖĞRETMEN MESAJLAŞMA
// ==========================================

export async function getTeacherStudentDetail(
  teacherUserId: number,
  ogrenciUserId: number
): Promise<TeacherStudentDetail | null> {
  const ownedGroups = await db
    .select({ grupId: sinifGruplari.grupId })
    .from(sinifGruplari)
    .where(eq(sinifGruplari.ogretmenUserId, teacherUserId));

  if (ownedGroups.length === 0) return null;
  const ownedIds = ownedGroups.map((g) => g.grupId);
  const membership = await db
    .select({ id: grupUyeleri.id })
    .from(grupUyeleri)
    .where(
      and(
        inArray(grupUyeleri.grupId, ownedIds),
        eq(grupUyeleri.ogrenciUserId, ogrenciUserId)
      )
    )
    .limit(1);

  if (membership.length === 0) return null;

  const studentRows = await db
    .select()
    .from(users)
    .where(and(eq(users.id, ogrenciUserId), eq(users.rol, 'ogrenci')))
    .limit(1);

  if (studentRows.length === 0) return null;
  const student = studentRows[0];

  const [rawBlocks, rawSessions, toolkit] = await Promise.all([
    db
      .select()
      .from(studyBlocks)
      .where(eq(studyBlocks.userId, student.id))
      .orderBy(studyBlocks.baslangicZamani),
    db
      .select(getFocusSessionColumns())
      .from(focusSessions)
      .where(eq(focusSessions.userId, student.id))
      .orderBy(desc(focusSessions.baslangicZamani)),
    getUserAcademicToolkit(student.id),
  ]);

  const toplamOdakDakika = rawSessions.reduce((sum, s) => sum + Math.max(0, s.gerceklesenSure), 0);
  const tamamlananBlokSayisi = rawBlocks.filter((b) => b.durum === 'tamamlandi').length;
  const bekleyenBlokSayisi = rawBlocks.filter((b) => b.durum === 'bekliyor').length;
  const examSummary = toolkit ? summarizeTrialExams(toolkit.trialExams) : null;
  const mistakeCards = toolkit?.mistakeCards ?? [];

  const mappedSessions: FocusSession[] = rawSessions.map((s) => ({
    sessionId: s.sessionId,
    blockId: s.blockId,
    userId: s.userId,
    hedefSureDk: s.hedefSureDk,
    gerceklesenSure: s.gerceklesenSure,
    gerceklesenSaniye: s.gerceklesenSaniye,
    molaVerilenDk: ('molaVerilenDk' in s ? (s.molaVerilenDk as number | null | undefined) : 0) ?? 0,
    engellenenUygulamaSayisi: s.engellenenUygulamaSayisi,
    kesintiNedeni: s.kesintiNedeni,
    veliOnayDurumu: (s.veliOnayDurumu as FocusSession['veliOnayDurumu']) ?? 'onaylandi',
    baslangicZamani: (s.baslangicZamani ?? new Date()).toISOString(),
    bitisZamani: (s.bitisZamani ?? new Date()).toISOString(),
  }));

  const studentXray = analyzeFocusRhythm({
    sessions: mappedSessions,
    blocks: rawBlocks.map((b) => ({
      blockId: b.blockId,
      dersAdi: b.dersAdi,
      baslangicZamani: b.baslangicZamani.toISOString(),
      sureDk: b.sureDk,
    })),
  });

  return {
    ogrenciUserId: student.id,
    adSoyad: student.adSoyad,
    sinifDuzeyi: student.sinifDuzeyi,
    hedefSinav: student.hedefSinav,
    gunlukHedefDk: student.gunlukHedefDk,
    toplamOdakDakika,
    tamamlananBlokSayisi,
    bekleyenBlokSayisi,
    haftalikBloklar: rawBlocks.slice(-20).map((b) => ({
      blockId: b.blockId,
      dersAdi: b.dersAdi,
      konuNotu: b.konuNotu,
      baslangicZamani: b.baslangicZamani.toISOString(),
      sureDk: b.sureDk,
      durum: b.durum as BlockStatus,
      kaynak: (b.kaynak as BlockSource) ?? 'kural_motoru',
    })),
    sonDenemeOzeti:
      examSummary && examSummary.latestExam
        ? {
            sinavAdi: examSummary.latestExam.sinavAdi,
            sinavTipi: examSummary.latestExam.sinavTipi,
            tarih: examSummary.latestExam.tarih,
            toplamNet: examSummary.latestTotalNet,
            zayifDers: examSummary.weakestSubject,
            hedefNet: toolkit?.hedefNet ?? null,
          }
        : null,
    yanlisKutusuOzeti: {
      toplamKart: mistakeCards.length,
      tekrariGelenKart: mistakeCards.filter((c) => isMistakeReviewDue(c)).length,
      pekistirilenKart: mistakeCards.filter((c) => c.stage >= 3).length,
      sonKartlar: mistakeCards.slice(0, 4).map((c) => ({
        id: c.id,
        dersAdi: c.dersAdi,
        konu: c.konu,
        stage: c.stage,
        nextReviewDate: c.nextReviewDate,
      })),
    },
    mufredatOzeti: computeCurriculumProgressSummary({
      sinifDuzeyi: student.sinifDuzeyi,
      hedefSinav: student.hedefSinav,
      curriculumStatus: toolkit?.curriculumStatus ?? {},
    }),
    dikkatRontgeniOzeti: studentXray.parentSummaryText,
  };
}

export async function assignTeacherStudyBlocks(
  teacherUserId: number,
  params: {
    grupId: number;
    targetStudentUserId?: number | null;
    dersAdi: string;
    konuNotu?: string;
    baslangicZamani: string;
    sureDk: number;
    molaDk?: number;
  }
): Promise<{ assignedCount: number } | null> {
  const owned = await db
    .select({ grupId: sinifGruplari.grupId })
    .from(sinifGruplari)
    .where(and(eq(sinifGruplari.grupId, params.grupId), eq(sinifGruplari.ogretmenUserId, teacherUserId)))
    .limit(1);

  if (owned.length === 0) return null;

  const members = await db
    .select({ ogrenciUserId: grupUyeleri.ogrenciUserId })
    .from(grupUyeleri)
    .where(eq(grupUyeleri.grupId, params.grupId));

  const targetIds =
    typeof params.targetStudentUserId === 'number'
      ? members
          .filter((m) => m.ogrenciUserId === params.targetStudentUserId)
          .map((m) => m.ogrenciUserId)
      : members.map((m) => m.ogrenciUserId);

  if (targetIds.length === 0) return { assignedCount: 0 };

  const startDate = new Date(params.baslangicZamani);
  const safeSure = Math.max(15, Math.min(120, Math.round(params.sureDk || 45)));
  const safeMola = Math.max(5, Math.min(30, Math.round(params.molaDk ?? 10)));
  const cleanDers = params.dersAdi.trim().slice(0, 80);
  const cleanKonu = (params.konuNotu ?? '').trim().slice(0, 300) || `${cleanDers} öğretmen ataması`;

  await db.insert(studyBlocks).values(
    targetIds.map((uid) => ({
      userId: uid,
      dersAdi: cleanDers,
      konuNotu: cleanKonu,
      baslangicZamani: startDate,
      sureDk: safeSure,
      molaDk: safeMola,
      durum: 'bekliyor',
      kaynak: 'ogretmen',
    }))
  );

  return { assignedCount: targetIds.length };
}

export async function isTeacherOfStudent(
  teacherUserId: number,
  studentUserId: number
): Promise<boolean> {
  const ownedGroups = await db
    .select({ grupId: sinifGruplari.grupId })
    .from(sinifGruplari)
    .where(eq(sinifGruplari.ogretmenUserId, teacherUserId));

  if (ownedGroups.length === 0) return false;
  const ownedIds = ownedGroups.map((g) => g.grupId);
  const membership = await db
    .select({ id: grupUyeleri.id })
    .from(grupUyeleri)
    .where(
      and(
        inArray(grupUyeleri.grupId, ownedIds),
        eq(grupUyeleri.ogrenciUserId, studentUserId)
      )
    )
    .limit(1);
  return membership.length > 0;
}

export async function listParentTeacherMessagesForUser(params: {
  userId: number;
  rol: 'veli' | 'ogretmen';
}): Promise<ParentTeacherMessage[]> {
  let allowedStudentIds: number[] = [];

  if (params.rol === 'veli') {
    const links = await db
      .select({ ogrenciUserId: veliOgrenciBaglantilari.ogrenciUserId })
      .from(veliOgrenciBaglantilari)
      .where(
        and(
          eq(veliOgrenciBaglantilari.veliUserId, params.userId),
          eq(veliOgrenciBaglantilari.onayDurumu, 'onaylandi')
        )
      );
    allowedStudentIds = links.map((l) => l.ogrenciUserId);
  } else {
    const groups = await db
      .select({ grupId: sinifGruplari.grupId })
      .from(sinifGruplari)
      .where(eq(sinifGruplari.ogretmenUserId, params.userId));
    if (groups.length > 0) {
      const members = await db
        .select({ ogrenciUserId: grupUyeleri.ogrenciUserId })
        .from(grupUyeleri)
        .where(inArray(grupUyeleri.grupId, groups.map((g) => g.grupId)));
      allowedStudentIds = Array.from(new Set(members.map((m) => m.ogrenciUserId)));
    }
  }

  const whereClause =
    allowedStudentIds.length > 0
      ? or(
          eq(veliOgretmenMesajlari.gonderenUserId, params.userId),
          inArray(veliOgretmenMesajlari.ogrenciUserId, allowedStudentIds)
        )
      : eq(veliOgretmenMesajlari.gonderenUserId, params.userId);

  const scopedMessages = await db
    .select()
    .from(veliOgretmenMesajlari)
    .where(whereClause)
    .orderBy(desc(veliOgretmenMesajlari.createdAt))
    .limit(80);

  return scopedMessages.map((m) => ({
    mesajId: m.mesajId,
    gonderenRol: m.gonderenRol as 'veli' | 'ogretmen',
    gonderenAdSoyad: m.gonderenAdSoyad,
    ogrenciUserId: m.ogrenciUserId ?? null,
    ogrenciAdSoyad: m.ogrenciAdSoyad ?? null,
    baslik: m.baslik ?? null,
    icerik: m.icerik,
    createdAt: (m.createdAt ?? new Date()).toISOString(),
  }));
}

export async function createParentTeacherMessage(params: {
  gonderenUserId: number;
  gonderenRol: 'veli' | 'ogretmen';
  gonderenAdSoyad: string;
  ogrenciUserId?: number | null;
  ogrenciAdSoyad?: string | null;
  baslik?: string | null;
  icerik: string;
}): Promise<ParentTeacherMessage> {
  let resolvedStudentName = params.ogrenciAdSoyad?.trim() || null;
  if (typeof params.ogrenciUserId === 'number' && !resolvedStudentName) {
    const rows = await db
      .select({ adSoyad: users.adSoyad })
      .from(users)
      .where(eq(users.id, params.ogrenciUserId))
      .limit(1);
    resolvedStudentName = rows[0]?.adSoyad ?? null;
  }

  const inserted = await db
    .insert(veliOgretmenMesajlari)
    .values({
      gonderenUserId: params.gonderenUserId,
      gonderenRol: params.gonderenRol,
      gonderenAdSoyad: params.gonderenAdSoyad.trim().slice(0, 120),
      ogrenciUserId: params.ogrenciUserId ?? null,
      ogrenciAdSoyad: resolvedStudentName,
      baslik: params.baslik ? params.baslik.trim().slice(0, 120) : null,
      icerik: params.icerik.trim().slice(0, 1000),
    })
    .returning();

  const row = inserted[0];
  return {
    mesajId: row.mesajId,
    gonderenRol: row.gonderenRol as 'veli' | 'ogretmen',
    gonderenAdSoyad: row.gonderenAdSoyad,
    ogrenciUserId: row.ogrenciUserId ?? null,
    ogrenciAdSoyad: row.ogrenciAdSoyad ?? null,
    baslik: row.baslik ?? null,
    icerik: row.icerik,
    createdAt: (row.createdAt ?? new Date()).toISOString(),
  };
}


