// src/lib/aiProviders.ts
// Çoklu AI Sağlayıcı Bağlantısı (Google Gemini, Groq, NVIDIA Build NIM, EVREN OpenAI-Uyumlu API),
// E1: EVREN API endpoint/405 düzeltmesi (https://evren-llmapi.ssyz.org.tr/v1/chat/completions),
// E2: 401/403, 429, 503/UNAVAILABLE ve 405 hata ayrımı + üstel geri çekilmeli (exponential backoff) yeniden deneme,
// minimum token'lık bağlantı testi, NVIDIA dinamik model listesi ve çok modlu (görsel/PDF) desteği.

import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  AiModelOption,
  AiProviderName,
  MistakeExtractionResult,
  ScheduleOperation,
} from '../types/timecoach.ts';
import { AI_PROVIDER_CATALOG, mergeNvidiaDynamicModels } from '../utils/aiCatalog.ts';
import { parseAndValidateMistakeExtraction } from '../utils/smartFeatures.ts';

// Kullanıcı başına günlük istek sayacı (kötüye kullanımı önlemek için)
const DAILY_LIMIT_PER_USER = 60;
const usageCounters = new Map<string, { dateKey: string; count: number }>();

export type ProviderErrorKind = 'AUTH_ERROR' | 'RATE_LIMIT' | 'OVERLOADED' | 'METHOD_NOT_ALLOWED' | 'BAD_REQUEST' | 'NETWORK' | 'UNKNOWN';

export function supportsGeminiThinkingLevel(model?: string | null): boolean {
  if (!model || !model.trim()) return false;
  const target = model.trim();
  if (/^gemma-/i.test(target)) return false;
  if (/lite|tts|live/i.test(target)) return false;
  return /^gemini-[34]/i.test(target);
}

/**
 * Seçilen modeli asla rastgele başka bir modele düşürmeden döndürür.
 * Yalnızca model parametresi boş/tanımsız geldiğinde sağlayıcının varsayılan modelini kullanır.
 */
export function resolveStrictProviderModel(
  provider: AiProviderName,
  requestedModel?: string | null
): string {
  const cleaned = typeof requestedModel === 'string' ? requestedModel.trim() : '';
  if (cleaned) {
    return cleaned;
  }
  return AI_PROVIDER_CATALOG[provider].defaultModel;
}

export class ProviderApiError extends Error {
  status: number;
  kind: ProviderErrorKind;
  retryable: boolean;
  attempts: number;

  constructor(params: {
    message: string;
    status: number;
    kind: ProviderErrorKind;
    retryable: boolean;
    attempts?: number;
  }) {
    super(params.message);
    this.name = 'ProviderApiError';
    this.status = params.status;
    this.kind = params.kind;
    this.retryable = params.retryable;
    this.attempts = params.attempts ?? 1;
  }
}

export function checkAndIncrementDailyLimit(userKey: string): {
  allowed: boolean;
  remaining: number;
} {
  const todayKey = new Date().toISOString().slice(0, 10);
  const current = usageCounters.get(userKey);
  if (!current || current.dateKey !== todayKey) {
    usageCounters.set(userKey, { dateKey: todayKey, count: 1 });
    return { allowed: true, remaining: DAILY_LIMIT_PER_USER - 1 };
  }
  if (current.count >= DAILY_LIMIT_PER_USER) {
    return { allowed: false, remaining: 0 };
  }
  current.count += 1;
  return { allowed: true, remaining: DAILY_LIMIT_PER_USER - current.count };
}

/**
 * E1: EVREN ve diğer OpenAI-uyumlu sağlayıcılar için kesin endpoint normalizasyonu.
 * Resmi EVREN Inference katmanı: https://evren-llmapi.ssyz.org.tr/v1/chat/completions
 */
export function resolveEvrenChatEndpoint(overrideBaseUrl?: string | null): string {
  const raw = (overrideBaseUrl || process.env.EVREN_API_BASE_URL || 'https://evren-llmapi.ssyz.org.tr/v1').trim();
  const withoutTrailing = raw.replace(/\/+$/, '');
  if (withoutTrailing.endsWith('/chat/completions')) {
    return withoutTrailing;
  }
  if (withoutTrailing.endsWith('/v1')) {
    return `${withoutTrailing}/chat/completions`;
  }
  return `${withoutTrailing}/v1/chat/completions`;
}

