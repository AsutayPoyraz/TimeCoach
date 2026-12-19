// src/lib/v2Service.ts
// TimeCoach AI v2 istemci servis katmanı:
// - Tüm AI çağrılarını önce Supabase Edge Functions (veya Express /api/v2/*) üzerinden yapar,
//   ağ/kota hatasında kullanıcıya zarif kural tabanlı fallback + retry bilgisi döner.
// - Tüm v2 verilerini (exam_schedules, distraction_events, family_rewards, parent_cheers,
//   curriculum_mastery, user_xp_ledger, institutions, parent_links) hem Supabase hem localStorage ile senkronize eder.

import { supabase } from './supabase';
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
  type ExamScannerResponsePayload,
  type MicroStepsResponsePayload,
  type ParentDigestResponsePayload,
  type ProofQuizResponsePayload,
  type RescueWeekResponsePayload,
  type TwinQuestionResponsePayload,
} from './aiV2Schemas';
import type {
  AiProviderName,
  ClassGroupSummary,
  DistractionTelemetryEvent,
  ExitTicketPayload,
  FamilyBusyWindow,
  FamilyRewardItem,
  InstitutionMemberRecord,
  InstitutionOverview,
  MasteryHeatmapStudentRow,
  MasteryHeatmapTopicCol,
  ParentAutonomyLevel,
  ParentCheerBadge,
  RemedialPackagePayload,
  StudyBlock,
  TeacherStudentDetail,
  WeeklyParentDigest,
  XpLeagueEntry,
} from '../types/timecoach';
import { mergeRealDataIntoMasteryHeatmap } from '../utils/coachingSuite2';
import {
  buildFallbackExamResultMedia,
  validateExamResultMediaJson,
  type ExamResultRow,
  type ParsedExamResultMediaPayload,
} from '../utils/examResultMedia';

export const BYOK_MISSING_KEY_WARNING =
  'Lütfen Profilim > AI Sağlayıcı bölümünden API anahtarınızı girin.';

const BYOK_SESSION_STORAGE_KEY = 'timecoach_byok_active_v1';

export interface ClientByokCredentials {
  provider: AiProviderName;
  apiKey: string;
  model?: string | null;
}

let inMemoryByokCredentials: ClientByokCredentials | null = null;

export function setClientByokCredentials(creds: ClientByokCredentials | null): void {
  if (!creds || !creds.apiKey.trim()) {
    inMemoryByokCredentials = null;
    try {
      window.sessionStorage.removeItem(BYOK_SESSION_STORAGE_KEY);
    } catch {
      // yoksay
    }
    return;
  }
  const normalized: ClientByokCredentials = {
    provider: creds.provider,
    apiKey: creds.apiKey.trim(),
    model: creds.model?.trim() || null,
  };
  inMemoryByokCredentials = normalized;
  try {
    window.sessionStorage.setItem(BYOK_SESSION_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // yoksay
  }
}

export function clearClientByokCredentials(): void {
  setClientByokCredentials(null);
}

export function getClientByokCredentials(): ClientByokCredentials | null {
  if (inMemoryByokCredentials?.apiKey) {
    return inMemoryByokCredentials;
  }
  try {
    const raw = window.sessionStorage.getItem(BYOK_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ClientByokCredentials>;
    if (
      parsed &&
      typeof parsed.apiKey === 'string' &&
      parsed.apiKey.trim().length >= 6 &&
      (parsed.provider === 'gemini' ||
        parsed.provider === 'groq' ||
        parsed.provider === 'nvidia' ||
        parsed.provider === 'evren')
    ) {
      inMemoryByokCredentials = {
        provider: parsed.provider,
        apiKey: parsed.apiKey.trim(),
        model: typeof parsed.model === 'string' ? parsed.model.trim() || null : null,
      };
      return inMemoryByokCredentials;
    }
  } catch {
    // yoksay
  }
  return null;
}

export function buildByokHeaders(
  override?: Partial<ClientByokCredentials> | null
): Record<string, string> {
  const creds = getClientByokCredentials();
  const provider = override?.provider ?? creds?.provider;
  const apiKey = override?.apiKey?.trim() || creds?.apiKey?.trim() || '';
  const model = override?.model?.trim() || creds?.model?.trim() || '';

  const headers: Record<string, string> = {};
  if (apiKey) {
    headers['x-user-api-key'] = apiKey;
  }
  if (provider) {
    headers['x-user-ai-provider'] = provider;
  }
  if (model) {
    headers['x-user-ai-model'] = model;
  }
  return headers;
}

export const V2_DATA_UPDATED_EVENT = 'timecoach-v2-data-updated';

const DEMO_WORLD_ID_STORAGE_KEY = 'timecoach_demo_world_id_v1';
let inMemoryDemoWorldId: string | null = null;

export function getDemoWorldClientId(): string {
  const validPattern = /^[a-zA-Z0-9_-]{16,64}$/;
  if (typeof window !== 'undefined') {
    try {
      const urlId = new URLSearchParams(window.location.search).get('demoWorld')?.trim();
      if (urlId && validPattern.test(urlId)) {
        window.localStorage.setItem(DEMO_WORLD_ID_STORAGE_KEY, urlId);
        inMemoryDemoWorldId = urlId;
        return urlId;
      }
    } catch {
      // yoksay
    }
    try {
      const stored = window.localStorage.getItem(DEMO_WORLD_ID_STORAGE_KEY)?.trim();
      if (stored && validPattern.test(stored)) {
        inMemoryDemoWorldId = stored;
        return stored;
      }
    } catch {
      // yoksay
    }
  }
  if (inMemoryDemoWorldId && validPattern.test(inMemoryDemoWorldId)) {
    return inMemoryDemoWorldId;
  }
  const generated =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `dw_${crypto.randomUUID().replace(/-/g, '')}`
      : `dw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 14)}${Math.random().toString(36).slice(2, 10)}`;
  inMemoryDemoWorldId = generated;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(DEMO_WORLD_ID_STORAGE_KEY, generated);
    } catch {
      // yoksay
    }
  }
  return generated;
}

const V2_STORAGE_KEYS = {
  distractions: 'timecoach_v2_distractions_v1',
  rewards: 'timecoach_v2_rewards_v1',
  cheers: 'timecoach_v2_cheers_v1',
  digest: 'timecoach_v2_parent_digest_v1',
  institution: 'timecoach_v2_institution_v1',
  xpLedger: 'timecoach_v2_xp_ledger_v1',
  mastery: 'timecoach_v2_mastery_v1',
  microLogs: 'timecoach_v2_micro_logs_v1',
  demoInvitesV2: 'timecoach_v2_parent_invites_v1',
  busyWindows: 'timecoach_v2_family_busy_windows_v1',
  autonomyLevel: 'timecoach_v2_autonomy_level_v1',
  celebratedMilestones: 'timecoach_v2_celebrated_milestones_v1',
} as const;

