// supabase/functions/_shared/gemini.ts
// Shared CORS, BYOK header extraction, and AI JSON helper for Supabase Edge Functions (Deno runtime).
// Merkezi GEMINI_API_KEY tutulmaz; istemciden x-user-api-key ve x-user-ai-provider header'ları alınır.

export const BYOK_MISSING_KEY_MESSAGE =
  'Lütfen Profilim > AI Sağlayıcı bölümünden API anahtarınızı girin.';

export const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-user-api-key, x-user-ai-provider, x-user-ai-model',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

export async function requireAuthenticatedEdgePost(req: Request): Promise<Response | null> {
  if (req.method !== 'POST') {
    return jsonResponse(
      { error: 'Yalnızca POST istekleri kabul edilir.', code: 'METHOD_NOT_ALLOWED' },
      405
    );
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')?.trim().replace(/\/+$/, '');
  const supabaseKey =
    Deno.env.get('SUPABASE_ANON_KEY')?.trim() ||
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')?.trim() ||
    '';

  if (supabaseUrl && supabaseKey) {
    const authHeader = req.headers.get('authorization')?.trim() ?? '';
    const token = authHeader.toLowerCase().startsWith('bearer ')
      ? authHeader.slice('bearer '.length).trim()
      : '';
    if (!token || token.length < 16) {
      return jsonResponse(
        { error: 'Yetkilendirme belirteci eksik.', code: 'UNAUTHORIZED' },
        401
      );
    }

    try {
      const verifyRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
          apikey: supabaseKey,
        },
      });
      if (!verifyRes.ok) {
        return jsonResponse(
          { error: 'Oturum doğrulanamadı.', code: 'UNAUTHORIZED' },
          401
        );
      }
    } catch {
      return jsonResponse(
        { error: 'Kimlik doğrulama servisine ulaşılamadı.', code: 'AUTH_SERVICE_UNAVAILABLE' },
        503
      );
    }
  }

  return null;
}

export class ByokMissingKeyError extends Error {
  readonly code = 'USER_API_KEY_REQUIRED';

  constructor(message = BYOK_MISSING_KEY_MESSAGE) {
    super(message);
    this.name = 'ByokMissingKeyError';
  }
}

export type SupportedByokProvider = 'gemini' | 'groq' | 'nvidia' | 'evren';

export interface UserAiCredentials {
  apiKey: string;
  provider: SupportedByokProvider;
  model: string | null;
}

export function extractUserAiCredentials(req?: Request): UserAiCredentials {
  const apiKey = req?.headers.get('x-user-api-key')?.trim() ?? '';
  if (!apiKey || apiKey.length < 6) {
    throw new ByokMissingKeyError();
  }

  const rawProvider = req?.headers.get('x-user-ai-provider')?.trim().toLowerCase() ?? 'gemini';
  const provider: SupportedByokProvider =
    rawProvider === 'groq' || rawProvider === 'nvidia' || rawProvider === 'evren'
      ? rawProvider
      : 'gemini';

  const model = req?.headers.get('x-user-ai-model')?.trim() || null;
  return { apiKey, provider, model };
}

export function edgeErrorResponse(err: unknown, fallbackMessage: string): Response {
  if (err instanceof ByokMissingKeyError) {
    return jsonResponse(
      { error: err.message, code: err.code },
      400
    );
  }
  const msg = err instanceof Error ? err.message : '';
  const safeMsg =
    msg && !msg.includes('UPSTREAM_') && msg.length <= 180 ? msg : fallbackMessage;
  return jsonResponse({ error: safeMsg }, 502);
}

function resolveOpenAiCompatibleEndpoint(provider: Exclude<SupportedByokProvider, 'gemini'>): {
  endpoint: string;
  defaultModel: string;
} {
  if (provider === 'groq') {
    return {
      endpoint: 'https://api.groq.com/openai/v1/chat/completions',
      defaultModel: 'llama-3.3-70b-versatile',
    };
  }
  if (provider === 'evren') {
    return {
      endpoint: 'https://evren-llmapi.ssyz.org.tr/v1/chat/completions',
      defaultModel: 'GLM-5.3',
    };
  }
  return {
    endpoint: 'https://integrate.api.nvidia.com/v1/chat/completions',
    defaultModel: 'meta/llama-3.3-70b-instruct',
  };
}

function parseJsonFromRawText(rawText: string): unknown {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  const slice =
    firstBrace !== -1 && lastBrace > firstBrace
      ? cleaned.slice(firstBrace, lastBrace + 1)
      : cleaned;
  return JSON.parse(slice);
}

export async function callGeminiJson(params: {
  req?: Request;
  userApiKey?: string | null;
  userProvider?: string | null;
  systemInstruction: string;
  userPrompt: string;
  model?: string;
  imageBase64?: string | null;
  imageMimeType?: string | null;
}): Promise<unknown> {
  const creds: UserAiCredentials = params.req
    ? extractUserAiCredentials(params.req)
    : (() => {
        const key = params.userApiKey?.trim() ?? '';
        if (!key || key.length < 6) {
          throw new ByokMissingKeyError();
        }
        const p = params.userProvider?.trim().toLowerCase() ?? 'gemini';
        const provider: SupportedByokProvider =
          p === 'groq' || p === 'nvidia' || p === 'evren' ? p : 'gemini';
        return { apiKey: key, provider, model: params.model ?? null };
      })();

  if (creds.provider !== 'gemini') {
    if (params.imageBase64) {
      throw new Error(
        'Görsel/PDF tarama için lütfen Profilim > AI Sağlayıcı bölümünden Google Gemini anahtarını aktif edin.'
      );
    }
    const cfg = resolveOpenAiCompatibleEndpoint(creds.provider);
    const chosenModel = creds.model || params.model || cfg.defaultModel;
    const res = await fetch(cfg.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${creds.apiKey}`,
      },
      body: JSON.stringify({
        model: chosenModel,
        messages: [
          {
            role: 'system',
            content: `${params.systemInstruction}\nYALNIZCA geçerli JSON nesnesi döndür.`,
          },
          { role: 'user', content: params.userPrompt },
        ],
        max_tokens: 1400,
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`PROVIDER_UPSTREAM_${res.status}:${errText.slice(0, 240)}`);
    }

    const payload = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const rawText = payload.choices?.[0]?.message?.content ?? '';
    if (!rawText.trim()) {
      throw new Error('PROVIDER_EMPTY_RESPONSE');
    }
    return parseJsonFromRawText(rawText);
  }

  const model = creds.model || params.model || 'gemini-4-hydrogen';
  const parts: Array<Record<string, unknown>> = [];

  if (params.imageBase64 && params.imageMimeType) {
    parts.push({
      inlineData: {
        mimeType: params.imageMimeType,
        data: params.imageBase64,
      },
    });
  }
  parts.push({ text: params.userPrompt });

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(creds.apiKey)}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: params.systemInstruction }],
      },
      contents: [{ role: 'user', parts }],
      generationConfig: {
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`GEMINI_UPSTREAM_${res.status}:${errText.slice(0, 240)}`);
  }

  const payload = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  if (!rawText.trim()) {
    throw new Error('GEMINI_EMPTY_RESPONSE');
  }

  return parseJsonFromRawText(rawText);
}