function getOpenAiCompatibleConfig(provider: Exclude<AiProviderName, 'gemini'>, modelOverride?: string | null) {
  const strictModel = resolveStrictProviderModel(provider, modelOverride);
  if (provider === 'groq') {
    return {
      endpoint: 'https://api.groq.com/openai/v1/chat/completions',
      model: strictModel,
      label: 'Groq API',
    };
  }
  if (provider === 'evren') {
    return {
      endpoint: resolveEvrenChatEndpoint(),
      model: strictModel,
      label: 'EVREN API',
    };
  }
  return {
    endpoint: 'https://integrate.api.nvidia.com/v1/chat/completions',
    model: strictModel,
    label: 'NVIDIA Build (NIM)',
  };
}

/**
 * E2: Hata kodlarına göre net, yanıltıcı olmayan Türkçe mesaj sınıflandırıcı.
 */
export function classifyProviderFailure(params: {
  status?: number;
  rawMessage?: string;
  providerLabel: string;
}): {
  status: number;
  kind: ProviderErrorKind;
  retryable: boolean;
  userMessage: string;
} {
  const msg = params.rawMessage || '';
  const lower = msg.toLowerCase();
  const extractedStatus =
    params.status ??
    (/\b503\b|unavailable|overloaded|high demand|model is currently experiencing/i.test(msg)
      ? 503
      : /\b429\b|resource_exhausted|rate limit|too many requests|quota/i.test(msg)
      ? 429
      : /\b401\b|\b403\b|api_key_invalid|invalid api key|unauthorized|permission_denied/i.test(msg)
      ? 401
      : /\b405\b|method not allowed/i.test(msg)
      ? 405
      : 502);

  if (extractedStatus === 401 || extractedStatus === 403) {
    return {
      status: extractedStatus,
      kind: 'AUTH_ERROR',
      retryable: false,
      userMessage: 'API anahtarı geçersiz, lütfen kontrol edin',
    };
  }

  if (extractedStatus === 429) {
    return {
      status: 429,
      kind: 'RATE_LIMIT',
      retryable: true,
      userMessage: 'Kota/hız sınırına ulaşıldı, birkaç dakika sonra tekrar deneyin',
    };
  }

  if (extractedStatus === 503 || lower.includes('unavailable') || lower.includes('overloaded')) {
    return {
      status: 503,
      kind: 'OVERLOADED',
      retryable: true,
      userMessage: 'Model şu anda yoğun, otomatik olarak tekrar deneniyor...',
    };
  }

  if (extractedStatus === 405) {
    return {
      status: 405,
      kind: 'METHOD_NOT_ALLOWED',
      retryable: false,
      userMessage: `${params.providerLabel} istek yolu/metodu reddedildi (HTTP 405). Bağlantı adresinin OpenAI uyumlu /v1/chat/completions ve POST metodu olduğundan emin olun.`,
    };
  }

  if (lower.includes('fetch failed') || lower.includes('network') || lower.includes('abort')) {
    return {
      status: 504,
      kind: 'NETWORK',
      retryable: true,
      userMessage: `${params.providerLabel} sunucusuna şu anda ulaşılamıyor. Ağ bağlantınızı kontrol edip tekrar deneyin.`,
    };
  }

  return {
    status: extractedStatus,
    kind: 'UNKNOWN',
    retryable: false,
    userMessage: `${params.providerLabel} hatası: ${msg || `HTTP ${extractedStatus}`}`,
  };
}

/**
 * E2: 503 ve 429 için üstel geri çekilmeli (exponential backoff) otomatik yeniden deneme yardımcısı.
 */
export async function executeWithRetry<T>(
  task: (attempt: number) => Promise<T>,
  options?: {
    maxRetries?: number;
    baseDelayMs?: number;
    sleepFn?: (ms: number) => Promise<void>;
    onRetry?: (info: { attempt: number; delayMs: number; error: ProviderApiError }) => void;
  }
): Promise<{ result: T; attempts: number }> {
  const maxRetries = options?.maxRetries ?? 2; // İlk deneme + 2 otomatik tekrar = 3 deneme
  const baseDelayMs = options?.baseDelayMs ?? 750;
  const sleep = options?.sleepFn ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));

  let lastError: ProviderApiError | null = null;
  for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
    try {
      const result = await task(attempt);
      return { result, attempts: attempt };
    } catch (err) {
      const apiErr =
        err instanceof ProviderApiError
          ? err
          : new ProviderApiError({
              message: err instanceof Error ? err.message : 'Bilinmeyen hata',
              status: 500,
              kind: 'UNKNOWN',
              retryable: false,
              attempts: attempt,
            });
      apiErr.attempts = attempt;
      lastError = apiErr;

      if (!apiErr.retryable || attempt > maxRetries) {
        throw apiErr;
      }

      const delayMs = baseDelayMs * Math.pow(2, attempt - 1);
      options?.onRetry?.({ attempt, delayMs, error: apiErr });
      await sleep(delayMs);
    }
  }

  throw lastError ?? new Error('İstek başarısız oldu.');
}