let activeV2Scope: string | null = null;

export function setV2StorageScope(scope: string | null): void {
  const clean = typeof scope === 'string' ? scope.trim() : '';
  activeV2Scope = clean || null;
}

function scopedV2Key(baseKey: string): string {
  if (activeV2Scope && activeV2Scope !== 'demo') {
    const safeScope = activeV2Scope.replace(/[^a-zA-Z0-9_-]/g, '_');
    return `${baseKey}__${safeScope}`;
  }
  return baseKey;
}

async function getOptionalSupabaseBearerHeader(): Promise<Record<string, string>> {
  if (!supabase) return {};
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (token) {
      return { Authorization: `Bearer ${token}` };
    }
  } catch {
    // yoksay
  }
  return {};
}

async function invokeAiBackend<T extends Record<string, unknown>>(
  edgeFnName: string,
  expressPath: string,
  body: Record<string, unknown>,
  preferEdge: boolean
): Promise<(T & { warning?: string }) | null> {
  const byokHeaders = buildByokHeaders();
  let lastWarning: string | undefined;

  if (preferEdge && supabase) {
    try {
      const { data, error } = await supabase.functions.invoke<T & { error?: string; warning?: string }>(
        edgeFnName,
        {
          body,
          headers: byokHeaders,
        }
      );
      if (!error && data) {
        return data;
      }
      if (error && typeof error.message === 'string' && error.message.includes('400')) {
        lastWarning = BYOK_MISSING_KEY_WARNING;
      }
    } catch {
      // Express /api/v2/* proxy'sine düş
    }
  }

  try {
    const authHeader = await getOptionalSupabaseBearerHeader();
    const callerHeaders: Record<string, string> = authHeader.Authorization
      ? authHeader
      : { 'x-demo-world-id': getDemoWorldClientId() };
    const res = await fetch(expressPath, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...callerHeaders,
        ...byokHeaders,
      },
      body: JSON.stringify(body),
    });
    const parsed = (await res.json().catch(() => null)) as
      | (T & { error?: string; warning?: string })
      | null;
    if (!res.ok) {
      if (parsed?.error || parsed?.warning || res.status === 400 || res.status === 401) {
        return {
          warning: parsed?.warning || parsed?.error || lastWarning || BYOK_MISSING_KEY_WARNING,
        } as T & { warning?: string };
      }
      return null;
    }
    if (parsed && !parsed.warning && lastWarning) {
      parsed.warning = lastWarning;
    }
    return parsed;
  } catch {
    if (lastWarning) {
      return { warning: lastWarning } as T & { warning?: string };
    }
    return null;
  }
}

function resolveFallbackWarning(raw: { warning?: unknown } | null): string | undefined {
  if (typeof raw?.warning === 'string' && raw.warning.trim()) {
    return raw.warning;
  }
  if (!getClientByokCredentials()?.apiKey) {
    return BYOK_MISSING_KEY_WARNING;
  }
  return undefined;
}

export async function callExamScannerAi(params: {
  rawText?: string;
  imageBase64?: string;
  mimeType?: string;
  preferEdge?: boolean;
}): Promise<ExamScannerResponsePayload> {
  const raw = await invokeAiBackend<Record<string, unknown>>(
    'ai-exam-scanner',
    '/api/v2/exam-scanner',
    {
      rawText: params.rawText ?? '',
      imageBase64: params.imageBase64,
      mimeType: params.mimeType,
    },
    Boolean(params.preferEdge)
  );
  const validated = validateExamScannerJson(raw);
  if (validated) {
    return {
      exams: validated,
      source: raw?.source === 'fallback' ? 'fallback' : 'ai',
      warning: typeof raw?.warning === 'string' ? raw.warning : undefined,
    };
  }
  const fb = buildFallbackExamScanner(params.rawText);
  return {
    ...fb,
    warning: resolveFallbackWarning(raw) ?? fb.warning,
  };
}

export async function callExamResultScannerAi(params: {
  rawText?: string;
  imageBase64?: string;
  mimeType?: string;
  fileName?: string;
  defaultExamType?: 'TYT' | 'AYT' | 'LGS' | 'Okul Denemesi';
}): Promise<
  ParsedExamResultMediaPayload & {
    source: 'ai' | 'fallback';
    warning?: string;
    rows: ExamResultRow[];
  }
> {
  const raw = await invokeAiBackend<Record<string, unknown>>(
    'ai-exam-result-scanner',
    '/api/v2/exam-result-scanner',
    {
      rawText: params.rawText ?? '',
      imageBase64: params.imageBase64,
      mimeType: params.mimeType,
      fileName: params.fileName,
      defaultExamType: params.defaultExamType,
    },
    false
  );
  const validated = validateExamResultMediaJson(raw);
  if (validated) {
    return {
      ...validated,
      source: raw?.source === 'fallback' ? 'fallback' : 'ai',
      warning: typeof raw?.warning === 'string' ? raw.warning : undefined,
    };
  }
  const fb = buildFallbackExamResultMedia({
    rawText: params.rawText,
    fileName: params.fileName,
    defaultExamType: params.defaultExamType,
  });
  return {
    ...fb.result,
    source: 'fallback',
    warning: resolveFallbackWarning(raw) ?? fb.warning,
  };
}

export async function callMicroStepsAi(params: {
  subject: string;
  topic?: string | null;
  energyScore?: number;
  preferEdge?: boolean;
}): Promise<MicroStepsResponsePayload> {
  const raw = await invokeAiBackend<Record<string, unknown>>(
    'ai-micro-steps',
    '/api/v2/micro-steps',
    {
      subject: params.subject,
      topic: params.topic ?? '',
      energyScore: params.energyScore ?? 3,
    },
    Boolean(params.preferEdge)
  );
  const validated = validateMicroStepsJson(raw);
  if (validated) {
    return {
      steps: validated,
      source: raw?.source === 'fallback' ? 'fallback' : 'ai',
      warning: typeof raw?.warning === 'string' ? raw.warning : undefined,
    };
  }
  const fb = buildFallbackMicroSteps(params.subject, params.topic);
  return {
    ...fb,
    warning: resolveFallbackWarning(raw) ?? fb.warning,
  };
}

