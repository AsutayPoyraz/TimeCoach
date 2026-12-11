// src/utils/aiCatalog.ts
// Tek kaynaklı (Single Source of Truth) sınıf seviyeleri, AI sağlayıcı rehberi,
// NVIDIA dinamik model birleştirici, EVREN API bilgileri ve 25 hazır eğitim/motivasyon cevabı.

import type {
  AiModelOption,
  AiProviderGuide,
  AiProviderName,
  LiveModelOption,
  ModelTier,
  PresetMessage,
} from '../types/timecoach.ts';

// A1. 1'den 12'ye kadar tüm sınıf seviyeleri + Mezun
export const GRADE_OPTIONS = [
  '1. Sınıf',
  '2. Sınıf',
  '3. Sınıf',
  '4. Sınıf',
  '5. Sınıf',
  '6. Sınıf',
  '7. Sınıf',
  '8. Sınıf',
  '9. Sınıf',
  '10. Sınıf',
  '11. Sınıf',
  '12. Sınıf',
  'Mezun',
] as const;

export const MODEL_TIER_DESCRIPTIONS: Record<
  ModelTier,
  { title: string; description: string }
> = {
  recommended: {
    title: 'Önerilen (En Güçlü)',
    description:
      'Karmaşık soru çözümü, uzun program analizi ve en tutarlı koçluk yanıtları için idealdir.',
  },
  balanced: {
    title: 'Dengeli',
    description:
      'Günlük ders sohbeti ve haftalık takvim güncellemelerinde hız ile kalite arasında iyi denge kurar.',
  },
  fast: {
    title: 'Hızlı / Hafif',
    description:
      'Kısa motivasyon mesajları ve anlık küçük takvim değişiklikleri için en düşük gecikmeyi sunar.',
  },
};

