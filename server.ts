// server.ts
// TimeCoach AI Express + WebSocket sunucusu: Rol bazlı rotalar, çoklu AI sağlayıcı (Gemini, Groq, NVIDIA, EVREN),
// bağlantı testi, dinamik NVIDIA model listesi, veli odak onayı, 25 hazır mesaj, çok modlu odak koçu,
// sosyal odak odaları ve sınıf/dershane grupları.

import 'dotenv/config';
import http from 'node:http';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { enforceRole, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { deleteUserByUid, getOrCreateUser, updateUserProfile } from './src/db/users.ts';
import {
  activateUserApiConnection,
  applyGuideMutations,
  createCoachLog,
  createParentInviteCode,
  createSingleBlock,
  deleteParentLinkForStudent,
  deleteStudyBlock,
  deleteUserApiConnection,
  getActiveDecryptedApiConnection,
  getLinkedStudentsForParent,
  getStudentParentLinks,
  getTeacherPilotStats,
  getUserWorkspaceData,
  listUserApiConnections,
  recordFocusSession,
  redeemParentInviteCode,
  replacePendingRuleBlocks,
  saveUserApiConnection,
  updateApiConnectionModel,
  updateCoachLogFeedback,
  updateStudyBlock,
} from './src/db/studyRepository.ts';
import {
  createClassAssignment,
  createClassGroup,
  createFocusApprovalRequest,
  createFocusRoom,
  ensureAndListPresetMessages,
  getFocusRoomDetail,
  getLinkedParentIdsForStudent,
  gradeAssignmentSubmission,
  joinClassGroupByCode,
  joinFocusRoomByCode,
  listClassGroupsForUser,
  listMyFocusRooms,
  listPendingFocusApprovalsForParent,
  listPendingFocusApprovalsForStudent,
  moderateRoomMember,
  postRoomMessage,
  reportRoomMember,
  resolveFocusApprovalRequest,
  submitAssignmentAnswer,
} from './src/db/communityRepository.ts';
import {
  buildCoachRecoveryBlock,
  generateWeeklySchedule,
} from './src/utils/planner.ts';
import { analyzeLast7Days, buildCoachPrompt } from './src/utils/coach.ts';
import { applyScheduleOperations, buildGuidePrompt } from './src/utils/guide.ts';
import {
  addGroupAnnouncement,
  getRoomTimerState,
  listGroupAnnouncements,
  mutateRoomTimerState,
  removeGroupAnnouncement,
} from './src/lib/roomAndClassStore.ts';
import {
  checkAndIncrementDailyLimit,
  fetchNvidiaModels,
  generateWithUserProvider,
  parseGuideJsonResponse,
  testProviderConnection,
} from './src/lib/aiProviders.ts';
import { attachWebSocketHub, disconnectUserSockets, emitToUsers } from './src/lib/wsHub.ts';
import { createLiveCoachWebSocketServer } from './src/lib/liveCoachBridge.ts';
import { getSupabaseAdmin } from './src/lib/supabase-admin.ts';
import { buildKvkkExportPayload, sanitizePublicErrorMessage } from './src/utils/security.ts';
import { DEFAULT_AVAILABILITY } from './src/utils/demoSeed.ts';
import type {
  AiProviderName,
  CoachFeedback,
  FocusSession,
  FocusSoundType,
  StudyBlock,
  UserRole,
  WeeklyAnalysis,
} from './src/types/timecoach.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VALID_PROVIDERS: AiProviderName[] = ['nvidia', 'gemini', 'groq', 'evren'];
const VALID_SOUNDS: FocusSoundType[] = ['sessiz', 'yagmur', 'kafe', 'sinav_ortami'];
const SAFE_MEDIA_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

function isSafeAttachmentDataUrl(dataUrl: unknown): dataUrl is string {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) return false;
  if (dataUrl.length > 3_500_000) return false; // ~2.5 MB dosya sınırı
  const match = /^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,[A-Za-z0-9+/=]+$/.exec(
    dataUrl
  );
  return Boolean(match);
}

function serializeBlock(row: {
  blockId: number;
  userId: number;
  dersAdi: string;
  konuNotu: string | null;
  baslangicZamani: Date;
  sureDk: number;
  molaDk: number;
  durum: string;
  kaynak: string;
}): StudyBlock {
  return {
    blockId: row.blockId,
    userId: row.userId,
    dersAdi: row.dersAdi,
    konuNotu: row.konuNotu,
    baslangicZamani: row.baslangicZamani.toISOString(),
    sureDk: row.sureDk,
    molaDk: row.molaDk,
    durum: row.durum as StudyBlock['durum'],
    kaynak: row.kaynak as StudyBlock['kaynak'],
  };
}