export function buildRescueAvailableSlots(
  existingBlocks: StudyBlock[],
  days = 5
): Array<{ dayLabel: string; startIso: string }> {
  const now = new Date();
  const occupiedMs = existingBlocks
    .map((b) => {
      const start = Date.parse(b.baslangicZamani);
      if (Number.isNaN(start)) return null;
      return { start, end: start + (b.sureDk || 40) * 60_000 };
    })
    .filter((v): v is { start: number; end: number } => Boolean(v));

  const slots: Array<{ dayLabel: string; startIso: string }> = [];
  for (let offset = 0; offset < days; offset += 1) {
    const dayDate = new Date(now);
    dayDate.setDate(now.getDate() + offset);
    const dayLabel = dayDate.toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'short' });
    for (const hour of [16, 17, 18, 19, 20]) {
      const candidate = new Date(dayDate);
      candidate.setHours(hour, 30, 0, 0);
      if (candidate.getTime() <= now.getTime() + 15 * 60_000) continue;
      const candEnd = candidate.getTime() + 35 * 60_000;
      const overlaps = occupiedMs.some((o) => candidate.getTime() < o.end && candEnd > o.start);
      if (!overlaps) {
        slots.push({ dayLabel, startIso: candidate.toISOString() });
      }
    }
  }
  return slots.slice(0, 12);
}

export async function callRescueWeekAi(params: {
  missedBlocks: StudyBlock[];
  existingBlocks: StudyBlock[];
  energyScore: number;
  preferEdge?: boolean;
}): Promise<RescueWeekResponsePayload> {
  const normalizedMissedBlocks = params.missedBlocks.map((b) => ({
    blockId: b.blockId,
    dersAdi: b.dersAdi,
    konuNotu: b.konuNotu,
    baslangicZamani: b.baslangicZamani,
    sureDk: b.sureDk,
    id: String(b.blockId),
    subject: b.dersAdi,
    topic: b.konuNotu ?? '',
    duration_min: b.sureDk,
    start_at: b.baslangicZamani,
  }));
  const availableSlots = buildRescueAvailableSlots(params.existingBlocks);

  const raw = await invokeAiBackend<Record<string, unknown>>(
    'ai-rescue-week',
    '/api/v2/rescue-week',
    {
      missedBlocks: normalizedMissedBlocks,
      existingBlocks: params.existingBlocks,
      energyScore: params.energyScore,
      availableSlots,
    },
    Boolean(params.preferEdge)
  );
  const validated = validateRescueWeekJson(raw);
  if (validated) {
    return {
      ...validated,
      source: raw?.source === 'fallback' ? 'fallback' : 'ai',
      warning: typeof raw?.warning === 'string' ? raw.warning : undefined,
    };
  }
  const fb = buildFallbackRescueWeek(params);
  return {
    ...fb,
    warning: resolveFallbackWarning(raw) ?? fb.warning,
  };
}

export async function callProofQuizAi(params: {
  subject: string;
  topic?: string | null;
  durationMin: number;
  preferEdge?: boolean;
}): Promise<ProofQuizResponsePayload> {
  const raw = await invokeAiBackend<Record<string, unknown>>(
    'ai-proof-quiz',
    '/api/v2/proof-quiz',
    {
      subject: params.subject,
      topic: params.topic ?? '',
      durationMin: params.durationMin,
    },
    Boolean(params.preferEdge)
  );
  const validated = validateProofQuizJson(raw);
  if (validated) {
    return {
      questions: validated,
      source: raw?.source === 'fallback' ? 'fallback' : 'ai',
      warning: typeof raw?.warning === 'string' ? raw.warning : undefined,
    };
  }
  const fb = buildFallbackProofQuiz(params.subject, params.topic);
  return {
    ...fb,
    warning: resolveFallbackWarning(raw) ?? fb.warning,
  };
}

export async function callTwinQuestionAi(params: {
  subject: string;
  topic: string;
  noteText?: string;
  imageBase64?: string;
  mimeType?: string;
  preferEdge?: boolean;
}): Promise<TwinQuestionResponsePayload> {
  const raw = await invokeAiBackend<Record<string, unknown>>(
    'ai-twin-question',
    '/api/v2/twin-question',
    {
      subject: params.subject,
      topic: params.topic,
      noteText: params.noteText ?? '',
      imageBase64: params.imageBase64,
      mimeType: params.mimeType,
    },
    Boolean(params.preferEdge)
  );
  const validated = validateTwinQuestionJson(raw);
  if (validated) {
    return {
      ...validated,
      source: raw?.source === 'fallback' ? 'fallback' : 'ai',
      warning: typeof raw?.warning === 'string' ? raw.warning : undefined,
    };
  }
  const fb = buildFallbackTwinQuestion(params);
  return {
    ...fb,
    warning: resolveFallbackWarning(raw) ?? fb.warning,
  };
}

export async function callParentDigestAi(params: {
  studentName: string;
  completedSessions: number;
  totalMinutes: number;
  topSubject?: string;
  energySummary?: string;
  preferEdge?: boolean;
}): Promise<ParentDigestResponsePayload> {
  const raw = await invokeAiBackend<Record<string, unknown>>(
    'ai-parent-digest',
    '/api/v2/parent-digest',
    {
      studentName: params.studentName,
      completedSessions: params.completedSessions,
      totalMinutes: params.totalMinutes,
      topSubject: params.topSubject ?? 'Matematik',
      energySummary: params.energySummary ?? 'Dengeli',
    },
    Boolean(params.preferEdge)
  );
  const validated = validateParentDigestJson(raw);
  if (validated) {
    return {
      ...validated,
      source: raw?.source === 'fallback' ? 'fallback' : 'ai',
      warning: typeof raw?.warning === 'string' ? raw.warning : undefined,
    };
  }
  const fb = buildFallbackParentDigest(params);
  return {
    ...fb,
    warning: resolveFallbackWarning(raw) ?? fb.warning,
  };
}

export async function callRemedialPackageAi(params: {
  subject: string;
  topicId: string;
  topicName: string;
  strugglingCount: number;
  preferEdge?: boolean;
}): Promise<RemedialPackagePayload> {
  const raw = await invokeAiBackend<Record<string, unknown>>(
    'ai-remedial-package',
    '/api/v2/remedial-package',
    {
      subject: params.subject,
      topicId: params.topicId,
      topicName: params.topicName,
      strugglingCount: params.strugglingCount,
    },
    Boolean(params.preferEdge)
  );
  const validated = validateRemedialPackageJson(
    raw,
    params.subject,
    params.topicId,
    params.topicName
  );
  if (validated) {
    return {
      ...validated,
      source: raw?.source === 'fallback' ? 'fallback' : 'ai',
      warning: typeof raw?.warning === 'string' ? raw.warning : undefined,
    };
  }
  const fb = buildFallbackRemedialPackage(params);
  return {
    ...fb,
    warning: resolveFallbackWarning(raw) ?? fb.warning,
  };
}