// B2 + B3 + B4 + B5: Tek kaynaktan yönetilen sağlayıcı rehberleri ve model katalogları
export const AI_PROVIDER_CATALOG: Record<AiProviderName, AiProviderGuide> = {
  gemini: {
    id: 'gemini',
    name: 'Google Gemini API',
    portalUrl: 'https://aistudio.google.com/apikey',
    keyHint: 'AIza... ile başlayan Gemini API anahtarı',
    setupSteps: [
      'Google AI Studio (aistudio.google.com/apikey) adresine gidin ve Google hesabınızla oturum açın.',
      'Sol menüden veya ana ekrandan "Get API key" → "Create API key" düğmesine tıklayın.',
      'Oluşturulan AIza... ile başlayan anahtarı kopyalayıp aşağıdaki alana yapıştırın.',
    ],
    whereToFindKey: 'Google AI Studio → API Keys → Create API key ekranında tek tıkla kopyalayabilirsiniz.',
    supportsVision: true,
    supportsPdf: true,
    defaultModel: 'gemini-4-hydrogen',
    models: [
      {
        id: 'gemini-4-hydrogen',
        label: 'Gemini 4 Hydrogen (Varsayılan Güçlü · Görsel + PDF)',
        tier: 'recommended',
        tierLabel: 'Önerilen (En Güçlü)',
        recommended: true,
        supportsVision: true,
        supportsPdf: true,
      },
      {
        id: 'gemini-3.8-flash',
        label: 'Flash 3.8 (gemini-3.8-flash · Görsel + PDF)',
        tier: 'balanced',
        tierLabel: 'Dengeli',
        supportsVision: true,
        supportsPdf: true,
      },
      {
        id: 'gemini-3.5-flash-lite',
        label: 'Flash Lite (gemini-3.5-flash-lite · Hafif / Hızlı)',
        tier: 'fast',
        tierLabel: 'Hızlı / Hafif',
        supportsVision: true,
        supportsPdf: true,
      },
    ],
  },
  nvidia: {
    id: 'nvidia',
    name: 'NVIDIA Build (NIM)',
    portalUrl: 'https://build.nvidia.com/',
    keyHint: 'nvapi-... ile başlayan NVIDIA Build anahtarı',
    setupSteps: [
      'NVIDIA Build (build.nvidia.com) adresine gidin ve sağ üstten NVIDIA hesabınızla giriş yapın.',
      'Herhangi bir model kartına girip sağ taraftaki "Get API Key" düğmesine basın.',
      'Üretilen nvapi-... anahtarını kopyalayın; geliştirici kredisi hesabınıza tanımlanır.',
    ],
    whereToFindKey: 'build.nvidia.com → Profil / API Keys veya herhangi bir model sayfasındaki "Get API Key" sekmesi.',
    supportsVision: false,
    supportsPdf: false,
    defaultModel: 'meta/llama-3.3-70b-instruct',
    models: [
      {
        id: 'meta/llama-3.3-70b-instruct',
        label: 'Llama 3.3 70B Instruct',
        tier: 'recommended',
        tierLabel: 'Önerilen (En Güçlü)',
        recommended: true,
      },
      {
        id: 'qwen/qwen2.5-72b-instruct',
        label: 'Qwen 2.5 72B Instruct',
        tier: 'recommended',
        tierLabel: 'Önerilen (En Güçlü)',
        recommended: true,
      },
      {
        id: 'meta/llama-3.1-70b-instruct',
        label: 'Llama 3.1 70B Instruct',
        tier: 'balanced',
        tierLabel: 'Dengeli',
      },
      {
        id: 'mistralai/mixtral-8x22b-instruct-v0.1',
        label: 'Mixtral 8x22B Instruct',
        tier: 'balanced',
        tierLabel: 'Dengeli',
      },
      {
        id: 'meta/llama-3.1-8b-instruct',
        label: 'Llama 3.1 8B Instruct',
        tier: 'fast',
        tierLabel: 'Hızlı / Hafif',
      },
      {
        id: 'google/gemma-2-9b-it',
        label: 'Gemma 2 9B IT',
        tier: 'fast',
        tierLabel: 'Hızlı / Hafif',
      },
    ],
  },
  groq: {
    id: 'groq',
    name: 'Groq API',
    portalUrl: 'https://console.groq.com/keys',
    keyHint: 'gsk_... ile başlayan Groq API anahtarı',
    setupSteps: [
      'Groq Console (console.groq.com/keys) adresine gidip Google veya e-posta ile giriş yapın.',
      'Sol menüden "API Keys" sekmesine girip "Create API Key" butonuna tıklayın.',
      'Anahtara bir isim verip (ör. TimeCoach) üretilen gsk_... anahtarını kopyalayın.',
    ],
    whereToFindKey: 'console.groq.com → API Keys sayfasından yeni anahtar oluşturduğunuzda tek sefer gösterilir.',
    supportsVision: false,
    supportsPdf: false,
    defaultModel: 'llama-3.3-70b-versatile',
    models: [
      {
        id: 'llama-3.3-70b-versatile',
        label: 'Llama 3.3 70B Versatile',
        tier: 'recommended',
        tierLabel: 'Önerilen (En Güçlü)',
        recommended: true,
      },
      {
        id: 'openai/gpt-oss-120b',
        label: 'OpenAI GPT-OSS 120B (Akıl Yürütme)',
        tier: 'balanced',
        tierLabel: 'Dengeli',
      },
      {
        id: 'llama-3.1-8b-instant',
        label: 'Llama 3.1 8B Instant',
        tier: 'fast',
        tierLabel: 'Hızlı / Hafif',
      },
    ],
  },
  evren: {
    id: 'evren',
    name: 'EVREN API (SSB Milli AI)',
    portalUrl: 'https://evren.ssyz.org.tr/',
    keyHint: 'evren_llm_... ile başlayan EVREN API anahtarı',
    setupSteps: [
      'Türkiye Savunma Sanayii Başkanlığı platformu evren.ssyz.org.tr adresine gidin.',
      'e-Devlet Kapısı kimlik doğrulaması ile oturum açın ve katkı/kredi profilinizi oluşturun.',
      'API Erişimi bölümünden anahtarınızı üretin; TimeCoach AI istekleri doğrudan resmi OpenAI uyumlu evren-llmapi.ssyz.org.tr/v1/chat/completions uç noktasına POST olarak gönderir.',
    ],
    whereToFindKey: 'evren.ssyz.org.tr → Hesap / API Anahtarları panelinden OpenAI uyumlu Bearer anahtarı alınır.',
    ageOrAuthWarning:
      'Önemli Uyarı: EVREN girişi e-Devlet doğrulaması ve katkı bazlı kredi modeli kullanır. 18 yaş altı öğrencilerde e-Devlet erişimi veya veli onayı gerekebilir.',
    supportsVision: false,
    supportsPdf: false,
    defaultModel: 'GLM-5.3',
    models: [
      {
        id: 'GLM-5.3',
        label: 'GLM-5.3 (Varsayılan Ana Model)',
        tier: 'recommended',
        tierLabel: 'Önerilen (En Güçlü)',
        recommended: true,
      },
      {
        id: 'DeepSeek-V4-Flash',
        label: 'DeepSeek-V4-Flash (Akıl Yürütme)',
        tier: 'balanced',
        tierLabel: 'Dengeli',
      },
      {
        id: 'Qwen3.8-Flash-Next',
        label: 'Qwen3.8-Flash-Next (Hızlı Yanıt)',
        tier: 'fast',
        tierLabel: 'Hızlı / Hafif',
      },
    ],
  },
};

