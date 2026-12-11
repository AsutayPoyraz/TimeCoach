// src/lib/gemini.ts
// Sunucu tarafı Gemini API istemcisi (@google/genai).
// E2 (503/429 backoff + net hata sınıflandırması), E3 (anahtarlar yalnızca sunucuda),
// C4 (7 günlük yönetilen deneme kredisi) ve F1 (yalnızca Gemini sesli koçluk) için kullanılır.

import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { AI_PROVIDER_CATALOG } from '../utils/aiCatalog.ts';
import {
  classifyProviderFailure,
  executeWithRetry,
  ProviderApiError,
  supportsGeminiThinkingLevel,
} from './aiProviders.ts';

let cachedClient: GoogleGenAI | null = null;

export function hasManagedServerGeminiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 10);
}

function getGeminiClient(overrideApiKey?: string): GoogleGenAI {
  const apiKey = overrideApiKey?.trim() || process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new ProviderApiError({
      status: 503,
      kind: 'OVERLOADED',
      retryable: false,
      message: 'Sunucu tarafı Gemini deneme anahtarı yapılandırılmamış.',
    });
  }
  if (!overrideApiKey && cachedClient) {
    return cachedClient;
  }
  const client = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  if (!overrideApiKey) {
    cachedClient = client;
  }
  return client;
}

function toProviderError(err: unknown): ProviderApiError {
  if (err instanceof ProviderApiError) return err;
  const rawMsg = err instanceof Error ? err.message : 'Bilinmeyen hata';
  const statusCandidate = (err as { status?: number })?.status;
  const classified = classifyProviderFailure({
    status: statusCandidate,
    rawMessage: rawMsg,
    providerLabel: 'Google Gemini',
  });
  return new ProviderApiError({
    message: classified.userMessage,
    status: classified.status,
    kind: classified.kind,
    retryable: classified.retryable,
  });
}

export async function generateManagedTrialText(params: {
  systemInstruction: string;
  userPrompt: string;
  model?: string;
  maxTokens?: number;
  overrideApiKey?: string;
}): Promise<string> {
  const ai = getGeminiClient(params.overrideApiKey);

  const { result } = await executeWithRetry(async () => {
    try {
      const targetModel = params.model?.trim() || AI_PROVIDER_CATALOG.gemini.defaultModel;
      const response = await ai.models.generateContent({
        model: targetModel,
        contents: params.userPrompt,
        config: {
          systemInstruction: params.systemInstruction,
          maxOutputTokens: params.maxTokens ?? 700,
          ...(supportsGeminiThinkingLevel(targetModel)
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
        },
      });
      const text = response.text?.trim();
      if (!text) {
        throw new ProviderApiError({
          status: 502,
          kind: 'UNKNOWN',
          retryable: false,
          message: 'Gemini modeli boş bir yanıt döndürdü.',
        });
      }
      return text;
    } catch (err) {
      throw toProviderError(err);
    }
  });

  return result;
}

// F1: Yalnızca Google Gemini ile çalışan düşük gecikmeli sesli koçluk (ses dosyası → metin yanıt)
export async function generateGeminiVoiceCoachReply(params: {
  apiKey?: string;
  model?: string;
  audioBase64: string;
  audioMimeType: string;
  studentContext: string;
  toneInstruction: string;
}): Promise<{ replyText: string }> {
  const ai = getGeminiClient(params.apiKey);

  const { result } = await executeWithRetry(async () => {
    try {
      const targetModel = params.model?.trim() || 'gemini-3.8-flash';
      const response = await ai.models.generateContent({
        model: targetModel,
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType: params.audioMimeType,
                  data: params.audioBase64,
                },
              },
              {
                text: `Öğrenci sesli soru/not paylaştı. Bağlam: ${params.studentContext}. Kısa, sıcak, doğrudan sesli okumaya uygun Türkçe koçluk yanıtı ver (en fazla 3-4 cümle).`,
              },
            ],
          },
        ],
        config: {
          systemInstruction: `Sen TimeCoach AI sesli odak koçusun. ${params.toneInstruction} Yargılamadan, sade ve motive edici Türkçe konuş.`,
          maxOutputTokens: 320,
        },
      });

      const replyText = response.text?.trim();
      if (!replyText) {
        throw new ProviderApiError({
          status: 502,
          kind: 'UNKNOWN',
          retryable: false,
          message: 'Sesli koçluk yanıtı üretilemedi.',
        });
      }
      return { replyText };
    } catch (err) {
      throw toProviderError(err);
    }
  });

  return result;
}

export async function generateEmpatheticCoachText(params: {
  systemInstruction: string;
  userPrompt: string;
}): Promise<string> {
  return generateManagedTrialText(params);
}