export async function callExitTicketAi(params: {
  subject: string;
  topicId: string;
  topicName: string;
  strugglingCount: number;
  preferEdge?: boolean;
}): Promise<ExitTicketPayload> {
  const raw = await invokeAiBackend<Record<string, unknown>>(
    'ai-exit-ticket',
    '/api/v2/exit-ticket',
    {
      subject: params.subject,
      topicId: params.topicId,
      topicName: params.topicName,
      strugglingCount: params.strugglingCount,
    },
    Boolean(params.preferEdge)
  );
  const validated = validateExitTicketJson(
    raw,
    params.subject,
    params.topicId,
    params.topicName
  );
  if (validated) {
    return {
      ...validated,
      source: raw?.source === 'fallback' ? 'fallback' : 'ai',
      warning: typeof raw?.warning === 'string' ? raw.warning : undefined,
    };
  }
  const fb = buildFallbackExitTicket(params);
  return {
    ...fb,
    warning: resolveFallbackWarning(raw) ?? fb.warning,
  };
}

export interface LiveTokenResponse {
  token: string;
  expiresAt: string;
  model: string;
  wsUrl: string;
  directWsUrl?: string | null;
  directWsBaseUrl?: string | null;
  mode?: 'byok_direct' | 'bridge' | 'byok_missing';
  serverGeminiConfigured: boolean;
  userApiKeyConfigured?: boolean;
  warning?: string;
}

export async function fetchLiveVoiceToken(
  preferEdge = false,
  options?: {
    model?: string;
    voiceName?: string;
    userGeminiApiKey?: string | null;
  }
): Promise<LiveTokenResponse | null> {
  const overrideCreds = options?.userGeminiApiKey?.trim()
    ? {
        provider: 'gemini' as const,
        apiKey: options.userGeminiApiKey.trim(),
        model: options.model ?? null,
      }
    : null;
  const byokHeaders = buildByokHeaders(overrideCreds);
  const payload = {
    model: options?.model,
    voiceName: options?.voiceName,
  };

  if (preferEdge && supabase) {
    try {
      const { data, error } = await supabase.functions.invoke<LiveTokenResponse>(
        'gemini-live-token',
        {
          body: payload,
          headers: byokHeaders,
        }
      );
      if (!error && data && (data.mode === 'byok_direct' || data.directWsBaseUrl || data.directWsUrl)) {
        return data;
      }
    } catch {
      // Express /api/v2/live-token'a düş
    }
  }
  try {
    const authHeader = await getOptionalSupabaseBearerHeader();
    const callerHeaders: Record<string, string> = authHeader.Authorization
      ? authHeader
      : { 'x-demo-world-id': getDemoWorldClientId() };
    const res = await fetch('/api/v2/live-token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...callerHeaders,
        ...byokHeaders,
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return null;
    return (await res.json()) as LiveTokenResponse;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Storage Upload (mistake-images & exam-schedules buckets + base64 fallback)
// ---------------------------------------------------------------------------
async function fileToBase64(file: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const str = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = str.indexOf(',');
      resolve(commaIdx >= 0 ? str.slice(commaIdx + 1) : str);
    };
    reader.onerror = () => reject(new Error('Dosya okunamadı.'));
    reader.readAsDataURL(file);
  });
}

async function uploadToPrivateBucket(params: {
  bucket: 'mistake-images' | 'exam-schedules';
  file: File;
}): Promise<{ publicUrl: string | null; base64: string; mimeType: string }> {
  const mimeType = params.file.type || 'image/jpeg';
  const base64 = await fileToBase64(params.file);

  if (supabase) {
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const authUid = sessionData.session?.user?.id;
      if (authUid) {
        const ext = params.file.name.split('.').pop() || 'jpg';
        const objectPath = `${authUid}/${Date.now()}.${ext}`;
        const { error } = await supabase.storage
          .from(params.bucket)
          .upload(objectPath, params.file, { upsert: true });
        if (!error) {
          const { data: signedData } = await supabase.storage
            .from(params.bucket)
            .createSignedUrl(objectPath, 60 * 60 * 24 * 7);
          if (signedData?.signedUrl) {
            return { publicUrl: signedData.signedUrl, base64, mimeType };
          }
          const { data: urlData } = supabase.storage
            .from(params.bucket)
            .getPublicUrl(objectPath);
          if (urlData?.publicUrl) {
            return { publicUrl: urlData.publicUrl, base64, mimeType };
          }
        }
      }
    } catch {
      // Yerel data URL fallback
    }
  }

  return {
    publicUrl: `data:${mimeType};base64,${base64}`,
    base64,
    mimeType,
  };
}

export async function uploadMistakeImageToStorage(params: {
  file: File;
  userId: string;
}): Promise<{ publicUrl: string | null; base64: string; mimeType: string }> {
  return uploadToPrivateBucket({ bucket: 'mistake-images', file: params.file });
}

export async function uploadExamScheduleToStorage(params: {
  file: File;
  userId?: string;
}): Promise<{ publicUrl: string | null; base64: string; mimeType: string }> {
  return uploadToPrivateBucket({ bucket: 'exam-schedules', file: params.file });
}

export async function syncStudyBlockToSupabase(_draft: {
  dersAdi: string;
  konuNotu?: string | null;
  baslangicZamani: string;
  sureDk: number;
}): Promise<void> {
  // Çalışma blokları /api/blocks ve PostgreSQL deposu üzerinden kalıcı kaydedilir.
}

export async function syncExamScheduleToSupabase(_ev: {
  baslik: string;
  dersAdi: string;
  tarih: string;
  not?: string;
  sourceFileUrl?: string | null;
}): Promise<void> {
  // Sınav takvimi /api/academic üzerinden kalıcı kaydedilir.
}

// ---------------------------------------------------------------------------
// LocalStorage + Sunucu Senkronize V2 Veri Depoları
// ---------------------------------------------------------------------------
export interface V2SyncedState {
  requireParentFocusApproval?: boolean;
  autonomyLevel?: ParentAutonomyLevel;
  familyBusyWindows?: FamilyBusyWindow[];
  celebratedMilestoneIds?: string[];
  rewards?: FamilyRewardItem[];
  cheers?: ParentCheerBadge[];
  xpLedger?: Record<string, number>;
  distractions?: DistractionTelemetryEvent[];
  parentDigest?: WeeklyParentDigest | null;
  updatedAt?: string;
}

const memoryFallbackStore = new Map<string, string>();
let v2MutationListener: ((snapshot: V2SyncedState) => void) | null = null;

export function registerV2MutationListener(
  listener: ((snapshot: V2SyncedState) => void) | null
): () => void {
  v2MutationListener = listener;
  return () => {
    if (v2MutationListener === listener) {
      v2MutationListener = null;
    }
  };
}