export function mergeNvidiaDynamicModels(remoteIds: string[]): AiModelOption[] {
  const base = AI_PROVIDER_CATALOG.nvidia.models;
  const knownMap = new Map(base.map((m) => [m.id, m]));
  const merged: AiModelOption[] = [...base];

  for (const id of remoteIds) {
    if (!id || knownMap.has(id)) continue;
    // Görsel/embed/guard modelleri sohbet listesini kalabalıklaştırmasın
    const lower = id.toLowerCase();
    if (lower.includes('embed') || lower.includes('guard') || lower.includes('rerank')) {
      continue;
    }
    const isRecommended =
      lower.includes('70b') || lower.includes('72b') || lower.includes('405b');
    const isFast = lower.includes('8b') || lower.includes('7b') || lower.includes('9b') || lower.includes('mini');
    const tier: ModelTier = isRecommended ? 'recommended' : isFast ? 'fast' : 'balanced';

    merged.push({
      id,
      label: id,
      tier,
      tierLabel: MODEL_TIER_DESCRIPTIONS[tier].title,
      recommended: isRecommended,
    });
    if (merged.length >= 18) break;
  }

  return merged;
}

export const LIVE_COACH_MODELS: LiveModelOption[] = [
  {
    id: 'gemma-4-26b-a4b-it',
    label: 'Gemma 4 (gemma-4-26b-a4b-it · Hızlı Canlı Ses)',
    mode: 'gemma_voice',
    description: 'Düşük gecikmeli Gemma 4 26B koçluk + gerçek zamanlı Türkçe ses sentezi (TTS)',
    recommended: true,
  },
  {
    id: 'gemma-4-31b-it',
    label: 'Gemma 4 31B (gemma-4-31b-it · Derin Analiz)',
    mode: 'gemma_voice',
    description: 'Gemma 4 31B derin akıl yürütme + Türkçe ses sentezi (TTS)',
  },
  {
    id: 'gemini-4-live',
    label: 'Gemini 4 Live (gemini-4-live · Çift Yönlü)',
    mode: 'gemini_live',
    description: 'Doğrudan çift yönlü ses akışı ve anlık konuşma kesintisi',
  },
];

export const DEFAULT_LIVE_MODEL = 'gemma-4-26b-a4b-it';

export function sanitizeLiveModel(raw?: string | null): string {
  const clean = typeof raw === 'string' ? raw.trim() : '';
  if (LIVE_COACH_MODELS.some((m) => m.id === clean)) {
    return clean;
  }
  return DEFAULT_LIVE_MODEL;
}

// C2: API anahtarı gerektirmeyen 100 derinlemesine hazır soru / cevap
export { PRESET_MESSAGES_100 } from './presetCoaching100.ts';