function serializeSession(row: {
  sessionId: number;
  blockId: number;
  userId: number;
  hedefSureDk: number;
  gerceklesenSure: number;
  gerceklesenSaniye: number;
  engellenenUygulamaSayisi: number;
  kesintiNedeni: string | null;
  veliOnayDurumu?: string;
  baslangicZamani: Date | null;
  bitisZamani: Date | null;
}): FocusSession {
  return {
    sessionId: row.sessionId,
    blockId: row.blockId,
    userId: row.userId,
    hedefSureDk: row.hedefSureDk,
    gerceklesenSure: row.gerceklesenSure,
    gerceklesenSaniye: row.gerceklesenSaniye,
    engellenenUygulamaSayisi: row.engellenenUygulamaSayisi,
    kesintiNedeni: row.kesintiNedeni,
    veliOnayDurumu: (row.veliOnayDurumu as FocusSession['veliOnayDurumu']) ?? 'onaylandi',
    baslangicZamani: (row.baslangicZamani ?? new Date()).toISOString(),
    bitisZamani: (row.bitisZamani ?? new Date()).toISOString(),
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '6mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'TimeCoach AI' });
  });

  app.get('/api/live-coach/status', (_req, res) => {
    const rawKey = process.env.GEMINI_API_KEY?.trim();
    const serverGeminiConfigured = Boolean(rawKey && rawKey !== 'MY_GEMINI_API_KEY' && rawKey.length >= 10);
    res.json({ serverGeminiConfigured, model: 'gemini-2.5-flash-native-audio-preview-12-2025' });
  });

  // C2: 25 hazır mesaj (API anahtarı olmadan erişilebilir)
  app.get('/api/presets', async (_req, res) => {
    try {
      const presets = await ensureAndListPresetMessages();
      res.json({ presets });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Hazır mesajlar alınamadı.';
      res.status(500).json({ error: msg });
    }
  });

  // 1. Kullanıcı oturumu senkronizasyonu
  const handleSyncProfile = async (req: AuthRequest, res: express.Response) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? 'ogrenci@timecoach.app';
      const tokenName = typeof req.user!.name === 'string' ? req.user!.name : undefined;
      const body = (req.body ?? {}) as {
        adSoyad?: string;
        rol?: UserRole;
        sinifDuzeyi?: string;
        telefon?: string;
      };

      const user = await getOrCreateUser(uid, email, {
        adSoyad: body.adSoyad ?? tokenName,
        rol: body.rol,
        sinifDuzeyi: body.sinifDuzeyi,
        telefon: body.telefon,
      });

      const [workspace, linkedParentIds, pendingApprovals] = await Promise.all([
        getUserWorkspaceData(user.id),
        user.rol === 'ogrenci' ? getLinkedParentIdsForStudent(user.id) : Promise.resolve([]),
        user.rol === 'ogrenci' ? listPendingFocusApprovalsForStudent(user.id) : Promise.resolve([]),
      ]);

      const blocks = workspace.blocks.map(serializeBlock);
      const sessions = workspace.sessions.map(serializeSession);
      const coachLogs = workspace.coachLogs.map((l) => ({
        logId: l.logId,
        userId: l.userId,
        tetikleyiciDurum: l.tetikleyiciDurum,
        uretilenMesaj: l.uretilenMesaj,
        onerilenSureDk: l.onerilenSureDk,
        onerilenDers: l.onerilenDers,
        kullaniciTepkisi: l.kullaniciTepkisi,
        olusturulmaZamani: (l.olusturulmaZamani ?? new Date()).toISOString(),
      }));

      const analysis = analyzeLast7Days(blocks, sessions);

      res.json({
        profile: {
          ...user,
          kvkkOnayTarihi: req.user?.kvkkAcceptedAt ?? null,
        },
        blocks,
        sessions,
        coachLogs,
        apiConnections: workspace.apiConnections,
        analysis,
        hasLinkedParent: linkedParentIds.length > 0,
        pendingFocusApprovals: pendingApprovals,
      });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Kullanıcı çalışma verileri alınamadı.'),
      });
    }
  };

  app.get('/api/me', requireAuth, handleSyncProfile);
  app.post('/api/me/sync', requireAuth, handleSyncProfile);

  // 2. Profil, sınıf seviyesi (1-12 + Mezun) ve odak sesi tercihi güncelle
  app.put('/api/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? 'ogrenci@timecoach.app';
      await getOrCreateUser(uid, email);

      const {
        adSoyad,
        telefon,
        sinifDuzeyi,
        hedefSinav,
        gunlukHedefDk,
        oturumSuresiDk,
        molaSuresiDk,
        odakSesiTercihi,
        haftalikMusaitlik,
      } = req.body ?? {};

      const validSound =
        typeof odakSesiTercihi === 'string' && VALID_SOUNDS.includes(odakSesiTercihi as FocusSoundType)
          ? odakSesiTercihi
          : undefined;
      const cleanName =
        typeof adSoyad === 'string' && adSoyad.trim().length > 0 ? adSoyad.trim().slice(0, 80) : undefined;
      const validDailyGoal =
        typeof gunlukHedefDk === 'number' && Number.isFinite(gunlukHedefDk)
          ? Math.max(30, Math.min(480, Math.round(gunlukHedefDk)))
          : undefined;
      const validSessionLen =
        typeof oturumSuresiDk === 'number' && Number.isFinite(oturumSuresiDk)
          ? Math.max(15, Math.min(90, Math.round(oturumSuresiDk)))
          : undefined;
      const validBreakLen =
        typeof molaSuresiDk === 'number' && Number.isFinite(molaSuresiDk)
          ? Math.max(5, Math.min(30, Math.round(molaSuresiDk)))
          : undefined;

      const updated = await updateUserProfile(uid, {
        adSoyad: cleanName,
        telefon: typeof telefon === 'string' ? telefon.trim().slice(0, 30) : undefined,
        sinifDuzeyi: typeof sinifDuzeyi === 'string' && sinifDuzeyi.trim() ? sinifDuzeyi.trim().slice(0, 30) : undefined,
        hedefSinav: typeof hedefSinav === 'string' && hedefSinav.trim() ? hedefSinav.trim().slice(0, 50) : undefined,
        gunlukHedefDk: validDailyGoal,
        oturumSuresiDk: validSessionLen,
        molaSuresiDk: validBreakLen,
        odakSesiTercihi: validSound,
        haftalikMusaitlik,
      });

      if (!updated) {
        res.status(404).json({ error: 'Kullanıcı bulunamadı.' });
        return;
      }

      res.json({
        profile: {
          ...updated,
          kvkkOnayTarihi: req.user?.kvkkAcceptedAt ?? null,
        },
      });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Profil güncellenemedi.'),
      });
    }
  });

  // KVKK Madde 11: Kullanıcının tüm verilerini güvenli JSON olarak dışa aktarma (ham API anahtarı asla içermez)
  app.get('/api/me/export', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? 'ogrenci@timecoach.app';
      const user = await getOrCreateUser(uid, email);
      const [workspace, parentLinks] = await Promise.all([
        getUserWorkspaceData(user.id),
        user.rol === 'ogrenci'
          ? getStudentParentLinks(user.id)
          : Promise.resolve({ approvedParents: [] }),
      ]);

      const exportPayload = buildKvkkExportPayload({
        profile: {
          ...(user as unknown as import('./src/types/timecoach.ts').UserProfile),
          kvkkOnayTarihi: req.user?.kvkkAcceptedAt ?? null,
          haftalikMusaitlik: user.haftalikMusaitlik ?? DEFAULT_AVAILABILITY,
        },
        blocks: workspace.blocks.map(serializeBlock),
        sessions: workspace.sessions.map(serializeSession),
        coachLogs: workspace.coachLogs.map((l) => ({
          logId: l.logId,
          userId: l.userId,
          tetikleyiciDurum: l.tetikleyiciDurum as import('./src/types/timecoach.ts').CoachTrigger,
          uretilenMesaj: l.uretilenMesaj,
          onerilenSureDk: l.onerilenSureDk,
          onerilenDers: l.onerilenDers,
          kullaniciTepkisi: (l.kullaniciTepkisi as CoachFeedback | null) ?? null,
          olusturulmaZamani: (l.olusturulmaZamani ?? new Date()).toISOString(),
        })),
        apiConnections: workspace.apiConnections,
        approvedParents:
          user.rol === 'ogrenci' ? parentLinks.approvedParents : undefined,
      });

      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="timecoach-kvkk-verilerim.json"'
      );
      res.json(exportPayload);
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'KVKK veri dışa aktarımı başarısız oldu.'),
      });
    }
  });

  // KVKK Madde 11: Kullanıcının hesabını ve tüm ilişkili verilerini kalıcı olarak silme
  app.delete('/api/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const result = await deleteUserByUid(uid);
      if (result.userId) {
        disconnectUserSockets(result.userId);
      }

      if (process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
        try {
          const admin = getSupabaseAdmin();
          if (admin) {
            await admin.auth.admin.deleteUser(uid);
          }
        } catch {
          // Auth kaydı silinemese bile veritabanı kademeli silme tamamlandı
        }
      }

      res.json({ deleted: true });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Hesap ve veriler silinemedi.'),
      });
    }
  });

  // 3. Yerel Kural Motoru ile haftalık program üret
  app.post('/api/planner/generate', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? 'ogrenci@timecoach.app';
      const user = await getOrCreateUser(uid, email);
      if (!enforceRole(user.rol, ['ogrenci'], res)) return;

      const availability =
        req.body?.haftalikMusaitlik ?? user.haftalikMusaitlik ?? DEFAULT_AVAILABILITY;
      const rawDaily = Number(req.body?.gunlukHedefDk ?? user.gunlukHedefDk ?? 150);
      const rawSession = Number(req.body?.oturumSuresiDk ?? user.oturumSuresiDk ?? 50);
      const rawBreak = Number(req.body?.molaSuresiDk ?? user.molaSuresiDk ?? 10);
      const gunlukHedefDk = Number.isFinite(rawDaily)
        ? Math.max(30, Math.min(480, Math.round(rawDaily)))
        : 150;
      const oturumSuresiDk = Number.isFinite(rawSession)
        ? Math.max(15, Math.min(90, Math.round(rawSession)))
        : 50;
      const molaSuresiDk = Number.isFinite(rawBreak)
        ? Math.max(5, Math.min(30, Math.round(rawBreak)))
        : 10;

      await updateUserProfile(uid, {
        gunlukHedefDk,
        oturumSuresiDk,
        molaSuresiDk,
        haftalikMusaitlik: availability,
      });

      const drafts = generateWeeklySchedule({
        availability,
        gunlukHedefDk,
        oturumSuresiDk,
        molaSuresiDk,
        includePastDays: false,
      });

      await replacePendingRuleBlocks(user.id, drafts);
      const workspace = await getUserWorkspaceData(user.id);

      res.json({
        blocks: workspace.blocks.map(serializeBlock),
        generatedCount: drafts.length,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Program üretilemedi';
      res.status(500).json({ error: msg });
    }
  });

  // 4-6. Çalışma bloğu CRUD (yalnızca öğrenci)
  app.post('/api/blocks', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogrenci@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci'], res)) return;
      const { dersAdi, konuNotu, baslangicZamani, sureDk, molaDk, kaynak } = req.body ?? {};
      if (!dersAdi || typeof dersAdi !== 'string') {
        res.status(400).json({ error: 'Ders adı zorunludur.' });
        return;
      }
      const created = await createSingleBlock(user.id, {
        dersAdi: dersAdi.trim(),
        konuNotu: typeof konuNotu === 'string' ? konuNotu.trim() : 'Çalışma oturumu',
        baslangicZamani:
          typeof baslangicZamani === 'string' ? baslangicZamani : new Date().toISOString(),
        sureDk: Math.max(10, Math.min(180, Number(sureDk || 25))),
        molaDk: Math.max(5, Math.min(30, Number(molaDk || 5))),
        durum: 'bekliyor',
        kaynak: kaynak === 'ai_oneri' ? 'ai_oneri' : 'manuel',
      });
      res.status(201).json({ block: serializeBlock(created) });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Blok eklenemedi';
      res.status(500).json({ error: msg });
    }
  });

  app.patch('/api/blocks/:blockId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogrenci@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci'], res)) return;
      const blockId = Number(req.params.blockId);
      if (!Number.isInteger(blockId)) {
        res.status(400).json({ error: 'Geçersiz blok kimliği.' });
        return;
      }
      const { durum, dersAdi, sureDk, konuNotu, baslangicZamani } = req.body ?? {};
      const validStatuses = new Set(['bekliyor', 'tamamlandi', 'atlandi']);
      if (durum !== undefined && (typeof durum !== 'string' || !validStatuses.has(durum))) {
        res.status(400).json({ error: 'Geçersiz çalışma bloğu durumu.' });
        return;
      }
      if (dersAdi !== undefined && (typeof dersAdi !== 'string' || !dersAdi.trim())) {
        res.status(400).json({ error: 'Ders adı boş olamaz.' });
        return;
      }
      if (sureDk !== undefined && (typeof sureDk !== 'number' || !Number.isFinite(sureDk))) {
        res.status(400).json({ error: 'Geçerli bir çalışma süresi (dk) giriniz.' });
        return;
      }
      let parsedStartDate: Date | undefined;
      if (baslangicZamani !== undefined) {
        if (typeof baslangicZamani !== 'string' || Number.isNaN(Date.parse(baslangicZamani))) {
          res.status(400).json({ error: 'Geçerli bir başlangıç zamanı giriniz.' });
          return;
        }
        parsedStartDate = new Date(baslangicZamani);
      }

      const updated = await updateStudyBlock(user.id, blockId, {
        ...(durum ? { durum: durum as StudyBlock['durum'] } : {}),
        ...(typeof dersAdi === 'string' ? { dersAdi: dersAdi.trim().slice(0, 80) } : {}),
        ...(typeof sureDk === 'number'
          ? { sureDk: Math.max(15, Math.min(120, Math.round(sureDk))) }
          : {}),
        ...(typeof konuNotu === 'string' ? { konuNotu: konuNotu.trim().slice(0, 300) } : {}),
        ...(parsedStartDate ? { baslangicZamani: parsedStartDate } : {}),
      });
      if (!updated) {
        res.status(404).json({ error: 'Çalışma bloğu bulunamadı.' });
        return;
      }
      res.json({ block: serializeBlock(updated) });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Blok güncellenemedi';
      res.status(500).json({ error: msg });
    }
  });

  app.delete('/api/blocks/:blockId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogrenci@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci'], res)) return;
      const blockId = Number(req.params.blockId);
      if (!Number.isInteger(blockId)) {
        res.status(400).json({ error: 'Geçersiz blok kimliği.' });
        return;
      }
      const deleted = await deleteStudyBlock(user.id, blockId);
      if (!deleted) {
        res.status(404).json({ error: 'Silinecek blok bulunamadı.' });
        return;
      }
      res.json({ deletedId: blockId });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Blok silinemedi';
      res.status(500).json({ error: msg });
    }
  });

  // 7. Odak oturumu kaydetme & A3 Veli Onayı İsteği (yalnızca öğrenci)
  app.post('/api/sessions', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogrenci@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci'], res)) return;
      const {
        blockId,
        hedefSureDk,
        gerceklesenSure,
        gerceklesenSaniye,
        engellenenUygulamaSayisi,
        kesintiNedeni,
        completed,
      } = req.body ?? {};

      if (!Number.isInteger(Number(blockId))) {
        res.status(400).json({ error: 'Geçerli bir blockId gereklidir.' });
        return;
      }

      const linkedParents = await getLinkedParentIdsForStudent(user.id);
      if (linkedParents.length > 0 && !completed) {
        // Veli bağlıyken erken kapatma doğrudan veli onayına düşer
        const request = await createFocusApprovalRequest({
          ogrenciUserId: user.id,
          blockId: Number(blockId),
          hedefSureDk: Math.max(1, Number(hedefSureDk || 50)),
          gerceklesenSure: Math.max(0, Number(gerceklesenSure || 0)),
          gerceklesenSaniye: Math.max(0, Number(gerceklesenSaniye || 0)),
          engellenenUygulamaSayisi: Math.max(0, Number(engellenenUygulamaSayisi || 0)),
          kesintiNedeni: typeof kesintiNedeni === 'string' ? kesintiNedeni : null,
          markCompleted: false,
        });
        if (!request) {
          res.status(404).json({ error: 'İlişkili çalışma bloğu bulunamadı.' });
          return;
        }
        emitToUsers(linkedParents, {
          type: 'focus:approval-requested',
          payload: { ...request, ogrenciAdSoyad: user.adSoyad },
        });
        res.status(202).json({
          requiresParentApproval: true,
          approvalRequest: request,
        });
        return;
      }

      const result = await recordFocusSession({
        userId: user.id,
        blockId: Number(blockId),
        hedefSureDk: Math.max(1, Number(hedefSureDk || 50)),
        gerceklesenSure: Math.max(0, Number(gerceklesenSure || 0)),
        gerceklesenSaniye: Math.max(0, Number(gerceklesenSaniye || 0)),
        engellenenUygulamaSayisi: Math.max(0, Number(engellenenUygulamaSayisi || 0)),
        kesintiNedeni: typeof kesintiNedeni === 'string' ? kesintiNedeni : null,
        veliOnayDurumu: linkedParents.length > 0 ? 'onaylandi' : 'onay_gerekmiyor',
        markCompleted: Boolean(completed),
      });

      if (!result) {
        res.status(404).json({ error: 'İlişkili çalışma bloğu bulunamadı.' });
        return;
      }

      res.status(201).json({
        session: serializeSession(result.session),
        block: serializeBlock(result.block),
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Odak oturumu kaydedilemedi';
      res.status(500).json({ error: msg });
    }
  });

  // A3: Öğrenci açıkça "Oturumu Kapat" dediğinde veliye onay isteği gönder
  app.post('/api/focus/approval-request', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogrenci@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci'], res)) return;
      const {
        blockId,
        hedefSureDk,
        gerceklesenSure,
        gerceklesenSaniye,
        engellenenUygulamaSayisi,
        kesintiNedeni,
        completed,
      } = req.body ?? {};

      if (!Number.isInteger(Number(blockId))) {
        res.status(400).json({ error: 'Geçerli bir blockId gereklidir.' });
        return;
      }

      const linkedParents = await getLinkedParentIdsForStudent(user.id);
      if (linkedParents.length === 0) {
        res.status(400).json({
          code: 'NO_LINKED_PARENT',
          error: 'Veli onayı için önce Profilim sayfasından bir veli hesabı bağlanmalıdır.',
        });
        return;
      }

      const request = await createFocusApprovalRequest({
        ogrenciUserId: user.id,
        blockId: Number(blockId),
        hedefSureDk: Math.max(1, Number(hedefSureDk || 50)),
        gerceklesenSure: Math.max(0, Number(gerceklesenSure || 0)),
        gerceklesenSaniye: Math.max(0, Number(gerceklesenSaniye || 0)),
        engellenenUygulamaSayisi: Math.max(0, Number(engellenenUygulamaSayisi || 0)),
        kesintiNedeni: typeof kesintiNedeni === 'string' ? kesintiNedeni : null,
        markCompleted: Boolean(completed),
      });

      if (!request) {
        res.status(404).json({ error: 'İlişkili çalışma bloğu bulunamadı.' });
        return;
      }

      emitToUsers(linkedParents, {
        type: 'focus:approval-requested',
        payload: { ...request, ogrenciAdSoyad: user.adSoyad },
      });

      res.status(201).json({ approvalRequest: request });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Onay isteği gönderilemedi.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/focus/approval-requests', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogrenci@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci'], res)) return;
      const requests = await listPendingFocusApprovalsForStudent(user.id);
      res.json({ requests });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Onay istekleri okunamadı.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/parent/focus-approvals', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'veli@timecoach.app');
      if (user.rol !== 'veli') {
        res.status(403).json({ error: 'Bu işlem yalnızca veli hesapları içindir.' });
        return;
      }
      const requests = await listPendingFocusApprovalsForParent(user.id);
      res.json({ requests });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Onay istekleri alınamadı.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/parent/focus-approvals/:istekId/resolve', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'veli@timecoach.app');
      if (user.rol !== 'veli') {
        res.status(403).json({ error: 'Bu işlem yalnızca veli hesapları içindir.' });
        return;
      }
      const istekId = Number(req.params.istekId);
      const decision = req.body?.decision === 'onaylandi' ? 'onaylandi' : req.body?.decision === 'reddedildi' ? 'reddedildi' : null;
      if (!Number.isInteger(istekId) || !decision) {
        res.status(400).json({ error: 'Geçerli istek kimliği ve karar (onaylandi/reddedildi) gereklidir.' });
        return;
      }

      const outcome = await resolveFocusApprovalRequest({
        parentUserId: user.id,
        istekId,
        decision,
        veliNotu: typeof req.body?.veliNotu === 'string' ? req.body.veliNotu : undefined,
      });

      if (!outcome) {
        res.status(404).json({ error: 'Onay isteği bulunamadı.' });
        return;
      }
      if (outcome.alreadyResolved) {
        res.status(409).json({ error: 'Bu onay isteği zaten yanıtlanmış.' });
        return;
      }

      emitToUsers([outcome.request.ogrenciUserId], {
        type: 'focus:approval-resolved',
        payload: {
          istekId: outcome.request.istekId,
          decision,
          veliNotu: outcome.request.veliNotu,
          session: outcome.recorded ? serializeSession(outcome.recorded.session) : null,
          block: outcome.recorded ? serializeBlock(outcome.recorded.block) : null,
        },
      });

      const requests = await listPendingFocusApprovalsForParent(user.id);
      const students = await getLinkedStudentsForParent(user.id);
      res.json({ requests, students, decision });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Onay isteği yanıtlanamadı.';
      res.status(500).json({ error: msg });
    }
  });

  // ==========================================
  // B1–B5: ÇOKLU AI SAĞLAYICI, TEST, NVIDIA MODELLERİ, EVREN
  // ==========================================

  app.get('/api/ai-connections', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogrenci@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci'], res)) return;
      const connections = await listUserApiConnections(user.id);
      res.json({ connections });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Sağlayıcılar alınamadı.'),
      });
    }
  });

  // B1: Minimum token'lık bağlantı testi (hem oturumlu hem demo için güvenli, anahtar saklanmaz)
  app.post('/api/ai-connections/test', async (req, res) => {
    try {
      const saglayici = req.body?.saglayici as AiProviderName | undefined;
      const apiKey = req.body?.apiKey as string | undefined;
      const model = typeof req.body?.model === 'string' ? req.body.model : null;

      if (!saglayici || !VALID_PROVIDERS.includes(saglayici)) {
        res.status(400).json({ ok: false, message: 'Geçersiz sağlayıcı seçimi.' });
        return;
      }
      if (!apiKey || apiKey.trim().length < 6) {
        res.status(400).json({ ok: false, message: 'Bağlantı başarısız, anahtarı kontrol edin ❌' });
        return;
      }

      const result = await testProviderConnection({ provider: saglayici, apiKey, model });
      res.json(result);
    } catch (error) {
      res.status(500).json({
        ok: false,
        message: 'Bağlantı başarısız, anahtarı kontrol edin ❌',
        detail: sanitizePublicErrorMessage(error, 'Test sırasında bağlantı kurulamadı.'),
      });
    }
  });

  // B3: NVIDIA Build dinamik model listesi (API'den çeker, düşerse yönetilebilir listeye döner)
  app.post('/api/ai-providers/nvidia/models', async (req, res) => {
    try {
      const apiKey = typeof req.body?.apiKey === 'string' ? req.body.apiKey : null;
      const result = await fetchNvidiaModels(apiKey);
      res.json(result);
    } catch {
      const result = await fetchNvidiaModels(null);
      res.json(result);
    }
  });

  app.post('/api/ai-connections', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogrenci@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci'], res)) return;
      const saglayici = req.body?.saglayici as AiProviderName | undefined;
      const apiKey = req.body?.apiKey;
      const seciliModel = typeof req.body?.seciliModel === 'string' ? req.body.seciliModel : null;

      if (!saglayici || !VALID_PROVIDERS.includes(saglayici)) {
        res.status(400).json({ error: 'Geçerli bir AI sağlayıcı seçin (nvidia, gemini, groq veya evren).' });
        return;
      }
      if (typeof apiKey !== 'string' || apiKey.trim().length < 8) {
        res.status(400).json({ error: 'Geçerli bir API anahtarı girin.' });
        return;
      }

      await saveUserApiConnection({
        userId: user.id,
        saglayici,
        rawApiKey: apiKey,
        seciliModel,
      });

      const connections = await listUserApiConnections(user.id);
      res.status(201).json({ connections });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'API anahtarı kaydedilemedi.'),
      });
    }
  });

  app.patch('/api/ai-connections/:baglantiId/model', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogrenci@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci'], res)) return;
      const baglantiId = Number(req.params.baglantiId);
      const seciliModel = req.body?.seciliModel;
      if (!Number.isInteger(baglantiId) || typeof seciliModel !== 'string' || !seciliModel.trim()) {
        res.status(400).json({ error: 'Geçerli bağlantı kimliği ve model adı gereklidir.' });
        return;
      }
      const updated = await updateApiConnectionModel(user.id, baglantiId, seciliModel);
      if (!updated) {
        res.status(404).json({ error: 'Bağlantı bulunamadı.' });
        return;
      }
      const connections = await listUserApiConnections(user.id);
      res.json({ connections });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Model güncellenemedi.'),
      });
    }
  });

  app.patch('/api/ai-connections/:baglantiId/activate', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogrenci@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci'], res)) return;
      const baglantiId = Number(req.params.baglantiId);
      if (!Number.isInteger(baglantiId)) {
        res.status(400).json({ error: 'Geçersiz bağlantı kimliği.' });
        return;
      }
      const updated = await activateUserApiConnection(user.id, baglantiId);
      if (!updated) {
        res.status(404).json({ error: 'Bağlantı bulunamadı.' });
        return;
      }
      const connections = await listUserApiConnections(user.id);
      res.json({ connections });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Sağlayıcı değiştirilemedi.'),
      });
    }
  });

  app.delete('/api/ai-connections/:baglantiId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogrenci@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci'], res)) return;
      const baglantiId = Number(req.params.baglantiId);
      if (!Number.isInteger(baglantiId)) {
        res.status(400).json({ error: 'Geçersiz bağlantı kimliği.' });
        return;
      }
      const deleted = await deleteUserApiConnection(user.id, baglantiId);
      if (!deleted) {
        res.status(404).json({ error: 'Bağlantı bulunamadı.' });
        return;
      }
      const connections = await listUserApiConnections(user.id);
      res.json({ connections });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Bağlantı silinemedi.';
      res.status(500).json({ error: msg });
    }
  });

  // ==========================================
  // C1 & C3: BİRLEŞİK AI KOÇ SOHBETİ & ODAK MODU SORU SORMA (GÖRSEL/PDF GEÇİCİ İŞLENİR)
  // ==========================================

  app.post('/api/coach/generate', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogrenci@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci'], res)) return;
      const activeProvider = await getActiveDecryptedApiConnection(user.id);

      if (!activeProvider) {
        res.status(400).json({
          code: 'NO_AI_PROVIDER',
          error: 'AI koçluk için ayarlardan bir sağlayıcı bağlaman gerekiyor.',
        });
        return;
      }

      const rate = checkAndIncrementDailyLimit(`user:${user.id}`);
      if (!rate.allowed) {
        res.status(429).json({
          error: 'Günlük AI kullanım limitine ulaşıldı. Yarın tekrar deneyebilirsin.',
        });
        return;
      }

      const workspace = await getUserWorkspaceData(user.id);
      const blocks = workspace.blocks.map(serializeBlock);
      const sessions = workspace.sessions.map(serializeSession);
      const analysis = analyzeLast7Days(blocks, sessions);
      const mode = req.body?.mode === 'optimize' ? 'optimize' : 'coaching';

      const prompt = buildCoachPrompt({ analysis, user, mode });
      const message = await generateWithUserProvider({
        provider: activeProvider.saglayici,
        model: activeProvider.seciliModel,
        apiKey: activeProvider.apiKey,
        ...prompt,
      });

      const savedLog = await createCoachLog({
        userId: user.id,
        tetikleyiciDurum: mode === 'optimize' ? 'program_optimizasyon' : analysis.trigger,
        uretilenMesaj: message,
        onerilenSureDk: analysis.recommendedDurationDk,
        onerilenDers: analysis.recommendedSubject,
      });

      res.status(201).json({
        log: {
          ...savedLog,
          olusturulmaZamani: (savedLog.olusturulmaZamani ?? new Date()).toISOString(),
        },
        analysis,
      });
    } catch (error) {
      const msg = sanitizePublicErrorMessage(error, 'AI Koç yanıtı üretilemedi.');
      res.status(502).json({ error: msg });
    }
  });

  app.post('/api/coach/logs/:logId/feedback', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogrenci@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci'], res)) return;
      const logId = Number(req.params.logId);
      const feedback = req.body?.feedback as CoachFeedback | undefined;
      if (!Number.isInteger(logId) || !feedback) {
        res.status(400).json({ error: 'Geçerli logId ve tepki gereklidir.' });
        return;
      }
      const updated = await updateCoachLogFeedback(user.id, logId, feedback);
      if (!updated) {
        res.status(404).json({ error: 'Koç kaydı bulunamadı.' });
        return;
      }
      let createdBlock: StudyBlock | null = null;
      if (feedback === 'kabul_etti') {
        const draft = buildCoachRecoveryBlock({
          dersAdi: updated.onerilenDers ?? 'Matematik',
          sureDk: updated.onerilenSureDk ?? 25,
        });
        const row = await createSingleBlock(user.id, draft);
        createdBlock = serializeBlock(row);
      }
      res.json({
        log: {
          ...updated,
          olusturulmaZamani: (updated.olusturulmaZamani ?? new Date()).toISOString(),
        },
        createdBlock,
      });
    } catch (error) {
      const msg = sanitizePublicErrorMessage(error, 'Tepki kaydedilemedi.');
      res.status(500).json({ error: msg });
    }
  });

  // C3: Birleşik AI Koç & AI Rehber sohbet motoru
  const handleUnifiedChat = async (req: AuthRequest, res: express.Response) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogrenci@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci'], res)) return;
      const activeProvider = await getActiveDecryptedApiConnection(user.id);

      if (!activeProvider) {
        res.status(400).json({
          code: 'NO_AI_PROVIDER',
          error: 'AI koçluk için ayarlardan bir sağlayıcı bağlaman gerekiyor.',
        });
        return;
      }

      const message = req.body?.message;
      if (typeof message !== 'string' || !message.trim()) {
        res.status(400).json({ error: 'Lütfen bir mesaj veya komut yazın.' });
        return;
      }

      const rate = checkAndIncrementDailyLimit(`user:${user.id}`);
      if (!rate.allowed) {
        res.status(429).json({
          error: 'Günlük AI kullanım limitine ulaşıldı. Yarın tekrar deneyebilirsin.',
        });
        return;
      }

      const workspace = await getUserWorkspaceData(user.id);
      const currentBlocks = workspace.blocks.map(serializeBlock);
      const prompt = buildGuidePrompt({
        userMessage: message.trim().slice(0, 600),
        blocks: currentBlocks,
      });

      const raw = await generateWithUserProvider({
        provider: activeProvider.saglayici,
        model: activeProvider.seciliModel,
        apiKey: activeProvider.apiKey,
        ...prompt,
      });

      const parsed = parseGuideJsonResponse(raw);
      const mutation = applyScheduleOperations(currentBlocks, parsed.operations);

      await applyGuideMutations({
        userId: user.id,
        updatedBlocks: mutation.updatedBlocks,
        modifiedBlockIds: mutation.modifiedBlockIds,
        deletedBlockIds: mutation.deletedBlockIds,
        createdDrafts: mutation.createdDrafts,
      });

      const refreshed = await getUserWorkspaceData(user.id);
      res.json({
        reply: parsed.reply,
        summary:
          mutation.modifiedBlockIds.length > 0 ||
          mutation.deletedBlockIds.length > 0 ||
          mutation.createdDrafts.length > 0
            ? mutation.summary
            : null,
        blocks: refreshed.blocks.map(serializeBlock),
      });
    } catch (error) {
      const msg = sanitizePublicErrorMessage(error, 'AI sohbet yanıtı üretilemedi.');
      res.status(502).json({ error: msg });
    }
  };

  app.post('/api/guide/chat', requireAuth, handleUnifiedChat);
  app.post('/api/coach/chat', requireAuth, handleUnifiedChat);

  // C1: Odak Modu içinde canlı soru sorma (Metin / Kamera Fotoğrafı / PDF — yalnızca bellekte işlenir, saklanmaz)
  app.post('/api/coach/ask', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogrenci@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci'], res)) return;
      const activeProvider = await getActiveDecryptedApiConnection(user.id);
      if (!activeProvider) {
        res.status(400).json({
          code: 'NO_AI_PROVIDER',
          error: 'AI koçluk için ayarlardan bir sağlayıcı bağlaman gerekiyor.',
        });
        return;
      }

      const rate = checkAndIncrementDailyLimit(`user:${user.id}`);
      if (!rate.allowed) {
        res.status(429).json({ error: 'Günlük AI kullanım limitine ulaşıldı.' });
        return;
      }

      const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
      const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : 'Ders';
      const mediaMime = req.body?.mediaMimeType;
      const mediaBase64 = req.body?.mediaBase64;

      let mediaPayload: { mimeType: string; base64Data: string } | null = null;
      if (typeof mediaBase64 === 'string' && mediaBase64.length > 0) {
        if (typeof mediaMime !== 'string' || !SAFE_MEDIA_MIMES.has(mediaMime)) {
          res.status(400).json({ error: 'Yalnızca JPEG, PNG, WebP veya PDF dosyaları desteklenir.' });
          return;
        }
        if (mediaBase64.length > 4_000_000) {
          res.status(400).json({ error: 'Dosya boyutu çok büyük (en fazla ~3 MB).' });
          return;
        }
        mediaPayload = { mimeType: mediaMime, base64Data: mediaBase64 };
      }

      if (!question && !mediaPayload) {
        res.status(400).json({ error: 'Lütfen bir soru yazın veya görsel/PDF ekleyin.' });
        return;
      }

      const answer = await generateWithUserProvider({
        provider: activeProvider.saglayici,
        model: activeProvider.seciliModel,
        apiKey: activeProvider.apiKey,
        systemInstruction: `Sen lise öğrencisinin odak oturumundaki sabırlı ders koçusun (${subject}). Soruyu adım adım, net ve öğretici biçimde Türkçe açıkla; cevabı doğrudan vermek yerine mantığını kavrat.`,
        userPrompt: question || 'Eklenen görsel/PDF içindeki soruyu adım adım açıkla.',
        media: mediaPayload,
      });

      // Gizlilik: mediaPayload yalnızca bellek içi işlem gördü, hiçbir yere yazılmadan serbest bırakılır.
      mediaPayload = null;
      res.json({ answer });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Soru yanıtlanamadı.';
      res.status(502).json({ error: msg });
    }
  });

  // Demo modu stateless AI önizleme rotaları
  app.post('/api/coach/preview', async (req, res) => {
    try {
      const analysis = req.body?.analysis as WeeklyAnalysis | undefined;
      const user = req.body?.user as
        | { adSoyad?: string; sinifDuzeyi?: string; hedefSinav?: string; oturumSuresiDk?: number }
        | undefined;
      const mode = req.body?.mode === 'optimize' ? 'optimize' : 'coaching';
      const provider = req.body?.provider as AiProviderName | undefined;
      const model = typeof req.body?.model === 'string' ? req.body.model : null;
      const apiKey = req.body?.apiKey as string | undefined;

      if (!provider || !VALID_PROVIDERS.includes(provider) || !apiKey?.trim()) {
        res.status(400).json({
          code: 'NO_AI_PROVIDER',
          error: 'AI koçluk için ayarlardan bir sağlayıcı bağlaman gerekiyor.',
        });
        return;
      }
      if (!analysis || !user || typeof user.adSoyad !== 'string') {
        res.status(400).json({ error: 'Analiz ve öğrenci özeti gereklidir.' });
        return;
      }
      const rate = checkAndIncrementDailyLimit(`demo:${req.ip || 'local'}`);
      if (!rate.allowed) {
        res.status(429).json({ error: 'Günlük demo AI limiti doldu.' });
        return;
      }

      const prompt = buildCoachPrompt({
        analysis,
        user: {
          adSoyad: user.adSoyad.slice(0, 60),
          sinifDuzeyi: String(user.sinifDuzeyi ?? '11. Sınıf').slice(0, 30),
          hedefSinav: String(user.hedefSinav ?? 'YKS').slice(0, 40),
          oturumSuresiDk: Number(user.oturumSuresiDk ?? 50),
        },
        mode,
      });

      const message = await generateWithUserProvider({
        provider,
        model,
        apiKey,
        ...prompt,
      });
      res.json({ message });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Yapay zekâ koçu yanıt üretemedi.';
      res.status(502).json({ error: msg });
    }
  });

  app.post('/api/guide/preview', async (req, res) => {
    try {
      const provider = req.body?.provider as AiProviderName | undefined;
      const model = typeof req.body?.model === 'string' ? req.body.model : null;
      const apiKey = req.body?.apiKey as string | undefined;
      const message = req.body?.message as string | undefined;
      const blocks = Array.isArray(req.body?.blocks) ? (req.body.blocks as StudyBlock[]) : [];

      if (!provider || !VALID_PROVIDERS.includes(provider) || !apiKey?.trim()) {
        res.status(400).json({
          code: 'NO_AI_PROVIDER',
          error: 'AI koçluk için ayarlardan bir sağlayıcı bağlaman gerekiyor.',
        });
        return;
      }
      if (typeof message !== 'string' || !message.trim()) {
        res.status(400).json({ error: 'Lütfen bir komut yazın.' });
        return;
      }

      const rate = checkAndIncrementDailyLimit(`demo:${req.ip || 'local'}`);
      if (!rate.allowed) {
        res.status(429).json({ error: 'Günlük demo AI limiti doldu.' });
        return;
      }

      const prompt = buildGuidePrompt({ userMessage: message.trim().slice(0, 600), blocks });
      const raw = await generateWithUserProvider({
        provider,
        model,
        apiKey,
        ...prompt,
      });
      const parsed = parseGuideJsonResponse(raw);
      res.json({
        reply: parsed.reply,
        operations: parsed.operations,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'AI Rehber yanıt üretemedi.';
      res.status(502).json({ error: msg });
    }
  });

  app.post('/api/coach/ask-preview', async (req, res) => {
    try {
      const provider = req.body?.provider as AiProviderName | undefined;
      const model = typeof req.body?.model === 'string' ? req.body.model : null;
      const apiKey = req.body?.apiKey as string | undefined;
      const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
      const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : 'Ders';
      const mediaMime = req.body?.mediaMimeType;
      const mediaBase64 = req.body?.mediaBase64;

      if (!provider || !VALID_PROVIDERS.includes(provider) || !apiKey?.trim()) {
        res.status(400).json({
          code: 'NO_AI_PROVIDER',
          error: 'AI koçluk için ayarlardan bir sağlayıcı bağlaman gerekiyor.',
        });
        return;
      }

      let mediaPayload: { mimeType: string; base64Data: string } | null = null;
      if (typeof mediaBase64 === 'string' && mediaBase64.length > 0) {
        if (typeof mediaMime !== 'string' || !SAFE_MEDIA_MIMES.has(mediaMime)) {
          res.status(400).json({ error: 'Desteklenmeyen dosya türü.' });
          return;
        }
        if (mediaBase64.length > 4_000_000) {
          res.status(400).json({ error: 'Dosya boyutu çok büyük (en fazla ~2.8 MB).' });
          return;
        }
        mediaPayload = { mimeType: mediaMime, base64Data: mediaBase64 };
      }

      if (!question && !mediaPayload) {
        res.status(400).json({ error: 'Lütfen bir soru yazın veya görsel/PDF ekleyin.' });
        return;
      }

      const rate = checkAndIncrementDailyLimit(`demo:${req.ip || 'local'}`);
      if (!rate.allowed) {
        res.status(429).json({ error: 'Günlük demo AI limiti doldu.' });
        return;
      }

      const answer = await generateWithUserProvider({
        provider,
        model,
        apiKey,
        systemInstruction: `Sen lise öğrencisinin odak oturumundaki sabırlı ders koçusun (${subject}). Adım adım Türkçe anlat.`,
        userPrompt: question || 'Eklenen soruyu adım adım çöz ve mantığını açıkla.',
        media: mediaPayload,
      });
      mediaPayload = null;
      res.json({ answer });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Soru yanıtlanamadı.';
      res.status(502).json({ error: msg });
    }
  });

  // ==========================================
  // VELİ - ÖĞRENCİ BAĞLANTISI & ÖĞRETMEN PİLOT
  // ==========================================

  app.get('/api/student/parent-links', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogrenci@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci'], res)) return;
      const data = await getStudentParentLinks(user.id);
      res.json(data);
    } catch (error) {
      const msg = sanitizePublicErrorMessage(error, 'Veli bağlantıları okunamadı.');
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/student/parent-code', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogrenci@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci'], res)) return;
      const created = await createParentInviteCode(user.id);
      res.status(201).json({
        invite: {
          baglantiId: created.baglantiId,
          davetKodu: created.davetKodu,
          kodSonGecerlilik: created.kodSonGecerlilik?.toISOString(),
          onayDurumu: created.onayDurumu,
        },
      });
    } catch (error) {
      const msg = sanitizePublicErrorMessage(error, 'Veli kodu üretilemedi.');
      res.status(500).json({ error: msg });
    }
  });

  app.delete('/api/student/parent-links/:baglantiId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogrenci@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci'], res)) return;
      const baglantiId = Number(req.params.baglantiId);
      if (!Number.isInteger(baglantiId)) {
        res.status(400).json({ error: 'Geçersiz bağlantı kimliği.' });
        return;
      }
      await deleteParentLinkForStudent(user.id, baglantiId);
      const data = await getStudentParentLinks(user.id);
      res.json(data);
    } catch (error) {
      const msg = sanitizePublicErrorMessage(error, 'Veli bağlantısı kaldırılamadı.');
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/parent/link', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'veli@timecoach.app');
      if (!enforceRole(user.rol, ['veli'], res)) return;
      const code = req.body?.code;
      if (typeof code !== 'string' || !/^\d{6}$/.test(code.trim())) {
        res.status(400).json({ error: 'Lütfen 6 haneli sayısal bağlantı kodunu girin.' });
        return;
      }
      const outcome = await redeemParentInviteCode(user.id, code);
      if (!outcome.ok) {
        res.status(400).json({ error: outcome.error });
        return;
      }
      const students = await getLinkedStudentsForParent(user.id);
      res.json({ students });
    } catch (error) {
      const msg = sanitizePublicErrorMessage(error, 'Öğrenci bağlanamadı.');
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/parent/students', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'veli@timecoach.app');
      if (!enforceRole(user.rol, ['veli'], res)) return;
      const students = await getLinkedStudentsForParent(user.id);
      res.json({ students });
    } catch (error) {
      const msg = sanitizePublicErrorMessage(error, 'Öğrenci özetleri alınamadı.');
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/teacher/pilot-stats', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogretmen@timecoach.app');
      if (!enforceRole(user.rol, ['ogretmen'], res)) return;
      const stats = await getTeacherPilotStats(user.id);
      res.json({ stats });
    } catch (error) {
      const msg = sanitizePublicErrorMessage(error, 'Pilot verileri alınamadı.');
      res.status(500).json({ error: msg });
    }
  });

  // ==========================================
  // D1: SOSYAL ODAK ODALARI + MODERASYON
  // ==========================================

  app.get('/api/rooms', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogrenci@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci'], res)) return;
      const rawRooms = await listMyFocusRooms(user.id);
      const rooms = rawRooms.map((room) => ({
        ...room,
        timer: getRoomTimerState(
          room.odaId,
          room.members.filter((m) => m.onayDurumu === 'onaylandi').length
        ),
      }));
      res.json({ rooms });
    } catch (error) {
      const msg = sanitizePublicErrorMessage(error, 'Odak odaları alınamadı.');
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/rooms', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogrenci@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci'], res)) return;
      const odaAdi = req.body?.odaAdi;
      if (typeof odaAdi !== 'string' || !odaAdi.trim()) {
        res.status(400).json({ error: 'Lütfen oda adını girin.' });
        return;
      }
      const room = await createFocusRoom({
        kurucuUserId: user.id,
        kurucuAdSoyad: user.adSoyad,
        odaAdi: odaAdi.trim().slice(0, 80),
      });
      res.status(201).json({ room });
    } catch (error) {
      const msg = sanitizePublicErrorMessage(error, 'Odak odası kurulamadı.');
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/rooms/join', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogrenci@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci'], res)) return;
      const davetKodu = req.body?.davetKodu;
      if (typeof davetKodu !== 'string' || !davetKodu.trim()) {
        res.status(400).json({ error: 'Lütfen geçerli bir oda davet kodu girin.' });
        return;
      }
      const outcome = await joinFocusRoomByCode({
        userId: user.id,
        adSoyad: user.adSoyad,
        davetKodu,
      });
      if (!outcome.ok) {
        res.status(400).json({ error: outcome.error });
        return;
      }
      emitToUsers(
        outcome.room.members.map((m) => m.userId),
        { type: 'room:updated', payload: { odaId: outcome.room.odaId } }
      );
      res.json({ room: outcome.room });
    } catch (error) {
      const msg = sanitizePublicErrorMessage(error, 'Odaya katılınamadı.');
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/rooms/:odaId/moderate', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogrenci@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci'], res)) return;
      const odaId = Number(req.params.odaId);
      const targetUserId = Number(req.body?.targetUserId);
      const action = req.body?.action as 'approve' | 'reject' | 'mute' | 'unmute' | 'kick' | undefined;
      if (!Number.isInteger(odaId) || !Number.isInteger(targetUserId) || !action) {
        res.status(400).json({ error: 'Geçersiz moderasyon parametreleri.' });
        return;
      }
      const room = await moderateRoomMember({
        actorUserId: user.id,
        odaId,
        targetUserId,
        action,
      });
      if (room) {
        emitToUsers(
          [targetUserId, ...room.members.map((m) => m.userId)],
          { type: 'room:updated', payload: { odaId } }
        );
      }
      res.json({ room });
    } catch (error) {
      const msg = sanitizePublicErrorMessage(error, 'Moderasyon işlemi uygulanamadı.');
      res.status(403).json({ error: msg });
    }
  });

  app.post('/api/rooms/:odaId/messages', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogrenci@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci'], res)) return;
      const odaId = Number(req.params.odaId);
      const content = req.body?.icerik;
      const askAi = Boolean(req.body?.askAi);
      if (!Number.isInteger(odaId) || typeof content !== 'string' || !content.trim()) {
        res.status(400).json({ error: 'Mesaj içeriği boş olamaz.' });
        return;
      }

      const saved = await postRoomMessage({
        odaId,
        userId: user.id,
        gonderenTipi: 'kullanici',
        gonderenAd: user.adSoyad,
        icerik: content.trim().slice(0, 600),
      });

      let aiReply: string | null = null;
      if (askAi || content.trim().toLowerCase().startsWith('@ai')) {
        const cleanQ = content.trim().replace(/^@ai\s*/i, '').trim() || content.trim();
        const activeProvider = await getActiveDecryptedApiConnection(user.id);
        if (activeProvider) {
          try {
            aiReply = await generateWithUserProvider({
              provider: activeProvider.saglayici,
              model: activeProvider.seciliModel,
              apiKey: activeProvider.apiKey,
              systemInstruction:
                'Sen lise öğrencilerinin ortak çalışma odasındaki AI katılımcısın. Sorulara kısa, odak bozmayan ve öğretici Türkçe yanıt ver.',
              userPrompt: cleanQ,
              maxTokens: 320,
            });
          } catch (err) {
            aiReply = `AI yanıtı üretilemedi: ${sanitizePublicErrorMessage(
              err,
              'Sağlayıcı yanıt vermedi.'
            )}`;
          }
        } else {
          aiReply =
            'AI katılımcının yanıt verebilmesi için soruyu soran üyenin Profilim ekranından bir AI sağlayıcısı bağlaması gerekir.';
        }

        await postRoomMessage({
          odaId,
          userId: null,
          gonderenTipi: 'ai',
          gonderenAd: 'AI Katılımcı',
          icerik: aiReply,
        });
      }

      const detail = await getFocusRoomDetail(odaId, user.id);
      if (detail) {
        emitToUsers(
          detail.members.map((m) => m.userId),
          { type: 'room:updated', payload: { odaId } }
        );
      }

      res.status(201).json({ message: saved, room: detail });
    } catch (error) {
      const msg = sanitizePublicErrorMessage(error, 'Mesaj gönderilemedi.');
      res.status(400).json({ error: msg });
    }
  });

  app.post('/api/rooms/:odaId/report', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogrenci@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci'], res)) return;
      const odaId = Number(req.params.odaId);
      const hedefUserId = Number(req.body?.hedefUserId);
      const neden = typeof req.body?.neden === 'string' ? req.body.neden : 'Uygunsuz davranış';
      if (!Number.isInteger(odaId) || !Number.isInteger(hedefUserId)) {
        res.status(400).json({ error: 'Geçersiz şikayet verisi.' });
        return;
      }
      await reportRoomMember({
        odaId,
        sikayetEdenUserId: user.id,
        hedefUserId,
        neden,
      });
      res.status(201).json({ ok: true });
    } catch (error) {
      const msg = sanitizePublicErrorMessage(error, 'Şikayet kaydedilemedi.');
      res.status(400).json({ error: msg });
    }
  });

  app.post('/api/rooms/:odaId/timer', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogrenci@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci'], res)) return;
      const odaId = Number(req.params.odaId);
      const action = req.body?.action as 'start' | 'pause' | 'reset' | 'switch_phase' | undefined;
      if (
        !Number.isInteger(odaId) ||
        !action ||
        !['start', 'pause', 'reset', 'switch_phase'].includes(action)
      ) {
        res.status(400).json({ error: 'Geçersiz senkron zamanlayıcı komutu.' });
        return;
      }

      const detail = await getFocusRoomDetail(odaId, user.id);
      if (!detail || detail.myStatus !== 'onaylandi') {
        res.status(403).json({ error: 'Bu odanın zamanlayıcısını yönetmek için onaylı üye olmalısınız.' });
        return;
      }

      const approvedMembers = detail.members.filter((m) => m.onayDurumu === 'onaylandi');
      const timer = mutateRoomTimerState({
        odaId,
        actorName: user.adSoyad,
        action,
        focusMinutes: typeof req.body?.focusMinutes === 'number' ? req.body.focusMinutes : undefined,
        breakMinutes: typeof req.body?.breakMinutes === 'number' ? req.body.breakMinutes : undefined,
        activeParticipantCount: approvedMembers.length,
      });

      emitToUsers(
        approvedMembers.map((m) => m.userId),
        { type: 'room:timer_updated', payload: { odaId, timer } }
      );

      res.json({ timer, odaId });
    } catch (error) {
      const msg = sanitizePublicErrorMessage(error, 'Oda zamanlayıcısı güncellenemedi.');
      res.status(400).json({ error: msg });
    }
  });

  // ==========================================
  // D4: SINIF / DERSHANE GRUPLARI VE ÖDEVLER
  // ==========================================

  app.get('/api/groups', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogrenci@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci', 'ogretmen'], res)) return;
      const rawGroups = await listClassGroupsForUser(user.id, user.rol as UserRole);
      const groups = rawGroups.map((g) => ({
        ...g,
        announcements: listGroupAnnouncements(g.grupId),
      }));
      res.json({ groups });
    } catch (error) {
      const msg = sanitizePublicErrorMessage(error, 'Sınıf grupları alınamadı.');
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/groups/:grupId/announcements', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogretmen@timecoach.app');
      if (!enforceRole(user.rol, ['ogretmen'], res)) return;
      const grupId = Number(req.params.grupId);
      const { baslik, icerik, oncelik } = req.body ?? {};
      if (
        !Number.isInteger(grupId) ||
        typeof baslik !== 'string' ||
        !baslik.trim() ||
        typeof icerik !== 'string' ||
        !icerik.trim()
      ) {
        res.status(400).json({ error: 'Geçerli sınıf grubu, başlık ve duyuru metni gereklidir.' });
        return;
      }
      const teacherGroups = await listClassGroupsForUser(user.id, 'ogretmen');
      if (!teacherGroups.some((g) => g.grupId === grupId)) {
        res.status(403).json({ error: 'Yalnızca kendi sınıf gruplarınıza duyuru ekleyebilirsiniz.' });
        return;
      }

      addGroupAnnouncement({
        grupId,
        yazarAdSoyad: user.adSoyad,
        baslik,
        icerik,
        oncelik: oncelik === 'sinav_hatirlatma' ? 'sinav_hatirlatma' : 'normal',
        pinned: true,
      });

      const groups = teacherGroups.map((g) => ({
        ...g,
        announcements: listGroupAnnouncements(g.grupId),
      }));
      res.status(201).json({ groups });
    } catch (error) {
      const msg = sanitizePublicErrorMessage(error, 'Sınıf duyurusu kaydedilemedi.');
      res.status(400).json({ error: msg });
    }
  });

  app.delete('/api/groups/:grupId/announcements/:duyuruId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogretmen@timecoach.app');
      if (!enforceRole(user.rol, ['ogretmen'], res)) return;
      const grupId = Number(req.params.grupId);
      const duyuruId = Number(req.params.duyuruId);
      if (!Number.isInteger(grupId) || !Number.isInteger(duyuruId)) {
        res.status(400).json({ error: 'Geçersiz duyuru kimliği.' });
        return;
      }
      const teacherGroups = await listClassGroupsForUser(user.id, 'ogretmen');
      if (!teacherGroups.some((g) => g.grupId === grupId)) {
        res.status(403).json({ error: 'Bu sınıf grubunun duyurularını yönetme yetkiniz yok.' });
        return;
      }
      removeGroupAnnouncement(grupId, duyuruId);
      const groups = teacherGroups.map((g) => ({
        ...g,
        announcements: listGroupAnnouncements(g.grupId),
      }));
      res.json({ groups });
    } catch (error) {
      const msg = sanitizePublicErrorMessage(error, 'Sınıf duyurusu kaldırılamadı.');
      res.status(400).json({ error: msg });
    }
  });

  app.post('/api/groups', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogretmen@timecoach.app');
      if (user.rol !== 'ogretmen') {
        res.status(403).json({ error: 'Yalnızca öğretmen hesapları sınıf grubu oluşturabilir.' });
        return;
      }
      const grupAdi = req.body?.grupAdi;
      if (typeof grupAdi !== 'string' || !grupAdi.trim()) {
        res.status(400).json({ error: 'Sınıf grubu adı zorunludur.' });
        return;
      }
      await createClassGroup({ ogretmenUserId: user.id, grupAdi: grupAdi.trim().slice(0, 80) });
      const groups = await listClassGroupsForUser(user.id, 'ogretmen');
      res.status(201).json({ groups });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Sınıf grubu oluşturulamadı.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/groups/join', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogrenci@timecoach.app');
      if (user.rol !== 'ogrenci') {
        res.status(403).json({ error: 'Yalnızca öğrenci hesapları sınıf grubuna katılabilir.' });
        return;
      }
      const davetKodu = req.body?.davetKodu;
      if (typeof davetKodu !== 'string' || !davetKodu.trim()) {
        res.status(400).json({ error: 'Lütfen sınıf davet kodunu girin.' });
        return;
      }
      const outcome = await joinClassGroupByCode({ ogrenciUserId: user.id, davetKodu });
      if (!outcome.ok) {
        res.status(400).json({ error: outcome.error });
        return;
      }
      const groups = await listClassGroupsForUser(user.id, 'ogrenci');
      res.json({ groups });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Sınıfa katılınamadı.';
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/groups/:grupId/assignments', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogretmen@timecoach.app');
      if (user.rol !== 'ogretmen') {
        res.status(403).json({ error: 'Yalnızca öğretmenler ödev atayabilir.' });
        return;
      }
      const grupId = Number(req.params.grupId);
      const { baslik, aciklama, dosyaUrl, dosyaAdi, sonTarih } = req.body ?? {};
      if (!Number.isInteger(grupId) || typeof baslik !== 'string' || !baslik.trim()) {
        res.status(400).json({ error: 'Geçerli grup ve ödev başlığı gereklidir.' });
        return;
      }
      const safeFileUrl = isSafeAttachmentDataUrl(dosyaUrl) ? dosyaUrl : null;
      await createClassAssignment({
        ogretmenUserId: user.id,
        grupId,
        baslik: baslik.trim().slice(0, 120),
        aciklama: typeof aciklama === 'string' ? aciklama.slice(0, 800) : undefined,
        dosyaUrl: safeFileUrl,
        dosyaAdi: typeof dosyaAdi === 'string' ? dosyaAdi.slice(0, 80) : null,
        sonTarih: typeof sonTarih === 'string' ? sonTarih : null,
      });
      const groups = await listClassGroupsForUser(user.id, 'ogretmen');
      res.status(201).json({ groups });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Ödev oluşturulamadı.';
      res.status(400).json({ error: msg });
    }
  });

  app.post('/api/assignments/:odevId/submit', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogrenci@timecoach.app');
      if (user.rol !== 'ogrenci') {
        res.status(403).json({ error: 'Yalnızca öğrenciler ödev yanıtı gönderebilir.' });
        return;
      }
      const odevId = Number(req.params.odevId);
      const { cevapMetni, cevapDosyaUrl, cevapDosyaAdi } = req.body ?? {};
      if (!Number.isInteger(odevId)) {
        res.status(400).json({ error: 'Geçersiz ödev kimliği.' });
        return;
      }
      const safeFileUrl = isSafeAttachmentDataUrl(cevapDosyaUrl) ? cevapDosyaUrl : null;
      if (!cevapMetni?.trim() && !safeFileUrl) {
        res.status(400).json({ error: 'Lütfen yazılı çözüm veya PDF/görsel dosyası ekleyin.' });
        return;
      }
      await submitAssignmentAnswer({
        ogrenciUserId: user.id,
        odevId,
        cevapMetni: typeof cevapMetni === 'string' ? cevapMetni.slice(0, 2000) : undefined,
        cevapDosyaUrl: safeFileUrl,
        cevapDosyaAdi: typeof cevapDosyaAdi === 'string' ? cevapDosyaAdi.slice(0, 80) : null,
      });
      const groups = await listClassGroupsForUser(user.id, 'ogrenci');
      res.status(201).json({ groups });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Ödev yanıtı gönderilemedi.';
      res.status(400).json({ error: msg });
    }
  });

  app.post('/api/submissions/:cevapId/grade', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogretmen@timecoach.app');
      if (user.rol !== 'ogretmen') {
        res.status(403).json({ error: 'Yalnızca öğretmenler not ve geri bildirim girebilir.' });
        return;
      }
      const cevapId = Number(req.params.cevapId);
      const { notPuan, ogretmenGeriBildirimi } = req.body ?? {};
      if (!Number.isInteger(cevapId) || typeof notPuan !== 'string' || !notPuan.trim()) {
        res.status(400).json({ error: 'Geçerli cevapId ve boş olmayan not/puan gereklidir.' });
        return;
      }
      await gradeAssignmentSubmission({
        ogretmenUserId: user.id,
        cevapId,
        notPuan,
        ogretmenGeriBildirimi: typeof ogretmenGeriBildirimi === 'string' ? ogretmenGeriBildirimi : '',
      });
      const groups = await listClassGroupsForUser(user.id, 'ogretmen');
      res.json({ groups });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Not kaydedilemedi.';
      res.status(400).json({ error: msg });
    }
  });

  const httpServer = http.createServer(app);

  // Vite dev middleware veya production static build
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const liveCoachWss = createLiveCoachWebSocketServer();
  attachWebSocketHub(httpServer, { '/ws/live': liveCoachWss });

  const port = Number(process.env.PORT || 3000);
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`TimeCoach AI sunucusu http://0.0.0.0:${port} üzerinde çalışıyor`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