function getRawV2Item(key: string): string | null {
  if (typeof window === 'undefined') {
    return memoryFallbackStore.get(key) ?? null;
  }
  try {
    return window.localStorage.getItem(key);
  } catch {
    return memoryFallbackStore.get(key) ?? null;
  }
}

function setRawV2Item(key: string, serialized: string, dispatchEvent = true): boolean {
  const prev = getRawV2Item(key);
  const changed = prev !== serialized;
  if (typeof window === 'undefined') {
    memoryFallbackStore.set(key, serialized);
    return changed;
  }
  try {
    window.localStorage.setItem(key, serialized);
    if (dispatchEvent && changed) {
      window.dispatchEvent(new CustomEvent(V2_DATA_UPDATED_EVENT, { detail: { key } }));
    }
  } catch {
    memoryFallbackStore.set(key, serialized);
  }
  return changed;
}

function readJson<T>(key: string, fallback: T): T {
  const targetKey = scopedV2Key(key);
  try {
    const raw = getRawV2Item(targetKey);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T, notifyServer = false): T {
  const targetKey = scopedV2Key(key);
  const serialized = JSON.stringify(value);
  setRawV2Item(targetKey, serialized, true);
  if (notifyServer && v2MutationListener) {
    try {
      v2MutationListener(extractV2Snapshot());
    } catch {
      // yoksay
    }
  }
  return value;
}

export function extractV2Snapshot(): V2SyncedState {
  return {
    rewards: readJson<FamilyRewardItem[] | null>(V2_STORAGE_KEYS.rewards, null) ?? DEFAULT_REWARDS,
    cheers: readJson<ParentCheerBadge[]>(V2_STORAGE_KEYS.cheers, []),
    xpLedger: readJson<Record<string, number>>(V2_STORAGE_KEYS.xpLedger, {}),
    distractions: readJson<DistractionTelemetryEvent[]>(V2_STORAGE_KEYS.distractions, []),
    parentDigest: readJson<WeeklyParentDigest | null>(V2_STORAGE_KEYS.digest, null),
    familyBusyWindows: readJson<FamilyBusyWindow[]>(V2_STORAGE_KEYS.busyWindows, []),
    autonomyLevel: readJson<ParentAutonomyLevel>(V2_STORAGE_KEYS.autonomyLevel, 'rehberli'),
    celebratedMilestoneIds: readJson<string[]>(V2_STORAGE_KEYS.celebratedMilestones, []),
    updatedAt: new Date().toISOString(),
  };
}

export function hydrateV2FromServer(snapshot: Partial<V2SyncedState> | null | undefined): boolean {
  if (!snapshot || typeof snapshot !== 'object') return false;
  let anyChanged = false;
  if (Array.isArray(snapshot.rewards)) {
    if (setRawV2Item(scopedV2Key(V2_STORAGE_KEYS.rewards), JSON.stringify(snapshot.rewards), false)) {
      anyChanged = true;
    }
  }
  if (Array.isArray(snapshot.cheers)) {
    if (setRawV2Item(scopedV2Key(V2_STORAGE_KEYS.cheers), JSON.stringify(snapshot.cheers), false)) {
      anyChanged = true;
    }
  }
  if (snapshot.xpLedger && typeof snapshot.xpLedger === 'object' && !Array.isArray(snapshot.xpLedger)) {
    if (setRawV2Item(scopedV2Key(V2_STORAGE_KEYS.xpLedger), JSON.stringify(snapshot.xpLedger), false)) {
      anyChanged = true;
    }
  }
  if (Array.isArray(snapshot.distractions)) {
    if (setRawV2Item(scopedV2Key(V2_STORAGE_KEYS.distractions), JSON.stringify(snapshot.distractions), false)) {
      anyChanged = true;
    }
  }
  if (snapshot.parentDigest !== undefined) {
    if (setRawV2Item(scopedV2Key(V2_STORAGE_KEYS.digest), JSON.stringify(snapshot.parentDigest), false)) {
      anyChanged = true;
    }
  }
  if (Array.isArray(snapshot.familyBusyWindows)) {
    if (setRawV2Item(scopedV2Key(V2_STORAGE_KEYS.busyWindows), JSON.stringify(snapshot.familyBusyWindows), false)) {
      anyChanged = true;
    }
  }
  if (
    snapshot.autonomyLevel === 'rehberli' ||
    snapshot.autonomyLevel === 'dengeli' ||
    snapshot.autonomyLevel === 'ozgur'
  ) {
    if (setRawV2Item(scopedV2Key(V2_STORAGE_KEYS.autonomyLevel), JSON.stringify(snapshot.autonomyLevel), false)) {
      anyChanged = true;
    }
  }
  if (Array.isArray(snapshot.celebratedMilestoneIds)) {
    if (setRawV2Item(scopedV2Key(V2_STORAGE_KEYS.celebratedMilestones), JSON.stringify(snapshot.celebratedMilestoneIds), false)) {
      anyChanged = true;
    }
  }
  if (anyChanged && typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent(V2_DATA_UPDATED_EVENT, { detail: { key: 'hydrated' } }));
    } catch {
      // yoksay
    }
  }
  return anyChanged;
}

export function clearV2LocalStorage(): void {
  const keysToDelete = new Set<string>();
  for (const baseKey of Object.values(V2_STORAGE_KEYS)) {
    keysToDelete.add(scopedV2Key(baseKey));
    if (!activeV2Scope || activeV2Scope === 'demo') {
      keysToDelete.add(baseKey);
    }
  }
  for (const key of keysToDelete) {
    memoryFallbackStore.delete(key);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(key);
      } catch {
        // yoksay
      }
    }
  }
  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent(V2_DATA_UPDATED_EVENT, { detail: { key: 'cleared' } }));
    } catch {
      // yoksay
    }
  }
}

// Distraction Events
export function listDistractionEvents(): DistractionTelemetryEvent[] {
  return readJson<DistractionTelemetryEvent[]>(V2_STORAGE_KEYS.distractions, []);
}