async function runSingleProviderAttempt(params: {
  provider: AiProviderName;
  apiKey: string;
  model?: string | null;
  systemInstruction: string;
  userPrompt: string;
  maxTokens: number;
  media?: {
    mimeType: string;
    base64Data: string;
  } | null;
}): Promise<{ text: string; modelUsed: string }> {
  const { provider, apiKey, model, systemInstruction, userPrompt, maxTokens, media } = params;

  if (provider === 'gemini') {
    const chosenModel = resolveStrictProviderModel('gemini', model);
    try {
      const useThinking = supportsGeminiThinkingLevel(chosenModel);
      const isGemma = /^gemma-/i.test(chosenModel);
      const effectiveMaxTokens = useThinking ? Math.max(maxTokens, 256) : isGemma ? Math.max(maxTokens, 512) : maxTokens;
      const ai = new GoogleGenAI({
        apiKey: apiKey.trim(),
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
      const contents = media
        ? [
            {
              role: 'user' as const,
              parts: [
                {
                  inlineData: {
                    mimeType: media.mimeType,
                    data: media.base64Data,
                  },
                },
                { text: userPrompt },
              ],
            },
          ]
        : userPrompt;

      const response = await ai.models.generateContent({
        model: chosenModel,
        contents,
        config: {
          systemInstruction,
          maxOutputTokens: effectiveMaxTokens,
          ...(useThinking
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
        },
      });
      const text = response.text?.trim();
      if (!text) {
        throw new ProviderApiError({
          message: `${chosenModel} modeli boş yanıt döndürdü.`,
          status: 502,
          kind: 'UNKNOWN',
          retryable: false,
        });
      }
      return {
        text,
        modelUsed: response.modelVersion?.trim() || chosenModel,
      };
    } catch (err) {
      if (err instanceof ProviderApiError) throw err;
      const rawMsg = err instanceof Error ? err.message : 'Bilinmeyen hata';
      const statusCandidate = (err as { status?: number })?.status;
      const classified = classifyProviderFailure({
        status: statusCandidate,
        rawMessage: rawMsg,
        providerLabel: `Google Gemini (${chosenModel})`,
      });
      throw new ProviderApiError({
        message: classified.userMessage,
        status: classified.status,
        kind: classified.kind,
        retryable: classified.retryable,
      });
    }
  }

  const cfg = getOpenAiCompatibleConfig(provider, model);

  let res: Response;
  try {
    res = await fetch(cfg.endpoint, {
      method: 'POST',
      redirect: 'follow',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${apiKey.trim()}`,
      },
      body: JSON.stringify({
        model: cfg.model,
        messages: [
          { role: 'system', content: systemInstruction },
          { role: 'user', content: userPrompt },
        ],
        max_tokens: maxTokens,
      }),
    });
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'Ağ hatası';
    const classified = classifyProviderFailure({
      status: 504,
      rawMessage: rawMsg,
      providerLabel: cfg.label,
    });
    throw new ProviderApiError({
      message: classified.userMessage,
      status: classified.status,
      kind: classified.kind,
      retryable: classified.retryable,
    });
  }

  const rawTextBody = await res.text().catch(() => '');
  let json: {
    choices?: Array<{ message?: { content?: string } }>;
    error?: { message?: string };
    detail?: string;
    message?: string;
  } = {};
  try {
    json = rawTextBody ? JSON.parse(rawTextBody) : {};
  } catch {
    // HTML veya düz metin yanıtı
  }

  if (!res.ok) {
    const apiErr = json.error?.message || json.detail || json.message || rawTextBody.slice(0, 180) || `HTTP ${res.status}`;
    const classified = classifyProviderFailure({
      status: res.status,
      rawMessage: apiErr,
      providerLabel: cfg.label,
    });
    throw new ProviderApiError({
      message: classified.userMessage,
      status: classified.status,
      kind: classified.kind,
      retryable: classified.retryable,
    });
  }

  const content = json.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new ProviderApiError({
      message: `${cfg.label} boş yanıt döndürdü.`,
      status: 502,
      kind: 'UNKNOWN',
      retryable: false,
    });
  }
  return {
    text: content,
    modelUsed: cfg.model,
  };
}

export async function generateWithUserProviderDetailed(params: {
  provider: AiProviderName;
  apiKey: string;
  model?: string | null;
  systemInstruction: string;
  userPrompt: string;
  maxTokens?: number;
  media?: {
    mimeType: string;
    base64Data: string;
  } | null;
}): Promise<{ text: string; modelUsed: string }> {
  const { provider, apiKey, model, systemInstruction, userPrompt, maxTokens = 600, media } = params;
  const chosenModel = resolveStrictProviderModel(provider, model);

  if (!apiKey || apiKey.trim().length < 6) {
    throw new ProviderApiError({
      message: 'API anahtarı geçersiz, lütfen kontrol edin',
      status: 401,
      kind: 'AUTH_ERROR',
      retryable: false,
    });
  }

  if (media && provider !== 'gemini') {
    throw new ProviderApiError({
      message:
        'Bu sağlayıcı görsel veya PDF soru girdisini doğrudan desteklemiyor. Yazılı soru sorabilir veya Google Gemini sağlayıcısını seçebilirsiniz.',
      status: 400,
      kind: 'BAD_REQUEST',
      retryable: false,
    });
  }

  try {
    const { result } = await executeWithRetry(
      () =>
        runSingleProviderAttempt({
          provider,
          apiKey,
          model: chosenModel,
          systemInstruction,
          userPrompt,
          maxTokens,
          media,
        }),
      { maxRetries: 2, baseDelayMs: 800 }
    );
    return result;
  } catch (err) {
    if (err instanceof ProviderApiError && err.kind === 'OVERLOADED') {
      throw new ProviderApiError({
        message: `Seçili model (${chosenModel}) şu anda yoğun (503). Başka modele geçilmedi; lütfen kısa süre sonra tekrar deneyin veya ayarlardan farklı bir model seçin.`,
        status: 503,
        kind: 'OVERLOADED',
        retryable: true,
        attempts: err.attempts,
      });
    }
    throw err;
  }
}

export async function generateWithUserProvider(params: {
  provider: AiProviderName;
  apiKey: string;
  model?: string | null;
  systemInstruction: string;
  userPrompt: string;
  maxTokens?: number;
  media?: {
    mimeType: string;
    base64Data: string;
  } | null;
}): Promise<string> {
  const detailed = await generateWithUserProviderDetailed(params);
  return detailed.text;
}

/**
 * B1 + E2: Minimum token'lık ("ping") bağlantı doğrulaması.
 * Artık 401/403, 429, 503 ve 405 hatalarını ayırıp seçilen modelin gerçek adını döndürür.
 */
export async function testProviderConnection(params: {
  provider: AiProviderName;
  apiKey: string;
  model?: string | null;
}): Promise<{
  ok: boolean;
  message: string;
  detail?: string;
  modelUsed?: string;
  statusCode?: number;
  errorKind?: ProviderErrorKind;
  attempts?: number;
}> {
  const chosenModel = resolveStrictProviderModel(params.provider, params.model);
  try {
    const { result, attempts } = await executeWithRetry(
      () =>
        runSingleProviderAttempt({
          provider: params.provider,
          apiKey: params.apiKey,
          model: chosenModel,
          systemInstruction: 'Reply with a single word: OK',
          userPrompt: 'Say OK',
          maxTokens: params.provider === 'gemini' ? 256 : 16,
        }),
      { maxRetries: 2, baseDelayMs: 700 }
    );
    return {
      ok: true,
      modelUsed: result.modelUsed,
      message:
        attempts > 1
          ? `Bağlantı başarılı (${result.modelUsed} · ${attempts}. denemede yanıt alındı) ✅`
          : `Bağlantı başarılı (${result.modelUsed}) ✅`,
      attempts,
    };
  } catch (err) {
    if (err instanceof ProviderApiError) {
      const headline =
        err.kind === 'AUTH_ERROR'
          ? 'API anahtarı geçersiz, lütfen kontrol edin'
          : err.kind === 'RATE_LIMIT'
          ? 'Kota/hız sınırına ulaşıldı, birkaç dakika sonra tekrar deneyin'
          : err.kind === 'OVERLOADED'
          ? `Seçili model (${chosenModel}) şu anda yoğun (503). Başka modele yönlendirme yapılmadı; lütfen biraz sonra tekrar deneyin.`
          : err.message;
      return {
        ok: false,
        modelUsed: chosenModel,
        message: headline,
        detail: `${chosenModel} · HTTP ${err.status} (${err.attempts} deneme)`,
        statusCode: err.status,
        errorKind: err.kind,
        attempts: err.attempts,
      };
    }
    return {
      ok: false,
      modelUsed: chosenModel,
      message: err instanceof Error ? err.message : 'Bağlantı başarısız, lütfen tekrar deneyin',
      detail: `${chosenModel} · Doğrulama başarısız`,
      statusCode: 502,
      errorKind: 'UNKNOWN',
    };
  }
}

/**
 * B3: NVIDIA Build model listesini API'den dinamik çeker; hata durumunda yönetilebilir listeye döner.
 */
export async function fetchNvidiaModels(apiKey?: string | null): Promise<{
  models: AiModelOption[];
  source: 'dynamic' | 'catalog';
}> {
  if (!apiKey || apiKey.trim().length < 6) {
    return { models: AI_PROVIDER_CATALOG.nvidia.models, source: 'catalog' };
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const res = await fetch('https://integrate.api.nvidia.com/v1/models', {
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
      },
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!res.ok) {
      return { models: AI_PROVIDER_CATALOG.nvidia.models, source: 'catalog' };
    }

    const data = (await res.json().catch(() => ({}))) as {
      data?: Array<{ id?: string }>;
    };
    const ids = Array.isArray(data.data)
      ? data.data.map((m) => m.id).filter((id): id is string => typeof id === 'string')
      : [];

    if (ids.length === 0) {
      return { models: AI_PROVIDER_CATALOG.nvidia.models, source: 'catalog' };
    }

    return {
      models: mergeNvidiaDynamicModels(ids),
      source: 'dynamic',
    };
  } catch {
    return { models: AI_PROVIDER_CATALOG.nvidia.models, source: 'catalog' };
  }
}

/**
 * AI Rehber / Birleşik Sohbet yanıtından güvenli şekilde JSON { reply, operations } çıkarır.
 */
export function parseGuideJsonResponse(rawText: string): {
  reply: string;
  operations: ScheduleOperation[];
} {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  const jsonSlice =
    firstBrace !== -1 && lastBrace > firstBrace
      ? cleaned.slice(firstBrace, lastBrace + 1)
      : cleaned;

  try {
    const parsed = JSON.parse(jsonSlice) as {
      reply?: unknown;
      operations?: unknown;
    };
    const reply =
      typeof parsed.reply === 'string' && parsed.reply.trim()
        ? parsed.reply.trim()
        : 'Takvimini isteğine göre güncelledim.';
    const operations = Array.isArray(parsed.operations)
      ? (parsed.operations.filter(
          (op) => op && typeof op === 'object' && typeof (op as { type?: unknown }).type === 'string'
        ) as ScheduleOperation[])
      : [];
    return { reply, operations };
  } catch {
    return {
      reply: cleaned.slice(0, 600) || 'İsteğin işlendi.',
      operations: [],
    };
  }
}

/**
 * Özellik 2: Soru fotoğrafı/metninden yapılandırılmış Yanlış Kutusu kartı çıkarımı.
 * Gemini seçiliyse Type responseSchema ile zorunlu JSON döndürür.
 */
export async function extractMistakeFromImageWithProvider(params: {
  provider: AiProviderName;
  apiKey: string;
  model?: string | null;
  media?: {
    mimeType: string;
    base64Data: string;
  } | null;
  hintText?: string;
  sinifDuzeyi?: string;
  hedefSinav?: string;
}): Promise<MistakeExtractionResult> {
  const { provider, apiKey, model, media, hintText, sinifDuzeyi, hedefSinav } = params;
  const chosenModel = resolveStrictProviderModel(provider, model);

  if (!apiKey || apiKey.trim().length < 6) {
    throw new ProviderApiError({
      message: 'API anahtarı geçersiz, lütfen kontrol edin',
      status: 401,
      kind: 'AUTH_ERROR',
      retryable: false,
    });
  }

  if (media && provider !== 'gemini') {
    throw new ProviderApiError({
      message:
        'Görsel soru analizi için lütfen Google Gemini sağlayıcısını seçin veya soruyu metin olarak girin.',
      status: 400,
      kind: 'BAD_REQUEST',
      retryable: false,
    });
  }

  const promptText = hintText?.trim()
    ? `Öğrencinin yüklediği soru görselini/notunu incele. Ek bilgi: "${hintText.trim()}". Sınıf: ${sinifDuzeyi || 'Lise'}, Hedef: ${hedefSinav || 'YKS'}. Ders adını (Matematik, Fizik, Kimya, Biyoloji, Türkçe, Tarih, Coğrafya, Edebiyat vb.), alt konuyu, zorluk seviyesini ('kolay' | 'orta' | 'zor'), kısa çözüm ipucunu ve adım adım tam çözümü Türkçe üret.`
    : `Öğrencinin yüklediği soru görselini analiz et. Sınıf: ${sinifDuzeyi || 'Lise'}, Hedef: ${hedefSinav || 'YKS'}. Ders adını, alt konuyu/kazanımı, olası hata nedenini, zorluk seviyesini ('kolay' | 'orta' | 'zor'), kısa çözüm ipucunu ve tam çözümü Türkçe üret.`;

  if (provider === 'gemini') {
    const useThinking = supportsGeminiThinkingLevel(chosenModel);
    const ai = new GoogleGenAI({
      apiKey: apiKey.trim(),
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const contents = media
      ? [
          {
            role: 'user' as const,
            parts: [
              {
                inlineData: {
                  mimeType: media.mimeType,
                  data: media.base64Data,
                },
              },
              { text: promptText },
            ],
          },
        ]
      : promptText;

    const { result } = await executeWithRetry(
      async () => {
        try {
          const response = await ai.models.generateContent({
            model: chosenModel,
            contents,
            config: {
              systemInstruction:
                'Sen Türk müfredatına (TYT/AYT/LGS) hakim bir eğitim koçusun. Yanıtını yalnızca tanımlı JSON şemasına uygun ve Türkçe olarak döndür.',
              maxOutputTokens: useThinking ? 900 : 750,
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  dersAdi: { type: Type.STRING },
                  konu: { type: Type.STRING },
                  hataNedeni: {
                    type: Type.STRING,
                    enum: ['bilgi_eksigi', 'dikkat_hatasi', 'zaman_yonetimi', 'yorum_hatasi'],
                  },
                  zorlukSeviyesi: {
                    type: Type.STRING,
                    enum: ['kolay', 'orta', 'zor'],
                  },
                  ipucu: { type: Type.STRING },
                  notMetni: { type: Type.STRING },
                },
                required: ['dersAdi', 'konu', 'hataNedeni', 'zorlukSeviyesi', 'ipucu', 'notMetni'],
              },
              ...(useThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
            },
          });

          const rawText = response.text?.trim();
          if (!rawText) {
            throw new ProviderApiError({
              message: `${chosenModel} soru kartı çıkarımı için boş yanıt döndürdü.`,
              status: 502,
              kind: 'UNKNOWN',
              retryable: false,
            });
          }

          return {
            rawText,
            modelUsed: response.modelVersion?.trim() || chosenModel,
          };
        } catch (err) {
          if (err instanceof ProviderApiError) throw err;
          const rawMsg = err instanceof Error ? err.message : 'Bilinmeyen hata';
          const statusCandidate = (err as { status?: number })?.status;
          const classified = classifyProviderFailure({
            status: statusCandidate,
            rawMessage: rawMsg,
            providerLabel: `Google Gemini (${chosenModel})`,
          });
          throw new ProviderApiError({
            message: classified.userMessage,
            status: classified.status,
            kind: classified.kind,
            retryable: classified.retryable,
          });
        }
      },
      { maxRetries: 2, baseDelayMs: 750 }
    );

    return parseAndValidateMistakeExtraction(result.rawText, {
      sinifDuzeyi,
      hedefSinav,
      source: 'ai',
      modelUsed: result.modelUsed,
    });
  }

  // Metin tabanlı OpenAI uyumlu sağlayıcılar için JSON çıkarım
  const { text, modelUsed } = await generateWithUserProviderDetailed({
    provider,
    apiKey,
    model: chosenModel,
    systemInstruction:
      'YALNIZCA geçerli JSON döndür: {"dersAdi":"...","konu":"...","hataNedeni":"bilgi_eksigi|dikkat_hatasi|zaman_yonetimi|yorum_hatasi","zorlukSeviyesi":"kolay|orta|zor","ipucu":"...","notMetni":"..."}.',
    userPrompt: promptText,
    maxTokens: 700,
  });

  return parseAndValidateMistakeExtraction(text, {
    sinifDuzeyi,
    hedefSinav,
    source: 'ai',
    modelUsed,
  });
}
