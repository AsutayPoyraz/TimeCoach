// supabase/functions/gemini-live-token/index.ts
// BYOK Canlı Sesli Koç oturum bilgisi ve doğrudan Gemini Live API WebSocket bağlantısı oluşturur.
// Sunucuda merkezi GEMINI_API_KEY tutulmaz; istemciden x-user-api-key header'ı alınır.

import {
  BYOK_MISSING_KEY_MESSAGE,
  corsHeaders,
  extractUserAiCredentials,
  jsonResponse,
} from '../_shared/gemini.ts';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const creds = extractUserAiCredentials(req);
    if (creds.provider !== 'gemini') {
      return jsonResponse(
        {
          error:
            'Canlı Sesli Koç için lütfen Profilim > AI Sağlayıcı bölümünden Google Gemini API anahtarınızı etkinleştirin.',
          code: 'GEMINI_PROVIDER_REQUIRED',
        },
        400
      );
    }

    const body = (await req.json().catch(() => ({}))) as {
      model?: string;
      voiceName?: string;
    };
    const model = body.model?.trim() || 'gemini-4-live';
    const voiceName = body.voiceName?.trim() || 'Zephyr';
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

    // Kullanıcının kendi Gemini API anahtarı ile doğrudan Gemini Live (v1beta BidiGenerateContent) WebSocket adresi
    const directWsUrl = `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=${encodeURIComponent(
      creds.apiKey
    )}`;

    return jsonResponse({
      token: 'byok-direct-session',
      directWsUrl,
      wsUrl: directWsUrl,
      signedUrl: directWsUrl,
      model,
      voiceName,
      expiresAt,
      mode: 'byok_direct',
      serverConfigured: true,
      serverGeminiConfigured: true,
      userApiKeyConfigured: true,
    });
  } catch (err) {
    const isMissingKey =
      err instanceof Error && err.name === 'ByokMissingKeyError';
    return jsonResponse(
      {
        error: isMissingKey
          ? BYOK_MISSING_KEY_MESSAGE
          : err instanceof Error
          ? err.message
          : 'Canlı oturum başlatılamadı.',
        code: isMissingKey ? 'USER_API_KEY_REQUIRED' : 'LIVE_TOKEN_ERROR',
      },
      isMissingKey ? 400 : 500
    );
  }
});