export async function recordDistractionEvent(
  event: Omit<DistractionTelemetryEvent, 'id' | 'createdAt'>,
  _syncSupabase = false
): Promise<DistractionTelemetryEvent> {
  const next: DistractionTelemetryEvent = {
    ...event,
    id: `dist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    createdAt: new Date().toISOString(),
  };
  const current = listDistractionEvents();
  // writeJson(..., true) /api/v2/family-state üzerinden otomatik sunucu senkronizasyonu yapar
  writeJson(V2_STORAGE_KEYS.distractions, [next, ...current].slice(0, 100), true);
  return next;
}

// Micro-Start Logs
export function logMicroStartSession(entry: {
  blockId: number;
  stepsCount: number;
  convertedToFullSession: boolean;
}): void {
  const prev = readJson<Array<typeof entry & { createdAt: string }>>(
    V2_STORAGE_KEYS.microLogs,
    []
  );
  writeJson(
    V2_STORAGE_KEYS.microLogs,
    [{ ...entry, createdAt: new Date().toISOString() }, ...prev].slice(0, 50)
  );
}

// Family Rewards Pool
const DEFAULT_REWARDS: FamilyRewardItem[] = [
  {
    id: 'rew-1',
    parentId: 1,
    studentId: 1,
    title: 'Hafta Sonu Sinema & Kahve Molası',
    requiredXp: 150,
    status: 'active',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'rew-2',
    parentId: 1,
    studentId: 1,
    title: 'Sevdiğin Roman / Çizgi Roman Hediyesi',
    requiredXp: 300,
    status: 'active',
    createdAt: new Date().toISOString(),
  },
];

export function listFamilyRewards(studentId?: string | number): FamilyRewardItem[] {
  const items = readJson<FamilyRewardItem[] | null>(V2_STORAGE_KEYS.rewards, null);
  let resolved: FamilyRewardItem[];
  if (items) {
    resolved = items;
  } else {
    resolved = DEFAULT_REWARDS;
    setRawV2Item(scopedV2Key(V2_STORAGE_KEYS.rewards), JSON.stringify(DEFAULT_REWARDS), false);
  }
  if (studentId === undefined || studentId === null || studentId === '') {
    return resolved;
  }
  const target = String(studentId);
  const matching = resolved.filter((item) => String(item.studentId) === target);
  if (matching.length > 0) {
    return matching;
  }
  const hasOnlySeedDefaults = resolved.every((item) => item.id === 'rew-1' || item.id === 'rew-2');
  return hasOnlySeedDefaults ? resolved.map((item) => ({ ...item, studentId })) : [];
}

export function createFamilyReward(input: {
  parentId: string | number;
  studentId: string | number;
  title: string;
  requiredXp: number;
}): FamilyRewardItem[] {
  const current = listFamilyRewards();
  const next: FamilyRewardItem = {
    id: `rew-${Date.now()}`,
    parentId: input.parentId,
    studentId: input.studentId,
    title: input.title.trim(),
    requiredXp: Math.max(50, Math.round(input.requiredXp)),
    status: 'active',
    createdAt: new Date().toISOString(),
  };
  return writeJson(V2_STORAGE_KEYS.rewards, [next, ...current], true);
}

export function updateFamilyRewardStatus(
  rewardId: string,
  status: FamilyRewardItem['status']
): FamilyRewardItem[] {
  const current = listFamilyRewards();
  const next = current.map((item) => (item.id === rewardId ? { ...item, status } : item));
  return writeJson(V2_STORAGE_KEYS.rewards, next, true);
}

// Parent Cheers
export function listParentCheers(studentId?: string | number): ParentCheerBadge[] {
  const all = readJson<ParentCheerBadge[]>(V2_STORAGE_KEYS.cheers, []);
  if (studentId === undefined || studentId === null || studentId === '') {
    return all;
  }
  const target = String(studentId);
  return all.filter((c) => String(c.studentId) === target);
}

export function sendParentCheer(input: {
  parentId: string | number;
  studentId: string | number;
  badgeType: ParentCheerBadge['badgeType'];
  message: string;
}): ParentCheerBadge[] {
  const current = listParentCheers();
  const next: ParentCheerBadge = {
    id: `cheer-${Date.now()}`,
    parentId: input.parentId,
    studentId: input.studentId,
    badgeType: input.badgeType,
    message: input.message,
    seenAt: null,
    createdAt: new Date().toISOString(),
  };
  return writeJson(V2_STORAGE_KEYS.cheers, [next, ...current].slice(0, 30), true);
}

export function markParentCheerSeen(cheerId: string): ParentCheerBadge[] {
  const current = listParentCheers();
  const now = new Date().toISOString();
  const next = current.map((c) => (c.id === cheerId && !c.seenAt ? { ...c, seenAt: now } : c));
  return writeJson(V2_STORAGE_KEYS.cheers, next, true);
}

// Weekly Parent Digest Cache
export function getCachedParentDigest(): WeeklyParentDigest | null {
  return readJson<WeeklyParentDigest | null>(V2_STORAGE_KEYS.digest, null);
}

export function saveCachedParentDigest(digest: WeeklyParentDigest): WeeklyParentDigest {
  return writeJson(V2_STORAGE_KEYS.digest, digest, true);
}

// Aile Takvimi Meşguliyet Pencereleri, Özerklik Modu & Kilometre Taşı Kutlamaları
export function listFamilyBusyWindows(): FamilyBusyWindow[] {
  return readJson<FamilyBusyWindow[]>(V2_STORAGE_KEYS.busyWindows, []);
}

export function saveFamilyBusyWindows(windows: FamilyBusyWindow[]): FamilyBusyWindow[] {
  return writeJson(V2_STORAGE_KEYS.busyWindows, windows.slice(0, 20), true);
}

export function getStoredAutonomyLevel(): ParentAutonomyLevel {
  return readJson<ParentAutonomyLevel>(V2_STORAGE_KEYS.autonomyLevel, 'rehberli');
}

export function saveStoredAutonomyLevel(level: ParentAutonomyLevel): ParentAutonomyLevel {
  return writeJson(V2_STORAGE_KEYS.autonomyLevel, level, true);
}

export function listCelebratedMilestones(): string[] {
  return readJson<string[]>(V2_STORAGE_KEYS.celebratedMilestones, []);
}

export function markMilestoneCelebrated(milestoneId: string): string[] {
  const prev = listCelebratedMilestones();
  if (prev.includes(milestoneId)) return prev;
  return writeJson(V2_STORAGE_KEYS.celebratedMilestones, [milestoneId, ...prev].slice(0, 24), true);
}

// XP & Haftalık Lig (user_xp_ledger)
const SEED_LEAGUE_ENTRIES: XpLeagueEntry[] = [
  { userId: 'u-1', fullName: 'Elif Aydın', weeklyXp: 420, tier: 'Altın' },
  { userId: 'u-2', fullName: 'Emir Demir', weeklyXp: 365, tier: 'Altın' },
  { userId: 'u-3', fullName: 'Zeynep Arslan', weeklyXp: 260, tier: 'Gümüş' },
  { userId: 'u-4', fullName: 'Sami Kaya', weeklyXp: 195, tier: 'Gümüş' },
  { userId: 'u-5', fullName: 'Kaan Yıldız', weeklyXp: 120, tier: 'Bronz' },
];

function resolveLeagueTier(xp: number): XpLeagueEntry['tier'] {
  if (xp >= 350) return 'Altın';
  if (xp >= 180) return 'Gümüş';
  return 'Bronz';
}

export function getWeeklyXpLeague(currentUser: {
  uid: string;
  fullName: string;
  currentXp: number;
}): XpLeagueEntry[] {
  const stored = readJson<Record<string, number>>(V2_STORAGE_KEYS.xpLedger, {});
  const myXp = Math.max(currentUser.currentXp, stored[currentUser.uid] ?? currentUser.currentXp);

  const others = SEED_LEAGUE_ENTRIES.filter((e) => e.userId !== currentUser.uid);
  const combined: XpLeagueEntry[] = [
    ...others,
    {
      userId: currentUser.uid,
      fullName: currentUser.fullName,
      weeklyXp: myXp,
      tier: resolveLeagueTier(myXp),
      isCurrentUser: true,
    },
  ];
  return combined.sort((a, b) => b.weeklyXp - a.weeklyXp);
}

export function awardUserXp(uid: string, deltaXp: number): number {
  const stored = readJson<Record<string, number>>(V2_STORAGE_KEYS.xpLedger, {});
  const prev = stored[uid] ?? 140;
  const next = Math.max(0, prev + Math.round(deltaXp));
  stored[uid] = next;
  writeJson(V2_STORAGE_KEYS.xpLedger, stored, true);
  return next;
}

export function getUserXpBalance(uid: string, fallbackXp = 140): number {
  const stored = readJson<Record<string, number>>(V2_STORAGE_KEYS.xpLedger, {});
  return stored[uid] ?? fallbackXp;
}

// Teacher Class Mastery Heatmap Data
const DEFAULT_TOPIC_COLS: MasteryHeatmapTopicCol[] = [
  { topicId: 'mat-ayt-1', subject: 'Matematik', topicName: 'Fonksiyonlar ve Polinomlar' },
  { topicId: 'mat-ayt-3', subject: 'Matematik', topicName: 'Türev ve Ekstremum' },
  { topicId: 'mat-ayt-4', subject: 'Matematik', topicName: 'İntegral ve Alan' },
  { topicId: 'fiz-ayt-1', subject: 'Fizik', topicName: 'Elektrik ve Manyetizma' },
  { topicId: 'kim-ayt-1', subject: 'Kimya', topicName: 'Kimyasal Denge' },
  { topicId: 'tur-tyt-1', subject: 'Türkçe', topicName: 'Paragraf Analizi' },
];

export function buildClassMasteryHeatmapData(
  students: Array<{ userId: number; adSoyad: string }>,
  options?: {
    classGroups?: ClassGroupSummary[];
    studentDetailsById?: Record<number, TeacherStudentDetail | undefined>;
  }
): {
  topics: MasteryHeatmapTopicCol[];
  rows: MasteryHeatmapStudentRow[];
  hasRealSignals: boolean;
  liveCellCount: number;
} {
  const saved = readJson<Record<string, Record<string, { score: number; mistakeCount: number }>>>(
    V2_STORAGE_KEYS.mastery,
    {}
  );

  const effectiveStudents =
    students.length > 0
      ? students
      : [
          { userId: 1, adSoyad: 'Deniz Yılmaz' },
          { userId: 2, adSoyad: 'Elif Aydın' },
          { userId: 3, adSoyad: 'Emir Demir' },
          { userId: 4, adSoyad: 'Sami Kaya' },
          { userId: 5, adSoyad: 'Zeynep Arslan' },
        ];

  const baseRows: MasteryHeatmapStudentRow[] = effectiveStudents.map((stu, sIdx) => {
    const existing = saved[String(stu.userId)] ?? {};
    const scoresByTopic: Record<string, { score: number; mistakeCount: number }> = {};

    DEFAULT_TOPIC_COLS.forEach((col, tIdx) => {
      if (existing[col.topicId]) {
        scoresByTopic[col.topicId] = existing[col.topicId];
      } else {
        // Deterministik eğitim verisi (sütun 1: Türev düşük puanlı başlangıç eşiği)
        const baseSeed = ((sIdx * 19 + tIdx * 23) % 68) + 25;
        const score = tIdx === 1 && sIdx % 2 === 0 ? 32 + sIdx * 3 : Math.min(96, baseSeed);
        const mistakeCount = score < 40 ? 4 : score < 75 ? 2 : 0;
        scoresByTopic[col.topicId] = { score, mistakeCount };
      }
    });

    return {
      studentId: stu.userId,
      studentName: stu.adSoyad,
      scoresByTopic,
    };
  });

  const merged = mergeRealDataIntoMasteryHeatmap({
    topics: DEFAULT_TOPIC_COLS,
    baseRows,
    classGroups: options?.classGroups,
    studentDetailsById: options?.studentDetailsById,
  });

  return {
    topics: DEFAULT_TOPIC_COLS,
    rows: merged.rows,
    hasRealSignals: merged.hasRealSignals,
    liveCellCount: merged.liveCellCount,
  };
}

// Institution B2B Overview Store
const DEFAULT_INSTITUTION: InstitutionOverview = {
  id: 'inst-anadolu-1',
  name: 'Anadolu Fen & Dershane Kampüsü',
  seatLimit: 120,
  usedSeats: 8,
  members: [
    {
      id: 'm-1',
      fullName: 'Ahmet Kaya',
      email: 'ahmet.kaya@anadolukoleji.edu.tr',
      role: 'teacher',
      className: '11-A Sayısal',
      avgNet: 0,
      weeklyFocusMin: 0,
      active: true,
    },
    {
      id: 'm-2',
      fullName: 'Merve Öztürk',
      email: 'merve.ozturk@anadolukoleji.edu.tr',
      role: 'teacher',
      className: '12-B AYT',
      avgNet: 0,
      weeklyFocusMin: 0,
      active: true,
    },
    {
      id: 'm-3',
      fullName: 'Deniz Yılmaz',
      email: 'deniz.yilmaz@ogrenci.edu.tr',
      role: 'student',
      className: '11-A Sayısal',
      avgNet: 74.5,
      weeklyFocusMin: 420,
      active: true,
    },
    {
      id: 'm-4',
      fullName: 'Elif Aydın',
      email: 'elif.aydin@ogrenci.edu.tr',
      role: 'student',
      className: '11-A Sayısal',
      avgNet: 82.0,
      weeklyFocusMin: 510,
      active: true,
    },
    {
      id: 'm-5',
      fullName: 'Emir Demir',
      email: 'emir.demir@ogrenci.edu.tr',
      role: 'student',
      className: '11-A Sayısal',
      avgNet: 68.25,
      weeklyFocusMin: 360,
      active: true,
    },
    {
      id: 'm-6',
      fullName: 'Sami Kaya',
      email: 'sami.kaya@ogrenci.edu.tr',
      role: 'student',
      className: '12-B AYT',
      avgNet: 79.75,
      weeklyFocusMin: 465,
      active: true,
    },
    {
      id: 'm-7',
      fullName: 'Zeynep Arslan',
      email: 'zeynep.arslan@ogrenci.edu.tr',
      role: 'student',
      className: '12-B AYT',
      avgNet: 85.5,
      weeklyFocusMin: 540,
      active: true,
    },
    {
      id: 'm-8',
      fullName: 'Dr. Emre Aydın',
      email: 'yonetim@anadolukoleji.edu.tr',
      role: 'admin',
      className: 'Yönetim',
      avgNet: 0,
      weeklyFocusMin: 0,
      active: true,
    },
  ],
  classSummaries: [],
};

function recomputeInstitutionSummaries(inst: InstitutionOverview): InstitutionOverview {
  const byClass = new Map<string, InstitutionMemberRecord[]>();
  for (const m of inst.members) {
    if (m.role === 'admin') continue;
    const list = byClass.get(m.className) ?? [];
    list.push(m);
    byClass.set(m.className, list);
  }
  const classSummaries = Array.from(byClass.entries()).map(([className, members]) => {
    const students = members.filter((m) => m.role === 'student');
    const teacher = members.find((m) => m.role === 'teacher');
    const avgNet =
      students.length > 0
        ? Math.round((students.reduce((s, x) => s + x.avgNet, 0) / students.length) * 100) / 100
        : 0;
    const avgFocusMin =
      students.length > 0
        ? Math.round(students.reduce((s, x) => s + x.weeklyFocusMin, 0) / students.length)
        : 0;
    return {
      className,
      studentCount: students.length,
      teacherName: teacher?.fullName ?? 'Atanmamış',
      avgNet,
      avgFocusMin,
      completionPct: Math.min(98, Math.max(55, Math.round((avgFocusMin / 500) * 100))),
    };
  });
  return {
    ...inst,
    usedSeats: inst.members.filter((m) => m.active).length,
    classSummaries,
  };
}

export function getInstitutionOverview(): InstitutionOverview {
  const stored = readJson<InstitutionOverview | null>(V2_STORAGE_KEYS.institution, null);
  const base = stored ?? DEFAULT_INSTITUTION;
  return recomputeInstitutionSummaries(base);
}

export function importInstitutionCsvMembers(
  newMembers: Array<{
    fullName: string;
    email: string;
    role: 'teacher' | 'student';
    className: string;
  }>
): { overview: InstitutionOverview; addedCount: number; skippedLimitCount: number } {
  const current = getInstitutionOverview();
  const existingEmails = new Set(current.members.map((m) => m.email.toLowerCase()));
  const updatedMembers = [...current.members];
  let addedCount = 0;
  let skippedLimitCount = 0;

  for (const row of newMembers) {
    const cleanEmail = row.email.trim().toLowerCase();
    if (!cleanEmail || existingEmails.has(cleanEmail)) continue;
    if (updatedMembers.filter((m) => m.active).length >= current.seatLimit) {
      skippedLimitCount += 1;
      continue;
    }
    existingEmails.add(cleanEmail);
    updatedMembers.push({
      id: `m-${Date.now()}-${addedCount}`,
      fullName: row.fullName.trim(),
      email: cleanEmail,
      role: row.role,
      className: row.className.trim() || '11-A Sayısal',
      avgNet: row.role === 'student' ? 65 : 0,
      weeklyFocusMin: row.role === 'student' ? 240 : 0,
      active: true,
    });
    addedCount += 1;
  }

  const saved = writeJson(
    V2_STORAGE_KEYS.institution,
    recomputeInstitutionSummaries({ ...current, members: updatedMembers })
  );
  return { overview: saved, addedCount, skippedLimitCount };
}

export function toggleInstitutionMemberActive(memberId: string): InstitutionOverview {
  const current = getInstitutionOverview();
  const next = recomputeInstitutionSummaries({
    ...current,
    members: current.members.map((m) => (m.id === memberId ? { ...m, active: !m.active } : m)),
  });
  return writeJson(V2_STORAGE_KEYS.institution, next);
}

export function updateInstitutionNameAndQuota(
  name: string,
  seatLimit: number
): InstitutionOverview {
  const current = getInstitutionOverview();
  const next = recomputeInstitutionSummaries({
    ...current,
    name: name.trim() || current.name,
    seatLimit: Math.max(current.usedSeats, Math.min(5000, Math.round(seatLimit))),
  });
  return writeJson(V2_STORAGE_KEYS.institution, next);
}

// 15-dakikalık Supabase / Yerel 6 haneli Veli Davet Kodu Yardımcıları
export async function syncThemeModeToSupabase(_themeMode: 'light' | 'dark' | 'oled'): Promise<void> {
  // Tema tercihi localStorage üzerinden istemci tarafında kalıcı saklanır.
}

export async function awardXpToSupabaseProfile(_deltaXp: number, _reason: string): Promise<void> {
  // XP defteri awardUserXp -> /api/v2/family-state üzerinden senkronize edilir.
}

export async function callFeynmanEvaluateAi(params: {
  subject: string;
  topic?: string | null;
  summaryText: string;
}): Promise<import('../types/timecoach').FeynmanEvaluationResult & { warning?: string }> {
  const safeTopic = params.topic ?? '';
  const { evaluateFeynmanSummaryHeuristic } = await import('../utils/purposeFeatures');
  const fallback = evaluateFeynmanSummaryHeuristic({
    subject: params.subject,
    topic: safeTopic,
    summaryText: params.summaryText,
  });
  try {
    const authHeader = await getOptionalSupabaseBearerHeader();
    const callerHeaders: Record<string, string> = authHeader.Authorization
      ? authHeader
      : { 'x-demo-world-id': getDemoWorldClientId() };
    const res = await fetch('/api/v2/feynman-evaluate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...callerHeaders },
      body: JSON.stringify({ ...params, topic: safeTopic }),
    });
    if (!res.ok) return fallback;
    const json = await res.json();
    if (json && typeof json.clarityScore === 'number') {
      return {
        subject: params.subject,
        topic: safeTopic,
        clarityScore: json.clarityScore,
        strengths: String(json.strengths ?? fallback.strengths),
        missingHint: String(json.missingHint ?? fallback.missingHint),
        encouragement: String(json.encouragement ?? fallback.encouragement),
        xpAwarded: typeof json.xpAwarded === 'number' ? json.xpAwarded : fallback.xpAwarded,
        source: json.source === 'ai' ? 'ai' : 'heuristic',
        modelUsed: typeof json.modelUsed === 'string' ? json.modelUsed : undefined,
        warning: typeof json.warning === 'string' ? json.warning : undefined,
      };
    }
    return fallback;
  } catch {
    return fallback;
  }
}

