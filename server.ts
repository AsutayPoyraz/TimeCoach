// server.ts
// TimeCoach AI Express + WebSocket sunucusu: Rol bazlı rotalar, çoklu AI sağlayıcı (Gemini, Groq, NVIDIA, EVREN),
// bağlantı testi, dinamik NVIDIA model listesi, veli odak onayı, 25 hazır mesaj, çok modlu odak koçu,
// sosyal odak odaları ve sınıf/dershane grupları.

import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { Pool } from 'pg';
import { GoogleGenAI } from '@google/genai';
import * as webpushNamespace from 'web-push';
import {
  DEFAULT_PUSH_PREFS,
  isWithinQuietHours,
  normalizePushPrefs,
} from './src/utils/qualitySuite.ts';
import { aggregateClassCommonTraps } from './src/utils/featurePack8.ts';
import {
  assignAnonymousTeam,
  CLASS_SPRINT_TOPICS,
  computeSprintSubmissionPoints,
} from './src/utils/featurePackWow.ts';
import {
  buildFallbackExamResultMedia,
  validateExamResultMediaJson,
} from './src/utils/examResultMedia.ts';
const webpush =
  (webpushNamespace as unknown as { default?: typeof webpushNamespace }).default ??
  webpushNamespace;
import { enforceRole, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { deleteUserByUid, getOrCreateUser, updateUserProfile } from './src/db/users.ts';
import {
  activateUserApiConnection,
  applyGuideMutations,
  approveParentRecoveryBlock,
  assignTeacherStudyBlocks,
  createCoachLog,
  createParentInviteCode,
  createParentTeacherMessage,
  createSingleBlock,
  deleteParentLinkForParent,
  deleteParentLinkForStudent,
  deleteStudyBlock,
  deleteUserApiConnection,
  getActiveDecryptedApiConnection,
  getGoalContractByStudent,
  getLinkedStudentsForParent,
  getPrimaryStudentIdForParent,
  getStudentParentLinks,
  getStudentV2FamilyState,
  getTeacherPilotStats,
  getTeacherStudentDetail,
  getUserAcademicToolkit,
  getUserWorkspaceData,
  isParentLinkedToStudent,
  isTeacherOfStudent,
  listParentTeacherMessagesForUser,
  listUserApiConnections,
  recordFocusSession,
  redeemParentInviteCode,
  replacePendingRuleBlocks,
  saveUserApiConnection,
  updateApiConnectionModel,
  updateCoachLogFeedback,
  updateStudyBlock,
  upsertGoalContract,
  upsertStudentV2FamilyState,
  upsertUserAcademicToolkit,
} from './src/db/studyRepository.ts';
import {
  createClassAssignment,
  createClassGroup,
  createFocusApprovalRequest,
  createFocusRoom,
  createTeacherTemplateShareCodeDb,
  deleteClassAssignment,
  deleteClassGroup,
  deleteTeacherTemplateDb,
  ensureAndListPresetMessages,
  expireFocusApprovalRequestOnTimeout,
  getAssignmentWithSubmissionsForTeacher,
  getFocusRoomDetail,
  getLinkedParentIdsForStudent,
  gradeAssignmentSubmission,
  importTeacherTemplateByShareCodeDb,
  joinClassGroupByCode,
  joinFocusRoomByCode,
  listClassGroupsForUser,
  listFocusApprovalHistoryForParent,
  listMyFocusRooms,
  listPendingFocusApprovalsForParent,
  listPendingFocusApprovalsForStudent,
  listRecentFocusApprovalHistoryForStudent,
  listTeacherTemplatesDb,
  moderateRoomMember,
  postRoomMessage,
  removeClassGroupMember,
  reportRoomMember,
  resolveFocusApprovalRequest,
  submitAssignmentAnswer,
  updateClassAssignment,
  updateClassGroupName,
  upsertTeacherTemplateDb,
} from './src/db/communityRepository.ts';
import {
  ALLOWED_POWER_SUITE_SCOPES,
  createAppointmentDb,
  getPowerSuiteStateDb,
  getTeacherAvailabilityForUserDb,
  listAppointmentsForUserDb,
  updateAppointmentStatusDb,
  upsertPowerSuiteStateDb,
} from './src/db/powerSuiteRepository.ts';
import {
  isSafePushEndpointUrl,
  validateBackupImportPayload,
} from './src/utils/advancedSuite.ts';
import {
  sanitizeInteractiveQuizAttempt,
  sanitizeRecurringFixedSlots,
  sanitizeStructuredQuizPayload,
} from './src/utils/coachingSuite2.ts';
import {
  buildCoachRecoveryBlock,
  generateWeeklySchedule,
} from './src/utils/planner.ts';
import {
  buildAssignmentAiReviewHeuristic,
  buildDeterministicMiniQuiz,
  buildSmartBoostFromAcademicState,
  parseAssignmentAiReviewJson,
  parseMiniQuizJsonResponse,
} from './src/utils/academicFeatures.ts';
import { analyzeLast7Days, buildCoachPrompt } from './src/utils/coach.ts';
import { applyScheduleOperations, buildGuidePrompt } from './src/utils/guide.ts';
import { validateTeacherGradeInput } from './src/utils/gradingValidation.ts';
import {
  addGroupAnnouncementDb,
  getRoomTimerStateDb,
  listGroupAnnouncementsDb,
  mutateRoomTimerStateDb,
  removeGroupAnnouncementDb,
} from './src/lib/roomAndClassStore.ts';
import { createPool, hasDatabaseConfig, schemaCapabilities } from './src/db/index.ts';
import { isPersistentEncryptionSecretConfigured } from './src/lib/crypto.ts';
import {
  checkAndIncrementDailyLimit,
  extractMistakeFromImageWithProvider,
  fetchNvidiaModels,
  generateWithUserProviderDetailed,
  parseGuideJsonResponse,
  ProviderApiError,
  testProviderConnection,
} from './src/lib/aiProviders.ts';
import {
  buildHeuristicMistakeExtractionFromHint,
  validateGoalContractInput,
} from './src/utils/smartFeatures.ts';
import {
  AI_PROVIDER_CATALOG,
  DEFAULT_LIVE_MODEL,
  LIVE_COACH_MODELS,
} from './src/utils/aiCatalog.ts';
import { attachWebSocketHub, disconnectUserSockets, emitToUsers } from './src/lib/wsHub.ts';
import { createLiveCoachWebSocketServer } from './src/lib/liveCoachBridge.ts';
import { signLiveSessionToken } from './src/lib/liveToken.ts';
import {
  getSupabaseAdmin,
  isSupabaseServerAuthConfigured,
  verifySupabaseAccessToken,
} from './src/lib/supabase-admin.ts';
import { buildKvkkExportPayload, sanitizePublicErrorMessage } from './src/utils/security.ts';
import { evaluateFeynmanSummaryHeuristic } from './src/utils/purposeFeatures.ts';
import { DEFAULT_AVAILABILITY } from './src/utils/demoSeed.ts';
import type {
  AiProviderName,
  ClassAssignmentSubmission,
  CoachFeedback,
  FocusSession,
  FocusSoundType,
  MistakeReason,
  StudyBlock,
  UserRole,
  WeeklyAnalysis,
} from './src/types/timecoach.ts';
import {
  buildFallbackExamScanner,
  buildFallbackExitTicket,
  buildFallbackMicroSteps,
  buildFallbackParentDigest,
  buildFallbackProofQuiz,
  buildFallbackRemedialPackage,
  buildFallbackRescueWeek,
  buildFallbackTwinQuestion,
  validateExamScannerJson,
  validateExitTicketJson,
  validateMicroStepsJson,
  validateParentDigestJson,
  validateProofQuizJson,
  validateRemedialPackageJson,
  validateRescueWeekJson,
  validateTwinQuestionJson,
} from './src/lib/aiV2Schemas.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VALID_PROVIDERS: AiProviderName[] = ['nvidia', 'gemini', 'groq', 'evren'];
const VALID_SOUNDS: FocusSoundType[] = ['sessiz', 'yagmur', 'kafe', 'sinav_ortami'];
const SAFE_MEDIA_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
const SERVER_GEMINI_SENTINEL = '__MANAGED_SERVER_GEMINI__';

function getConfiguredServerGeminiKey(): string | null {
  // BYOK mimarisi: Sunucuda merkezi GEMINI_API_KEY tutulmaz.
  return null;
}

function resolveEffectiveConnection(
  activeProvider: { saglayici: AiProviderName; seciliModel: string | null; apiKey: string } | null,
  reqBody: { useServerKey?: unknown; model?: unknown } | undefined
): { saglayici: AiProviderName; seciliModel: string | null; apiKey: string } | null {
  const requestedModel =
    typeof reqBody?.model === 'string' && reqBody.model.trim()
      ? reqBody.model.trim()
      : null;

  if (activeProvider) {
    if (activeProvider.apiKey === SERVER_GEMINI_SENTINEL) {
      const serverKey = getConfiguredServerGeminiKey();
      if (!serverKey) return null;
      return {
        saglayici: activeProvider.saglayici,
        seciliModel: requestedModel ?? activeProvider.seciliModel,
        apiKey: serverKey,
      };
    }
    return {
      saglayici: activeProvider.saglayici,
      seciliModel: requestedModel ?? activeProvider.seciliModel,
      apiKey: activeProvider.apiKey,
    };
  }

  if (reqBody?.useServerKey === true) {
    const serverKey = getConfiguredServerGeminiKey();
    if (serverKey) {
      return {
        saglayici: 'gemini',
        seciliModel: requestedModel ?? AI_PROVIDER_CATALOG.gemini.defaultModel,
        apiKey: serverKey,
      };
    }
  }

  return null;
}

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
  molaVerilenDk?: number | null;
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
    molaVerilenDk: row.molaVerilenDk ?? 0,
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
    res.json({
      ok: true,
      service: 'TimeCoach AI',
      databaseConfigured: hasDatabaseConfig(),
      supabaseAuthConfigured: isSupabaseServerAuthConfigured(),
      persistentEncryptionConfigured: isPersistentEncryptionSecretConfigured(),
      schemaCapabilities,
    });
  });

  app.get('/api/live-coach/status', (_req, res) => {
    res.json({
      serverGeminiConfigured: false,
      mode: 'byok',
      model: DEFAULT_LIVE_MODEL,
      liveModels: LIVE_COACH_MODELS,
      geminiModels: AI_PROVIDER_CATALOG.gemini.models,
    });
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

  // Demo modu oturuma özel senkronizasyon ve disk kalıcılığı (her tarayıcı/çalışma alanı izole)
  const demoWorldsDir = path.resolve(process.cwd(), '.data', 'demo-worlds');
  const DEMO_WORLD_ID_PATTERN = /^[a-zA-Z0-9_-]{16,64}$/;

  const extractDemoWorldId = (req: express.Request): string | null => {
    const rawHeader = req.headers['x-demo-world-id'];
    const headerVal =
      typeof rawHeader === 'string'
        ? rawHeader.trim()
        : Array.isArray(rawHeader) && typeof rawHeader[0] === 'string'
          ? rawHeader[0].trim()
          : '';
    return DEMO_WORLD_ID_PATTERN.test(headerVal) ? headerVal : null;
  };

  const resolveDemoWorldFilePath = (worldId: string): string | null => {
    if (!DEMO_WORLD_ID_PATTERN.test(worldId)) return null;
    const candidate = path.resolve(demoWorldsDir, `${worldId}.json`);
    if (!candidate.startsWith(`${demoWorldsDir}${path.sep}`)) {
      return null;
    }
    return candidate;
  };

  const readServerDemoWorld = (
    worldId: string
  ): { updatedAt?: string; [k: string]: unknown } | null => {
    try {
      const filePath = resolveDemoWorldFilePath(worldId);
      if (!filePath || !fs.existsSync(filePath)) return null;
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw) as {
        version?: number;
        studentProfile?: unknown;
        studentBlocks?: unknown;
        updatedAt?: string;
      };
      if (
        parsed &&
        parsed.version === 1 &&
        parsed.studentProfile &&
        Array.isArray(parsed.studentBlocks)
      ) {
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  };

  const writeServerDemoWorld = (worldId: string, world: Record<string, unknown>) => {
    const filePath = resolveDemoWorldFilePath(worldId);
    if (!filePath) {
      throw new Error('Geçersiz demo çalışma alanı yolu.');
    }
    if (!fs.existsSync(demoWorldsDir)) {
      fs.mkdirSync(demoWorldsDir, { recursive: true });
    }
    const serialized = JSON.stringify(world);
    if (Buffer.byteLength(serialized, 'utf8') > 512 * 1024) {
      throw new Error('Demo veri paketi boyut sınırını aşıyor.');
    }
    const tmpPath = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    fs.writeFileSync(tmpPath, serialized, 'utf8');
    fs.renameSync(tmpPath, filePath);
  };

  app.get('/api/demo-world', (req, res) => {
    const worldId = extractDemoWorldId(req);
    if (!worldId) {
      res.status(400).json({ error: 'Geçerli demo çalışma alanı kimliği (x-demo-world-id) gerekli.' });
      return;
    }
    const world = readServerDemoWorld(worldId);
    res.json({ world });
  });

  app.put('/api/demo-world', (req, res) => {
    try {
      const worldId = extractDemoWorldId(req);
      if (!worldId) {
        res.status(400).json({ error: 'Geçerli demo çalışma alanı kimliği (x-demo-world-id) gerekli.' });
        return;
      }
      const body = (req.body ?? {}) as {
        world?: {
          version?: number;
          studentProfile?: unknown;
          studentBlocks?: unknown;
          updatedAt?: string;
        };
        force?: boolean;
      };
      const incoming = body.world;
      if (
        !incoming ||
        incoming.version !== 1 ||
        !incoming.studentProfile ||
        typeof incoming.studentProfile !== 'object' ||
        !Array.isArray(incoming.studentBlocks) ||
        typeof incoming.updatedAt !== 'string'
      ) {
        res.status(400).json({ error: 'Geçersiz demo veri paketi.' });
        return;
      }

      const existing = readServerDemoWorld(worldId);
      if (!body.force && existing?.updatedAt) {
        const existingMs = Date.parse(existing.updatedAt);
        const incomingMs = Date.parse(incoming.updatedAt);
        if (Number.isFinite(existingMs) && Number.isFinite(incomingMs) && existingMs > incomingMs) {
          res.json({ world: existing, accepted: false });
          return;
        }
      }

      writeServerDemoWorld(worldId, incoming as Record<string, unknown>);
      res.json({ world: incoming, accepted: true });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Demo senkronizasyon verisi kaydedilemedi.'),
      });
    }
  });

  app.delete('/api/demo-world', (req, res) => {
    try {
      const worldId = extractDemoWorldId(req);
      const filePath = worldId ? resolveDemoWorldFilePath(worldId) : null;
      if (!filePath) {
        res.status(400).json({ error: 'Geçerli demo çalışma alanı kimliği (x-demo-world-id) gerekli.' });
        return;
      }
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Demo verisi temizlenemedi.'),
      });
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

      const authoritativeRole = req.user!.rol ?? body.rol;
      const user = await getOrCreateUser(uid, email, {
        adSoyad: body.adSoyad ?? tokenName,
        rol: authoritativeRole,
        verifiedTokenRole: req.user!.rol,
        sinifDuzeyi: body.sinifDuzeyi,
        telefon: body.telefon,
      });

      const primaryStudentIdForParent =
        user.rol === 'veli' ? await getPrimaryStudentIdForParent(user.id) : null;
      const v2StudentId =
        user.rol === 'ogrenci' ? user.id : primaryStudentIdForParent;

      const [
        workspace,
        linkedParentIds,
        pendingApprovals,
        studentApprovalHistory,
        academicState,
        goalContract,
        v2FamilyState,
      ] = await Promise.all([
        getUserWorkspaceData(user.id),
        user.rol === 'ogrenci' ? getLinkedParentIdsForStudent(user.id) : Promise.resolve([]),
        user.rol === 'ogrenci'
          ? listPendingFocusApprovalsForStudent(user.id)
          : Promise.resolve([]),
        user.rol === 'ogrenci'
          ? listRecentFocusApprovalHistoryForStudent(user.id)
          : Promise.resolve([]),
        user.rol === 'ogrenci' ? getUserAcademicToolkit(user.id) : Promise.resolve(null),
        user.rol === 'ogrenci' ? getGoalContractByStudent(user.id) : Promise.resolve(null),
        v2StudentId ? getStudentV2FamilyState(v2StudentId) : Promise.resolve(null),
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
        approvalHistory: studentApprovalHistory,
        academicState,
        goalContract,
        v2FamilyState,
      });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Kullanıcı çalışma verileri alınamadı.'),
      });
    }
  };

  app.get('/api/me', requireAuth, handleSyncProfile);
  app.post('/api/me/sync', requireAuth, handleSyncProfile);

  // Akademik Araç Takımı Kalıcı Senkronizasyonu (Deneme Netleri, Yanlış Kutusu, Müfredat, Takvim, Hedef Net)
  app.get('/api/academic/state', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogrenci@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci'], res)) return;
      const academicState = await getUserAcademicToolkit(user.id);
      res.json({ academicState });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Akademik veriler alınamadı.'),
      });
    }
  });

  app.put('/api/academic/state', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogrenci@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci'], res)) return;
      const payload = req.body?.academicState ?? req.body;
      const saved = await upsertUserAcademicToolkit(user.id, payload);
      res.json({ academicState: saved });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Akademik veriler kaydedilemedi.'),
      });
    }
  });

  // Power Suite Çoklu Cihaz Senkronizasyonu (Flashcard, Kaynaklar, Formül Notları, Optik Geçmiş, Yoklama, Şablon, Özel Not)
  app.get('/api/power-suite/:scope', requireAuth, async (req: AuthRequest, res) => {
    try {
      const scope = String(req.params.scope ?? '').trim();
      if (!ALLOWED_POWER_SUITE_SCOPES.has(scope)) {
        res.status(400).json({ error: 'Geçersiz senkronizasyon alanı.' });
        return;
      }
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'user@timecoach.app');
      const result = await getPowerSuiteStateDb(user.id, scope);
      res.json(result);
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Çalışma verisi okunamadı.'),
      });
    }
  });

  app.put('/api/power-suite/:scope', requireAuth, async (req: AuthRequest, res) => {
    try {
      const scope = String(req.params.scope ?? '').trim();
      if (!ALLOWED_POWER_SUITE_SCOPES.has(scope)) {
        res.status(400).json({ error: 'Geçersiz senkronizasyon alanı.' });
        return;
      }
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'user@timecoach.app');
      const data = req.body?.data;
      if (data === undefined) {
        res.status(400).json({ error: 'Kaydedilecek veri eksik.' });
        return;
      }
      if (JSON.stringify(data).length > 512_000) {
        res.status(413).json({ error: 'Veri boyutu sınırı aşıldı (maks 500 KB).' });
        return;
      }
      const saved = await upsertPowerSuiteStateDb(user.id, scope, data);
      res.json({ ok: true, data: saved });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Çalışma verisi kaydedilemedi.'),
      });
    }
  });

  // Web Push (VAPID) durumu & güvenli abonelik kaydı (gizli anahtarlar yalnızca ortam değişkenlerinden okunur)
  app.get('/api/push/status', requireAuth, async (req: AuthRequest, res) => {
    try {
      const publicKey = process.env.VAPID_PUBLIC_KEY?.trim() || '';
      const hasPrivateKey = Boolean(process.env.VAPID_PRIVATE_KEY?.trim());
      const configured = Boolean(publicKey && hasPrivateKey);
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'user@timecoach.app');
      const existing = await getPowerSuiteStateDb(user.id, 'push_subscriptions');
      const subs = Array.isArray(existing.data) ? existing.data : [];
      res.json({
        configured,
        publicKey: configured ? publicKey : null,
        subscriptionCount: subs.length,
      });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Bildirim durumu alınamadı.'),
      });
    }
  });

  app.post('/api/push/subscribe', requireAuth, async (req: AuthRequest, res) => {
    try {
      const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint.trim() : '';
      const p256dh = typeof req.body?.keys?.p256dh === 'string' ? req.body.keys.p256dh.trim() : '';
      const authKey = typeof req.body?.keys?.auth === 'string' ? req.body.keys.auth.trim() : '';
      if (!isSafePushEndpointUrl(endpoint) || p256dh.length < 16 || p256dh.length > 512 || authKey.length < 8 || authKey.length > 256) {
        res.status(400).json({ error: 'Geçersiz push abonelik bilgisi (HTTPS zorunludur).' });
        return;
      }
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'user@timecoach.app');
      const existing = await getPowerSuiteStateDb(user.id, 'push_subscriptions');
      const current = Array.isArray(existing.data)
        ? (existing.data as Array<{ endpoint?: string; keys?: { p256dh: string; auth: string }; createdAt?: string }>)
        : [];
      const next = [
        { endpoint, keys: { p256dh, auth: authKey }, createdAt: new Date().toISOString() },
        ...current.filter((item) => item?.endpoint !== endpoint),
      ].slice(0, 5);
      await upsertPowerSuiteStateDb(user.id, 'push_subscriptions', next);
      res.json({ ok: true, subscriptionCount: next.length });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Bildirim aboneliği kaydedilemedi.'),
      });
    }
  });

  app.delete('/api/push/subscribe', requireAuth, async (req: AuthRequest, res) => {
    try {
      const endpoint = typeof req.body?.endpoint === 'string' ? req.body.endpoint.trim() : '';
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'user@timecoach.app');
      const existing = await getPowerSuiteStateDb(user.id, 'push_subscriptions');
      const current = Array.isArray(existing.data)
        ? (existing.data as Array<{ endpoint?: string }>)
        : [];
      const next = endpoint ? current.filter((item) => item?.endpoint !== endpoint) : [];
      await upsertPowerSuiteStateDb(user.id, 'push_subscriptions', next);
      res.json({ ok: true, subscriptionCount: next.length });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Bildirim aboneliği kaldırılamadı.'),
      });
    }
  });

  app.get('/api/push/preferences', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'user@timecoach.app');
      const existing = await getPowerSuiteStateDb(user.id, 'push_preferences');
      const prefs = existing.data ? normalizePushPrefs(existing.data) : { ...DEFAULT_PUSH_PREFS };
      res.json({ prefs });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Bildirim tercihleri alınamadı.'),
      });
    }
  });

  app.put('/api/push/preferences', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'user@timecoach.app');
      const prefs = normalizePushPrefs(req.body);
      await upsertPowerSuiteStateDb(user.id, 'push_preferences', prefs);
      res.json({ ok: true, prefs });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Bildirim tercihleri kaydedilemedi.'),
      });
    }
  });

  app.post('/api/push/test', requireAuth, async (req: AuthRequest, res) => {
    try {
      const publicKey = process.env.VAPID_PUBLIC_KEY?.trim() || '';
      const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() || '';
      const subject = process.env.VAPID_SUBJECT?.trim() || 'mailto:destek@timecoach.app';
      if (!publicKey || !privateKey) {
        res.json({
          ok: false,
          configured: false,
          sentCount: 0,
          message: 'Sunucu VAPID anahtarları tanımlı olmadığı için yalnızca tarayıcı içi test bildirimi kullanılabilir.',
        });
        return;
      }

      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'user@timecoach.app');
      const prefsState = await getPowerSuiteStateDb(user.id, 'push_preferences');
      const prefs = prefsState.data ? normalizePushPrefs(prefsState.data) : { ...DEFAULT_PUSH_PREFS };
      const respectQuiet = req.body?.respectQuietHours === true;
      if (respectQuiet && isWithinQuietHours(new Date(), prefs)) {
        res.json({
          ok: true,
          configured: true,
          sentCount: 0,
          message: 'Sessiz saatler aktif olduğu için bildirim ertelendi.',
        });
        return;
      }

      const existing = await getPowerSuiteStateDb(user.id, 'push_subscriptions');
      const subs = Array.isArray(existing.data)
        ? (existing.data as Array<{
            endpoint: string;
            keys: { p256dh: string; auth: string };
            createdAt?: string;
          }>)
        : [];
      if (subs.length === 0) {
        res.json({
          ok: false,
          configured: true,
          sentCount: 0,
          message: 'Kayıtlı cihaz aboneliği bulunamadı. Önce “Bildirimleri Aç / Push Kaydını Yenile” düğmesine tıklayın.',
        });
        return;
      }

      webpush.setVapidDetails(subject, publicKey, privateKey);
      const payload = JSON.stringify({
        title: 'TimeCoach AI Test Bildirimi',
        body: 'Arka plan bildirim aboneliğin sorunsuz çalışıyor.',
        tag: `tc-test-${Date.now()}`,
      });

      let sentCount = 0;
      const retained: typeof subs = [];
      for (const sub of subs) {
        if (!sub?.endpoint || !isSafePushEndpointUrl(sub.endpoint) || !sub.keys?.p256dh || !sub.keys?.auth) {
          continue;
        }
        try {
          await webpush.sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } },
            payload,
            { TTL: 300 }
          );
          sentCount += 1;
          retained.push(sub);
        } catch (err: unknown) {
          const statusCode =
            typeof err === 'object' && err !== null && 'statusCode' in err
              ? Number((err as { statusCode?: number }).statusCode)
              : 0;
          // 404/410: süresi dolmuş abonelikleri temizle
          if (statusCode !== 404 && statusCode !== 410) {
            retained.push(sub);
          }
        }
      }

      if (retained.length !== subs.length) {
        await upsertPowerSuiteStateDb(user.id, 'push_subscriptions', retained);
      }

      res.json({
        ok: sentCount > 0,
        configured: true,
        sentCount,
        message:
          sentCount > 0
            ? `${sentCount} cihaza test bildirimi gönderildi.`
            : 'Test bildirimi gönderilemedi; abonelik yenilenmesi gerekebilir.',
      });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Test bildirimi gönderilemedi.'),
      });
    }
  });

  // Ortak Takım/Sınıf Odak Maratonu Hedefi (öğretmen/oda kurucusu ile üyeler arasında paylaşılır)
  app.get('/api/team-goals/:scopeKey', requireAuth, async (req: AuthRequest, res) => {
    try {
      const scopeKey = String(req.params.scopeKey ?? '').trim();
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'user@timecoach.app');
      let ownerUserId: number | null = null;
      if (scopeKey.startsWith('class_')) {
        const grupId = Number(scopeKey.slice(6));
        if (!Number.isInteger(grupId) || grupId <= 0) {
          res.status(400).json({ error: 'Geçersiz sınıf hedef anahtarı.' });
          return;
        }
        const groups = await listClassGroupsForUser(user.id, user.rol as UserRole);
        const match = groups.find((g) => g.grupId === grupId);
        if (!match) {
          res.status(404).json({ error: 'Sınıf grubu bulunamadı veya erişim yetkiniz yok.' });
          return;
        }
        ownerUserId = match.ogretmenUserId;
      } else if (scopeKey.startsWith('room_')) {
        const odaId = Number(scopeKey.slice(5));
        if (!Number.isInteger(odaId) || odaId <= 0) {
          res.status(400).json({ error: 'Geçersiz oda hedef anahtarı.' });
          return;
        }
        const rooms = await listMyFocusRooms(user.id);
        const match = rooms.find((r) => r.odaId === odaId);
        if (!match) {
          res.status(404).json({ error: 'Odak odası bulunamadı veya erişim yetkiniz yok.' });
          return;
        }
        ownerUserId = match.kurucuUserId;
      } else {
        res.status(400).json({ error: 'Geçersiz hedef kapsamı.' });
        return;
      }
      const state = await getPowerSuiteStateDb(ownerUserId, 'team_goals');
      const map =
        state.found && state.data && typeof state.data === 'object' && !Array.isArray(state.data)
          ? (state.data as Record<string, unknown>)
          : {};
      const goalHours = typeof map[scopeKey] === 'number' ? Number(map[scopeKey]) : null;
      res.json({ scopeKey, goalHours, found: goalHours !== null });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Takım hedefi alınamadı.'),
      });
    }
  });

  app.put('/api/team-goals/:scopeKey', requireAuth, async (req: AuthRequest, res) => {
    try {
      const scopeKey = String(req.params.scopeKey ?? '').trim();
      const rawHours = Number(req.body?.goalHours);
      if (!Number.isFinite(rawHours) || rawHours < 5 || rawHours > 500) {
        res.status(400).json({ error: 'Haftalık hedef 5 ile 500 saat arasında olmalıdır.' });
        return;
      }
      const goalHours = Math.round(rawHours);
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'user@timecoach.app');
      if (scopeKey.startsWith('class_')) {
        const grupId = Number(scopeKey.slice(6));
        const groups = await listClassGroupsForUser(user.id, user.rol as UserRole);
        const match = groups.find((g) => g.grupId === grupId);
        if (!match || match.ogretmenUserId !== user.id) {
          res.status(403).json({ error: 'Yalnızca sınıf öğretmeni ortak hedefi güncelleyebilir.' });
          return;
        }
      } else if (scopeKey.startsWith('room_')) {
        const odaId = Number(scopeKey.slice(5));
        const rooms = await listMyFocusRooms(user.id);
        const match = rooms.find((r) => r.odaId === odaId);
        if (!match || match.kurucuUserId !== user.id) {
          res.status(403).json({ error: 'Yalnızca oda kurucusu ortak hedefi güncelleyebilir.' });
          return;
        }
      } else {
        res.status(400).json({ error: 'Geçersiz hedef kapsamı.' });
        return;
      }
      const existing = await getPowerSuiteStateDb(user.id, 'team_goals');
      const currentMap =
        existing.found && existing.data && typeof existing.data === 'object' && !Array.isArray(existing.data)
          ? (existing.data as Record<string, number>)
          : {};
      const nextMap = { ...currentMap, [scopeKey]: goalHours };
      await upsertPowerSuiteStateDb(user.id, 'team_goals', nextMap);
      res.json({ ok: true, scopeKey, goalHours });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Takım hedefi kaydedilemedi.'),
      });
    }
  });

  // Haftalık Anonim Sınıf Nabzı (öğrenci üye kimliği saklanmadan öğretmen grubunun nabız havuzuna eklenir)
  const PULSE_WEEK_KEY_RE = /^\d{4}-W\d{2}$/;
  const currentIsoWeekKeyServer = () => {
    const d = new Date();
    const utc = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    const dayNum = utc.getUTCDay() || 7;
    utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
    return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
  };

  app.get('/api/class-pulse/:grupId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const grupId = Number(req.params.grupId);
      if (!Number.isInteger(grupId) || grupId <= 0) {
        res.status(400).json({ error: 'Geçersiz sınıf kimliği.' });
        return;
      }
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'user@timecoach.app');
      if (!enforceRole(user.rol, ['ogretmen'], res)) return;
      const groups = await listClassGroupsForUser(user.id, user.rol as UserRole);
      const match = groups.find((g) => g.grupId === grupId && g.ogretmenUserId === user.id);
      if (!match) {
        res.status(404).json({ error: 'Sınıf grubu bulunamadı veya erişim yetkiniz yok.' });
        return;
      }
      const classKey = `class_${grupId}`;
      const state = await getPowerSuiteStateDb(match.ogretmenUserId, 'class_pulse_polls');
      const allEntries = Array.isArray(state.data) ? state.data : [];
      const entries = allEntries
        .filter(
          (item): item is Record<string, unknown> =>
            Boolean(item && typeof item === 'object' && (item as Record<string, unknown>).classKey === classKey)
        )
        .map((item) => ({
          id: String(item.id ?? ''),
          weekKey: String(item.weekKey ?? ''),
          classKey,
          understanding: Number(item.understanding ?? 3),
          workload: Number(item.workload ?? 3),
          stress: Number(item.stress ?? 3),
          comment: typeof item.comment === 'string' && item.comment.trim() ? item.comment.trim().slice(0, 240) : undefined,
          createdAt: String(item.createdAt ?? ''),
        }));
      res.json({ grupId, classKey, entries });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Sınıf nabız verileri alınamadı.'),
      });
    }
  });

  app.post('/api/class-pulse/:grupId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const grupId = Number(req.params.grupId);
      if (!Number.isInteger(grupId) || grupId <= 0) {
        res.status(400).json({ error: 'Geçersiz sınıf kimliği.' });
        return;
      }
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'user@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci'], res)) return;
      const groups = await listClassGroupsForUser(user.id, user.rol as UserRole);
      const match = groups.find((g) => g.grupId === grupId);
      if (!match) {
        res.status(404).json({ error: 'Bu sınıf grubunun üyesi değilsiniz.' });
        return;
      }
      const clamp15 = (raw: unknown) => {
        const num = Number(raw);
        if (!Number.isFinite(num)) return null;
        return Math.max(1, Math.min(5, Math.round(num)));
      };
      const understanding = clamp15(req.body?.understanding);
      const workload = clamp15(req.body?.workload);
      const stress = clamp15(req.body?.stress);
      if (understanding === null || workload === null || stress === null) {
        res.status(400).json({ error: 'Lütfen 1 ile 5 arasında geçerli puanlar seçin.' });
        return;
      }
      const rawWeek = typeof req.body?.weekKey === 'string' ? req.body.weekKey.trim() : '';
      const weekKey = PULSE_WEEK_KEY_RE.test(rawWeek) ? rawWeek : currentIsoWeekKeyServer();
      const rawComment = typeof req.body?.comment === 'string' ? req.body.comment : '';
      const cleanComment = rawComment.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 240);
      const classKey = `class_${grupId}`;
      const existing = await getPowerSuiteStateDb(match.ogretmenUserId, 'class_pulse_polls');
      const current = Array.isArray(existing.data) ? existing.data : [];
      // Anonimlik gereği kullanıcı kimliği, e-posta veya ad-soyad kesinlikle saklanmaz.
      const entry = {
        id: `pulse-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        weekKey,
        classKey,
        understanding,
        workload,
        stress,
        comment: cleanComment || undefined,
        createdAt: new Date().toISOString(),
      };
      const next = [...current, entry].slice(-200);
      await upsertPowerSuiteStateDb(match.ogretmenUserId, 'class_pulse_polls', next);
      res.status(201).json({ ok: true, weekKey });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Anonim sınıf nabzı kaydedilemedi.'),
      });
    }
  });

  // Sınıfın En Çok Takıldığı Konular (İsimsiz toplu ders gündemi — yalnızca sınıf öğretmeni görür)
  app.get('/api/teacher/class-common-traps/:grupId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const grupId = Number(req.params.grupId);
      if (!Number.isInteger(grupId) || grupId <= 0) {
        res.status(400).json({ error: 'Geçersiz sınıf kimliği.' });
        return;
      }
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'user@timecoach.app');
      if (!enforceRole(user.rol, ['ogretmen'], res)) return;
      const groups = await listClassGroupsForUser(user.id, 'ogretmen');
      const match = groups.find((g) => g.grupId === grupId && g.ogretmenUserId === user.id);
      if (!match) {
        res.status(404).json({ error: 'Sınıf grubu bulunamadı veya erişim yetkiniz yok.' });
        return;
      }
      const memberIds = (match.uyeler ?? []).map((u) => u.userId).slice(0, 60);
      const toolkits = await Promise.all(memberIds.map((sid) => getUserAcademicToolkit(sid)));
      const allCards = toolkits.flatMap((tk) =>
        (tk?.mistakeCards ?? []).map((c) => ({
          dersAdi: c.dersAdi,
          konu: c.konu,
          stage: c.stage,
        }))
      );
      const topics = aggregateClassCommonTraps(allCards, 8);
      res.json({
        grupId,
        studentCount: memberIds.length,
        totalMistakeCount: allCards.length,
        topics,
      });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Sınıf sık takılan konu özeti alınamadı.'),
      });
    }
  });

  // Sınıf İçi Anonim Takım Sprinti (5 Dk Bayrak Yarışı — öğrenci kimliği gizli, salt Takım A/B skoru)
  const hashSprintParticipant = (userId: number, sprintId: string) =>
    crypto.createHash('sha256').update(`${sprintId}:${userId}`).digest('hex').slice(0, 20);

  app.get('/api/class-sprint/:grupId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const grupId = Number(req.params.grupId);
      if (!Number.isInteger(grupId) || grupId <= 0) {
        res.status(400).json({ error: 'Geçersiz sınıf kimliği.' });
        return;
      }
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'user@timecoach.app');
      if (!enforceRole(user.rol, ['ogretmen', 'ogrenci'], res)) return;
      const groups = await listClassGroupsForUser(user.id, user.rol as UserRole);
      const match = groups.find((g) => g.grupId === grupId);
      if (!match) {
        res.status(404).json({ error: 'Sınıf grubu bulunamadı veya erişim yetkiniz yok.' });
        return;
      }
      const state = await getPowerSuiteStateDb(match.ogretmenUserId, 'class_team_sprints');
      const mapObj =
        state.data && typeof state.data === 'object' && !Array.isArray(state.data)
          ? (state.data as Record<string, unknown>)
          : {};
      const rawSprint = mapObj[String(grupId)] as Record<string, unknown> | undefined;
      if (!rawSprint || typeof rawSprint !== 'object') {
        res.json({ sprint: null });
        return;
      }
      const sprintId = String(rawSprint.sprintId ?? '');
      const submittedHashes = Array.isArray(rawSprint.submittedHashes)
        ? (rawSprint.submittedHashes as string[])
        : [];
      const myHash = user.rol === 'ogrenci' ? hashSprintParticipant(user.id, sprintId) : null;
      const teamARaw = (rawSprint.teamA as Record<string, unknown> | undefined) ?? {};
      const teamBRaw = (rawSprint.teamB as Record<string, unknown> | undefined) ?? {};
      res.json({
        sprint: {
          sprintId,
          grupId,
          topicId: String(rawSprint.topicId ?? ''),
          dersAdi: String(rawSprint.dersAdi ?? ''),
          konu: String(rawSprint.konu ?? ''),
          durationMin: Number(rawSprint.durationMin ?? 5),
          startedAt: String(rawSprint.startedAt ?? ''),
          endsAt: String(rawSprint.endsAt ?? ''),
          teamA: {
            score: Number(teamARaw.score ?? 0),
            submissions: Number(teamARaw.submissions ?? 0),
          },
          teamB: {
            score: Number(teamBRaw.score ?? 0),
            submissions: Number(teamBRaw.submissions ?? 0),
          },
          ...(user.rol === 'ogrenci'
            ? {
                myTeam: assignAnonymousTeam(user.id),
                alreadySubmitted: Boolean(myHash && submittedHashes.includes(myHash)),
              }
            : {}),
        },
      });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Takım sprinti bilgisi alınamadı.'),
      });
    }
  });

  app.post('/api/class-sprint/:grupId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const grupId = Number(req.params.grupId);
      if (!Number.isInteger(grupId) || grupId <= 0) {
        res.status(400).json({ error: 'Geçersiz sınıf kimliği.' });
        return;
      }
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'user@timecoach.app');
      if (!enforceRole(user.rol, ['ogretmen'], res)) return;
      const groups = await listClassGroupsForUser(user.id, 'ogretmen');
      const match = groups.find((g) => g.grupId === grupId && g.ogretmenUserId === user.id);
      if (!match) {
        res.status(404).json({ error: 'Sınıf grubu bulunamadı veya erişim yetkiniz yok.' });
        return;
      }
      const rawTopicId = typeof req.body?.topicId === 'string' ? req.body.topicId.trim() : '';
      const matchedTopic =
        CLASS_SPRINT_TOPICS.find((t) => t.id === rawTopicId) ?? CLASS_SPRINT_TOPICS[0];
      const rawDuration = Number(req.body?.durationMin);
      const durationMin = Number.isFinite(rawDuration)
        ? Math.max(2, Math.min(15, Math.round(rawDuration)))
        : 5;
      const now = new Date();
      const endsAt = new Date(now.getTime() + durationMin * 60_000);
      const sprintRecord = {
        sprintId: `sprint-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        grupId,
        topicId: matchedTopic.id,
        dersAdi: matchedTopic.dersAdi,
        konu: matchedTopic.konu,
        durationMin,
        startedAt: now.toISOString(),
        endsAt: endsAt.toISOString(),
        teamA: { score: 0, submissions: 0 },
        teamB: { score: 0, submissions: 0 },
        submittedHashes: [] as string[],
      };

      const existing = await getPowerSuiteStateDb(match.ogretmenUserId, 'class_team_sprints');
      const mapObj =
        existing.data && typeof existing.data === 'object' && !Array.isArray(existing.data)
          ? { ...(existing.data as Record<string, unknown>) }
          : {};
      mapObj[String(grupId)] = sprintRecord;
      await upsertPowerSuiteStateDb(match.ogretmenUserId, 'class_team_sprints', mapObj);

      const { submittedHashes: _omit, ...publicSprint } = sprintRecord;
      const memberIds = (match.uyeler ?? []).map((m) => m.userId);
      emitToUsers(
        Array.from(new Set([match.ogretmenUserId, ...memberIds])),
        { type: 'class_sprint:updated', payload: { grupId, sprint: publicSprint } }
      );
      res.status(201).json({ sprint: publicSprint });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Takım sprinti başlatılamadı.'),
      });
    }
  });

  app.post('/api/class-sprint/:grupId/submit', requireAuth, async (req: AuthRequest, res) => {
    try {
      const grupId = Number(req.params.grupId);
      if (!Number.isInteger(grupId) || grupId <= 0) {
        res.status(400).json({ error: 'Geçersiz sınıf kimliği.' });
        return;
      }
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'user@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci'], res)) return;
      const groups = await listClassGroupsForUser(user.id, 'ogrenci');
      const match = groups.find((g) => g.grupId === grupId);
      if (!match) {
        res.status(404).json({ error: 'Bu sınıf grubunun üyesi değilsiniz.' });
        return;
      }
      const existing = await getPowerSuiteStateDb(match.ogretmenUserId, 'class_team_sprints');
      const mapObj =
        existing.data && typeof existing.data === 'object' && !Array.isArray(existing.data)
          ? { ...(existing.data as Record<string, unknown>) }
          : {};
      const current = mapObj[String(grupId)] as Record<string, unknown> | undefined;
      if (!current || typeof current !== 'object') {
        res.status(404).json({ error: 'Bu sınıf için aktif takım sprinti bulunamadı.' });
        return;
      }
      const sprintId = String(current.sprintId ?? '');
      if (typeof req.body?.sprintId === 'string' && req.body.sprintId.trim() !== sprintId) {
        res.status(409).json({ error: 'Yeni bir sprint turu başlatıldı, lütfen sayfayı yenileyin.' });
        return;
      }
      const submittedHashes = Array.isArray(current.submittedHashes)
        ? [...(current.submittedHashes as string[])]
        : [];
      const myHash = hashSprintParticipant(user.id, sprintId);
      const myTeam = assignAnonymousTeam(user.id);
      if (submittedHashes.includes(myHash)) {
        res.status(409).json({ error: 'Bu sprint turuna zaten katkı yaptın.' });
        return;
      }
      const correctCount = Number(req.body?.correctCount ?? 0);
      const elapsedSec = Number(req.body?.elapsedSec ?? 60);
      const earnedPoints = computeSprintSubmissionPoints(correctCount, elapsedSec);

      const teamARaw = (current.teamA as Record<string, unknown> | undefined) ?? {};
      const teamBRaw = (current.teamB as Record<string, unknown> | undefined) ?? {};
      const nextTeamA = {
        score: Number(teamARaw.score ?? 0) + (myTeam === 'A' ? earnedPoints : 0),
        submissions: Number(teamARaw.submissions ?? 0) + (myTeam === 'A' ? 1 : 0),
      };
      const nextTeamB = {
        score: Number(teamBRaw.score ?? 0) + (myTeam === 'B' ? earnedPoints : 0),
        submissions: Number(teamBRaw.submissions ?? 0) + (myTeam === 'B' ? 1 : 0),
      };
      submittedHashes.push(myHash);

      const updatedRecord = {
        ...current,
        teamA: nextTeamA,
        teamB: nextTeamB,
        submittedHashes: submittedHashes.slice(-200),
      };
      mapObj[String(grupId)] = updatedRecord;
      await upsertPowerSuiteStateDb(match.ogretmenUserId, 'class_team_sprints', mapObj);

      const publicSprintPayload = {
        sprintId,
        grupId,
        topicId: String(current.topicId ?? ''),
        dersAdi: String(current.dersAdi ?? ''),
        konu: String(current.konu ?? ''),
        durationMin: Number(current.durationMin ?? 5),
        startedAt: String(current.startedAt ?? ''),
        endsAt: String(current.endsAt ?? ''),
        teamA: nextTeamA,
        teamB: nextTeamB,
      };
      const memberIds = (match.uyeler ?? []).map((m) => m.userId);
      emitToUsers(
        Array.from(new Set([match.ogretmenUserId, ...memberIds])),
        { type: 'class_sprint:updated', payload: { grupId, sprint: publicSprintPayload } }
      );

      res.status(200).json({
        team: myTeam,
        earnedPoints,
        sprint: {
          ...publicSprintPayload,
          myTeam,
          alreadySubmitted: true,
        },
      });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Takım sprinti skoru kaydedilemedi.'),
      });
    }
  });

  // Veli–Öğretmen 15 dk Randevu & Müsaitlik Slotları (Çoklu Cihaz)
  app.get('/api/appointments/availability', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'user@timecoach.app');
      if (!enforceRole(user.rol, ['veli', 'ogretmen'], res)) return;
      const slots = await getTeacherAvailabilityForUserDb(user);
      res.json({ slots });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Müsaitlik bilgisi alınamadı.'),
      });
    }
  });

  app.put('/api/appointments/availability', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'user@timecoach.app');
      if (!enforceRole(user.rol, ['ogretmen'], res)) return;
      const rawSlots = Array.isArray(req.body?.slots) ? req.body.slots : [];
      const sanitized = rawSlots
        .slice(0, 40)
        .map((s: Record<string, unknown>, idx: number) => ({
          id: typeof s?.id === 'string' && s.id.trim() ? s.id.trim().slice(0, 64) : `slot-${idx}`,
          dayOfWeek: Math.max(0, Math.min(6, Math.round(Number(s?.dayOfWeek) || 0))),
          time:
            typeof s?.time === 'string' && /^\d{2}:\d{2}$/.test(s.time.trim())
              ? s.time.trim()
              : '16:30',
        }));
      await upsertPowerSuiteStateDb(user.id, 'teacher_availability', sanitized);
      res.json({ ok: true, slots: sanitized });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Müsaitlik slotları kaydedilemedi.'),
      });
    }
  });

  app.get('/api/appointments', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'user@timecoach.app');
      if (!enforceRole(user.rol, ['veli', 'ogretmen'], res)) return;
      const appointments = await listAppointmentsForUserDb(user);
      res.json({ appointments });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Görüşme talepleri alınamadı.'),
      });
    }
  });

  app.post('/api/appointments', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'user@timecoach.app');
      if (!enforceRole(user.rol, ['veli'], res)) return;
      const date = typeof req.body?.date === 'string' ? req.body.date.trim() : '';
      const time = typeof req.body?.time === 'string' ? req.body.time.trim() : '';
      const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim().slice(0, 280) : '';
      const studentName =
        typeof req.body?.studentName === 'string' ? req.body.studentName.trim().slice(0, 120) : '';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time) || !topic) {
        res.status(400).json({ error: 'Geçerli tarih, saat ve görüşme konusu gerekli.' });
        return;
      }

      const rawStudentId = Number(req.body?.studentId);
      let studentUserId: number | null = null;
      if (Number.isInteger(rawStudentId) && rawStudentId > 0) {
        const linked = await isParentLinkedToStudent(user.id, rawStudentId);
        if (!linked) {
          res.status(403).json({ error: 'Yalnızca bağlı olduğunuz öğrenci için talep açabilirsiniz.' });
          return;
        }
        studentUserId = rawStudentId;
      }

      const appointment = await createAppointmentDb({
        appointmentId: `apt-${crypto.randomUUID()}`,
        studentUserId,
        studentName: studentName || 'Öğrenci',
        parentUserId: user.id,
        parentName: user.adSoyad || 'Veli',
        teacherUserId: null,
        date,
        time,
        topic,
      });
      res.status(201).json({ appointment });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Görüşme talebi oluşturulamadı.'),
      });
    }
  });

  app.patch('/api/appointments/:appointmentId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'user@timecoach.app');
      if (!enforceRole(user.rol, ['ogretmen'], res)) return;
      const status = req.body?.status;
      if (status !== 'onaylandi' && status !== 'reddedildi') {
        res.status(400).json({ error: 'Geçersiz randevu durumu.' });
        return;
      }
      const teacherNote =
        typeof req.body?.teacherNote === 'string'
          ? req.body.teacherNote.trim().slice(0, 240)
          : null;
      const updated = await updateAppointmentStatusDb({
        appointmentId: String(req.params.appointmentId ?? '').trim(),
        teacherUserId: user.id,
        status,
        teacherNote,
      });
      if (!updated) {
        res.status(404).json({ error: 'Görüşme talebi bulunamadı.' });
        return;
      }
      if (updated === 'forbidden') {
        res.status(403).json({ error: 'Bu görüşme talebini güncelleme yetkiniz yok.' });
        return;
      }
      res.json({ appointment: updated });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Görüşme talebi güncellenemedi.'),
      });
    }
  });

  // Aile Ödül Havuzu, Veli Tebrikleri, XP Liderliği, Dikkat Telemetrisi & Onay Tercihi Senkronizasyonu
  app.get('/api/v2/family-state', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'user@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci', 'veli'], res)) return;

      let targetStudentId: number | null = user.rol === 'ogrenci' ? user.id : null;
      if (user.rol === 'veli') {
        const requested = Number(req.query.ogrenciUserId);
        if (Number.isInteger(requested) && requested > 0) {
          const linked = await isParentLinkedToStudent(user.id, requested);
          if (!linked) {
            res.status(403).json({ error: 'Yalnızca bağlı olduğunuz öğrencinin verilerini görebilirsiniz.' });
            return;
          }
          targetStudentId = requested;
        } else {
          targetStudentId = await getPrimaryStudentIdForParent(user.id);
        }
      }

      if (!targetStudentId) {
        res.json({ state: { requireParentFocusApproval: true } });
        return;
      }

      const state = await getStudentV2FamilyState(targetStudentId);
      res.json({ studentUserId: targetStudentId, state });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Aile verileri okunamadı.'),
      });
    }
  });

  app.put('/api/v2/family-state', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'user@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci', 'veli'], res)) return;

      const body = (req.body ?? {}) as {
        ogrenciUserId?: number;
        state?: Record<string, unknown>;
      };
      let targetStudentId: number | null = user.rol === 'ogrenci' ? user.id : null;
      if (user.rol === 'veli') {
        const requested = Number(body.ogrenciUserId);
        if (Number.isInteger(requested) && requested > 0) {
          const linked = await isParentLinkedToStudent(user.id, requested);
          if (!linked) {
            res.status(403).json({ error: 'Yalnızca bağlı olduğunuz öğrencinin verilerini güncelleyebilirsiniz.' });
            return;
          }
          targetStudentId = requested;
        } else {
          targetStudentId = await getPrimaryStudentIdForParent(user.id);
        }
      }

      if (!targetStudentId) {
        res.status(400).json({ error: 'Bağlı öğrenci hesabı bulunamadı.' });
        return;
      }

      const patchSource =
        body.state && typeof body.state === 'object'
          ? body.state
          : (body as Record<string, unknown>);
      const saved = await upsertStudentV2FamilyState(targetStudentId, patchSource);

      const linkedParents = await getLinkedParentIdsForStudent(targetStudentId);
      const notifyIds = [targetStudentId, ...linkedParents].filter((id) => id !== user.id);
      if (notifyIds.length > 0) {
        emitToUsers(notifyIds, {
          type: 'v2:updated',
          payload: { studentUserId: targetStudentId, state: saved },
        });
      }

      res.json({ studentUserId: targetStudentId, state: saved });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Aile verileri kaydedilemedi.'),
      });
    }
  });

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

  // Yedekten Geri Yükle (JSON Import): yalnızca kullanıcının kendi güvenli tercihlerini, bloklarını ve allowlist araç verilerini geri yükler
  app.post('/api/me/import', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? 'ogrenci@timecoach.app';
      const user = await getOrCreateUser(uid, email);

      const validation = validateBackupImportPayload(req.body?.backup ?? req.body);
      if (!validation.ok) {
        res.status(400).json({ error: validation.error });
        return;
      }

      const prefPayload: {
        sinifDuzeyi?: string;
        hedefSinav?: string;
        gunlukHedefDk?: number;
        oturumSuresiDk?: number;
        molaSuresiDk?: number;
      } = {};
      if (validation.preferences.sinifDuzeyi) {
        prefPayload.sinifDuzeyi = validation.preferences.sinifDuzeyi;
      }
      if (validation.preferences.hedefSinav) {
        prefPayload.hedefSinav = validation.preferences.hedefSinav;
      }
      if (typeof validation.preferences.gunlukHedefDk === 'number') {
        prefPayload.gunlukHedefDk = validation.preferences.gunlukHedefDk;
      }
      if (typeof validation.preferences.odakSuresiDk === 'number') {
        prefPayload.oturumSuresiDk = validation.preferences.odakSuresiDk;
      }
      if (typeof validation.preferences.molaSuresiDk === 'number') {
        prefPayload.molaSuresiDk = validation.preferences.molaSuresiDk;
      }

      let updatedPrefs = false;
      if (Object.keys(prefPayload).length > 0) {
        await updateUserProfile(uid, prefPayload);
        updatedPrefs = true;
      }

      const existingWorkspace = await getUserWorkspaceData(user.id);
      const existingBlockKeys = new Set(
        existingWorkspace.blocks.map(
          (b) => `${b.dersAdi.trim().toLocaleLowerCase('tr-TR')}|${new Date(b.baslangicZamani).toISOString()}`
        )
      );

      const maxImportBlocks = 60;
      const truncatedBlocksCount = Math.max(0, validation.studyBlocks.length - maxImportBlocks);
      let restoredBlocksCount = 0;
      let skippedDuplicateBlocksCount = 0;
      for (const blk of validation.studyBlocks.slice(0, maxImportBlocks)) {
        const key = `${blk.dersAdi.trim().toLocaleLowerCase('tr-TR')}|${new Date(blk.baslangicZamani).toISOString()}`;
        if (existingBlockKeys.has(key)) {
          skippedDuplicateBlocksCount += 1;
          continue;
        }
        await createSingleBlock(user.id, {
          dersAdi: blk.dersAdi,
          konuNotu: blk.konuNotu ?? '',
          baslangicZamani: blk.baslangicZamani,
          sureDk: blk.sureDk,
          molaDk: blk.molaDk,
          durum: blk.durum,
          kaynak: 'manuel',
        });
        existingBlockKeys.add(key);
        restoredBlocksCount += 1;
      }

      let restoredScopesCount = 0;
      for (const [scope, data] of Object.entries(validation.powerSuiteScopes)) {
        if (!ALLOWED_POWER_SUITE_SCOPES.has(scope)) continue;
        await upsertPowerSuiteStateDb(user.id, scope, data);
        restoredScopesCount += 1;
      }

      res.json({
        ok: true,
        updatedPrefs,
        restoredBlocksCount,
        skippedDuplicateBlocksCount,
        truncatedBlocksCount,
        restoredScopesCount,
        droppedFieldsCount: validation.droppedFieldsCount,
      });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Yedek geri yüklenemedi.'),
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

      const rawAvailability =
        req.body?.haftalikMusaitlik ?? user.haftalikMusaitlik ?? DEFAULT_AVAILABILITY;
      const availability = {
        ...rawAvailability,
        ...(Array.isArray(rawAvailability?.sabitBloklar)
          ? { sabitBloklar: sanitizeRecurringFixedSlots(rawAvailability.sabitBloklar) }
          : {}),
      };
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

      const smartBalance = req.body?.smartBalance === true;
      const [academicState, v2Family] = await Promise.all([
        smartBalance ? getUserAcademicToolkit(user.id) : Promise.resolve(null),
        getStudentV2FamilyState(user.id),
      ]);
      const smartBoost = smartBalance
        ? buildSmartBoostFromAcademicState(academicState)
        : undefined;

      const drafts = generateWeeklySchedule({
        availability,
        gunlukHedefDk,
        oturumSuresiDk,
        molaSuresiDk,
        includePastDays: false,
        smartBoost,
        extraBusyWindows: v2Family?.familyBusyWindows ?? [],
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
      const validStatuses = new Set(['bekliyor', 'tamamlandi', 'atlandi', 'kurtarildi']);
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
        molaVerilenDk,
        engellenenUygulamaSayisi,
        kesintiNedeni,
        completed,
        timeoutApprovalIstekId,
      } = req.body ?? {};

      if (!Number.isInteger(Number(blockId))) {
        res.status(400).json({ error: 'Geçerli bir blockId gereklidir.' });
        return;
      }

      const [linkedParents, v2State] = await Promise.all([
        getLinkedParentIdsForStudent(user.id),
        getStudentV2FamilyState(user.id),
      ]);
      const requireApprovalOnServer =
        v2State.requireParentFocusApproval !== false &&
        req.body?.requireParentApproval !== false;
      if (
        linkedParents.length > 0 &&
        requireApprovalOnServer &&
        (!completed || req.body?.requireParentApproval === true)
      ) {
        // Veli bağlıyken kapatma/tamamlama onayı gerekiyorsa doğrudan veli onayına düşer
        const request = await createFocusApprovalRequest({
          ogrenciUserId: user.id,
          blockId: Number(blockId),
          hedefSureDk: Math.max(1, Number(hedefSureDk || 50)),
          gerceklesenSure: Math.max(0, Number(gerceklesenSure || 0)),
          gerceklesenSaniye: Math.max(0, Number(gerceklesenSaniye || 0)),
          molaVerilenDk: Math.max(0, Number(molaVerilenDk || 0)),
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
        res.status(202).json({
          requiresParentApproval: true,
          approvalRequest: request,
        });
        return;
      }

      let expiredApproval: Awaited<ReturnType<typeof expireFocusApprovalRequestOnTimeout>> = null;
      if (completed && Number.isInteger(Number(timeoutApprovalIstekId))) {
        expiredApproval = await expireFocusApprovalRequestOnTimeout({
          studentUserId: user.id,
          istekId: Number(timeoutApprovalIstekId),
        });
      }

      const result = await recordFocusSession({
        userId: user.id,
        blockId: Number(blockId),
        hedefSureDk: Math.max(1, Number(hedefSureDk || 50)),
        gerceklesenSure: Math.max(0, Number(gerceklesenSure || 0)),
        gerceklesenSaniye: Math.max(0, Number(gerceklesenSaniye || 0)),
        molaVerilenDk: Math.max(0, Number(molaVerilenDk || 0)),
        engellenenUygulamaSayisi: Math.max(0, Number(engellenenUygulamaSayisi || 0)),
        kesintiNedeni: typeof kesintiNedeni === 'string' ? kesintiNedeni : null,
        veliOnayDurumu: expiredApproval
          ? 'onay_gerekmiyor'
          : linkedParents.length > 0
          ? 'onaylandi'
          : 'onay_gerekmiyor',
        markCompleted: Boolean(completed),
      });

      if (!result) {
        res.status(404).json({ error: 'İlişkili çalışma bloğu bulunamadı.' });
        return;
      }

      if (expiredApproval && linkedParents.length > 0) {
        emitToUsers(linkedParents, {
          type: 'focus:approval-expired',
          payload: { istekId: expiredApproval.istekId, expiredApproval },
        });
      }

      res.status(201).json({
        session: serializeSession(result.session),
        block: serializeBlock(result.block),
        expiredApproval,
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
        molaVerilenDk,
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
        molaVerilenDk: Math.max(0, Number(molaVerilenDk || 0)),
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
      const [requests, history] = await Promise.all([
        listPendingFocusApprovalsForStudent(user.id),
        listRecentFocusApprovalHistoryForStudent(user.id),
      ]);
      res.json({ requests, history });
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
      const [requests, history] = await Promise.all([
        listPendingFocusApprovalsForParent(user.id),
        listFocusApprovalHistoryForParent(user.id),
      ]);
      res.json({ requests, history });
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
          blockId: outcome.request.blockId,
          dersAdi: outcome.recorded?.block?.dersAdi ?? undefined,
          decision,
          veliNotu: outcome.request.veliNotu,
          yanitlanmaZamani: outcome.request.yanitlanmaZamani
            ? outcome.request.yanitlanmaZamani.toISOString()
            : new Date().toISOString(),
          session: outcome.recorded ? serializeSession(outcome.recorded.session) : null,
          block: outcome.recorded ? serializeBlock(outcome.recorded.block) : null,
        },
      });

      const [requests, history, students] = await Promise.all([
        listPendingFocusApprovalsForParent(user.id),
        listFocusApprovalHistoryForParent(user.id),
        getLinkedStudentsForParent(user.id),
      ]);
      res.json({ requests, history, students, decision });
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
      const rawApiKey = typeof req.body?.apiKey === 'string' ? req.body.apiKey : '';
      const useServerKey = req.body?.useServerKey === true;
      const model = typeof req.body?.model === 'string' ? req.body.model : null;

      if (!saglayici || !VALID_PROVIDERS.includes(saglayici)) {
        res.status(400).json({ ok: false, message: 'Geçersiz sağlayıcı seçimi.' });
        return;
      }

      let effectiveKey = rawApiKey.trim();
      if (saglayici === 'gemini' && useServerKey && !effectiveKey) {
        const serverKey = getConfiguredServerGeminiKey();
        if (!serverKey) {
          res.status(400).json({
            ok: false,
            message: 'Sunucuda hazır Gemini API anahtarı yapılandırılmamış ❌',
          });
          return;
        }
        effectiveKey = serverKey;
      }

      if (!effectiveKey || effectiveKey.length < 6) {
        res.status(400).json({ ok: false, message: 'Bağlantı başarısız, anahtarı kontrol edin ❌' });
        return;
      }

      const result = await testProviderConnection({ provider: saglayici, apiKey: effectiveKey, model });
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
      const rawApiKey = typeof req.body?.apiKey === 'string' ? req.body.apiKey : '';
      const useServerKey = req.body?.useServerKey === true;
      const seciliModel = typeof req.body?.seciliModel === 'string' ? req.body.seciliModel : null;

      if (!saglayici || !VALID_PROVIDERS.includes(saglayici)) {
        res.status(400).json({ error: 'Geçerli bir AI sağlayıcı seçin (nvidia, gemini, groq veya evren).' });
        return;
      }

      let storedKey = rawApiKey.trim();
      if (saglayici === 'gemini' && useServerKey && !storedKey) {
        if (!getConfiguredServerGeminiKey()) {
          res.status(400).json({ error: 'Sunucuda hazır Gemini bağlantısı yapılandırılmamış.' });
          return;
        }
        storedKey = SERVER_GEMINI_SENTINEL;
      } else if (storedKey.length < 8) {
        res.status(400).json({ error: 'Geçerli bir API anahtarı girin.' });
        return;
      }

      await saveUserApiConnection({
        userId: user.id,
        saglayici,
        rawApiKey: storedKey,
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
      const activeProvider = resolveEffectiveConnection(
        await getActiveDecryptedApiConnection(user.id),
        req.body
      );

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
      const { text: message, modelUsed } = await generateWithUserProviderDetailed({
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
        modelUsed,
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
      const activeProvider = resolveEffectiveConnection(
        await getActiveDecryptedApiConnection(user.id),
        req.body
      );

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

      const { text: raw, modelUsed } = await generateWithUserProviderDetailed({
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
        modelUsed,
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
      const activeProvider = resolveEffectiveConnection(
        await getActiveDecryptedApiConnection(user.id),
        req.body
      );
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

      const { text: answer, modelUsed } = await generateWithUserProviderDetailed({
        provider: activeProvider.saglayici,
        model: activeProvider.seciliModel,
        apiKey: activeProvider.apiKey,
        systemInstruction: `Sen lise öğrencisinin odak oturumundaki sabırlı ders koçusun (${subject}). Soruyu adım adım, net ve öğretici biçimde Türkçe açıkla; cevabı doğrudan vermek yerine mantığını kavrat.`,
        userPrompt: question || 'Eklenen görsel/PDF içindeki soruyu adım adım açıkla.',
        media: mediaPayload,
      });

      // Gizlilik: mediaPayload yalnızca bellek içi işlem gördü, hiçbir yere yazılmadan serbest bırakılır.
      mediaPayload = null;
      res.json({ answer, modelUsed });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Soru yanıtlanamadı.';
      res.status(502).json({ error: msg });
    }
  });

  // Özellik 2: Fotoğraftan Otomatik Yanlış Kutusu Kartı Çıkarımı (Oturumlu + Demo Önizleme)
  app.post('/api/coach/extract-mistake', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogrenci@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci'], res)) return;

      const hintText = typeof req.body?.hintText === 'string' ? req.body.hintText.trim().slice(0, 400) : '';
      const fileName = typeof req.body?.fileName === 'string' ? req.body.fileName.trim().slice(0, 120) : '';
      const mediaMime = req.body?.mediaMimeType;
      const mediaBase64 = req.body?.mediaBase64;

      let mediaPayload: { mimeType: string; base64Data: string } | null = null;
      if (typeof mediaBase64 === 'string' && mediaBase64.length > 0) {
        if (typeof mediaMime !== 'string' || !SAFE_MEDIA_MIMES.has(mediaMime)) {
          res.status(400).json({ error: 'Yalnızca JPEG, PNG, WebP veya PDF dosyaları desteklenir.' });
          return;
        }
        if (mediaBase64.length > 4_000_000) {
          res.status(400).json({ error: 'Dosya boyutu çok büyük (en fazla ~2.8 MB).' });
          return;
        }
        mediaPayload = { mimeType: mediaMime, base64Data: mediaBase64 };
      }

      if (!hintText && !mediaPayload) {
        res.status(400).json({ error: 'Analiz için soru görseli veya açıklama metni ekleyin.' });
        return;
      }

      const activeProvider = resolveEffectiveConnection(
        await getActiveDecryptedApiConnection(user.id),
        req.body
      );

      if (!activeProvider) {
        const heuristic = buildHeuristicMistakeExtractionFromHint({
          hintText,
          fileName,
          sinifDuzeyi: user.sinifDuzeyi,
          hedefSinav: user.hedefSinav,
        });
        res.json({ extraction: heuristic });
        return;
      }

      const rate = checkAndIncrementDailyLimit(`user:${user.id}`);
      if (!rate.allowed) {
        res.status(429).json({ error: 'Günlük AI kullanım limitine ulaşıldı.' });
        return;
      }

      const extraction = await extractMistakeFromImageWithProvider({
        provider: activeProvider.saglayici,
        apiKey: activeProvider.apiKey,
        model: activeProvider.seciliModel,
        media: mediaPayload,
        hintText,
        sinifDuzeyi: user.sinifDuzeyi,
        hedefSinav: user.hedefSinav,
      });
      mediaPayload = null;
      res.json({ extraction });
    } catch (error) {
      if (error instanceof ProviderApiError) {
        res.status(error.status).json({ error: error.message });
        return;
      }
      res.status(502).json({
        error: sanitizePublicErrorMessage(error, 'Soru görseli çözümlenemedi.'),
      });
    }
  });

  app.post('/api/coach/extract-mistake-preview', async (req, res) => {
    try {
      const hintText = typeof req.body?.hintText === 'string' ? req.body.hintText.trim().slice(0, 400) : '';
      const fileName = typeof req.body?.fileName === 'string' ? req.body.fileName.trim().slice(0, 120) : '';
      const sinifDuzeyi = typeof req.body?.sinifDuzeyi === 'string' ? req.body.sinifDuzeyi : '11. Sınıf';
      const hedefSinav = typeof req.body?.hedefSinav === 'string' ? req.body.hedefSinav : 'YKS';
      const mediaMime = req.body?.mediaMimeType;
      const mediaBase64 = req.body?.mediaBase64;

      let mediaPayload: { mimeType: string; base64Data: string } | null = null;
      if (typeof mediaBase64 === 'string' && mediaBase64.length > 0) {
        if (typeof mediaMime !== 'string' || !SAFE_MEDIA_MIMES.has(mediaMime)) {
          res.status(400).json({ error: 'Yalnızca JPEG, PNG, WebP veya PDF dosyaları desteklenir.' });
          return;
        }
        if (mediaBase64.length > 4_000_000) {
          res.status(400).json({ error: 'Dosya boyutu çok büyük (en fazla ~2.8 MB).' });
          return;
        }
        mediaPayload = { mimeType: mediaMime, base64Data: mediaBase64 };
      }

      if (!hintText && !mediaPayload) {
        res.status(400).json({ error: 'Analiz için soru görseli veya açıklama metni ekleyin.' });
        return;
      }

      const provider = req.body?.provider as AiProviderName | undefined;
      const model = typeof req.body?.model === 'string' ? req.body.model : null;
      const rawApiKey = typeof req.body?.apiKey === 'string' ? req.body.apiKey : '';
      const useServerKey = req.body?.useServerKey === true;

      let effectiveKey = rawApiKey.trim();
      if (provider === 'gemini' && useServerKey && !effectiveKey) {
        effectiveKey = getConfiguredServerGeminiKey() ?? '';
      }

      if (!provider || !VALID_PROVIDERS.includes(provider) || !effectiveKey) {
        const heuristic = buildHeuristicMistakeExtractionFromHint({
          hintText,
          fileName,
          sinifDuzeyi,
          hedefSinav,
        });
        res.json({ extraction: heuristic });
        return;
      }

      const rate = checkAndIncrementDailyLimit(`demo:${req.ip || 'local'}`);
      if (!rate.allowed) {
        res.status(429).json({ error: 'Günlük demo AI limiti doldu.' });
        return;
      }

      const extraction = await extractMistakeFromImageWithProvider({
        provider,
        apiKey: effectiveKey,
        model,
        media: mediaPayload,
        hintText,
        sinifDuzeyi,
        hedefSinav,
      });
      mediaPayload = null;
      res.json({ extraction });
    } catch (error) {
      if (error instanceof ProviderApiError) {
        res.status(error.status).json({ error: error.message });
        return;
      }
      res.status(502).json({
        error: sanitizePublicErrorMessage(error, 'Soru görseli çözümlenemedi.'),
      });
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
      const rawApiKey = typeof req.body?.apiKey === 'string' ? req.body.apiKey : '';
      const useServerKey = req.body?.useServerKey === true;

      let effectiveKey = rawApiKey.trim();
      if (provider === 'gemini' && useServerKey && !effectiveKey) {
        effectiveKey = getConfiguredServerGeminiKey() ?? '';
      }

      if (!provider || !VALID_PROVIDERS.includes(provider) || !effectiveKey) {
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

      const { text: message, modelUsed } = await generateWithUserProviderDetailed({
        provider,
        model,
        apiKey: effectiveKey,
        ...prompt,
      });
      res.json({ message, modelUsed });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Yapay zekâ koçu yanıt üretemedi.';
      res.status(502).json({ error: msg });
    }
  });

  app.post('/api/guide/preview', async (req, res) => {
    try {
      const provider = req.body?.provider as AiProviderName | undefined;
      const model = typeof req.body?.model === 'string' ? req.body.model : null;
      const rawApiKey = typeof req.body?.apiKey === 'string' ? req.body.apiKey : '';
      const useServerKey = req.body?.useServerKey === true;
      const message = req.body?.message as string | undefined;
      const blocks = Array.isArray(req.body?.blocks) ? (req.body.blocks as StudyBlock[]) : [];

      let effectiveKey = rawApiKey.trim();
      if (provider === 'gemini' && useServerKey && !effectiveKey) {
        effectiveKey = getConfiguredServerGeminiKey() ?? '';
      }

      if (!provider || !VALID_PROVIDERS.includes(provider) || !effectiveKey) {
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
      const { text: raw, modelUsed } = await generateWithUserProviderDetailed({
        provider,
        model,
        apiKey: effectiveKey,
        ...prompt,
      });
      const parsed = parseGuideJsonResponse(raw);
      res.json({
        reply: parsed.reply,
        operations: parsed.operations,
        modelUsed,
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
      const rawApiKey = typeof req.body?.apiKey === 'string' ? req.body.apiKey : '';
      const useServerKey = req.body?.useServerKey === true;
      const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
      const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : 'Ders';
      const mediaMime = req.body?.mediaMimeType;
      const mediaBase64 = req.body?.mediaBase64;

      let effectiveKey = rawApiKey.trim();
      if (provider === 'gemini' && useServerKey && !effectiveKey) {
        effectiveKey = getConfiguredServerGeminiKey() ?? '';
      }

      if (!provider || !VALID_PROVIDERS.includes(provider) || !effectiveKey) {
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

      const { text: answer, modelUsed } = await generateWithUserProviderDetailed({
        provider,
        model,
        apiKey: effectiveKey,
        systemInstruction: `Sen lise öğrencisinin odak oturumundaki sabırlı ders koçusun (${subject}). Adım adım Türkçe anlat.`,
        userPrompt: question || 'Eklenen soruyu adım adım çöz ve mantığını açıkla.',
        media: mediaPayload,
      });
      mediaPayload = null;
      res.json({ answer, modelUsed });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Soru yanıtlanamadı.';
      res.status(502).json({ error: msg });
    }
  });

  // Madde 5: Aktif Geri Çağırma & Konu Pekiştirme Mini Quizi (Oturumlu + Demo)
  app.post('/api/coach/mini-quiz', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogrenci@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci'], res)) return;
      const dersAdi =
        typeof req.body?.dersAdi === 'string' && req.body.dersAdi.trim()
          ? req.body.dersAdi.trim().slice(0, 60)
          : 'Matematik';
      const konu =
        typeof req.body?.konu === 'string' && req.body.konu.trim()
          ? req.body.konu.trim().slice(0, 140)
          : 'Temel Kavramlar';
      const notMetni = typeof req.body?.notMetni === 'string' ? req.body.notMetni.slice(0, 500) : '';
      const hataNedeni = req.body?.hataNedeni as MistakeReason | undefined;
      const useAi = req.body?.useAi === true;

      if (!useAi) {
        res.json({
          topic: konu,
          dersAdi,
          questions: buildDeterministicMiniQuiz({ dersAdi, konu, notMetni, hataNedeni }),
          source: 'card_fallback' as const,
        });
        return;
      }

      const activeProvider = resolveEffectiveConnection(
        await getActiveDecryptedApiConnection(user.id),
        req.body
      );
      if (!activeProvider) {
        res.status(400).json({
          code: 'NO_AI_PROVIDER',
          error: 'AI destekli mini quiz için ayarlardan bir sağlayıcı bağlaman gerekiyor.',
        });
        return;
      }

      const rate = checkAndIncrementDailyLimit(`user:${user.id}`);
      if (!rate.allowed) {
        res.status(429).json({ error: 'Günlük AI kullanım limitine ulaşıldı.' });
        return;
      }

      const { text: raw, modelUsed } = await generateWithUserProviderDetailed({
        provider: activeProvider.saglayici,
        model: activeProvider.seciliModel,
        apiKey: activeProvider.apiKey,
        systemInstruction:
          'Sen aktif geri çağırma odaklı bir soru yazarısın. YALNIZCA geçerli JSON döndür: {"questions":[{"soru":"...","secenekler":["A","B","C","D"],"dogruIndex":0,"aciklama":"..."}]}. Tam 3 kısa, öğretici Türkçe çoktan seçmeli soru üret.',
        userPrompt: `Ders: ${dersAdi}\nKonu: ${konu}\nÖğrenci Notu: ${notMetni || 'Genel pekiştirme'}`,
        maxTokens: 900,
      });

      const parsed = parseMiniQuizJsonResponse(raw, { dersAdi, konu, notMetni, hataNedeni });
      res.json({
        topic: konu,
        dersAdi,
        questions: parsed.questions,
        source: parsed.usedFallback ? ('card_fallback' as const) : ('ai' as const),
        modelUsed,
      });
    } catch (error) {
      res.status(502).json({
        error: sanitizePublicErrorMessage(error, 'Mini quiz oluşturulamadı.'),
      });
    }
  });

  app.post('/api/coach/mini-quiz-preview', async (req, res) => {
    try {
      const dersAdi =
        typeof req.body?.dersAdi === 'string' && req.body.dersAdi.trim()
          ? req.body.dersAdi.trim().slice(0, 60)
          : 'Matematik';
      const konu =
        typeof req.body?.konu === 'string' && req.body.konu.trim()
          ? req.body.konu.trim().slice(0, 140)
          : 'Temel Kavramlar';
      const notMetni = typeof req.body?.notMetni === 'string' ? req.body.notMetni.slice(0, 500) : '';
      const hataNedeni = req.body?.hataNedeni as MistakeReason | undefined;
      const useAi = req.body?.useAi === true;

      if (!useAi) {
        res.json({
          topic: konu,
          dersAdi,
          questions: buildDeterministicMiniQuiz({ dersAdi, konu, notMetni, hataNedeni }),
          source: 'card_fallback' as const,
        });
        return;
      }

      const provider = req.body?.provider as AiProviderName | undefined;
      const model = typeof req.body?.model === 'string' ? req.body.model : null;
      const rawApiKey = typeof req.body?.apiKey === 'string' ? req.body.apiKey : '';
      const useServerKey = req.body?.useServerKey === true;
      let effectiveKey = rawApiKey.trim();
      if (provider === 'gemini' && useServerKey && !effectiveKey) {
        effectiveKey = getConfiguredServerGeminiKey() ?? '';
      }

      if (!provider || !VALID_PROVIDERS.includes(provider) || !effectiveKey) {
        res.status(400).json({
          code: 'NO_AI_PROVIDER',
          error: 'AI destekli mini quiz için ayarlardan bir sağlayıcı bağlaman gerekiyor.',
        });
        return;
      }

      const rate = checkAndIncrementDailyLimit(`demo:${req.ip || 'local'}`);
      if (!rate.allowed) {
        res.status(429).json({ error: 'Günlük demo AI limiti doldu.' });
        return;
      }

      const { text: raw, modelUsed } = await generateWithUserProviderDetailed({
        provider,
        model,
        apiKey: effectiveKey,
        systemInstruction:
          'Sen aktif geri çağırma odaklı bir soru yazarısın. YALNIZCA geçerli JSON döndür: {"questions":[{"soru":"...","secenekler":["A","B","C","D"],"dogruIndex":0,"aciklama":"..."}]}. Tam 3 Türkçe çoktan seçmeli soru üret.',
        userPrompt: `Ders: ${dersAdi}\nKonu: ${konu}\nÖğrenci Notu: ${notMetni || 'Genel pekiştirme'}`,
        maxTokens: 900,
      });

      const parsed = parseMiniQuizJsonResponse(raw, { dersAdi, konu, notMetni, hataNedeni });
      res.json({
        topic: konu,
        dersAdi,
        questions: parsed.questions,
        source: parsed.usedFallback ? ('card_fallback' as const) : ('ai' as const),
        modelUsed,
      });
    } catch (error) {
      res.status(502).json({
        error: sanitizePublicErrorMessage(error, 'Mini quiz oluşturulamadı.'),
      });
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

  app.delete('/api/parent/students/:baglantiId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'veli@timecoach.app');
      if (!enforceRole(user.rol, ['veli'], res)) return;
      const baglantiId = Number(req.params.baglantiId);
      if (!Number.isInteger(baglantiId)) {
        res.status(400).json({ error: 'Geçersiz bağlantı kimliği.' });
        return;
      }
      await deleteParentLinkForParent(user.id, baglantiId);
      const [students, requests, history] = await Promise.all([
        getLinkedStudentsForParent(user.id),
        listPendingFocusApprovalsForParent(user.id),
        listFocusApprovalHistoryForParent(user.id),
      ]);
      res.json({ students, requests, history });
    } catch (error) {
      const msg = sanitizePublicErrorMessage(error, 'Öğrenci bağlantısı kaldırılamadı.');
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/teacher/pilot-stats', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogretmen@timecoach.app');
      if (!enforceRole(user.rol, ['ogretmen'], res)) return;
      const rawGroupId = req.query.grupId;
      const parsedGroupId =
        typeof rawGroupId === 'string' && rawGroupId.trim() && rawGroupId !== 'all'
          ? Number(rawGroupId)
          : undefined;
      const validGroupId =
        parsedGroupId !== undefined && Number.isInteger(parsedGroupId) ? parsedGroupId : undefined;
      const stats = await getTeacherPilotStats(user.id, validGroupId);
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
      const rooms = await Promise.all(
        rawRooms.map(async (room) => ({
          ...room,
          timer: await getRoomTimerStateDb(
            room.odaId,
            room.members.filter((m) => m.onayDurumu === 'onaylandi').length
          ),
        }))
      );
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
        const activeProvider = resolveEffectiveConnection(
          await getActiveDecryptedApiConnection(user.id),
          req.body
        );
        if (activeProvider) {
          try {
            const result = await generateWithUserProviderDetailed({
              provider: activeProvider.saglayici,
              model: activeProvider.seciliModel,
              apiKey: activeProvider.apiKey,
              systemInstruction:
                'Sen lise öğrencilerinin ortak çalışma odasındaki AI katılımcısın. Sorulara kısa, odak bozmayan ve öğretici Türkçe yanıt ver.',
              userPrompt: cleanQ,
              maxTokens: 320,
            });
            aiReply = result.text;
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
      const timer = await mutateRoomTimerStateDb({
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

  const listHydratedGroups = async (userId: number, role: 'ogrenci' | 'ogretmen') => {
    const rawGroups = await listClassGroupsForUser(userId, role);
    return Promise.all(
      rawGroups.map(async (g) => ({
        ...g,
        announcements: await listGroupAnnouncementsDb(g.grupId),
      }))
    );
  };

  app.get('/api/groups', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogrenci@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci', 'ogretmen'], res)) return;
      const groups = await listHydratedGroups(user.id, user.rol as 'ogrenci' | 'ogretmen');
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

      await addGroupAnnouncementDb({
        grupId,
        yazarAdSoyad: user.adSoyad,
        baslik,
        icerik,
        oncelik: oncelik === 'sinav_hatirlatma' ? 'sinav_hatirlatma' : 'normal',
        pinned: true,
      });

      const groups = await listHydratedGroups(user.id, 'ogretmen');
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
      await removeGroupAnnouncementDb(grupId, duyuruId);
      const groups = await listHydratedGroups(user.id, 'ogretmen');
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
      const groups = await listHydratedGroups(user.id, 'ogretmen');
      res.status(201).json({ groups });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Sınıf grubu oluşturulamadı.';
      res.status(500).json({ error: msg });
    }
  });

  app.patch('/api/groups/:grupId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogretmen@timecoach.app');
      if (!enforceRole(user.rol, ['ogretmen'], res)) return;
      const grupId = Number(req.params.grupId);
      const grupAdi = req.body?.grupAdi;
      if (!Number.isInteger(grupId) || typeof grupAdi !== 'string' || !grupAdi.trim()) {
        res.status(400).json({ error: 'Geçerli sınıf grubu ve sınıf adı zorunludur.' });
        return;
      }
      await updateClassGroupName({ ogretmenUserId: user.id, grupId, grupAdi });
      const groups = await listHydratedGroups(user.id, 'ogretmen');
      res.json({ groups });
    } catch (error) {
      const msg = sanitizePublicErrorMessage(error, 'Sınıf grubu güncellenemedi.');
      res.status(400).json({ error: msg });
    }
  });

  app.delete('/api/groups/:grupId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogretmen@timecoach.app');
      if (!enforceRole(user.rol, ['ogretmen'], res)) return;
      const grupId = Number(req.params.grupId);
      if (!Number.isInteger(grupId)) {
        res.status(400).json({ error: 'Geçersiz sınıf grubu kimliği.' });
        return;
      }
      await deleteClassGroup({ ogretmenUserId: user.id, grupId });
      const groups = await listHydratedGroups(user.id, 'ogretmen');
      res.json({ groups });
    } catch (error) {
      const msg = sanitizePublicErrorMessage(error, 'Sınıf grubu silinemedi.');
      res.status(400).json({ error: msg });
    }
  });

  app.delete('/api/groups/:grupId/members/:ogrenciUserId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogretmen@timecoach.app');
      if (!enforceRole(user.rol, ['ogretmen'], res)) return;
      const grupId = Number(req.params.grupId);
      const ogrenciUserId = Number(req.params.ogrenciUserId);
      if (!Number.isInteger(grupId) || !Number.isInteger(ogrenciUserId)) {
        res.status(400).json({ error: 'Geçersiz sınıf veya öğrenci kimliği.' });
        return;
      }
      await removeClassGroupMember({ ogretmenUserId: user.id, grupId, ogrenciUserId });
      const groups = await listHydratedGroups(user.id, 'ogretmen');
      res.json({ groups });
    } catch (error) {
      const msg = sanitizePublicErrorMessage(error, 'Öğrenci sınıftan çıkarılamadı.');
      res.status(400).json({ error: msg });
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
      const groups = await listHydratedGroups(user.id, 'ogrenci');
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
      const { baslik, aciklama, dosyaUrl, dosyaAdi, sonTarih, structuredQuiz } = req.body ?? {};
      if (!Number.isInteger(grupId) || typeof baslik !== 'string' || !baslik.trim()) {
        res.status(400).json({ error: 'Geçerli grup ve ödev başlığı gereklidir.' });
        return;
      }
      const safeFileUrl = isSafeAttachmentDataUrl(dosyaUrl) ? dosyaUrl : null;
      await createClassAssignment({
        ogretmenUserId: user.id,
        grupId,
        baslik: baslik.trim().slice(0, 120),
        aciklama: typeof aciklama === 'string' ? aciklama.slice(0, 3200) : undefined,
        dosyaUrl: safeFileUrl,
        dosyaAdi: typeof dosyaAdi === 'string' ? dosyaAdi.slice(0, 80) : null,
        sonTarih: typeof sonTarih === 'string' ? sonTarih : null,
        structuredQuiz: sanitizeStructuredQuizPayload(structuredQuiz),
      });
      const groups = await listHydratedGroups(user.id, 'ogretmen');
      res.status(201).json({ groups });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Ödev oluşturulamadı.';
      res.status(400).json({ error: msg });
    }
  });

  app.patch('/api/assignments/:odevId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogretmen@timecoach.app');
      if (!enforceRole(user.rol, ['ogretmen'], res)) return;
      const odevId = Number(req.params.odevId);
      const { baslik, aciklama, sonTarih } = req.body ?? {};
      if (!Number.isInteger(odevId) || typeof baslik !== 'string' || !baslik.trim()) {
        res.status(400).json({ error: 'Geçerli ödev kimliği ve başlığı gereklidir.' });
        return;
      }
      await updateClassAssignment({
        ogretmenUserId: user.id,
        odevId,
        baslik,
        aciklama: typeof aciklama === 'string' ? aciklama : null,
        sonTarih: typeof sonTarih === 'string' ? sonTarih : null,
      });
      const groups = await listHydratedGroups(user.id, 'ogretmen');
      res.json({ groups });
    } catch (error) {
      const msg = sanitizePublicErrorMessage(error, 'Ödev güncellenemedi.');
      res.status(400).json({ error: msg });
    }
  });

  app.delete('/api/assignments/:odevId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogretmen@timecoach.app');
      if (!enforceRole(user.rol, ['ogretmen'], res)) return;
      const odevId = Number(req.params.odevId);
      if (!Number.isInteger(odevId)) {
        res.status(400).json({ error: 'Geçersiz ödev kimliği.' });
        return;
      }
      await deleteClassAssignment({ ogretmenUserId: user.id, odevId });
      const groups = await listHydratedGroups(user.id, 'ogretmen');
      res.json({ groups });
    } catch (error) {
      const msg = sanitizePublicErrorMessage(error, 'Ödev silinemedi.');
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
      const { cevapMetni, cevapDosyaUrl, cevapDosyaAdi, quizAttempt } = req.body ?? {};
      if (!Number.isInteger(odevId)) {
        res.status(400).json({ error: 'Geçersiz ödev kimliği.' });
        return;
      }
      const safeFileUrl = isSafeAttachmentDataUrl(cevapDosyaUrl) ? cevapDosyaUrl : null;
      const cleanQuizAttempt = sanitizeInteractiveQuizAttempt(quizAttempt);
      if (!cevapMetni?.trim() && !safeFileUrl && !cleanQuizAttempt) {
        res.status(400).json({ error: 'Lütfen yazılı çözüm, interaktif test yanıtı veya PDF/görsel dosyası ekleyin.' });
        return;
      }
      await submitAssignmentAnswer({
        ogrenciUserId: user.id,
        odevId,
        cevapMetni:
          typeof cevapMetni === 'string' && cevapMetni.trim()
            ? cevapMetni.slice(0, 2000)
            : cleanQuizAttempt
            ? `İnteraktif Test Sonucu: ${cleanQuizAttempt.correctCount}/${cleanQuizAttempt.totalQuestions} doğru (%${cleanQuizAttempt.scorePct})`
            : undefined,
        cevapDosyaUrl: safeFileUrl,
        cevapDosyaAdi: typeof cevapDosyaAdi === 'string' ? cevapDosyaAdi.slice(0, 80) : null,
        quizAttempt: cleanQuizAttempt,
      });
      const groups = await listClassGroupsForUser(user.id, 'ogrenci');
      res.status(201).json({ groups });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Ödev yanıtı gönderilemedi.';
      res.status(400).json({ error: msg });
    }
  });

  // Öğretmen Bulut Şablon Kütüphanesi & Zümre Paylaşım Rotaları
  app.get('/api/teacher/templates', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogretmen@timecoach.app');
      if (!enforceRole(user.rol, ['ogretmen'], res)) return;
      const templates = await listTeacherTemplatesDb(user.id);
      res.json({ templates });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Öğretmen şablonları alınamadı.'),
      });
    }
  });

  app.post('/api/teacher/templates', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogretmen@timecoach.app');
      if (!enforceRole(user.rol, ['ogretmen'], res)) return;
      const tpl = req.body?.template ?? req.body;
      if (!tpl || typeof tpl.id !== 'string' || typeof tpl.name !== 'string' || !tpl.name.trim()) {
        res.status(400).json({ error: 'Geçerli şablon verisi gereklidir.' });
        return;
      }
      await upsertTeacherTemplateDb({
        teacherUserId: user.id,
        authorName: user.adSoyad,
        template: tpl,
      });
      const templates = await listTeacherTemplatesDb(user.id);
      res.status(201).json({ templates });
    } catch (error) {
      res.status(400).json({
        error: sanitizePublicErrorMessage(error, 'Şablon buluta kaydedilemedi.'),
      });
    }
  });

  app.delete('/api/teacher/templates/:templateId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogretmen@timecoach.app');
      if (!enforceRole(user.rol, ['ogretmen'], res)) return;
      await deleteTeacherTemplateDb(user.id, req.params.templateId);
      const templates = await listTeacherTemplatesDb(user.id);
      res.json({ templates });
    } catch (error) {
      res.status(400).json({
        error: sanitizePublicErrorMessage(error, 'Şablon silinemedi.'),
      });
    }
  });

  app.post('/api/teacher/templates/share', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogretmen@timecoach.app');
      if (!enforceRole(user.rol, ['ogretmen'], res)) return;
      const tpl = req.body?.template;
      if (!tpl || typeof tpl.id !== 'string' || typeof tpl.name !== 'string') {
        res.status(400).json({ error: 'Paylaşılacak şablon seçilmelidir.' });
        return;
      }
      const { shareCode } = await createTeacherTemplateShareCodeDb({
        teacherUserId: user.id,
        authorName: user.adSoyad,
        template: tpl,
      });
      const templates = await listTeacherTemplatesDb(user.id);
      res.json({ shareCode, templates });
    } catch (error) {
      res.status(400).json({
        error: sanitizePublicErrorMessage(error, 'Zümre paylaşım kodu üretilemedi.'),
      });
    }
  });

  app.post('/api/teacher/templates/import', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogretmen@timecoach.app');
      if (!enforceRole(user.rol, ['ogretmen'], res)) return;
      const shareCode = typeof req.body?.shareCode === 'string' ? req.body.shareCode : '';
      if (!shareCode.trim()) {
        res.status(400).json({ error: 'Lütfen geçerli bir zümre paylaşım kodu girin.' });
        return;
      }
      const imported = await importTeacherTemplateByShareCodeDb({
        teacherUserId: user.id,
        shareCode,
      });
      if (!imported) {
        res.status(404).json({ error: 'Bu koda ait paylaşılan zümre şablonu bulunamadı.' });
        return;
      }
      const templates = await listTeacherTemplatesDb(user.id);
      res.status(201).json({ imported, templates });
    } catch (error) {
      res.status(400).json({
        error: sanitizePublicErrorMessage(error, 'Zümre şablonu içe aktarılamadı.'),
      });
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
      const validation = validateTeacherGradeInput(
        typeof notPuan === 'string' ? notPuan : '',
        typeof ogretmenGeriBildirimi === 'string' ? ogretmenGeriBildirimi : ''
      );
      if (!Number.isInteger(cevapId) || !validation.ok) {
        res.status(400).json({
          error: !Number.isInteger(cevapId)
            ? 'Geçerli teslim kimliği gereklidir.'
            : !validation.ok
            ? validation.error
            : 'Geçersiz puan veya geri bildirim.',
        });
        return;
      }
      await gradeAssignmentSubmission({
        ogretmenUserId: user.id,
        cevapId,
        notPuan: validation.notPuan,
        ogretmenGeriBildirimi: validation.ogretmenGeriBildirimi,
      });
      const groups = await listClassGroupsForUser(user.id, 'ogretmen');
      res.json({ groups });
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Not kaydedilemedi.';
      res.status(400).json({ error: msg });
    }
  });

  // Madde 9: Öğretmen AI Ödev Ön Değerlendirme & Grup Zayıf Konu Haritası
  app.post(
    '/api/class-groups/assignments/:odevId/ai-review',
    requireAuth,
    async (req: AuthRequest, res) => {
      try {
        const user = await getOrCreateUser(
          req.user!.uid,
          req.user!.email ?? 'ogretmen@timecoach.app'
        );
        if (!enforceRole(user.rol, ['ogretmen'], res)) return;
        const odevId = Number(req.params.odevId);
        if (!Number.isInteger(odevId)) {
          res.status(400).json({ error: 'Geçersiz ödev kimliği.' });
          return;
        }
        const loaded = await getAssignmentWithSubmissionsForTeacher(user.id, odevId);
        if (!loaded) {
          res.status(404).json({ error: 'Ödev bulunamadı.' });
          return;
        }

        const useAi = req.body?.useAi === true;
        if (useAi && loaded.submissions.length > 0) {
          const activeProvider = resolveEffectiveConnection(
            await getActiveDecryptedApiConnection(user.id),
            req.body
          );
          if (activeProvider) {
            try {
              const promptSubs = loaded.submissions
                .map(
                  (s) =>
                    `- cevapId=${s.cevapId} | ${s.ogrenciAdSoyad}: "${(
                      s.cevapMetni ?? 'Dosya eki'
                    ).slice(0, 260)}"`
                )
                .join('\n');
              const { text: raw, modelUsed } = await generateWithUserProviderDetailed({
                provider: activeProvider.saglayici,
                model: activeProvider.seciliModel,
                apiKey: activeProvider.apiKey,
                systemInstruction:
                  'Sen öğretmen asistanısın. Öğrenci ödev teslimlerini analiz edip sınıfın zayıf konularını ve her teslim için taslak puan/geri bildirim üret. YALNIZCA geçerli JSON döndür: {"genelOzet":"...","zayifKonular":[{"konu":"...","frekans":2,"oneri":"..."}],"onerilenGeriBildirimler":[{"cevapId":1,"onerilenPuan":"85/100","taslakGeriBildirim":"..."}]}.',
                userPrompt: `Ödev: ${loaded.baslik}\nAçıklama: ${
                  loaded.aciklama || '-'
                }\nTeslimler:\n${promptSubs}`,
                maxTokens: 1100,
              });
              const parsed = parseAssignmentAiReviewJson(raw, loaded);
              res.json({
                review: { ...parsed.review, modelUsed },
              });
              return;
            } catch {
              // Sağlayıcı yanıt veremezse sezgisel analiz döndür
            }
          }
        }

        res.json({
          review: buildAssignmentAiReviewHeuristic(loaded),
        });
      } catch (error) {
        const msg = sanitizePublicErrorMessage(error, 'AI ödev ön değerlendirmesi yapılamadı.');
        res.status(403).json({ error: msg });
      }
    }
  );

  app.post('/api/class-groups/ai-review-preview', async (req, res) => {
    try {
      const odevId = Number(req.body?.odevId || 1);
      const baslik =
        typeof req.body?.baslik === 'string' && req.body.baslik.trim()
          ? req.body.baslik.trim().slice(0, 120)
          : 'Sınıf Ödevi';
      const aciklama = typeof req.body?.aciklama === 'string' ? req.body.aciklama : null;
      const submissions = Array.isArray(req.body?.submissions)
        ? (req.body.submissions as ClassAssignmentSubmission[]).slice(0, 40)
        : [];
      const useAi = req.body?.useAi === true;

      if (useAi && submissions.length > 0) {
        const provider = req.body?.provider as AiProviderName | undefined;
        const model = typeof req.body?.model === 'string' ? req.body.model : null;
        const rawApiKey = typeof req.body?.apiKey === 'string' ? req.body.apiKey : '';
        const useServerKey = req.body?.useServerKey === true;
        let effectiveKey = rawApiKey.trim();
        if (provider === 'gemini' && useServerKey && !effectiveKey) {
          effectiveKey = getConfiguredServerGeminiKey() ?? '';
        }
        if (provider && VALID_PROVIDERS.includes(provider) && effectiveKey) {
          try {
            const promptSubs = submissions
              .map(
                (s) =>
                  `- cevapId=${s.cevapId} | ${s.ogrenciAdSoyad}: "${(
                    s.cevapMetni ?? 'Dosya eki'
                  ).slice(0, 260)}"`
              )
              .join('\n');
            const { text: raw, modelUsed } = await generateWithUserProviderDetailed({
              provider,
              model,
              apiKey: effectiveKey,
              systemInstruction:
                'Sen öğretmen asistanısın. YALNIZCA JSON döndür: {"genelOzet":"...","zayifKonular":[{"konu":"...","frekans":2,"oneri":"..."}],"onerilenGeriBildirimler":[{"cevapId":1,"onerilenPuan":"85/100","taslakGeriBildirim":"..."}]}.',
              userPrompt: `Ödev: ${baslik}\nAçıklama: ${
                aciklama || '-'
              }\nTeslimler:\n${promptSubs}`,
              maxTokens: 1100,
            });
            const parsed = parseAssignmentAiReviewJson(raw, {
              odevId,
              baslik,
              aciklama,
              submissions,
            });
            res.json({ review: { ...parsed.review, modelUsed } });
            return;
          } catch {
            // Sağlayıcı hatasında sezgisel değerlendirmeye düş
          }
        }
      }

      res.json({
        review: buildAssignmentAiReviewHeuristic({
          odevId,
          baslik,
          aciklama,
          submissions,
        }),
      });
    } catch (error) {
      res.status(400).json({
        error: sanitizePublicErrorMessage(error, 'Ödev ön değerlendirmesi başarısız oldu.'),
      });
    }
  });

  // Madde 10: Veli-Öğrenci Haftalık Hedef Sözleşmesi
  app.put('/api/goal-contracts', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'user@timecoach.app');
      if (!enforceRole(user.rol, ['ogrenci', 'veli'], res)) return;

      const body = req.body ?? {};
      const targetStudentId =
        user.rol === 'ogrenci' ? user.id : Number(body.ogrenciUserId);

      if (!Number.isInteger(targetStudentId) || targetStudentId <= 0) {
        res.status(400).json({ error: 'Geçerli öğrenci kimliği gereklidir.' });
        return;
      }

      if (user.rol === 'veli') {
        const linked = await isParentLinkedToStudent(user.id, targetStudentId);
        if (!linked) {
          res.status(403).json({ error: 'Yalnızca bağlı olduğunuz öğrencinin sözleşmesini düzenleyebilirsiniz.' });
          return;
        }
      }

      const checkContract = validateGoalContractInput({
        haftalikOdakHedefDk:
          typeof body.haftalikOdakHedefDk === 'number' ? body.haftalikOdakHedefDk : 600,
        haftalikBlokHedef:
          typeof body.haftalikBlokHedef === 'number' ? body.haftalikBlokHedef : 10,
        odulHedefi: typeof body.odulHedefi === 'string' ? body.odulHedefi : undefined,
      });
      if (!checkContract.ok) {
        res.status(400).json({ error: checkContract.error || 'Sözleşme bilgileri geçersiz.' });
        return;
      }

      const contract = await upsertGoalContract({
        ogrenciUserId: targetStudentId,
        ...(user.rol === 'veli' ? { veliUserId: user.id } : {}),
        haftalikOdakHedefDk:
          typeof body.haftalikOdakHedefDk === 'number' ? body.haftalikOdakHedefDk : undefined,
        haftalikBlokHedef:
          typeof body.haftalikBlokHedef === 'number' ? body.haftalikBlokHedef : undefined,
        ogrenciNotu:
          user.rol === 'ogrenci' && typeof body.ogrenciNotu === 'string'
            ? body.ogrenciNotu
            : undefined,
        veliNotu:
          user.rol === 'veli' && typeof body.veliNotu === 'string' ? body.veliNotu : undefined,
        ogrenciOnayi:
          user.rol === 'ogrenci' && typeof body.ogrenciOnayi === 'boolean'
            ? body.ogrenciOnayi
            : undefined,
        veliOnayi:
          user.rol === 'veli' && typeof body.veliOnayi === 'boolean'
            ? body.veliOnayi
            : undefined,
        odulHedefi:
          user.rol === 'veli' && body.odulHedefi !== undefined
            ? typeof body.odulHedefi === 'string'
              ? body.odulHedefi
              : null
            : undefined,
        odulTeslimEdildi:
          user.rol === 'veli' && typeof body.odulTeslimEdildi === 'boolean'
            ? body.odulTeslimEdildi
            : undefined,
      });

      res.json({ contract });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Hedef sözleşmesi kaydedilemedi.'),
      });
    }
  });

  // Özellik 1: Veli Telafi Bloğu Onayı
  app.post('/api/parent/approve-recovery', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'veli@timecoach.app');
      if (!enforceRole(user.rol, ['veli'], res)) return;
      const { ogrenciUserId, dersAdi, konuNotu, baslangicZamani, sureDk } = req.body ?? {};
      const parsedStudentId = Number(ogrenciUserId);
      if (!Number.isInteger(parsedStudentId) || parsedStudentId <= 0) {
        res.status(400).json({ error: 'Geçerli bir öğrenci seçiniz.' });
        return;
      }
      if (typeof dersAdi !== 'string' || !dersAdi.trim()) {
        res.status(400).json({ error: 'Telafi bloğu için ders adı zorunludur.' });
        return;
      }
      if (typeof baslangicZamani !== 'string' || Number.isNaN(Date.parse(baslangicZamani))) {
        res.status(400).json({ error: 'Geçerli bir tarih ve saat seçiniz.' });
        return;
      }
      const created = await approveParentRecoveryBlock(user.id, {
        ogrenciUserId: parsedStudentId,
        dersAdi: dersAdi.trim(),
        konuNotu: typeof konuNotu === 'string' ? konuNotu.trim() : undefined,
        baslangicZamani,
        sureDk: Number(sureDk || 45),
      });
      if (!created) {
        res.status(403).json({ error: 'Bu öğrenci için telafi onay yetkiniz bulunmuyor.' });
        return;
      }
      res.status(201).json({ block: serializeBlock(created) });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Telafi planı onaylanamadı.'),
      });
    }
  });

  // Öğretmen Öğrenci Detay Görünümü
  app.get('/api/teacher/students/:ogrenciUserId/detail', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogretmen@timecoach.app');
      if (!enforceRole(user.rol, ['ogretmen'], res)) return;
      const ogrenciUserId = Number(req.params.ogrenciUserId);
      if (!Number.isInteger(ogrenciUserId) || ogrenciUserId <= 0) {
        res.status(400).json({ error: 'Geçersiz öğrenci kimliği.' });
        return;
      }
      const detail = await getTeacherStudentDetail(user.id, ogrenciUserId);
      if (!detail) {
        res.status(404).json({ error: 'Öğrenci kaydı veya sınıf yetkisi bulunamadı.' });
        return;
      }
      res.json({ detail });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Öğrenci detayı alınamadı.'),
      });
    }
  });

  // Öğretmen Haftalık Çalışma Bloğu / Program Atama (Öğrenci veya Tüm Sınıf)
  app.post('/api/teacher/assign-blocks', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'ogretmen@timecoach.app');
      if (!enforceRole(user.rol, ['ogretmen'], res)) return;
      const { grupId, targetStudentUserId, dersAdi, konuNotu, baslangicZamani, sureDk, molaDk } =
        req.body ?? {};
      const parsedGrupId = Number(grupId);
      if (!Number.isInteger(parsedGrupId) || parsedGrupId <= 0) {
        res.status(400).json({ error: 'Geçerli bir sınıf grubu seçiniz.' });
        return;
      }
      if (typeof dersAdi !== 'string' || !dersAdi.trim()) {
        res.status(400).json({ error: 'Ders adı zorunludur.' });
        return;
      }
      if (typeof baslangicZamani !== 'string' || Number.isNaN(Date.parse(baslangicZamani))) {
        res.status(400).json({ error: 'Geçerli bir başlangıç tarihi ve saati seçiniz.' });
        return;
      }
      const parsedTargetStudent =
        targetStudentUserId === null || targetStudentUserId === undefined
          ? null
          : Number(targetStudentUserId);
      if (parsedTargetStudent !== null && (!Number.isInteger(parsedTargetStudent) || parsedTargetStudent <= 0)) {
        res.status(400).json({ error: 'Geçersiz hedef öğrenci kimliği.' });
        return;
      }
      const result = await assignTeacherStudyBlocks(user.id, {
        grupId: parsedGrupId,
        targetStudentUserId: parsedTargetStudent,
        dersAdi: dersAdi.trim(),
        konuNotu: typeof konuNotu === 'string' ? konuNotu.trim() : undefined,
        baslangicZamani,
        sureDk: Number(sureDk || 45),
        molaDk: molaDk !== undefined ? Number(molaDk) : 10,
      });
      if (!result) {
        res.status(403).json({ error: 'Bu sınıf grubuna blok atama yetkiniz bulunmuyor.' });
        return;
      }
      res.status(201).json({ assignedCount: result.assignedCount });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Çalışma bloğu atanamadı.'),
      });
    }
  });

  // Veli–Öğretmen Mesajlaşma / Bildirim Kutusu
  app.get('/api/messages/parent-teacher', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'user@timecoach.app');
      if (!enforceRole(user.rol, ['veli', 'ogretmen'], res)) return;
      const messages = await listParentTeacherMessagesForUser({
        userId: user.id,
        rol: user.rol as 'veli' | 'ogretmen',
      });
      res.json({ messages });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Mesajlar alınamadı.'),
      });
    }
  });

  app.post('/api/messages/parent-teacher', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? 'user@timecoach.app');
      if (!enforceRole(user.rol, ['veli', 'ogretmen'], res)) return;
      const { ogrenciUserId, ogrenciAdSoyad, baslik, icerik } = req.body ?? {};
      if (typeof icerik !== 'string' || !icerik.trim()) {
        res.status(400).json({ error: 'Mesaj içeriği boş olamaz.' });
        return;
      }
      const parsedStudentId =
        ogrenciUserId === null || ogrenciUserId === undefined ? null : Number(ogrenciUserId);
      if (parsedStudentId === null || !Number.isInteger(parsedStudentId) || parsedStudentId <= 0) {
        res.status(400).json({ error: 'Lütfen mesajın ilgili olduğu öğrenciyi seçin.' });
        return;
      }
      if (user.rol === 'veli') {
        const linked = await isParentLinkedToStudent(user.id, parsedStudentId);
        if (!linked) {
          res.status(403).json({ error: 'Yalnızca bağlı olduğunuz öğrenci hakkında mesaj gönderebilirsiniz.' });
          return;
        }
      } else if (user.rol === 'ogretmen') {
        const teachesStudent = await isTeacherOfStudent(user.id, parsedStudentId);
        if (!teachesStudent) {
          res.status(403).json({ error: 'Yalnızca sınıfınızdaki öğrenciler için veli mesajı gönderebilirsiniz.' });
          return;
        }
      }
      const message = await createParentTeacherMessage({
        gonderenUserId: user.id,
        gonderenRol: user.rol as 'veli' | 'ogretmen',
        gonderenAdSoyad: user.adSoyad,
        ogrenciUserId: parsedStudentId,
        ogrenciAdSoyad: typeof ogrenciAdSoyad === 'string' ? ogrenciAdSoyad.trim().slice(0, 120) : null,
        baslik: typeof baslik === 'string' ? baslik.trim().slice(0, 120) : null,
        icerik: icerik.trim(),
      });
      res.status(201).json({ message });
    } catch (error) {
      res.status(500).json({
        error: sanitizePublicErrorMessage(error, 'Mesaj gönderilemedi.'),
      });
    }
  });

  // =========================================================================
  // TimeCoach AI v2 Routes (/api/v2/*) — Pure BYOK (Header / DB User Key) + Fallback
  // =========================================================================
  const BYOK_MISSING_KEY_WARNING =
    'Lütfen Profilim > AI Sağlayıcı bölümünden API anahtarınızı girin.';

  interface V2ByokResolved {
    provider: AiProviderName;
    apiKey: string;
    model: string | null;
    source: 'header' | 'db';
  }

  function extractJsonPayloadFromText(rawText: string): unknown {
    const trimmed = rawText.trim();
    const cleaned = trimmed
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();
    try {
      return JSON.parse(cleaned) as unknown;
    } catch {
      const start = cleaned.indexOf('{');
      const end = cleaned.lastIndexOf('}');
      if (start >= 0 && end > start) {
        return JSON.parse(cleaned.slice(start, end + 1)) as unknown;
      }
      throw new Error('INVALID_AI_JSON');
    }
  }

  interface V2CallerIdentity {
    scope: string;
    rateLimitKey: string;
    verifiedUid?: string;
    verifiedUserId?: number;
  }

  async function requireV2Caller(
    req: express.Request,
    res: express.Response
  ): Promise<V2CallerIdentity | null> {
    const authHeader = req.headers.authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice('Bearer '.length).trim();
      if (!token) {
        res.status(401).json({ error: 'Geçersiz yetkilendirme belirteci.' });
        return null;
      }
      try {
        const verified = await verifySupabaseAccessToken(token);
        const dbUser = await getOrCreateUser(verified.uid, verified.email, {
          adSoyad: verified.name,
          rol: verified.rol,
          verifiedTokenRole: verified.rol,
        });
        const rate = checkAndIncrementDailyLimit(`v2:user:${dbUser.id}`);
        if (!rate.allowed) {
          res.status(429).json({
            error: 'Günlük AI kullanım sınırına ulaşıldı.',
            warning: 'Günlük AI kullanım sınırına ulaşıldı; kural tabanlı yedek kullanılıyor.',
          });
          return null;
        }
        return {
          scope: `user:${dbUser.id}`,
          rateLimitKey: `v2:user:${dbUser.id}`,
          verifiedUid: verified.uid,
          verifiedUserId: dbUser.id,
        };
      } catch {
        res.status(401).json({ error: 'Oturum doğrulanamadı.' });
        return null;
      }
    }

    const demoWorldId = extractDemoWorldId(req);
    if (demoWorldId) {
      const rateKey = `v2:demo:${demoWorldId}:${req.ip || 'local'}`;
      const rate = checkAndIncrementDailyLimit(rateKey);
      if (!rate.allowed) {
        res.status(429).json({
          error: 'Günlük demo AI kullanım sınırına ulaşıldı.',
          warning: 'Günlük AI kullanım sınırına ulaşıldı; kural tabanlı yedek kullanılıyor.',
        });
        return null;
      }
      return {
        scope: `demo:${demoWorldId}`,
        rateLimitKey: rateKey,
      };
    }

    res.status(401).json({
      error: 'Bu uç nokta için geçerli kullanıcı oturumu veya demo çalışma alanı doğrulaması gereklidir.',
    });
    return null;
  }

  async function resolveV2ByokCredential(
    req: express.Request,
    verifiedUserId?: number
  ): Promise<V2ByokResolved | null> {
    const rawHeaderKey = req.headers['x-user-api-key'];
    const headerKey =
      typeof rawHeaderKey === 'string'
        ? rawHeaderKey.trim()
        : Array.isArray(rawHeaderKey) && typeof rawHeaderKey[0] === 'string'
          ? rawHeaderKey[0].trim()
          : '';
    const rawHeaderProvider = req.headers['x-user-ai-provider'];
    const headerProviderRaw =
      typeof rawHeaderProvider === 'string'
        ? rawHeaderProvider.trim().toLowerCase()
        : Array.isArray(rawHeaderProvider) && typeof rawHeaderProvider[0] === 'string'
          ? rawHeaderProvider[0].trim().toLowerCase()
          : '';
    const rawHeaderModel = req.headers['x-user-ai-model'];
    const headerModel =
      typeof rawHeaderModel === 'string' && rawHeaderModel.trim()
        ? rawHeaderModel.trim()
        : Array.isArray(rawHeaderModel) && typeof rawHeaderModel[0] === 'string' && rawHeaderModel[0].trim()
          ? rawHeaderModel[0].trim()
          : null;

    const resolvedHeaderProvider: AiProviderName =
      headerProviderRaw === 'groq' ||
      headerProviderRaw === 'nvidia' ||
      headerProviderRaw === 'evren' ||
      headerProviderRaw === 'gemini'
        ? headerProviderRaw
        : 'gemini';

    if (headerKey.length >= 6) {
      return {
        provider: resolvedHeaderProvider,
        apiKey: headerKey,
        model: headerModel,
        source: 'header',
      };
    }

    if (typeof verifiedUserId === 'number') {
      try {
        const activeDb = await getActiveDecryptedApiConnection(verifiedUserId);
        if (activeDb && activeDb.apiKey && activeDb.apiKey !== SERVER_GEMINI_SENTINEL) {
          return {
            provider: activeDb.saglayici,
            apiKey: activeDb.apiKey,
            model: headerModel ?? activeDb.seciliModel,
            source: 'db',
          };
        }
      } catch {
        // DB anahtarı okunamadıysa fallback uyarı döndürülür
      }
    }

    return null;
  }

  class ByokKeyMissingError extends Error {
    constructor() {
      super(BYOK_MISSING_KEY_WARNING);
      this.name = 'ByokKeyMissingError';
    }
  }

  async function callV2ByokJson(
    req: express.Request,
    caller: V2CallerIdentity,
    params: {
      systemInstruction: string;
      promptText: string;
      inlineBase64?: string;
      inlineMimeType?: string;
    }
  ): Promise<unknown> {
    const creds = await resolveV2ByokCredential(req, caller.verifiedUserId);
    if (!creds) {
      throw new ByokKeyMissingError();
    }

    if (creds.provider === 'gemini') {
      const ai = new GoogleGenAI({
        apiKey: creds.apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
      const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
      if (params.inlineBase64 && params.inlineMimeType) {
        parts.push({
          inlineData: {
            mimeType: params.inlineMimeType,
            data: params.inlineBase64,
          },
        });
      }
      parts.push({ text: params.promptText });

      const response = await ai.models.generateContent({
        model: creds.model || AI_PROVIDER_CATALOG.gemini.defaultModel,
        contents: [{ role: 'user', parts }],
        config: {
          systemInstruction: params.systemInstruction,
          responseMimeType: 'application/json',
        },
      });
      const text = response.text?.trim();
      if (!text) throw new Error('EMPTY_AI_RESPONSE');
      return extractJsonPayloadFromText(text);
    }

    const media =
      params.inlineBase64 && params.inlineMimeType
        ? { mimeType: params.inlineMimeType, base64Data: params.inlineBase64 }
        : null;
    const generated = await generateWithUserProviderDetailed({
      provider: creds.provider,
      apiKey: creds.apiKey,
      model: creds.model,
      systemInstruction: `${params.systemInstruction}\nYanıtını yalnızca geçerli bir JSON nesnesi olarak döndür, ek açıklama yazma.`,
      userPrompt: params.promptText,
      maxTokens: 1200,
      media,
    });
    return extractJsonPayloadFromText(generated.text);
  }

  function resolveV2FallbackWarning(err: unknown): string {
    if (err instanceof ByokKeyMissingError) {
      return err.message;
    }
    return err instanceof Error && err.message
      ? `AI isteği tamamlanamadı (${err.message}); kural tabanlı yedek gösteriliyor.`
      : BYOK_MISSING_KEY_WARNING;
  }

  app.post('/api/v2/exam-scanner', async (req, res) => {
    const caller = await requireV2Caller(req, res);
    if (!caller) return;
    const body = (req.body ?? {}) as {
      rawText?: string;
      imageBase64?: string;
      mimeType?: string;
    };
    let warning: string | undefined;
    try {
      const parsedJson = await callV2ByokJson(req, caller, {
        systemInstruction:
          'Sen Türk öğrencilerin sınav takvimi ve müfredat belgelerini ayrıştıran bir asistansın. Yalnızca JSON döndür.',
        promptText: `Aşağıdaki sınav takvimi metnini veya görselini analiz et ve {"exams": [{"subject": string, "examTitle": string, "date": "YYYY-MM-DD", "topics": string[], "confidence": number, "needsReview": boolean}]} şemasında döndür. Tarih veya ders belirsizse confidence < 0.8 ve needsReview: true yap. Metin:\n${String(body.rawText ?? '').slice(0, 4000)}`,
        inlineBase64: typeof body.imageBase64 === 'string' ? body.imageBase64 : undefined,
        inlineMimeType: typeof body.mimeType === 'string' ? body.mimeType : undefined,
      });
      const validated = validateExamScannerJson(parsedJson);
      if (validated) {
        res.json({ exams: validated, source: 'ai' });
        return;
      }
    } catch (err) {
      warning = resolveV2FallbackWarning(err);
    }
    const fallback = buildFallbackExamScanner(body.rawText);
    res.json({ ...fallback, ...(warning ? { warning } : {}) });
  });

  app.post('/api/v2/exam-result-scanner', async (req, res) => {
    const caller = await requireV2Caller(req, res);
    if (!caller) return;
    const body = (req.body ?? {}) as {
      rawText?: string;
      imageBase64?: string;
      mimeType?: string;
      fileName?: string;
      defaultExamType?: 'TYT' | 'AYT' | 'LGS' | 'Okul Denemesi';
    };
    let warning: string | undefined;
    try {
      const parsedJson = await callV2ByokJson(req, caller, {
        systemInstruction:
          'Sen Türk lise öğrencilerinin TYT, AYT ve LGS deneme karnesi görsellerini veya PDF sonuç belgelerini ayrıştıran bir asistansın. Yalnızca JSON döndür.',
        promptText: `Aşağıdaki deneme sınavı sonuç belgesi görselini, PDF\'ini veya metnini analiz et ve {"sinavAdi": string, "sinavTipi": "TYT" | "AYT" | "LGS" | "Okul Denemesi", "rows": [{"dersAdi": string, "dogru": number, "yanlis": number, "bos": number}]} JSON formatında döndür. Ders adları Türkçe, Matematik, Fizik, Kimya, Biyoloji, Tarih, Coğrafya, Felsefe, Din Kültürü, Fen Bilimleri, İnkılap Tarihi, İngilizce gibi net Türkçe adlar olsun. Metin/dosya bilgisi:\n${String(body.fileName ?? '')} ${String(body.rawText ?? '').slice(0, 3500)}`,
        inlineBase64: typeof body.imageBase64 === 'string' ? body.imageBase64 : undefined,
        inlineMimeType: typeof body.mimeType === 'string' ? body.mimeType : undefined,
      });
      const validated = validateExamResultMediaJson(parsedJson);
      if (validated) {
        res.json({ ...validated, source: 'ai' });
        return;
      }
    } catch (err) {
      warning = resolveV2FallbackWarning(err);
    }
    const fallback = buildFallbackExamResultMedia({
      rawText: body.rawText,
      fileName: body.fileName,
      defaultExamType: body.defaultExamType,
    });
    res.json({
      ...fallback.result,
      source: fallback.source,
      warning: warning ?? fallback.warning,
    });
  });

  app.post('/api/v2/micro-steps', async (req, res) => {
    const caller = await requireV2Caller(req, res);
    if (!caller) return;
    const body = (req.body ?? {}) as {
      subject?: string;
      topic?: string;
      energyScore?: number;
    };
    const subject = typeof body.subject === 'string' && body.subject.trim() ? body.subject.trim() : 'Matematik';
    const topic = typeof body.topic === 'string' ? body.topic.trim() : '';
    let warning: string | undefined;
    try {
      const parsedJson = await callV2ByokJson(req, caller, {
        systemInstruction:
          'Erteleme yaşayan öğrenciyi ilk 120 saniyede masaya oturtan, son derece somut fiziksel 3 mikro adım üret. Yalnızca JSON döndür.',
        promptText: `Ders: ${subject}, Konu: ${topic || 'Genel'}, Enerji (1-5): ${Number(body.energyScore || 3)}. Şema: {"steps": [{"step": 1, "action": string, "seconds": 40}, {"step": 2, "action": string, "seconds": 40}, {"step": 3, "action": string, "seconds": 40}]}. Toplam süre ~120 saniye olsun.`,
      });
      const validated = validateMicroStepsJson(parsedJson);
      if (validated) {
        res.json({ steps: validated, source: 'ai' });
        return;
      }
    } catch (err) {
      warning = resolveV2FallbackWarning(err);
    }
    const fallback = buildFallbackMicroSteps(subject, topic);
    res.json({ ...fallback, ...(warning ? { warning } : {}) });
  });

  app.post('/api/v2/rescue-week', async (req, res) => {
    const caller = await requireV2Caller(req, res);
    if (!caller) return;
    const body = (req.body ?? {}) as {
      missedBlocks?: Array<
        StudyBlock & {
          id?: string | number;
          subject?: string;
          topic?: string;
          duration_min?: number;
          start_at?: string;
        }
      >;
      existingBlocks?: StudyBlock[];
      energyScore?: number;
    };
    const rawMissed = Array.isArray(body.missedBlocks) ? body.missedBlocks : [];
    const missedBlocks: StudyBlock[] = rawMissed.map((b, idx) => ({
      blockId: Number(b.blockId ?? b.id ?? idx + 1),
      userId: Number(b.userId ?? caller.verifiedUserId ?? 1),
      dersAdi: String(b.dersAdi ?? b.subject ?? 'Genel Tekrar'),
      konuNotu: b.konuNotu ?? b.topic ?? null,
      baslangicZamani: String(b.baslangicZamani ?? b.start_at ?? new Date().toISOString()),
      sureDk: Number(b.sureDk ?? b.duration_min ?? 45),
      molaDk: Number(b.molaDk ?? 10),
      durum: b.durum ?? 'atlandi',
      kaynak: b.kaynak ?? 'kural_motoru',
    }));
    const existingBlocks = Array.isArray(body.existingBlocks) ? body.existingBlocks : [];
    const energyScore = Number(body.energyScore || 3);
    let warning: string | undefined;
    try {
      const parsedJson = await callV2ByokJson(req, caller, {
        systemInstruction:
          'Suçluluk yaratmayan, bilişsel yük sınırını (+60 dk/gün) aşmadan kaçırılan blokları %70 süreye sıkıştırıp sonraki 5 güne dağıtan planlayıcısın. Yalnızca JSON döndür.',
        promptText: `Enerji skoru (1-5): ${energyScore}. Kaçırılan bloklar: ${JSON.stringify(
          missedBlocks.map((b) => ({
            blockId: b.blockId,
            dersAdi: b.dersAdi,
            konuNotu: b.konuNotu,
            originalStartIso: b.baslangicZamani,
            sureDk: b.sureDk,
          }))
        )}. Şema: {"summary": string, "rescuedBlocks": [{"originalBlockId": number, "dersAdi": string, "konuNotu": string, "originalStartIso": string, "newStartIso": ISOString, "durationMin": number, "compressionRatio": 0.7, "strategy": string, "reason": string}]}.`,
      });
      const validated = validateRescueWeekJson(parsedJson);
      if (validated) {
        res.json({ ...validated, source: 'ai' });
        return;
      }
    } catch (err) {
      warning = resolveV2FallbackWarning(err);
    }
    const fallback = buildFallbackRescueWeek({ missedBlocks, existingBlocks, energyScore });
    res.json({ ...fallback, ...(warning ? { warning } : {}) });
  });

  app.post('/api/v2/proof-quiz', async (req, res) => {
    const caller = await requireV2Caller(req, res);
    if (!caller) return;
    const body = (req.body ?? {}) as {
      subject?: string;
      topic?: string;
      durationMin?: number;
    };
    const subject = typeof body.subject === 'string' && body.subject.trim() ? body.subject.trim() : 'Matematik';
    const topic = typeof body.topic === 'string' ? body.topic.trim() : '';
    let warning: string | undefined;
    try {
      const parsedJson = await callV2ByokJson(req, caller, {
        systemInstruction:
          'Odak oturumu sonunda öğrencinin gerçekten çalıştığını doğrulayan 3 adet kısa çoktan seçmeli Türkçe soru üret. Yalnızca JSON döndür.',
        promptText: `Ders: ${subject}, Konu: ${topic || 'Genel'}, Süre: ${Number(body.durationMin || 25)} dk. Şema: {"questions": [{"q": string, "options": [string, string, string, string], "correct_index": number, "explanation": string}]} (tam 3 soru).`,
      });
      const validated = validateProofQuizJson(parsedJson);
      if (validated) {
        res.json({ questions: validated, source: 'ai' });
        return;
      }
    } catch (err) {
      warning = resolveV2FallbackWarning(err);
    }
    const fallback = buildFallbackProofQuiz(subject, topic);
    res.json({ ...fallback, ...(warning ? { warning } : {}) });
  });

  app.post('/api/v2/twin-question', async (req, res) => {
    const caller = await requireV2Caller(req, res);
    if (!caller) return;
    const body = (req.body ?? {}) as {
      subject?: string;
      topic?: string;
      noteText?: string;
      imageBase64?: string;
      mimeType?: string;
    };
    const subject = typeof body.subject === 'string' && body.subject.trim() ? body.subject.trim() : 'Matematik';
    const topic = typeof body.topic === 'string' && body.topic.trim() ? body.topic.trim() : 'Genel Konu';
    const noteText = typeof body.noteText === 'string' ? body.noteText.trim() : '';
    let warning: string | undefined;
    try {
      const parsedJson = await callV2ByokJson(req, caller, {
        systemInstruction:
          'Yanlış yapılan soru görselini veya notunu OCR ile oku, adım adım Türkçe çözüm ve aynı mantığı ölçen 1 adet ikiz çoktan seçmeli soru üret. Yalnızca JSON döndür.',
        promptText: `Ders: ${subject}, Konu: ${topic}, Not: ${noteText}. Şema: {"ocrText": string, "solutionSteps": string[], "twinQuestion": {"q": string, "options": [string, string, string, string], "correct_index": number, "explanation": string}}.`,
        inlineBase64: typeof body.imageBase64 === 'string' ? body.imageBase64 : undefined,
        inlineMimeType: typeof body.mimeType === 'string' ? body.mimeType : undefined,
      });
      const validated = validateTwinQuestionJson(parsedJson);
      if (validated) {
        res.json({ ...validated, source: 'ai' });
        return;
      }
    } catch (err) {
      warning = resolveV2FallbackWarning(err);
    }
    const fallback = buildFallbackTwinQuestion({ subject, topic, noteText });
    res.json({ ...fallback, ...(warning ? { warning } : {}) });
  });

  app.post('/api/v2/parent-digest', async (req, res) => {
    const caller = await requireV2Caller(req, res);
    if (!caller) return;
    const body = (req.body ?? {}) as {
      studentName?: string;
      completedSessions?: number;
      totalMinutes?: number;
      topSubject?: string;
      energySummary?: string;
    };
    const studentName = typeof body.studentName === 'string' && body.studentName.trim() ? body.studentName.trim() : 'Öğrenci';
    const completedSessions = Number(body.completedSessions || 0);
    const totalMinutes = Number(body.totalMinutes || 0);
    const topSubject = typeof body.topSubject === 'string' ? body.topSubject : 'Matematik';
    let warning: string | undefined;
    try {
      const parsedJson = await callV2ByokJson(req, caller, {
        systemInstruction:
          'Veliye çocuğunu yargılamadan, suçlamadan, pozitif ve destekleyici bir dille haftalık özet hazırlayan eğitim koçusun. Yalnızca JSON döndür.',
        promptText: `Öğrenci: ${studentName}, Tamamlanan oturum: ${completedSessions}, Toplam odak: ${totalMinutes} dk, Öne çıkan ders: ${topSubject}, Enerji notu: ${body.energySummary ?? 'Dengeli'}. Şema: {"consistencyScore": number, "highlights": [string, string, string], "energyNote": string, "conversationStarter": string}.`,
      });
      const validated = validateParentDigestJson(parsedJson);
      if (validated) {
        res.json({ ...validated, source: 'ai' });
        return;
      }
    } catch (err) {
      warning = resolveV2FallbackWarning(err);
    }
    const fallback = buildFallbackParentDigest({ studentName, completedSessions, totalMinutes, topSubject });
    res.json({ ...fallback, ...(warning ? { warning } : {}) });
  });

  app.post('/api/v2/remedial-package', async (req, res) => {
    const caller = await requireV2Caller(req, res);
    if (!caller) return;
    const body = (req.body ?? {}) as {
      subject?: string;
      topicId?: string;
      topicName?: string;
      strugglingCount?: number;
    };
    const subject = typeof body.subject === 'string' && body.subject.trim() ? body.subject.trim() : 'Matematik';
    const topicId = typeof body.topicId === 'string' && body.topicId.trim() ? body.topicId.trim() : 'genel';
    const topicName = typeof body.topicName === 'string' && body.topicName.trim() ? body.topicName.trim() : 'Temel Konu';
    let warning: string | undefined;
    try {
      const parsedJson = await callV2ByokJson(req, caller, {
        systemInstruction:
          'Sınıfında belirli bir konuda zorlanan öğrenciler için 25 dakikalık telafi çalışma rehberi ve 5 tarama sorusu hazırlayan öğretmensin. Yalnızca JSON döndür.',
        promptText: `Ders: ${subject}, Konu: ${topicName}, Zorlanan öğrenci sayısı: ${Number(body.strugglingCount || 3)}. Şema: {"title": string, "studyGuide": string, "studyDurationMin": 25, "questions": [{"q": string, "options": [string, string, string, string], "correct_index": number, "explanation": string}]} (5 soru).`,
      });
      const validated = validateRemedialPackageJson(parsedJson, subject, topicId, topicName);
      if (validated) {
        res.json(validated);
        return;
      }
    } catch (err) {
      warning = resolveV2FallbackWarning(err);
    }
    const fallback = buildFallbackRemedialPackage({ subject, topicId, topicName });
    res.json({ ...fallback, ...(warning ? { warning } : {}) });
  });

  app.post('/api/v2/exit-ticket', async (req, res) => {
    const caller = await requireV2Caller(req, res);
    if (!caller) return;
    const body = (req.body ?? {}) as {
      subject?: unknown;
      topicId?: unknown;
      topicName?: unknown;
      strugglingCount?: unknown;
    };
    const subject =
      typeof body.subject === 'string' && body.subject.trim()
        ? body.subject.trim().slice(0, 60)
        : 'Matematik';
    const topicId =
      typeof body.topicId === 'string' && body.topicId.trim()
        ? body.topicId.trim().slice(0, 60)
        : 'genel';
    const topicName =
      typeof body.topicName === 'string' && body.topicName.trim()
        ? body.topicName.trim().slice(0, 120)
        : 'Temel Konu';
    const strugglingCount = Math.max(
      1,
      Math.min(200, Math.round(Number(body.strugglingCount) || 3))
    );

    let warning: string | undefined;
    try {
      const parsedJson = await callV2ByokJson(req, caller, {
        systemInstruction:
          'Sınıf dersi sonunda kavramayı ölçen kısa 5 dakikalık çıkış testi (Exit Ticket) hazırlayan öğretmensin. Yalnızca geçerli JSON döndür.',
        promptText: `Ders: ${subject}, Konu: ${topicName}, Zorlanan öğrenci sayısı: ${strugglingCount}. Öğrencilerin 5 dakikada çözebileceği tam 3 soruluk çoktan seçmeli Türkçe "Çıkış Testi (Exit Ticket)" üret. Yalnızca geçerli JSON döndür: {"title": string, "estimatedMinutes": 5, "questions": [{"q": string, "options": [string, string, string, string], "correct_index": number, "explanation": string}]}.`,
      });

      const validated = validateExitTicketJson(parsedJson, subject, topicId, topicName);
      if (validated) {
        res.json(validated);
        return;
      }
    } catch (err) {
      warning = resolveV2FallbackWarning(err);
    }
    const fallback = buildFallbackExitTicket({ subject, topicId, topicName });
    res.json({ ...fallback, ...(warning ? { warning } : {}) });
  });

  app.post('/api/v2/feynman-evaluate', async (req, res) => {
    const caller = await requireV2Caller(req, res);
    if (!caller) return;
    const body = (req.body ?? {}) as {
      subject?: unknown;
      topic?: unknown;
      summaryText?: unknown;
    };
    const subject =
      typeof body.subject === 'string' && body.subject.trim()
        ? body.subject.trim().slice(0, 60)
        : 'Genel';
    const topic =
      typeof body.topic === 'string' && body.topic.trim()
        ? body.topic.trim().slice(0, 120)
        : '';
    const summaryText =
      typeof body.summaryText === 'string' ? body.summaryText.trim().slice(0, 1500) : '';

    if (summaryText.length < 5) {
      res.status(400).json({ error: 'Lütfen en az birkaç kelimelik bir özet yaz.' });
      return;
    }

    const fallback = evaluateFeynmanSummaryHeuristic({ subject, topic, summaryText });
    let warning: string | undefined;
    try {
      const parsedJson = (await callV2ByokJson(req, caller, {
        systemInstruction:
          'Öğrencinin Feynman tekniğiyle kendi cümleleriyle yazdığı konu özetini nazik, kısa ve yapıcı şekilde değerlendiren eğitim koçusun. Yalnızca geçerli JSON döndür.',
        promptText: `Ders: ${subject}. Konu: ${topic || 'Genel Tekrar'}. Öğrencinin özeti: "${summaryText}". Yalnızca geçerli JSON döndür: {"clarityScore": number (35-98), "strengths": string, "missingHint": string, "encouragement": string}.`,
      })) as Record<string, unknown> | null;

      if (parsedJson && typeof parsedJson.clarityScore === 'number') {
        const clarityScore = Math.max(
          35,
          Math.min(98, Math.round(parsedJson.clarityScore))
        );
        const xpAwarded = clarityScore >= 75 ? 20 : 15;
        res.json({
          subject,
          topic: topic || 'Genel Tekrar',
          clarityScore,
          strengths:
            typeof parsedJson.strengths === 'string' && parsedJson.strengths.trim()
              ? parsedJson.strengths.trim().slice(0, 280)
              : fallback.strengths,
          missingHint:
            typeof parsedJson.missingHint === 'string' && parsedJson.missingHint.trim()
              ? parsedJson.missingHint.trim().slice(0, 280)
              : fallback.missingHint,
          encouragement:
            typeof parsedJson.encouragement === 'string' && parsedJson.encouragement.trim()
              ? parsedJson.encouragement.trim().slice(0, 240)
              : fallback.encouragement,
          xpAwarded,
          source: 'ai',
        });
        return;
      }
    } catch (err) {
      warning = resolveV2FallbackWarning(err);
    }
    res.json({ ...fallback, ...(warning ? { warning } : {}) });
  });

  app.post('/api/v2/live-token', async (req, res) => {
    const caller = await requireV2Caller(req, res);
    if (!caller) return;
    const creds = await resolveV2ByokCredential(req, caller.verifiedUserId);
    const body = (req.body ?? {}) as { model?: string; voiceName?: string };
    const requestedModel =
      typeof body.model === 'string' && body.model.trim() ? body.model.trim() : DEFAULT_LIVE_MODEL;
    const voiceName =
      typeof body.voiceName === 'string' && body.voiceName.trim() ? body.voiceName.trim() : 'Aoede';

    const { token, expiresAt } = signLiveSessionToken({
      scope: caller.scope,
      ttlMs: 5 * 60 * 1000,
    });
    const host = req.get('host') || 'localhost:3000';
    const proto = req.protocol === 'https' ? 'wss' : 'ws';
    const wsUrl = `${proto}://${host}/ws/live`;

    if (!creds || creds.provider !== 'gemini') {
      res.json({
        token,
        expiresAt,
        model: requestedModel,
        voiceName,
        wsUrl,
        directWsBaseUrl: null,
        mode: 'byok_missing',
        serverGeminiConfigured: false,
        userApiKeyConfigured: false,
        warning:
          'Lütfen Profilim > AI Sağlayıcı bölümünden Google Gemini API anahtarınızı girin.',
      });
      return;
    }

    const directWsBaseUrl =
      'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';

    res.json({
      token,
      expiresAt,
      model: requestedModel,
      voiceName,
      wsUrl,
      directWsBaseUrl: creds.source === 'header' ? directWsBaseUrl : null,
      mode: creds.source === 'header' ? 'byok_direct' : 'bridge',
      serverGeminiConfigured: false,
      userApiKeyConfigured: true,
    });
  });

  const httpServer = http.createServer(app);

  // Vite dev middleware veya production static build
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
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

  if (hasDatabaseConfig()) {
    if (!isPersistentEncryptionSecretConfigured()) {
      console.warn(
        '[Security] API_KEY_ENCRYPTION_SECRET veya SESSION_SECRET tanımlı değil; veritabanındaki kullanıcı AI anahtarlarının sunucu yeniden başlatmalarında korunabilmesi için .env içinde tanımlayın.'
      );
    }
    const applySchemaCapabilitySet = (colSet: Set<string>) => {
      schemaCapabilities.focusSessionsMolaVerilenDk = colSet.has('focus_sessions.mola_verilen_dk');
      schemaCapabilities.odakOnayMolaVerilenDk = colSet.has('odak_onay_istekleri.mola_verilen_dk');
      schemaCapabilities.veliSozlesmeOdulCols =
        colSet.has('veli_hedef_sozlesmeleri.odul_hedefi') &&
        colSet.has('veli_hedef_sozlesmeleri.odul_teslim_edildi') &&
        colSet.has('veli_hedef_sozlesmeleri.odul_teslim_tarihi');
    };

    try {
      const pool = createPool();
      const expectedColumns: Array<{ table: string; column: string; ddl: string }> = [
        {
          table: 'focus_sessions',
          column: 'mola_verilen_dk',
          ddl: 'ALTER TABLE IF EXISTS focus_sessions ADD COLUMN IF NOT EXISTS mola_verilen_dk INTEGER NOT NULL DEFAULT 0;',
        },
        {
          table: 'odak_onay_istekleri',
          column: 'mola_verilen_dk',
          ddl: 'ALTER TABLE IF EXISTS odak_onay_istekleri ADD COLUMN IF NOT EXISTS mola_verilen_dk INTEGER NOT NULL DEFAULT 0;',
        },
        {
          table: 'veli_hedef_sozlesmeleri',
          column: 'odul_hedefi',
          ddl: 'ALTER TABLE IF EXISTS veli_hedef_sozlesmeleri ADD COLUMN IF NOT EXISTS odul_hedefi TEXT;',
        },
        {
          table: 'veli_hedef_sozlesmeleri',
          column: 'odul_teslim_edildi',
          ddl: 'ALTER TABLE IF EXISTS veli_hedef_sozlesmeleri ADD COLUMN IF NOT EXISTS odul_teslim_edildi BOOLEAN NOT NULL DEFAULT FALSE;',
        },
        {
          table: 'veli_hedef_sozlesmeleri',
          column: 'odul_teslim_tarihi',
          ddl: 'ALTER TABLE IF EXISTS veli_hedef_sozlesmeleri ADD COLUMN IF NOT EXISTS odul_teslim_tarihi TIMESTAMPTZ;',
        },
      ];

      const queryExistingCols = async () => {
        const { rows } = await pool.query<{ table_name: string; column_name: string }>(
          `SELECT table_name, column_name
           FROM information_schema.columns
           WHERE table_schema = current_schema()
             AND table_name IN ('focus_sessions', 'odak_onay_istekleri', 'veli_hedef_sozlesmeleri')`
        );
        return new Set(rows.map((r) => `${r.table_name}.${r.column_name}`));
      };

      const existingSet = await queryExistingCols();
      applySchemaCapabilitySet(existingSet);

      const missingDdls = expectedColumns
        .filter((c) => !existingSet.has(`${c.table}.${c.column}`))
        .map((c) => c.ddl);

      const queryExistingTables = async () => {
        const { rows: tblRows } = await pool.query<{ table_name: string }>(
          `SELECT table_name
           FROM information_schema.tables
           WHERE table_schema = current_schema()
             AND table_name IN ('assignment_quiz_meta', 'submission_quiz_attempts', 'teacher_templates')`
        );
        return new Set(tblRows.map((r) => r.table_name));
      };

      const applyTableCapabilitySet = (tblSet: Set<string>) => {
        schemaCapabilities.assignmentQuizTables =
          tblSet.has('assignment_quiz_meta') && tblSet.has('submission_quiz_attempts');
        schemaCapabilities.teacherTemplatesTable = tblSet.has('teacher_templates');
      };

      const extraTables: Array<{ name: string; ddl: string }> = [
        {
          name: 'assignment_quiz_meta',
          ddl: `CREATE TABLE IF NOT EXISTS assignment_quiz_meta (
          id SERIAL PRIMARY KEY,
          odev_id INTEGER NOT NULL UNIQUE REFERENCES odevler(odev_id) ON DELETE CASCADE,
          structured_quiz_json JSONB NOT NULL,
          updated_at TIMESTAMPTZ DEFAULT NOW()
        );`,
        },
        {
          name: 'submission_quiz_attempts',
          ddl: `CREATE TABLE IF NOT EXISTS submission_quiz_attempts (
          id SERIAL PRIMARY KEY,
          cevap_id INTEGER NOT NULL UNIQUE REFERENCES odev_cevaplari(cevap_id) ON DELETE CASCADE,
          attempt_json JSONB NOT NULL,
          created_at TIMESTAMPTZ DEFAULT NOW()
        );`,
        },
        {
          name: 'teacher_templates',
          ddl: `CREATE TABLE IF NOT EXISTS teacher_templates (
          id SERIAL PRIMARY KEY,
          ogretmen_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          template_id TEXT NOT NULL UNIQUE,
          share_code TEXT,
          kind TEXT NOT NULL,
          name TEXT NOT NULL,
          author_name TEXT,
          payload_json JSONB NOT NULL,
          is_shared BOOLEAN NOT NULL DEFAULT FALSE,
          created_at TIMESTAMPTZ DEFAULT NOW(),
          updated_at TIMESTAMPTZ DEFAULT NOW()
        );`,
        },
      ];

      const existingTableSet = await queryExistingTables();
      applyTableCapabilitySet(existingTableSet);

      const missingTableDdls = extraTables
        .filter((t) => !existingTableSet.has(t.name))
        .map((t) => t.ddl);

      const allStartupDdls = [...missingDdls, ...missingTableDdls];

      if (allStartupDdls.length > 0) {
        const adminUser = process.env.SQL_ADMIN_USER?.trim();
        const adminPass = process.env.SQL_ADMIN_PASSWORD?.trim();
        const sqlHost = process.env.SQL_HOST?.trim();
        if (!process.env.SUPABASE_DB_HOST?.trim() && sqlHost && adminUser && adminPass) {
          const adminPool = new Pool({
            host: sqlHost,
            port: process.env.SQL_PORT ? Number(process.env.SQL_PORT) : undefined,
            user: adminUser,
            password: adminPass,
            database: process.env.SQL_DB_NAME,
            ...(process.env.SQL_SSL === 'true' ? { ssl: { rejectUnauthorized: false } } : {}),
            max: 1,
            connectionTimeoutMillis: 15000,
          });
          try {
            await adminPool.query(allStartupDdls.join('\n'));
            const refreshedSet = await queryExistingCols();
            applySchemaCapabilitySet(refreshedSet);
            const refreshedTables = await queryExistingTables();
            applyTableCapabilitySet(refreshedTables);
          } catch (ddlErr) {
            const msg = ddlErr instanceof Error ? ddlErr.message : String(ddlErr);
            console.log(
              `[Schema Check] Admin DDL uyarısı (uyumlu mod etkinleştirildi): ${msg}`
            );
          } finally {
            await adminPool.end().catch(() => undefined);
          }
        } else {
          try {
            await pool.query(allStartupDdls.join('\n'));
            const refreshedSet = await queryExistingCols();
            applySchemaCapabilitySet(refreshedSet);
            const refreshedTables = await queryExistingTables();
            applyTableCapabilitySet(refreshedTables);
          } catch (ddlErr) {
            const msg = ddlErr instanceof Error ? ddlErr.message : String(ddlErr);
            console.log(
              `[Schema Check] Ek kolon DDL uyarısı (uyumlu mod etkinleştirildi): ${msg}`
            );
          }
        }
      }
    } catch (schemaErr) {
      const msg = schemaErr instanceof Error ? schemaErr.message : String(schemaErr);
      console.log(`[Schema Check] Ek kolon kontrolü atlandı: ${msg}`);
    }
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
